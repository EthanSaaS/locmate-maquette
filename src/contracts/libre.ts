/**
 * Bail d'habitation du secteur libre (modèle CIM 2025) :
 * données du bail → variables et conditions du modèle → contrôles → document.
 * Le texte juridique est dans cim-2025/template.json ; les montants réglementaires sont des paramètres (ContractParams).
 */
import template from './cim-2025/template.json'
import { docText, findDuplicates, findPlaceholders, render, type Conds, type ContractTemplate, type RenderedDoc, type Vars } from './engine'
import { amountWords, capitalize, decimalWords, fmtAmount, fmtLongDate, fmtNum, fmtShortDate, intWords, monthName, ordinal } from './words'

export const CIM_2025 = template as ContractTemplate
/** Modèles publiés : une version 2026 s'ajoute ici sous forme de fichier de données, sans toucher au moteur. */
export const TEMPLATES: Record<string, ContractTemplate> = { [CIM_2025.id]: CIM_2025 }

/** Paramètres modifiables sans redéploiement (Paramètres › Modèle de bail). Valeurs par défaut = celles du modèle. */
export interface ContractParams {
  resolutoireJours: number
  fraisRappel: number
  fraisCommandement: number
  refusVisite: number
  clausePenale: number
  interetMoratoire: number
  plancherPct: number
  plancherParDefaut: boolean
  depotMois: number
  occupationMultiple: number
  amsfRef: string
}
export const DEFAULT_PARAMS: ContractParams = {
  resolutoireJours: 8,
  fraisRappel: 54,
  fraisCommandement: 108,
  refusVisite: 500,
  clausePenale: 20,
  interetMoratoire: 0.75,
  plancherPct: 3,
  plancherParDefaut: true,
  depotMois: 3,
  occupationMultiple: 3,
  amsfRef: 'Loi 1.362 modifiée',
}
export const PARAM_LABELS: Record<keyof ContractParams, { label: string; unit?: string; clause: string }> = {
  resolutoireJours: { label: 'Délai de la clause résolutoire', unit: 'jours', clause: '7' },
  fraisRappel: { label: 'Frais de rappel simple', unit: '€ TTC', clause: '7' },
  fraisCommandement: { label: 'Frais de commandement de payer', unit: '€ TTC', clause: '7' },
  refusVisite: { label: 'Indemnité de refus de visite', unit: '€', clause: '6.4' },
  clausePenale: { label: 'Clause pénale', unit: '%', clause: '8' },
  interetMoratoire: { label: 'Intérêt moratoire mensuel', unit: '%', clause: '8' },
  plancherPct: { label: 'Plancher d’indexation', unit: '%', clause: 'Indexation' },
  plancherParDefaut: { label: 'Plancher proposé par défaut', clause: 'Indexation' },
  depotMois: { label: 'Dépôt de garantie proposé', unit: 'mois de loyer et charges', clause: 'Dépôt de garantie' },
  occupationMultiple: { label: 'Indemnité d’occupation sans bail', unit: '× le montant journalier', clause: '3.5' },
  amsfRef: { label: 'Référence légale AMSF', clause: '13' },
}

