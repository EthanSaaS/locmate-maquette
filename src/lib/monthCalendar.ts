/**
 * Calendrier du mois de l'agence : les jours qu'elle a fixés pour envoyer les avis d'échéance, reverser aux
 * propriétaires, faire le rapprochement du mois (comptes des tiers) et le rapprochement bancaire.
 * Réglé à l'installation, modifiable dans Paramètres › Calendrier du mois. Sert au suivi chronologique
 * du mois (Finances) et aux alertes de la carte LocMate : le jour J, puis en retard tant que ce n'est pas fait.
 */
import { useMemo } from 'react'
import { PERIOD, TODAY, addMonths } from '../data/seed'
import { useStore } from '../store/store'
import { monthName } from './finance'
import { useMetrics } from './selectors'

export { DEFAULT_CALENDAR, calState, fullCalendar, type CalState, type MonthCalendar } from '../data/calendar'
import { calState, fullCalendar, type CalState, type MonthCalendar } from '../data/calendar'

export type CalKind = 'avis' | 'releve' | 'reversement' | 'tiers' | 'bank'
export interface CalEvent {
  key: string
  kind: CalKind
  /** Dernier jour de l'étape : au-delà, elle est en retard. */
  date: string
  /** Premier jour de la fenêtre (avis, reversements) ; absent pour une date unique. */
  from?: string
  label: string
  /** Mois concerné (avis : mois appelé ; rapprochements : mois rapproché). */
  period: string
  state: CalState
  to: string
}

const pad = (n: number) => String(n).padStart(2, '0')
const lastDay = (p: string) => new Date(Number(p.slice(0, 4)), Number(p.slice(5, 7)), 0).getDate()
const dayIn = (p: string, d: number) => `${p}-${pad(Math.min(Math.max(1, d), lastDay(p)))}`
const shift = (p: string, k: number) => addMonths(`${p}-01`, k).slice(0, 7)
const short = (p: string) => monthName(p).split(' ')[0]
/** « d’octobre », « de novembre » */
export const ofMonth = (p: string) => (/^[aeiouyàâéèêh]/i.test(short(p)) ? `d’${short(p)}` : `de ${short(p)}`)
/** Date d'un rapprochement du mois p selon le réglage (0 = fin du mois p, N = le N du mois suivant). */
const closingDate = (p: string, day: number) => (day === 0 ? dayIn(p, 31) : dayIn(shift(p, 1), day))

/** Jour d'envoi des avis du mois suivant (calendrier de l'agence) et début de l'alerte des révisions de loyer, 7 jours avant. */
export const REVISION_ALERT_DAYS = 7
export function avisDates(cal: MonthCalendar, period = PERIOD) {
  const send = dayIn(period, cal.avisDay)
  const d = new Date(`${send}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - REVISION_ALERT_DAYS)
  return { send, revisionsFrom: d.toISOString().slice(0, 10), nextPeriod: `${shift(period, 1)}-01` }
}

export const dayLabel = (day: number, closing?: boolean) => (closing ? (day === 0 ? 'le dernier jour du mois' : `le ${day === 1 ? '1er' : day} du mois suivant`) : `le ${day === 1 ? '1er' : day} du mois`)

/** Les dates du mois en cours (et le rapprochement du mois précédent s'il tombe ce mois-ci), avec leur état. */
export function useMonthCalendar() {
  const cal = fullCalendar(useStore((s) => s.monthCalendar))
  const done = useStore((s) => s.calendarDone)
  const closed = useStore((s) => s.closedPeriods)
  const m = useMetrics()
  return useMemo(() => {
    const prev = shift(PERIOD, -1)
    const next = shift(PERIOD, 1)
    // Mois antérieurs à la démonstration : repris à la migration, donc faits
    const isDone = (kind: CalKind, p: string) => {
      if (done[`${kind}-${p}`]) return true
      if (kind === 'tiers') return closed.includes(p) || p < PERIOD
      if (kind === 'bank') return p < PERIOD
      if (kind === 'reversement') return m.pendingReversements === 0
      // Relevés : fait quand tous les relevés créés sont validés
      if (kind === 'releve') return m.releveReady === 0
      return false
    }
    const make = (kind: CalKind, date: string, p: string, label: string, to: string, from?: string): CalEvent => ({
      key: `${kind}-${p}`, kind, date, from, period: p, label, to, state: calState(isDone(kind, p), date, TODAY, from),
    })
    const events: CalEvent[] = [
      make('releve', dayIn(PERIOD, 31), PERIOD, 'Relevés de gestion à valider', '/argent?vue=proprietaires&sous=releves', dayIn(PERIOD, cal.releveDay)),
      make('reversement', dayIn(PERIOD, cal.reversementDay), PERIOD, 'Reversements aux propriétaires', '/argent?vue=proprietaires&sous=reversements', dayIn(PERIOD, cal.reversementFrom)),
      make('avis', dayIn(PERIOD, cal.avisTo), next, `Avis d’échéance ${ofMonth(next)}`, '/argent?vue=loyers&sous=echeances', dayIn(PERIOD, cal.avisDay)),
      make('tiers', closingDate(PERIOD, cal.tiersDay), PERIOD, `Rapprochement ${ofMonth(PERIOD)}`, '/argent?vue=mois&sous=controles'),
      make('bank', closingDate(PERIOD, cal.bankDay), PERIOD, `Rapprochement bancaire ${ofMonth(PERIOD)}`, '/argent?vue=mois&sous=banque'),
    ]
    // Rapprochements du mois précédent fixés au début de ce mois-ci
    if (cal.tiersDay > 0) events.push(make('tiers', closingDate(prev, cal.tiersDay), prev, `Rapprochement ${ofMonth(prev)}`, '/argent?vue=mois&sous=controles'))
    if (cal.bankDay > 0) events.push(make('bank', closingDate(prev, cal.bankDay), prev, `Rapprochement bancaire ${ofMonth(prev)}`, '/argent?vue=mois&sous=banque'))
    events.sort((a, b) => a.date.localeCompare(b.date))
    // Alertes : le jour J, puis en retard tant que ce n'est pas fait
    const alerts = events.filter((e) => e.state === 'aujourdhui' || e.state === 'retard')
    return { cal, events, alerts }
  }, [cal.avisDay, cal.avisTo, cal.releveDay, m.releveReady, cal.reversementFrom, cal.reversementDay, cal.tiersDay, cal.bankDay, done, closed, m.pendingReversements])
}
