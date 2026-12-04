/**
 * Moteur d'écritures en partie double, selon le système comptable revu avec le cabinet le 26/11/2026.
 * Deux comptabilités séparées : la gestion (fonds des propriétaires et des locataires, un seul 467 par lot)
 * et l'agence (honoraires, TVA, avances). Chaque écriture porte son journal et un libellé explicite.
 * L'appel de loyer est un document, pas une écriture : l'écriture naît au paiement (512100 / 467 du lot).
 * Pas de 411 locataire en gestion : ce que doit un locataire se suit par les échéances, hors écritures.
 * L'utilisateur ne saisit jamais de débit/crédit : tout est dérivé des loyers, paiements, factures, relevés et reversements.
 * Le logiciel ne se connecte à aucune banque et n'exécute aucun virement.
 */
import { useMemo } from 'react'
import { PERIOD, TODAY } from '../data/seed'
import type { BankLine, SupplierInvoice } from '../data/accounting'
import { lotStatement, monthName, r2, totalOf } from './finance'
import { useStatementInput } from './selectors'
import { useStore } from '../store/store'
import { correctionRows, correctsMention } from './corrections'

export type Book = 'gestion' | 'agence'
export type Journal = 'BQ' | 'OD' | 'VT' | 'AC' | 'CA'
export interface Entry {
  id: string
  date: string
  /** Journal : gestion BQ + OD ; agence AC, VT, BQ, OD, CA (revue du 26/11/2026) */
  j: Journal
  /** Comptabilité de gestion (fonds de tiers) ou de l'agence */
  book: Book
  piece: string
  label: string
  account: string
  accountName: string
  debit: number
  credit: number
  eventId: string
  /** Comptabilité par lot : chaque écriture est rattachée à son lot (et à son bail quand il y en a un). */
  lotId?: string
  leaseId?: string
  ownerId?: string
}
type Meta = { lotId?: string; leaseId?: string; ownerId?: string }

export const JOURNALS: Record<Journal, string> = { BQ: 'Banque', OD: 'Opérations diverses', VT: 'Ventes', AC: 'Achats', CA: 'Caisse' }
export const BOOKS: Record<Book, string> = { gestion: 'Comptabilité de gestion', agence: 'Comptabilité de l’agence' }

/** Comptes fixes. Les comptes de tiers sont créés à la volée : 467 + lot, 165 + bail (gestion) ; 411 GESTION (agence). */
export const ACCOUNTS = {
  // Gestion
  bank: ['512100', 'Banque de gestion'],
  declared: ['511200', 'Paiements déclarés, à confirmer par relevé (à valider)'],
  // Agence
  agencyBank: ['512', 'Banque de l’agence'],
  agencyAdvances: ['467', 'Avances faites pour le compte des propriétaires'],
  clientsGestion: ['411GESTION', 'Clients divers gestion'],
  feesLocation: ['70601', 'Honoraires de location'],
  feesGestion: ['70602', 'Honoraires de gestion'],
  boni: ['70603', 'Boni sur désistement d’un candidat'],
  penalties: ['708', 'Pénalités de retard'],
  vatOut: ['44571', 'TVA collectée sur honoraires'],
  vatIn: ['44566', 'TVA déductible'],
  vatDue: ['44551', 'TVA à décaisser'],
  bankFees: ['627', 'Frais bancaires'],
} as const

/** Plan des comptes affiché (Comptabilité › Plan des comptes et documents du cabinet). */
export const CHART: { book: Book; account: string; label: string }[] = [
  { book: 'gestion', account: '512100', label: 'Banque de gestion' },
  { book: 'gestion', account: '467 + lot', label: 'Propriétaire · immeuble · lot : loyers encaissés, paiements d’avance, frais, reversements, honoraires virés (un seul compte par lot)' },
  { book: 'gestion', account: '165 + bail', label: 'Dépôt de garantie gardé par l’agence' },
  { book: 'agence', account: '512', label: 'Banque de l’agence' },
  { book: 'agence', account: '411GESTION', label: 'Clients divers gestion : un seul compte, une écriture globale par virement d’honoraires' },
  { book: 'agence', account: '411 + client', label: 'Client des honoraires de location (preneur ou bailleur, à confirmer)' },
  { book: 'agence', account: '467', label: 'Avances faites pour le compte des propriétaires' },
  { book: 'agence', account: '70601', label: 'Honoraires de location' },
  { book: 'agence', account: '70602', label: 'Honoraires de gestion' },
  { book: 'agence', account: '70603', label: 'Boni sur désistement d’un candidat' },
  { book: 'agence', account: '708', label: 'Pénalités de retard' },
  { book: 'agence', account: '44571', label: 'TVA collectée sur honoraires' },
  { book: 'agence', account: '44566', label: 'TVA déductible' },
  { book: 'agence', account: '44551', label: 'TVA à décaisser' },
  { book: 'agence', account: '627', label: 'Frais bancaires' },
]

