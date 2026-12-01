/**
 * Registre central des offres et des droits d'accès.
 *
 * L'accès à une fonctionnalité dépend de DEUX dimensions :
 *  1. l'offre souscrite par l'agence (Centraliser, Automatiser, Connecter) ;
 *  2. le rôle de l'utilisateur (administrateur, gestionnaire, comptable).
 *
 * Dans la maquette, ces contrôles s'appliquent à la navigation, aux pages et aux actions.
 * En production, les mêmes règles doivent être appliquées côté serveur (règles d'accès de la base,
 * fonctions serveur) : un contrôle uniquement visuel ne protège rien.
 */
import type { Role } from '../data/team'
import { MVP } from './edition'

export type PlanId = 'centraliser' | 'automatiser' | 'connecter'

/**
 * Mode démonstration : autorise le sélecteur d'offre (réservé à un administrateur).
 * Dans une version commerciale, l'offre viendrait du service d'abonnement côté serveur et
 * ce sélecteur doit être désactivé (DEMO_MODE = false) : il ne peut pas servir à contourner les droits.
 */
export const DEMO_MODE = true

/**
 * Tarification : prix mensuel HT = base + max(0, lots − lots inclus) × prix du lot supplémentaire.
 * Hypothèse commerciale de la maquette, modifiable ici uniquement. Aucun paiement réel.
 */
export const INCLUDED_LOTS = 50
export const PRICING: Record<PlanId, { base: number; extra: number }> = {
  centraliser: { base: 149, extra: 2 },
  automatiser: { base: 279, extra: 3.5 },
  connecter: { base: 479, extra: 5 },
}
export const priceFor = (plan: PlanId, lots: number) => PRICING[plan].base + Math.max(0, Math.round(lots) - INCLUDED_LOTS) * PRICING[plan].extra
/** Coût effectif par lot : prix réel de l'abonnement ÷ nombre de lots (≠ prix du lot supplémentaire). */
export const perLot = (plan: PlanId, lots: number) => priceFor(plan, lots) / Math.max(1, Math.round(lots))

export interface PlanCopy {
  label: string
  /** Prix de base (50 lots inclus), conservé pour les écrans existants. */
  price: number
  tagline: string
  hook: string
  description: string[]
  noMore: string[]
  gets: string[]
  includesPrevious?: PlanId
  notIncluded?: string
  benefit: string
  promise: string
  highlights: string[]
}

