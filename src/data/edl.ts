/**
 * État des lieux d'entrée et de sortie, réalisé sur téléphone.
 * Un élément non contrôlé reste « non contrôlé » : il n'est jamais considéré comme en bon état par défaut.
 * Un état des lieux signé n'est plus modifiable ; la sortie lit l'entrée sans jamais l'écraser.
 */
import type { Lot } from './types'
import { demoPhoto } from './growth'

export type EdlKind = 'entree' | 'sortie'
/** État constaté. `undefined` = non contrôlé. */
export type ItemState = 'neuf' | 'bon' | 'usage' | 'degrade' | 'hs'
export const STATE: Record<ItemState, { label: string; short: string; rank: number; tone: 'ok' | 'neutral' | 'warn' | 'crit' }> = {
  neuf: { label: 'Neuf', short: 'Neuf', rank: 0, tone: 'ok' },
  bon: { label: 'Bon état', short: 'Bon', rank: 1, tone: 'ok' },
  usage: { label: 'Usure d’usage', short: 'Usé', rank: 2, tone: 'neutral' },
  degrade: { label: 'Dégradé', short: 'Abîmé', rank: 3, tone: 'warn' },
  hs: { label: 'Hors d’usage', short: 'HS', rank: 4, tone: 'crit' },
}
/** Lecture de la sortie par rapport à l'entrée, toujours validée par l'agent. */
export type Verdict = 'inchange' | 'remis_en_etat' | 'usure_normale' | 'degradation'
export const VERDICT: Record<Verdict, { label: string; tone: 'ok' | 'neutral' | 'warn' | 'crit' }> = {
  inchange: { label: 'Inchangé', tone: 'ok' },
  remis_en_etat: { label: 'Remis en état', tone: 'ok' },
  usure_normale: { label: 'Usure normale', tone: 'neutral' },
  degradation: { label: 'Dégradation', tone: 'crit' },
}

export interface EdlPhoto {
  id: string
  src: string
  at: string
  demo?: boolean
}
export interface EdlItem {
  id: string
  label: string
  state?: ItemState
  note?: string
  photos: EdlPhoto[]
  /** Ajouté par l'agent pendant la visite (équipement particulier). */
  added?: boolean
  /** Sortie : lecture validée par l'agent. */
  verdict?: Verdict
  /** Proposé pour un suivi (incident). */
  followUp?: boolean
  incidentId?: string
}
export interface EdlRoom {
  id: string
  name: string
  items: EdlItem[]
  note?: string
}
export interface EdlMeter {
  id: string
  label: string
  number?: string
  index?: string
  photo?: EdlPhoto
}
export interface EdlKey {
  id: string
  label: string
  qty?: number
}
export interface EdlSignature {
  role: 'locataire' | 'agence' | 'proprietaire'
  name: string
  at: string
  /** Trace manuscrite capturée sur l'écran. */
  image: string
  /** Empreinte du contenu signé (horodatée). */
  hash: string
}

export interface Edl {
  id: string
  kind: EdlKind
  lotId: string
  leaseId?: string
  tenantId?: string
  ownerId: string
  tenantName: string
  ownerName: string
  date: string
  by: string
  status: 'brouillon' | 'a_signer' | 'signe'
  /** Sortie : état des lieux d'entrée de référence (jamais modifié). */
  entryId?: string
  rooms: EdlRoom[]
  meters: EdlMeter[]
  keys: EdlKey[]
  cleanliness?: 'propre' | 'a_nettoyer' | 'sale'
  generalNote?: string
  /** Sortie : nouvelle adresse du locataire (restitution du dépôt). */
  newAddress?: string
  signatures: EdlSignature[]
  updatedAt: string
  docId?: string
}

// ── Gabarits : pièces et éléments à contrôler, déduits du logement ──
const BASE = ['Sols', 'Murs', 'Plafond', 'Fenêtres et menuiseries', 'Porte', 'Prises et interrupteurs', 'Éclairage']
const ROOM_ITEMS: Record<string, string[]> = {
  Entrée: ['Porte d’entrée et serrure', 'Sols', 'Murs', 'Plafond', 'Interphone / visiophone', 'Placard', 'Prises et interrupteurs', 'Éclairage'],
  Séjour: [...BASE, 'Volets / stores', 'Chauffage / climatisation'],
  Cuisine: [...BASE, 'Plan de travail', 'Évier et robinetterie', 'Plaques de cuisson', 'Four', 'Hotte', 'Réfrigérateur', 'Placards et tiroirs'],
  Chambre: [...BASE, 'Volets / stores', 'Placard', 'Chauffage / climatisation'],
  'Salle de bains': ['Sols', 'Murs et faïence', 'Plafond', 'Porte', 'Lavabo et robinetterie', 'Douche / baignoire', 'Joints', 'Ventilation', 'Miroir et éclairage'],
  WC: ['Sols', 'Murs', 'Cuvette et chasse d’eau', 'Lave-mains', 'Ventilation'],
  Terrasse: ['Sol', 'Garde-corps', 'Store', 'Éclairage extérieur'],
  Balcon: ['Sol', 'Garde-corps'],
  Cave: ['Porte et serrure', 'Sol et murs', 'Éclairage'],
  Parking: ['Emplacement', 'Télécommande / badge'],
}
const itemsOf = (room: string) => ROOM_ITEMS[room.replace(/ \d+$/, '')] ?? BASE
export const ROOM_KINDS = Object.keys(ROOM_ITEMS)

