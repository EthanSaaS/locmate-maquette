/**
 * Fiche du bien : la source unique des données du bien, reprise par la création assistée de bail.
 * - Le catalogue des champs (section, libellé, aide, « (bail) ») et leurs contrôles sont ici, sans interface.
 * - Ce qui est obligatoire, facultatif ou masqué dépend du secteur : c'est la configuration (config/sectors.json,
 *   copiée dans le store et modifiable dans Paramètres), jamais le code. Aucune règle juridique de fond n'est codée ici.
 * - Les informations du propriétaire, de l'agence et du locataire restent dans leurs fiches : la fiche du bien les relie.
 */
import CONFIG from '../config/sectors.json'
import type { AgencyProfile } from '../data/team'
import type { Building, Doc, Lease, Lot, Mandate, Owner } from '../data/types'
import type { AuditEntry, MandateType } from './property'

// ── Secteurs et configuration ──────────────────────────────────────
export type Sector = 'libre' | 'protege' | 'loi887'
export const SECTORS: Sector[] = ['libre', 'protege', 'loi887']
export type FieldState = 'required' | 'optional' | 'hidden'
export const FIELD_STATE_LABEL: Record<FieldState, string> = { required: 'Obligatoire', optional: 'Facultatif', hidden: 'Masqué' }
export interface SectorDef {
  label: string
  name: string
  law: string
  help: string
  /** Modèle de bail proposé pour ce secteur (null : aucun modèle, la génération est refusée). */
  template: string | null
  fields: Record<string, FieldState>
  /** Emplacements des règles propres au secteur, à définir par l'agence (texte libre, non interprété par le logiciel). */
  rules: Record<string, string>
}
export interface DocType {
  id: string
  label: string
  whenLeased?: boolean
}
export interface SectorConfig {
  version: number
  note?: string
  sectors: Record<Sector, SectorDef>
  docTypes: DocType[]
  /** Diagnostics et documents obligatoires : liste à définir par l'utilisateur. */
  diagnostics: string[]
}
export const DEFAULT_SECTOR_CONFIG = CONFIG as SectorConfig
export const RULE_LABELS: Record<string, string> = { duree: 'Durée du bail', loyer: 'Loyer', indexation: 'Indexation', conge: 'Congé et préavis', depot: 'Dépôt de garantie', autres: 'Autres règles' }

/** Secteur du bien : celui du lot, sinon celui de l'immeuble. « autre » et « à confirmer » = secteur à compléter. */
export function sectorOf(lot: Lot, building?: Building): Sector | null {
  const r = lot.regime ?? building?.regime
  return r === 'libre' || r === 'protege' || r === 'loi887' ? r : null
}

// ── Données de la fiche ────────────────────────────────────────────
export type SheetKind = 'appartement' | 'studio' | 'villa' | 'local' | 'parking' | 'cave' | 'autre'
export const SHEET_KIND_LABEL: Record<SheetKind, string> = { appartement: 'Appartement', studio: 'Studio', villa: 'Villa', local: 'Local / bureau', parking: 'Parking / box', cave: 'Cave', autre: 'Autre' }
export const HABITATION: SheetKind[] = ['appartement', 'studio', 'villa']
export interface AnnexInfo {
  numero: string
  lot: string
  etage: number | null
  bloc: string
}
export type Periodicite = 'mois' | 'trimestre' | 'annee'
export interface SheetFinance {
  annuel?: number
  mode?: 'hors_charges' | 'charges_comprises'
  chargesMode?: 'provisions' | 'forfait'
  chargesParPeriode?: number
  chargesAnnuelles?: number
  periodicite?: Periodicite
  jour?: number
  paiement?: 'cheque' | 'virement' | 'prelevement'
  depot?: number
  depotDest?: 'bailleur' | 'agence'
  indice?: 'IRL' | 'ICC' | 'aucune'
  trimestre?: number
  annee?: number
  valeur?: number
  premiere?: string
  /** Honoraires d'agence à la mise en location, en % du loyer annuel. */
  honoraires?: number
}
/**
 * Champs propres à la fiche. Ceux qui existent déjà sur le lot (numéro, étage, surface, pièces, propriétaire, secteur, statut, loyer appliqué)
 * ou sur l'immeuble (nom, adresse, syndic, équipements communs) n'y sont pas recopiés.
 * Une valeur absente = non renseignée ; une liste vide ou « false » = réponse « aucun / non ».
 */