export const PLANS: Record<PlanId, PlanCopy> = {
  centraliser: {
    label: 'Centraliser',
    price: PRICING.centraliser.base,
    tagline: 'Arrêtez de chercher.',
    hook: '« Fini les fichiers éparpillés et les heures à retrouver une information. »',
    description: ['Tous vos biens, loyers, documents et comptes réunis au même endroit.', 'Retrouvez ce dont vous avez besoin en quelques clics et gardez une vision claire de votre gestion locative.'],
    noMore: ['Chercher un bail ou une facture dans plusieurs dossiers.', 'Multiplier les tableaux Excel pour suivre les loyers.', 'Perdre du temps à rapprocher les paiements et les biens.'],
    gets: ['Carte interactive du patrimoine immobilier à Monaco', 'Navigation par immeuble, étage et logement', 'Fiches détaillées des biens', 'Fiches propriétaires et locataires', 'Gestion des loyers et des charges', 'Comptabilité locative', 'Import des relevés bancaires', 'Rapprochement bancaire', 'Documents, quittances et factures', 'Importation des baux existants', 'Informations et échéances des baux', 'Alertes essentielles', 'Interface web agence sur ordinateur et mobile'],
    notIncluded: 'Non inclus : génération des baux, portails clients, messagerie, gestion avancée des incidents.',
    benefit: '« Moins de recherches, moins de ressaisies, une gestion plus sereine. »',
    promise: 'Arrêtez de chercher.',
    highlights: ['Carte, immeubles, étages et logements', 'Loyers, charges, quittances et comptabilité locative', 'Relevés bancaires et rapprochement', 'Documents et baux existants'],
  },
  automatiser: {
    label: 'Automatiser',
    price: PRICING.automatiser.base,
    tagline: 'Arrêtez de répéter.',
    hook: '« Moins d’appels, moins de relances, moins de tâches répétitives. »',
    description: ['Vos baux se préparent à partir des informations existantes.', 'Vos locataires signalent leurs problèmes et retrouvent leurs documents directement dans LocMate. Votre agence suit les demandes sans multiplier les échanges.'],
    noMore: ['Ressaisir les mêmes informations pour préparer un bail.', 'Recevoir plusieurs appels simplement pour connaître l’avancement d’une demande.', 'Envoyer manuellement les mêmes documents et informations.', 'Rechercher l’historique d’un échange dans WhatsApp ou Outlook.'],
    includesPrevious: 'centraliser',
    gets: ['Génération assistée des baux monégasques à partir des données disponibles', 'Sélection de modèles de contrats configurés', 'Prévisualisation et export des baux', 'Portail web locataire', 'Portail web propriétaire', 'Application mobile LocMate : interfaces agence, locataire et propriétaire', 'Messagerie privée intégrée', 'Envoi de documents et pièces jointes', 'États des lieux d’entrée et de sortie sur téléphone, avec comparaison, signatures et PDF', 'Déclaration d’incidents avec photos', 'Suivi des incidents et de leur avancement', 'Centralisation des demandes et des échanges', 'Notifications et rappels', 'Relances automatisées', 'Accès aux informations locatives et financières autorisées'],
    benefit: '« Une agence plus réactive, des clients mieux informés et du temps récupéré chaque semaine. »',
    promise: 'Arrêtez de répéter.',
    highlights: ['Tout Centraliser', 'Baux préparés à partir des données existantes', 'Portails et application locataire, propriétaire, agence', 'Incidents, messagerie, notifications et relances'],
  },
  connecter: {
    label: 'Connecter',
    price: PRICING.connecter.base,
    tagline: 'Arrêtez de courir après tout le monde.',
    hook: '« Ne passez plus vos journées à courir après les devis et les interventions. »',
    description: ['Artisans, propriétaires et partenaires participent au suivi des dossiers depuis des espaces sécurisés.', 'Les devis, validations, rendez-vous et factures avancent dans un même processus.'],
    noMore: ['Relancer plusieurs fois un artisan pour obtenir son devis.', 'Multiplier les appels pour fixer une date d’intervention.', 'Transférer les mêmes pièces au propriétaire, à l’assureur et au comptable.', 'Rechercher qui doit encore valider ou traiter un dossier.'],
    includesPrevious: 'automatiser',
    gets: ['Portail web artisan accessible par lien sécurisé', 'Consultation des demandes d’intervention autorisées', 'Dépôt de devis', 'Proposition de dates d’intervention', 'Suivi des interventions', 'Dépôt de comptes rendus et factures', 'Validation des devis par les propriétaires autorisés', 'Centralisation de l’historique des décisions', 'Dossiers sinistres et documents associés', 'Partage documentaire sécurisé pour les assurances', 'Partage de documents et exports pour les comptables', 'Attribution de portefeuilles et de dossiers aux collaborateurs', 'Suivi simple des tâches et responsabilités', 'Tableau de bord de coordination des interventions'],
    benefit: '« Moins de coordination manuelle, des interventions mieux suivies et une équipe qui garde le contrôle. »',
    promise: 'Arrêtez de courir après tout le monde.',
    highlights: ['Tout Automatiser', 'Portail artisan : devis, dates, comptes rendus, factures', 'Validations des propriétaires, dossiers sinistres, espace comptable', 'Portefeuilles, tâches et coordination des interventions'],
  },
}
export const PLAN_ORDER: PlanId[] = ['centraliser', 'automatiser', 'connecter']
const rank = (p: PlanId) => PLAN_ORDER.indexOf(p)

export type FeatureKey =
  | 'property_management'
  | 'accounting'
  | 'bank_reconciliation'
  | 'lease_generation'
  | 'tenant_portal'
  | 'owner_portal'
  | 'incident_management'
  | 'messaging'
  | 'standard_automations'
  | 'growth_crm'
  | 'team_management'
  | 'advanced_workflows'
  | 'mobile_agency'
  | 'mobile_clients'
  | 'visit'
  | 'artisan_portal'
  | 'quote_approval'
  | 'insurance_claims'
  | 'accountant_portal'
  | 'coordination_dashboard'

const ALL: Role[] = ['admin', 'gestionnaire', 'comptable']

