export type Quartier =
  | 'Monte-Carlo'
  | 'La Condamine'
  | 'Fontvieille'
  | 'Larvotto'
  | 'Jardin Exotique'
  | 'Moneghetti'
  | 'Monaco-Ville'
  | 'Saint-Roman'

/** Régime locatif monégasque. « autre » et « a_confirmer » : le bien existe, mais un bail ne s'active pas tant que le régime n'est pas confirmé. */
export type Regime = 'libre' | 'protege' | 'loi887' | 'autre' | 'a_confirmer'

/** Régime d'un lot : proposé par LocMate, toujours confirmé par un gestionnaire. */
export interface RegimeCheck {
  status: 'suggere' | 'confirme'
  basis: string
  by?: string
  at?: string
}
export type LotStatus = 'loue' | 'vacant' | 'preavis' | 'travaux' | 'signature' | 'preparation' | 'hors_gestion' | 'brouillon' | 'vente'
export type LotType = 'Studio' | '2 pièces' | '3 pièces' | '4 pièces' | '5 pièces' | 'Penthouse' | 'Bureau' | 'Parking'

// ── Fiscalité (TVA monégasque) ─────────────────────────────────────
export type LotUsage = 'habitation' | 'meuble' | 'professionnel' | 'parking' | 'parahotelier' | 'autre'
/** « Exonéré » n'est pas un taux de 0 % : l'opération est hors du champ taxable. */
export type VatRegime = 'exonere' | 'taxable' | 'option' | 'accessoire' | 'parahotelier' | 'a_verifier'
export interface VatConfig {
  regime: VatRegime
  rate: number
  /** Option du bailleur pour la TVA (local professionnel) et sa date d'effet. */
  optionSince?: string
  charges: 'suit_loyer' | 'hors_tva'
  exigibilite: 'encaissement' | 'debits'
  status: 'suggere' | 'confirme' | 'a_verifier'
  basis?: string
  by?: string
  at?: string
  /** Parking accessoire : lot principal dont il suit le régime. */
  mainLotId?: string
}

export interface Building {
  id: string
  name: string
  address: string
  quartier: Quartier
  built: number
  floors: number
  perFloor: number
  regime: Regime
  syndic: string
  hue: number
  /** Consignes d'accès : transmises seulement aux intervenants autorisés, au cas par cas. */
  access?: { digicode?: string; notes?: string }
  /** Équipements communs, renseignés une fois pour tous les lots de l'immeuble (fiche du bien). */
  info?: import('../domain/sheet').BuildingInfo
}

export interface Lot {
  id: string
  buildingId: string
  number: string
  floor: number
  type: LotType
  rooms: number
  surface: number
  ownerId: string
  tenantId: string | null
  leaseId: string | null
  rent: number
  charges: number
  status: LotStatus
  annexes: string[]
  view: 'Mer' | 'Port' | 'Ville' | 'Jardin' | 'Rocher'
  seed: number
  regime?: Regime
  regimeCheck?: RegimeCheck
  vacantSince?: string
  usage?: LotUsage
  vat?: VatConfig
  /** Caractéristiques collectées pendant une visite (LocMate Visite). */
  /** Dossier permanent du bien (parcours « Nouveau bien ») : nature, mandat, gestion, documents, audit. */
  file?: import('../domain/property').PropertyFile
  /** Fiche du bien : source unique des données reprises par le bail (voir domain/sheet.ts). */
  sheet?: import('../domain/sheet').PropertySheet
  details?: { bathrooms?: number; bedrooms?: number; toilets?: number; kitchen?: string; furnished?: boolean; condition?: string; equipments?: string[]; deposit?: number; availability?: string; notes?: string; visitId?: string; photos?: number; highlights?: string[]; docsMissing?: string[]; chargesKind?: string; leaseType?: string; leaseDuration?: string; conditions?: string; works?: string; toValidate?: string[]; buildingInfo?: string; lotCopro?: string; composition?: string; block?: string; annexDetails?: { cave?: { numero: string; lot: string; etage: number | null; bloc: string } | null; parking?: { numero: string; lot: string; etage: number | null; bloc: string } | null } }
}

