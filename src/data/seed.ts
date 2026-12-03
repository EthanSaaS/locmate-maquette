/**
 * Données de démonstration — entièrement fictives.
 * Générées de façon déterministe (graine fixe) pour que chaque écran
 * affiche exactement les mêmes chiffres à chaque chargement.
 */
import { vatInvoiced } from '../lib/vat'
import type { Correction, OpeningBalance,
  Building,
  Quartier,
  Doc,
  Echeance,
  Expense,
  HistoryEvent,
  Lease,
  Lot,
  LotType,
  Mandate,
  Operation,
  Owner,
  Relance,
  Reversement,
  Tenant,
  VatConfig,
} from './types'

/** Date du jour de la démonstration. Lecture seule pour tout le code ; seul setDemoToday la change (édition MVP, « jour de la démo »). */
export const START_DAY = '2026-10-15'
export let TODAY = START_DAY
/** Avance la date du jour (données inchangées) : les alertes du calendrier, avis et révisions apparaissent comme à cette date. */
export function setDemoToday(d: string) {
  TODAY = d
}
/** Mois en cours de la démonstration. */
export const CURRENT_PERIOD = '2026-10'
/**
 * Mois affiché dans les Finances : le mois en cours, ou un mois passé consulté avec le sélecteur.
 * Lecture seule pour tout le code ; seul setViewedPeriod le change (les écrans Finances sont remontés à chaque changement).
 */
export let PERIOD = CURRENT_PERIOD
export function setViewedPeriod(p: string) {
  PERIOD = p
}

export const AGENCY = {
  name: 'Maison Albane',
  legal: 'Maison Albane Immobilier SARL',
  address: '12 avenue de la Costa, 98000 Monaco',
  carte: 'Carte professionnelle n° DEMO-0000',
  team: [
    { id: 'u1', name: 'Camille Rinaldi', role: 'Directrice', hue: 188 },
    { id: 'u2', name: 'Hugo Fabre', role: 'Gestionnaire', hue: 28 },
    { id: 'u3', name: 'Léa Moreau', role: 'Comptable mandant', hue: 300 },
    { id: 'u4', name: 'Marco Aliprandi', role: 'Gestionnaire technique', hue: 140 },
  ],
}

