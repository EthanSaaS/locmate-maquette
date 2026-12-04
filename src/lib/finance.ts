/**
 * Moteur de calcul de démonstration — déterministe et traçable.
 * Chaque montant est accompagné de son explication (assiette, taux, règle).
 * ⚠️ Règles fictives : à valider par un expert-comptable avant toute production.
 */
import { TODAY, daysBetween } from '../data/seed'
import type { Correction, Echeance, EcheanceStatus, Expense, Lease, Lot, Mandate, Reversement } from '../data/types'

export const r2 = (n: number) => Math.round(n * 100) / 100
/** Numéro de la facture d'honoraires d'un propriétaire pour un mois : HON-AAAA-MM-nn (nn = rang du propriétaire). */
export const feeInvoiceNumber = (period: string, owners: { id: string }[], ownerId: string) => `HON-${period}-${String(owners.findIndex((o) => o.id === ownerId) + 1).padStart(2, '0')}`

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
  /** Dépenses du locataire avancées sur le compte du propriétaire ce mois-ci, et celles remboursées. */
  advances: Expense[]
  reimbursed: Expense[]
  /** Réglées à part : pour information. */
  aside: Expense[]
  advancesNet: number
  net: number
  /** Loyers de mois précédents arrivés pendant la période (payés en retard) */
  late: { period: string; amount: number; date: string }[]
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

const MOIS_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
/** « octobre 2026 » pour la période 2026-10 : sert aux libellés comptables. */
export const monthName = (period: string) => `${MOIS_LONG[Number(period.slice(5, 7)) - 1]} ${period.slice(0, 4)}`
/** Mois « AAAA-MM » décalé de n mois. */
export const shiftPeriod = (period: string, n: number) => { const [y, m] = period.split('-').map(Number); const d = y * 12 + (m - 1) + n; return `${Math.floor(d / 12)}-${String((d % 12) + 1).padStart(2, '0')}` }
/** Période couverte par un avis : « octobre 2026 », ou « octobre à décembre 2026 » pour un loyer payé au trimestre. */
export const coveredName = (period: string, months = 1) => {
  if (months <= 1) return monthName(period)
  const end = shiftPeriod(period, months - 1)
  const [a, b] = [monthName(period), monthName(end)]
  return period.slice(0, 4) === end.slice(0, 4) ? `${a.split(' ')[0]} à ${b}` : `${a} à ${b}`
}

/**
 * Mois dans lequel un paiement est comptabilisé et reversé (règle validée par le cabinet) :
 * le mois où il arrive sur le relevé. Un loyer payé en retard compte dans le mois de son arrivée
 * (le propriétaire peut recevoir deux loyers le même mois, jamais deux fois le même).
 * Un loyer payé d'avance reste au compte du lot jusqu'au mois de son échéance.
 */
export const receiptMonth = (e: Echeance, p: Echeance['payments'][number]) =>
  // Ligne posée par une correction d'un mois validé : elle va au relevé suivant (lib/corrections.ts, règle 4)
  p.statementPeriod ?? (p.date.slice(0, 7) > e.period ? p.date.slice(0, 7) : e.period)

/** Encaissements d'un lot sur une période, quel que soit l'avis réglé, le plus ancien d'abord. */
export function receiptsOf(echeances: Echeance[], lotId: string, period: string) {
  return echeances
    .filter((e) => e.lotId === lotId)
    .sort((a, b) => a.period.localeCompare(b.period))
    .flatMap((e) => e.payments.filter((p) => receiptMonth(e, p) === period).map((p) => ({ e, p, late: e.period < period })))
}

/**
 * Règle validée : un paiement de loyer solde d'abord l'avis le plus ancien encore ouvert du locataire,
 * puis les suivants ; s'il dépasse tout ce qui est dû, l'excédent reste sur le dernier avis (trop-perçu).
 * Retourne la part de chaque avis, dans l'ordre.
 */
export function allocateOldestFirst(echeances: Echeance[], tenantId: string, amount: number, fallbackId?: string) {
  const open = echeances.filter((e) => e.tenantId === tenantId && dueOf(e) > 0.01).sort((a, b) => a.due.localeCompare(b.due))
  const parts: { echeanceId: string; amount: number }[] = []
  let rest = r2(amount)
  for (const e of open) {
    if (rest <= 0.004) break
    const part = r2(Math.min(rest, dueOf(e)))
    parts.push({ echeanceId: e.id, amount: part })
    rest = r2(rest - part)
  }
  if (rest > 0.004) {
    const last = parts.at(-1)
    if (last) last.amount = r2(last.amount + rest)
    else if (fallbackId) parts.push({ echeanceId: fallbackId, amount: rest })
  }
  return parts
}