export interface Owner {
  id: string
  kind: 'personne' | 'societe'
  name: string
  civility?: 'M.' | 'Mme'
  firstName?: string
  lastName?: string
  form?: 'SCI' | 'SAM' | 'SARL'
  representative?: string
  email: string
  phone: string
  address: string
  nationality: string
  iban: string
  /** Bailleur assujetti à la TVA (n° de TVA intracommunautaire, préfixe FR à Monaco). */
  vatNumber?: string
  mandateId: string
  since: string
  /** Origine commerciale (ex. opportunité LocMate Growth). */
  origin?: string
  hue: number
  portal: boolean
  /** Identité complète (personne, ou société et son représentant) : source unique pour « Nouveau bien sous gestion » et le « Parcours locatif ». */
  identity?: import('../domain/onboarding').OnbOwner
}

export interface MandateFee {
  label: string
  amount: number
  unit: 'mois_lot' | 'ponctuel' | 'pct'
}

export interface Mandate {
  id: string
  ref: string
  ownerId: string
  signedAt: string
  rate: number // % TTC
  base: 'hc_encaisse' | 'cc_encaisse' | 'hc_appele'
  fees: MandateFee[]
  cap?: number // plafond commission / lot / mois
  exceptions: string[]
  reversementDay: number
  vat: number
  /** Rythme du relevé de gestion envoyé au propriétaire (le récapitulatif annuel existe dans tous les cas). */
  statementRhythm?: 'mensuel' | 'trimestriel'
}

export interface Tenant {
  id: string
  civility: 'M.' | 'Mme'
  firstName: string
  lastName: string
  email: string
  phone: string
  birthDate: string
  birthPlace: string
  nationality: string
  profession: string
  employer: string
  insuranceExpiry: string
  lotId: string | null
  hue: number
  /** Adresse avant l'entrée dans les lieux (« Demeurant » du bail). */
  address?: string
}

export type LeaseStatus = 'actif' | 'preavis' | 'signature' | 'brouillon' | 'termine' | 'a_controler' | 'pret_a_signer' | 'annule'

export interface Lease {
  id: string
  ref: string
  lotId: string
  tenantId: string
  ownerId: string
  regime: Regime
  start: string
  end: string
  months: number
  rent: number
  charges: number
  deposit: number
  paymentDay: number
  indexation: 'aucune' | 'annuelle'
  status: LeaseStatus
  /** Rythme de paiement prévu au contrat (mensuel par défaut). Les baux créés avec LocMate le portent aussi dans `terms`. */
  frequency?: 'mensuelle' | 'trimestrielle' | 'semestrielle' | 'annuelle'
  noticeDate?: string
  /** Dernière indexation appliquée : reprise sur le premier avis d'échéance qui suit (ancien loyer, indices, nouveau loyer). */
  lastIndexation?: { date: string; oldRent: number; newRent: number; refValue: number; indexValue: number }
  /** Dépôt de garantie indexé avec le loyer : complément appelé une fois avec l'avis suivant (négatif : trop-perçu à rembourser). */
  depositTopUp?: { date: string; oldDeposit: number; newDeposit: number; amount: number; status: 'a_appeler' | 'appele' | 'a_rembourser' }
  /** Paramétrage métier du bail (parcours « Nouveau bail ») : règles, échéancier, alertes, audit. */
  terms?: import('../domain/lease').LeaseTerms
  /** Contrat généré depuis un modèle versionné (secteur libre : CIM-2025) : données saisies conservées pour réimprimer ou renouveler. */
  contract?: import('../contracts/libre').LeaseContractRecord
}

export interface Payment {
  date: string
  amount: number
  mode: 'Virement' | 'Prélèvement' | 'Chèque' | 'Espèces'
  /** Confirmé par une ligne de relevé bancaire importé. Un paiement saisi à la main reste « déclaré » jusque-là. */
  confirmed?: boolean
  bankLineId?: string
  /**
   * Ligne passée par une correction (jamais saisie à la main) : montant négatif pour la contre-passation, positif pour la
   * nouvelle affectation. La banque n'est pas touchée : l'écriture est une OD entre comptes de lots (voir lib/corrections.ts).
   */
  correctionId?: string
  /** Relevé de gestion qui porte cette ligne, quand le mois de sa date est déjà validé (la correction va au relevé suivant). */
  statementPeriod?: string
}

