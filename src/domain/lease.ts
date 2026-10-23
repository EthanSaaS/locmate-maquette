/**
 * Domaine « Bail » : règles, calculs et événements dérivés d'un bail, sans aucune dépendance à l'interface.
 * Toutes les valeurs (plancher d'indexation, durée, préavis, mois de dépôt, taux d'enregistrement) sont des
 * suggestions modifiables : aucune n'est une constante légale. Les points non confirmés restent « à valider ».
 */
import type { AuditEntry } from './property'

export type LeaseNature = 'habitation' | 'parking_cave' | 'bureau_commercial' | 'autre'
export const NATURE_LABEL: Record<LeaseNature, string> = { habitation: 'Habitation', parking_cave: 'Parking / cave', bureau_commercial: 'Bureau / commercial', autre: 'Autre' }
export type Renewal = 'tacite' | 'ferme' | 'autre'
export const RENEWAL_LABEL: Record<Renewal, string> = { tacite: 'Tacite reconduction', ferme: 'Ferme, non renouvelable', autre: 'Autre clause' }

export type Frequency = 'mensuelle' | 'trimestrielle' | 'semestrielle' | 'annuelle'
export const FREQ_MONTHS: Record<Frequency, number> = { mensuelle: 1, trimestrielle: 3, semestrielle: 6, annuelle: 12 }
export const FREQ_LABEL: Record<Frequency, string> = { mensuelle: 'Mensuelle', trimestrielle: 'Trimestrielle', semestrielle: 'Semestrielle', annuelle: 'Annuelle' }

export type IndexKind = 'aucune' | 'IRL' | 'ICC' | 'BT01' | 'HABITAT' | 'AUTRE' | 'PERSO'
export const INDEX_LABEL: Record<IndexKind, string> = { aucune: 'Pas d’indexation', IRL: 'IRL (révision des loyers)', ICC: 'ICC (coût de la construction)', BT01: 'BT / BT01', HABITAT: 'Indice Habitat (loi n° 1.235)', AUTRE: 'Autre indice existant', PERSO: 'Indice personnalisé' }
export type IndexMethod = 'meme_trimestre' | 'moyenne_annuelle'
export const METHOD_LABEL: Record<IndexMethod, string> = { meme_trimestre: 'Même trimestre d’une année à l’autre', moyenne_annuelle: 'Moyenne annuelle (si le bail le prévoit)' }

export type IndexationStatus = 'prevue' | 'a_verifier' | 'validee' | 'appliquee' | 'reportee' | 'non_appliquee'
export interface IndexationEvent {
  date: string
  status: IndexationStatus
  oldRent: number
  newRent: number
  indexValue?: number
  reason?: string
  by?: string
}
export interface IndexationRule {
  kind: IndexKind
  method: IndexMethod
  /** Ex. « T2 2026 » : trimestre de référence inscrit au bail. */
  refPeriod: string
  /** Valeur de l'indice de référence, saisie et vérifiée (aucune valeur inventée). */
  refValue?: number
  customName?: string
  /** Plancher contractuel en % (ex. 3) : optionnel, jamais imposé. */
  floorPct?: number
  capPct?: number
  firstRevision: string
  frequencyMonths: number
  history: IndexationEvent[]
}

export type DepositStatus = 'a_appeler' | 'partiel' | 'recu' | 'ajustement_du' | 'reporte' | 'non_applique' | 'restitue' | 'retenue'
export interface DepositRule {
  months: number
  base: 'loyer' | 'loyer_charges'
  holder: 'agence' | 'proprietaire' | 'autre'
  readjust: boolean
}
export interface DepositAdjustment {
  date: string
  label: string
  target: number
  held: number
  toCall: number
  status: DepositStatus
  reason?: string
  by: string
}

export interface ExtraLine {
  id: string
  label: string
  amount: number
  date: string
  imputation: 'locataire' | 'proprietaire'
  justification: string
}

/** Une partie d'échéance : sous-période au jour près, avec son montant. */
export interface SchedulePart {
  from: string
  to: string
  days: number
  rent: number
  charges: number
  note: string
}
export type ScheduleStatus = 'prevision' | 'validee' | 'emise' | 'partiel' | 'payee' | 'retard' | 'annulee'
export interface ScheduleLine {
  periodStart: string
  periodEnd: string
  periodDays: number
  frequency: Frequency
  parts: SchedulePart[]
  extras: ExtraLine[]
  rent: number
  charges: number
  total: number
  prorata: boolean
  status: ScheduleStatus
}