// ── Générateur pseudo-aléatoire déterministe ──────────────────────
function mulberry32(a: number) {
  return function () {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rnd = mulberry32(19470901)
const pick = <T,>(arr: T[]) => arr[Math.floor(rnd() * arr.length)]
const between = (a: number, b: number) => a + rnd() * (b - a)
const int = (a: number, b: number) => Math.floor(between(a, b + 1))
const round = (n: number, step: number) => Math.round(n / step) * step
const pad = (n: number) => String(n).padStart(2, '0')

export function addMonths(iso: string, m: number) {
  const [y, mo, d] = iso.split('-').map(Number)
  const date = new Date(Date.UTC(y, mo - 1 + m, d))
  return date.toISOString().slice(0, 10)
}
export function addDays(iso: string, days: number) {
  const date = new Date(iso + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}
export function daysBetween(a: string, b: string) {
  return Math.round((new Date(b + 'T00:00:00Z').getTime() - new Date(a + 'T00:00:00Z').getTime()) / 86400000)
}

// ── Immeubles ─────────────────────────────────────────────────────
// L'agence gère quelques lots dans de nombreux immeubles : seuls les lots
// listés sont sous mandat, les autres appartements de l'immeuble ne le sont pas.
type BSeed = [string, string, string, Quartier, number, number, number, number | string[]]
const bseeds: BSeed[] = [
  // immeubles des scénarios de démonstration
  ['helios', 'Résidence Hélios', '17 boulevard des Moulins', 'Monte-Carlo', 1974, 10, 2, ['3A', '4A', '5B', '6B', '8A', '9B']],
  ['cap', 'Le Cap Fleuri', '31 avenue Princesse Grace', 'Larvotto', 1989, 9, 2, ['2A', '4A', '5A', '7B']],
  ['mirabel', 'Palais Mirabel', '8 rue Grimaldi', 'La Condamine', 1928, 5, 3, ['2C', '3B', '4A']],
  ['port', 'Le Port Lumière', '22 quai Jean-Charles Rey', 'Fontvieille', 1992, 8, 2, ['2B', '3A', '4B', '5A', '6B', '7A']],
  ['aurore', 'Villa Aurore', '41 boulevard du Jardin Exotique', 'Jardin Exotique', 1936, 4, 3, ['1A', '2A', '3B']],
  ['charles', 'Le Carré Saint-Charles', '6 boulevard de Belgique', 'Moneghetti', 1968, 5, 3, ['1B', '1C', '2A', '3A', '4B', '5C']],
  // autres immeubles du portefeuille
  ['belvedere', 'Le Belvédère Moulins', '29 boulevard des Moulins', 'Monte-Carlo', 1971, 12, 3, 4],
  ['costa', 'Résidence Costa Bella', '9 avenue de la Costa', 'Monte-Carlo', 1965, 9, 2, 3],
  ['stmichel', 'Le Palais Saint-Michel', '14 avenue Saint-Michel', 'Monte-Carlo', 1932, 6, 3, 2],
  ['citronniers', 'Villa Les Citronniers', '5 avenue des Citronniers', 'Monte-Carlo', 1958, 7, 2, 3],
  ['charlotte', 'Le Royal Charlotte', '36 boulevard Princesse Charlotte', 'Monte-Carlo', 1979, 14, 3, 5],
  ['horizon', 'Le Grand Horizon', '2 avenue de Grande-Bretagne', 'Monte-Carlo', 1983, 16, 2, 3],
  ['iris', 'Résidence Iris Bleu', '11 rue Bellevue', 'Monte-Carlo', 1962, 6, 2, 2],
  ['monteazur', 'Le Monte-Azur', '44 boulevard d’Italie', 'Monte-Carlo', 1987, 11, 3, 4],
  ['rivage', 'Le Rivage d’Or', '17 avenue Princesse Grace', 'Larvotto', 1978, 13, 2, 3],
  ['ecume', 'L’Écume', '25 avenue Princesse Grace', 'Larvotto', 1995, 10, 2, 2],
  ['albatros', 'L’Albatros Bleu', '6 boulevard du Larvotto', 'Larvotto', 1972, 8, 3, 3],
  ['voiles', 'Les Voiles Blanches', '8 avenue Albert II', 'Fontvieille', 1990, 9, 3, 4],
  ['gabian', 'Le Gabian', '3 rue du Gabian', 'Fontvieille', 1988, 7, 2, 2],
  ['papalins', 'Résidence des Papalins', '12 avenue des Papalins', 'Fontvieille', 1993, 10, 2, 3],
  ['estacade', 'L’Estacade', '30 quai Jean-Charles Rey', 'Fontvieille', 1997, 8, 2, 2],
  ['caroline', 'Palais Caroline', '20 rue Princesse Caroline', 'La Condamine', 1930, 5, 2, 2],
  ['millo', 'Le Millo', '7 rue de Millo', 'La Condamine', 1924, 5, 3, 3],
  ['albert', 'Résidence Albert-Ier', '15 boulevard Albert-Ier', 'La Condamine', 1966, 9, 2, 3],
  ['terrazzani', 'Le Terrazzani', '4 rue Terrazzani', 'La Condamine', 1938, 4, 2, 2],
  ['rocher', 'Maison du Rocher', '9 rue Basse', 'Monaco-Ville', 1890, 3, 2, 1],
  ['vieilleville', 'La Vieille Ville', '6 rue Comte Félix Gastaldi', 'Monaco-Ville', 1912, 4, 2, 2],
  ['hauts', 'Les Hauts de Monaco', '60 boulevard du Jardin Exotique', 'Jardin Exotique', 1976, 11, 3, 4],
  ['agave', 'Villa Agave', '12 boulevard de Belgique', 'Jardin Exotique', 1940, 4, 2, 2],
  ['panorama', 'Le Panorama Exotique', '73 boulevard du Jardin Exotique', 'Jardin Exotique', 1981, 10, 2, 3],
  ['rainier', 'Le Rainier', '24 boulevard Rainier-III', 'Moneghetti', 1969, 8, 3, 3],
  ['moneghetti', 'Villa Moneghetti', '18 chemin de la Turbie', 'Moneghetti', 1935, 4, 2, 2],
  ['turbie', 'Le Belvédère Turbie', '31 chemin de la Turbie', 'Moneghetti', 1974, 9, 2, 2],
  ['annonciade', 'Résidence Annonciade', '17 avenue de l’Annonciade', 'Saint-Roman', 1984, 15, 3, 4],
  ['italie', 'L’Italie Bleue', '40 boulevard d’Italie', 'Saint-Roman', 1977, 12, 2, 3],
  ['stroman', 'Le Saint-Roman', '5 avenue Saint-Roman', 'Saint-Roman', 1991, 10, 2, 2],
  ['grimaldi', 'Le Grimaldi Plaza', '28 rue Grimaldi', 'La Condamine', 1972, 8, 2, 3],
  ['princesse', 'Le Princesse Grace', '39 avenue Princesse Grace', 'Larvotto', 1999, 12, 2, 2],
]

const syndics = ['Cabinet Syndic Démo A', 'Cabinet Syndic Démo B', 'Cabinet Syndic Démo C', 'Cabinet Syndic Démo D']
export const buildings: Building[] = bseeds.map(([slug, name, address, quartier, built, floors, perFloor], i) => ({
  id: `b-${slug}`,
  name,
  address,
  quartier,
  built,
  floors,
  perFloor,
  regime: built < 1947 ? 'protege' : 'libre',
  syndic: syndics[i % syndics.length],
  hue: (i * 47) % 360,
}))
// Consignes d'accès de démonstration (jamais affichées aux locataires ni aux propriétaires)
Object.assign(buildings.find((b) => b.id === 'b-helios')!, { access: { digicode: '4821B', notes: 'Gardien présent de 8 h à 12 h · loge au rez-de-chaussée' } })

const pricePerM2: Record<Quartier, number> = {
  'Monte-Carlo': 94,
  Larvotto: 116,
  Fontvieille: 82,
  'La Condamine': 76,
  'Jardin Exotique': 70,
  Moneghetti: 74,
  'Monaco-Ville': 80,
  'Saint-Roman': 86,
}
const views: Record<Quartier, Lot['view'][]> = {
  'Monte-Carlo': ['Mer', 'Ville', 'Ville'],
  Larvotto: ['Mer', 'Mer', 'Jardin'],
  'La Condamine': ['Port', 'Ville', 'Rocher'],
  Fontvieille: ['Port', 'Mer', 'Rocher'],
  'Jardin Exotique': ['Jardin', 'Mer', 'Ville'],
  Moneghetti: ['Ville', 'Jardin', 'Ville'],
  'Monaco-Ville': ['Mer', 'Port', 'Ville'],
  'Saint-Roman': ['Mer', 'Ville', 'Jardin'],
}

// ── Lots ──────────────────────────────────────────────────────────
const typeBySurface = (s: number): { type: LotType; rooms: number } => {
  if (s < 36) return { type: 'Studio', rooms: 1 }
  if (s < 60) return { type: '2 pièces', rooms: 2 }
  if (s < 95) return { type: '3 pièces', rooms: 3 }
  if (s < 140) return { type: '4 pièces', rooms: 4 }
  return { type: '5 pièces', rooms: 5 }
}

export const lots: Lot[] = []
buildings.forEach((b, bi) => {
  const spec = bseeds[bi][7]
  let slots: string[]
  if (Array.isArray(spec)) slots = spec
  else {
    const all: string[] = []
    for (let f = 1; f <= b.floors; f++) for (let k = 0; k < b.perFloor; k++) all.push(`${f}${'ABC'[k]}`)
    slots = []
    while (slots.length < spec) {
      const c = pick(all)
      if (!slots.includes(c)) slots.push(c)
    }
  }
  for (const slot of slots) {
    const f = parseInt(slot)
    const k = 'ABC'.indexOf(slot.slice(-1))
    const top = f === b.floors && b.regime === 'libre' && k === 0
    let surface = top ? int(165, 240) : int(28, 135)
    if (b.regime === 'protege') surface = int(34, 96)
    let { type, rooms } = typeBySurface(surface)
    if (top) {
      type = 'Penthouse'
      rooms = 5
    }
    const ppm = (b.regime === 'protege' ? 23 : pricePerM2[b.quartier]) * (1 + f * 0.012) * (top ? 1.25 : 1)
    const annexes: string[] = []
    if (rnd() > 0.45) annexes.push(`Cave n° ${int(1, 40)}`)
    if (b.regime === 'libre' && rnd() > 0.35) annexes.push(`Parking n° ${int(1, 60)}`)
    lots.push({
      id: `${b.id.slice(2)}-${slot}`,
      buildingId: b.id,
      number: slot,
      floor: f,
      type,
      rooms,
      surface,
      ownerId: '',
      tenantId: null,
      leaseId: null,
      rent: round(surface * ppm, 50),
      charges: round(surface * between(3.6, 5.8), 10),
      status: 'loue',
      annexes,
      view: pick(views[b.quartier]),
      seed: int(1, 99999),
    })
  }
})
const lotById = (id: string) => lots.find((l) => l.id === id)!

// Lot « héros » de la démo : l'exemple du cahier des charges (3 500 €)
Object.assign(lotById('helios-5B'), { surface: 38, type: '2 pièces', rooms: 2, rent: 3500, charges: 180, view: 'Mer', annexes: ['Cave n° 12'] })
// Lot vacant — parcours de création de bail
Object.assign(lotById('cap-7B'), { surface: 84, type: '3 pièces', rooms: 3, rent: 10500, charges: 420, view: 'Mer', annexes: ['Cave n° 7', 'Parking n° 31'] })
// Locataire en impayé (secteur protégé)
Object.assign(lotById('mirabel-3B'), { surface: 62, type: '3 pièces', rooms: 3, rent: 1200, charges: 150 })

const statusOverrides: Record<string, Lot['status']> = {
  'cap-7B': 'vacant',
  'mirabel-2C': 'vacant',
  'port-3A': 'signature',
  'charles-4B': 'signature',
  'helios-8A': 'travaux',
  'cap-4A': 'preavis',
  'charles-2A': 'preavis',
  'port-6B': 'preavis',
}
for (const [id, s] of Object.entries(statusOverrides)) lotById(id).status = s
lotById('cap-7B').vacantSince = '2026-09-01'
lotById('mirabel-2C').vacantSince = '2026-09-22'

// ── Régimes : proposés d'après l'immeuble, confirmés lot par lot par le gestionnaire ──
// Avant 1947, un même immeuble peut mêler lots « loi n° 1.235 » et lots « loi n° 887 ».
const toConfirm = ['terrazzani-2A', 'caroline-2B', 'moneghetti-2A']
const as887 = ['stmichel-5B', 'agave-4B', 'vieilleville-4A']
buildings.forEach((b) => {
  lots
    .filter((l) => l.buildingId === b.id)
    .forEach((l, i) => {
      if (b.regime === 'libre') {
        l.regime = 'libre'
        l.regimeCheck = { status: 'confirme', basis: `Immeuble achevé en ${b.built}, après le 1er septembre 1947`, by: 'Camille Rinaldi', at: '2026-05-04' }
        return
      }
      l.regime = i % 3 === 2 || as887.includes(l.id) ? 'loi887' : 'protege'
      l.regimeCheck = {
        status: 'confirme',
        basis: l.regime === 'protege' ? `Immeuble achevé en ${b.built} · lot déclaré à la Direction de l’Habitat` : `Immeuble achevé en ${b.built} · local classé en catégorie (ordonnance-loi n° 669)`,
        by: 'Camille Rinaldi',
        at: '2026-05-04',
      }
    })
})
for (const id of toConfirm) {
  const l = lots.find((x) => x.id === id)
  if (l) l.regimeCheck = { status: 'suggere', basis: `Repris de LOCKimmo sans régime · immeuble achevé avant 1947` }
}

// ── Propriétaires ─────────────────────────────────────────────────
type OwnerSeed = [Owner['kind'], string, string | undefined, string | undefined, string, number]
const ownerSeeds: OwnerSeed[] = [
  ['personne', 'Mme', 'Isabelle', 'Ferrand-Rossi', 'Monégasque', 4],
  ['personne', 'M.', 'Marc-Antoine', 'Gastaldi', 'Monégasque', 6],
  ['societe', 'SCI Belvédère 17', undefined, 'Thomas Gallo', '—', 5],
  ['personne', 'Mme', 'Victoria', 'Ashcombe', 'Britannique', 3],
  ['societe', 'SAM Ardoise Patrimoine', undefined, 'Hélène Vasseur', '—', 8],
  ['personne', 'M.', 'Giorgio', 'Lanfranchi', 'Italienne', 4],
  ['personne', 'Mme', 'Sophie', 'Albertini', 'Française', 2],
  ['personne', 'M.', 'Pierre-Louis', 'Davin', 'Française', 5],
  ['societe', 'SCI Ondine', undefined, 'Margaux Ricci', '—', 3],
  ['personne', 'M.', 'Alessandro', 'Moretti', 'Italienne', 6],
  ['personne', 'Mme', 'Nadia', 'Benhamou', 'Française', 4],
  ['societe', 'SCI Lumière Fontvieille', undefined, 'Edouard Lacroix-Vial', '—', 7],
  ['personne', 'M.', 'Henri', 'Duval-Sauret', 'Monégasque', 3],
  ['personne', 'Mme', 'Elena', 'Kovač', 'Suisse', 5],
  ['personne', 'M.', 'Johan', 'Ekström', 'Suédoise', 2],
  ['personne', 'Mme', 'Clara', 'Benedetti', 'Monégasque', 4],
  ['societe', 'SCI Famille Orsini', undefined, 'Paolo Orsini', '—', 6],
  ['personne', 'M.', 'Rafael', 'Montero', 'Espagnole', 3],
  ['personne', 'Mme', 'Anne-Sophie', 'Vial', 'Française', 4],
  ['personne', 'M.', 'Karim', 'Haddad', 'Libanaise', 5],
  ['personne', 'Mme', 'Ludmila', 'Arnaud', 'Monégasque', 3],
  ['societe', 'SARL Terrasses Moneghetti', undefined, 'Julien Carlès', '—', 4],
]

export const owners: Owner[] = ownerSeeds.map(([kind, a, first, last, nat], i) => {
  const id = `o${i + 1}`
  const isCo = kind === 'societe'
  const name = isCo ? a : `${a} ${first} ${last}`
  const slug = (isCo ? a : `${first}.${last}`)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z.]+/g, '')
  return {
    id,
    kind,
    name,
    civility: isCo ? undefined : (a as 'M.' | 'Mme'),
    firstName: first,
    lastName: isCo ? undefined : last,
    form: isCo ? (a.split(' ')[0] as Owner['form']) : undefined,
    representative: isCo ? last : undefined,
    email: `${slug}@exemple.mc`,
    phone: `+377 ${int(93, 99)} ${pad(int(10, 99))} ${pad(int(10, 99))} ${pad(int(10, 99))}`,
    address: isCo ? `${int(2, 40)} boulevard des Moulins, 98000 Monaco` : `${int(2, 40)} ${pick(['avenue de Grande-Bretagne', 'rue Bellevue', 'boulevard Rainier III', 'avenue Saint-Michel', 'rue Princesse Florestine'])}, 98000 Monaco`,
    nationality: nat,
    iban: `MC58 •••• •••• •••• •••• ${pad(int(10, 99))}${pad(int(10, 99))} ${int(100, 999)}`,
    mandateId: `m${i + 1}`,
    since: `${int(2012, 2024)}-${pad(int(1, 12))}-01`,
    hue: int(0, 360),
    portal: i % 3 !== 2,
  }
})

// Répartition des lots entre propriétaires (déterministe)
{
  const order = [...lots].sort(() => rnd() - 0.5)
  const weight = ownerSeeds.reduce((a, o) => a + o[5], 0)
  const counts = ownerSeeds.map((o) => Math.max(1, Math.round((o[5] * lots.length) / weight)))
  counts[4] += lots.length - counts.reduce((a, c) => a + c, 0)
  let idx = 0
  counts.forEach((c, i) => {
    for (let n = 0; n < c && idx < order.length; n++) order[idx++].ownerId = `o${i + 1}`
  })
  // Le lot héros appartient à Mme Ferrand-Rossi
  const hero = lotById('helios-5B')
  if (hero.ownerId !== 'o1') {
    const swap = lots.find((l) => l.ownerId === 'o1' && l.id !== 'helios-5B')!
    swap.ownerId = hero.ownerId
    hero.ownerId = 'o1'
  }
  // Le lot vacant 7B appartient à M. Gastaldi
  const cap = lotById('cap-7B')
  if (cap.ownerId !== 'o2') {
    const swap = lots.find((l) => l.ownerId === 'o2' && l.id !== 'cap-7B')!
    swap.ownerId = cap.ownerId
    cap.ownerId = 'o2'
  }
  // M. Ekström ne confie qu'un seul bien (Albatros 6C) : exemple de relevé de gestion pour un seul bien
  lots.filter((l) => l.ownerId === 'o15').slice(1).forEach((l) => (l.ownerId = 'o7'))
}

// ── Mandats & règles de commission ────────────────────────────────
const rates = [7, 6, 6.5, 7, 5.5, 8, 7, 6, 6.5, 7, 6, 5, 7.5, 6, 7, 6.5, 5.5, 7, 6, 7, 8, 6]
export const mandates: Mandate[] = owners.map((o, i) => {
  // Ni plafond d'honoraires ni frais de tenue de compte (règles retirées, validé avec le cabinet)
  const fees: Mandate['fees'] = []
  const exceptions: string[] = []
  if (i === 1) exceptions.push('Lot 7B — Cap Fleuri : honoraires de gestion offerts 3 mois après remise en location (accord commercial)')
  if (i === 11) exceptions.push('Reversement trimestriel à la demande du mandant')
  return {
    id: `m${i + 1}`,
    ref: `MG-${2019 + (i % 6)}-${String(101 + i * 7).padStart(3, '0')}`,
    ownerId: o.id,
    signedAt: o.since,
    rate: rates[i],
    base: i % 6 === 3 ? 'cc_encaisse' : 'hc_encaisse',
    fees,
    exceptions,
    reversementDay: i % 3 === 0 ? 10 : 20,
    vat: 20,
    statementRhythm: i === 11 || i === 2 ? 'trimestriel' : 'mensuel',
  }
})

// ── Locataires ────────────────────────────────────────────────────
const firstM = ['Lorenzo', 'Julien', 'Matteo', 'Oliver', 'Maxime', 'Nicolas', 'Lukas', 'Arthur', 'Sebastian', 'Thomas', 'Antoine', 'Federico', 'Daniel', 'Hugo', 'Samuel', 'Leonardo', 'William', 'Adrien', 'Felix', 'Omar', 'Tristan', 'Gabriel', 'Erik', 'Romain']
const firstF = ['Anna', 'Chiara', 'Emma', 'Charlotte', 'Laura', 'Inès', 'Sofia', 'Amélie', 'Giulia', 'Olivia', 'Mathilde', 'Elise', 'Nora', 'Alice', 'Beatrice', 'Lina', 'Marta', 'Juliette', 'Ingrid', 'Maya', 'Camille', 'Valentina']
const lastNames = ['Marchetti', 'Rousseau', 'Castellano', 'Brenner', 'Delorme', 'Fontana', 'Hartmann', 'Laurent', 'Rinaldo', 'Sørensen', 'Vidal', 'Kessler', 'Moreno', 'Ferraro', 'Lambert', 'Novak', 'Caruso', 'Bertrand', 'Galli', 'Fischer', 'Mercier', 'Romano', 'Aubert', 'Conti', 'Lefèvre', 'Esposito', 'Blanc', 'Ricci', 'Girard', 'Barbieri', 'Henderson', 'Nyberg', 'Petit', 'Greco', 'Rey', 'Valli', 'Durand', 'Mancini', 'Weber', 'Garnier', 'Leone', 'Dubois', 'Sala', 'Faure', 'Pellegrini', 'Roche', 'Monti']
const professions: [string, string][] = [
  ['Analyste financier', 'Banque privée (fictive)'],
  ['Directrice marketing', 'Groupe hôtelier (fictif)'],
  ['Ingénieur logiciel', 'Éditeur SaaS (fictif)'],
  ['Médecin', 'Centre hospitalier (fictif)'],
  ['Gestionnaire de fortune', 'Family office (fictif)'],
  ['Architecte', 'Atelier d’architecture (fictif)'],
  ['Consultant', 'Cabinet de conseil (fictif)'],
  ['Chef de projet', 'Groupe industriel (fictif)'],
  ['Juriste', 'Étude (fictive)'],
  ['Responsable commerciale', 'Yachting (fictif)'],
  ['Enseignante', 'Établissement scolaire (fictif)'],
  ['Entrepreneur', 'Société de services (fictive)'],
]
const nationalities = ['Française', 'Italienne', 'Britannique', 'Monégasque', 'Suisse', 'Allemande', 'Suédoise', 'Belge', 'Espagnole', 'Américaine']
const birthPlaces = ['Nice', 'Milan', 'Londres', 'Monaco', 'Genève', 'Munich', 'Stockholm', 'Bruxelles', 'Barcelone', 'Lyon', 'Turin', 'Paris']

export const tenants: Tenant[] = []
export const leases: Lease[] = []
let tenantCounter = 0
let leaseCounter = 0
const usedNames = new Set<string>()

function makeTenant(lotId: string | null, forced?: Partial<Tenant>): Tenant {
  const female = rnd() > 0.5
  let firstName = '',
    lastName = ''
  do {
    firstName = female ? pick(firstF) : pick(firstM)
    lastName = pick(lastNames)
  } while (usedNames.has(firstName + lastName))
  usedNames.add(firstName + lastName)
  const [profession, employer] = pick(professions)
  const t: Tenant = {
    id: `t${++tenantCounter}`,
    civility: female ? 'Mme' : 'M.',
    firstName,
    lastName,
    email: `${firstName}.${lastName}`.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ø/g, 'o') + '@exemple.com',
    phone: `+377 6 ${pad(int(10, 99))} ${pad(int(10, 99))} ${pad(int(10, 99))} ${pad(int(10, 99))}`,
    birthDate: `${int(1958, 1998)}-${pad(int(1, 12))}-${pad(int(1, 28))}`,
    birthPlace: pick(birthPlaces),
    nationality: pick(nationalities),
    profession,
    employer,
    insuranceExpiry: `${pick([2027, 2027, 2027, 2026])}-${pad(int(1, 12))}-${pad(int(1, 28))}`,
    lotId,
    hue: int(0, 360),
    ...forced,
  }
  // Pas d'expiration d'assurance accidentelle
  if (!forced?.insuranceExpiry && t.insuranceExpiry < '2026-12-01') t.insuranceExpiry = addMonths(t.insuranceExpiry, 12)
  usedNames.add(t.firstName + t.lastName)
  tenants.push(t)
  return t
}

