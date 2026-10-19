/**
 * LocMate Growth : acquisition de nouveaux mandats de GESTION locative (pas de transaction).
 * Données saisies par l'agence ou importées de ses propres fichiers — aucune collecte automatique.
 */
import type { Quartier } from './types'

export type GrowthStage = 'nouveau' | 'contact' | 'rdv' | 'proposition' | 'negociation' | 'signe' | 'perdu'

/** Probabilités de conversion par étape : paramètres de l'agence, pas une prédiction. */
export const STAGES: { key: GrowthStage; label: string; probability: number }[] = [
  { key: 'nouveau', label: 'Nouveau prospect', probability: 5 },
  { key: 'contact', label: 'Contact établi', probability: 15 },
  { key: 'rdv', label: 'Rendez-vous programmé', probability: 30 },
  { key: 'proposition', label: 'Proposition envoyée', probability: 50 },
  { key: 'negociation', label: 'Négociation', probability: 70 },
  { key: 'signe', label: 'Mandat signé', probability: 100 },
  { key: 'perdu', label: 'Perdu ou abandonné', probability: 0 },
]
export const stageOf = (k: GrowthStage) => STAGES.find((s) => s.key === k)!

export type Origin = 'Recommandation' | 'Site web' | 'Appel entrant' | 'Réseau' | 'Copropriété gérée' | 'Salon'

export interface Interaction {
  date: string
  kind: 'appel' | 'rdv' | 'email' | 'note' | 'proposition'
  text: string
  by: string
}

export interface Prospect {
  id: string
  name: string
  kind: 'personne' | 'societe'
  email?: string
  phone?: string
  origin: Origin
  quartier: Quartier
  /** Immeuble déjà présent dans LocMate : seule source d'un point fiable sur la carte. */
  buildingId?: string
  address?: string
  units: string[]
  lots: number
  rentEstimate: number
  rate: number
  assigneeId: string
  stage: GrowthStage
  priority: 'haute' | 'normale' | 'basse'
  nextAction?: { kind: 'appel' | 'rdv' | 'relance' | 'proposition'; date: string; label: string }
  lastContact: string
  notes: string
  interactions: Interaction[]
  documents: { name: string; date: string }[]
  lostReason?: string
  convertedOwnerId?: string
  createdAt: string
}

/** Honoraires annuels potentiels = lots × loyer mensuel estimé × 12 × taux. Hypothèse, jamais garantie. */
export const potentialFees = (p: Pick<Prospect, 'lots' | 'rentEstimate' | 'rate'>) => Math.round(p.lots * p.rentEstimate * 12 * (p.rate / 100))
export const weightedFees = (p: Prospect) => Math.round((potentialFees(p) * stageOf(p.stage).probability) / 100)

export const MESSAGE_TEMPLATES = [
  { id: 'm1', label: 'Premier contact après recommandation', text: 'Bonjour, {nom} nous a recommandé auprès de vous. Nous gérons plusieurs biens dans votre immeuble et serions ravis de vous présenter notre accompagnement en gestion locative. Seriez-vous disponible pour un échange de 20 minutes cette semaine ?' },
  { id: 'm2', label: 'Relance après rendez-vous', text: 'Bonjour, merci pour notre échange. Comme convenu, vous trouverez ci-joint notre proposition de mandat de gestion pour vos {lots} lots. Je reste à votre disposition pour en parler.' },
  { id: 'm3', label: 'Relance sans réponse', text: 'Bonjour, je me permets de revenir vers vous au sujet de la gestion de votre bien. Souhaitez-vous que nous convenions d’un moment pour en parler ?' },
]