export type Civilite = 'M.' | 'Mme'
export interface Preneur {
  civilite: Civilite | ''
  prenom: string
  nom: string
  naissanceDate: string
  naissanceLieu: string
  nationalite: string
  /** Adresse actuelle (« Demeurant »). */
  adresse: string
  /** Société preneuse : raison sociale à la place de l'identité. */
  morale?: boolean
  raisonSociale?: string
  /** Utile ailleurs (signature électronique, espace locataire) : pas dans le contrat. */
  email?: string
  telephone?: string
  /** Fiche complète saisie (même composant que les propriétaires) : société et son représentant compris. Hors contrat. */
  party?: import('../domain/onboarding').OnbOwner
}
export interface Annexe {
  numero: string
  lot: string
  etage: number | null
  bloc: string
}
export type Periodicite = 'mois' | 'trimestre' | 'annee'
export interface LibreLease {
  templateId: string
  agence: { avec: boolean; nom: string; adresse: string; rci: string; gerant: string }
  bailleur: string
  preneurs: Preneur[]
  bien: {
    immeubleNom: string
    immeubleRue: string
    pieces: number
    numero: string
    lot: string
    etage: number | null
    bloc: string
    composition: string
    cave: Annexe | null
    parking: Annexe | null
    etat: 'neuf' | 'bon' | ''
    /** Clause 2.1 (lieux garnis de meubles) : affichée seulement si pertinente. */
    clause21: boolean
  }
  debut: string
  fin: string
  loyer: { annuel: number; mode: 'hors_charges' | 'charges_comprises'; periodicite: Periodicite; jour: number; paiement: 'cheque' | 'virement' | 'prelevement' | '' }
  charges: { mode: 'provisions' | 'forfait'; parPeriode: number; annuelles: number }
  depot: { montant: number; destinataire: 'bailleur' | 'agence' }
  indexation: { indice: 'IRL' | 'ICC' | ''; trimestre: number; annee: number; valeur: number; premiere: string; plancher: boolean }
  electromenager: { present: boolean; etat: 'parfait' | 'bon' }
  signature: { lieu: string; date: string; exemplaires: number }
  /** Clauses personnalisées : numéro d'article puis texte ; à numéro identique, la suivante se place sous la précédente. */
  clauses?: { art: string; txt: string }[]
  /** Note interne (hors contrat, non reproduite). */
  note?: string
}

export const PERIODS_PER_YEAR: Record<Periodicite, number> = { mois: 12, trimestre: 4, annee: 1 }
export const PERIOD_LABEL: Record<Periodicite, string> = { mois: 'Mensuel', trimestre: 'Trimestriel', annee: 'Annuel' }
const PAIEMENT: Record<string, string> = { cheque: 'chèque', virement: 'virement', prelevement: 'prélèvement' }
const EXEMPLAIRES: Record<number, string> = { 2: 'double', 3: 'triple', 4: 'quadruple' }
/** Phrase volontairement répétée par le modèle d'origine (clauses 6.2 et 6.3). */
const REPEATED_IN_MODEL = ['En cas d’absence, il autorisera le concierge ou tout mandataire désigné à remettre au Bailleur ou son mandataire les clés des locaux loués pour en permettre la visite.']

const addYearsMinusDay = (iso: string, years: number) => {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCFullYear(d.getUTCFullYear() + years)
  d.setUTCDate(d.getUTCDate() - 1)
  return d.toISOString().slice(0, 10)
}
const addYears = (iso: string, years: number) => `${+iso.slice(0, 4) + years}${iso.slice(4)}`
/** Fin par défaut : un an moins un jour (1er novembre → 31 octobre). */
export const defaultEnd = (start: string) => (start ? addYearsMinusDay(start, 1) : '')
/** Première indexation par défaut : date anniversaire. */
export const defaultFirstIndexation = (start: string) => (start ? addYears(start, 1) : '')
/** Dépôt proposé : N mois de loyer et charges (règle du modèle, paramétrable). */
export const suggestedDeposit = (l: LibreLease, p: ContractParams) => Math.round((l.loyer.annuel / 12 + (l.loyer.mode === 'hors_charges' ? (l.charges.parPeriode * PERIODS_PER_YEAR[l.loyer.periodicite]) / 12 : 0)) * p.depotMois * 100) / 100

/** « 3e étage du Bloc A », « rez-de-chaussée », « 1er sous-sol ». */
export function situation(etage: number | null, bloc: string) {
  const lvl = etage === null || Number.isNaN(etage) ? '' : etage === 0 ? 'rez-de-chaussée' : etage < 0 ? `${ordinal(-etage)} sous-sol` : `${ordinal(etage)} étage`
  return `${lvl}${bloc.trim() ? ` du Bloc ${bloc.trim()}` : ''}`
}

