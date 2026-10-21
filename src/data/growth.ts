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

/** Sources d'acquisition : uniquement ce que l'agence enregistre, jamais de données achetées ou collectées. */
export type Origin = 'Site de l’agence' | 'Formulaire LocMate' | 'Simulateur' | 'Recommandation' | 'Appel entrant' | 'Prospection manuelle' | 'Autre'
export const ORIGINS: Origin[] = ['Recommandation', 'Appel entrant', 'Prospection manuelle', 'Site de l’agence', 'Formulaire LocMate', 'Simulateur', 'Autre']

/** Documents commerciaux du parcours Growth (le bail reste dans le parcours de location). */
export type DealStatus = 'brouillon' | 'pret' | 'envoye' | 'signe' | 'refuse'
export const DEAL_STATUS: Record<DealStatus, string> = { brouillon: 'Brouillon', pret: 'Prêt à signer', envoye: 'Envoyé', signe: 'Signé', refuse: 'Refusé' }
export interface GrowthDoc {
  id: string
  kind: 'proposition' | 'mandat'
  template: string
  status: DealStatus
  date: string
  sentAt?: string
  rate: number
  services: string[]
  /** Mandat signé hors LocMate puis importé (scan). */
  signedFile?: string
}
export const SERVICES = ['Encaissement des loyers et relances', 'Relevé de gestion mensuel détaillé', 'Reversement à date fixe', 'Suivi des incidents et des travaux', 'Espace propriétaire en ligne', 'Recherche de locataire et état des lieux', 'Gestion des formalités des baux monégasques']
export const DOC_TEMPLATES = {
  proposition: [{ id: 'prop-std', label: 'Proposition de gestion · standard' }, { id: 'prop-premium', label: 'Proposition de gestion · premium avec relocation' }],
  mandat: [{ id: 'mandat-std', label: 'Mandat de gestion · modèle de l’agence (à faire valider)' }],
}

export interface Simulation {
  rent: number
  rate: number
  vacancyMonths: number
  charges: number
}
export const simulate = (s: Simulation) => {
  const gross = s.rent * (12 - s.vacancyMonths)
  const fees = Math.round(gross * (s.rate / 100))
  const afterFees = gross - fees
  return { gross, fees, afterFees, net: afterFees - s.charges * 12 }
}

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
  deals?: GrowthDoc[]
  simulation?: Simulation
  message?: string
  surface?: number
  propertyType?: string
}

/** Honoraires annuels potentiels = lots × loyer mensuel estimé × 12 × taux. Hypothèse, jamais garantie. */
export const potentialFees = (p: Pick<Prospect, 'lots' | 'rentEstimate' | 'rate'>) => Math.round(p.lots * p.rentEstimate * 12 * (p.rate / 100))
export const weightedFees = (p: Prospect) => Math.round((potentialFees(p) * stageOf(p.stage).probability) / 100)

export const MESSAGE_TEMPLATES = [
  { id: 'm1', label: 'Premier contact', text: 'Bonjour {nom}, merci pour votre intérêt. Nous gérons de nombreux biens à {quartier} et serions ravis de vous présenter notre accompagnement en gestion locative. Seriez-vous disponible pour un échange de 20 minutes cette semaine ?' },
  { id: 'm2', label: 'Confirmation de rendez-vous', text: 'Bonjour {nom}, je vous confirme notre rendez-vous du {date}. Je viendrai avec une présentation de notre gestion et des exemples de relevés. À très bientôt.' },
  { id: 'm3', label: 'Envoi de la proposition', text: 'Bonjour {nom}, comme convenu, vous trouverez ci-joint notre proposition de gestion pour vos {lots} lot(s), au taux de {taux} % TTC des loyers encaissés. Je reste à votre disposition pour en parler.' },
  { id: 'm4', label: 'Relance après proposition', text: 'Bonjour {nom}, je me permets de revenir vers vous au sujet de notre proposition de gestion. Avez-vous pu la consulter ? Je peux répondre à vos questions par téléphone si vous le souhaitez.' },
  { id: 'm5', label: 'Remerciement après signature', text: 'Bonjour {nom}, merci pour votre confiance. Votre mandat est enregistré : vous recevrez prochainement l’accès à votre espace propriétaire en ligne.' },
]