let n = 0
const uid = (p: string) => `${p}${Date.now().toString(36)}${(n++).toString(36)}`
export const newItem = (label: string, added = false): EdlItem => ({ id: uid('it'), label, photos: [], added })
export const newRoom = (name: string): EdlRoom => ({ id: uid('r'), name, items: itemsOf(name).map((l) => newItem(l)) })

/** Pièces proposées pour un logement (modifiables : ajouter, renommer, retirer). */
export function roomsFor(lot: Pick<Lot, 'rooms' | 'annexes'> & { details?: Lot['details'] }) {
  const bedrooms = lot.details?.bedrooms ?? Math.max(0, lot.rooms - 1)
  const baths = Math.max(1, lot.details?.bathrooms ?? 1)
  const names = ['Entrée', 'Séjour', 'Cuisine', ...Array.from({ length: bedrooms }, (_, i) => (bedrooms > 1 ? `Chambre ${i + 1}` : 'Chambre')), ...Array.from({ length: baths }, (_, i) => (baths > 1 ? `Salle de bains ${i + 1}` : 'Salle de bains')), 'WC']
  for (const a of lot.annexes ?? []) {
    const k = ['Terrasse', 'Balcon', 'Cave', 'Parking'].find((x) => a.toLowerCase().startsWith(x.toLowerCase()))
    if (k && !names.includes(k)) names.push(k)
  }
  return names.map(newRoom)
}
export const defaultMeters = (): EdlMeter[] => [
  { id: uid('m'), label: 'Électricité' },
  { id: uid('m'), label: 'Eau froide' },
  { id: uid('m'), label: 'Eau chaude' },
]
export const defaultKeys = (lot?: Pick<Lot, 'annexes'>): EdlKey[] => [
  { id: uid('k'), label: 'Clés de l’appartement' },
  { id: uid('k'), label: 'Badge immeuble' },
  { id: uid('k'), label: 'Clé boîte aux lettres' },
  ...((lot?.annexes ?? []).some((a) => /parking/i.test(a)) ? [{ id: uid('k'), label: 'Télécommande parking' }] : []),
  ...((lot?.annexes ?? []).some((a) => /cave/i.test(a)) ? [{ id: uid('k'), label: 'Clé de cave' }] : []),
]

/** Avancement : éléments contrôlés / à contrôler (les non contrôlés restent visibles comme tels). */
export function progress(e: Pick<Edl, 'rooms'>) {
  const all = e.rooms.flatMap((r) => r.items)
  const done = all.filter((i) => i.state).length
  return { done, total: all.length, missing: all.length - done }
}
export const roomDone = (r: EdlRoom) => r.items.length > 0 && r.items.every((i) => i.state)

/** Sortie : lecture proposée à partir des deux états (l'agent valide ou corrige). */
export function suggestVerdict(entry?: ItemState, exit?: ItemState): Verdict | undefined {
  if (!entry || !exit) return undefined
  const d = STATE[exit].rank - STATE[entry].rank
  if (d < 0) return 'remis_en_etat'
  if (d === 0) return 'inchange'
  // Vieillissement jusqu'à « usé » (neuf → bon, bon → usé) : usure normale ; « abîmé » ou « HS » : dégradation à examiner
  return STATE[exit].rank >= STATE.degrade.rank ? 'degradation' : 'usure_normale'
}

/** Élément correspondant dans l'état des lieux d'entrée (même pièce, même libellé). */
export function entryItem(entry: Edl | undefined, roomName: string, label: string) {
  return entry?.rooms.find((r) => r.name === roomName)?.items.find((i) => i.label === label)
}

/** Anomalies : à reprendre dans le récapitulatif et, si l'agent le décide, en incident. */
export function anomalies(e: Edl) {
  return e.rooms.flatMap((r) => r.items.filter((i) => i.state === 'degrade' || i.state === 'hs' || i.verdict === 'degradation').map((i) => ({ room: r, item: i })))
}