export interface PropertySheet {
  kind?: SheetKind
  ref?: string
  lotCopro?: string
  /** Tantièmes du lot (règlement de copropriété) : servent à répartir les factures communes de l'immeuble. */
  tantiemes?: number
  habitatRef?: string
  /** Numéro attribué automatiquement à la création (fiche minimale) : à confirmer. */
  numberProvisional?: boolean
  bloc?: string
  escalier?: string
  composition?: string
  outdoor?: { kinds: string[]; surface?: number }
  orientation?: string
  clim?: boolean
  boiler?: { present: boolean; info?: string }
  fireplace?: boolean
  shutters?: string[]
  hasCave?: boolean
  cave?: AnnexInfo
  hasParking?: boolean
  parking?: AnnexInfo
  others?: string[]
  etat?: 'neuf' | 'bon'
  furnished?: boolean
  appliances?: { present: boolean; list: string[]; etat: 'parfait' | 'bon' }
  sanitary?: string[]
  keys?: { keys?: number; badges?: number }
  agency?: boolean
  mandateType?: MandateType
  /** Mandat du bien, établi ou importé dans le parcours « Nouveau bien sous gestion ». */
  mandat?: import('./onboarding').LotMandate
  /** Propriétaires et parts saisis dans le parcours (le premier est le propriétaire du lot). */
  coOwners?: import('./onboarding').CoOwner[]
  pno?: { insurer: string; policy: string; expiry: string }
  finance?: SheetFinance
  /** Autres informations (hors bail) : relevés, comptabilité. */
  technical?: { meter?: string; electricity?: string; water?: string }
  management?: { accountId?: string; reportFrequency?: 'mensuel' | 'trimestriel' | 'annuel' }
  /** Modifications importantes : secteur, propriétaire, loyer de référence. */
  history?: AuditEntry[]
  /** Trace de migration (fiche reconstituée depuis les anciens champs, laissés intacts). */
  migratedFrom?: string
}
export interface BuildingInfo {
  concierge?: boolean
  elevator?: boolean
  heating?: 'collectif' | 'individuel'
  syndicContact?: string
  rules?: boolean
}

// ── Sections et catalogue des champs ───────────────────────────────
export type SectionId = 'identification' | 'immeuble' | 'composition' | 'annexes' | 'etat' | 'gestion' | 'finance' | 'documents'
export const SECTIONS: { id: SectionId; title: string; help: string }[] = [
  { id: 'identification', title: 'Identification', help: 'Ce qui identifie le bien. Le secteur décide des champs demandés et du modèle de bail proposé.' },
  { id: 'immeuble', title: 'Immeuble', help: 'Commun à tous les biens de l’immeuble : saisi une fois, repris pour les autres lots.' },
  { id: 'composition', title: 'Composition et caractéristiques', help: 'La composition pièce par pièce est reprise telle quelle dans le bail.' },
  { id: 'annexes', title: 'Annexes', help: 'Cave et parking loués avec le bien. Répondez « Aucune » s’il n’y en a pas.' },
  { id: 'etat', title: 'État et équipements', help: 'État à l’entrée, location vide ou meublée, équipements fournis au locataire.' },
  { id: 'gestion', title: 'Propriétaire et gestion', help: 'Choisis parmi les fiches existantes : rien n’est ressaisi ici.' },
  { id: 'finance', title: 'Conditions financières de référence', help: 'Valeurs proposées par défaut au prochain bail, modifiables bail par bail.' },
  { id: 'documents', title: 'Documents', help: 'Pièces rattachées au bien. La liste des diagnostics se règle dans Paramètres.' },
]

