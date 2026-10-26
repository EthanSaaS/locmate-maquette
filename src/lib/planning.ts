/**
 * Planning global : les rendez-vous saisis, plus tout ce qui a déjà une date dans LocMate
 * (interventions des artisans, tâches, échéances de bail, dates limites). Une seule source,
 * utilisée par le planning du bureau, l'application de l'agence et l'application du locataire.
 */
import { useMemo } from 'react'
import { TODAY, addDays } from '../data/seed'
import { APPOINTMENT_TYPE, type Appointment } from '../data/appointments'
import { absenceOf, responsibleFor } from './team'
import { useStore, useCan } from '../store/store'
import { useLeaseTasks } from '../ui/LeaseTasks'
import { useDepositsToSettle } from '../ui/Deposit'

export type PlanKind = 'visite' | 'edl' | 'rdv' | 'intervention' | 'tache' | 'echeance' | 'limite'
export interface PlanEvent {
  id: string
  kind: PlanKind
  title: string
  sub: string
  date: string
  /** Heure de début (HH:MM) ; absente = toute la journée. */
  start?: string
  end?: string
  assigneeId?: string
  /** Remplaçant pendant une absence du responsable. */
  replacedBy?: string
  lotId?: string
  tenantId?: string
  ticketId?: string
  appointmentId?: string
  taskId?: string
  link?: string
  done?: boolean
}

export const KIND_META: Record<PlanKind, { label: string; dot: string; bg: string; text: string; border: string }> = {
  intervention: { label: 'Intervention', dot: 'bg-[#9a5a00]', bg: 'bg-[#fff4e0]', text: 'text-[#9a5a00]', border: 'border-l-[#9a5a00]' },
  visite: { label: 'Visite', dot: 'bg-[#6d3fd8]', bg: 'bg-[#efe9ff]', text: 'text-[#6d3fd8]', border: 'border-l-[#6d3fd8]' },
  rdv: { label: 'Rendez-vous', dot: 'bg-[#6d3fd8]', bg: 'bg-[#efe9ff]', text: 'text-[#6d3fd8]', border: 'border-l-[#6d3fd8]' },
  edl: { label: 'État des lieux', dot: 'bg-[#0a4fe0]', bg: 'bg-[#e8f0ff]', text: 'text-[#0a4fe0]', border: 'border-l-[#0a4fe0]' },
  tache: { label: 'Tâche', dot: 'bg-[#3a4356]', bg: 'bg-[#eef1f6]', text: 'text-[#3a4356]', border: 'border-l-[#3a4356]' },
  echeance: { label: 'Échéance de bail', dot: 'bg-[#0f7a4a]', bg: 'bg-[#e4f6ec]', text: 'text-[#0f7a4a]', border: 'border-l-[#0f7a4a]' },
  limite: { label: 'Date limite', dot: 'bg-[#b42318]', bg: 'bg-[#fde8e8]', text: 'text-[#b42318]', border: 'border-l-[#b42318]' },
}

export const addMinutes = (hhmm: string, min: number) => {
  const [h, m] = hhmm.split(':').map(Number)
  const t = h * 60 + m + min
  return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}
export const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}
/** Lundi de la semaine d'une date. */
export function mondayOf(iso: string) {
  const d = new Date(iso + 'T12:00:00')
  const wd = (d.getDay() + 6) % 7
  return addDays(iso, -wd)
}
export const dayLabel = (iso: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric' }) => new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', opts)

const LEASE_TASK_TITLE = { avis: 'Avis d’échéance à envoyer', indexation: 'Indexation à appliquer', echeance: 'Bail à échéance · décision', assurance: 'Attestation d’assurance à demander' } as const

