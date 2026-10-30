/**
 * Moteur de calcul de démonstration — déterministe et traçable.
 * Chaque montant est accompagné de son explication (assiette, taux, règle).
 * ⚠️ Règles fictives : à valider par un expert-comptable avant toute production.
 */
import { TODAY, daysBetween } from '../data/seed'
import type { Correction, Echeance, EcheanceStatus, Expense, Lease, Lot, Mandate, Reversement } from '../data/types'

export const r2 = (n: number) => Math.round(n * 100) / 100

export const paidOf = (e: Echeance) => e.payments.reduce((s, p) => s + p.amount, 0)
/** Total appelé TTC : loyer HT + charges + TVA éventuelle (figée sur l'échéance). */
export const totalOf = (e: Echeance) => r2(e.rent + e.charges + (e.vat ?? 0))
export const dueOf = (e: Echeance) => r2(totalOf(e) - paidOf(e))

export function statusOf(e: Echeance): EcheanceStatus {
  const paid = paidOf(e)
  if (paid >= totalOf(e)) return 'paye'
  if (paid > 0) return 'partiel'
  if (e.due > TODAY) return 'a_venir'
  return 'retard'
}
export const daysLate = (e: Echeance) => Math.max(0, daysBetween(e.due, TODAY))

export const baseLabels: Record<Mandate['base'], string> = {
  hc_encaisse: 'Loyer hors charges encaissé',
  cc_encaisse: 'Loyer charges comprises encaissé',
  hc_appele: 'Loyer hors charges appelé',
}

export interface FeeLine {
  label: string
  amount: number
  detail: string
}

export interface LotStatement {
  lot: Lot
  echeance?: Echeance
  called: number
  collected: number
  rentPart: number
  chargesPart: number
  /** TVA comprise dans les sommes encaissées : due par le propriétaire, reversée avec le loyer. */
  vatPart: number
  base: number
  baseLabel: string
  rate: number
  commission: number
  commissionHT: number
  commissionVAT: number
  capped: boolean
  fees: FeeLine[]
  expenses: Expense[]
  net: number
}

export interface StatementInput {
  lots: Lot[]
  echeances: Echeance[]
  expenses: Expense[]
  mandates: Mandate[]
  leases: Lease[]
  reversements: Reversement[]
  corrections?: Correction[]
}

const NO_MANDATE: Mandate = { id: '', ref: '', ownerId: '', signedAt: '', rate: 0, base: 'hc_encaisse', fees: [], exceptions: [], reversementDay: 10, vat: 20 }

export function lotStatement(s: StatementInput, lot: Lot, period: string): LotStatement {
  // Bien sans propriétaire (fiche minimale) : pas de mandat, donc pas d'honoraires
  const mandate = s.mandates.find((m) => m.ownerId === lot.ownerId) ?? NO_MANDATE
  const e = s.echeances.find((x) => x.lotId === lot.id && x.period === period)
  const called = e ? totalOf(e) : 0
  const collected = e ? paidOf(e) : 0
  // Imputation au prorata loyer / charges / TVA (règle paramétrable)
  const rentPart = e && called ? r2((collected * e.rent) / called) : 0
  const chargesPart = e && called ? r2((collected * e.charges) / called) : 0
  const vatPart = r2(collected - rentPart - chargesPart)
  // Honoraires toujours calculés sur des montants hors TVA du loyer
  const base = mandate.base === 'hc_encaisse' ? rentPart : mandate.base === 'cc_encaisse' ? r2(rentPart + chargesPart) : e ? e.rent : 0
  let commission = r2((base * mandate.rate) / 100)
  let capped = false
  if (mandate.cap && commission > mandate.cap) {
    commission = mandate.cap
    capped = true
  }
  const commissionHT = r2(commission / (1 + mandate.vat / 100))
  const fees: FeeLine[] = []
  for (const f of mandate.fees) {
    if (!e || collected === 0) continue
    if (f.unit === 'mois_lot') fees.push({ label: f.label, amount: f.amount, detail: `${f.amount} € par lot et par mois` })
    if (f.unit === 'pct') fees.push({ label: f.label, amount: r2((collected * f.amount) / 100), detail: `${f.amount} % des sommes encaissées` })
  }
  const exp = s.expenses.filter((x) => x.lotId === lot.id && x.date.startsWith(period) && x.nature === 'proprietaire')
  const net = r2(rentPart + vatPart - commission - fees.reduce((a, b) => a + b.amount, 0) - exp.reduce((a, b) => a + b.amount, 0))
  return {
    lot,
    echeance: e,
    called,
    collected,
    rentPart,
    chargesPart,
    vatPart,
    base,
    baseLabel: baseLabels[mandate.base],
    rate: mandate.rate,
    commission,
    commissionHT,
    commissionVAT: r2(commission - commissionHT),
    capped,
    fees,
    expenses: exp,
    net,
  }
}

export interface OwnerStatement {
  lines: LotStatement[]
  called: number
  collected: number
  rentCollected: number
  chargesKept: number
  vatCollected: number
  commission: number
  commissionHT: number
  fees: number
  expenses: number
  previousBalance: number
  adjustments: { label: string; amount: number; correctionId?: string }[]
  adjustmentsTotal: number
  depositsHeld: number
  net: number
  unpaid: number
}