export interface SheetCtx {
  lot: Lot
  building: Building
  owner?: Owner
  mandate?: Mandate
  agency: AgencyProfile
  /** Bail en cours (actif, en préavis ou en signature). */
  lease?: Lease
  lots: Lot[]
  docs: Doc[]
  config: SectorConfig
}
type Check = { s: 'ok' | 'empty' | 'incomplete' | 'error'; msg?: string }
export interface FieldDef {
  id: string
  section: SectionId
  label: string
  help?: string
  /** Alimente directement le contrat de bail. */
  bail?: boolean
  /** Réglage par défaut ; « locked » = toujours obligatoire, non configurable. */
  def: FieldState | 'locked'
  /** Question conditionnelle : le champ n'existe que si la condition est vraie. */
  when?: (c: SheetCtx) => boolean
  check: (c: SheetCtx) => Check
}

const OK: Check = { s: 'ok' }
const EMPTY: Check = { s: 'empty' }
const has = (v: unknown) => v !== undefined && v !== null && !(typeof v === 'string' && !v.trim())
const answered = (v: unknown, msg?: string): Check => (has(v) ? OK : { s: 'empty', msg })
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, '')
const sh = (c: SheetCtx) => c.lot.sheet ?? {}
const fin = (c: SheetCtx) => sh(c).finance ?? {}
const binfo = (c: SheetCtx) => c.building.info ?? {}
const LOT_FORMAT = /^[0-9A-Za-z][0-9A-Za-z\-/ ]{0,11}$/
const annex = (present: boolean | undefined, a: AnnexInfo | undefined, what: string): Check => {
  if (present === undefined) return EMPTY
  if (!present) return OK
  return a?.numero.trim() && a.lot.trim() ? OK : { s: 'incomplete', msg: `${what} : numéro et lot à préciser` }
}
const list = (v: string[] | undefined): Check => (Array.isArray(v) ? OK : EMPTY)

