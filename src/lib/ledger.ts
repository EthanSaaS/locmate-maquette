/**
 * Moteur d'écritures en partie double. Chaque événement métier produit des écritures équilibrées,
 * reliées à l'opération d'origine (eventId). L'utilisateur ne saisit jamais de débit/crédit :
 * tout est dérivé des loyers, paiements, factures, relevés et reversements.
 * Plan de comptes d'exemple, à valider avec l'expert-comptable de l'agence.
 */
import { useMemo } from 'react'
import { PERIOD } from '../data/seed'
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
}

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
  return useMemo(() => {
    const out: Entry[] = []
    let n = 0
    const T = (id?: string) => tenants.find((t) => t.id === id)
    const O = (id?: string) => owners.find((o) => o.id === id)
    const acT = (id?: string) => [`411${(T(id)?.lastName ?? 'XXX').slice(0, 6).toUpperCase()}`, `Locataire ${T(id) ? `${T(id)!.firstName} ${T(id)!.lastName}` : ''}`] as const
    const acO = (id?: string) => [`467${(id ?? 'X').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)}`, `Propriétaire ${O(id)?.name ?? ''}`] as const
    const acF = (name: string) => [`401${name.replace(/[^A-Za-z]/g, '').slice(0, 6).toUpperCase()}`, `Fournisseur ${name}`] as const
    const push = (eventId: string, date: string, j: Entry['j'], piece: string, label: string, rows: [readonly [string, string], number, number][]) => {
      rows.forEach(([[account, accountName], debit, credit]) => (debit || credit) && out.push({ id: `en${++n}`, date, j, piece, label, account, accountName, debit: r2(debit), credit: r2(credit), eventId }))
    }

    // 1. Appels de loyer : créance sur le locataire, dû au propriétaire
    input.echeances
      .filter((e) => e.period === PERIOD)
      .forEach((e) => {
        const lot = input.lots.find((l) => l.id === e.lotId)
        const vat = e.vat ?? 0
        push(`appel-${e.id}`, e.due, 'VT', `AL-${e.id.slice(-12)}`, `Appel de loyer octobre · ${T(e.tenantId)?.lastName ?? ''}`, [
          [acT(e.tenantId), e.rent + e.charges + vat, 0],
          [acO(lot?.ownerId), 0, e.rent + e.charges],
          [ACCOUNTS.vat, 0, vat],
        ])
        // 2. Encaissements : confirmés par relevé, ou déclarés en attente
        e.payments.forEach((p, i) => {
          const ev = p.bankLineId ? `ligne-${p.bankLineId}` : `paiement-${e.id}-${i}`
          if (p.confirmed === false) push(ev, p.date, 'OD', `PD-${e.id.slice(-8)}-${i}`, `Paiement déclaré · ${T(e.tenantId)?.lastName ?? ''}`, [[ACCOUNTS.declared, p.amount, 0], [acT(e.tenantId), 0, p.amount]])
          else push(ev, p.date, 'BQ', p.bankLineId ? p.bankLineId.toUpperCase() : `BQ-${e.id.slice(-8)}-${i}`, `Encaissement loyer · ${T(e.tenantId)?.lastName ?? ''}`, [[ACCOUNTS.bank, p.amount, 0], [acT(e.tenantId), 0, p.amount]])
        })
      })

    // 3. Honoraires de gestion, selon chaque mandat
    owners.forEach((o) => {
      const fees = r2(input.lots.filter((l) => l.ownerId === o.id).reduce((a, l) => a + lotStatement(input, l, PERIOD).commission, 0))
      if (fees) push(`honoraires-${o.id}`, '2026-10-15', 'HO', `HO-${o.id.toUpperCase()}`, `Honoraires de gestion octobre · ${o.name}`, [[acO(o.id), fees, 0], [ACCOUNTS.fees, 0, fees]])
    })

    // 4. Factures fournisseurs : charge imputée à qui la supporte, dette envers le fournisseur
    invoices
      .filter((i) => i.status !== 'a_verifier')
      .forEach((i: SupplierInvoice) => {
        const lot = input.lots.find((l) => l.id === i.lotId)
        const credit = i.funds === 'agence' ? ACCOUNTS.advances : acF(i.supplier)
        if (i.payer === 'agence') push(`facture-${i.id}`, i.date, 'AG', i.number, `${i.category} · ${i.supplier}`, [[ACCOUNTS.agencyCosts, i.ttc, 0], [acF(i.supplier), 0, i.ttc]])
        else push(`facture-${i.id}`, i.date, 'AC', i.number, `${i.category} · ${i.supplier}`, [[i.payer === 'recuperable' ? acT(lot?.tenantId ?? undefined) : acO(i.ownerId), i.ttc, 0], [credit, 0, i.ttc]])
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
      const counter: readonly [string, string] =
        m.kind === 'facture' ? acF(inv?.supplier ?? 'Fournisseur') : m.kind === 'reversement' ? acO(m.ownerId) : m.kind === 'frais_bancaires' ? ACCOUNTS.bankFees : m.kind === 'honoraires' ? ACCOUNTS.fees : m.kind === 'depot' ? ACCOUNTS.deposits : ACCOUNTS.suspense
      push(ev, l.date, 'BQ', l.id.toUpperCase(), label, l.amount > 0 ? [[ACCOUNTS.bank, a, 0], [counter, 0, a]] : [[counter, a, 0], [ACCOUNTS.bank, 0, a]])
    })

    // 6. TVA de l'agence validée : liquidation de la période (collectée − déductible = à décaisser)
    vatReturns.forEach((v) => push(`tva-${v.period}`, v.validatedAt, 'AG', `TVA-${v.period}`, `TVA de l’agence · ${v.period}`, [[ACCOUNTS.vatOut, v.collected, 0], [ACCOUNTS.vatIn, 0, v.deductible], [ACCOUNTS.vatDue, 0, v.net]]))

    out.sort((a, b) => b.date.localeCompare(a.date))
    const debit = r2(out.reduce((a, e) => a + e.debit, 0))
    const credit = r2(out.reduce((a, e) => a + e.credit, 0))
    const balance = (prefix: string) => r2(out.filter((e) => e.account.startsWith(prefix)).reduce((a, e) => a + e.debit - e.credit, 0))
    return { entries: out, debit, credit, balanced: Math.abs(debit - credit) < 0.01, balance, byEvent: (id: string) => out.filter((e) => e.eventId === id) }
  }, [input, tenants, owners, invoices, lines, vatReturns])
}
