/**
 * CORRIGER UNE OPÉRATION PASSÉE : les règles du produit, sans écran, à reprendre telles quelles.
 * Décidées avec le fondateur les 02 et 03/12/2026. Tests : src/lib/corrections.test.ts. Fiche : base-locmate COMPTA-CORRECTIONS.
 *
 * 1. Rien n'est supprimé. Une correction annule ce qui a été passé (contre-passation) et passe la bonne écriture.
 *    L'ancienne ligne reste visible, barrée, avec un lien vers sa correction.
 * 2. Le motif est obligatoire (5 caractères au moins). L'auteur et la date sont enregistrés sur l'opération
 *    elle-même (son historique). Pas de journal des corrections à part.
 * 3. La banque ne change jamais : une ligne de relevé bancaire est un fait. On change seulement ce à quoi elle est
 *    rattachée. Une correction ne mouvemente donc jamais 512100 : c'est une OD entre comptes de lots (467).
 * 4. Mois non validé : la correction se passe dans ce mois-là. Mois validé (rapprochement clôturé, ou relevé de gestion
 *    du propriétaire validé) : il ne change plus ; la correction se passe sur le mois en cours, avec « corrige <mois> »,
 *    et apparaît sur le prochain relevé de gestion et le prochain avis. Les documents déjà envoyés ne changent pas.
 * 5. Une correction de montant ne passe aucune écriture bancaire : elle change ce qui est dû (relevé, avis).
 *    Seule une réaffectation (mauvais locataire, lot, propriétaire ou mois) déplace de l'argent entre comptes.
 * 6. Trop-perçu : reporté par défaut sur l'avis suivant du locataire (déduit du total à régler). L'agence peut
 *    choisir de le rembourser à la place. Côté propriétaire, un trop versé est déduit du relevé suivant.
 */
import type { Correction, CorrectionLeg, Echeance } from '../data/types'
import { monthName, r2, shiftPeriod, totalOf } from './finance'

export const MIN_REASON = 5

/** Le motif est obligatoire : la correction ne s'enregistre pas sans lui. */
export const reasonMissing = (reason: string) => reason.trim().length < MIN_REASON

/** Un mois est validé pour un propriétaire quand le rapprochement du mois est clôturé, ou son relevé de gestion validé. */
export function isValidated(v: { closedPeriods: string[]; statementsGenerated: Record<string, string> }, ownerId: string | undefined, period: string) {
  return v.closedPeriods.includes(period) || (!!ownerId && !!v.statementsGenerated[`${ownerId}-${period}`])
}

/**
 * Mois où passe la correction (relevé et avis qui la portent).
 * - mois d'origine non validé : ce mois-là ;
 * - validé : le mois en cours, ou le suivant si c'est le mois en cours qui est validé.
 */
export function postingPeriod(origin: string, validated: boolean, current: string): { period: string; corrects?: string } {
  if (!validated) return { period: origin }
  const next = shiftPeriod(origin, 1)
  return { period: next > current ? next : current, corrects: origin }
}

const de = (p: string) => {
  const m = monthName(p).split(' ')[0]
  return /^[aeiouyàâéèêh]/i.test(m) ? `d’${m}` : `de ${m}`
}
/** « de Faure », « d’Emma Girard » : élision devant une voyelle. */
export const deName = (name: string) => (/^[aeiouyàâéèêh]/i.test(name) ? `d’${name}` : `de ${name}`)
/** « de novembre 2026 », « d’octobre 2026 » */
export const deMonth = (p: string) => `${de(p)} ${p.slice(0, 4)}`
/** « corrige octobre 2026 » : la mention portée par toute correction d'un mois validé. */
export const correctsMention = (origin: string) => `corrige ${monthName(origin)}`
/** Libellé de la ligne sur le relevé ou l'avis suivant : « Correction d’octobre · … ». */
export const correctionLine = (origin: string | undefined, what: string) => (origin ? `Correction ${de(origin)} · ${what}` : what)

/** Écriture d'une correction, une ligne par compte touché. */
export interface CorrectionRow {
  account: string
  accountName: string
  debit: number
  credit: number
  lotId?: string
  ownerId?: string
  label: string
}

/**
 * Écriture d'une correction : la contre-passation de l'écriture d'origine (chaque jambe au sens inverse), puis la
 * nouvelle. Une seule pièce, en OD, datée du jour de la correction. Les jambes portent un montant + au crédit, − au débit.
 */