/** Le catalogue : l'ordre est celui du formulaire. */
export const FIELDS: FieldDef[] = [
  // 1. Identification
  { id: 'sector', section: 'identification', label: 'Secteur', def: 'locked', check: (c) => (sectorOf(c.lot, c.building) ? OK : { s: 'empty', msg: 'Secteur à compléter' }) },
  { id: 'kind', section: 'identification', label: 'Type de bien', def: 'locked', check: (c) => answered(sh(c).kind) },
  {
    id: 'status', section: 'identification', label: 'Statut', def: 'locked',
    check: (c) => (c.lot.status === 'loue' && !c.lease ? { s: 'error', msg: 'Bien « loué » sans bail en cours rattaché : reprenez le bail ou changez le statut' } : OK),
  },
  {
    id: 'ref', section: 'identification', label: 'Référence interne', def: 'optional', help: 'Unique dans le portefeuille. Proposée automatiquement, modifiable.',
    check: (c) => {
      const r = sh(c).ref?.trim()
      if (!r) return EMPTY
      return c.lots.some((l) => l.id !== c.lot.id && l.sheet?.ref && norm(l.sheet.ref) === norm(r)) ? { s: 'error', msg: 'Référence interne déjà utilisée par un autre bien' } : OK
    },
  },
  {
    id: 'number', section: 'identification', label: 'N° de l’appartement (porte)', bail: true, def: 'required',
    check: (c) => {
      if (!c.lot.number.trim() || sh(c).numberProvisional) return { s: 'empty', msg: 'Numéro de l’appartement à confirmer' }
      return c.lots.some((l) => l.id !== c.lot.id && l.buildingId === c.lot.buildingId && norm(l.number) === norm(c.lot.number)) ? { s: 'error', msg: `Le n° ${c.lot.number} existe déjà dans cet immeuble` } : OK
    },
  },
  {
    id: 'lotCopro', section: 'identification', label: 'N° de lot de copropriété', bail: true, def: 'required', help: 'Le numéro du lot dans le règlement de copropriété (ex. 142).',
    check: (c) => {
      const v = sh(c).lotCopro?.trim()
      if (!v) return EMPTY
      if (!LOT_FORMAT.test(v)) return { s: 'error', msg: 'Format attendu : chiffres et lettres (ex. 142 ou 142-B)' }
      return c.lots.some((l) => l.id !== c.lot.id && l.buildingId === c.lot.buildingId && l.sheet?.lotCopro && norm(l.sheet.lotCopro) === norm(v)) ? { s: 'error', msg: `Le lot n° ${v} est déjà attribué à un autre bien de l’immeuble` } : OK
    },
  },
  { id: 'tantiemes', section: 'identification', label: 'Tantièmes du lot', def: 'optional', help: 'Quote-part du lot dans les charges de l’immeuble (règlement de copropriété). Sert à répartir les factures communes.', check: (c) => (sh(c).tantiemes === undefined ? EMPTY : sh(c).tantiemes! > 0 ? OK : { s: 'error', msg: 'Les tantièmes doivent être strictement positifs' }) },
  { id: 'habitatRef', section: 'identification', label: 'Référence Direction de l’Habitat', def: 'optional', help: 'Numéro du logement auprès de la Direction de l’Habitat, si le secteur le prévoit.', check: (c) => answered(sh(c).habitatRef) },
  // 2. Immeuble
  { id: 'building', section: 'immeuble', label: 'Nom de l’immeuble', bail: true, def: 'locked', check: (c) => answered(c.building.name) },
  { id: 'address', section: 'immeuble', label: 'Adresse', bail: true, def: 'locked', check: (c) => answered(c.building.address) },
  { id: 'bloc', section: 'immeuble', label: 'Bloc', bail: true, def: 'optional', check: (c) => (sh(c).bloc === undefined ? EMPTY : OK) },
  { id: 'escalier', section: 'immeuble', label: 'Escalier', def: 'optional', check: (c) => (sh(c).escalier === undefined ? EMPTY : OK) },
  { id: 'floor', section: 'immeuble', label: 'Étage', bail: true, def: 'required', check: (c) => (Number.isFinite(c.lot.floor) ? OK : EMPTY) },
  { id: 'concierge', section: 'immeuble', label: 'Concierge', def: 'optional', check: (c) => answered(binfo(c).concierge) },
  { id: 'elevator', section: 'immeuble', label: 'Ascenseur', def: 'optional', check: (c) => answered(binfo(c).elevator) },
  { id: 'heating', section: 'immeuble', label: 'Chauffage de l’immeuble', def: 'optional', check: (c) => answered(binfo(c).heating) },
  { id: 'syndic', section: 'immeuble', label: 'Syndic', def: 'optional', check: (c) => (c.building.syndic && c.building.syndic !== 'À renseigner' ? OK : EMPTY) },
  { id: 'rules', section: 'immeuble', label: 'Règlement de copropriété disponible', def: 'optional', check: (c) => answered(binfo(c).rules) },
  // 3. Composition
  { id: 'rooms', section: 'composition', label: 'Nombre de pièces', bail: true, def: 'required', check: (c) => (c.lot.rooms > 0 ? OK : EMPTY) },
  { id: 'composition', section: 'composition', label: 'Composition pièce par pièce', bail: true, def: 'required', check: (c) => answered(sh(c).composition) },
  { id: 'surface', section: 'composition', label: 'Surface habitable', def: 'required', check: (c) => (c.lot.surface > 0 ? OK : c.lot.surface < 0 ? { s: 'error', msg: 'La surface doit être strictement positive' } : EMPTY) },
  { id: 'outdoor', section: 'composition', label: 'Extérieurs (balcon, terrasse, loggia, jardin)', def: 'optional', check: (c) => (sh(c).outdoor ? ((sh(c).outdoor?.surface ?? 1) > 0 ? OK : { s: 'error', msg: 'La surface extérieure doit être strictement positive' }) : EMPTY) },
  { id: 'orientation', section: 'composition', label: 'Orientation et vue', def: 'optional', check: (c) => answered(sh(c).orientation) },
  { id: 'clim', section: 'composition', label: 'Climatisation', def: 'optional', check: (c) => answered(sh(c).clim) },
  { id: 'boiler', section: 'composition', label: 'Chaudière individuelle', def: 'optional', when: (c) => binfo(c).heating === 'individuel', check: (c) => answered(sh(c).boiler) },
  { id: 'fireplace', section: 'composition', label: 'Cheminée ou gaine de fumée', def: 'optional', check: (c) => answered(sh(c).fireplace) },
  { id: 'shutters', section: 'composition', label: 'Volets roulants, stores, persiennes', def: 'optional', check: (c) => list(sh(c).shutters) },
  // 4. Annexes
  { id: 'cave', section: 'annexes', label: 'Cave', bail: true, def: 'optional', check: (c) => annex(sh(c).hasCave, sh(c).cave, 'Cave') },
  { id: 'parking', section: 'annexes', label: 'Parking', bail: true, def: 'optional', check: (c) => annex(sh(c).hasParking, sh(c).parking, 'Parking') },
  { id: 'others', section: 'annexes', label: 'Autres dépendances (box, local vélo, mansarde)', def: 'optional', check: (c) => list(sh(c).others) },
  // 5. État et équipements
  { id: 'etat', section: 'etat', label: 'État du bien', bail: true, def: 'required', check: (c) => answered(sh(c).etat) },
  { id: 'furnished', section: 'etat', label: 'Loué vide ou meublé', bail: true, def: 'required', check: (c) => answered(sh(c).furnished) },
  {
    id: 'appliances', section: 'etat', label: 'Électroménager fourni', bail: true, def: 'optional',
    check: (c) => {
      const a = sh(c).appliances
      if (!a) return EMPTY
      return !a.present || a.list.length ? OK : { s: 'incomplete', msg: 'Électroménager : listez les appareils fournis' }
    },
  },
  { id: 'sanitary', section: 'etat', label: 'Équipements sanitaires', def: 'optional', check: (c) => list(sh(c).sanitary) },
  { id: 'keys', section: 'etat', label: 'Clés et badges remis', def: 'optional', check: (c) => answered(sh(c).keys?.keys) },
  // 6. Propriétaire et gestion
  { id: 'owner', section: 'gestion', label: 'Propriétaire (bailleur)', bail: true, def: 'required', check: (c) => (c.owner ? OK : { s: 'empty', msg: 'Propriétaire à choisir' }) },
  {
    id: 'agency', section: 'gestion', label: 'Agence mandataire', bail: true, def: 'optional',
    check: (c) => {
      const a = sh(c).agency
      if (a === undefined) return EMPTY
      if (!a) return OK
      return c.agency.name && c.agency.address && c.agency.rci && c.agency.manager ? OK : { s: 'incomplete', msg: 'Fiche de l’agence incomplète (n° RCI ou gérant) : à compléter dans Paramètres' }
    },
  },
  { id: 'mandate', section: 'gestion', label: 'Mandat', def: 'optional', check: (c) => ((c.mandate && sh(c).mandateType) || sh(c).mandat ? OK : EMPTY) },
  { id: 'pno', section: 'gestion', label: 'Assurance propriétaire non occupant', def: 'optional', check: (c) => answered(sh(c).pno?.insurer) },
  // 7. Conditions financières
  { id: 'loyer', section: 'finance', label: 'Loyer annuel', bail: true, def: 'required', check: (c) => (fin(c).annuel === undefined ? EMPTY : fin(c).annuel! > 0 ? OK : { s: 'error', msg: 'Le loyer doit être strictement positif' }) },
  { id: 'loyerMode', section: 'finance', label: 'Loyer hors charges ou charges comprises', bail: true, def: 'required', check: (c) => answered(fin(c).mode) },
  {
    id: 'charges', section: 'finance', label: 'Charges', bail: true, def: 'required', when: (c) => fin(c).mode !== 'charges_comprises',
    help: 'Provisions : avance ajustée chaque année sur les dépenses réelles. Forfait : montant fixe, sans régularisation.',
    check: (c) => {
      const f = fin(c)
      if (!f.chargesMode && f.chargesParPeriode === undefined && f.chargesAnnuelles === undefined) return EMPTY
      if ((f.chargesParPeriode ?? 1) <= 0 || (f.chargesAnnuelles ?? 1) <= 0) return { s: 'error', msg: 'Les charges doivent être strictement positives' }
      return f.chargesMode && f.chargesParPeriode && f.chargesAnnuelles ? OK : { s: 'incomplete', msg: 'Charges : mode, montant par période et montant annuel' }
    },
  },
  {
    id: 'paiement', section: 'finance', label: 'Périodicité, jour et mode de paiement', bail: true, def: 'required',
    check: (c) => {
      const f = fin(c)
      if (!f.periodicite && !f.jour && !f.paiement) return EMPTY
      if (f.jour !== undefined && (f.jour < 1 || f.jour > 28)) return { s: 'error', msg: 'Jour de paiement : entre le 1er et le 28' }
      return f.periodicite && f.jour && f.paiement ? OK : { s: 'incomplete', msg: 'Paiement : périodicité, jour et mode' }
    },
  },
  { id: 'depot', section: 'finance', label: 'Dépôt de garantie', bail: true, def: 'required', check: (c) => (fin(c).depot === undefined ? EMPTY : fin(c).depot! <= 0 ? { s: 'error', msg: 'Le dépôt doit être strictement positif' } : fin(c).depotDest ? OK : { s: 'incomplete', msg: 'Dépôt : indiquez qui le conserve' }) },
  {
    id: 'indexation', section: 'finance', label: 'Indexation', bail: true, def: 'required',
    help: 'IRL : indice de référence des loyers (logement). ICC : indice du coût de la construction. L’indice de base est celui du trimestre cité au bail.',
    check: (c) => {
      const f = fin(c)
      if (!f.indice) return EMPTY
      if (f.indice === 'aucune') return OK
      return f.trimestre && f.annee && f.valeur && f.valeur > 0 && f.premiere ? OK : { s: 'incomplete', msg: 'Indexation prévue : indice de base à renseigner (trimestre, valeur, première indexation)' }
    },
  },
  { id: 'honoraires', section: 'finance', label: 'Honoraires d’agence', def: 'optional', check: (c) => answered(fin(c).honoraires) },
]

