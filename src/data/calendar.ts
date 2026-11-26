/** Calendrier du mois de l'agence : réglages seuls (logique dans lib/monthCalendar). */
export interface MonthCalendar {
  /** Jour du mois où partent les avis d'échéance du mois suivant. */
  avisDay: number
  /** Jour du mois des reversements aux propriétaires. */
  reversementDay: number
  /** Rapprochement du mois : 0 = dernier jour du mois, sinon le jour N du mois suivant. */
  tiersDay: number
  /** Rapprochement bancaire : 0 = dernier jour du mois, sinon le jour N du mois suivant (relevé reçu). */
  bankDay: number
}
export const DEFAULT_CALENDAR: MonthCalendar = { avisDay: 25, reversementDay: 10, tiersDay: 0, bankDay: 5 }

