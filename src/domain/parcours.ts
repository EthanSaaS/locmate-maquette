/**
 * Parcours locatif (repris du prototype « Parcours locatif ») : 1 Candidat locataire · 2 Engagement de location · 3 Bail ·
 * 4 Avant l'entrée dans le bien. Le choix du lot se fait depuis la Carte.
 * L'état est enregistré par bien à chaque modification : on peut quitter (« Revenir plus tard ») et reprendre
 * au même endroit depuis la Carte ou la fiche du bien.
 */
import { create } from 'zustand'
import type { SentInfo } from '../screens/BailLibre'
import { newOwner, ownerOk, type OnbOwner } from './onboarding'

export const STEPS = [
  { t: 'Candidat locataire', done: 'Candidat retenu' },
  { t: 'Engagement de location', done: 'Engagement signé' },
  { t: 'Bail', done: 'Bail envoyé' },
  { t: 'Avant l’entrée dans le bien', done: 'Entrée préparée' },
] as const

export const newCand = (): OnbOwner => ({ ...newOwner(), part: '' })

/** Pièces du dossier : la liste dépend du type de candidat ; toutes sont facultatives. */
export const piecesOf = (o: OnbOwner): [string, string][] =>
  o.type === 'societe'
    ? [
        ['signataire', 'Pièce d’identité du signataire'],
        ['statuts', 'Statuts'],
        ['immat', 'Extrait d’immatriculation'],
        ['pouvoirs', 'Pouvoirs du signataire'],
        ['garantie', 'Garantie (caution, dépôt ou garantie bancaire)'],
      ]
    : [
        ['identite', 'Pièce d’identité'],
        ['domicile', 'Justificatif de domicile'],
        ['revenus', 'Justificatifs de revenus ou d’activité'],
        ['garantie', 'Garant avec ses pièces, ou garantie bancaire'],
      ]
export const idKey = (o: OnbOwner) => (o.type === 'societe' ? 'signataire' : 'identite')

export interface ParcoursState {
  lotId: string
  /** Étape en cours (1 à 4) et étape la plus avancée atteinte. */
  step: number
  max: number
  cand: { list: (OnbOwner & { idRead?: boolean })[]; pieces: Record<number, Record<string, string>>; tab: number }
  eng: { date: string; cond: Record<string, boolean>; sub: 0 | 1; sent: boolean; signe: boolean }
  bail?: SentInfo & { leaseId: string }
  cles: Record<string, boolean | string>
  savedAt: string
}
export const freshParcours = (lotId: string, societe = false): ParcoursState => ({
  lotId,
  step: 1,
  max: 1,
  cand: { list: [{ ...newCand(), type: societe ? 'societe' : 'personne' }], pieces: {}, tab: 0 },
  eng: { date: '', cond: {}, sub: 0, sent: false, signe: false },
  cles: {},
  savedAt: new Date().toISOString(),
})

const KEY = 'locmate-parcours-locatif'
const load = (): Record<string, ParcoursState> => {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return d && typeof d === 'object' ? d : {}
  } catch {
    return {}
  }
}
const persist = (d: Record<string, ParcoursState>) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(d))
  } catch {
    /* stockage indisponible : le parcours reste le temps de la session */
  }
}
export const useParcours = create<{ all: Record<string, ParcoursState>; save: (s: ParcoursState) => void; clear: (lotId: string) => void }>((set, get) => ({
  all: load(),
  save: (s) => {
    const all = { ...get().all, [s.lotId]: { ...s, savedAt: new Date().toISOString() } }
    persist(all)
    set({ all })
  },
  clear: (lotId) => {
    const all = { ...get().all }
    delete all[lotId]
    persist(all)
    set({ all })
    try {
      localStorage.removeItem(`locmate-bail-libre-${lotId}`)
    } catch {
      /* rien */
    }
  },
}))

/** Ce qui manque pour passer l'étape (mêmes libellés que le prototype). Le bail (étape 3) a ses propres contrôles. */
export function stepNeeds(s: ParcoursState, blockKeys: [string, string][]): string[] {
  const r: string[] = []
  if (s.step === 1) s.cand.list.forEach((o, i) => !ownerOk(o) && r.push(s.cand.list.length > 1 ? `candidat ${i + 1}` : 'candidat'))
  if (s.step === 2) {
    if (!s.eng.date) r.push('date limite')
    if (s.eng.sub === 1 && !s.eng.signe) r.push('engagement signé')
  }
  if (s.step === 3 && !s.bail) r.push('envoi du bail')
  if (s.step === 4) {
    blockKeys.forEach(([k, l]) => !s.cles[k] && r.push(l.toLowerCase()))
    if (!s.cles.remise) r.push('clés remises')
  }
  return r
}