/** « hors_offre » : implémenté mais hors de la gamme commerciale actuelle (jamais accessible). */
export const FEATURES: Record<FeatureKey, { label: string; plan: PlanId | 'hors_offre'; roles: Role[] }> = {
  property_management: { label: 'Biens, carte, immeubles et logements', plan: 'centraliser', roles: ALL },
  accounting: { label: 'Loyers, encaissements et comptabilité locative', plan: 'centraliser', roles: ['admin', 'comptable'] },
  bank_reconciliation: { label: 'Import de relevés et rapprochement', plan: 'centraliser', roles: ['admin', 'comptable'] },
  lease_generation: { label: 'Génération assistée des baux', plan: 'automatiser', roles: ['admin', 'gestionnaire'] },
  tenant_portal: { label: 'Portail et application locataire', plan: 'automatiser', roles: ['admin', 'gestionnaire'] },
  owner_portal: { label: 'Portail et application propriétaire', plan: 'automatiser', roles: ['admin', 'gestionnaire', 'comptable'] },
  incident_management: { label: 'Déclaration et suivi des incidents', plan: 'automatiser', roles: ['admin', 'gestionnaire'] },
  messaging: { label: 'Messagerie intégrée', plan: 'automatiser', roles: ['admin', 'gestionnaire'] },
  standard_automations: { label: 'Notifications, rappels et relances automatisées', plan: 'automatiser', roles: ['admin'] },
  mobile_agency: { label: 'Application mobile LocMate (interface agence)', plan: 'automatiser', roles: ALL },
  mobile_clients: { label: 'Application mobile LocMate (interfaces locataire et propriétaire)', plan: 'automatiser', roles: ALL },
  visit: { label: 'Missions sur le terrain : états des lieux, premières visites, visites commerciales', plan: 'automatiser', roles: ['admin', 'gestionnaire'] },
  artisan_portal: { label: 'Portail artisan : devis, dates, comptes rendus et factures', plan: 'connecter', roles: ['admin', 'gestionnaire'] },
  quote_approval: { label: 'Validation des devis par les propriétaires', plan: 'connecter', roles: ['admin', 'gestionnaire'] },
  insurance_claims: { label: 'Dossiers sinistres et espace assureur', plan: 'connecter', roles: ['admin', 'gestionnaire'] },
  accountant_portal: { label: 'Exports pour le cabinet comptable', plan: 'connecter', roles: ['admin', 'comptable'] },
  team_management: { label: 'Portefeuilles, tâches et responsabilités', plan: 'connecter', roles: ['admin'] },
  advanced_workflows: { label: 'Workflows de coordination', plan: 'connecter', roles: ['admin'] },
  coordination_dashboard: { label: 'Tableau de bord de coordination des interventions', plan: 'connecter', roles: ['admin', 'gestionnaire'] },
  growth_crm: { label: 'CRM de prospection', plan: 'hors_offre', roles: ['admin', 'gestionnaire'] },
}

/**
 * Édition MVP (démo en direct) : incidents, portails (locataire, propriétaire, artisan, assureur, cabinet),
 * applications mobiles, missions terrain et équipe sont retirés. Les offres n'existent pas : le reste est ouvert selon le rôle.
 */
const MVP_OFF: FeatureKey[] = ['incident_management', 'artisan_portal', 'quote_approval', 'insurance_claims', 'coordination_dashboard', 'advanced_workflows', 'tenant_portal', 'owner_portal', 'mobile_agency', 'mobile_clients', 'visit', 'accountant_portal', 'team_management']

export type Denial = null | { reason: 'plan'; needed: PlanId } | { reason: 'role' } | { reason: 'unavailable' }

/** Seule fonction de décision : utilisée partout (navigation, pages, actions). */
export function check(plan: PlanId, role: Role, key: FeatureKey): Denial {
  const f = FEATURES[key]
  if (f.plan === 'hors_offre' || (MVP && MVP_OFF.includes(key))) return { reason: 'unavailable' }
  if (!MVP && rank(plan) < rank(f.plan)) return { reason: 'plan', needed: f.plan }
  if (!f.roles.includes(role)) return { reason: 'role' }
  return null
}
export const can = (plan: PlanId, role: Role, key: FeatureKey) => check(plan, role, key) === null
/** Droit de l'offre seul (sans le rôle) : pour les espaces externes (artisan, assureur, comptable) et les automatismes. */
export const planHas = (plan: PlanId, key: FeatureKey) => FEATURES[key].plan !== 'hors_offre' && !(MVP && MVP_OFF.includes(key)) && (MVP || rank(plan) >= rank(FEATURES[key].plan as PlanId))

/** Fonctionnalités ajoutées par une offre (pour la comparaison et l'accueil). */
export const featuresOf = (p: PlanId) => (Object.keys(FEATURES) as FeatureKey[]).filter((k) => FEATURES[k].plan === p)