export type EcheanceStatus = 'paye' | 'partiel' | 'retard' | 'a_venir'

export interface Echeance {
  id: string
  leaseId: string
  lotId: string
  tenantId: string
  period: string // 2026-10
  due: string
  rent: number
  charges: number
  payments: Payment[]
  relanceLevel: number
  /** TVA facturée, figée à la création de l'échéance (jamais recalculée rétroactivement). */
  vat?: number
  vatRate?: number
  /** Nombre de mois couverts par l'avis, selon le rythme du bail : 1 (mensuel), 3 (trimestriel), 12 (annuel). Absent = 1. */
  months?: number
  /** Règlement qui ne suit pas le rythme du bail (ex. un mois payé sur un trimestre) : décision du gestionnaire, jamais automatique. */
  arrangement?: { kind: 'garder' | 'mensuel_accepte'; at: string; by: string; note?: string }
  /** Trop-perçu : reporté par défaut sur l'avis suivant ; renseigné si l'agence choisit de le rembourser à la place. */
  excessRefund?: { amount: number; at: string; by: string; reason: string }
}

export interface Expense {
  id: string
  lotId: string
  ownerId: string
  label: string
  supplier: string
  amount: number
  date: string
  /** Qui supporte la dépense : propriétaire (déduite du reversement), locataire (refacturée), agence (frais propres). */
  nature: 'proprietaire' | 'recuperable' | 'agence'
  /** Dépense à la charge du locataire : date à laquelle il l'a remboursée (elle revient alors au propriétaire, qui l'avait avancée). */
  reimbursedAt?: string
  /** Réglée à part, hors compte du lot (directement par celui qui la doit) : portée sur le relevé pour information, sans effet sur le net. */
  offAccount?: boolean
  /** Ligne créée par une correction (montant, annulation, ajout) : jamais modifiée ensuite, elle porte le motif. */
  correctionId?: string
  /** Charge annulée ou corrigée par une correction ultérieure : la ligne reste visible, barrée, avec le lien. */
  correctedBy?: string
  /**
   * Relevé de gestion qui porte la dépense, quand ce n'est pas celui de son mois : saisie après la validation du relevé,
   * elle est reprise sur le suivant. En comptabilité, elle reste datée du jour de l'opération.
   */
  statementPeriod?: string
  /** Intervention d'origine, pour la traçabilité. */
  ticketId?: string
}

export type OperationKind =
  | 'preavis'
  | 'sinistre'
  | 'travaux'
  | 'assurance'
  | 'renouvellement'
  | 'etat_des_lieux'
  | 'document'
  | 'depot'

export interface Operation {
  id: string
  kind: OperationKind
  title: string
  lotId: string
  tenantId?: string
  status: 'a_traiter' | 'en_cours' | 'attente' | 'termine'
  priority: 'haute' | 'normale' | 'basse'
  date: string
  due?: string
  amount?: number
  assignee: string
  detail: string
  steps?: { label: string; done: boolean }[]
}

export type DocKind =
  | 'Bail'
  | 'Quittance'
  | 'Mandat'
  | 'État des lieux'
  | 'Attestation assurance'
  | 'Compte-rendu de gestion'
  | "Pièce d'identité"
  | 'Devis'
  | 'Facture'
  | 'Avis d’échéance'
  | 'Relance'
  | 'Appel de fonds'
  | 'Fiche de visite'
  | 'Document du bien'
  | 'Photos'
  | 'RIB'
  | 'Justificatif de domicile'
  | 'Justificatif de revenus'
  | 'Autre document'

export interface Doc {
  id: string
  name: string
  kind: DocKind
  lotId?: string
  ownerId?: string
  tenantId?: string
  date: string
  size: string
  status: 'signe' | 'genere' | 'recu' | 'a_valider' | 'expire' | 'envoye'
  /** Document produit par un état des lieux LocMate (consultable et réimprimable). */
  edlId?: string
  leaseId?: string
  /** Catégorie de la fiche du bien (plan, règlement, diagnostic…), voir config/sectors.json. */
  docType?: string
}