const forcedTenants: Record<string, Partial<Tenant>> = {
  'mirabel-3B': { civility: 'M.', firstName: 'Lorenzo', lastName: 'Bellandi', email: 'lorenzo.bellandi@exemple.com', profession: 'Restaurateur', employer: 'Trattoria (fictive)', nationality: 'Italienne', birthPlace: 'Gênes' },
  'helios-5B': { civility: 'Mme', firstName: 'Anna', lastName: 'Lindqvist', email: 'anna.lindqvist@exemple.com', profession: 'Analyste financier', employer: 'Banque privée (fictive)', nationality: 'Suédoise', birthPlace: 'Stockholm', birthDate: '1991-03-14' },
  'aurore-3B': { insuranceExpiry: '2026-09-30' },
  'port-5A': { insuranceExpiry: '2026-10-28' },
  'charles-1C': { insuranceExpiry: '2026-11-06' },
}

for (const lot of lots) {
  if (lot.status === 'vacant' || lot.status === 'travaux') continue
  const t = makeTenant(lot.id, forcedTenants[lot.id])
  const b = buildings.find((x) => x.id === lot.buildingId)!
  const months = lot.regime !== 'libre' ? 72 : pick([12, 24, 36, 36])
  let start = `${int(2015, 2025)}-${pad(int(1, 12))}-01`
  if (lot.status === 'signature') start = lot.id === 'port-3A' ? '2026-11-01' : '2026-11-15'
  let end = addMonths(start, months)
  while (end <= TODAY) end = addMonths(end, months)
  while (lot.status === 'loue' && daysBetween(TODAY, end) < 100) end = addMonths(end, months)
  const lease: Lease = {
    id: `l${++leaseCounter}`,
    ref: `BL-${start.slice(0, 4)}-${String(200 + leaseCounter).padStart(4, '0')}`,
    lotId: lot.id,
    tenantId: t.id,
    ownerId: lot.ownerId,
    regime: lot.regime ?? b.regime,
    start,
    end,
    months,
    rent: lot.rent,
    charges: lot.charges,
    deposit: b.regime === 'protege' ? lot.rent * 2 : lot.rent * 3,
    paymentDay: rnd() > 0.92 ? 20 : rnd() > 0.85 ? 5 : 1,
    indexation: b.regime === 'protege' ? 'aucune' : 'annuelle',
    status: lot.status === 'preavis' ? 'preavis' : lot.status === 'signature' ? 'brouillon' : 'actif',
  }
  if (lot.status === 'preavis') {
    const ends: Record<string, string> = { 'cap-4A': '2026-11-30', 'charles-2A': '2026-12-15', 'port-6B': '2027-01-10' }
    lease.end = ends[lot.id]
    lease.noticeDate = addMonths(lease.end, -3)
  }
  leases.push(lease)
  lot.tenantId = t.id
  lot.leaseId = lease.id
}