export type AlertKind = 'indexation' | 'preavis_decision' | 'fin_bail' | 'renouvellement' | 'assurance' | 'carte_sejour' | 'frequence' | 'habitat' | 'compliance'
export interface LeaseAlert {
  id: string
  date: string
  kind: AlertKind
  label: string
  detail: string
}

export interface LeaseTerms {
  nature: LeaseNature
  renewal: Renewal
  noticeTenantMonths: number
  noticeOwnerMonths: number
  /** Délai d'alerte avant la date limite d'envoi du préavis (1 mois par défaut → M-4 pour un préavis de 3 mois). */
  alertLeadMonths: number
  frequency: Frequency
  frequencyChanges: { from: string; frequency: Frequency }[]
  extraLines: ExtraLine[]
  indexation: IndexationRule
  deposit: DepositRule
  depositHistory: DepositAdjustment[]
  fees: { locationRate: number; redaction: number; vatRate: number; registrationRate: number | null; registrationValidated: boolean; stamps: number }
  parties: { ownerIds: string[]; coTenants: { name: string; email?: string }[]; guarantors: { name: string; kind: 'garant' | 'caution' | 'representant'; email?: string }[] }
  docs: { kind: string; name: string; expiry?: string }[]
  insuranceExpiry?: string
  residenceCardExpiry?: string
  habitat?: { model: boolean; visaNumber?: string; visaDate?: string; copies?: number }
  replacesLeaseId?: string
  deferred?: boolean
  schedule: ScheduleLine[]
  alerts: LeaseAlert[]
  audit: AuditEntry[]
  version: number
  validatedBy?: string
  validatedAt?: string
}

// ── Dates (chaînes ISO, calcul en UTC pour éviter les décalages d'heure d'été) ──
const D = (s: string) => new Date(s + 'T00:00:00Z')
const iso = (d: Date) => d.toISOString().slice(0, 10)
export const addDays = (s: string, n: number) => {
  const d = D(s)
  d.setUTCDate(d.getUTCDate() + n)
  return iso(d)
}
export const addMonths = (s: string, n: number) => {
  const d = D(s)
  const day = d.getUTCDate()
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() + n)
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  d.setUTCDate(Math.min(day, last))
  return iso(d)
}
/** Nombre de jours, bornes incluses. */
export const daysIncl = (a: string, b: string) => Math.round((D(b).getTime() - D(a).getTime()) / 86400000) + 1
const r2 = (n: number) => Math.round(n * 100) / 100

/** Période civile contenant une date : mois, trimestre, semestre ou année. */
export function periodBounds(date: string, f: Frequency) {
  const d = D(date)
  const y = d.getUTCFullYear()
  const m = d.getUTCMonth()
  const len = FREQ_MONTHS[f]
  const startM = Math.floor(m / len) * len
  const start = iso(new Date(Date.UTC(y, startM, 1)))
  const end = iso(new Date(Date.UTC(y, startM + len, 0)))
  return { start, end }
}

export interface ScheduleInput {
  start: string
  end: string
  /** Montants mensuels de référence */
  rent: number
  charges: number
  frequency: Frequency
  frequencyChanges?: { from: string; frequency: Frequency }[]
  /** Changements de loyer en cours de bail (révision) : peuvent tomber au milieu d'une période. */
  rentChanges?: { from: string; rent: number; charges?: number; note?: string }[]
  extraLines?: ExtraLine[]
  count?: number
}

/**
 * Échéancier au jour près : chaque période civile est découpée aux dates de changement
 * (entrée dans les lieux, révision, changement de fréquence, fin de bail). Jamais d'arrondi au début du trimestre.
 */