export interface HistoryEvent {
  id: string
  date: string
  lotId?: string
  ownerId?: string
  tenantId?: string
  kind: 'bail' | 'paiement' | 'relance' | 'document' | 'travaux' | 'systeme' | 'reversement' | 'note'
  label: string
  actor: string
}

export interface Relance {
  id: string
  tenantId: string
  level: number
  date: string
  subject: string
  amount: number
  channel: 'E-mail' | 'Courrier'
  /** Envoyée automatiquement par les règles de l'agence (sinon : envoyée ou validée par un collaborateur). */
  auto?: boolean
}

/** Document pour la banque : un par envoi, l'agence peut en faire plusieurs sur plusieurs jours. */
export interface TransferOrder {
  id: string
  number: string
  date: string
  period: string
  rows: { ownerId: string; name: string; iban: string; amount: number }[]
  total: number
  /** Généré (document prêt à signer et à remettre à la banque), puis transmis à la banque : seuls les virements du dernier ordre se transmettent. */
  status: 'genere' | 'transmis'
  transmittedAt?: string
}

export interface Reversement {
  ownerId: string
  period: string
  /** à préparer → approuvé → transmis à la banque (par l'agence, hors LocMate) → confirmé par relevé. */
  status: 'a_verifier' | 'pret' | 'en_cours' | 'vire' | 'bloque' | 'rejete' | 'annule'
  amountSent?: number
  approvedAt?: string
  transmittedAt?: string
  confirmedAt?: string
  /** Créée automatiquement au reversement de ce propriétaire (pas à une date commune à tous). */
  feeInvoiceAt?: string
  /** Ordre de virements (document pour la banque) qui contient ce reversement. */
  orderId?: string
  previousBalance: number
  /** D'où vient le solde reporté du mois précédent : chaque mouvement, sa date, sa pièce et pourquoi il n'a pas été réglé avec le reversement. */
  previousDetail?: { date: string; label: string; lotId?: string; amount: number; why: string }[]
  adjustments: { label: string; amount: number }[]
}

/** Écriture corrective : jamais de suppression, toujours une opération tracée. */
export interface Correction {
  id: string
  date: string
  period: string
  ownerId: string
  lotId?: string
  label: string
  amount: number // + au crédit du propriétaire, − au débit
  reason: string
  author: string
  kind: 'correction' | 'annulation'
  reversesId?: string
  /**
   * Ce que corrige l'opération (règles dans lib/corrections.ts) :
   * - reaffectation : un paiement rangé sur le mauvais locataire, lot, propriétaire ou mois ;
   * - montant : une charge du lot au mauvais montant ;
   * - annulation_ligne : une charge du lot saisie à tort ;
   * - ajout : une écriture ajoutée au compte du lot (frais, somme rendue au locataire) ;
   * - trop_percu : l'excédent d'un paiement, reporté sur l'avis suivant ;
   * - reversement : un virement au propriétaire annulé (rejeté ou non exécuté).
   * Absent : correction globale saisie dans les relevés de gestion (onglet « Corrections »).
   */
  nature?: CorrectionNature
  /** Mois d'origine, quand il était déjà validé : la correction passe sur le mois en cours avec « corrige <mois> ». */
  corrects?: string
  /** Opération corrigée, pour la retrouver et afficher son historique. */
  source?: { kind: 'paiement' | 'depense' | 'reversement' | 'echeance'; id: string; label: string }
  /** Écriture d'origine et nouvelle écriture, côté gestion, hors banque (la banque ne change jamais). */
  legs?: { before: CorrectionLeg[]; after: CorrectionLeg[] }
  /** Somme à rendre au locataire, déduite de son avis du mois `period` (+). */
  tenantId?: string
  tenantAmount?: number
}

export type CorrectionNature = 'reaffectation' | 'montant' | 'annulation_ligne' | 'ajout' | 'trop_percu' | 'reversement'

/** Une jambe d'écriture : le compte touché et le montant, + au crédit, − au débit. */
export interface CorrectionLeg {
  account: string
  accountName: string
  amount: number
  lotId?: string
  ownerId?: string
  label: string
}

/** Solde repris à la migration, avec sa pièce justificative. */
export interface OpeningBalance {
  id: string
  account: 'proprietaire' | 'locataire' | 'depot'
  personId: string
  amount: number
  date: string
  source: string
  checked: boolean
}
