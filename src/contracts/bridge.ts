/**
 * Raccord du contrat secteur libre avec le reste de LocMate : échéancier, alertes, dépôt et indexation
 * (domain/lease), pour que le bail généré alimente Finances, Échéances et la fiche du bien comme les autres.
 */
import { generateSchedule, scheduleAlerts, type Frequency, type LeaseTerms } from '../domain/lease'
import { PERIODS_PER_YEAR, designation, type ContractParams, type LibreLease } from './libre'

const FREQ: Record<LibreLease['loyer']['periodicite'], Frequency> = { mois: 'mensuelle', trimestre: 'trimestrielle', annee: 'annuelle' }

/** Loyer et charges mensuels de référence (le contrat exprime un loyer annuel et des charges par période). */
export function monthly(l: LibreLease) {
  const rent = Math.round((l.loyer.annuel / 12) * 100) / 100
  const charges = l.loyer.mode === 'hors_charges' ? Math.round(((l.charges.parPeriode * PERIODS_PER_YEAR[l.loyer.periodicite]) / 12) * 100) / 100 : 0
  return { rent, charges }
}

/** Durée en mois (arrondie) entre début et fin inclus. */
export function monthsBetween(start: string, end: string) {
  const a = new Date(`${start}T12:00:00Z`)
  const b = new Date(`${end}T12:00:00Z`)
  b.setUTCDate(b.getUTCDate() + 1)
  return Math.max(1, Math.round((b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth()) + (b.getUTCDate() - a.getUTCDate()) / 30))
}

export function termsFromContract(l: LibreLease, p: ContractParams, opts: { by: string; ownerIds: string[]; insuranceExpiry?: string; locationRate?: number; replacesLeaseId?: string }): LeaseTerms {
  const { rent, charges } = monthly(l)
  const frequency = FREQ[l.loyer.periodicite]
  const indexation: LeaseTerms['indexation'] = {
    kind: l.indexation.indice || 'aucune',
    method: 'meme_trimestre',
    refPeriod: l.indexation.trimestre && l.indexation.annee ? `T${l.indexation.trimestre} ${l.indexation.annee}` : '',
    refValue: l.indexation.valeur || undefined,
    floorPct: l.indexation.plancher ? p.plancherPct : undefined,
    firstRevision: l.indexation.premiere,
    frequencyMonths: 12,
    history: [],
  }
  const base = { indexation, noticeTenantMonths: 3, noticeOwnerMonths: 3, alertLeadMonths: 1, renewal: 'tacite' as const, insuranceExpiry: opts.insuranceExpiry, frequencyChanges: [], frequency }
  return {
    nature: 'habitation',
    ...base,
    extraLines: [],
    deposit: { months: p.depotMois, base: 'loyer_charges', holder: l.depot.destinataire === 'agence' ? 'agence' : 'proprietaire', readjust: true },
    depositHistory: [],
    fees: { locationRate: opts.locationRate ?? 10, redaction: 0, vatRate: 20, registrationRate: null, registrationValidated: false, stamps: 0 },
    parties: { ownerIds: opts.ownerIds, coTenants: l.preneurs.slice(1).map((t) => ({ name: designation(t), email: t.email })), guarantors: [] },
    docs: [],
    replacesLeaseId: opts.replacesLeaseId,
    schedule: generateSchedule({ start: l.debut, end: l.fin, rent, charges, frequency, count: 12 }),
    alerts: scheduleAlerts({ start: l.debut, end: l.fin, regime: 'libre', terms: base }),
    audit: [{ at: new Date().toISOString(), by: opts.by, action: `Contrat généré depuis le modèle ${l.templateId}` }],
    version: 0,
    validatedBy: opts.by,
    validatedAt: new Date().toISOString(),
  }
}