/** Documents attendus : types configurés + diagnostics définis par l'utilisateur. */
export function docFields(cfg: SectorConfig): FieldDef[] {
  const types = [...cfg.docTypes, ...cfg.diagnostics.map((d) => ({ id: `diag:${d}`, label: d, whenLeased: false }))]
  return types.map((t) => ({
    id: `doc:${t.id}`,
    section: 'documents' as const,
    label: t.label,
    def: 'optional' as const,
    when: t.whenLeased ? (c: SheetCtx) => !!c.lease : undefined,
    check: (c: SheetCtx) => (c.docs.some((d) => matchDoc(d, t.id, t.label)) ? OK : EMPTY),
  }))
}
const DOC_HINTS: Record<string, (d: Doc) => boolean> = {
  plan: (d) => /plan/i.test(d.name),
  photos: (d) => d.kind === 'Photos' || /photo/i.test(d.name),
  reglement: (d) => /r[èe]glement/i.test(d.name),
  ancien_bail: (d) => d.kind === 'Bail',
  edl: (d) => d.kind === 'État des lieux',
  assurance_locataire: (d) => d.kind === 'Attestation assurance',
  entretien: (d) => d.kind === 'Facture' && /entretien|chaudi|ramonage|climatis|volet/i.test(d.name),
  amsf: (d) => /amsf/i.test(d.name),
}
export function matchDoc(d: Doc, typeId: string, label: string) {
  if (d.docType) return d.docType === typeId
  return DOC_HINTS[typeId]?.(d) ?? d.name.toLowerCase().includes(label.toLowerCase())
}

