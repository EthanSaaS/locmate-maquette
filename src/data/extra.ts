/**
 * Données fictives complémentaires : relocation, interventions, messagerie,
 * flux bancaire en direct et historique des honoraires de l'agence.
 */

// ── Relocation ────────────────────────────────────────────────────
export type CandidateStage = 'candidature' | 'visite' | 'dossier' | 'valide'
export interface Candidate {
  id: string
  lotId: string
  name: string
  hue: number
  profession: string
  employer: string
  income: number // revenus nets mensuels
  guarantor: boolean
  household: string
  moveIn: string
  stage: CandidateStage
  docs: { label: string; ok: boolean }[]
  source: string
  received: string
  visit?: string
}

const docs = (n: number) =>
  [
    'Pièce d’identité',
    '3 derniers bulletins de salaire',
    'Contrat de travail',
    'Avis d’imposition ou équivalent',
    'Justificatif de domicile actuel',
  ].map((label, i) => ({ label, ok: i < n }))

export const candidates: Candidate[] = [
  { id: 'c1', lotId: 'cap-7B', name: 'Giulia Marchesi', hue: 330, profession: 'Directrice financière', employer: 'Groupe hôtelier (fictif)', income: 38500, guarantor: false, household: 'Seule', moveIn: '2026-11-01', stage: 'valide', docs: docs(5), source: 'Site de l’agence', received: '2026-09-22', visit: '2026-09-26' },
  { id: 'c2', lotId: 'cap-7B', name: 'Thomas Weissmann', hue: 210, profession: 'Gérant de fonds', employer: 'Family office (fictif)', income: 52000, guarantor: false, household: 'Couple, 1 enfant', moveIn: '2026-12-01', stage: 'dossier', docs: docs(3), source: 'Recommandation', received: '2026-09-29', visit: '2026-10-08' },
  { id: 'c3', lotId: 'cap-7B', name: 'Elena Rossetti', hue: 20, profession: 'Avocate', employer: 'Cabinet (fictif)', income: 24000, guarantor: true, household: 'Couple', moveIn: '2026-11-15', stage: 'visite', docs: docs(2), source: 'Portail immobilier', received: '2026-10-06', visit: '2026-10-17' },
  { id: 'c4', lotId: 'cap-7B', name: 'Lars Holm', hue: 160, profession: 'Ingénieur', employer: 'Yachting (fictif)', income: 14500, guarantor: false, household: 'Seul', moveIn: '2026-11-01', stage: 'candidature', docs: docs(1), source: 'Portail immobilier', received: '2026-10-13' },
  { id: 'c5', lotId: 'mirabel-2C', name: 'Sofia Bertolini', hue: 280, profession: 'Infirmière', employer: 'Centre hospitalier (fictif)', income: 4200, guarantor: false, household: 'Seule', moveIn: '2026-11-01', stage: 'dossier', docs: docs(4), source: 'Site de l’agence', received: '2026-10-02', visit: '2026-10-09' },
  { id: 'c6', lotId: 'mirabel-2C', name: 'Marc Ferrero', hue: 40, profession: 'Commerçant', employer: 'Indépendant', income: 5100, guarantor: true, household: 'Couple', moveIn: '2026-12-01', stage: 'candidature', docs: docs(2), source: 'Bouche-à-oreille', received: '2026-10-12' },
  { id: 'c7', lotId: 'port-6B', name: 'Hannah Clarke', hue: 190, profession: 'Chef de projet', employer: 'Éditeur logiciel (fictif)', income: 11800, guarantor: false, household: 'Seule', moveIn: '2027-01-15', stage: 'visite', docs: docs(3), source: 'Site de l’agence', received: '2026-10-10', visit: '2026-10-20' },
]