export function ownerStatement(s: StatementInput, ownerId: string, period: string): OwnerStatement {
  const lines = s.lots.filter((l) => l.ownerId === ownerId).map((l) => lotStatement(s, l, period))
  const rev = s.reversements.find((r) => r.ownerId === ownerId && r.period === period)
  const sum = (f: (l: LotStatement) => number) => r2(lines.reduce((a, l) => a + f(l), 0))
  const traced = (s.corrections ?? []).filter((c) => c.ownerId === ownerId && c.period === period)
  const adjustments = [...(rev?.adjustments ?? []), ...traced.map((c) => ({ label: c.label, amount: c.amount, correctionId: c.id }))]
  const adjustmentsTotal = r2(adjustments.reduce((a, b) => a + b.amount, 0))
  const previousBalance = rev?.previousBalance ?? 0
  const lineNet = sum((l) => l.net)
  const depositsHeld = r2(
    s.leases.filter((l) => l.ownerId === ownerId && (l.status === 'actif' || l.status === 'preavis')).reduce((a, l) => a + l.deposit, 0),
  )
  return {
    lines,
    called: sum((l) => l.called),
    collected: sum((l) => l.collected),
    rentCollected: sum((l) => l.rentPart),
    chargesKept: sum((l) => l.chargesPart),
    vatCollected: sum((l) => l.vatPart),
    commission: sum((l) => l.commission),
    commissionHT: sum((l) => l.commissionHT),
    fees: sum((l) => l.fees.reduce((a, b) => a + b.amount, 0)),
    expenses: sum((l) => l.expenses.reduce((a, b) => a + b.amount, 0)),
    previousBalance,
    adjustments,
    adjustmentsTotal,
    depositsHeld,
    net: r2(lineNet + previousBalance + adjustmentsTotal),
    unpaid: sum((l) => l.called - l.collected),
  }
}

export function tenantBalance(echeances: Echeance[], tenantId: string) {
  return r2(
    echeances
      .filter((e) => e.tenantId === tenantId && e.due <= TODAY)
      .reduce((a, e) => a + dueOf(e), 0),
  )
}

/** Empreinte déterministe d'un calcul : mêmes entrées → même empreinte (vérifiable). */
export function fingerprint(parts: (string | number)[]) {
  let h = 2166136261
  for (const ch of parts.join('|')) {
    h ^= ch.charCodeAt(0)
    h = Math.imul(h, 16777619)
  }
  const hex = (h >>> 0).toString(16).toUpperCase().padStart(8, '0')
  return `${hex.slice(0, 4)}-${hex.slice(4)}`
}

// ── Rythme du bail : mensuel, trimestriel, annuel ─────────────────
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
/** Nombre de mois couverts par un avis d'échéance (1 par défaut). */
export const monthsOf = (e: Echeance) => e.months ?? 1
export const RHYTHM_LABEL: Record<number, string> = { 1: 'Mensuel', 3: 'Trimestriel', 12: 'Annuel' }
export const rhythmOf = (e: Echeance) => RHYTHM_LABEL[monthsOf(e)] ?? `${monthsOf(e)} mois`
/** Mois couverts par l'avis, ex. « oct. · nov. · déc. ». */
export function coverOf(e: Echeance) {
  const [y, m] = e.period.split('-').map(Number)
  const n = monthsOf(e)
  if (n === 1) return MOIS[m - 1]
  if (n === 12) return `${MOIS[m - 1]} ${y} → ${MOIS[(m + 10) % 12]} ${m === 1 ? y : y + 1}`
  return Array.from({ length: n }, (_, i) => MOIS[(m - 1 + i) % 12]).join(' · ')
}
/** Dernière période (AAAA-MM) couverte par l'avis. */
export function lastPeriodOf(e: Echeance) {
  const [y, m] = e.period.split('-').map(Number)
  const k = m - 1 + monthsOf(e) - 1
  return `${y + Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, '0')}`
}
/** L'avis couvre-t-il ce mois (sans être émis ce mois-là) ? Utile pour « couvert par le trimestre ». */
export const coversPeriod = (e: Echeance, period: string) => e.period <= period && lastPeriodOf(e) >= period
/** Part mensuelle de l'avis (loyer + charges + TVA d'un mois). */
export const monthlyOf = (e: Echeance) => r2(totalOf(e) / monthsOf(e))
/**
 * Règlement qui ne suit pas le contrat. Rien n'est décidé automatiquement :
 * - « un_mois » : le locataire a payé l'équivalent d'un ou plusieurs mois sur un avis qui en couvre davantage ;
 * - « trop_percu » : il a payé plus que l'avis, l'excédent est reporté sur l'avis suivant (avance du locataire) ;
 * - « autre_montant » : un montant partiel qui ne correspond à aucun nombre de mois.
 */
export function paymentGap(e: Echeance): { kind: 'un_mois' | 'trop_percu' | 'autre_montant'; monthsPaid?: number; extra?: number } | null {
  const paid = paidOf(e)
  const total = totalOf(e)
  if (paid > total + 0.01) return { kind: 'trop_percu', extra: r2(paid - total) }
  if (paid <= 0 || paid >= total - 0.01) return null
  const n = paid / monthlyOf(e)
  if (monthsOf(e) > 1 && Math.abs(n - Math.round(n)) < 0.01) return { kind: 'un_mois', monthsPaid: Math.round(n) }
  return monthsOf(e) > 1 ? { kind: 'autre_montant' } : null
}