export function generateSchedule(i: ScheduleInput): ScheduleLine[] {
  const out: ScheduleLine[] = []
  const fc = [...(i.frequencyChanges ?? [])].sort((a, b) => a.from.localeCompare(b.from))
  const rc = [...(i.rentChanges ?? [])].sort((a, b) => a.from.localeCompare(b.from))
  const freqAt = (d: string) => fc.filter((x) => x.from <= d).pop()?.frequency ?? i.frequency
  const amountsAt = (d: string) => {
    const c = rc.filter((x) => x.from <= d).pop()
    return { rent: c?.rent ?? i.rent, charges: c?.charges ?? i.charges, note: c?.note }
  }
  let cur = i.start
  const max = i.count ?? 400
  while (cur <= i.end && out.length < max) {
    const f = freqAt(cur)
    const pb = periodBounds(cur, f)
    const nextFreq = fc.find((x) => x.from > cur)?.from
    let periodEnd = pb.end < i.end ? pb.end : i.end
    if (nextFreq && addDays(nextFreq, -1) < periodEnd) periodEnd = addDays(nextFreq, -1)
    const periodDays = daysIncl(pb.start, pb.end)
    const cuts = rc.map((x) => x.from).filter((d) => d > cur && d <= periodEnd)
    const bounds = [cur, ...cuts]
    const parts: SchedulePart[] = bounds.map((from, k) => {
      const to = k < bounds.length - 1 ? addDays(bounds[k + 1], -1) : periodEnd
      const a = amountsAt(from)
      const days = daysIncl(from, to)
      const k2 = (FREQ_MONTHS[f] * days) / periodDays
      return { from, to, days, rent: r2(a.rent * k2), charges: r2(a.charges * k2), note: a.note ?? '' }
    })
    const extras = (i.extraLines ?? []).filter((x) => x.date >= cur && x.date <= periodEnd && x.imputation === 'locataire')
    const rent = r2(parts.reduce((s, p) => s + p.rent, 0))
    const charges = r2(parts.reduce((s, p) => s + p.charges, 0))
    out.push({ periodStart: pb.start, periodEnd: pb.end, periodDays, frequency: f, parts, extras, rent, charges, total: r2(rent + charges + extras.reduce((s, x) => s + x.amount, 0)), prorata: cur !== pb.start || periodEnd !== pb.end, status: 'prevision' })
    cur = addDays(periodEnd, 1)
  }
  return out
}

export interface RevisionInput {
  rent: number
  refIndex?: number
  newIndex?: number
  /** Méthode « moyenne annuelle » : les 4 valeurs de chaque année */
  refValues?: number[]
  newValues?: number[]
  method: IndexMethod
  floorPct?: number
  capPct?: number
}
/**
 * Révision : loyer révisé brut = loyer de référence × indice nouveau / indice de référence.
 * Plancher contractuel (si inscrit au bail) : on retient le maximum entre la variation et le plancher.
 * Indice en baisse sans plancher : résultat affiché, validation humaine demandée (jamais neutralisé automatiquement).
 */
export function reviseRent(i: RevisionInput) {
  const avg = (xs?: number[]) => (xs && xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : undefined)
  const ref = i.method === 'moyenne_annuelle' ? avg(i.refValues) ?? i.refIndex : i.refIndex
  const now = i.method === 'moyenne_annuelle' ? avg(i.newValues) ?? i.newIndex : i.newIndex
  if (!ref || !now) return { ok: false as const, reason: 'Indices de référence et nouvel indice à saisir (valeurs vérifiées)' }
  const variation = now / ref - 1
  const raw = r2(i.rent * (now / ref))
  let applied = variation
  let floorApplied = false
  let capApplied = false
  if (i.floorPct !== undefined && i.floorPct !== null && applied < i.floorPct / 100) {
    applied = i.floorPct / 100
    floorApplied = true
  }
  if (i.capPct !== undefined && i.capPct !== null && applied > i.capPct / 100) {
    applied = i.capPct / 100
    capApplied = true
  }
  const newRent = r2(i.rent * (1 + applied))
  const decrease = variation < 0 && !floorApplied
  return {
    ok: true as const,
    ref: r2(ref * 1000) / 1000,
    now: r2(now * 1000) / 1000,
    variation,
    raw,
    applied,
    newRent,
    floorApplied,
    capApplied,
    needsValidation: decrease,
    explain: [
      `Loyer de référence ${r2(i.rent)} × ${r2(now * 1000) / 1000} / ${r2(ref * 1000) / 1000} = ${raw} (variation ${(variation * 100).toFixed(2).replace('.', ',')} %)`,
      ...(floorApplied ? [`Plancher contractuel de ${String(i.floorPct).replace('.', ',')} % retenu car supérieur à la variation de l’indice`] : []),
      ...(capApplied ? [`Plafond contractuel de ${String(i.capPct).replace('.', ',')} % appliqué`] : []),
      ...(decrease ? ['Indice en baisse et pas de plancher au bail : résultat à valider par l’agence avant application'] : []),
      `Loyer révisé retenu : ${newRent}`,
    ],
  }
}

/** Cible du dépôt = nombre de mois contractuel × (loyer + charges retenues par le contrat). */
export const depositTarget = (r: DepositRule, rent: number, charges: number) => r2(r.months * (r.base === 'loyer' ? rent : rent + charges))
/** Complément à appeler = cible nouvelle − dépôt déjà comptabilisé (négatif : trop-perçu, à traiter). */
export const depositTopUp = (target: number, held: number) => r2(target - held)

