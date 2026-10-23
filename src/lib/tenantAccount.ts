/**
 * Relevé de compte du locataire : tout ce qui lui a été appelé, ce qu'il a payé, et son solde, ligne par ligne.
 * Même source que les loyers et la comptabilité ; les paiements déclarés restent signalés jusqu'au relevé bancaire.
 */
import type { Echeance } from '../data/types'
import { loyersDeducted, type DepositSettlement } from './deposits'

export interface AccountRow {
  date: string
  label: string
  debit: number
  credit: number
  balance: number
  note?: string
}
const r2 = (n: number) => Math.round(n * 100) / 100
const MONTH = (p: string) => new Date(`${p}-01T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })

export function tenantAccountRows(echeances: Echeance[], settlement?: DepositSettlement, today?: string): AccountRow[] {
  const raw: Omit<AccountRow, 'balance'>[] = []
  for (const e of echeances) {
    if (today && e.due > today) continue
    raw.push({ date: e.due, label: `Avis d’échéance · ${MONTH(e.period)}`, debit: r2(e.rent + e.charges + (e.vat ?? 0)), credit: 0, note: `loyer ${e.rent} € · charges ${e.charges} €${e.vat ? ` · TVA ${e.vat} €` : ''}` })
    e.payments.forEach((p) => raw.push({ date: p.date, label: `Règlement · ${p.mode.toLowerCase()}`, debit: 0, credit: p.amount, note: p.confirmed === false ? 'déclaré, en attente du relevé bancaire' : undefined }))
  }
  if (settlement && settlement.status !== 'brouillon') {
    const l = loyersDeducted(settlement)
    if (l > 0) raw.push({ date: settlement.sentAt ?? settlement.departure, label: 'Retenue sur le dépôt de garantie', debit: 0, credit: l, note: 'loyers et charges dus, imputés sur le dépôt' })
  }
  raw.sort((a, b) => a.date.localeCompare(b.date) || b.debit - a.debit)
  let bal = 0
  return raw.map((r) => ((bal = r2(bal + r.debit - r.credit)), { ...r, balance: bal }))
}
