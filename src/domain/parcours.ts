/**
 * Parcours locatif (repris du prototype « Parcours locatif ») : 1 Candidat locataire · 2 Engagement de location · 3 Bail ·
 * 4 Avant l'entrée dans le bien. Le choix du lot se fait depuis la Carte.
 * L'état est enregistré par bien à chaque modification : on peut quitter (« Revenir plus tard ») et reprendre
 * au même endroit depuis la Carte ou la fiche du bien.
 */
import { create } from 'zustand'
import type { SentInfo } from '../screens/BailLibre'
import { newOwner, type OnbOwner } from './onboarding'

export const STEPS = [
  { t: 'Candidat locataire', done: 'Candidat retenu' },
  { t: 'Engagement de location', done: 'Engagement signé' },
  { t: 'Bail', done: 'Bail envoyé' },
  { t: 'Avant l’entrée dans le bien', done: 'Entrée préparée' },
] as const

export const newCand = (): OnbOwner => ({ ...newOwner(), part: '' })

/** Pièces du dossier proposées à chaque candidat (toutes facultatives), puis les « pièces en plus » ajoutées par l'agence. */
export const BASE_PIECES: [string, string][] = [
  ['fiche', 'Fiche de renseignement du locataire'],
  ['identite', 'Pièces d’identité'],
  ['domicile', 'Justificatif de domicile'],
]
export const piecesOf = (_o: OnbOwner, extra: { k: string; l: string }[] = []): [string, string][] => [...BASE_PIECES, ...extra.map((x) => [x.k, x.l] as [string, string])]
/** La pièce d'identité lue pour remplir la fiche est cochée d'office. */
export const idKey = (_o: OnbOwner) => 'identite'

/** Avant l'entrée dans le bien : aucun point bloquant ; chaque point (sauf les clés) peut recevoir son document. */
export const entreeItems = (bureau: boolean): { k: string; t: string; doc: string }[] => [
  { k: 'assurance', t: bureau ? 'Assurance multirisque' : 'Assurance habitation', doc: 'Attestation d’assurance' },
  { k: 'smeg', t: 'Contrat SMEG', doc: 'Contrat SMEG' },
  { k: 'enregistrement', t: 'Enregistrement du bail', doc: 'Bail enregistré' },
  { k: 'edl', t: 'État des lieux', doc: 'État des lieux' },
]

export interface ParcoursState {
  lotId: string
  /** Étape en cours (1 à 4) et étape la plus avancée atteinte. */
  step: number
  max: number
  cand: { list: (OnbOwner & { idRead?: boolean })[]; pieces: Record<number, Record<string, string>>; tab: number; extra?: Record<number, { k: string; l: string }[]> }
  /** Engagement : date de signature de l'engagement, date limite du bail, montant à verser ; 0 = rédaction, 1 = engagement envoyé. */
  eng: { dateSignature?: string; date: string; montant?: string; cond: Record<string, boolean>; sub: 0 | 1; sent: boolean; signe: boolean; paye?: boolean }
  bail?: SentInfo & { leaseId: string }
  cles: Record<string, boolean | string>
  /** Documents de l'étape 4 (nom du fichier), par point. */
  docs?: Record<string, string>
  savedAt: string
}
export const freshParcours = (lotId: string, societe = false): ParcoursState => ({
  lotId,
  step: 1,
  max: 1,
  cand: { list: [{ ...newCand(), type: societe ? 'societe' : 'personne' }], pieces: {}, tab: 0 },
  eng: { dateSignature: '', date: '', montant: '', cond: {}, sub: 0, sent: false, signe: false, paye: false },
  docs: {},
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
      localStorage.removeItem(`locmate-bail-libre-${lotId}-step`)
    } catch {
      /* rien */
    }
  },
}))

/** Ce qui manque pour passer l'étape. Étapes 1 et 4 : rien n'est bloquant. Le bail (étape 3) a ses propres contrôles. */
export function stepNeeds(s: ParcoursState): string[] {
  const r: string[] = []
  if (s.step === 2) {
    if (s.eng.sub === 0) {
      if (!s.eng.dateSignature) r.push('date de signature de l’engagement locatif')
      if (!s.eng.date) r.push('date limite de signature du bail')
    } else {
      if (!s.eng.signe) r.push('engagement signé')
      if (!s.eng.paye) r.push('montant payé')
    }
  }
  if (s.step === 3 && !s.bail) r.push('envoi du bail')
  return r
}