// Trois baux arrivant à échéance dans les 90 jours
;[
  ['charles-3A', '2026-11-30'],
  ['port-2B', '2026-12-31'],
  ['helios-3A', '2027-01-10'],
].forEach(([lotId, end]) => {
  const l = leases.find((x) => x.lotId === lotId)!
  l.end = end
  l.start = addMonths(end, -l.months)
})
// Bail héros
Object.assign(leases.find((x) => x.lotId === 'helios-5B')!, { ref: 'BL-2024-0118', start: '2024-06-01', end: '2027-05-31', months: 36, paymentDay: 1, deposit: 10500 })
for (const id of ['mirabel-3B', 'helios-9B', 'port-7A', 'charles-5C', 'cap-2A', 'helios-4A', 'aurore-2A', 'port-4B', 'charles-1B'])
  leases.find((x) => x.lotId === id)!.paymentDay = 1

// Locataires « anciens » (historique) : ancien occupant du 7B
export const formerTenant = makeTenant(null, { civility: 'M.', firstName: 'Oliver', lastName: 'Whitfield', nationality: 'Britannique' })

const r2s = (n: number) => Math.round(n * 100) / 100

// ── Échéances (mai → octobre 2026) ─────────────────────────────────
export const echeances: Echeance[] = []
const periods = ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10']
const lateLots = ['mirabel-3B', 'helios-9B', 'port-7A', 'charles-5C']
const partialLots = ['cap-2A', 'helios-4A', 'aurore-2A', 'port-4B', 'charles-1B']

