/**
 * Moteur d'écritures en partie double. Chaque événement métier produit des écritures équilibrées,
 * reliées à l'opération d'origine (eventId). L'utilisateur ne saisit jamais de débit/crédit :
 * tout est dérivé des loyers, paiements, factures, relevés et reversements.
 * Plan de comptes d'exemple, à valider avec l'expert-comptable de l'agence.
 */
import { useMemo } from 'react'
import { PERIOD, TODAY } from '../data/seed'
import type { BankLine, SupplierInvoice } from '../data/accounting'
import { lotStatement, r2 } from './finance'
import { useStatementInput } from './selectors'
import { useStore } from '../store/store'

export interface Entry {
  id: string
  date: string
  j: 'VT' | 'BQ' | 'OD' | 'HO' | 'AC' | 'AG'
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

export const JOURNALS: Record<Entry['j'], string> = { VT: 'Appels de loyers', BQ: 'Banque mandant', OD: 'Opérations diverses', HO: 'Honoraires', AC: 'Factures fournisseurs', AG: 'Agence (fonds propres)' }

export const ACCOUNTS = {
  bank: ['512100', 'Banque · compte mandant'],
  declared: ['511200', 'Paiements déclarés, à confirmer par relevé'],
  suspense: ['471000', 'Opérations en attente d’affectation'],
  vat: ['445710', 'TVA collectée pour le compte des propriétaires'],
  fees: ['467900', 'Agence · honoraires de gestion dus'],
  advances: ['467800', 'Agence · avances à rembourser'],
  deposits: ['165000', 'Dépôts de garantie reçus'],
  bankFees: ['627000', 'Frais bancaires (charge de l’agence)'],
  agencyCosts: ['615000', 'Entretien et réparations (agence)'],
  vatOut: ['445710A', 'TVA collectée sur honoraires (agence)'],
  vatIn: ['445660', 'TVA déductible sur frais (agence)'],
  vatDue: ['445510', 'TVA à décaisser (agence)'],
} as const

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
  return useMemo(() => {
    const out: Entry[] = []
    let n = 0
    const T = (id?: string) => tenants.find((t) => t.id === id)
    const O = (id?: string) => owners.find((o) => o.id === id)
    const acT = (id?: string) => [`411${(T(id)?.lastName ?? 'XXX').slice(0, 6).toUpperCase()}`, `Locataire ${T(id) ? `${T(id)!.firstName} ${T(id)!.lastName}` : ''}`] as const
    // Compte du lot (467 + lot) : la comptabilité est tenue par bien, le propriétaire n'en est qu'un regroupement
    const L = (id?: string) => input.lots.find((l) => l.id === id)
    const acL = (id?: string) => {
      const lot = L(id)
      const b = buildings.find((x) => x.id === lot?.buildingId)
      return [`467${(id ?? 'X').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 9)}`, lot ? `Lot ${b?.name ?? ''} ${lot.number} · ${O(lot.ownerId)?.name ?? ''}` : 'Lot non affecté'] as const
    }
    const acO = (id?: string) => [`467P${(id ?? 'X').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)}`, `Propriétaire ${O(id)?.name ?? ''} · hors lot`] as const
    const metaLot = (lotId?: string): Meta => {
      const lot = L(lotId)
      return { lotId, leaseId: lot?.leaseId ?? undefined, ownerId: lot?.ownerId }
    }
    // Un virement au propriétaire se répartit entre ses lots, au prorata du net de chacun
    const splitByLots = (ownerId: string | undefined, amount: number) => {
      const ls = input.lots.filter((l) => l.ownerId === ownerId).map((l) => ({ l, net: Math.max(0, lotStatement(input, l, PERIOD).net) }))
      const total = ls.reduce((a, x) => a + x.net, 0)
      if (!ls.length) return [{ lotId: undefined as string | undefined, amount }]
      if (!total) return [{ lotId: ls[0].l.id as string | undefined, amount }]
      let rest = amount
      return ls.filter((x) => x.net > 0).map((x, i, arr) => {
        const part = i === arr.length - 1 ? r2(rest) : r2((amount * x.net) / total)
        rest -= part
        return { lotId: x.l.id as string | undefined, amount: part }
      })
    }
    const acF = (name: string) => [`401${name.replace(/[^A-Za-z]/g, '').slice(0, 6).toUpperCase()}`, `Fournisseur ${name}`] as const
    const push = (eventId: string, date: string, j: Entry['j'], piece: string, label: string, rows: [readonly [string, string], number, number][], meta: Meta = {}) => {
      rows.forEach(([[account, accountName], debit, credit]) => (debit || credit) && out.push({ id: `en${++n}`, date, j, piece, label, account, accountName, debit: r2(debit), credit: r2(credit), eventId, ...meta }))
    }

    // 1. Appels de loyer : créance sur le locataire, dû au propriétaire
    input.echeances
      .filter((e) => e.period === PERIOD)
      .forEach((e) => {
        const lot = input.lots.find((l) => l.id === e.lotId)
        const vat = e.vat ?? 0
        const meta = metaLot(e.lotId)
        push(`appel-${e.id}`, e.due, 'VT', `AL-${e.id.slice(-12)}`, `Appel de loyer octobre · ${T(e.tenantId)?.lastName ?? ''}`, [
          [acT(e.tenantId), e.rent + e.charges + vat, 0],
          [acL(lot?.id), 0, e.rent + e.charges],
          [ACCOUNTS.vat, 0, vat],
        ], meta)
        // 2. Encaissements : confirmés par relevé, ou déclarés en attente
        e.payments.forEach((p, i) => {
          const ev = p.bankLineId ? `ligne-${p.bankLineId}` : `paiement-${e.id}-${i}`
          if (p.confirmed === false) push(ev, p.date, 'OD', `PD-${e.id.slice(-8)}-${i}`, `Paiement déclaré · ${T(e.tenantId)?.lastName ?? ''}`, [[ACCOUNTS.declared, p.amount, 0], [acT(e.tenantId), 0, p.amount]], meta)
          else push(ev, p.date, 'BQ', p.bankLineId ? p.bankLineId.toUpperCase() : `BQ-${e.id.slice(-8)}-${i}`, `Encaissement loyer · ${T(e.tenantId)?.lastName ?? ''}`, [[ACCOUNTS.bank, p.amount, 0], [acT(e.tenantId), 0, p.amount]], meta)
        })
      })

    // 3. Honoraires de gestion, lot par lot, selon le mandat du propriétaire
    input.lots.forEach((l) => {
      const fees = r2(lotStatement(input, l, PERIOD).commission)
      if (fees) push(`honoraires-${l.id}`, '2026-10-15', 'HO', `HO-${l.id.toUpperCase()}`, `Honoraires de gestion octobre · lot ${l.number}`, [[acL(l.id), fees, 0], [ACCOUNTS.fees, 0, fees]], metaLot(l.id))
    })

    // 4. Factures fournisseurs : charge imputée à qui la supporte, dette envers le fournisseur
    invoices
      .filter((i) => i.status !== 'a_verifier')
      .forEach((i: SupplierInvoice) => {
        const lot = input.lots.find((l) => l.id === i.lotId)
        const meta = lot ? metaLot(lot.id) : { ownerId: i.ownerId }
        // Payée directement par le propriétaire : aucune somme ne transite par le compte mandant (information seulement)
        if (i.funds === 'proprietaire') return
        const credit = i.funds === 'agence' ? ACCOUNTS.advances : acF(i.supplier)
        // Facture commune répartie : chaque lot supporte sa quote-part
        if (i.split && i.payer !== 'agence') {
          i.split.parts.forEach((p) => {
            const pl = input.lots.find((l) => l.id === p.lotId)
            push(`facture-${i.id}`, i.date, 'AC', i.number, `${i.category} · ${i.supplier} · quote-part`, [[i.payer === 'recuperable' ? acT(pl?.tenantId ?? undefined) : acL(p.lotId), p.amount, 0], [credit, 0, p.amount]], metaLot(p.lotId))
          })
          return
        }
        if (i.payer === 'agence') push(`facture-${i.id}`, i.date, 'AG', i.number, `${i.category} · ${i.supplier}`, [[ACCOUNTS.agencyCosts, i.ttc, 0], [acF(i.supplier), 0, i.ttc]], meta)
        else push(`facture-${i.id}`, i.date, 'AC', i.number, `${i.category} · ${i.supplier}`, [[i.payer === 'recuperable' ? acT(lot?.tenantId ?? undefined) : lot ? acL(lot.id) : acO(i.ownerId), i.ttc, 0], [credit, 0, i.ttc]], meta)
      })

    // 5. Mouvements bancaires (hors loyers, déjà passés ci-dessus)
    lines.forEach((l: BankLine) => {
      const m = l.match
      if (l.status === 'identifie' && m?.kind === 'loyer') return
      const a = Math.abs(l.amount)
      const label = l.label.slice(0, 48)
      const ev = `ligne-${l.id}`
      if (l.status !== 'identifie' || !m || m.kind === 'attente') {
        push(ev, l.date, 'BQ', l.id.toUpperCase(), `${label} · à affecter`, l.amount > 0 ? [[ACCOUNTS.bank, a, 0], [ACCOUNTS.suspense, 0, a]] : [[ACCOUNTS.suspense, a, 0], [ACCOUNTS.bank, 0, a]])
        return
      }
      const inv = invoices.find((i) => i.id === m.invoiceId)
      // Reversement : réparti entre les lots du propriétaire
      if (m.kind === 'reversement') {
        splitByLots(m.ownerId, a).forEach((x) => push(ev, l.date, 'BQ', l.id.toUpperCase(), label, l.amount > 0 ? [[ACCOUNTS.bank, x.amount, 0], [x.lotId ? acL(x.lotId) : acO(m.ownerId), 0, x.amount]] : [[x.lotId ? acL(x.lotId) : acO(m.ownerId), x.amount, 0], [ACCOUNTS.bank, 0, x.amount]], x.lotId ? metaLot(x.lotId) : { ownerId: m.ownerId }))
        return
      }
      // Appel de fonds réglé par le propriétaire : crédite le compte du lot concerné
      if (m.kind === 'appel_fonds') {
        const call = fundCalls.find((c) => c.id === m.fundCallId)
        push(ev, l.date, 'BQ', l.id.toUpperCase(), `${label} · ${call?.ref ?? 'appel de fonds'}`, [[ACCOUNTS.bank, a, 0], [call ? acL(call.lotId) : acO(m.ownerId), 0, a]], call ? metaLot(call.lotId) : { ownerId: m.ownerId })
        return
      }
      const counter: readonly [string, string] =
        m.kind === 'facture' ? acF(inv?.supplier ?? 'Fournisseur') : m.kind === 'frais_bancaires' ? ACCOUNTS.bankFees : m.kind === 'honoraires' ? ACCOUNTS.fees : m.kind === 'depot' ? ACCOUNTS.deposits : ACCOUNTS.suspense
      push(ev, l.date, 'BQ', l.id.toUpperCase(), label, l.amount > 0 ? [[ACCOUNTS.bank, a, 0], [counter, 0, a]] : [[counter, a, 0], [ACCOUNTS.bank, 0, a]], m.kind === 'facture' && inv?.lotId ? metaLot(inv.lotId) : {})
    })

    // 6. Dépôts de garantie : décompte (retenues imputées au locataire ou au lot) puis restitution
    settlements.forEach((d) => {
      if (d.status === 'brouillon') return
      const meta = metaLot(d.lotId)
      d.deductions.filter((x) => x.amount > 0).forEach((x, k) => push(`depot-${d.id}`, d.sentAt ?? d.departure, 'OD', `DG-${d.id.slice(-6)}-${k}`, `Retenue sur dépôt · ${x.label}`, [[ACCOUNTS.deposits, x.amount, 0], [x.source === 'loyers' ? acT(d.tenantId) : acL(d.lotId), 0, x.amount]], meta))
      const refund = r2(d.held - d.deductions.reduce((a, x) => a + (x.amount || 0), 0))
      if (d.status === 'restitue' && refund > 0) push(`depot-${d.id}`, d.refundedAt ?? TODAY, 'BQ', `DG-${d.id.slice(-6)}-R`, `Restitution du dépôt de garantie · ${T(d.tenantId)?.lastName ?? ''}`, [[ACCOUNTS.deposits, refund, 0], [ACCOUNTS.bank, 0, refund]], meta)
    })

    // 7. TVA de l'agence validée : liquidation de la période (collectée − déductible = à décaisser)
    vatReturns.forEach((v) => push(`tva-${v.period}`, v.validatedAt, 'AG', `TVA-${v.period}`, `TVA de l’agence · ${v.period}`, [[ACCOUNTS.vatOut, v.collected, 0], [ACCOUNTS.vatIn, 0, v.deductible], [ACCOUNTS.vatDue, 0, v.net]]))

    out.sort((a, b) => b.date.localeCompare(a.date))
    const debit = r2(out.reduce((a, e) => a + e.debit, 0))
    const credit = r2(out.reduce((a, e) => a + e.credit, 0))
    const balance = (prefix: string) => r2(out.filter((e) => e.account.startsWith(prefix)).reduce((a, e) => a + e.debit - e.credit, 0))
    return { entries: out, debit, credit, balanced: Math.abs(debit - credit) < 0.01, balance, byEvent: (id: string) => out.filter((e) => e.eventId === id) }
  }, [input, tenants, owners, invoices, lines, vatReturns, fundCalls, buildings, settlements])
}