/** Réglage effectif d'un champ pour un secteur (sans secteur : réglages par défaut). */
export function fieldState(f: FieldDef, sector: Sector | null, cfg: SectorConfig): FieldState {
  if (f.def === 'locked') return 'required'
  return (sector && cfg.sectors[sector]?.fields[f.id]) || f.def
}

export interface SheetItem {
  id: string
  section: SectionId
  label: string
  bail: boolean
  state: FieldState
  locked: boolean
  status: Check['s']
  msg?: string
}
export type LeaseGate = 'ok' | 'no_sector' | 'no_template' | 'not_ready' | 'not_habitation'
export interface SheetResult {
  sector: Sector | null
  sectorDef: SectorDef | null
  items: SheetItem[]
  /** Pourcentage de champs renseignés parmi ceux affichés (obligatoires et facultatifs). */
  pct: number
  missing: SheetItem[]
  /** Ce qui empêche de créer un bail : champs (bail) obligatoires manquants, incohérences, champs facultatifs commencés mais incomplets. */
  leaseMissing: SheetItem[]
  ready: boolean
  template: string | null
  gate: LeaseGate
  bySection: Record<SectionId, { done: number; total: number; issues: number }>
}

export function evaluateSheet(c: SheetCtx): SheetResult {
  const sector = sectorOf(c.lot, c.building)
  const sectorDef = sector ? c.config.sectors[sector] : null
  const bySection = Object.fromEntries(SECTIONS.map((s) => [s.id, { done: 0, total: 0, issues: 0 }])) as SheetResult['bySection']
  const items: SheetItem[] = []
  for (const f of [...FIELDS, ...docFields(c.config)]) {
    const state = fieldState(f, sector, c.config)
    if (state === 'hidden' || (f.when && !f.when(c))) continue
    const r = f.check(c)
    items.push({ id: f.id, section: f.section, label: f.label, bail: !!f.bail, state, locked: f.def === 'locked', status: r.s, msg: r.msg })
    const b = bySection[f.section]
    b.total++
    if (r.s === 'ok') b.done++
    else if (state === 'required' || r.s === 'error' || r.s === 'incomplete') b.issues++
  }
  const done = items.filter((i) => i.status === 'ok').length
  const missing = items.filter((i) => i.status !== 'ok')
  // « Loué sans bail » se règle justement en reprenant le bail : cette incohérence ne bloque pas sa création
  const leaseMissing = items.filter((i) => i.id !== 'status' && (i.status === 'error' ? true : i.status === 'incomplete' ? i.bail || i.state === 'required' : i.status === 'empty' && i.state === 'required' && (i.bail || i.locked)))
  const ready = !!sector && leaseMissing.length === 0
  const template = sectorDef?.template ?? null
  const kind = c.lot.sheet?.kind
  const habitation = kind ? HABITATION.includes(kind) : c.lot.type !== 'Bureau' && c.lot.type !== 'Parking'
  const gate: LeaseGate = !sector ? 'no_sector' : !habitation ? 'not_habitation' : !template ? 'no_template' : !ready ? 'not_ready' : 'ok'
  return { sector, sectorDef, items, pct: items.length ? Math.round((done / items.length) * 100) : 0, missing, leaseMissing, ready, template, gate, bySection }
}