export const initialProspects: Prospect[] = [
  {
    id: 'pr1', name: 'Mme Hélène Castellani', kind: 'personne', email: 'h.castellani@exemple.com', phone: '+377 6 12 34 56 78', origin: 'Prospection manuelle', quartier: 'Fontvieille', buildingId: 'b-port', units: ['5B', '7B'], lots: 2, rentEstimate: 7800, rate: 6, assigneeId: 'u2', stage: 'proposition', priority: 'haute',
    nextAction: { kind: 'relance', date: '2026-10-17', label: 'Relancer sur la proposition' }, lastContact: '2026-10-08', notes: 'Copropriétaire au Port Lumière, voit déjà notre travail sur l’immeuble. Insatisfaite de son gestionnaire actuel (délais de reversement).',
    interactions: [
      { date: '2026-09-24', kind: 'appel', text: 'Premier appel, intéressée par un comparatif.', by: 'Hugo Fabre' },
      { date: '2026-10-02', kind: 'rdv', text: 'Visite des deux appartements, état très bon. Loyers actuels 7 600 € et 8 000 €.', by: 'Hugo Fabre' },
      { date: '2026-10-08', kind: 'proposition', text: 'Proposition envoyée : 6 % TTC, relevé mensuel, espace propriétaire.', by: 'Hugo Fabre' },
    ],
    documents: [], createdAt: '2026-09-22',
    deals: [{ id: 'dl1', kind: 'proposition', template: 'prop-std', status: 'envoye', date: '2026-10-07', sentAt: '2026-10-08', rate: 6, services: ['Encaissement des loyers et relances', 'Relevé de gestion mensuel détaillé', 'Reversement à date fixe', 'Espace propriétaire en ligne'] }],
  },
  {
    id: 'pr2', name: 'SCI Les Oliviers', kind: 'societe', email: 'contact@sci-oliviers.exemple', origin: 'Recommandation', quartier: 'Monte-Carlo', buildingId: 'b-helios', units: ['2A', '4B', '7A'], lots: 3, rentEstimate: 6200, rate: 6.5, assigneeId: 'u1', stage: 'negociation', priority: 'haute',
    nextAction: { kind: 'rdv', date: '2026-10-21', label: 'Rendez-vous avec le gérant' }, lastContact: '2026-10-12', notes: 'Recommandée par M. Davin. Négocie le taux (souhaite 6 %).',
    interactions: [
      { date: '2026-09-30', kind: 'appel', text: 'Appel du gérant, 3 lots à la Résidence Hélios.', by: 'Camille Rinaldi' },
      { date: '2026-10-12', kind: 'email', text: 'Demande de révision du taux à 6 %.', by: 'Camille Rinaldi' },
    ],
    documents: [], createdAt: '2026-09-28',
    deals: [{ id: 'dl2', kind: 'proposition', template: 'prop-premium', status: 'envoye', date: '2026-10-10', sentAt: '2026-10-10', rate: 6.5, services: ['Encaissement des loyers et relances', 'Relevé de gestion mensuel détaillé', 'Suivi des incidents et des travaux', 'Recherche de locataire et état des lieux'] }],
  },
  {
    id: 'pr3', name: 'M. Arnaud Delmas', kind: 'personne', phone: '+377 6 44 21 09 87', origin: 'Appel entrant', quartier: 'La Condamine', buildingId: 'b-mirabel', units: ['1A'], lots: 1, rentEstimate: 2900, rate: 7, assigneeId: 'u2', stage: 'rdv', priority: 'normale',
    nextAction: { kind: 'rdv', date: '2026-10-16', label: 'Visite du lot 1A' }, lastContact: '2026-10-11', notes: 'Hérite d’un appartement au Palais Mirabel, ne connaît pas la gestion locative.',
    interactions: [{ date: '2026-10-11', kind: 'appel', text: 'Appel entrant, rendez-vous fixé.', by: 'Hugo Fabre' }], documents: [], createdAt: '2026-10-11',
  },
  {
    id: 'pr4', name: 'Famille Rossi-Kerr', kind: 'personne', email: 'rossi.kerr@exemple.com', origin: 'Site de l’agence', quartier: 'Larvotto', address: 'Avenue Princesse Grace', units: [], lots: 4, rentEstimate: 9500, rate: 6, assigneeId: 'u1', stage: 'contact', priority: 'normale',
    nextAction: { kind: 'appel', date: '2026-10-20', label: 'Qualifier les 4 lots' }, lastContact: '2026-10-05', notes: 'Formulaire du site. Adresse exacte à confirmer : pas de point sur la carte tant qu’elle n’est pas vérifiée.',
    interactions: [{ date: '2026-10-05', kind: 'email', text: 'Demande d’information via le site.', by: 'Camille Rinaldi' }], documents: [], createdAt: '2026-10-05',
  },
  {
    id: 'pr5', name: 'M. Stefan Lindgren', kind: 'personne', phone: '+377 6 07 18 29 30', email: 's.lindgren@exemple.com', origin: 'Prospection manuelle', quartier: 'Monte-Carlo', buildingId: 'b-charlotte', units: ['9A'], lots: 1, rentEstimate: 11000, rate: 6, assigneeId: 'u2', stage: 'rdv', priority: 'haute',
    nextAction: { kind: 'rdv', date: '2026-10-15', label: 'Visite de l’appartement 9A' }, lastContact: '2026-10-13', notes: 'Rencontré à un dîner du réseau. Possède un 4 pièces au Royal Charlotte, actuellement loué en direct.', interactions: [{ date: '2026-09-12', kind: 'note', text: 'Carte de visite échangée.', by: 'Hugo Fabre' }], documents: [], createdAt: '2026-09-12',
  },
  {
    id: 'pr6', name: 'SAM Riviera Invest', kind: 'societe', email: 'office@riviera-invest.exemple', origin: 'Autre', quartier: 'Fontvieille', buildingId: 'b-voiles', units: ['3A', '3B', '6C'], lots: 3, rentEstimate: 5400, rate: 6, assigneeId: 'u1', stage: 'contact', priority: 'haute',
    nextAction: { kind: 'proposition', date: '2026-10-18', label: 'Envoyer la proposition' }, lastContact: '2026-09-29', notes: 'Rencontrée au salon de l’immobilier. Attend une proposition écrite.',
    interactions: [{ date: '2026-09-29', kind: 'rdv', text: 'Échange au salon, 3 lots aux Voiles Blanches.', by: 'Camille Rinaldi' }], documents: [], createdAt: '2026-09-29',
  },
  {
    id: 'pr7', name: 'Mme Claire Benedetti', kind: 'personne', origin: 'Recommandation', quartier: 'Moneghetti', buildingId: 'b-charles', units: ['4C'], lots: 1, rentEstimate: 3600, rate: 7, assigneeId: 'u2', stage: 'signe', priority: 'normale',
    lastContact: '2026-10-14', notes: 'Mandat signé sur papier le 14 octobre. Dossier de gestion à créer.', interactions: [{ date: '2026-10-14', kind: 'rdv', text: 'Signature du mandat en agence.', by: 'Hugo Fabre' }], documents: [], createdAt: '2026-09-02',
    deals: [{ id: 'dl3', kind: 'proposition', template: 'prop-std', status: 'signe', date: '2026-09-20', sentAt: '2026-09-21', rate: 7, services: ['Encaissement des loyers et relances', 'Relevé de gestion mensuel détaillé'] }, { id: 'dl4', kind: 'mandat', template: 'mandat-std', status: 'signe', date: '2026-10-10', sentAt: '2026-10-10', rate: 7, services: ['Encaissement des loyers et relances', 'Relevé de gestion mensuel détaillé'], signedFile: 'Mandat Benedetti signé (scan).pdf' }],
  },
  {
    id: 'pr9', name: 'Mme Sofia Marchand', kind: 'personne', email: 'sofia.marchand@exemple.com', origin: 'Simulateur', quartier: 'La Condamine', units: [], lots: 1, rentEstimate: 3800, rate: 7, assigneeId: 'u2', stage: 'nouveau', priority: 'haute',
    nextAction: { kind: 'appel', date: '2026-10-15', label: 'Rappeler suite à sa simulation' }, lastContact: '2026-10-15', notes: '', message: 'Je viens d’hériter d’un 2 pièces, je ne sais pas comment le gérer depuis Paris.', propertyType: '2 pièces', surface: 52,
    simulation: { rent: 3800, rate: 7, vacancyMonths: 1, charges: 150 },
    interactions: [{ date: '2026-10-15', kind: 'note', text: 'Demande reçue via le simulateur de l’agence (données de démonstration)', by: 'LocMate' }], documents: [], createdAt: '2026-10-15',
  },
  {
    id: 'pr10', name: 'M. Julien Aubry', kind: 'personne', phone: '+377 6 80 11 22 33', origin: 'Formulaire LocMate', quartier: 'Monte-Carlo', units: [], lots: 2, rentEstimate: 6500, rate: 6, assigneeId: 'u1', stage: 'contact', priority: 'normale',
    nextAction: { kind: 'rdv', date: '2026-10-23', label: 'Visite des deux studios' }, lastContact: '2026-10-09', notes: 'Deux studios loués en direct, souhaite déléguer.', propertyType: 'Studio',
    interactions: [{ date: '2026-10-06', kind: 'note', text: 'Demande reçue via le formulaire de l’agence (données de démonstration)', by: 'LocMate' }, { date: '2026-10-09', kind: 'appel', text: 'Appel de qualification, visite fixée.', by: 'Camille Rinaldi' }], documents: [], createdAt: '2026-10-06',
  },
  {
    id: 'pr8', name: 'M. Paolo Ferretti', kind: 'personne', origin: 'Appel entrant', quartier: 'Saint-Roman', units: [], lots: 2, rentEstimate: 4800, rate: 6, assigneeId: 'u1', stage: 'perdu', priority: 'basse',
    lastContact: '2026-09-20', notes: '', lostReason: 'A choisi de gérer lui-même', interactions: [], documents: [], createdAt: '2026-08-30',
  },
]