// ── Interventions ─────────────────────────────────────────────────
export type TicketStage = 'nouveau' | 'pris' | 'devis' | 'validation' | 'en_cours' | 'termine'
/** Libellés d'un même statut, selon qui le lit : une seule source pour les trois espaces. */
export const TICKET_STAGE: Record<TicketStage, { agency: string; tenant: string; owner: string }> = {
  nouveau: { agency: 'Signalé', tenant: 'Envoyée à votre agence', owner: 'Signalé par le locataire' },
  pris: { agency: 'Pris en charge', tenant: 'Prise en charge par votre agence', owner: 'Pris en charge par votre agence' },
  devis: { agency: 'En attente de devis', tenant: 'Devis en cours', owner: 'Devis demandés par votre agence' },
  validation: { agency: 'En attente de validation', tenant: 'Devis en cours de validation', owner: 'Votre validation est attendue' },
  en_cours: { agency: 'Intervention planifiée', tenant: 'Intervention planifiée', owner: 'Intervention planifiée' },
  termine: { agency: 'Résolu', tenant: 'Résolue', owner: 'Résolu' },
}
export interface Quote {
  supplier: string
  amount: number
  delay: string
  file?: string
}
export interface Approval {
  status: 'demandee' | 'acceptee' | 'refusee'
  requestedAt: string
  answeredAt?: string
  comment?: string
}
export interface Ticket {
  id: string
  lotId: string
  title: string
  category: 'Plomberie' | 'Chauffage' | 'Électricité' | 'Serrurerie' | 'Menuiserie' | 'Électroménager'
  urgency: 'urgent' | 'normal'
  stage: TicketStage
  reportedBy: string
  reported: string
  description: string
  quotes?: Quote[]
  chosen?: number
  slot?: string
  cost?: number
  note?: string
  log: { date: string; label: string }[]
  /** Validation du devis par le propriétaire, dans son espace. */
  approval?: Approval
  photos?: number
  /** Collaborateur responsable du traitement. */
  assigneeId?: string
}

export const tickets: Ticket[] = [
  {
    id: 'i1', lotId: 'helios-6B', title: 'Infiltration au plafond de la salle de bains', category: 'Plomberie', urgency: 'urgent', stage: 'en_cours', reportedBy: 'Locataire', reported: '2026-10-09',
    description: 'Tache d’humidité qui s’étend, provenant probablement de l’appartement du dessus.', slot: '2026-10-16 09:00', quotes: [{ supplier: 'Plomberie Démo SARL', amount: 380, delay: '48 h' }], chosen: 0,
    log: [{ date: '2026-10-09', label: 'Signalé par le locataire via son espace' }, { date: '2026-10-09', label: 'Pris en compte, plombier contacté par téléphone' }, { date: '2026-10-10', label: 'Intervention prévue le 16 octobre' }],
  },
  {
    id: 'i2', lotId: 'aurore-1A', title: 'Chaudière en panne', category: 'Chauffage', urgency: 'urgent', stage: 'devis', reportedBy: 'Locataire', reported: '2026-10-06',
    description: 'Plus d’eau chaude ni de chauffage. Chauffage d’appoint fourni en attendant.',
    quotes: [
      { supplier: 'Thermique Démo', amount: 6200, delay: '5 jours' },
      { supplier: 'Chauffage Riviera Démo', amount: 5980, delay: '3 jours' },
      { supplier: 'Énergie Services Démo', amount: 6850, delay: '7 jours' },
    ],
    chosen: 1,
    log: [{ date: '2026-10-06', label: 'Signalé par le locataire' }, { date: '2026-10-07', label: 'Diagnostic du technicien' }, { date: '2026-10-09', label: '3 devis reçus et saisis par Marco Aliprandi' }, { date: '2026-10-10', label: 'Devis transmis au propriétaire par e-mail' }],
  },
  {
    id: 'i3', lotId: 'charles-1B', title: 'Volet roulant bloqué', category: 'Menuiserie', urgency: 'normal', stage: 'pris', reportedBy: 'Locataire', reported: '2026-10-12',
    description: 'Le volet du séjour ne remonte plus.', log: [{ date: '2026-10-12', label: 'Signalé par le locataire' }, { date: '2026-10-13', label: 'Pris en compte par Marco Aliprandi' }],
  },
  {
    id: 'i4', lotId: 'cap-2A', title: 'Prise électrique qui chauffe', category: 'Électricité', urgency: 'urgent', stage: 'nouveau', reportedBy: 'Locataire', reported: '2026-10-15',
    description: 'La prise de la cuisine chauffe et sent le brûlé.', log: [{ date: '2026-10-15', label: 'Signalé par message ce matin' }],
  },
  {
    id: 'i5', lotId: 'port-4B', title: 'Serrure de la porte d’entrée dure', category: 'Serrurerie', urgency: 'normal', stage: 'nouveau', reportedBy: 'Locataire', reported: '2026-10-14',
    description: 'La clé tourne difficilement.', log: [{ date: '2026-10-14', label: 'Signalé par le locataire' }],
  },
  {
    id: 'i6', lotId: 'helios-5B', title: 'Remplacement du mitigeur', category: 'Plomberie', urgency: 'normal', stage: 'termine', reportedBy: 'Locataire', reported: '2026-10-02',
    description: 'Fuite au mitigeur de la salle de bains.', cost: 120, quotes: [{ supplier: 'Plomberie Démo SARL', amount: 120, delay: '24 h' }], chosen: 0,
    log: [{ date: '2026-10-02', label: 'Signalé' }, { date: '2026-10-04', label: 'Intervention réalisée' }, { date: '2026-10-06', label: 'Facture imputée au propriétaire · 120 €' }],
  },
  {
    id: 'i7', lotId: 'helios-8A', title: 'Rénovation cuisine et salle d’eau', category: 'Menuiserie', urgency: 'normal', stage: 'en_cours', reportedBy: 'Agence', reported: '2026-08-21',
    description: 'Rénovation entre deux locations, fin prévue le 20 novembre.', slot: '2026-11-20', quotes: [{ supplier: 'Atelier Rénovation Démo', amount: 18400, delay: '10 semaines' }], chosen: 0,
    log: [{ date: '2026-08-28', label: 'Devis accepté par le propriétaire' }, { date: '2026-09-01', label: 'Début du chantier' }],
  },
]

