/**
 * Référentiel juridique paramétrable — baux monégasques.
 *
 * Chaque règle cite son texte, son article et l'URL consolidée Legimonaco consultée.
 * Aucune règle n'est « validée » : le statut reste « à valider par un juriste »
 * tant qu'un professionnel du droit monégasque ne l'a pas relue.
 * Les délais sont des paramètres modifiables (avec journal) et non des constantes codées en dur.
 */
import { TODAY, addDays, addMonths, daysBetween } from './seed'
import type { Lease, Lot, Regime } from './types'

export const CONSULTED_AT = '2026-10-15'
export const RULESET = 'Référentiel v0.1 · brouillon de démonstration'

export const TEXTS = {
  l1235: {
    id: 'l1235',
    title: 'Loi n° 1.235 du 28 décembre 2000',
    subject: 'Conditions de location de certains locaux à usage d’habitation construits ou achevés avant le 1er septembre 1947',
    url: 'https://legimonaco.mc/tnc/loi/2000/12-28-1.235',
    version: 'Version consolidée · modifications par les lois n° 1.507 et n° 1.508 (2021) ; articles 1er, 14 et 39-1 visés par la décision du Tribunal suprême du 12 juillet 2022',
  },
  am609: {
    id: 'am609',
    title: 'Arrêté ministériel n° 2000-609 du 29 décembre 2000',
    subject: 'Application de la loi n° 1.235 : registre, offre de location, déclaration de location, mandataire',
    url: 'https://legimonaco.mc/tnc/arrete-ministeriel/2000/12-29-2000-609',
    version: 'En vigueur depuis le 1er janvier 2001',
  },
  l887: {
    id: 'l887',
    title: 'Loi n° 887 du 25 juin 1970',
    subject: 'Locaux à usage d’habitation des 1re et 2e catégories (ordonnance-loi n° 669)',
    url: 'https://legimonaco.mc/tnc/loi/1970/06-25-887',
    version: 'Article 3 modifié par la loi n° 1.481 du 17 décembre 2019 (en vigueur au 27 juin 2020)',
  },
} as const
export type TextId = keyof typeof TEXTS

export type Domain = 'Champ' | 'Éligibilité' | 'Formalités' | 'Durée' | 'Loyer' | 'Dépôt' | 'Congé & reprise' | 'Quittances'
export type Trigger = 'vacance' | 'signature' | 'debut' | 'fin' | 'sortie' | 'demande'

export interface LegalRule {
  id: string
  regimes: Regime[]
  domain: Domain
  title: string
  summary: string
  sources: { text: TextId; article: string }[]
  /** Délai paramétrable, calculé à partir d'un événement du bail ou du lot. */
  delay?: { value: number; unit: 'jours' | 'mois'; trigger: Trigger; direction: 'apres' | 'avant'; label: string }
  /** Plafond paramétrable (dépôt, durée…) vérifié automatiquement. */
  limit?: { value: number; unit: 'mois de loyer' | 'mois'; label: string }
  /** Pièce à joindre au dossier pour tracer la formalité. */
  proof?: string
  note?: string
}

