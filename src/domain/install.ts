/**
 * Installation d'une agence (parcours d'accueil en 7 étapes) : l'état est gardé dans le navigateur,
 * pour pouvoir s'arrêter et reprendre à l'écran exact. Ce qui n'est pas terminé est rappelé sur la Carte ;
 * tant que les soldes de départ ne sont pas validés, les reversements restent fermés.
 */
import { DEFAULT_CALENDAR, type MonthCalendar } from '../data/calendar'
import { create } from 'zustand'

export interface Install {
  /** Le parcours a été commencé (sinon : rien à rappeler, rien de fermé). */
  started: boolean
  /** Passé par le bouton de démonstration : aucun rappel, aucun verrou. */
  skipped: boolean
  /** Arrivé au bout (il peut rester des choses à terminer). */
  done: boolean
  step: string
  agency: { name: string; legal: string; address: string; rci: string; carte: string; phone: string; email: string }
  rci: boolean
  logo: boolean
  ways: string[]
  files: boolean
  read: boolean
  answers: Record<string, string>
  fixed: string[]
  bascule: string
  iban: string
  rate: string
  day: string
  rhythm: string
  avis: string
  /** Calendrier du mois : avis, reversements, rapprochements (repris dans Paramètres › Calendrier du mois). */
  cal: MonthCalendar
  soldes: 'none' | 'gap' | 'ok'
  soldesOk: boolean
}
export const freshInstall = (): Install => ({ started: false, skipped: false, done: false, step: '1', agency: { name: '', legal: '', address: '', rci: '', carte: '', phone: '', email: '' }, rci: false, logo: false, ways: [], files: false, read: false, answers: {}, fixed: [], bascule: '', iban: '', rate: '6', day: '1', rhythm: 'mensuel', avis: '20', cal: { ...DEFAULT_CALENDAR }, soldes: 'none', soldesOk: false })

const KEY = 'locmate-installation'
const load = (): Install => {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return d && typeof d === 'object' ? { ...freshInstall(), ...d } : freshInstall()
  } catch {
    return freshInstall()
  }
}
export const useInstall = create<{ i: Install; set: (p: Partial<Install>) => void; reset: () => void }>((set, get) => ({
  i: load(),
  set: (p) => {
    const i = { ...get().i, ...p }
    try {
      localStorage.setItem(KEY, JSON.stringify(i))
    } catch {
      /* stockage indisponible : l'état reste le temps de la session */
    }
    set({ i })
  },
  reset: () => get().set(freshInstall()),
}))

/** Questions que LocMate pose après la lecture des fichiers (une par écran). */
export const QUESTION_COUNT = 5
/** Nombre de biens importés auxquels il manque une information (démonstration). */
export const TO_COMPLETE = 9
export const installPending = (i: Install) => i.started && !i.skipped
/** Les opérations qui s'appuient sur les soldes de départ restent fermées tant qu'ils ne sont pas validés. */
export const financeLocked = (i: Install) => installPending(i) && !i.soldesOk
export const questionsLeft = (i: Install) => (i.read ? QUESTION_COUNT - Object.keys(i.answers).length : 0)
export const STEP_NAMES = ['Bienvenue', 'Votre agence', 'Votre portefeuille', 'Lecture et rangement', 'Vérification', 'Vos finances', 'Votre espace']
export const stepNumber = (step: string) => (step.startsWith('q') ? 4 : parseInt(step, 10) || 1)