// ── Messagerie ────────────────────────────────────────────────────
export type MsgIntent = 'quittance' | 'incident' | 'preavis' | 'paiement' | 'proprietaire' | 'info'
export interface Message {
  id: string
  from: string
  role: 'Locataire' | 'Propriétaire' | 'Syndic' | 'Candidat'
  hue: number
  lotId?: string
  time: string
  subject: string
  body: string
  intent: MsgIntent
  suggestion: string
  action?: string
  unread: boolean
}

export const messages: Message[] = [
  { id: 'm1', from: 'Mme Victoria Ashcombe', role: 'Propriétaire', hue: 280, time: '09:42', subject: 'Accord pour la chaudière ?', body: 'Bonjour, j’ai bien reçu les devis pour la chaudière de la Villa Aurore. Lequel me conseillez-vous ? Je veux que ce soit réglé vite pour la locataire.', intent: 'proprietaire', suggestion: 'Bonjour Madame Ashcombe,\n\nNous vous recommandons le devis de Chauffage Riviera Démo (5 980 € TTC) : c’est le moins cher et le plus rapide (intervention sous 3 jours). Merci de nous confirmer votre accord par retour de message.\n\nBien cordialement,\nCamille Rinaldi', action: 'Ouvrir l’intervention', unread: true },
  { id: 'm2', from: 'M. Julien Pellegrini', role: 'Locataire', hue: 140, lotId: 'cap-2A', time: '08:15', subject: 'Prise qui chauffe dans la cuisine', body: 'Bonjour, la prise de la cuisine chauffe beaucoup et sent le brûlé. Je n’ose plus l’utiliser. Pouvez-vous envoyer quelqu’un ?', intent: 'incident', suggestion: 'Bonjour Monsieur,\n\nMerci de votre message. Par précaution, n’utilisez plus cette prise et coupez le disjoncteur correspondant. Un électricien vous contactera aujourd’hui pour fixer un rendez-vous.\n\nBien cordialement,\nCamille Rinaldi', action: 'Créer l’intervention', unread: true },
  { id: 'm3', from: 'Mme Anna Lindqvist', role: 'Locataire', hue: 190, lotId: 'helios-5B', time: '07:58', subject: 'Quittance de septembre', body: 'Bonjour, pourriez-vous m’envoyer ma quittance de septembre ? J’en ai besoin pour un dossier bancaire. Merci !', intent: 'quittance', suggestion: 'Bonjour Madame Lindqvist,\n\nVous trouverez ci-joint votre quittance de septembre 2026. Elle est aussi disponible à tout moment dans votre espace locataire.\n\nBien cordialement,\nCamille Rinaldi', action: 'Joindre la quittance et envoyer', unread: true },
  { id: 'm4', from: 'M. Lorenzo Bellandi', role: 'Locataire', hue: 20, lotId: 'mirabel-3B', time: 'Hier', subject: 'Retard de loyer', body: 'Bonjour, je suis désolé pour le retard. J’ai eu une période difficile avec mon restaurant. Est-ce que je pourrais payer en trois fois ?', intent: 'paiement', suggestion: 'Bonjour Monsieur Bellandi,\n\nMerci de nous avoir prévenus. Nous pouvons proposer au propriétaire un échéancier en trois versements de 900 € (15 novembre, 15 décembre, 15 janvier). Nous revenons vers vous dès son accord.\n\nBien cordialement,\nCamille Rinaldi', action: 'Proposer un échéancier', unread: true },
  { id: 'm5', from: 'Mme Charlotte Aubert', role: 'Locataire', hue: 60, lotId: 'cap-4A', time: 'Hier', subject: 'Date de l’état des lieux de sortie', body: 'Bonjour, je quitte l’appartement le 30 novembre comme prévu. Quand pourrions-nous faire l’état des lieux ?', intent: 'preavis', suggestion: 'Bonjour Madame Aubert,\n\nNous vous proposons l’état des lieux de sortie le samedi 30 novembre à 10 h. Merci de nous confirmer ce créneau.\n\nBien cordialement,\nCamille Rinaldi', action: 'Proposer le créneau', unread: false },
  { id: 'm6', from: 'Cabinet Syndic Démo A', role: 'Syndic', hue: 220, time: 'Lun.', subject: 'Appel de fonds T4 — Résidence Hélios', body: 'Veuillez trouver ci-joint l’appel de fonds du 4e trimestre pour la Résidence Hélios (20 lots).', intent: 'info', suggestion: 'Appel de fonds lu par LocMate : 20 lots, 18 640 € au total. Montants répartis automatiquement sur les comptes des propriétaires concernés. Aucune réponse nécessaire.', action: 'Valider la répartition', unread: false },
  { id: 'm7', from: 'Thomas Weissmann', role: 'Candidat', hue: 210, lotId: 'cap-7B', time: 'Lun.', subject: 'Pièces pour mon dossier', body: 'Voici mon contrat de travail et mes bulletins de salaire. Il me manque l’avis d’imposition, je l’envoie cette semaine.', intent: 'info', suggestion: 'Pièces reconnues et classées dans le dossier : contrat de travail, 3 bulletins de salaire. Dossier complet à 60 %.', action: 'Voir le dossier', unread: false },
]