export const RULES: LegalRule[] = [
  // ── Loi n° 1.235 ────────────────────────────────────────────────
  {
    id: 'r-champ',
    regimes: ['protege'],
    domain: 'Champ',
    title: 'Locaux concernés',
    summary: 'Locaux d’habitation construits ou achevés avant le 1er septembre 1947, hors exclusions prévues par le texte (locaux relevant de la loi n° 887, etc.).',
    sources: [{ text: 'l1235', article: 'art. 1er' }],
    note: 'Article 1er visé par la décision du Tribunal suprême du 12 juillet 2022 : vérifier la rédaction applicable avant tout classement définitif.',
  },
  {
    id: 'r-categories',
    regimes: ['protege'],
    domain: 'Éligibilité',
    title: 'Catégories de personnes protégées et ordre de priorité',
    summary: '1° nationaux monégasques ; 2° étrangers liés à un Monégasque (sous conditions) ; 3° et 4° « Enfants du Pays » ; 5° étrangers résidant à Monaco depuis 40 ans sans interruption.',
    sources: [{ text: 'l1235', article: 'art. 3, 4, 5 et 8' }],
    proof: 'Pièces justifiant la catégorie',
  },
  {
    id: 'r-registre',
    regimes: ['protege'],
    domain: 'Éligibilité',
    title: 'Inscription au registre de la Direction de l’Habitat',
    summary: 'Le candidat est inscrit sur le registre après une demande sur formulaire, avec ses pièces justificatives. La Direction de l’Habitat délivre une attestation d’inscription.',
    sources: [
      { text: 'l1235', article: 'art. 6' },
      { text: 'am609', article: 'art. 1er' },
    ],
    proof: 'Attestation d’inscription',
  },
  {
    id: 'r-exclusion',
    regimes: ['protege'],
    domain: 'Éligibilité',
    title: 'Absence de logement adapté',
    summary: 'Exclusion si le candidat dispose déjà d’un logement adapté à Monaco (ou dans les communes limitrophes pour les étrangers). La demande d’inscription comporte une certification à ce sujet.',
    sources: [
      { text: 'l1235', article: 'art. 7' },
      { text: 'am609', article: 'art. 1er' },
    ],
    proof: 'Certification du candidat',
  },
  {
    id: 'r-vacance',
    regimes: ['protege'],
    domain: 'Formalités',
    title: 'Déclaration de vacance',
    summary: 'Le local libéré est déclaré vacant à la Direction de l’Habitat.',
    sources: [{ text: 'l1235', article: 'art. 35' }],
    delay: { value: 1, unit: 'mois', trigger: 'vacance', direction: 'apres', label: 'après la libération du local' },
    proof: 'Accusé de déclaration',
  },
  {
    id: 'r-offre',
    regimes: ['protege'],
    domain: 'Formalités',
    title: 'Offre de location à la Direction de l’Habitat',
    summary: 'L’offre indique la situation et la composition des locaux, le prix proposé et les références ayant servi à le fixer. Elle est accompagnée d’une attestation de conformité de moins d’un an.',
    sources: [
      { text: 'l1235', article: 'art. 35' },
      { text: 'am609', article: 'art. 2' },
    ],
    delay: { value: 1, unit: 'mois', trigger: 'vacance', direction: 'apres', label: 'après la vacance (sauf travaux)' },
    proof: 'Offre et attestation de conformité',
  },
  {
    id: 'r-references',
    regimes: ['protege'],
    domain: 'Loyer',
    title: 'Loyer initial et références',
    summary: 'Le loyer initial est fixé par référence à des locaux comparables du même secteur. La liste des références est communiquée au locataire avant la signature.',
    sources: [{ text: 'l1235', article: 'art. 18' }],
    proof: 'Liste des références remise',
  },
  {
    id: 'r-bail-ecrit',
    regimes: ['protege'],
    domain: 'Formalités',
    title: 'Bail écrit et état des lieux',
    summary: 'Le bail écrit comporte les mentions prévues (dates, désignation, loyer et révision, dépôt, etc.). Un état des lieux est annexé.',
    sources: [{ text: 'l1235', article: 'art. 9 et 10' }],
    proof: 'Bail signé et état des lieux',
  },
  {
    id: 'r-declaration',
    regimes: ['protege'],
    domain: 'Formalités',
    title: 'Déclaration de location et copie du bail enregistré',
    summary: 'Le propriétaire (ou son mandataire déclaré) déclare la location au Ministre d’État, mention « Direction de l’Habitat », avec les éléments justifiant la catégorie du locataire et une copie du bail enregistré.',
    sources: [
      { text: 'am609', article: 'art. 3, 4 et 5' },
      { text: 'l1235', article: 'art. 35' },
    ],
    delay: { value: 8, unit: 'jours', trigger: 'signature', direction: 'apres', label: 'après la conclusion du bail' },
    proof: 'Copie de la déclaration et du bail enregistré',
  },
  {
    id: 'r-visa',
    regimes: ['protege'],
    domain: 'Formalités',
    title: 'Visa du bail (cas de l’article 35)',
    summary: 'Le bail est visé par la Direction de l’Habitat, notamment lorsqu’il est consenti à une personne non protégée après publications infructueuses.',
    sources: [{ text: 'l1235', article: 'art. 35' }],
    delay: { value: 8, unit: 'jours', trigger: 'signature', direction: 'apres', label: 'transmission de la copie visée' },
    proof: 'Bail visé',
    note: 'Champ d’application du visa à confirmer : l’arrêté n° 2000-609 ne prévoit qu’une déclaration avec copie du bail enregistré.',
  },
  {
    id: 'r-duree',
    regimes: ['protege'],
    domain: 'Durée',
    title: 'Durée de six ans, renouvellement tacite',
    summary: 'Le bail est conclu pour six ans et se renouvelle tacitement.',
    sources: [{ text: 'l1235', article: 'art. 11' }],
    limit: { value: 72, unit: 'mois', label: 'durée du bail' },
  },
  {
    id: 'r-hausse',
    regimes: ['protege'],
    domain: 'Loyer',
    title: 'Hausse de loyer au renouvellement',
    summary: 'La hausse est notifiée par lettre recommandée ou acte extrajudiciaire avant l’échéance. Elle est plafonnée par rapport à l’indice de référence. En cas de désaccord, la Commission arbitrale est saisie.',
    sources: [{ text: 'l1235', article: 'art. 11 et 19' }],
    delay: { value: 6, unit: 'mois', trigger: 'fin', direction: 'avant', label: 'avant l’échéance du bail' },
    proof: 'Notification de hausse (LRAR)',
  },
  {
    id: 'r-revision',
    regimes: ['protege'],
    domain: 'Loyer',
    title: 'Révision annuelle',
    summary: 'La révision annuelle n’est possible que par une clause d’indexation, plafonnée à la variation de l’indice de référence.',
    sources: [{ text: 'l1235', article: 'art. 20' }],
  },
  {
    id: 'r-quittance',
    regimes: ['protege'],
    domain: 'Quittances',
    title: 'Paiement d’avance et quittance gratuite',
    summary: 'Le loyer et les charges sont payables d’avance (au mois ou au trimestre). La quittance est gratuite et distingue le loyer des charges.',
    sources: [{ text: 'l1235', article: 'art. 17' }],
    note: 'Le règlement partiel donne lieu à un reçu, et non à une quittance : pratique à confirmer.',
  },
  {
    id: 'r-depot',
    regimes: ['protege'],
    domain: 'Dépôt',
    title: 'Dépôt de garantie',
    summary: 'Le dépôt est limité à trois mois de loyer principal. Il est restitué dans les deux mois suivant la remise des clés, déduction faite des sommes justifiées.',
    sources: [{ text: 'l1235', article: 'art. 21' }],
    limit: { value: 3, unit: 'mois de loyer', label: 'dépôt maximum' },
    delay: { value: 2, unit: 'mois', trigger: 'sortie', direction: 'apres', label: 'après la remise des clés' },
  },
  {
    id: 'r-conge-locataire',
    regimes: ['protege'],
    domain: 'Congé & reprise',
    title: 'Congé donné par le locataire',
    summary: 'Le locataire peut résilier à tout moment, par lettre recommandée ou acte extrajudiciaire.',
    sources: [{ text: 'l1235', article: 'art. 13' }],
    delay: { value: 3, unit: 'mois', trigger: 'demande', direction: 'apres', label: 'de préavis' },
  },
  {
    id: 'r-reprise',
    regimes: ['protege'],
    domain: 'Congé & reprise',
    title: 'Droit de reprise du bailleur',
    summary: 'La reprise est notifiée à peine de nullité, en précisant le bénéficiaire. Une copie est adressée au Ministre d’État dans les 15 jours. Des protections spécifiques existent.',
    sources: [{ text: 'l1235', article: 'art. 16-1, 16-2 et 16-7' }],
    delay: { value: 6, unit: 'mois', trigger: 'fin', direction: 'avant', label: 'avant la date d’effet' },
  },
  {
    id: 'r-preuve',
    regimes: ['protege'],
    domain: 'Formalités',
    title: 'Preuve d’occupation',
    summary: 'Réponse à une demande de preuve d’occupation de la Direction de l’Habitat.',
    sources: [{ text: 'l1235', article: 'art. 30' }],
    delay: { value: 15, unit: 'jours', trigger: 'demande', direction: 'apres', label: 'après la demande' },
  },
  {
    id: 'r-vente',
    regimes: ['protege'],
    domain: 'Formalités',
    title: 'Déclaration d’intention avant vente',
    summary: 'Toute vente ou tout apport en société est précédé d’une déclaration d’intention, à peine de nullité (mention « Administration des Domaines »).',
    sources: [
      { text: 'l1235', article: 'art. 38' },
      { text: 'am609', article: 'art. 5' },
    ],
  },
  // ── Loi n° 887 ──────────────────────────────────────────────────
  {
    id: 'r887-champ',
    regimes: ['loi887'],
    domain: 'Champ',
    title: 'Locaux concernés',
    summary: 'Logements classés en 1re catégorie ou en 2e catégorie (sous-catégories A et B) au sens de l’ordonnance-loi n° 669, devenus vacants ou nouvellement mis en location.',
    sources: [{ text: 'l887', article: 'art. 1er et 2' }],
    note: 'Le classement par catégorie du local doit être documenté. Ordonnance-loi n° 669 non encore consultée.',
  },
  {
    id: 'r887-locataires',
    regimes: ['loi887'],
    domain: 'Éligibilité',
    title: 'Personnes pouvant louer',
    summary: 'Ascendants ou descendants du propriétaire (et conjoints ou partenaires) ; nationaux monégasques ; personnes domiciliées à Monaco depuis au moins 5 ans et y travaillant depuis plus de 6 mois ; personnes travaillant à Monaco depuis au moins 5 ans.',
    sources: [{ text: 'l887', article: 'art. 3' }],
    proof: 'Justificatifs de la condition retenue',
  },
  {
    id: 'r887-duree',
    regimes: ['loi887'],
    domain: 'Durée',
    title: 'Bail de six ans',
    summary: 'Le bailleur consent un bail de six ans.',
    sources: [{ text: 'l887', article: 'art. 3' }],
    limit: { value: 72, unit: 'mois', label: 'durée du bail' },
  },
  {
    id: 'r887-resiliation',
    regimes: ['loi887'],
    domain: 'Congé & reprise',
    title: 'Résiliation annuelle par le locataire',
    summary: 'Le bail est résiliable chaque année, à l’initiative du seul locataire.',
    sources: [{ text: 'l887', article: 'art. 3' }],
  },
  {
    id: 'r887-indexation',
    regimes: ['loi887'],
    domain: 'Loyer',
    title: 'Clause d’indexation',
    summary: 'Une clause d’indexation du loyer peut être insérée dans le bail.',
    sources: [{ text: 'l887', article: 'art. 3' }],
  },
  {
    id: 'r887-modalites',
    regimes: ['loi887'],
    domain: 'Formalités',
    title: 'Modalités fixées par ordonnance souveraine',
    summary: 'Les modalités de ces locations sont fixées par ordonnance souveraine.',
    sources: [{ text: 'l887', article: 'art. 3' }],
    note: 'Texte d’application à identifier et à intégrer après validation.',
  },
]