export function correctionRows(legs: { before: CorrectionLeg[]; after: CorrectionLeg[] }, mention?: string): CorrectionRow[] {
  const row = (l: CorrectionLeg, sign: 1 | -1, prefix: string): CorrectionRow => {
    const v = r2(l.amount * sign)
    return { account: l.account, accountName: l.accountName, debit: v < 0 ? -v : 0, credit: v > 0 ? v : 0, lotId: l.lotId, ownerId: l.ownerId, label: `${prefix} · ${l.label}${mention ? ` · ${mention}` : ''}` }
  }
  return [...legs.before.map((l) => row(l, -1, 'Contre-passation')), ...legs.after.map((l) => row(l, 1, 'Correction'))]
}

/** Ce qui empêche d'enregistrer : motif absent, écriture déséquilibrée, ou banque touchée. */
export function correctionErrors(c: { reason: string; legs?: { before: CorrectionLeg[]; after: CorrectionLeg[] } }) {
  const errors: string[] = []
  if (reasonMissing(c.reason)) errors.push('Motif obligatoire')
  if (c.legs) {
    const sum = (ls: CorrectionLeg[]) => r2(ls.reduce((a, l) => a + l.amount, 0))
    if (Math.abs(sum(c.legs.before) - sum(c.legs.after)) > 0.004) errors.push('Écriture déséquilibrée : la correction ne peut pas changer le montant passé en banque')
    if ([...c.legs.before, ...c.legs.after].some((l) => l.account.startsWith('512'))) errors.push('La banque ne se corrige pas : seule l’affectation change')
  }
  return errors
}

/**
 * Réaffecter un paiement reçu (mauvais locataire, lot, propriétaire ou mois).
 * L'argent était au crédit du compte du lot d'origine : on le retire (débit) et on le porte au bon lot (crédit).
 * Même lot (mauvais mois, même locataire) : les deux jambes portent sur le même compte, l'écriture reste pour la trace.
 */
export function reassignLegs(amount: number, from: Omit<CorrectionLeg, 'amount'>, to: Omit<CorrectionLeg, 'amount'>) {
  return { before: [{ ...from, amount: r2(amount) }], after: [{ ...to, amount: r2(amount) }] }
}

/** Lignes de paiement posées par une réaffectation : − sur l'avis d'origine, + sur le bon avis. Datées du jour. */
export function reassignPayments(p: { amount: number; date: string; bankLineId?: string; correctionId: string; statementPeriod?: string }) {
  const base = { date: p.date, mode: 'Virement' as const, confirmed: true, bankLineId: p.bankLineId, correctionId: p.correctionId, statementPeriod: p.statementPeriod }
  return { reverse: { ...base, amount: -r2(p.amount) }, apply: { ...base, amount: r2(p.amount) } }
}

/** Charge du lot corrigée : la différence revient au propriétaire (+) ou lui est reprise (−). */
export const amountDelta = (before: number, after: number) => r2(before - after)

/** Trop-perçu d'un avis : ce qui a été payé au-delà du total appelé. */
export const excessOf = (e: Echeance) => r2(Math.max(0, e.payments.reduce((a, p) => a + p.amount, 0) - totalOf(e)))

/**
 * Sommes reportées sur l'avis d'un mois (règle par défaut : le trop-perçu va à l'avis suivant).
 * - les trop-perçus des avis précédents du locataire, sauf ceux que l'agence a choisi de rembourser ;
 * - les sommes à rendre au locataire passées par une correction de ce mois-là.
 * Chaque montant est déduit du total à régler de l'avis.
 */
export function tenantCredits(echeances: Echeance[], corrections: Correction[], tenantId: string, avisPeriod: string) {
  const out: { label: string; amount: number }[] = []
  echeances
    .filter((e) => e.tenantId === tenantId && e.period < avisPeriod && !e.excessRefund)
    .forEach((e) => {
      const x = excessOf(e)
      if (x > 0.004) out.push({ label: `Trop-perçu sur l’avis ${de(e.period)} ${e.period.slice(0, 4)}, reporté`, amount: x })
    })
  corrections
    .filter((c) => c.tenantId === tenantId && c.period === avisPeriod && (c.tenantAmount ?? 0) > 0)
    .forEach((c) => out.push({ label: c.label, amount: c.tenantAmount! }))
  return out
}