// Baux payables au trimestre, d'avance (avis le 1er janvier, avril, juillet, octobre) : un paiement complet, un paiement d'un seul mois
const quarterly = leases.filter((l) => l.status === 'actif' && l.lotId.startsWith('port-') && !lateLots.includes(l.lotId) && !partialLots.includes(l.lotId) && l.start < '2026-04-01').slice(0, 2)
quarterly.forEach((l) => (l.frequency = 'trimestrielle', (l.paymentDay = 1)))
export const QUARTERLY_LOTS = quarterly.map((l) => l.lotId)

for (const lease of leases) {
  if (lease.status === 'brouillon') continue
  if (lease.frequency === 'trimestrielle') {
    for (const p of ['2026-07', '2026-10']) {
      const e: Echeance = { id: `e-${lease.id}-${p}`, leaseId: lease.id, lotId: lease.lotId, tenantId: lease.tenantId, period: p, due: `${p}-01`, rent: lease.rent * 3, charges: lease.charges * 3, months: 3, payments: [], relanceLevel: 0 }
      const total = e.rent + e.charges
      if (p === '2026-07' || lease === quarterly[0]) e.payments.push({ date: p === '2026-07' ? '2026-07-02' : '2026-10-03', amount: total, mode: 'Virement' })
      else e.payments.push({ date: '2026-10-05', amount: lease.rent + lease.charges, mode: 'Virement' })
      echeances.push(e)
    }
    continue
  }
  for (const p of periods) {
    if (p < lease.start.slice(0, 7)) continue
    const due = `${p}-${pad(lease.paymentDay)}`
    const total = lease.rent + lease.charges
    const e: Echeance = {
      id: `e-${lease.id}-${p}`,
      leaseId: lease.id,
      lotId: lease.lotId,
      tenantId: lease.tenantId,
      period: p,
      due,
      rent: lease.rent,
      charges: lease.charges,
      payments: [],
      relanceLevel: 0,
    }
    const isCurrent = p === PERIOD
    const lot = lease.lotId
    if (isCurrent && due > TODAY) {
      // à venir
    } else if (isCurrent && lateLots.includes(lot)) {
      e.relanceLevel = lot === 'mirabel-3B' ? 1 : 0
    } else if (p === '2026-09' && lot === 'mirabel-3B') {
      e.relanceLevel = 1
    } else if (isCurrent && partialLots.includes(lot)) {
      const part = round(total * between(0.45, 0.8), 50)
      e.payments.push({ date: addDays(due, int(1, 6)), amount: part, mode: 'Virement' })
    } else {
      const mode = rnd() > 0.82 ? 'Prélèvement' : rnd() > 0.95 ? 'Chèque' : 'Virement'
      e.payments.push({ date: addDays(due, int(-2, 4)), amount: total, mode })
    }
    echeances.push(e)
  }
}
// Trois mois de retard (août, septembre, octobre) : le virement arrivé le 4 octobre solde le plus ancien (août),
// il est comptabilisé et reversé en octobre ; septembre et octobre restent ouverts
{
  const aug = echeances.find((x) => x.lotId === 'port-7A' && x.period === '2026-08')
  const sep = echeances.find((x) => x.lotId === 'port-7A' && x.period === '2026-09')
  if (aug) aug.payments = [{ date: '2026-10-04', amount: r2s(aug.rent + aug.charges), mode: 'Virement' }]
  if (sep) (sep.payments = []), (sep.relanceLevel = 1)
}
// Le paiement du lot héros : exactement 3 500 € + 180 € de charges le 2 octobre
{
  const e = echeances.find((x) => x.lotId === 'helios-5B' && x.period === PERIOD)!
  e.payments = [{ date: '2026-10-02', amount: 3680, mode: 'Virement' }]
}

// Bail récent en loi n° 1.235
export const recentProtected = (() => {
  const l = leases.find((x) => x.lotId.startsWith('millo-') && x.regime === 'protege' && x.status === 'actif')!
  l.start = '2026-10-01'
  l.end = addMonths(l.start, 72)
  l.ref = 'BL-2026-0391'
  for (let i = echeances.length - 1; i >= 0; i--) if (echeances[i].leaseId === l.id && echeances[i].period < '2026-10') echeances.splice(i, 1)
  return l.lotId
})()

// ── Locaux non résidentiels : démonstration du moteur TVA ─────────
{
  const davin = lotById('port-4B').ownerId
  owners.find((o) => o.id === davin)!.vatNumber = 'FR 00 000000000 (démo)'
  const sciOwner = lotById('charles-1B').ownerId
  const pro: { lot: Partial<Lot> & { id: string; buildingId: string }; vat: VatConfig; tenant: Partial<Tenant>; start: string; months: number; pay: 'full' | 'partial' | 'none' }[] = [
    {
      lot: { id: 'port-RDC', buildingId: 'b-port', number: 'RDC', floor: 0, type: 'Bureau', usage: 'professionnel', rooms: 3, surface: 120, ownerId: davin, rent: 9500, charges: 600, view: 'Port', annexes: [] },
      vat: { regime: 'option', rate: 20, optionSince: '2024-01-01', charges: 'suit_loyer', exigibilite: 'encaissement', status: 'confirme', basis: 'Option du bailleur pour la TVA, lettre du 12 décembre 2023', by: 'Camille Rinaldi', at: '2024-01-03' },
      tenant: { civility: 'M.', firstName: 'Julien', lastName: 'Ricci', profession: 'Gérant', employer: 'Azur Conseil SAM (fictive)', email: 'julien.ricci@exemple.com' },
      start: '2024-01-01',
      months: 108,
      pay: 'partial',
    },
    {
      lot: { id: 'port-P12', buildingId: 'b-port', number: 'P12', floor: -1, type: 'Parking', usage: 'parking', rooms: 0, surface: 13, ownerId: davin, rent: 350, charges: 0, view: 'Ville', annexes: [] },
      vat: { regime: 'taxable', rate: 20, charges: 'suit_loyer', exigibilite: 'encaissement', status: 'confirme', basis: 'Parking loué seul, sans logement associé', by: 'Camille Rinaldi', at: '2025-03-02' },
      tenant: { civility: 'Mme', firstName: 'Laura', lastName: 'Monti', profession: 'Architecte', employer: 'Atelier (fictif)', email: 'laura.monti@exemple.com' },
      start: '2025-03-01',
      months: 12,
      pay: 'none',
    },
    {
      lot: { id: 'charles-RDC', buildingId: 'b-charles', number: 'RDC', floor: 0, type: 'Bureau', usage: 'professionnel', rooms: 2, surface: 64, ownerId: sciOwner, rent: 4200, charges: 260, view: 'Ville', annexes: [] },
      vat: { regime: 'exonere', rate: 20, charges: 'suit_loyer', exigibilite: 'encaissement', status: 'confirme', basis: 'Local professionnel, pas d’option du bailleur', by: 'Camille Rinaldi', at: '2025-06-10' },
      tenant: { civility: 'Mme', firstName: 'Ingrid', lastName: 'Weber', profession: 'Avocate', employer: 'Cabinet (fictif)', email: 'ingrid.weber@exemple.com' },
      start: '2025-07-01',
      months: 72,
      pay: 'full',
    },
  ]
  for (const p of pro) {
    const lot: Lot = { number: '', floor: 0, type: 'Bureau', rooms: 0, surface: 0, ownerId: '', tenantId: null, leaseId: null, rent: 0, charges: 0, status: 'loue', annexes: [], view: 'Ville', seed: 1, regime: 'libre', regimeCheck: { status: 'confirme', basis: 'Local non affecté à l’habitation : hors lois n° 1.235 et n° 887', by: 'Camille Rinaldi', at: '2026-05-04' }, ...p.lot, vat: p.vat }
    lots.push(lot)
    const t = makeTenant(lot.id, { insuranceExpiry: '2027-04-30', ...p.tenant })
    const lease: Lease = { id: `l${++leaseCounter}`, ref: `BC-${p.start.slice(0, 4)}-${String(200 + leaseCounter).padStart(4, '0')}`, lotId: lot.id, tenantId: t.id, ownerId: lot.ownerId, regime: 'libre', start: p.start, end: addMonths(p.start, p.months), months: p.months, rent: lot.rent, charges: lot.charges, deposit: lot.rent * 3, paymentDay: 1, indexation: 'annuelle', status: 'actif' }
    while (lease.end <= TODAY) lease.end = addMonths(lease.end, p.months)
    leases.push(lease)
    lot.tenantId = t.id
    lot.leaseId = lease.id
    for (const per of periods) {
      if (per < lease.start.slice(0, 7)) continue
      const vat = vatInvoiced(lease.rent, lease.charges, p.vat)
      const e: Echeance = { id: `e-${lease.id}-${per}`, leaseId: lease.id, lotId: lot.id, tenantId: t.id, period: per, due: `${per}-01`, rent: lease.rent, charges: lease.charges, payments: [], relanceLevel: 0, vat: vat || undefined, vatRate: vat ? p.vat.rate : undefined }
      const ttc = lease.rent + lease.charges + vat
      if (per !== PERIOD || p.pay === 'full') e.payments.push({ date: `${per}-0${per === PERIOD ? 3 : 2}`, amount: ttc, mode: 'Virement' })
      else if (p.pay === 'partial') e.payments.push({ date: '2026-10-05', amount: 6000, mode: 'Virement' })
      echeances.push(e)
    }
  }
}