/** Dates d'échéance du loyer dans l'année, alignées sur le mois d'effet : « 1er novembre, 1er février, 1er mai et 1er août ». */
export function dueDates(start: string, periodicite: Periodicite, jour: number) {
  if (!start) return ''
  const m0 = +start.slice(5, 7) - 1
  const n = PERIODS_PER_YEAR[periodicite]
  const step = 12 / n
  const months = Array.from({ length: n }, (_, i) => (m0 + i * step) % 12)
  const day = jour === 1 ? '1er' : String(jour)
  const list = months.map((m) => `${day} ${monthName(m)}`)
  return list.length === 1 ? list[0] : `${list.slice(0, -1).join(', ')} et ${list[list.length - 1]}`
}

export const designation = (p: Preneur) => (p.morale ? (p.raisonSociale ?? '').trim() : `${p.civilite} ${p.prenom.trim()} ${p.nom.trim()}`.trim())
const joinNames = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} et ${xs[xs.length - 1]}`)

export function buildVars(l: LibreLease, p: ContractParams): { vars: Vars; conds: Conds; preneurs: { vars: Vars; conds: Conds }[] } {
  const plural = l.preneurs.length > 1
  const hc = l.loyer.mode === 'hors_charges'
  const vars: Vars = {
    bailleurDesignation: l.bailleur.trim(),
    bailleurNom: l.bailleur.trim(),
    agenceNom: l.agence.nom.trim(),
    agenceAdresse: l.agence.adresse.trim(),
    agenceRci: l.agence.rci.trim(),
    agenceGerant: l.agence.gerant.trim(),
    preneursTerme: plural ? 'LES PRENEURS' : 'LE PRENEUR',
    preneursNoms: joinNames(l.preneurs.map(designation)),
    nt: plural ? 'nt' : '',
    immeubleNom: l.bien.immeubleNom.trim(),
    immeubleRue: l.bien.immeubleRue.trim(),
    piecesTexte: l.bien.pieces === 1 ? '1 pièce' : `${l.bien.pieces} pièces`,
    aptNumero: l.bien.numero.trim(),
    aptLot: l.bien.lot.trim(),
    aptSituation: situation(l.bien.etage, l.bien.bloc),
    composition: l.bien.composition.trim(),
    debut: fmtShortDate(l.debut),
    fin: fmtShortDate(l.fin),
    loyerModeParen: hc ? '(hors charges)' : '(charges comprises)',
    loyerAnnuelChiffres: fmtAmount(l.loyer.annuel),
    loyerAnnuelLettres: amountWords(l.loyer.annuel),
    periodicite: { mois: 'mois', trimestre: 'trimestres', annee: 'année' }[l.loyer.periodicite],
    echeances: dueDates(l.debut, l.loyer.periodicite, l.loyer.jour),
    modePaiement: PAIEMENT[l.loyer.paiement] ?? '',
    duDesPreneurs: plural ? 'des preneurs' : 'du preneur',
    chargesMode: l.charges.mode === 'forfait' ? 'un montant de charges forfaitaires' : 'des provisions sur charges',
    chargesChiffres: fmtAmount(l.charges.parPeriode),
    chargesLettres: amountWords(l.charges.parPeriode),
    chargesPeriode: { mois: 'par mois', trimestre: 'par trimestre', annee: 'par an' }[l.loyer.periodicite],
    depotDestinataire: l.agence.avec && l.depot.destinataire === 'agence' ? `à l’Agence ${l.agence.nom.trim()}` : 'au bailleur',
    cautionChiffres: fmtAmount(l.depot.montant),
    cautionLettres: amountWords(l.depot.montant),
    depotMoisLettres: intWords(p.depotMois),
    indice: l.indexation.indice === 'ICC' ? 'l’Indice du Cout de la Construction (ICC)' : l.indexation.indice === 'IRL' ? 'l’indice de révision des loyers (IRL)' : '',
    indiceTrimestre: l.indexation.trimestre ? ordinal(l.indexation.trimestre) : '',
    indiceAnnee: l.indexation.annee ? String(l.indexation.annee) : '',
    indiceValeur: l.indexation.valeur ? fmtNum(l.indexation.valeur) : '',
    plancher: fmtNum(p.plancherPct),
    plancherLettres: `${capitalize(decimalWords(p.plancherPct))} pour cent`,
    premiereIndexation: fmtLongDate(l.indexation.premiere),
    occupationMultiple: intWords(p.occupationMultiple),
    edlAgence: l.agence.avec ? `l’AGENCE ${l.agence.nom.trim().toUpperCase()} représentant du bailleur` : 'le bailleur',
    ramonageDestinataire: l.agence.avec ? 'à L’Agence, représentant du Bailleur' : 'au Bailleur',
    refusVisite: fmtAmount(p.refusVisite),
    refusVisiteLettres: amountWords(p.refusVisite),
    delaiResolutoire: `${intWords(p.resolutoireJours).toUpperCase()} JOURS`,
    fraisRappel: fmtAmount(p.fraisRappel),
    fraisCommandement: fmtAmount(p.fraisCommandement),
    clausePenale: fmtNum(p.clausePenale),
    interetMoratoire: fmtNum(p.interetMoratoire),
    chargesAnnuellesChiffres: fmtAmount(l.charges.annuelles),
    chargesAnnuellesLettres: amountWords(l.charges.annuelles),
    etatElectro: l.electromenager.etat,
    amsf: p.amsfRef.trim(),
    exemplaires: EXEMPLAIRES[l.signature.exemplaires] ?? '',
    lieu: l.signature.lieu.trim(),
    dateSignature: fmtLongDate(l.signature.date),
    preneurSig: plural ? 'LES PRENEURS' : 'LE PRENEUR',
  }
  const conds: Conds = {
    agency: l.agence.avec,
    plural,
    cave: !!l.bien.cave,
    parking: !!l.bien.parking,
    etat: l.bien.etat,
    clause21: l.bien.clause21,
    morale: l.preneurs.some((x) => x.morale),
    electro: l.electromenager.present,
    hc,
    plancher: l.indexation.plancher,
  }
  if (l.bien.cave) Object.assign(vars, { caveNumero: l.bien.cave.numero.trim(), caveLot: l.bien.cave.lot.trim(), caveSituation: situation(l.bien.cave.etage, l.bien.cave.bloc) })
  if (l.bien.parking) Object.assign(vars, { parkingNumero: l.bien.parking.numero.trim(), parkingLot: l.bien.parking.lot.trim(), parkingSituation: situation(l.bien.parking.etage, l.bien.parking.bloc) })
  // Une donnée vide reste un emplacement visible : le contrôle final refuse alors de produire le document
  for (const k of Object.keys(vars)) if (vars[k] === '' && k !== 'nt') delete vars[k]
  const preneurs = l.preneurs.map((t) => ({
    vars: {
      't.designation': designation(t),
      't.ne': t.civilite === 'Mme' ? 'née' : 'né',
      't.naissanceDate': fmtLongDate(t.naissanceDate),
      't.naissanceLieu': t.naissanceLieu.trim(),
      't.nationalite': t.nationalite.trim().toLowerCase(),
      't.adresse': t.adresse.trim(),
    },
    conds: { 't.morale': !!t.morale },
  }))
  for (const it of preneurs) for (const k of Object.keys(it.vars)) if (it.vars[k as keyof typeof it.vars] === '') delete it.vars[k as keyof typeof it.vars]
  return { vars, conds, preneurs }
}

export const contractTitle = (l: LibreLease) => `Bail à loyer · ${l.bien.immeubleNom} ${l.bien.numero}`.trim()

export function buildDoc(l: LibreLease, p: ContractParams): RenderedDoc {
  const tpl = TEMPLATES[l.templateId] ?? CIM_2025
  const { vars, conds, preneurs } = buildVars(l, p)
  return render(tpl, vars, conds, { preneurs }, contractTitle(l))
}

export type Step = 0 | 1 | 2 | 3 | 4
export interface Issue {
  step: Step
  field: string
  message: string
  level: 'error' | 'warning'
}

const blank = (s: string | undefined) => !s || !s.trim()

/** Contrôle avant génération : ce qui manque ou semble incohérent, en langage simple, avec l'étape et le champ à corriger. */
export function checkLease(l: LibreLease, p: ContractParams): Issue[] {
  const out: Issue[] = []
  const err = (step: Step, field: string, message: string) => out.push({ step, field, message, level: 'error' })
  const warn = (step: Step, field: string, message: string) => out.push({ step, field, message, level: 'warning' })
  // Parties
  if (blank(l.bailleur)) err(0, 'bailleur', 'Indiquez le bailleur (nom du propriétaire).')
  if (l.agence.avec) {
    if (blank(l.agence.nom) || blank(l.agence.adresse)) err(0, 'agence', 'Complétez le nom et l’adresse de l’agence dans la fiche Agence.')
    if (blank(l.agence.rci)) err(0, 'agence', 'Le numéro RCI de l’agence manque (fiche Agence).')
    if (blank(l.agence.gerant)) err(0, 'agence', 'Le gérant de l’agence manque (fiche Agence).')
  }
  if (!l.preneurs.length) err(0, 'preneur-0-nom', 'Ajoutez au moins un preneur.')
  l.preneurs.forEach((t, i) => {
    const who = l.preneurs.length > 1 ? `Preneur ${i + 1} : ` : ''
    if (t.morale) {
      if (blank(t.raisonSociale)) err(0, `preneur-${i}-raison`, `${who}indiquez la raison sociale.`)
    } else {
      if (!t.civilite) err(0, `preneur-${i}-civilite`, `${who}choisissez la civilité (M. ou Mme).`)
      if (blank(t.prenom) || blank(t.nom)) err(0, `preneur-${i}-nom`, `${who}indiquez le prénom et le nom.`)
      if (blank(t.naissanceDate)) err(0, `preneur-${i}-naissance`, `${who}indiquez la date de naissance.`)
      if (blank(t.naissanceLieu)) err(0, `preneur-${i}-lieu`, `${who}indiquez le lieu de naissance.`)
      if (blank(t.nationalite)) err(0, `preneur-${i}-nationalite`, `${who}indiquez la nationalité.`)
    }
    if (blank(t.adresse)) err(0, `preneur-${i}-adresse`, `${who}indiquez l’adresse actuelle (« Demeurant »).`)
  })
  // Bien
  const b = l.bien
  if (blank(b.immeubleNom)) err(1, 'immeuble', 'Indiquez le nom de l’immeuble.')
  if (blank(b.immeubleRue)) err(1, 'rue', 'Indiquez la rue de l’immeuble.')
  if (!(b.pieces > 0)) err(1, 'pieces', 'Indiquez le nombre de pièces.')
  if (blank(b.numero)) err(1, 'numero', 'Indiquez le numéro de l’appartement.')
  if (blank(b.lot)) err(1, 'lot', 'Indiquez le numéro de lot de copropriété de l’appartement.')
  if (b.etage === null || Number.isNaN(b.etage)) err(1, 'etage', 'Indiquez l’étage de l’appartement.')
  if (blank(b.composition)) err(1, 'composition', 'Décrivez la composition de l’appartement (ex. entrée, séjour, cuisine, deux chambres).')
  for (const [key, label] of [['cave', 'la cave'], ['parking', 'le parking']] as const) {
    const a = b[key]
    if (a && (blank(a.numero) || blank(a.lot))) err(1, key, `Indiquez le numéro et le lot pour ${label}, ou retirez-le.`)
  }
  if (!b.etat) err(1, 'etat', 'Précisez l’état du logement : neuf ou bon état.')
  // Durée
  if (blank(l.debut)) err(2, 'debut', 'Indiquez la date de début du bail.')
  if (blank(l.fin)) err(2, 'fin', 'Indiquez la date de fin du bail.')
  if (l.debut && l.fin && l.fin <= l.debut) err(2, 'fin', 'La date de fin doit être postérieure à la date de début.')
  // Loyer et charges
  if (!(l.loyer.annuel > 0)) err(3, 'loyer', 'Le loyer annuel doit être supérieur à zéro.')
  if (!l.loyer.paiement) err(3, 'paiement', 'Choisissez le mode de paiement du loyer.')
  if (!(l.loyer.jour >= 1 && l.loyer.jour <= 28)) err(3, 'jour', 'Le jour de paiement doit être compris entre le 1er et le 28.')
  if (l.loyer.mode === 'hors_charges') {
    if (!(l.charges.parPeriode > 0)) err(3, 'charges', 'Indiquez le montant des charges par période (supérieur à zéro).')
    if (!(l.charges.annuelles > 0)) err(3, 'chargesAnnuelles', 'Indiquez le montant annuel estimé des charges (pour l’enregistrement).')
    const expected = l.charges.parPeriode * PERIODS_PER_YEAR[l.loyer.periodicite]
    if (l.charges.parPeriode > 0 && l.charges.annuelles > 0 && Math.abs(expected - l.charges.annuelles) > 1) warn(3, 'chargesAnnuelles', `Charges annuelles estimées (${fmtAmount(l.charges.annuelles)} €) différentes des charges par période × ${PERIODS_PER_YEAR[l.loyer.periodicite]} (${fmtAmount(expected)} €).`)
  }
  // Dépôt, indexation, options
  if (!(l.depot.montant > 0)) err(4, 'depot', 'Le dépôt de garantie doit être supérieur à zéro.')
  else {
    const s = suggestedDeposit(l, p)
    if (s > 0 && Math.abs(l.depot.montant - s) > 1) warn(4, 'depot', `Le dépôt (${fmtAmount(l.depot.montant)} €) ne correspond pas à ${intWords(p.depotMois)} mois de loyer et charges (${fmtAmount(s)} €). Ce n’est pas bloquant.`)
  }
  if (l.depot.destinataire === 'agence' && !l.agence.avec) err(4, 'depot', 'Le dépôt ne peut pas être versé à l’agence pour un bail sans agence.')
  if (!l.indexation.indice) err(4, 'indice', 'Choisissez l’indice d’indexation (IRL ou ICC).')
  if (!(l.indexation.trimestre >= 1 && l.indexation.trimestre <= 4) || !(l.indexation.annee > 1990)) err(4, 'indiceTrimestre', 'Indiquez le trimestre et l’année de l’indice de base.')
  if (!(l.indexation.valeur > 0)) err(4, 'indiceValeur', 'Indiquez la valeur de l’indice de base (publiée par l’INSEE).')
  if (blank(l.indexation.premiere)) err(4, 'premiere', 'Indiquez la date de la première indexation.')
  else if (l.debut && l.indexation.premiere <= l.debut) err(4, 'premiere', 'La première indexation doit tomber après la date de début.')
  if (blank(l.signature.lieu) || blank(l.signature.date)) err(4, 'signature', 'Indiquez le lieu et la date de signature.')
  if (!EXEMPLAIRES[l.signature.exemplaires]) err(4, 'signature', 'Choisissez le nombre d’exemplaires (2, 3 ou 4).')
  return out
}

/** Garde finale : refuse de produire le document s'il reste un texte de substitution ou une phrase en doublon. */
export function generateDoc(l: LibreLease, p: ContractParams): { doc: RenderedDoc; problems: string[] } {
  const doc = buildDoc(l, p)
  const text = docText(doc)
  const problems = [...findPlaceholders(text), ...findDuplicates(text, REPEATED_IN_MODEL).map((s) => `Phrase en doublon : « ${s.slice(0, 60)}… »`)]
  return { doc, problems }
}

/** Contrat conservé sur le bail : données saisies, paramètres et version du modèle au moment de la génération. */
export interface LeaseContractRecord {
  templateId: string
  version: string
  data: LibreLease
  params: ContractParams
  generatedAt: string
  by: string
}

export const STEP_TITLES = ['Parties', 'Bien', 'Durée', 'Loyer et charges', 'Dépôt, indexation et options'] as const