/** Date limite d'envoi du préavis et alerte de décision en amont (par défaut un mois avant). */
export function noticeDates(end: string, noticeMonths: number, leadMonths = 1) {
  const deadline = addMonths(end, -noticeMonths)
  return { deadline, alert: addMonths(deadline, -leadMonths) }
}

/** Aide au calcul de l'enregistrement : base annuelle loyer + charges × taux paramétré (taux à valider). */
export const registrationAid = (rent: number, charges: number, ratePct: number | null) => (ratePct === null ? null : r2((rent + charges) * 12 * (ratePct / 100)))

/** Planificateur d'alertes : événements futurs calculés depuis le bail, sans aucune action juridique automatique. */
export function scheduleAlerts(l: { start: string; end: string; regime: string; terms: Pick<LeaseTerms, 'indexation' | 'noticeTenantMonths' | 'noticeOwnerMonths' | 'alertLeadMonths' | 'renewal' | 'insuranceExpiry' | 'residenceCardExpiry' | 'frequencyChanges' | 'frequency'> }): LeaseAlert[] {
  const t = l.terms
  const out: LeaseAlert[] = []
  let n = 0
  const add = (date: string, kind: AlertKind, label: string, detail: string) => out.push({ id: `al${++n}`, date, kind, label, detail })
  if (t.indexation.kind !== 'aucune') {
    for (let d = t.indexation.firstRevision, k = 0; d <= l.end && k < 12; d = addMonths(d, t.indexation.frequencyMonths), k++)
      add(addMonths(d, -1), 'indexation', k === 0 ? 'Première indexation à préparer' : 'Révision du loyer à préparer', `Révision au ${d} · ${INDEX_LABEL[t.indexation.kind]}${t.indexation.floorPct !== undefined ? ` · plancher ${t.indexation.floorPct} %` : ''}`)
  }
  const notice = Math.max(t.noticeOwnerMonths, t.noticeTenantMonths)
  const nd = noticeDates(l.end, notice, t.alertLeadMonths)
  add(nd.alert, 'preavis_decision', 'Décision sur le préavis', `Date limite d’envoi du préavis le ${nd.deadline} (préavis de ${notice} mois)`)
  add(l.end, 'fin_bail', 'Fin du bail', `Fin théorique le ${l.end}`)
  if (t.renewal === 'tacite') add(addMonths(l.end, -t.alertLeadMonths - notice), 'renouvellement', 'Renouvellement à anticiper', 'Reconduction tacite à défaut de préavis')
  if (t.insuranceExpiry) add(addMonths(t.insuranceExpiry, -1), 'assurance', 'Attestation d’assurance à renouveler', `Expire le ${t.insuranceExpiry}`)
  if (t.residenceCardExpiry) add(addMonths(t.residenceCardExpiry, -2), 'carte_sejour', 'Carte de séjour du locataire à suivre', `Expire le ${t.residenceCardExpiry}`)
  t.frequencyChanges.forEach((c) => add(addMonths(c.from, -1), 'frequence', `Passage à une fréquence ${FREQ_LABEL[c.frequency].toLowerCase()}`, `À partir du ${c.from} (paiement ${t.frequency === 'annuelle' ? 'annuel temporaire' : FREQ_LABEL[t.frequency].toLowerCase()} jusque-là)`))
  if (l.regime === 'protege') add(l.start, 'habitat', 'Démarches Direction de l’Habitat', 'Modèle et visa du bail, exemplaires : rappel, aucune démarche envoyée automatiquement')
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

/** Valeurs par défaut suggérées selon le régime et la nature : jamais des obligations. */
export function suggestedTerms(regime: string, nature: LeaseNature, start: string) {
  const protectedish = regime === 'protege' || regime === 'loi887'
  const commercial = nature === 'bureau_commercial'
  return {
    months: protectedish ? 72 : 36,
    renewal: 'tacite' as Renewal,
    noticeMonths: 3,
    depositMonths: 3,
    depositBase: 'loyer_charges' as const,
    // Secteur protégé : pas d'ICC du secteur libre par défaut ; bureaux/commerces : aucune règle habitation reprise
    indexKind: (regime === 'protege' ? 'HABITAT' : commercial || regime === 'autre' || regime === 'a_confirmer' ? 'aucune' : 'ICC') as IndexKind,
    floorPct: regime === 'libre' && !commercial ? 3 : undefined,
    firstRevision: addMonths(start, 12),
    registrationRate: nature === 'habitation' && regime === 'libre' ? 1 : null,
  }
}