// ── Dépenses imputées (octobre) ───────────────────────────────────
export const expenses: Expense[] = [
  { id: 'x1', lotId: 'helios-5B', ownerId: 'o1', label: 'Remplacement mitigeur salle de bains', supplier: 'Plomberie Démo SARL', amount: 120, date: '2026-10-06', nature: 'proprietaire' },
  // À la charge du locataire : réglée à l'artisan puis remboursée dans le mois (effet nul sur le net du propriétaire)
  { id: 'xl1', lotId: 'helios-5B', ownerId: 'o1', label: 'Entretien chaudière annuel', supplier: 'Thermique Démo', amount: 180, date: '2026-10-05', nature: 'recuperable', reimbursedAt: '2026-10-12' },
]
{
  const labels: [string, string, number][] = [
    ['Entretien chaudière annuel', 'Thermique Démo', 180],
    ['Remplacement serrure porte palière', 'Serrurerie Démo', 265],
    ['Diagnostic humidité', 'Expertise Bâtiment Démo', 340],
    ['Peinture séjour après sinistre', 'Atelier Peinture Démo', 1250],
    ['Réparation volet roulant', 'Fermetures Démo', 210],
    ['Détartrage ballon eau chaude', 'Thermique Démo', 145],
    ['Remise en état parquet', 'Parqueterie Démo', 890],
    ['Débouchage canalisation', 'Plomberie Démo SARL', 160],
    ['Contrôle installation électrique', 'Électricité Démo', 230],
    ['Remplacement hotte cuisine', 'Électroménager Démo', 420],
  ]
  const occupied = lots.filter((l) => l.tenantId && l.id !== 'helios-5B')
  labels.forEach(([label, supplier, amount], i) => {
    const lot = occupied[(i * 9 + 4) % occupied.length]
    expenses.push({ id: `x${i + 2}`, lotId: lot.id, ownerId: lot.ownerId, label, supplier, amount, date: `2026-10-${pad(int(2, 14))}`, nature: 'proprietaire' })
  })
  // À la charge du locataire, pas encore remboursée : avancée sur le compte du propriétaire, à rembourser par le locataire
  const adv = occupied.find((l) => l.ownerId !== 'o1') ?? occupied[0]
  expenses.push({ id: 'xl2', lotId: adv.id, ownerId: adv.ownerId, label: 'Entretien climatisation', supplier: 'Thermique Démo', amount: 95, date: '2026-10-09', nature: 'recuperable' })
}

// ── Reversements (statut d'octobre) ───────────────────────────────
const revStatus: Reversement['status'][] = ['pret', 'pret', 'vire', 'pret', 'a_verifier', 'pret', 'vire', 'pret', 'pret', 'vire', 'pret', 'en_cours', 'pret', 'vire', 'pret', 'bloque', 'vire', 'pret', 'a_verifier', 'pret', 'vire', 'pret']
export const reversements: Reversement[] = owners.map((o, i) => ({
  ownerId: o.id,
  period: PERIOD,
  status: revStatus[i],
  previousBalance: i === 4 ? -850 : i === 18 ? 312.4 : 0,
  // Démo : origine du solde reporté (données fictives)
  previousDetail:
    i === 4
      ? [{ date: '2026-09-22', label: 'Facture F-2026-0388 · Plomberie Démo SARL · recherche de fuite', lotId: lots.find((l) => l.ownerId === o.id)?.id, amount: -850, why: 'payée depuis le compte du lot le 22 sept., après le reversement de septembre : le compte du lot était déjà à zéro' }]
      : i === 18
        ? [{ date: '2026-09-28', label: 'Régularisation des charges 2025 versée par le syndic', lotId: lots.find((l) => l.ownerId === o.id)?.id, amount: 312.4, why: 'reçue le 28 sept., après le reversement de septembre : elle revient au propriétaire ce mois-ci' }]
        : undefined,
  adjustments: i === 4 ? [{ label: 'Avance travaux toiture (régularisation)', amount: -600 }] : i === 9 ? [{ label: 'Remboursement trop-perçu frais septembre', amount: 45 }] : [],
}))

