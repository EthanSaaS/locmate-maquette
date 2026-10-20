/**
 * Registre central des offres et des droits d'accès.
 *
 * L'accès à une fonctionnalité dépend de DEUX dimensions :
 *  1. l'offre souscrite par l'agence (Essential, Automate, Performance) ;
 *  2. le rôle de l'utilisateur (administrateur, gestionnaire, comptable).
 *
 * Dans la maquette, ces contrôles s'appliquent à la navigation, aux pages et aux actions.
 * En production, les mêmes règles doivent être appliquées côté serveur (règles d'accès de la base,
 * fonctions serveur) : un contrôle uniquement visuel ne protège rien.
 */
import type { Role } from '../data/team'

export type PlanId = 'essential' | 'automate' | 'performance'

/** Prix mensuels HT, modifiables ici. Limites de lots et dépassements : non définis à ce stade. */
export const PLANS: Record<PlanId, { label: string; price: number; promise: string; highlights: string[] }> = {
  essential: {
    label: 'Essential',
    price: 299,
    promise: 'Centralisez votre gestion locative.',
    highlights: ['Carte de Monaco, immeubles, étages et logements', 'Baux, loyers, charges et quittances', 'Encaissements et import de relevés', 'Comptabilité locative et documents', 'Alertes et échéances essentielles'],
  },
  automate: {
    label: 'Automate',
    price: 599,
    promise: 'Automatisez votre gestion. Libérez votre quotidien.',
    highlights: ['Tout Essential', 'Incidents structurés : prestataires, devis, factures, fiche d’intervention', 'Visites & création de biens depuis le téléphone', 'Génération assistée des baux et propositions', 'Applications agence, locataire et propriétaire avec notifications'],
  },
  performance: {
    label: 'Performance',
    price: 899,
    promise: 'Développez votre portefeuille. Pas votre charge de travail.',
    highlights: ['Tout Automate', 'LocMate Growth : prospects, propositions, mandats', 'Visites rattachées au CRM et au pipeline', 'Équipe : portefeuilles, tâches, responsabilités', 'Workflows prédéfinis'],
  },
}
export const ENTERPRISE = { label: 'Enterprise', note: 'Marque blanche, portail à vos couleurs, accompagnement dédié : sur devis' }
export const PLAN_ORDER: PlanId[] = ['essential', 'automate', 'performance']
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

const ALL: Role[] = ['admin', 'gestionnaire', 'comptable']

export const FEATURES: Record<FeatureKey, { label: string; plan: PlanId; roles: Role[] }> = {
  property_management: { label: 'Biens, carte, immeubles et logements', plan: 'essential', roles: ALL },
  accounting: { label: 'Loyers, encaissements et comptabilité locative', plan: 'essential', roles: ['admin', 'comptable'] },
  bank_reconciliation: { label: 'Import de relevés et rapprochement', plan: 'essential', roles: ['admin', 'comptable'] },
  lease_generation: { label: 'Génération assistée des baux', plan: 'automate', roles: ['admin', 'gestionnaire'] },
  tenant_portal: { label: 'Portail locataire', plan: 'automate', roles: ['admin', 'gestionnaire'] },
  owner_portal: { label: 'Portail propriétaire', plan: 'automate', roles: ['admin', 'gestionnaire', 'comptable'] },
  incident_management: { label: 'Circuit des incidents', plan: 'automate', roles: ['admin', 'gestionnaire'] },
  messaging: { label: 'Messagerie intégrée', plan: 'automate', roles: ['admin', 'gestionnaire'] },
  standard_automations: { label: 'Automatisations standards', plan: 'automate', roles: ['admin'] },
  growth_crm: { label: 'LocMate Growth : CRM des mandats', plan: 'performance', roles: ['admin', 'gestionnaire'] },
  team_management: { label: 'Espace Équipe : portefeuilles et tâches', plan: 'performance', roles: ['admin'] },
  advanced_workflows: { label: 'Workflows prédéfinis', plan: 'performance', roles: ['admin'] },
  // L'agence garde l'usage mobile de ses fonctions dès Automate ; Growth et Visite s'y ajoutent en Performance
  mobile_agency: { label: 'Application mobile agence (incidents, messages, argent)', plan: 'automate', roles: ALL },
  mobile_clients: { label: 'Application mobile locataires et propriétaires', plan: 'automate', roles: ALL },
  visit: { label: 'Visites & création de biens depuis le téléphone', plan: 'automate', roles: ['admin', 'gestionnaire'] },
}

export type Denial = null | { reason: 'plan'; needed: PlanId } | { reason: 'role' }

/** Seule fonction de décision : utilisée partout (navigation, pages, actions). */
export function check(plan: PlanId, role: Role, key: FeatureKey): Denial {
  const f = FEATURES[key]
  if (rank(plan) < rank(f.plan)) return { reason: 'plan', needed: f.plan }
  if (!f.roles.includes(role)) return { reason: 'role' }
  return null
}
export const can = (plan: PlanId, role: Role, key: FeatureKey) => check(plan, role, key) === null

/** Fonctionnalités ajoutées par une offre (pour la comparaison et l'accueil). */
export const featuresOf = (p: PlanId) => (Object.keys(FEATURES) as FeatureKey[]).filter((k) => FEATURES[k].plan === p)
