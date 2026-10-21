/**
 * Obligations légales liées à la vacance et à la remise en location (secteurs protégés de Monaco).
 * Délais et procédures indicatifs : à confirmer juridiquement avant tout usage réel.
 */
import type { Regime } from './types'

export type ObligationKind = 'declaration_vacance' | 'insertion_jdm'
export interface Obligation {
  id: string
  kind: ObligationKind
  lotId: string
  regime: Regime
  /** Date qui fait courir le délai (jour du départ). */
  from: string
  /** Échéance légale ; absente pour l'insertion, exigée avant toute signature. */
  due?: string
  status: 'a_faire' | 'fait'
  doneAt?: string
  /** Référence : n° d'enregistrement, n° de parution au Journal de Monaco. */
  ref?: string
  by?: string
}

export const OBLIGATION: Record<ObligationKind, { label: string; detail: string }> = {
  declaration_vacance: { label: 'Déclarer la vacance à la Direction de l’Habitat', detail: 'Déclaration du logement libéré' },
  insertion_jdm: { label: 'Publier l’offre de location au Journal de Monaco', detail: 'Insertion préalable, pour que les personnes prioritaires puissent postuler, avant tout contrat' },
}

/** Délai de déclaration après le départ : 8 jours (loi n° 887), 1 mois (loi n° 1.235). À confirmer. */
export const DECLARATION_DELAY: Partial<Record<Regime, { days?: number; months?: number; label: string; law: string }>> = {
  loi887: { days: 8, label: '8 jours', law: 'loi n° 887' },
  protege: { months: 1, label: '1 mois', law: 'loi n° 1.235' },
}
/** Texte du rappel affiché tant que la déclaration n'est pas faite (carte et notifications). */
export function vacancyReminder(o: Obligation, today: string) {
  const d = DECLARATION_DELAY[o.regime]
  const late = !!o.due && o.due < today
  const date = o.due ? new Date(o.due + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) : ''
  return { title: late ? 'Déclaration de vacance en retard' : 'Déclarer la vacance à l’Habitat', detail: `${late ? 'Limite dépassée' : 'Avant le'} ${date}${d ? ` · ${d.label} après le départ (${d.law})` : ''}`, late }
}
export const needsLegalSteps = (r?: Regime) => r === 'loi887' || r === 'protege'

export function declarationDue(regime: Regime, from: string) {
  const d = DECLARATION_DELAY[regime]
  if (!d) return undefined
  const x = new Date(from + 'T12:00:00')
  if (d.days) x.setDate(x.getDate() + d.days)
  if (d.months) x.setMonth(x.getMonth() + d.months)
  return x.toISOString().slice(0, 10)
}

/** Obligations créées automatiquement quand l'agence enregistre le départ d'un locataire. */
export function obligationsOnDeparture(lotId: string, regime: Regime, date: string, uid: () => string): Obligation[] {
  if (!needsLegalSteps(regime)) return []
  return [
    { id: uid(), kind: 'declaration_vacance', lotId, regime, from: date, due: declarationDue(regime, date), status: 'a_faire' },
    { id: uid(), kind: 'insertion_jdm', lotId, regime, from: date, status: 'a_faire' },
  ]
}

export const initialObligations: Obligation[] = [
  { id: 'ob-mir2c-decl', kind: 'declaration_vacance', lotId: 'mirabel-2C', regime: 'protege', from: '2026-09-22', due: '2026-10-22', status: 'fait', doneAt: '2026-09-28', ref: 'DH-2026-1184 (démo)', by: 'Camille Rinaldi' },
  { id: 'ob-mir2c-jdm', kind: 'insertion_jdm', lotId: 'mirabel-2C', regime: 'protege', from: '2026-09-22', status: 'a_faire' },
]