export function usePlanEvents(): PlanEvent[] {
  const appointments = useStore((s) => s.appointments)
  const tickets = useStore((s) => s.tickets)
  const tasks = useStore((s) => s.tasks)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const providers = useStore((s) => s.providers)
  const invoices = useStore((s) => s.invoices)
  const tenants = useStore((s) => s.tenants)
  const lotManager = useStore((s) => s.lotManager)
  const buildingManager = useStore((s) => s.buildingManager)
  const buildingBackup = useStore((s) => s.buildingBackup)
  const absences = useStore((s) => s.absences)
  const canIncidents = useCan('incident_management')
  const leaseTasks = useLeaseTasks()
  const deposits = useDepositsToSettle()
  return useMemo(() => {
    const team = { lots, lotManager, buildingManager, buildingBackup, absences }
    const place = (lotId?: string) => {
      const l = lots.find((x) => x.id === lotId)
      return l ? `${buildings.find((b) => b.id === l.buildingId)?.name ?? ''} · ${l.number}` : ''
    }
    const withReplacement = (e: PlanEvent): PlanEvent => {
      const abs = e.assigneeId ? absenceOf(team, e.assigneeId, e.date) : undefined
      return abs ? { ...e, replacedBy: abs.replacementId } : e
    }
    const out: PlanEvent[] = []
    for (const a of appointments as Appointment[]) {
      if (a.status === 'annule') continue
      out.push({ id: a.id, kind: a.type === 'autre' ? 'rdv' : a.type, title: a.title, sub: [place(a.lotId), a.withName].filter(Boolean).join(' · ') || APPOINTMENT_TYPE[a.type], date: a.date, start: a.start, end: a.end, assigneeId: a.assigneeId, lotId: a.lotId, tenantId: a.tenantId, appointmentId: a.id, done: a.status === 'fait' })
    }
    if (canIncidents)
      for (const t of tickets) {
        if (!t.intervention || t.stage === 'termine') continue
        const pv = providers.find((p) => p.id === t.intervention!.providerId)
        out.push({ id: `iv-${t.id}`, kind: 'intervention', title: `${pv?.company ?? 'Artisan'} · ${t.title}`, sub: place(t.lotId), date: t.intervention.date, start: t.intervention.time, end: addMinutes(t.intervention.time, 60), assigneeId: t.assigneeId ?? responsibleFor(team, t.lotId, t.intervention.date).memberId, lotId: t.lotId, tenantId: lots.find((l) => l.id === t.lotId)?.tenantId ?? undefined, ticketId: t.id, link: `/interventions?id=${t.id}`, done: t.stage === 'resolu' })
      }
    for (const t of tasks) {
      if (t.done) continue
      out.push({ id: `tk-${t.id}`, kind: 'tache', title: t.title, sub: t.due < TODAY ? 'Tâche en retard' : 'Tâche', date: t.due < TODAY ? TODAY : t.due, assigneeId: t.assigneeId, taskId: t.id, link: t.link })
    }
    // Échéances de bail : regroupées par type et par jour (une ligne « 97 avis » plutôt que 97 lignes)
    const groups = new Map<string, { kind: keyof typeof LEASE_TASK_TITLE; date: string; n: number; lotId: string }>()
    for (const t of leaseTasks) {
      const date = t.from < TODAY ? TODAY : t.from
      const k = `${t.kind}:${date}`
      const g = groups.get(k)
      if (g) g.n++
      else groups.set(k, { kind: t.kind, date, n: 1, lotId: t.lotId })
    }
    for (const [k, g] of groups) out.push({ id: `bl-${k}`, kind: 'echeance', title: g.n > 1 ? `${g.n} × ${LEASE_TASK_TITLE[g.kind].toLowerCase()}` : LEASE_TASK_TITLE[g.kind], sub: g.n > 1 ? 'Échéances de bail' : place(g.lotId), date: g.date, lotId: g.n > 1 ? undefined : g.lotId, link: '/' })
    for (const { lease, settlement } of deposits) {
      const deadline = settlement?.deadline ?? addDays(lease.end, 60)
      const ten = tenants.find((t) => t.id === lease.tenantId)
      out.push({ id: `dg-${lease.id}`, kind: 'limite', title: 'Restitution du dépôt de garantie', sub: `${place(lease.lotId)}${ten ? ` · ${ten.firstName} ${ten.lastName}` : ''}`, date: deadline, lotId: lease.lotId, link: '/argent?vue=loyers&sous=depots' })
    }
    for (const i of invoices) {
      if (i.status !== 'a_payer' || !i.due) continue
      out.push({ id: `fa-${i.id}`, kind: 'limite', title: `Facture ${i.supplier} à payer`, sub: place(i.lotId), date: i.due, lotId: i.lotId, link: '/argent?vue=operations' })
    }
    return out.map(withReplacement).sort((a, b) => a.date.localeCompare(b.date) || (a.start ?? '').localeCompare(b.start ?? ''))
  }, [appointments, tickets, tasks, lots, buildings, providers, invoices, tenants, lotManager, buildingManager, buildingBackup, absences, canIncidents, leaseTasks, deposits])
}

/** Ce qui attend une date : interventions sans rendez-vous, états des lieux de sortie à fixer. */
export interface ToPlan {
  id: string
  kind: 'intervention' | 'edl'
  title: string
  sub: string
  lotId: string
  ticketId?: string
  ready: boolean
}
export function useToPlan(): ToPlan[] {
  const tickets = useStore((s) => s.tickets)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const leases = useStore((s) => s.leases)
  const tenants = useStore((s) => s.tenants)
  const appointments = useStore((s) => s.appointments)
  const canIncidents = useCan('incident_management')
  return useMemo(() => {
    const place = (lotId: string) => {
      const l = lots.find((x) => x.id === lotId)
      return l ? `${buildings.find((b) => b.id === l.buildingId)?.name ?? ''} · ${l.number}` : ''
    }
    const out: ToPlan[] = []
    if (canIncidents)
      for (const t of tickets) {
        if (t.intervention || t.stage === 'termine' || t.stage === 'resolu' || t.stage === 'nouveau') continue
        const slots = t.tenantSlots?.length ?? 0
        out.push({ id: `tp-${t.id}`, kind: 'intervention', title: t.title, sub: `${place(t.lotId)} · ${slots ? `locataire disponible sur ${slots} créneau${slots > 1 ? 'x' : ''}` : 'disponibilités du locataire à recevoir'}`, lotId: t.lotId, ticketId: t.id, ready: slots > 0 })
      }
    for (const l of leases) {
      if (l.status !== 'preavis') continue
      if (appointments.some((a) => a.type === 'edl' && a.lotId === l.lotId && a.status !== 'annule')) continue
      const ten = tenants.find((t) => t.id === l.tenantId)
      out.push({ id: `tp-edl-${l.id}`, kind: 'edl', title: 'État des lieux de sortie', sub: `${place(l.lotId)}${ten ? ` · ${ten.firstName} ${ten.lastName}` : ''} · départ le ${new Date(l.end + 'T12:00:00').toLocaleDateString('fr-FR')}`, lotId: l.lotId, ready: true })
    }
    return out
  }, [tickets, lots, buildings, leases, tenants, appointments, canIncidents])
}