/** Empreinte simple du contenu signé (démonstration : une signature électronique qualifiée reste à intégrer). */
export function contentHash(e: Edl) {
  const body = JSON.stringify({ k: e.kind, l: e.lotId, d: e.date, r: e.rooms.map((r) => [r.name, r.items.map((i) => [i.label, i.state, i.note, i.verdict, i.photos.length])]), m: e.meters.map((m) => [m.label, m.index]), c: e.keys.map((k) => [k.label, k.qty]) })
  let h = 2166136261
  for (let i = 0; i < body.length; i++) h = Math.imul(h ^ body.charCodeAt(i), 16777619)
  return (h >>> 0).toString(16).padStart(8, '0').toUpperCase()
}

/** Remise en forme d'une observation dictée, pour le document (suggestion, jamais appliquée sans l'agent). */
export function tidy(text: string) {
  const t = text
    .replace(/\s+/g, ' ')
    .replace(/\bsdb\b/gi, 'salle de bains')
    .replace(/\bqq\b/gi, 'quelques')
    .replace(/\bpb\b/gi, 'problème')
    .replace(/\bok\b/gi, 'en bon état')
    .trim()
  if (!t) return t
  const s = t.charAt(0).toUpperCase() + t.slice(1)
  return /[.!?]$/.test(s) ? s : `${s}.`
}

// ── Démonstration : état des lieux d'entrée signé du Cap Fleuri 4A (locataire en préavis) ──
const ph = (label: string, hue: number): EdlPhoto => ({ id: uid('p'), src: demoPhoto(label, hue), at: '2024-12-01', demo: true })
function entrySeed(): Edl {
  const rooms = roomsFor({ rooms: 2, annexes: ['Parking n° 30'], details: { bedrooms: 1, bathrooms: 1 } })
  const set = (room: string, label: string, patch: Partial<EdlItem>) => {
    const it = rooms.find((r) => r.name === room)?.items.find((i) => i.label === label)
    if (it) Object.assign(it, patch)
  }
  rooms.forEach((r) => r.items.forEach((i) => (i.state = 'bon')))
  set('Séjour', 'Sols', { state: 'bon', note: 'Parquet chêne vitrifié, quelques micro-rayures près de la baie.', photos: [ph('Séjour · parquet', 30)] })
  set('Séjour', 'Murs', { state: 'neuf', note: 'Peinture blanche refaite en novembre 2024.', photos: [ph('Séjour · murs', 210)] })
  set('Cuisine', 'Plan de travail', { state: 'bon', photos: [ph('Cuisine · plan de travail', 20)] })
  set('Cuisine', 'Four', { state: 'neuf' })
  set('Chambre', 'Murs', { state: 'bon', photos: [ph('Chambre · murs', 260)] })
  set('Chambre', 'Placard', { state: 'usage', note: 'Porte coulissante qui frotte légèrement.' })
  set('Salle de bains', 'Joints', { state: 'usage', note: 'Joints de douche légèrement jaunis.', photos: [ph('Salle de bains · joints', 190)] })
  set('Salle de bains', 'Douche / baignoire', { state: 'bon', photos: [ph('Salle de bains · douche', 200)] })
  return {
    id: 'edl-cap4a-entree',
    kind: 'entree',
    lotId: 'cap-4A',
    leaseId: 'l7',
    tenantId: 't7',
    ownerId: 'o9',
    tenantName: 'Sebastian Greco',
    ownerName: '',
    date: '2024-12-01',
    by: 'Camille Rinaldi',
    status: 'signe',
    rooms,
    meters: [
      { id: 'm1', label: 'Électricité', number: 'SMEG 0412 7781', index: '18 204 kWh' },
      { id: 'm2', label: 'Eau froide', number: 'EF-55120', index: '412 m³' },
      { id: 'm3', label: 'Eau chaude', number: 'EC-55121', index: '96 m³' },
    ],
    keys: [
      { id: 'k1', label: 'Clés de l’appartement', qty: 3 },
      { id: 'k2', label: 'Badge immeuble', qty: 2 },
      { id: 'k3', label: 'Clé boîte aux lettres', qty: 1 },
      { id: 'k4', label: 'Télécommande parking', qty: 1 },
    ],
    cleanliness: 'propre',
    generalNote: 'Logement remis à neuf avant l’entrée (peintures du séjour). Remise des clés en main propre.',
    signatures: [
      { role: 'agence', name: 'Camille Rinaldi', at: '2024-12-01T10:42', image: '', hash: 'A41C77E0' },
      { role: 'locataire', name: 'Sebastian Greco', at: '2024-12-01T10:44', image: '', hash: 'A41C77E0' },
    ],
    updatedAt: '2024-12-01',
    docId: 'doc-edl-cap4a',
  }
}
export const initialEdls = (): Edl[] => [entrySeed()]