// ── LocMate Visite : la visite d'un bien sur téléphone, rattachée au prospect ─
export type Condition = 'tres_bon' | 'bon' | 'rafraichir' | 'travaux'
export const CONDITION: Record<Condition, string> = { tres_bon: 'Très bon état', bon: 'Bon état', rafraichir: 'À rafraîchir', travaux: 'Travaux à prévoir' }
export const EQUIPMENTS = ['Cuisine équipée', 'Climatisation', 'Terrasse ou balcon', 'Vue mer', 'Cave', 'Parking', 'Ascenseur', 'Meublé', 'Double vitrage', 'Concierge']
export const PROPERTY_TYPES = ['Studio', '2 pièces', '3 pièces', '4 pièces', '5 pièces', 'Penthouse', 'Bureau']

export interface VisitPhoto {
  id: string
  label: string
  /** Image réelle (prise ou importée, réduite) ou visuel de démonstration. */
  src: string
  demo?: boolean
  /** Pièce du logement (Séjour, Cuisine, Chambre 1…). */
  room?: string
}
export interface Visit {
  id: string
  prospectId: string
  date: string
  by: string
  status: 'brouillon' | 'terminee'
  property: {
    buildingId?: string
    buildingName: string
    address: string
    quartier: Quartier
    floor?: number
    unit: string
    type: string
    surface?: number
    rooms?: number
    bedrooms?: number
    bathrooms?: number
    kitchen?: string
    furnished?: boolean
    annexes?: string[]
    regime?: import('./types').Regime
    toilets?: number
    /** Informations utiles sur l'immeuble (gardien, ascenseur, accès). Jamais de code d'accès ici. */
    buildingInfo?: string
  }
  /** Visite « Automatiser » : propriétaire ou contact saisi directement, sans fiche prospect. */
  contact?: { name: string; email?: string; phone?: string; existingOwnerId?: string }
  kind?: 'mise_en_location' | 'commerciale' | 'estimation' | 'etat_des_lieux' | 'autre'
  deposit?: number
  leaseNotes?: string
  /** Bien créé à partir de cette visite. */
  lotId?: string
  photos: VisitPhoto[]
  condition?: Condition
  equipments: string[]
  works: string
  toCheck: string
  /** Communicable au propriétaire (fiche PDF, proposition). */
  notesPublic: string
  /** Jamais imprimées dans la version propriétaire. */
  notesInternal: string
  rent?: number
  charges?: number
  worksBudget?: number
  availability?: string
  rate: number
  nextAction?: { kind: 'appel' | 'rdv' | 'relance' | 'proposition'; date: string; label: string }
  // ── Première visite : préparation de la mise en location ──
  chargesKind?: string
  leaseType?: string
  leaseDuration?: string
  conditions?: string
  otherFinancial?: string
  highlights?: string[]
  docsMissing?: string[]
  /** Fiabilité de chaque information : confirmée par le propriétaire, proposée par l'agence, ou à valider. */
  fin?: Partial<Record<FinKey, FinStatus>>
  /** Visite commerciale : retour du candidat. */
  candidate?: { name: string; contact?: string; interest?: 'faible' | 'moyen' | 'fort'; liked?: string; objections?: string; next?: string }
}
export type FinKey = 'rent' | 'charges' | 'deposit' | 'rate' | 'leaseType' | 'availability'
export type FinStatus = 'confirme' | 'propose' | 'a_valider'
export const FIN_STATUS: Record<FinStatus, string> = { confirme: 'Confirmé', propose: 'Proposé', a_valider: 'À valider' }
export const HIGHLIGHTS = ['Vue mer', 'Lumineux', 'Calme', 'Rénové', 'Terrasse', 'Proche commerces', 'Parking', 'Gardien']
export const DOCS_TO_GET = ['Titre de propriété', 'Mandat de gestion signé', 'Règlement de copropriété', 'Dernier relevé de charges', 'Attestation d’assurance', 'Plans', 'Factures des équipements']

