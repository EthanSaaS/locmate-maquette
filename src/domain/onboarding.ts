/**
 * Mise sous gestion d'un bien (parcours « Nouveau bien sous gestion ») : formulaire, validation du mandat, puis fiche du bien.
 * Repris du prototype « Nouveau bien sous gestion » : mêmes règles de saisie, mêmes textes.
 * Les brouillons (« Revenir plus tard ») sont gardés dans le navigateur et listés dans Biens.
 */
import { create } from 'zustand'
import { TODAY } from '../data/seed'
import { HABITATION, type Sector, type SheetKind } from './sheet'

// ── Propriétaires ──────────────────────────────────────────────────
export interface OnbOwner {
  /** Propriétaire déjà enregistré dans LocMate (fiche reprise), sinon une fiche est créée. */
  existingId?: string
  type: 'personne' | 'societe'
  part: string
  civ: '' | 'Madame' | 'Monsieur'
  prenom: string
  nom: string
  ne: string
  lieu: string
  nat: string
  adrNum: string
  adrVoie: string
  adrCp: string
  adrVille: string
  more: boolean
  email: string
  tel: string
  prof: string
  iban: string
  denom: string
  forme: string
  rci: string
  siege: string
  repNom: string
  repQualite: string
  /** Société : la personne qui la représente (« Représentée par »), avec une identité complète. */
  rep?: Rep
}
/** Représentant d'une société : mêmes champs qu'une personne physique, plus sa qualité. */
export interface Rep {
  civ: '' | 'Madame' | 'Monsieur'
  nom: string
  prenom: string
  ne: string
  lieu: string
  nat: string
  qualite: string
}
export const newRep = (): Rep => ({ civ: '', nom: '', prenom: '', ne: '', lieu: '', nat: '', qualite: '' })
export const newOwner = (): OnbOwner => ({ type: 'personne', part: '100', civ: '', prenom: '', nom: '', ne: '', lieu: '', nat: '', adrVoie: '', adrNum: '', adrCp: '98000', adrVille: 'Monaco', more: false, email: '', tel: '', prof: '', iban: '', denom: '', forme: '', rci: '', siege: '', repNom: '', repQualite: '' })
export const ownerName = (o: OnbOwner) => (o.type === 'societe' ? o.denom.trim() : [o.prenom, o.nom].map((x) => x.trim()).filter(Boolean).join(' '))
export const ownersLabel = (a: { type: 'personne' | 'societe'; denom: string; prenom: string; nom: string }[]) => {
  const n = a.map((o) => ownerName(o as OnbOwner)).filter(Boolean)
  return n.length > 1 ? n.slice(0, -1).join(', ') + ' et ' + n[n.length - 1] : n[0] || ''
}
export const ownerOk = (o: OnbOwner) => (o.type === 'societe' ? !!o.denom.trim() : !!(o.prenom.trim() && o.nom.trim()))
export const fmtPct = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',')
export function partsInfo(a: OnbOwner[]) {
  const v = a.map((o) => parseFloat(String(o.part).replace(',', '.')))
  const total = Math.round(v.reduce((x, y) => x + (isFinite(y) ? y : 0), 0) * 100) / 100
  if (v.some((x) => !(x > 0))) return { ok: false, total, msg: 'Indiquez une part supérieure à 0 % pour chaque propriétaire.' }
  if (Math.abs(total - 100) > 0.001) return { ok: false, total, msg: 'Le total des parts doit faire 100 % (actuellement ' + fmtPct(total) + ' %).' }
  return { ok: true, total, msg: '' }
}
export function splitParts(a: OnbOwner[]): OnbOwner[] {
  const n = a.length
  const base = Math.floor(1000 / n) / 10
  return a.map((o, i) => ({ ...o, part: String(i < n - 1 ? base : Math.round((100 - base * (n - 1)) * 10) / 10) }))
}