// ── Migration des biens existants ──────────────────────────────────
/**
 * Reconstitue la fiche depuis les anciens champs (dossier `file`, `details` des visites, annexes texte, bail en cours).
 * Non destructive : les anciens champs restent en place et lisibles ; supprimer `sheet` revient à l'état antérieur.
 */
export function migrateSheet(lot: Lot, lease?: Lease): PropertySheet {
  const d = lot.details ?? {}
  const f = lot.file
  const kind: SheetKind | undefined = f
    ? f.kind === 'appartement' ? (lot.rooms <= 1 ? 'studio' : 'appartement') : f.kind === 'bureau' ? 'local' : (f.kind as SheetKind)
    : lot.type === 'Studio' ? 'studio' : lot.type === 'Bureau' ? 'local' : lot.type === 'Parking' ? 'parking' : 'appartement'
  const fromLabel = (label: string | undefined, etage: number): AnnexInfo | undefined => (label ? { numero: /(\d+[A-Z]?)/i.exec(label)?.[1] ?? '', lot: '', etage, bloc: '' } : undefined)
  const caveLabel = lot.annexes.find((a) => /cave/i.test(a))
  const parkLabel = lot.annexes.find((a) => /parking|box/i.test(a))
  const s: PropertySheet = { kind, migratedFrom: 'lot.file / lot.details / lot.annexes' }
  if (f?.internalRef) s.ref = f.internalRef
  if (d.lotCopro ?? f?.lotCopro) s.lotCopro = d.lotCopro ?? f?.lotCopro
  if (d.block ?? f?.block) s.bloc = d.block ?? f?.block
  if (d.composition ?? f?.composition) s.composition = d.composition ?? f?.composition
  const ann = d.annexDetails ?? f?.annexDetails
  if (ann?.cave || caveLabel) Object.assign(s, { hasCave: true, cave: ann?.cave ?? fromLabel(caveLabel, -1) })
  if (ann?.parking || parkLabel) Object.assign(s, { hasParking: true, parking: ann?.parking ?? fromLabel(parkLabel, -2) })
  if (d.furnished !== undefined) s.furnished = d.furnished
  if (d.condition) s.etat = /neuf/i.test(d.condition) ? 'neuf' : 'bon'
  if (f) {
    s.mandateType = f.mandate.type
    if (f.technical && Object.values(f.technical).some(Boolean)) s.technical = { meter: f.technical.meter, electricity: f.technical.electricity, water: f.technical.water }
    s.management = { accountId: f.management.accountId, reportFrequency: f.management.reportFrequency }
    if (f.technical.vacancyInfo) s.habitatRef = f.technical.vacancyInfo
  }
  if (lot.ownerId) s.agency = true
  // Conditions de référence : le bail en cours, sinon le loyer envisagé
  const fi: SheetFinance = {}
  const rent = lease?.rent ?? lot.rent
  const charges = lease?.charges ?? lot.charges
  if (rent > 0) fi.annuel = rent * 12
  if (lease) {
    fi.mode = charges > 0 ? 'hors_charges' : 'charges_comprises'
    const freq = lease.terms?.frequency
    fi.periodicite = freq === 'trimestrielle' ? 'trimestre' : freq === 'annuelle' ? 'annee' : 'mois'
    const per = fi.periodicite === 'trimestre' ? 3 : fi.periodicite === 'annee' ? 12 : 1
    if (charges > 0) Object.assign(fi, { chargesMode: f?.management.chargesMode === 'forfait' ? 'forfait' : 'provisions', chargesParPeriode: charges * per, chargesAnnuelles: charges * 12 })
    fi.jour = lease.paymentDay
    if (lease.deposit > 0) fi.depot = lease.deposit
    const ix = lease.terms?.indexation
    if (ix && (ix.kind === 'IRL' || ix.kind === 'ICC')) Object.assign(fi, { indice: ix.kind, valeur: ix.refValue, premiere: ix.firstRevision })
    else if (lease.indexation === 'aucune') fi.indice = 'aucune'
  } else if (d.deposit) fi.depot = d.deposit
  if (f?.mandate.depositHolder) fi.depotDest = f.mandate.depositHolder === 'proprietaire' ? 'bailleur' : 'agence'
  if (Object.keys(fi).length) s.finance = fi
  return s
}