export const initialProspects: Prospect[] = [
  {
    id: 'pr1', name: 'Mme Hélène Castellani', kind: 'personne', email: 'h.castellani@exemple.com', phone: '+377 6 12 34 56 78', origin: 'Copropriété gérée', quartier: 'Fontvieille', buildingId: 'b-port', units: ['5B', '7B'], lots: 2, rentEstimate: 7800, rate: 6, assigneeId: 'u2', stage: 'proposition', priority: 'haute',
    nextAction: { kind: 'relance', date: '2026-10-17', label: 'Relancer sur la proposition' }, lastContact: '2026-10-08', notes: 'Copropriétaire au Port Lumière, voit déjà notre travail sur l’immeuble. Insatisfaite de son gestionnaire actuel (délais de reversement).',
    interactions: [
      { date: '2026-09-24', kind: 'appel', text: 'Premier appel, intéressée par un comparatif.', by: 'Hugo Fabre' },
      { date: '2026-10-02', kind: 'rdv', text: 'Visite des deux appartements, état très bon. Loyers actuels 7 600 € et 8 000 €.', by: 'Hugo Fabre' },
      { date: '2026-10-08', kind: 'proposition', text: 'Proposition envoyée : 6 % TTC, relevé mensuel, espace propriétaire.', by: 'Hugo Fabre' },
    ],
    documents: [{ name: 'Proposition de mandat — Castellani.pdf', date: '2026-10-08' }], createdAt: '2026-09-22',
  },
  {
    id: 'pr2', name: 'SCI Les Oliviers', kind: 'societe', email: 'contact@sci-oliviers.exemple', origin: 'Recommandation', quartier: 'Monte-Carlo', buildingId: 'b-helios', units: ['2A', '4B', '7A'], lots: 3, rentEstimate: 6200, rate: 6.5, assigneeId: 'u1', stage: 'negociation', priority: 'haute',
    nextAction: { kind: 'rdv', date: '2026-10-21', label: 'Rendez-vous avec le gérant' }, lastContact: '2026-10-12', notes: 'Recommandée par M. Davin. Négocie le taux (souhaite 6 %).',
    interactions: [
      { date: '2026-09-30', kind: 'appel', text: 'Appel du gérant, 3 lots à la Résidence Hélios.', by: 'Camille Rinaldi' },
      { date: '2026-10-12', kind: 'email', text: 'Demande de révision du taux à 6 %.', by: 'Camille Rinaldi' },
    ],
    documents: [{ name: 'Proposition SCI Les Oliviers v2.pdf', date: '2026-10-10' }], createdAt: '2026-09-28',
  },
  {
    id: 'pr3', name: 'M. Arnaud Delmas', kind: 'personne', phone: '+377 6 44 21 09 87', origin: 'Appel entrant', quartier: 'La Condamine', buildingId: 'b-mirabel', units: ['1A'], lots: 1, rentEstimate: 2900, rate: 7, assigneeId: 'u2', stage: 'rdv', priority: 'normale',
    nextAction: { kind: 'rdv', date: '2026-10-16', label: 'Visite du lot 1A' }, lastContact: '2026-10-11', notes: 'Hérite d’un appartement au Palais Mirabel, ne connaît pas la gestion locative.',
    interactions: [{ date: '2026-10-11', kind: 'appel', text: 'Appel entrant, rendez-vous fixé.', by: 'Hugo Fabre' }], documents: [], createdAt: '2026-10-11',
  },
  {
    id: 'pr4', name: 'Famille Rossi-Kerr', kind: 'personne', email: 'rossi.kerr@exemple.com', origin: 'Site web', quartier: 'Larvotto', address: 'Avenue Princesse Grace', units: [], lots: 4, rentEstimate: 9500, rate: 6, assigneeId: 'u1', stage: 'contact', priority: 'normale',
    nextAction: { kind: 'appel', date: '2026-10-20', label: 'Qualifier les 4 lots' }, lastContact: '2026-10-05', notes: 'Formulaire du site. Adresse exacte à confirmer : pas de point sur la carte tant qu’elle n’est pas vérifiée.',
    interactions: [{ date: '2026-10-05', kind: 'email', text: 'Demande d’information via le site.', by: 'Camille Rinaldi' }], documents: [], createdAt: '2026-10-05',
  },
  {
    id: 'pr5', name: 'M. Stefan Lindgren', kind: 'personne', origin: 'Réseau', quartier: 'Monte-Carlo', buildingId: 'b-charlotte', units: ['9A'], lots: 1, rentEstimate: 11000, rate: 6, assigneeId: 'u2', stage: 'nouveau', priority: 'basse',
    lastContact: '2026-09-12', notes: 'Rencontré à un dîner du réseau. Aucun contact depuis.', interactions: [{ date: '2026-09-12', kind: 'note', text: 'Carte de visite échangée.', by: 'Hugo Fabre' }], documents: [], createdAt: '2026-09-12',
  },
  {
    id: 'pr6', name: 'SAM Riviera Invest', kind: 'societe', email: 'office@riviera-invest.exemple', origin: 'Salon', quartier: 'Fontvieille', buildingId: 'b-voiles', units: ['3A', '3B', '6C'], lots: 3, rentEstimate: 5400, rate: 6, assigneeId: 'u1', stage: 'contact', priority: 'haute',
    nextAction: { kind: 'proposition', date: '2026-10-18', label: 'Envoyer la proposition' }, lastContact: '2026-09-29', notes: 'Rencontrée au salon de l’immobilier. Attend une proposition écrite.',
    interactions: [{ date: '2026-09-29', kind: 'rdv', text: 'Échange au salon, 3 lots aux Voiles Blanches.', by: 'Camille Rinaldi' }], documents: [], createdAt: '2026-09-29',
  },
  {
    id: 'pr7', name: 'Mme Claire Benedetti', kind: 'personne', origin: 'Recommandation', quartier: 'Moneghetti', buildingId: 'b-charles', units: ['4C'], lots: 1, rentEstimate: 3600, rate: 7, assigneeId: 'u2', stage: 'signe', priority: 'normale',
    lastContact: '2026-10-14', notes: 'Mandat signé sur papier le 14 octobre. Dossier de gestion à créer.', interactions: [{ date: '2026-10-14', kind: 'rdv', text: 'Signature du mandat en agence.', by: 'Hugo Fabre' }], documents: [{ name: 'Mandat de gestion Benedetti (scan).pdf', date: '2026-10-14' }], createdAt: '2026-09-02',
  },
  {
    id: 'pr8', name: 'M. Paolo Ferretti', kind: 'personne', origin: 'Appel entrant', quartier: 'Saint-Roman', units: [], lots: 2, rentEstimate: 4800, rate: 6, assigneeId: 'u1', stage: 'perdu', priority: 'basse',
    lastContact: '2026-09-20', notes: '', lostReason: 'A choisi de gérer lui-même', interactions: [], documents: [], createdAt: '2026-08-30',
  },
]