/** Pièces d'identité de démonstration : la lecture automatique est simulée, l'agent vérifie. */
export const DEMO_ID_PERSONNE: Partial<OnbOwner>[] = [
  { civ: 'Madame', prenom: 'Giulia', nom: 'Rossi', ne: '1968-04-12', lieu: 'Gênes', nat: 'italienne', adrNum: '12', adrVoie: 'Avenue de Grande-Bretagne', adrCp: '98000', adrVille: 'Monaco' },
  { civ: 'Monsieur', prenom: 'Marco', nom: 'Bianchi', ne: '1961-09-03', lieu: 'Turin', nat: 'italienne', adrNum: '7', adrVoie: 'Via Roma', adrCp: '10121', adrVille: 'Torino' },
  { civ: 'Madame', prenom: 'Claire', nom: 'Dupont', ne: '1975-11-21', lieu: 'Nice', nat: 'française', adrNum: '4', adrVoie: 'Rue Grimaldi', adrCp: '98000', adrVille: 'Monaco' },
]
export const DEMO_ID_SOCIETE: Partial<OnbOwner>[] = [
  { denom: 'SCI Mirabel Patrimoine', forme: 'SCI', rci: '19 S 07312', siege: '9 avenue Princesse Grace, 98000 Monaco', repNom: 'M. Luca Gastaldi', repQualite: 'Gérant', rep: { civ: 'Monsieur', nom: 'Gastaldi', prenom: 'Luca', ne: '1966-02-19', lieu: 'Monaco', nat: 'monégasque', qualite: 'Gérant' } },
  { denom: 'Delta Patrimoine SAM', forme: 'SAM', rci: '08 S 04518', siege: '2 rue du Gabian, 98000 Monaco', repNom: 'Mme Anna Conti', repQualite: 'Administrateur délégué', rep: { civ: 'Madame', nom: 'Conti', prenom: 'Anna', ne: '1974-08-03', lieu: 'Milan', nat: 'italienne', qualite: 'Administrateur délégué' } },
]

/** Candidats locataires de démonstration (lecture simulée de la pièce d'identité ou de l'extrait RCI). */
export const DEMO_ID_CANDIDAT: Partial<OnbOwner>[] = [
  { civ: 'Monsieur', prenom: 'Julien', nom: 'Marchetti', ne: '1990-02-14', lieu: 'Lyon', nat: 'française', adrNum: '18', adrVoie: 'Rue de la République', adrCp: '69002', adrVille: 'Lyon' },
  { civ: 'Madame', prenom: 'Sofia', nom: 'Conti', ne: '1992-07-09', lieu: 'Milan', nat: 'italienne', adrNum: '5', adrVoie: 'Via Torino', adrCp: '20123', adrVille: 'Milano' },
]
export const DEMO_ID_CANDIDAT_SOCIETE: Partial<OnbOwner>[] = [{ denom: 'Atlas Conseil SAM', forme: 'SAM', rci: '12 S 05678', siege: '3 avenue de Fontvieille, 98000 Monaco', repNom: 'M. Paul Garnier', repQualite: 'Directeur', rep: { civ: 'Monsieur', nom: 'Garnier', prenom: 'Paul', ne: '1977-05-28', lieu: 'Nice', nat: 'française', qualite: 'Directeur' } }]

// ── Formulaire ─────────────────────────────────────────────────────
export interface OnbForm {
  secteur: Sector | ''
  typeBien: SheetKind | ''
  adrNum: string
  adrVoie: string
  adrCp: string
  adrVille: string
  /** Immeuble nouveau pour LocMate : nom et année de construction (immeuble connu : repris). */
  buildingName: string
  built: number
  lot: string
  etage: string
  owners: OnbOwner[]
  mode: '' | 'import' | 'create'
  mandat: 'gestion' | 'location'
  duree: string
  honoraires: string
  pdfName: string
  pdfSize: number
  pdfErr: string
  echeance: string
}
export const freshForm = (): OnbForm => ({ secteur: '', typeBien: '', adrNum: '', adrVoie: '', adrCp: '98000', adrVille: 'Monaco', buildingName: '', built: 1985, lot: '', etage: '', owners: [newOwner()], mode: '', mandat: 'gestion', duree: '', honoraires: '10', pdfName: '', pdfSize: 0, pdfErr: '', echeance: '' })

export const isHousing = (k: SheetKind | '') => !!k && HABITATION.includes(k)
export const iso = (d: Date) => d.toISOString().slice(0, 10)
const today = () => new Date(TODAY + 'T12:00:00')
/** Fin d'un mandat créé : aujourd'hui + durée en années. */
export const mandatFin = (f: Pick<OnbForm, 'duree'>) => {
  const d = today()
  d.setMonth(d.getMonth() + Math.round((+f.duree || 0) * 12))
  return iso(d)
}
/** Lecture simulée de la fin de validité dans le PDF importé (démo : un nom contenant « expiré » donne un mandat échu). */
export function lireFin(name: string) {
  if (/expir|p[ée]rim/i.test(name)) return '2025-06-30'
  const d = today()
  d.setFullYear(d.getFullYear() + 3)
  return iso(d)
}
export const isValid = (fin: string) => !!fin && new Date(fin + 'T12:00:00') >= today()
export const fullAddress = (f: Pick<OnbForm, 'adrNum' | 'adrVoie'>) => ((f.adrNum.trim() ? f.adrNum.trim() + ' ' : '') + f.adrVoie.trim()).trim()