/** Libellés d'annexes du lot (compatibilité : carte, listes, anciens écrans) déduits de la fiche. */
export function annexLabels(s: PropertySheet, previous: string[]) {
  const keep = previous.filter((a) => !/cave|parking|box/i.test(a))
  return [...(s.hasCave && s.cave ? [`Cave n° ${s.cave.numero || '—'}`] : []), ...(s.hasParking && s.parking ? [`Parking n° ${s.parking.numero || '—'}`] : []), ...keep]
}

/** Type affiché sur la carte et dans les listes, déduit du type de bien et du nombre de pièces. */
export function lotTypeOf(kind: SheetKind | undefined, rooms: number): Lot['type'] {
  if (kind === 'local') return 'Bureau'
  if (kind === 'parking' || kind === 'cave') return 'Parking'
  if (kind === 'studio' || rooms <= 1) return 'Studio'
  if (kind === 'villa') return '5 pièces'
  return `${Math.min(5, Math.max(2, rooms))} pièces` as Lot['type']
}

/** Référence interne proposée : code immeuble + numéro (ex. CAP-7B). */
export const suggestRef = (building: Building, number: string) => `${building.name.replace(/^(résidence|villa|le|la|les|l’|l')\s+/i, '').normalize('NFD').replace(/[^A-Za-z]/g, '').slice(0, 4).toUpperCase()}-${number.toUpperCase()}`

/** Composition : texte du bail à partir des pièces choisies (« entrée, séjour, cuisine, deux chambres, salle de bains, WC »). */
const WORDS = ['', 'une', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix']
export function compositionText(rooms: { label: string; n: number }[]) {
  return rooms
    .filter((r) => r.n > 0)
    .map((r) => (r.n === 1 ? r.label.toLowerCase() : `${WORDS[r.n] ?? r.n} ${r.label.toLowerCase().replace(/^(\S+)/, (w) => (w.endsWith('s') ? w : `${w}s`))}`))
    .join(', ')
    .replace(/\bwcs\b/g, 'WC')
    .replace(/\bwc\b/g, 'WC')
}
