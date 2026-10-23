/**
 * Domaine « Bien » : le dossier permanent d'un bien, indépendant de tout bail.
 * Un bien survit aux changements de locataire et peut porter plusieurs baux successifs.
 * Les règles monégasques proposent des valeurs par défaut ; elles n'interdisent pas les exceptions contractuelles.
 */
import type { Regime } from '../data/types'

export type PropertyKind = 'appartement' | 'villa' | 'bureau' | 'cave' | 'parking' | 'autre'
export const KIND_LABEL: Record<PropertyKind, string> = { appartement: 'Appartement', villa: 'Villa / maison', bureau: 'Bureau / local', cave: 'Cave', parking: 'Parking', autre: 'Autre' }

export type DependencyKind = 'cave' | 'parking' | 'chambre_service' | 'box' | 'autre'
export const DEPENDENCY_LABEL: Record<DependencyKind, string> = { cave: 'Cave', parking: 'Parking', chambre_service: 'Chambre de service', box: 'Box', autre: 'Autre' }
export interface Dependency {
  id: string
  kind: DependencyKind
  label: string
  /** Louée séparément : devient un bien autonome relié au bien principal. */
  separate?: boolean
  lotId?: string
}

export type MandateType = 'gestion_complete' | 'location_seule' | 'autre'
export const MANDATE_LABEL: Record<MandateType, string> = { gestion_complete: 'Gestion complète', location_seule: 'Mise en location uniquement', autre: 'Autre' }
export const VALIDATION_PREFS = ['Délégation complète', 'Consultation avant travaux', 'Consultation avant vote en assemblée', 'Validation des nouveaux locataires']

export type PropertyDocKind = 'titre' | 'immeuble' | 'diagnostic' | 'technique' | 'ancien_bail' | 'plan' | 'autre'
export const DOC_KIND_LABEL: Record<PropertyDocKind, string> = { titre: 'Titre / fiche propriétaire', immeuble: 'Documents de l’immeuble', diagnostic: 'Diagnostic', technique: 'Document technique', ancien_bail: 'Ancienne documentation locative', plan: 'Plan', autre: 'Autre' }
export interface PropertyDoc {
  id: string
  kind: PropertyDocKind
  name: string
  at: string
}

/** Journal d'audit : qui, quand, quoi, ancienne et nouvelle valeur, motif. */
export interface AuditEntry {
  at: string
  by: string
  action: string
  field?: string
  before?: string
  after?: string
  reason?: string
}

export interface PropertyFile {
  kind: PropertyKind
  dependencies: Dependency[]
  /** Bien autonome issu d'une dépendance : lien vers le bien principal. */
  parentLotId?: string
  internalRef?: string
  block?: string
  door?: string
  /** N° de lot de copropriété (désignation du bail). */
  lotCopro?: string
  /** Composition de l'appartement, reprise dans le bail. */
  composition?: string
  /** Cave et parking loués avec le bien : numéro, lot, étage, bloc. */
  annexDetails?: { cave?: { numero: string; lot: string; etage: number | null; bloc: string } | null; parking?: { numero: string; lot: string; etage: number | null; bloc: string } | null }
  mandate: { type: MandateType; depositHolder: 'agence' | 'proprietaire'; validation: string[]; feeRate?: number }
  technical: { meter?: string; electricity?: string; water?: string; vacancyInfo?: string }
  management: { accountId: string; chargesMode: 'provisions_regularisation' | 'forfait' | 'reel'; reportFrequency: 'mensuel' | 'trimestriel' | 'annuel' }
  docs: PropertyDoc[]
  audit: AuditEntry[]
  createdAt: string
}

/** Statut initial proposé dans le parcours (correspondance avec les statuts de la carte). */
export type InitialStatus = 'vacant' | 'occupe' | 'mise_en_location' | 'hors_gestion'
export const INITIAL_STATUS_LABEL: Record<InitialStatus, string> = { vacant: 'Vacant', occupe: 'Occupé', mise_en_location: 'En cours de mise en location', hors_gestion: 'Hors gestion' }
export const toLotStatus = (s: InitialStatus) => ({ vacant: 'vacant', occupe: 'loue', mise_en_location: 'preparation', hors_gestion: 'hors_gestion' }) [s] as 'vacant' | 'loue' | 'preparation' | 'hors_gestion'