/** Code du compte 467 d'un lot (même règle partout). */
export const lotAccountCode = (lotId?: string) => `467${(lotId ?? 'X').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 9)}`

export function useLedger() {
  const input = useStatementInput()
  const tenants = useStore((s) => s.tenants)
  const owners = useStore((s) => s.owners)
  const invoices = useStore((s) => s.invoices)
  const lines = useStore((s) => s.bankLines)
  const vatReturns = useStore((s) => s.vatReturns)
  const fundCalls = useStore((s) => s.fundCalls)
  const buildings = useStore((s) => s.buildings)
  const settlements = useStore((s) => s.depositSettlements)
  const corrections = input.corrections ?? []
  return useMemo(() => {
    const out: Entry[] = []
    let n = 0
    const T = (id?: string) => tenants.find((t) => t.id === id)
    const O = (id?: string) => owners.find((o) => o.id === id)
    const tName = (id?: string) => (T(id) ? `${T(id)!.firstName} ${T(id)!.lastName}` : 'locataire')
    // Compte du lot (467 + lot) : la comptabilité est tenue par bien, sans sous-compte ; le propriétaire n'en est qu'un regroupement
    const L = (id?: string) => input.lots.find((l) => l.id === id)
    const lotLabel = (id?: string) => {
      const lot = L(id)
      const b = buildings.find((x) => x.id === lot?.buildingId)
      return lot ? `lot ${b?.name ?? ''} ${lot.number}`.replace(/\s+/g, ' ') : 'lot non affecté'
    }
    const acL = (id?: string) => {
      const lot = L(id)
      // Intitulé dans l'ordre demandé par le cabinet : propriétaire · immeuble · lot
      return [lotAccountCode(id), lot ? `${O(lot.ownerId)?.name ?? ''} · ${lotLabel(id).slice(4)}` : 'Lot non affecté'] as const
    }
    const lotOfTenant = (tenantId?: string) => input.lots.find((x) => x.tenantId === tenantId)?.id
    // Pas de compte propriétaire « hors lot » : une opération d'un propriétaire sans lot désigné va sur son premier lot
    const firstLot = (ownerId?: string) => input.lots.find((l) => l.ownerId === ownerId)?.id
    const acD = (leaseId?: string) => [`165${(leaseId ?? 'X').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)}`, `Dépôt de garantie · bail ${leaseId ?? 'à rattacher'}`] as const
    const metaLot = (lotId?: string): Meta => {
      const lot = L(lotId)
      return { lotId, leaseId: lot?.leaseId ?? undefined, ownerId: lot?.ownerId }
    }
    // Un virement au propriétaire (ou des honoraires) se répartit entre ses lots, au prorata de chacun
    const splitByLots = (ownerId: string | undefined, amount: number, weight: (lotId: string) => number) => {
      const ls = input.lots.filter((l) => l.ownerId === ownerId).map((l) => ({ id: l.id, w: Math.max(0, weight(l.id)) }))
      const total = ls.reduce((a, x) => a + x.w, 0)
      if (!ls.length) return [{ lotId: undefined as string | undefined, amount }]
      if (!total) return [{ lotId: ls[0].id as string | undefined, amount }]
      let rest = amount
      return ls.filter((x) => x.w > 0).map((x, i, arr) => {
        const part = i === arr.length - 1 ? r2(rest) : r2((amount * x.w) / total)
        rest -= part
        return { lotId: x.id as string | undefined, amount: part }
      })
    }
    // Journal : BQ dès qu'une banque est mouvementée, sinon OD (ou celui indiqué : VT pour une facture de l'agence)
    const push = (book: Book, eventId: string, date: string, piece: string, label: string, rows: [readonly [string, string], number, number][], meta: Meta = {}, journal?: Journal) => {
      const j: Journal = journal ?? (rows.some(([[a]]) => a === ACCOUNTS.bank[0] || a === ACCOUNTS.agencyBank[0]) ? 'BQ' : 'OD')
      rows.forEach(([[account, accountName], debit, credit]) => (debit || credit) && out.push({ id: `en${++n}`, date, j, book, piece, label, account, accountName, debit: r2(debit), credit: r2(credit), eventId, ...meta }))
    }
    const periodLabel = (e: { period: string; months?: number }) => ((e.months ?? 1) > 1 ? `${monthName(e.period)} (${e.months} mois)` : monthName(e.period))

    // 1. Loyers : l'appel est un document (avis d'échéance), pas une écriture. L'écriture naît au paiement :
    //    D 512100 / C 467 du lot, à l'heure, en retard (« reçu en … »), partiel ou payé d'avance.
    input.echeances
      .filter((e) => e.period === PERIOD || (e.period < PERIOD && (e.payments.some((p) => p.date.startsWith(PERIOD)) || e.payments.reduce((a, p) => a + p.amount, 0) < totalOf(e) - 0.01) && e.due >= '2026-09-01'))
      .forEach((e) => {
        const meta = metaLot(e.lotId)
        const who = tName(e.tenantId)
        const total = totalOf(e)
        let cumul = 0
        ;[...e.payments].sort((a, b) => a.date.localeCompare(b.date)).forEach((p, i) => {
          cumul += p.amount
          // Ligne posée par une correction : son écriture est l'OD de la correction (section 7), jamais la banque
          if (p.correctionId) return
          const ev = p.bankLineId ? `ligne-${p.bankLineId}` : `paiement-${e.id}-${i}`
          const piece = p.bankLineId ? p.bankLineId.toUpperCase() : `BQ-${e.id.slice(-8)}-${i}`
          const pm = p.date.slice(0, 7)
          if (p.confirmed === false) {
            push('gestion', ev, p.date, `PD-${e.id.slice(-8)}-${i}`, `Paiement déclaré loyer ${periodLabel(e)} · ${who} (à confirmer par relevé)`, [[ACCOUNTS.declared, p.amount, 0], [acL(e.lotId), 0, p.amount]], meta, 'OD')
            return
          }
          // Payé d'avance : reste au 467 du lot avec ce libellé ; aucune écriture à l'échéance
          const label = pm < e.period ? `Loyer ${periodLabel(e)} payé d’avance · ${who}` : pm > e.period ? `Loyer ${periodLabel(e)} reçu en ${monthName(pm).split(' ')[0]} · ${who}` : cumul < total - 0.01 ? `Paiement partiel loyer ${periodLabel(e)} · ${who}` : `Loyer ${periodLabel(e)} · ${who}`
          push('gestion', ev, p.date, piece, `${label} · ${lotLabel(e.lotId)}`, [[ACCOUNTS.bank, p.amount, 0], [acL(e.lotId), 0, p.amount]], meta)
        })
      })

    // 3. Factures fournisseurs : rien tant qu'elles ne sont pas payées (pas de 401).
    //    Ce qui est à la charge du locataire n'entre pas en gestion (pas de refacturation 411 / 467).
    invoices
      .filter((i) => i.status !== 'a_verifier' && i.payer !== 'agence' && i.funds !== 'proprietaire')
      .forEach((i: SupplierInvoice) => {
        const parts = i.split ? i.split.parts.map((p) => ({ lotId: p.lotId as string | undefined, amount: p.amount })) : [{ lotId: i.lotId ?? firstLot(i.ownerId), amount: i.ttc }]
        parts.forEach((p) => {
          const meta = metaLot(p.lotId)
          // Avancée par l'agence depuis sa propre banque : 467 côté agence jusqu'au remboursement
          if (i.funds === 'agence') push('agence', `facture-${i.id}`, i.date, i.number, `Avance pour le compte du propriétaire · ${i.supplier} ${i.number} · ${lotLabel(p.lotId)}`, [[ACCOUNTS.agencyAdvances, p.amount, 0], [ACCOUNTS.agencyBank, 0, p.amount]], meta)
        })
      })

    // 4. Mouvements du relevé de gestion (hors loyers, déjà passés ci-dessus).
    //    Une ligne non reconnue ne produit aucune écriture : elle reste en alerte « à identifier » (pas de 471).
    lines.forEach((l: BankLine) => {
      const m = l.match
      if (l.status === 'identifie' && m?.kind === 'loyer') return
      if (l.status !== 'identifie' || !m || m.kind === 'attente') return
      const a = Math.abs(l.amount)
      const ev = `ligne-${l.id}`
      const piece = l.id.toUpperCase()
      const inv = invoices.find((i) => i.id === m.invoiceId)
      if (m.kind === 'avance') {
        const lot = input.lots.find((x) => x.tenantId === m.tenantId)?.id
        push('gestion', ev, l.date, piece, `Loyer ${m.period ? monthName(m.period) : ''} payé d’avance · ${tName(m.tenantId)}`.replace('  ', ' '), [[ACCOUNTS.bank, a, 0], [acL(lot), 0, a]], metaLot(lot))
        return
      }
      if (m.kind === 'reversement') {
        const period = PERIOD
        splitByLots(m.ownerId, a, (id) => lotStatement(input, L(id)!, period).net).forEach((x) => {
          const lot = x.lotId ?? firstLot(m.ownerId)
          push('gestion', ev, l.date, piece, `Reversement au propriétaire · ${O(m.ownerId)?.name ?? ''} · ${lotLabel(lot)}`, l.amount > 0 ? [[ACCOUNTS.bank, x.amount, 0], [acL(lot), 0, x.amount]] : [[acL(lot), x.amount, 0], [ACCOUNTS.bank, 0, x.amount]], metaLot(lot))
        })
        return
      }
      if (m.kind === 'honoraires') {
        // Le solde du 467 met en évidence les honoraires : leur virement vers l'agence crée la facture de gestion
        const period = m.period ?? PERIOD
        // Gestion : détaillé lot par lot. Agence : une seule facture et une seule écriture globale (411 « clients divers gestion »),
        // justifiées par la feuille récapitulative ; le détail par propriétaire et par lot reste en gestion.
        let ttc = 0
        let ht = 0
        input.lots.forEach((lot) => {
          const st = lotStatement(input, lot, period)
          if (!st.commission) return
          push('gestion', ev, l.date, piece, `Honoraires de gestion ${monthName(period)} · ${lotLabel(lot.id)}`, [[acL(lot.id), st.commission, 0], [ACCOUNTS.bank, 0, st.commission]], metaLot(lot.id))
          ttc += st.commission
          ht += st.commissionHT
        })
        if (ttc) {
          const ref = `HG-${period}`
          push('agence', ev, l.date, ref, `Facture ${ref} · honoraires de gestion ${monthName(period)} · feuille récapitulative jointe`, [[ACCOUNTS.clientsGestion, ttc, 0], [ACCOUNTS.feesGestion, 0, ht], [ACCOUNTS.vatOut, 0, ttc - ht]], {}, 'VT')
          push('agence', ev, l.date, ref, `Honoraires de gestion ${monthName(period)} reçus · virement global`, [[ACCOUNTS.agencyBank, ttc, 0], [ACCOUNTS.clientsGestion, 0, ttc]])
        }
        return
      }
      if (m.kind === 'appel_fonds') {
        const call = fundCalls.find((c) => c.id === m.fundCallId)
        const lot = call?.lotId ?? firstLot(m.ownerId)
        push('gestion', ev, l.date, piece, `Appel de fonds ${call?.ref ?? ''} réglé par le propriétaire · ${lotLabel(lot)}`, [[ACCOUNTS.bank, a, 0], [acL(lot), 0, a]], metaLot(lot))
        return
      }
      if (m.kind === 'facture') {
        // Facture payée depuis le compte de gestion : directement au 467 du lot (ou de chaque lot de la répartition)
        const parts = inv?.split ? inv.split.parts.map((p) => ({ lotId: p.lotId as string | undefined, amount: r2((a * p.amount) / (inv.ttc || a)) })) : [{ lotId: inv?.lotId ?? firstLot(inv?.ownerId), amount: a }]
        parts.forEach((p) => push('gestion', ev, l.date, piece, `${inv?.category ?? 'Facture'} · ${inv?.supplier ?? ''} ${inv?.number ?? ''} · ${lotLabel(p.lotId)}`, [[acL(p.lotId), p.amount, 0], [ACCOUNTS.bank, 0, p.amount]], metaLot(p.lotId)))
        return
      }
      if (m.kind === 'frais_bancaires') {
        // À la charge de l'agence (validé le 26/11/2026) ; l'écriture côté gestion reste à confirmer avec le cabinet
        push('gestion', ev, l.date, piece, `Frais bancaires du compte de gestion · à la charge de l’agence (écriture à confirmer)`, l.amount < 0 ? [[ACCOUNTS.bankFees, a, 0], [ACCOUNTS.bank, 0, a]] : [[ACCOUNTS.bank, a, 0], [ACCOUNTS.bankFees, 0, a]])
        return
      }
      if (m.kind === 'depot') {
        push('gestion', ev, l.date, piece, `Dépôt de garantie reçu${m.tenantId ? ` · ${tName(m.tenantId)}` : ''}${m.note ? ` · ${m.note}` : ''}`, l.amount > 0 ? [[ACCOUNTS.bank, a, 0], [acD(L(input.lots.find((x) => x.tenantId === m.tenantId)?.id)?.leaseId ?? undefined), 0, a]] : [[acD(undefined), a, 0], [ACCOUNTS.bank, 0, a]])
        return
      }
      if (m.kind === 'remboursement' && m.tenantId) {
        const lot = lotOfTenant(m.tenantId)
        push('gestion', ev, l.date, piece, `Remboursement · ${tName(m.tenantId)}${m.note ? ` · ${m.note}` : ''} · ${lotLabel(lot)}`, l.amount > 0 ? [[ACCOUNTS.bank, a, 0], [acL(lot), 0, a]] : [[acL(lot), a, 0], [ACCOUNTS.bank, 0, a]], metaLot(lot))
      }
      // Remboursement sans locataire désigné : reste à identifier (alerte), aucune écriture
    })

    // 5. Dépôts de garantie gardés par l'agence : 165 par bail ; retenues (loyers impayés ou travaux) au 467 du lot, puis restitution
    settlements.forEach((d) => {
      if (d.status === 'brouillon') return
      const meta = metaLot(d.lotId)
      d.deductions.filter((x) => x.amount > 0).forEach((x, k) => push('gestion', `depot-${d.id}`, d.sentAt ?? d.departure, `DG-${d.id.slice(-6)}-${k}`, `Retenue sur dépôt de garantie · ${x.label} · ${tName(d.tenantId)}`, [[acD(d.leaseId), x.amount, 0], [acL(d.lotId), 0, x.amount]], meta))
      const refund = r2(d.held - d.deductions.reduce((a, x) => a + (x.amount || 0), 0))
      if (d.status === 'restitue' && refund > 0) push('gestion', `depot-${d.id}`, d.refundedAt ?? TODAY, `DG-${d.id.slice(-6)}-R`, `Restitution du dépôt de garantie · ${tName(d.tenantId)}`, [[acD(d.leaseId), refund, 0], [ACCOUNTS.bank, 0, refund]], meta)
    })

    // 7. Corrections (lib/corrections.ts) : une pièce OD par correction, datée du jour où elle est faite.
    //    Contre-passation de l'écriture d'origine, puis la bonne écriture. Jamais la banque : seulement des comptes de lots.
    //    Une correction de montant n'a pas de jambes : rien n'a bougé en banque, elle change ce qui est dû (relevé, avis).
    corrections.forEach((c) => {
      if (!c.legs) return
      correctionRows(c.legs, c.corrects ? correctsMention(c.corrects) : undefined).forEach((r) => {
        const ac = r.lotId && r.account.startsWith('467') ? acL(r.lotId) : ([r.account, r.accountName] as const)
        push('gestion', `correction-${c.id}`, c.date, `CO-${c.id.toUpperCase()}`, `${r.label} · motif : ${c.reason}`, [[ac, r.debit, r.credit]], metaLot(r.lotId), 'OD')
      })
    })

    // 6. TVA de l'agence (sur ses honoraires uniquement) : liquidation de la période
    vatReturns.forEach((v) => push('agence', `tva-${v.period}`, v.validatedAt, `TVA-${v.period}`, `TVA de l’agence · ${monthName(v.period)}`, [[ACCOUNTS.vatOut, v.collected, 0], [ACCOUNTS.vatIn, 0, v.deductible], [ACCOUNTS.vatDue, 0, v.net]], {}, 'OD'))

    out.sort((a, b) => b.date.localeCompare(a.date))
    const debit = r2(out.reduce((a, e) => a + e.debit, 0))
    const credit = r2(out.reduce((a, e) => a + e.credit, 0))
    const balance = (prefix: string) => r2(out.filter((e) => e.account.startsWith(prefix)).reduce((a, e) => a + e.debit - e.credit, 0))
    return { entries: out, debit, credit, balanced: Math.abs(debit - credit) < 0.01, balance, byEvent: (id: string) => out.filter((e) => e.eventId === id) }
  }, [input, corrections, tenants, owners, invoices, lines, vatReturns, fundCalls, buildings, settlements])
}