// ── Opérations de gestion quotidienne ─────────────────────────────
const tOf = (lotId: string) => lots.find((l) => l.id === lotId)?.tenantId ?? undefined
export const operations: Operation[] = [
  { id: 'op1', kind: 'preavis', title: 'Préavis de départ reçu', lotId: 'cap-4A', tenantId: tOf('cap-4A'), status: 'en_cours', priority: 'normale', date: '2026-08-30', due: '2026-11-30', assignee: 'Hugo Fabre', detail: 'Départ prévu le 30 novembre 2026. État des lieux de sortie à planifier, annonce de remise en location à préparer.', steps: [{ label: 'Préavis reçu et enregistré', done: true }, { label: 'Accusé de réception envoyé', done: true }, { label: 'État des lieux de sortie planifié', done: false }, { label: 'Traitement du dépôt de garantie', done: false }] },
  { id: 'op2', kind: 'preavis', title: 'Préavis de départ reçu', lotId: 'charles-2A', tenantId: tOf('charles-2A'), status: 'en_cours', priority: 'normale', date: '2026-09-15', due: '2026-12-15', assignee: 'Hugo Fabre', detail: 'Départ prévu le 15 décembre 2026.', steps: [{ label: 'Préavis reçu et enregistré', done: true }, { label: 'Accusé de réception envoyé', done: false }, { label: 'État des lieux de sortie planifié', done: false }, { label: 'Traitement du dépôt de garantie', done: false }] },
  { id: 'op3', kind: 'preavis', title: 'Préavis de départ reçu', lotId: 'port-6B', tenantId: tOf('port-6B'), status: 'a_traiter', priority: 'basse', date: '2026-10-10', due: '2027-01-10', assignee: 'Hugo Fabre', detail: 'Départ prévu le 10 janvier 2027.', steps: [{ label: 'Préavis reçu et enregistré', done: true }, { label: 'Accusé de réception envoyé', done: false }, { label: 'État des lieux de sortie planifié', done: false }, { label: 'Traitement du dépôt de garantie', done: false }] },
  { id: 'op4', kind: 'sinistre', title: 'Dégât des eaux — infiltration plafond salle de bains', lotId: 'helios-6B', tenantId: tOf('helios-6B'), status: 'en_cours', priority: 'haute', date: '2026-10-09', assignee: 'Marco Aliprandi', detail: 'Fuite provenant du lot supérieur (7B). Constat amiable signé, déclaration à l’assureur de l’immeuble effectuée. Passage du plombier le 16/10.', steps: [{ label: 'Constat amiable reçu', done: true }, { label: 'Déclaration assureur', done: true }, { label: 'Intervention plombier', done: false }, { label: 'Expertise et indemnisation', done: false }] },
  { id: 'op5', kind: 'travaux', title: 'Rénovation cuisine et salle d’eau', lotId: 'helios-8A', status: 'en_cours', priority: 'normale', date: '2026-09-01', due: '2026-11-20', amount: 18400, assignee: 'Marco Aliprandi', detail: 'Devis accepté par le propriétaire le 28/08. Fin de chantier prévue le 20 novembre, relocation dans la foulée.', steps: [{ label: 'Devis validé par le propriétaire', done: true }, { label: 'Acompte versé (30 %)', done: true }, { label: 'Réception des travaux', done: false }, { label: 'Mise en location', done: false }] },
  { id: 'op6', kind: 'travaux', title: 'Remplacement chaudière — 3 devis à comparer', lotId: 'aurore-1A', tenantId: tOf('aurore-1A'), status: 'attente', priority: 'haute', date: '2026-10-07', amount: 6200, assignee: 'Marco Aliprandi', detail: 'Chaudière hors service depuis le 6/10, chauffage d’appoint fourni. En attente de la validation du propriétaire sur le devis retenu.', steps: [{ label: 'Diagnostic technicien', done: true }, { label: '3 devis reçus', done: true }, { label: 'Validation propriétaire', done: false }, { label: 'Intervention', done: false }] },
  { id: 'op7', kind: 'assurance', title: 'Attestation d’assurance habitation expirée', lotId: 'aurore-3B', tenantId: tOf('aurore-3B'), status: 'a_traiter', priority: 'haute', date: '2026-10-01', due: '2026-10-31', assignee: 'Hugo Fabre', detail: 'Attestation expirée le 30/09/2026. Demande de nouvelle attestation à envoyer au locataire.' },
  { id: 'op8', kind: 'assurance', title: 'Attestation d’assurance bientôt expirée', lotId: 'port-5A', tenantId: tOf('port-5A'), status: 'attente', priority: 'normale', date: '2026-10-12', due: '2026-10-28', assignee: 'Hugo Fabre', detail: 'Expiration le 28/10/2026. Rappel automatique envoyé le 12/10.' },
  { id: 'op9', kind: 'renouvellement', title: 'Bail arrivant à échéance — décision de renouvellement', lotId: 'charles-3A', tenantId: tOf('charles-3A'), status: 'a_traiter', priority: 'haute', date: '2026-09-30', due: '2026-11-30', assignee: 'Camille Rinaldi', detail: 'Échéance le 30/11/2026. Proposition de renouvellement à soumettre au propriétaire.' },
  { id: 'op10', kind: 'renouvellement', title: 'Bail arrivant à échéance — décision de renouvellement', lotId: 'port-2B', tenantId: tOf('port-2B'), status: 'a_traiter', priority: 'normale', date: '2026-10-01', due: '2026-12-31', assignee: 'Camille Rinaldi', detail: 'Échéance le 31/12/2026.' },
  { id: 'op11', kind: 'renouvellement', title: 'Bail arrivant à échéance — décision de renouvellement', lotId: 'helios-3A', tenantId: tOf('helios-3A'), status: 'a_traiter', priority: 'normale', date: '2026-10-14', due: '2027-01-10', assignee: 'Camille Rinaldi', detail: 'Échéance le 10/01/2027.' },
  { id: 'op12', kind: 'etat_des_lieux', title: 'État des lieux d’entrée', lotId: 'port-3A', tenantId: tOf('port-3A'), status: 'en_cours', priority: 'normale', date: '2026-10-11', due: '2026-10-31', assignee: 'Hugo Fabre', detail: 'Rendez-vous à fixer avec le futur locataire, entrée prévue le 1er novembre.' },
  { id: 'op13', kind: 'depot', title: 'Restitution du dépôt de garantie', lotId: 'cap-7B', tenantId: formerTenant.id, status: 'a_traiter', priority: 'haute', date: '2026-09-15', due: '2026-11-15', amount: 31500, assignee: 'Léa Moreau', detail: 'Ancien locataire sorti le 15/09/2026. État des lieux de sortie conforme, retenue proposée de 450 € (remise en état peinture).', steps: [{ label: 'État des lieux de sortie', done: true }, { label: 'Retenues justifiées', done: true }, { label: 'Validation propriétaire', done: false }, { label: 'Virement au locataire', done: false }] },
  { id: 'op14', kind: 'document', title: 'Justificatif de revenus manquant', lotId: 'charles-4B', tenantId: tOf('charles-4B'), status: 'attente', priority: 'normale', date: '2026-10-13', assignee: 'Hugo Fabre', detail: 'Dossier du futur locataire incomplet : 3 derniers bulletins de salaire demandés le 13/10.' },
]

// ── Documents ─────────────────────────────────────────────────────
export const documents: Doc[] = []
{
  let n = 0
  const add = (d: Omit<Doc, 'id'>) => documents.push({ id: `d${++n}`, ...d })
  const size = () => `${int(120, 2400)} Ko`
  for (const l of leases) {
    const lot = lotById(l.lotId)
    const t = tenants.find((x) => x.id === l.tenantId)!
    add({ name: `Bail ${l.ref} — ${t.lastName}`, kind: 'Bail', lotId: lot.id, ownerId: l.ownerId, tenantId: t.id, date: l.start, size: size(), status: l.status === 'brouillon' ? 'a_valider' : 'signe' })
    if (l.status !== 'brouillon') {
      add({ name: `Attestation assurance ${t.lastName} ${t.insuranceExpiry.slice(0, 4)}`, kind: 'Attestation assurance', lotId: lot.id, tenantId: t.id, date: addMonths(t.insuranceExpiry, -12), size: size(), status: t.insuranceExpiry < TODAY ? 'expire' : 'recu' })
      add({ name: `Quittance septembre 2026 — ${t.lastName}`, kind: 'Quittance', lotId: lot.id, tenantId: t.id, ownerId: l.ownerId, date: '2026-09-30', size: '84 Ko', status: 'envoye' })
    }
  }
  for (const o of owners) {
    const m = mandates.find((x) => x.ownerId === o.id)!
    add({ name: `Mandat de gestion ${m.ref}`, kind: 'Mandat', ownerId: o.id, date: m.signedAt, size: size(), status: 'signe' })
  }
  ;['o1', 'o2', 'o3', 'o6', 'o10'].forEach((oid) => {
    const o = owners.find((x) => x.id === oid)!
    add({ name: `Compte-rendu de gestion T3 2026 — ${o.name}`, kind: 'Compte-rendu de gestion', ownerId: oid, date: '2026-10-05', size: '312 Ko', status: 'genere' })
  })
  add({ name: 'Devis rénovation cuisine — Atelier Démo', kind: 'Devis', lotId: 'helios-8A', date: '2026-08-21', size: '640 Ko', status: 'signe' })
  add({ name: 'Devis chaudière A — Thermique Démo', kind: 'Devis', lotId: 'aurore-1A', date: '2026-10-08', size: '210 Ko', status: 'a_valider' })
  add({ name: 'Devis chaudière B — Chauffage Démo', kind: 'Devis', lotId: 'aurore-1A', date: '2026-10-09', size: '188 Ko', status: 'a_valider' })
  add({ name: 'Facture plomberie — mitigeur', kind: 'Facture', lotId: 'helios-5B', ownerId: 'o1', date: '2026-10-06', size: '96 Ko', status: 'recu' })
  add({ name: 'État des lieux de sortie — Whitfield', kind: 'État des lieux', lotId: 'cap-7B', tenantId: formerTenant.id, date: '2026-09-15', size: '4,2 Mo', status: 'signe' })
  add({ name: 'État des lieux d’entrée — Lindqvist', kind: 'État des lieux', lotId: 'helios-5B', tenantId: tenants.find((t) => t.lastName === 'Lindqvist')!.id, date: '2024-06-01', size: '3,8 Mo', status: 'signe' })
}