/** Points ouverts : visibles dans l'outil tant qu'ils ne sont pas tranchés par un juriste. */
export const OPEN_POINTS = [
  { title: 'Portée de la décision du Tribunal suprême du 12 juillet 2022', detail: 'Articles 1er, 14 et 39-1 de la loi n° 1.235 : identifier la rédaction applicable au classement des lots.', text: 'l1235' as TextId },
  { title: 'Visa ou déclaration ?', detail: 'La loi (art. 35) mentionne un visa. L’arrêté n° 2000-609 (art. 3) prévoit une déclaration sous 8 jours avec copie du bail enregistré. Préciser quand chaque formalité s’applique.', text: 'am609' as TextId },
  { title: 'Loi n° 887 : textes associés', detail: 'L’ordonnance-loi n° 669 et l’ordonnance souveraine d’application restent à consulter (dépôt, formalités, congé du bailleur).', text: 'l887' as TextId },
  { title: 'Paiements partiels', detail: 'Le texte prévoit une quittance gratuite (art. 17). La forme du reçu en cas de paiement partiel est à confirmer.', text: 'l1235' as TextId },
  { title: 'Secteur libre', detail: 'Aucune formalité administrative spécifique n’est codée. Le modèle de bail reste à valider.', text: null },
]

export const lotRegime = (lot: Lot, fallback?: Regime): Regime => lot.regime ?? fallback ?? 'libre'

