/**
 * Calendrier du mois de l'agence : réglages seuls (logique dans lib/monthCalendar).
 * Rien ne se fait à la même date pour tous : l'avis et le reversement sont des fenêtres de dates (du … au …),
 * les loyers arrivent petit à petit et chaque propriétaire est reversé quand ses loyers sont là.
 */
export interface MonthCalendar {
  /** Premier jour de la fenêtre d'envoi des avis d'échéance du mois suivant. */
  avisDay: number
  /** Dernier jour de la fenêtre d'envoi des avis (absent = un seul jour, avisDay). */
  avisTo?: number
  /** À partir de ce jour, le relevé de gestion d'un propriétaire se crée dès que son loyer est reçu (absent = le 1er). */
  releveDay?: number
  /** Premier jour de la fenêtre des reversements aux propriétaires (absent = le 1er). */
  reversementFrom?: number
  /** Dernier jour de la fenêtre des reversements : au-delà, l'étape est en retard. */
  reversementDay: number
  /** Rapprochement du mois : 0 = dernier jour du mois, sinon le jour N du mois suivant. */
  tiersDay: number
  /** Rapprochement bancaire : 0 = dernier jour du mois, sinon le jour N du mois suivant (relevé reçu). */
  bankDay: number
}
export const DEFAULT_CALENDAR: MonthCalendar = { avisDay: 20, avisTo: 25, releveDay: 1, reversementFrom: 1, reversementDay: 8, tiersDay: 0, bankDay: 5 }
/** Réglage complet : un calendrier enregistré avant les fenêtres de dates reçoit les valeurs par défaut manquantes. */
export const fullCalendar = (c: Partial<MonthCalendar> | undefined): Required<MonthCalendar> => {
  const m = { ...DEFAULT_CALENDAR, ...c } as MonthCalendar
  return { ...m, releveDay: m.releveDay ?? 1, avisTo: Math.max(m.avisTo ?? m.avisDay, m.avisDay), reversementFrom: Math.min(m.reversementFrom ?? 1, m.reversementDay) }
}

export type CalState = 'fait' | 'aujourdhui' | 'retard' | 'a_venir'

/**
 * État d'une étape du calendrier. Une fenêtre (du … au …) est « en cours » entre ses deux dates et « en retard »
 * seulement après la dernière ; une date unique est « aujourd'hui » le jour J.
 */
export function calState(done: boolean, end: string, today: string, from?: string): CalState {
  if (done) return 'fait'
  if (from && from < end) return today > end ? 'retard' : today >= from ? 'aujourdhui' : 'a_venir'
  return end === today ? 'aujourdhui' : end < today ? 'retard' : 'a_venir'
}