// ── Virements du film de présentation (simulation, mode vidéo uniquement) ─
export const bankQueue = [
  { lotId: 'cap-2A', label: 'VIR SEPA PELLEGRINI J. LOYER OCT', delay: 9000 },
  { lotId: 'helios-4A', label: 'VIR SEPA BRENNER R. SOLDE OCTOBRE', delay: 26000 },
  { lotId: 'port-4B', label: 'VIR SEPA FERRARO A. LOYER 10/26', delay: 48000 },
]

// ── Virements lus dans le relevé bancaire importé par l'agence ─────
export const importBatch = [
  { lotId: 'cap-2A', label: 'VIR SEPA PELLEGRINI J. LOYER OCT' },
  { lotId: 'helios-4A', label: 'VIR SEPA BRENNER R. SOLDE OCTOBRE' },
]

// ── Honoraires de gestion de l'agence (12 derniers mois, TTC) ───────
export const feesHistory = [
  { m: 'nov.', v: 30180 },
  { m: 'déc.', v: 30420 },
  { m: 'janv.', v: 30910 },
  { m: 'févr.', v: 31260 },
  { m: 'mars', v: 31740 },
  { m: 'avr.', v: 32050 },
  { m: 'mai', v: 32380 },
  { m: 'juin', v: 32610 },
  { m: 'juil.', v: 32890 },
  { m: 'août', v: 33120 },
  { m: 'sept.', v: 33560 },
]