// ── Historique ────────────────────────────────────────────────────
export const events: HistoryEvent[] = []
{
  let n = 0
  const add = (e: Omit<HistoryEvent, 'id'>) => events.push({ id: `ev${++n}`, ...e })
  for (const l of leases) {
    add({ date: l.start, lotId: l.lotId, tenantId: l.tenantId, ownerId: l.ownerId, kind: 'bail', label: l.status === 'brouillon' ? `Bail ${l.ref} préparé — en attente de validation` : `Bail ${l.ref} signé`, actor: 'Camille Rinaldi' })
  }
  const anna = tenants.find((t) => t.lastName === 'Lindqvist')!
  const hero = 'helios-5B'
  add({ date: '2024-06-01', lotId: hero, tenantId: anna.id, kind: 'document', label: 'État des lieux d’entrée signé', actor: 'Hugo Fabre' })
  add({ date: '2025-06-01', lotId: hero, kind: 'systeme', label: 'Révision annuelle du loyer appliquée (paramètre du bail)', actor: 'Moteur LocMate' })
  add({ date: '2026-09-02', lotId: hero, tenantId: anna.id, kind: 'paiement', label: 'Règlement reçu — 3 680,00 €', actor: 'Rapprochement bancaire' })
  add({ date: '2026-09-20', lotId: hero, ownerId: 'o1', kind: 'reversement', label: 'Reversement septembre au propriétaire — 3 255,00 €', actor: 'Léa Moreau' })
  add({ date: '2026-10-01', lotId: hero, kind: 'systeme', label: 'Avis d’échéance d’octobre généré et envoyé', actor: 'Moteur LocMate' })
  add({ date: '2026-10-02', lotId: hero, tenantId: anna.id, kind: 'paiement', label: 'Règlement reçu — 3 680,00 €', actor: 'Rapprochement bancaire' })
  add({ date: '2026-10-06', lotId: hero, ownerId: 'o1', kind: 'travaux', label: 'Facture plomberie imputée au propriétaire — 120,00 €', actor: 'Marco Aliprandi' })
  add({ date: '2026-10-03', lotId: hero, tenantId: anna.id, kind: 'document', label: 'Quittance d’octobre envoyée', actor: 'Moteur LocMate' })
  const bell = tenants.find((t) => t.lastName === 'Bellandi')!
  add({ date: '2026-09-06', lotId: 'mirabel-3B', tenantId: bell.id, kind: 'systeme', label: 'Retard de paiement détecté — échéance de septembre', actor: 'Moteur LocMate' })
  add({ date: '2026-09-12', lotId: 'mirabel-3B', tenantId: bell.id, kind: 'relance', label: 'Rappel amiable envoyé par e-mail — 1 350,00 €', actor: 'Hugo Fabre' })
  add({ date: '2026-10-06', lotId: 'mirabel-3B', tenantId: bell.id, kind: 'systeme', label: 'Second retard détecté — échéance d’octobre', actor: 'Moteur LocMate' })
  add({ date: '2026-09-15', lotId: 'cap-7B', tenantId: formerTenant.id, kind: 'bail', label: 'Fin de bail — départ de M. Oliver Whitfield', actor: 'Hugo Fabre' })
  add({ date: '2026-09-15', lotId: 'cap-7B', kind: 'document', label: 'État des lieux de sortie signé', actor: 'Hugo Fabre' })
  add({ date: '2026-09-28', lotId: 'cap-7B', kind: 'note', label: 'Photos et annonce de remise en location préparées', actor: 'Camille Rinaldi' })
}

export const relances: Relance[] = [
  { id: 'r1', tenantId: tenants.find((t) => t.lastName === 'Bellandi')!.id, level: 1, date: '2026-09-12', subject: 'Rappel — échéance de septembre', amount: 1350, channel: 'E-mail' },
]
// Rappels amiables partis seuls à J+5 (règle de l'agence en mode automatique) pour les retards d'octobre
for (const e of echeances.filter((x) => x.period === PERIOD && x.lotId !== 'mirabel-3B' && (x.months ?? 1) === 1 && addDays(x.due, 5) <= TODAY)) {
  const lotId = e.lotId
  if (e.payments.reduce((a, p) => a + p.amount, 0) >= e.rent + e.charges + (e.vat ?? 0)) continue
  e.relanceLevel = 1
  relances.push({ id: `ra-${lotId}`, tenantId: e.tenantId, level: 1, date: addDays(e.due, 5), subject: 'Rappel amiable — échéance d’octobre', amount: e.rent + e.charges + (e.vat ?? 0) - e.payments.reduce((a, p) => a + p.amount, 0), channel: 'E-mail', auto: true })
}

// Encaissements historiques (pour les graphiques) — novembre 2025 → avril 2026
export const historicalCollections = [
  { period: '2025-11', called: 0.962, collected: 0.951 },
  { period: '2025-12', called: 0.966, collected: 0.958 },
  { period: '2026-01', called: 0.97, collected: 0.944 },
  { period: '2026-02', called: 0.974, collected: 0.962 },
  { period: '2026-03', called: 0.978, collected: 0.97 },
  { period: '2026-04', called: 0.983, collected: 0.973 },
]

// ── Corrections tracées (jamais de suppression : annulation + nouvelle écriture) ──
export const corrections: Correction[] = [
  { id: 'c1', date: '2026-10-07', period: PERIOD, ownerId: 'o1', label: 'Frais de relance imputés par erreur', amount: 30, reason: 'Relance envoyée au mauvais locataire le 03/10 : frais à restituer au propriétaire.', author: 'Camille Rinaldi', kind: 'correction' },
  { id: 'c2', date: '2026-10-09', period: PERIOD, ownerId: 'o1', label: 'Annulation de « Frais de relance imputés par erreur »', amount: -30, reason: 'Montant erroné : les frais facturés étaient de 25 €.', author: 'Camille Rinaldi', kind: 'annulation', reversesId: 'c1' },
  { id: 'c3', date: '2026-10-09', period: PERIOD, ownerId: 'o1', label: 'Frais de relance imputés par erreur', amount: 25, reason: 'Remplace l’écriture c1. Justificatif : facture de frais FR-2026-118.', author: 'Camille Rinaldi', kind: 'correction' },
]

// ── Soldes d'ouverture repris à la migration (30/04/2026) ──
export const openingBalances: OpeningBalance[] = [
  { id: 'ob1', account: 'proprietaire', personId: 'o5', amount: -850, date: '2026-04-30', source: 'Export LOCKimmo · balance mandants, ligne 214', checked: true },
  { id: 'ob2', account: 'proprietaire', personId: 'o19', amount: 312.4, date: '2026-04-30', source: 'Export LOCKimmo · balance mandants, ligne 231', checked: true },
  { id: 'ob3', account: 'proprietaire', personId: 'o1', amount: 0, date: '2026-04-30', source: 'Export LOCKimmo · balance mandants, ligne 198', checked: true },
  { id: 'ob4', account: 'locataire', personId: lots.find((l) => l.id === 'mirabel-3B')!.tenantId!, amount: 0, date: '2026-04-30', source: 'Export LOCKimmo · balance locataires, ligne 77', checked: true },
  { id: 'ob5', account: 'depot', personId: lots.find((l) => l.id === 'helios-5B')!.tenantId!, amount: 10500, date: '2026-04-30', source: 'Export LOCKimmo · dépôts de garantie, ligne 12', checked: true },
  { id: 'ob6', account: 'proprietaire', personId: 'o12', amount: 1240, date: '2026-04-30', source: 'Export LOCKimmo · balance mandants, ligne 205', checked: false },
]

// Démonstration de la sortie d'un locataire en loi n° 887 (déclaration à la Direction de l'Habitat)
Object.assign(lots.find((l) => l.id === 'cap-4A')!, { regime: 'loi887' })
Object.assign(leases.find((l) => l.id === 'l7')!, { regime: 'loi887' })