export const rulesFor = (r: Regime) => RULES.filter((x) => x.regimes.includes(r))

/** Valeur effective d'un paramètre (surcharge de l'agence ou valeur par défaut). */
export const ruleValue = (rule: LegalRule, params: Record<string, number>, which: 'delay' | 'limit' = 'delay') =>
  params[`${rule.id}:${which}`] ?? (which === 'delay' ? rule.delay?.value : rule.limit?.value) ?? 0

// ── Dossier de conformité d'un bail / d'un lot ───────────────────
export type ItemState = { done: boolean; at?: string; by?: string; proof?: string }
export interface CheckItem {
  key: string
  rule: LegalRule
  label: string
  due?: string
  auto?: { ok: boolean; detail: string }
  state: ItemState
  status: 'fait' | 'a_faire' | 'retard' | 'auto_ok' | 'auto_ko'
}

const shift = (iso: string, v: number, unit: 'jours' | 'mois', sign: 1 | -1) => (unit === 'jours' ? addDays(iso, sign * v) : addMonths(iso, sign * v))

export function checklist(
  regime: Regime,
  ctx: { lot: Lot; lease?: Lease },
  params: Record<string, number>,
  states: Record<string, ItemState>,
): CheckItem[] {
  const { lot, lease } = ctx
  const out: CheckItem[] = []
  const anchor = (t: Trigger) => (t === 'vacance' ? lot.vacantSince : t === 'signature' ? lease?.start : t === 'debut' ? lease?.start : t === 'fin' ? lease?.end : t === 'sortie' ? (lease?.status === 'preavis' ? lease.end : undefined) : undefined)
  for (const rule of rulesFor(regime)) {
    if (rule.domain === 'Champ' || rule.id === 'r-visa' || rule.id === 'r-revision' || rule.id === 'r887-indexation' || rule.id === 'r887-resiliation' || rule.id === 'r-vente' || rule.id === 'r-preuve' || rule.id === 'r-conge-locataire' || rule.id === 'r-quittance') continue
    // Les formalités de vacance ne concernent que les lots libres ; celles du bail, les lots loués.
    const vacancy = rule.delay?.trigger === 'vacance'
    if (vacancy && !lot.vacantSince) continue
    if (!vacancy && !lease) continue
    if (rule.id === 'r-reprise' || rule.id === 'r-hausse') {
      if (!lease || daysBetween(TODAY, lease.end) > 400 || lease.status !== 'actif') continue
    }
    const key = `${lease?.id ?? lot.id}:${rule.id}`
    const state = states[key] ?? { done: false }
    let due: string | undefined
    if (rule.delay) {
      const a = anchor(rule.delay.trigger)
      if (a) due = shift(a, ruleValue(rule, params), rule.delay.unit, rule.delay.direction === 'apres' ? 1 : -1)
    }
    let auto: CheckItem['auto']
    if (rule.limit && lease) {
      const max = ruleValue(rule, params, 'limit')
      if (rule.limit.unit === 'mois de loyer') {
        const m = lease.deposit / lease.rent
        auto = { ok: m <= max + 1e-9, detail: `${m.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} mois de loyer (maximum ${max})` }
      } else {
        auto = { ok: lease.months === max, detail: `${lease.months / 12} ans au contrat (attendu ${max / 12} ans)` }
      }
    }
    const status: CheckItem['status'] = auto && !due ? (auto.ok ? 'auto_ok' : 'auto_ko') : state.done ? 'fait' : due && due < TODAY ? 'retard' : 'a_faire'
    out.push({ key, rule, label: rule.title, due, auto, state, status })
  }
  return out
}

/** Statuts initiaux de démonstration : les baux anciens ont leurs formalités tracées. */
export function seedStates(leases: Lease[], lots: Lot[]): Record<string, ItemState> {
  const st: Record<string, ItemState> = {}
  for (const l of leases) {
    const lot = lots.find((x) => x.id === l.lotId)
    const regime = lot?.regime ?? l.regime
    if (regime === 'libre' || !lot) continue
    const old = (l.status === 'actif' || l.status === 'preavis') && l.start < '2026-09-01'
    for (const r of rulesFor(regime)) {
      if (!old || r.id === 'r-hausse' || r.id === 'r-reprise' || r.id === 'r-depot') continue
      st[`${l.id}:${r.id}`] = { done: true, at: r.delay?.trigger === 'signature' ? addDays(l.start, 5) : l.start, by: 'Reprise LOCKimmo', proof: r.proof ? `${r.proof} (archive)` : undefined }
    }
  }
  return st
}

/** Formalités de démonstration sur des lots libres et des baux récents. */
export const DEMO_STATES: Record<string, ItemState> = {
  'mirabel-2C:r-vacance': { done: true, at: '2026-09-28', by: 'Camille Rinaldi', proof: 'Accusé de déclaration DH-2026-0412' },
}
