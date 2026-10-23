/**
 * Domaine « Bien » : ancien dossier permanent (`Lot.file`), conservé pour les biens existants.
 * La fiche du bien (source unique, configurable par secteur) est dans domain/sheet.ts.
 * Un bien survit aux changements de locataire et peut porter plusieurs baux successifs.
 * Les règles monégasques proposent des valeurs par défaut ; elles n'interdisent pas les exceptions contractuelles.
 */
import type { Regime } from '../data/types'

export type PropertyKind = 'appartement' | 'villa' | 'bureau' | 'cave' | 'parking' | 'autre'

export type DependencyKind = 'cave' | 'parking' | 'chambre_service' | 'box' | 'autre'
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

export type PropertyDocKind = 'titre' | 'immeuble' | 'diagnostic' | 'technique' | 'ancien_bail' | 'plan' | 'autre'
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

/** Ce que le régime prépare, sans créer de bail. Les valeurs sont des suggestions modifiables. */
export const REGIME_INFO: Record<Regime, { badge: string; tone: 'neutral' | 'brand' | 'warn'; explain: string; obligations: string[]; blocksLease: boolean }> = {
  libre: { badge: 'Secteur libre', tone: 'neutral', explain: 'Loyer et conditions fixés entre les parties.', obligations: ['Durée, préavis, indexation et renouvellement se règlent dans le bail.'], blocksLease: false },
  protege: { badge: 'Secteur protégé', tone: 'brand', explain: 'Loi n° 1.235 : logements achevés avant le 1er septembre 1947, loués aux personnes protégées.', obligations: ['Déclaration de vacance et démarches auprès de la Direction de l’Habitat.', 'Bail sur le modèle et le visa de l’Habitat ; loyer et révision encadrés.'], blocksLease: false },
  loi887: { badge: 'Loi n° 887', tone: 'brand', explain: 'Régime distinct du secteur protégé et du secteur libre. Plusieurs points restent à confirmer avant toute automatisation.', obligations: ['Règles séparées, paramétrables au bail.', 'Déclaration de vacance à la Direction de l’Habitat (à confirmer).'], blocksLease: false },
  autre: { badge: 'Autre régime', tone: 'warn', explain: 'Régime à préciser : aucune règle automatique n’est appliquée.', obligations: ['Le bail pourra être préparé, mais pas activé tant que le régime n’est pas précisé.'], blocksLease: true },
  a_confirmer: { badge: 'Régime à confirmer', tone: 'warn', explain: 'Le bien peut être créé ; le bail ne pourra pas être activé tant que le régime n’est pas confirmé.', obligations: ['À confirmer avant le premier bail : les règles financières en dépendent.'], blocksLease: true },
}