/** Ce qui manque pour enregistrer (même ordre et mêmes libellés que le prototype). */
export function createMissing(f: OnbForm, place: { monaco: boolean; needsName: boolean }) {
  const r: string[] = []
  if (!f.typeBien) r.push('type de bien')
  if (isHousing(f.typeBien) && !f.secteur) r.push('secteur')
  if (!(f.adrVoie.trim() && f.adrCp.trim() && f.adrVille.trim())) r.push('adresse')
  else if (!place.monaco) r.push('une adresse à Monaco')
  else if (place.needsName && !f.buildingName.trim()) r.push('nom de l’immeuble')
  f.owners.forEach((o, i) => {
    if (!ownerOk(o)) r.push(f.owners.length > 1 ? 'propriétaire ' + (i + 1) : 'propriétaire')
  })
  if (!partsInfo(f.owners).ok) r.push('total des parts à 100 %')
  if (!f.mode) r.push('mandat à importer ou à créer')
  else if (f.mode === 'import') {
    if (!f.pdfName) r.push('PDF du mandat')
    else if (!isValid(f.echeance)) r.push('mandat en cours de validité')
  } else {
    if (!(+f.duree > 0)) r.push('durée du mandat')
    if (String(f.honoraires).trim() === '' || !(+f.honoraires >= 0)) r.push('honoraires')
  }
  return r
}

// ── Mandat enregistré sur le bien ──────────────────────────────────
export type LotMandateStatus = 'envoye' | 'signe' | 'importe'
export const MANDATE_STATUS_LABEL: Record<LotMandateStatus, string> = { envoye: 'Envoyé à la signature', signe: 'Signé', importe: 'Importé' }
export interface LotMandate {
  type: 'gestion' | 'location'
  source: 'cree' | 'pdf'
  /** Durée en années (mandat créé dans LocMate). */
  duree?: number
  debut: string
  fin: string
  /** Honoraires en % (mandat créé). */
  honoraires?: number
  fichier?: string
  statut: LotMandateStatus
}
export const MANDATE_KIND_LABEL = { gestion: 'Gestion', location: 'Location seule' } as const
/** Propriétaires saisis dans le parcours, avec leurs parts (le premier est le propriétaire du bien dans LocMate). */
export type CoOwner = Pick<OnbOwner, 'type' | 'part' | 'civ' | 'prenom' | 'nom' | 'ne' | 'lieu' | 'nat' | 'adrNum' | 'adrVoie' | 'adrCp' | 'adrVille' | 'denom' | 'forme' | 'rci' | 'siege' | 'repNom' | 'repQualite'> & { ownerId?: string }

// ── Brouillons (« Revenir plus tard ») ─────────────────────────────
export type DraftStep = 'form' | 'mandat'
export const DRAFT_STEP_LABEL: Record<DraftStep, string> = { form: 'Saisie du bien', mandat: 'Validation du mandat' }
export interface PropertyDraft {
  id: string
  step: DraftStep
  form: OnbForm
  /** Bien commencé à partir d'un bail importé (le bail lu complète la fiche à la création). */
  fromLease?: boolean
  savedAt: string
}
const DRAFTS_KEY = 'locmate-biens-en-cours'
const loadDrafts = (): PropertyDraft[] => {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFTS_KEY) ?? '[]')
    return Array.isArray(d) ? d.filter((x) => x && x.id && x.form) : []
  } catch {
    return []
  }
}
const persist = (d: PropertyDraft[]) => {
  try {
    localStorage.setItem(DRAFTS_KEY, JSON.stringify(d))
  } catch {
    /* stockage indisponible : le brouillon reste le temps de la session */
  }
}
export const draftName = (f: OnbForm) => fullAddress(f) || 'Bien sans adresse'
export const useDrafts = create<{ drafts: PropertyDraft[]; save: (d: Omit<PropertyDraft, 'id' | 'savedAt'> & { id?: string }) => string; remove: (id: string) => void }>((set, get) => ({
  drafts: loadDrafts(),
  save: (d) => {
    const id = d.id || `nb-${Date.now()}`
    const prev = get().drafts.find((x) => x.id === id) as (PropertyDraft & { startedAt?: string }) | undefined
    const extra = d as { startedAt?: string; startedBy?: string }
    // Début du brouillon : gardé d'un enregistrement à l'autre (écran Nouveau bien du zip)
    const next = [{ ...d, id, savedAt: TODAY, startedAt: prev?.startedAt || extra.startedAt || new Date().toISOString(), startedBy: extra.startedBy }, ...get().drafts.filter((x) => x.id !== id)]
    persist(next)
    set({ drafts: next })
    return id
  },
  remove: (id) => {
    const next = get().drafts.filter((x) => x.id !== id)
    persist(next)
    set({ drafts: next })
  },
}))