/** Ce que le régime prépare, sans créer de bail. Les valeurs sont des suggestions modifiables. */
export const REGIME_INFO: Record<Regime, { badge: string; tone: 'neutral' | 'brand' | 'warn'; explain: string; obligations: string[]; blocksLease: boolean }> = {
  libre: { badge: 'Secteur libre', tone: 'neutral', explain: 'Loyer et conditions fixés entre les parties.', obligations: ['Durée, préavis, indexation et renouvellement se règlent dans le bail.'], blocksLease: false },
  protege: { badge: 'Secteur protégé', tone: 'brand', explain: 'Loi n° 1.235 : logements achevés avant le 1er septembre 1947, loués aux personnes protégées.', obligations: ['Déclaration de vacance et démarches auprès de la Direction de l’Habitat.', 'Bail sur le modèle et le visa de l’Habitat ; loyer et révision encadrés.'], blocksLease: false },
  loi887: { badge: 'Loi n° 887', tone: 'brand', explain: 'Régime distinct du secteur protégé et du secteur libre. Plusieurs points restent à confirmer avant toute automatisation.', obligations: ['Règles séparées, paramétrables au bail.', 'Déclaration de vacance à la Direction de l’Habitat (à confirmer).'], blocksLease: false },
  autre: { badge: 'Autre régime', tone: 'warn', explain: 'Régime à préciser : aucune règle automatique n’est appliquée.', obligations: ['Le bail pourra être préparé, mais pas activé tant que le régime n’est pas précisé.'], blocksLease: true },
  a_confirmer: { badge: 'Régime à confirmer', tone: 'warn', explain: 'Le bien peut être créé ; le bail ne pourra pas être activé tant que le régime n’est pas confirmé.', obligations: ['À confirmer avant le premier bail : les règles financières en dépendent.'], blocksLease: true },
}

export interface PropertyDraft {
  kind: PropertyKind
  dependencies: Dependency[]
  address: string
  quartier: string | null
  buildingId?: string
  buildingName: string
  built: number
  floors: number
  block: string
  floor: number
  door: string
  internalRef: string
  initialStatus: InitialStatus
  ownerId: string
  mandateType: MandateType
  depositHolder: 'agence' | 'proprietaire'
  validation: string[]
  feeRate?: number
  surface: number
  rooms: number
  bedrooms: number
  bathrooms: number
  furnished: boolean
  annexes: string[]
  technical: PropertyFile['technical']
  regime: Regime
  docs: PropertyDoc[]
  accountId: string
  chargesMode: PropertyFile['management']['chargesMode']
  reportFrequency: PropertyFile['management']['reportFrequency']
  rent: number
  charges: number
  /** Désignation au bail : n° de lot de copropriété et composition (saisis une seule fois, repris par le bail). */
  lotCopro?: string
  composition?: string
}

/** Champs « bloquants » (création impossible) et « à compléter » (création possible, rappel dans la fiche). */
export function checkProperty(d: PropertyDraft, existingRefs: string[]) {
  const blocking: string[] = []
  const toComplete: string[] = []
  if (!d.address.trim()) blocking.push('Adresse')
  else if (!d.quartier) blocking.push('Adresse à Monaco (quartier non reconnu)')
  if (!d.buildingId && !d.buildingName.trim()) blocking.push('Immeuble ou résidence')
  if (!d.door.trim()) blocking.push('Porte / lot interne')
  if (d.internalRef.trim() && existingRefs.map((x) => x.toLowerCase()).includes(d.internalRef.trim().toLowerCase())) blocking.push('Référence interne déjà utilisée')
  if (d.initialStatus !== 'hors_gestion' && !d.ownerId) blocking.push('Propriétaire (obligatoire pour un bien en gestion)')
  if (!d.surface) toComplete.push('Surface')
  if (d.regime === 'a_confirmer' || d.regime === 'autre') toComplete.push('Régime locatif (à confirmer avant le premier bail)')
  if (!d.docs.length) toComplete.push('Documents du bien')
  if (!d.technical.meter && !d.technical.electricity) toComplete.push('Références techniques (compteur, électricité)')
  if (d.mandateType !== 'location_seule' && d.feeRate === undefined) toComplete.push('Taux de frais de gestion (mandat)')
  return { blocking, toComplete }
}