/** Libellé d'une dépense sur un relevé : si elle est reprise d'un mois précédent, le dire. */
export function expenseLabel(x: Expense) {
  const month = (p: string) => monthName(p).split(' ')[0]
  if (!x.statementPeriod || x.statementPeriod === x.date.slice(0, 7)) return x.label
  return `${x.label} · du ${Number(x.date.slice(8, 10))} ${month(x.date.slice(0, 7))}, reprise sur le relevé ${/^[aeiouyàâéèêh]/i.test(month(x.statementPeriod)) ? 'd’' : 'de '}${month(x.statementPeriod)}`
}

export function lotStatement(s: StatementInput, lot: Lot, period: string): LotStatement {
  // Bien sans propriétaire (fiche minimale) : pas de mandat, donc pas d'honoraires
  const mandate = s.mandates.find((m) => m.ownerId === lot.ownerId) ?? NO_MANDATE
  const e = s.echeances.find((x) => x.lotId === lot.id && x.period === period)
  const called = e ? totalOf(e) : 0
  // Encaissé du mois : les paiements arrivés ce mois-ci, y compris un loyer d'un mois précédent payé en retard
  const receipts = receiptsOf(s.echeances, lot.id, period)
  const collected = r2(receipts.reduce((a, x) => a + x.p.amount, 0))
  // Imputation au prorata du TTC de chaque avis réglé (loyer / charges / TVA)
  let rentPart = 0
  let chargesPart = 0
  for (const { e: x, p } of receipts) {
    const t = totalOf(x)
    if (!t) continue
    rentPart += (p.amount * x.rent) / t
    chargesPart += (p.amount * x.charges) / t
  }
  rentPart = r2(rentPart)
  chargesPart = r2(chargesPart)
  const vatPart = r2(collected - rentPart - chargesPart)
  // Honoraires : taux du mandat sur le loyer (hors TVA du loyer) ; pas de plafond, pas de frais de tenue de compte
  const base = mandate.base === 'hc_encaisse' ? rentPart : mandate.base === 'cc_encaisse' ? r2(rentPart + chargesPart) : e ? e.rent : 0
  const commission = r2((base * mandate.rate) / 100)
  const commissionHT = r2(commission / (1 + mandate.vat / 100))
  const fees: FeeLine[] = []
  /*
   * RÈGLE (produit réel) — le relevé porte tout ce qui s'est passé sur le bien dans le mois, avec qui paie :
   * - à la charge du propriétaire : déduit du net ;
   * - à la charge du locataire : avancé sur le compte du propriétaire (déduit du net, « à rembourser par le locataire »),
   *   puis rendu le mois où le locataire rembourse ;
   * - saisi après la validation du relevé : repris sur le relevé suivant (`statementPeriod`), l'écriture reste à son mois ;
   * - réglé à part, hors compte du lot (`offAccount`) : mentionné pour information, ni déduit ni avancé, absent de l'avis.
   */
  const carried = (x: Expense) => (x.statementPeriod ?? x.date.slice(0, 7)) === period
  const exp = s.expenses.filter((x) => x.lotId === lot.id && !x.offAccount && x.nature === 'proprietaire' && carried(x))
  const advances = s.expenses.filter((x) => x.lotId === lot.id && !x.offAccount && x.nature === 'recuperable' && carried(x))
  const reimbursed = s.expenses.filter((x) => x.lotId === lot.id && !x.offAccount && x.nature === 'recuperable' && !!x.reimbursedAt && x.reimbursedAt.startsWith(period))
  const aside = s.expenses.filter((x) => x.lotId === lot.id && !!x.offAccount && x.nature !== 'agence' && carried(x))
  const advancesNet = r2(reimbursed.reduce((a, b) => a + b.amount, 0) - advances.reduce((a, b) => a + b.amount, 0))
  const net = r2(rentPart + vatPart - commission - exp.reduce((a, b) => a + b.amount, 0) + advancesNet)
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
    capped: false,
    fees,
    expenses: exp,
    advances,
    reimbursed,
    aside,
    advancesNet,
    net,
    late: receipts.filter((x) => x.late).map((x) => ({ period: x.e.period, amount: x.p.amount, date: x.p.date })),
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
  /** Remboursements du locataire moins avances faites pour lui (inclus dans le net). */
  advancesNet: number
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
  // Corrections globales (onglet « Corrections ») ; celles d'une opération (`nature`) agissent par leurs lignes (paiements, charges)
  const traced = (s.corrections ?? []).filter((c) => c.ownerId === ownerId && c.period === period && !c.nature)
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
    advancesNet: sum((l) => l.advancesNet),
    previousBalance,
    adjustments,
    adjustmentsTotal,
    depositsHeld,
    net: r2(lineNet + previousBalance + adjustmentsTotal),
    unpaid: sum((l) => (l.echeance ? Math.max(0, dueOf(l.echeance)) : 0)),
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
