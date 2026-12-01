/**
 * Jour de la démo (édition MVP) : le présentateur avance la date du jour dans le mois, les données restent
 * les mêmes. Les alertes du calendrier du mois, les avis d'échéance et les révisions apparaissent alors
 * comme à cette date. Les écrans sont remontés à chaque changement (clé de <Routes>, App.tsx).
 */
import { create } from 'zustand'
import { START_DAY, setDemoToday } from '../data/seed'
import { useStore } from '../store/store'

const KEY = 'locmate-demo-day'
const saved = (() => {
  try {
    const d = sessionStorage.getItem(KEY)
    return d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= START_DAY ? d : null
  } catch {
    return null
  }
})()
if (saved) setDemoToday(saved)

/** Jour demandé par le présentateur : une date, « avis » (jour d'envoi des avis) ou « debut ». */
export type DayTarget = string
const pad = (n: number) => String(n).padStart(2, '0')
export function resolveDay(t: DayTarget) {
  if (t === 'debut') return START_DAY
  if (t === 'avis') {
    const d = useStore.getState().monthCalendar.avisDay
    const day = `${START_DAY.slice(0, 8)}${pad(Math.min(d, 31))}`
    return day > START_DAY ? day : START_DAY
  }
  return /^\d{4}-\d{2}-\d{2}$/.test(t) && t >= START_DAY ? t : START_DAY
}

export const useDemoDay = create<{ day: string; setDay: (t: DayTarget) => void }>((set) => ({
  day: saved ?? START_DAY,
  setDay: (t) => {
    const day = resolveDay(t)
    setDemoToday(day)
    try {
      if (day === START_DAY) sessionStorage.removeItem(KEY)
      else sessionStorage.setItem(KEY, day)
    } catch {
      /* gardé pour la page */
    }
    set({ day })
  },
}))
