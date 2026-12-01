/**
 * Tâches de bail affichées dans « À faire aujourd'hui », au moment fixé par les règles de chaque bail :
 * - échéance du bail : dès l'alerte de préavis (préavis + délai d'alerte avant la fin) et jusqu'à la fin du bail ;
 * - indexation : un mois avant la date de révision, jusqu'à ce qu'elle soit appliquée et envoyée au locataire ;
 * - avis d'échéance : N jours avant chaque période, jusqu'à leur envoi ;
 * - attestation d'assurance : un mois avant son expiration, jusqu'à la demande.
 * Une tâche disparaît quand l'agent la marque traitée (ou quand l'échéance du bail est passée).
 * Les baux créés avec LocMate utilisent leurs propres règles ; les baux repris utilisent les règles par défaut du modèle (préavis 3 mois, alerte 1 mois avant).
 */
import { addDays, addMonths, generateSchedule, noticeDates, FREQ_MONTHS, type Frequency, type IndexKind } from '../domain/lease'
import type { Lease, Tenant } from '../data/types'

export type LeaseTaskKind = 'echeance' | 'indexation' | 'avis' | 'assurance'
export interface LeaseTask {
  key: string
  kind: LeaseTaskKind
  leaseId: string
  lotId: string
  tenantId: string
  /** Date de l'événement (fin du bail, révision, début de période, expiration). */
  date: string
  /** Date à partir de laquelle la tâche apparaît. */
  from: string
  late: boolean
  /** Échéance : date limite d'envoi du préavis. */
  deadline?: string
}
export type Done = Record<string, { at: string; by: string; note?: string }>

const ACTIVE = new Set(['actif'])

/** Règles du bail : celles saisies à la création, sinon les valeurs par défaut du modèle. */
export function rulesOf(l: Lease) {
  const t = l.terms
  return {
    notice: t ? Math.max(t.noticeTenantMonths, t.noticeOwnerMonths) : 3,
    lead: t?.alertLeadMonths ?? 1,
    frequency: (t?.frequency ?? 'mensuelle') as Frequency,
    index: (t ? t.indexation.kind : l.indexation === 'annuelle' ? 'IRL' : 'aucune') as IndexKind,
    floorPct: t?.indexation.floorPct,
    capPct: t?.indexation.capPct,
    refPeriod: t?.indexation.refPeriod ?? '',
    refValue: t?.indexation.refValue,
    firstRevision: t?.indexation.firstRevision ?? addMonths(l.start, 12),
    every: t?.indexation.frequencyMonths ?? 12,
  }
}

/** Prochaine révision non encore appliquée (les révisions déjà appliquées sont dans l'historique ou marquées traitées). */
export function nextRevision(l: Lease, done: Done, today: string, lookBackDays = 14, since?: string) {
  const r = rulesOf(l)
  if (r.index === 'aucune') return null
  const applied = new Set((l.terms?.indexation.history ?? []).filter((h) => h.status === 'appliquee').map((h) => h.date))
  for (let d = r.firstRevision, k = 0; d < l.end && k < 40; d = addMonths(d, r.every), k++) {
    if (applied.has(d) || done[`indexation:${l.id}:${d}`]) continue
    if (d < (since ?? addDays(today, -lookBackDays))) continue
    return d
  }
  return null
}

/** Montant appliqué à une date : loyer d'origine, puis loyers révisés à partir de leur date. */
function rentChanges(l: Lease) {
  return (l.terms?.indexation.history ?? []).filter((h) => h.status === 'appliquee').map((h) => ({ from: h.date, rent: h.newRent, note: 'Loyer indexé' }))
}
export function baseRent(l: Lease) {
  const first = (l.terms?.indexation.history ?? []).find((h) => h.status === 'appliquee')
  return first ? first.oldRent : l.rent
}

/** Prochain avis d'échéance : la période qui commence après aujourd'hui, au jour près (prorata, révision en cours de période). */
export function nextAvis(l: Lease, today: string) {
  const r = rulesOf(l)
  const lines = generateSchedule({ start: l.start, end: l.end, rent: baseRent(l), charges: l.charges, frequency: r.frequency, rentChanges: rentChanges(l), count: 200 })
  return lines.find((x) => x.parts[0].from > today) ?? null
}

/** since : révisions plus anciennes ignorées (par défaut 14 jours avant aujourd'hui ; la démo garde celles visibles au premier jour). */
export function leaseTasks(p: { leases: Lease[]; tenants: Tenant[]; done: Done; today: string; avisLeadDays: number; insuranceLeadDays?: number; since?: string }): LeaseTask[] {
  const out: LeaseTask[] = []
  const { today } = p
  for (const l of p.leases) {
    if (!ACTIVE.has(l.status)) continue
    const r = rulesOf(l)
    // Échéance du bail : de l'alerte de préavis jusqu'à la fin du bail
    const nd = noticeDates(l.end, r.notice, r.lead)
    const ek = `echeance:${l.id}:${l.end}`
    if (nd.alert <= today && today <= l.end && !p.done[ek]) out.push({ key: ek, kind: 'echeance', leaseId: l.id, lotId: l.lotId, tenantId: l.tenantId, date: l.end, from: nd.alert, deadline: nd.deadline, late: today > nd.deadline })
    // Indexation : un mois avant la date de révision, jusqu'à son application
    const rev = nextRevision(l, p.done, today, 14, p.since)
    if (rev && addMonths(rev, -1) <= today) out.push({ key: `indexation:${l.id}:${rev}`, kind: 'indexation', leaseId: l.id, lotId: l.lotId, tenantId: l.tenantId, date: rev, from: addMonths(rev, -1), late: today >= rev })
    // Avis d'échéance : N jours avant la période
    const av = nextAvis(l, today)
    if (av) {
      const due = av.parts[0].from
      const k = `avis:${l.id}:${due}`
      if (addDays(due, -p.avisLeadDays) <= today && !p.done[k]) out.push({ key: k, kind: 'avis', leaseId: l.id, lotId: l.lotId, tenantId: l.tenantId, date: due, from: addDays(due, -p.avisLeadDays), late: false })
    }
    // Attestation d'assurance : un mois avant l'expiration (ou le délai réglé dans Paramètres › Relances)
    const t = p.tenants.find((x) => x.id === l.tenantId)
    if (t?.insuranceExpiry) {
      const k = `assurance:${t.id}:${t.insuranceExpiry}`
      const from = p.insuranceLeadDays == null ? addMonths(t.insuranceExpiry, -1) : addDays(t.insuranceExpiry, -p.insuranceLeadDays)
      if (from <= today && t.insuranceExpiry >= addDays(today, -60) && !p.done[k]) out.push({ key: k, kind: 'assurance', leaseId: l.id, lotId: l.lotId, tenantId: t.id, date: t.insuranceExpiry, from, late: today > t.insuranceExpiry })
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

export const periodLabel = (f: Frequency) => ({ 1: 'mois', 3: 'trimestre', 6: 'semestre', 12: 'année' })[FREQ_MONTHS[f]] ?? 'période'