/** Visuel de démonstration (aucune vraie photo n'est inventée : il est marqué comme tel). */
export function demoPhoto(label: string, hue: number) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},55%,82%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360},60%,62%)"/></linearGradient></defs><rect width="640" height="480" fill="url(#g)"/><rect x="60" y="250" width="520" height="170" rx="14" fill="white" opacity=".35"/><rect x="380" y="70" width="190" height="150" rx="10" fill="white" opacity=".45"/><text x="40" y="70" font-family="Helvetica,Arial" font-size="34" font-weight="700" fill="white">${label}</text><text x="40" y="450" font-family="Helvetica,Arial" font-size="20" fill="white" opacity=".85">Visuel de démonstration</text></svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

export const initialVisits: Visit[] = [
  {
    id: 'vi1', prospectId: 'pr1', date: '2026-10-02', by: 'Hugo Fabre', status: 'terminee',
    property: { buildingId: 'b-port', buildingName: 'Le Port Lumière', address: '22 quai Jean-Charles Rey', quartier: 'Fontvieille', floor: 5, unit: '5B', type: '3 pièces', surface: 92, rooms: 3, bedrooms: 2 },
    photos: [
      { id: 'ph1', label: 'Séjour', src: demoPhoto('Séjour', 210), demo: true },
      { id: 'ph2', label: 'Vue port', src: demoPhoto('Vue port', 195), demo: true },
      { id: 'ph3', label: 'Cuisine', src: demoPhoto('Cuisine', 30), demo: true },
    ],
    condition: 'tres_bon', equipments: ['Cuisine équipée', 'Climatisation', 'Terrasse ou balcon', 'Cave'], works: '', toCheck: 'Contrat d’entretien de la climatisation',
    notesPublic: 'Appartement lumineux, refait en 2022, terrasse de 12 m² côté port.', notesInternal: 'Propriétaire mécontente des délais de reversement de son gestionnaire actuel : insister sur le reversement le 10.',
    rent: 7800, charges: 420, availability: '2026-11-01', rate: 6,
  },
]
