import { motion } from 'motion/react'
import { AlertTriangle, ArrowRight, Building2, CalendarClock, Check, ChevronDown, Inbox, ListChecks, MessageCircle, Play, Plus, Repeat, Sparkles, UserMinus, Wallet, Wrench, X } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { PERIOD, TODAY, addDays, daysBetween } from '../data/seed'
import { ROLES } from '../data/team'
import { dueOf, statusOf } from '../lib/finance'
import { eur, fmtDate } from '../lib/format'
import { absenceOf, principalOf, responsibleFor } from '../lib/team'
import { usePlanEvents } from '../lib/planning'
import { useCan, useMe, useStore, type InboxStatus, type Task } from '../store/store'
import { Avatar, Button, Dialog, Field, Input, Pills, Select, Status, cn } from '../ui/kit'
import { Page, PageHead } from '../ui/Shell'

/**
 * Espace Équipe (offre Connecter), pensé pour 2 à 5 collaborateurs :
 * « Chaque bien, chaque tâche et chaque demande ont un responsable. »
 * L'attribution d'un portefeuille est une responsabilité opérationnelle, pas un droit d'accès.
 */
type Tab = 'espace' | 'boite' | 'equipe' | 'portefeuilles' | 'regles'
const short = (d: string) => fmtDate(d).replace(' 2026', '')

/** Accès commun aux données d'organisation de l'équipe. */
function useTeam() {
  const s = useStore()
  const teamState = { lots: s.lots, buildingManager: s.buildingManager, buildingBackup: s.buildingBackup, lotManager: s.lotManager, absences: s.absences }
  const owner = (ticket: { lotId: string; assigneeId?: string }) => ticket.assigneeId ?? responsibleFor(teamState, ticket.lotId, TODAY).memberId
  const place = (lotId: string) => {
    const l = s.lots.find((x) => x.id === lotId)
    return `${s.buildings.find((b) => b.id === l?.buildingId)?.name ?? ''} · ${l?.number ?? ''}`
  }
  const lotsOf = (memberId: string) => s.lots.filter((l) => principalOf(teamState, l.id) === memberId)
  return { ...s, teamState, owner, place, lotsOf }
}

export default function Pilotage() {
  const me = useMe()
  const nav = useNavigate()
  const [tab, setTab] = useState<Tab>('equipe')
  const [absence, setAbsence] = useState(false)
  const [viewing, setViewing] = useState(me.id)
  const [adding, setAdding] = useState(false)
  const inboxCount = useInbox().filter((i) => i.status === 'a_traiter').length
  return (
    <Page>
      <PageHead
        title="Équipe"
        subtitle="Qui gère quoi, les absences et les remplacements."
        right={
          <div className="flex gap-2">
            <Button onClick={() => nav('/planning?vue=equipe')}>Planning de l’équipe</Button>
            <Button onClick={() => setAbsence(true)}>Déclarer une absence</Button>
            <Button variant="brand" onClick={() => setAdding(true)}>
              + Nouvelle tâche
            </Button>
          </div>
        }
      />
      <div className="-mt-4 mb-6">
        <Pills
          value={tab}
          onChange={setTab}
          items={[
            { value: 'equipe', label: 'Portefeuilles' },
            { value: 'espace', label: 'Tâches' },
            { value: 'boite', label: 'Boîte commune', count: inboxCount },
            { value: 'portefeuilles', label: 'Biens attribués' },
            { value: 'regles', label: 'Règles' },
          ]}
        />
      </div>
      {tab === 'espace' && <Workspace memberId={viewing} onMember={setViewing} />}
      {tab === 'boite' && <SharedInbox />}
      {tab === 'equipe' && <Overview onMember={(id) => (setViewing(id), setTab('espace'))} />}
      {tab === 'portefeuilles' && <Portfolios />}
      {tab === 'regles' && <Rules />}
      <TaskDialog open={adding} onClose={() => setAdding(false)} />
      <AbsenceDialog open={absence} onClose={() => setAbsence(false)} />
    </Page>
  )
}

// ═════════════════════════════════════════════════════════════════
// Mon espace de travail
// ═════════════════════════════════════════════════════════════════
type Item = { id: string; kind: 'tache' | 'incident' | 'relance' | 'rdv' | 'echeance' | 'prospect'; title: string; sub: string; date: string; to?: string; task?: Task }
const KIND: Record<Item['kind'], { label: string; icon: ReactNode; cls: string }> = {
  tache: { label: 'Tâche', icon: <ListChecks size={14} />, cls: 'bg-frost text-brand' },
  incident: { label: 'Incident', icon: <Wrench size={14} />, cls: 'bg-warn-bg text-warn' },
  relance: { label: 'Relance', icon: <Wallet size={14} />, cls: 'bg-crit-bg text-crit' },
  rdv: { label: 'Rendez-vous', icon: <CalendarClock size={14} />, cls: 'bg-[#f3efff] text-[#7c3aed]' },
  echeance: { label: 'Échéance', icon: <CalendarClock size={14} />, cls: 'bg-mist text-body' },
  prospect: { label: 'Prospect', icon: <Sparkles size={14} />, cls: 'bg-[#f3efff] text-[#7c3aed]' },
}

function useWorkItems(memberId: string) {
  const t = useTeam()
  const canGrowth = useCan('growth_crm')
  return useMemo(() => {
    const items: Item[] = []
    const myLots = new Set(t.lotsOf(memberId).map((l) => l.id))
    t.tasks.filter((x) => !x.done && x.assigneeId === memberId).forEach((x) => items.push({ id: x.id, kind: 'tache', title: x.title, sub: `${x.started ? 'En cours' : 'À faire'}${x.priority === 'haute' ? ' · prioritaire' : ''}`, date: x.due, to: x.link, task: x }))
    t.tickets.filter((x) => x.stage !== 'termine' && t.owner(x) === memberId).forEach((x) => items.push({ id: x.id, kind: 'incident', title: x.title, sub: `${t.place(x.lotId)} · ${x.stage === 'nouveau' ? 'à prendre en charge' : x.stage === 'validation' ? 'validation du propriétaire attendue' : 'en cours'}`, date: x.stage === 'nouveau' ? (daysBetween(x.reported, TODAY) > 1 ? x.reported : TODAY) : addDays(TODAY, 3), to: `/interventions?id=${x.id}` }))
    t.echeances.filter((e) => e.period === PERIOD && myLots.has(e.lotId) && (statusOf(e) === 'retard' || statusOf(e) === 'partiel') && dueOf(e) > 0 && !t.relances.some((r) => r.tenantId === e.tenantId && r.date >= addDays(TODAY, -10))).forEach((e) => items.push({ id: e.id, kind: 'relance', title: `Relancer un loyer · reste ${eur(dueOf(e))}`, sub: t.place(e.lotId), date: addDays(e.due, 10), to: `/biens/${e.lotId}` }))
    t.leases.filter((l) => l.status === 'actif' && myLots.has(l.lotId) && daysBetween(TODAY, l.end) >= 0 && daysBetween(TODAY, l.end) <= 90).forEach((l) => items.push({ id: l.id, kind: 'echeance', title: `Fin de bail le ${short(l.end)}`, sub: `${t.place(l.lotId)} · renouvellement ou relocation à préparer`, date: addDays(l.end, -60), to: `/biens/${l.lotId}` }))
    t.appointments.filter((a) => a.status === 'prevu' && a.assigneeId === memberId && a.date >= TODAY && a.date <= addDays(TODAY, 14)).forEach((a) => items.push({ id: a.id, kind: 'rdv', title: `${a.title} · ${a.start.replace(':', ' h ')}`, sub: [a.lotId ? t.place(a.lotId) : '', a.withName].filter(Boolean).join(' · '), date: a.date, to: '/planning' }))
    if (canGrowth)
      t.prospects.filter((p) => p.assigneeId === memberId && p.stage !== 'perdu' && p.nextAction).forEach((p) => items.push({ id: p.id, kind: p.nextAction!.kind === 'rdv' ? 'rdv' : 'prospect', title: `${p.nextAction!.label}`, sub: p.name, date: p.nextAction!.date, to: `/growth?p=${p.id}` }))
    return items.sort((a, b) => a.date.localeCompare(b.date))
  }, [t.tasks, t.tickets, t.echeances, t.leases, t.prospects, t.relances, t.lotManager, t.buildingManager, t.absences, t.appointments, memberId, canGrowth])
}

function Workspace({ memberId, onMember }: { memberId: string; onMember: (id: string) => void }) {
  const nav = useNavigate()
  const me = useMe()
  const t = useTeam()
  const items = useWorkItems(memberId)
  const member = t.team.find((m) => m.id === memberId) ?? me
  const myLots = t.lotsOf(memberId)
  const buildings = [...new Set(myLots.map((l) => l.buildingId))]
  const absence = absenceOf(t.teamState, memberId, TODAY)
  const nextAbsence = t.absences.find((a) => a.memberId === memberId && a.from > TODAY)
  const replacing = t.absences.filter((a) => a.replacementId === memberId && a.from <= TODAY && TODAY <= a.to)
  const late = items.filter((i) => i.date < TODAY)
  const today = items.filter((i) => i.date === TODAY)
  const soon = items.filter((i) => i.date > TODAY && i.date <= addDays(TODAY, 14))
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Avatar name={member.name} hue={member.hue} size={44} />
        <div className="min-w-0 flex-1 basis-[200px]">
          <div className="text-[17px] font-bold">{member.id === me.id ? 'Mon espace de travail' : `Espace de ${member.name}`}</div>
          <div className="text-[13px] text-muted">
            {ROLES[member.role].short} · {buildings.length} immeuble{buildings.length > 1 ? 's' : ''} · {myLots.length} lot{myLots.length > 1 ? 's' : ''} sous sa responsabilité
          </div>
        </div>
        {me.role === 'admin' && (
          <Select value={memberId} onChange={(e) => onMember(e.target.value)} className="!h-10 !w-full !text-[14px] sm:!w-[220px]">
            {t.team.map((m) => (
              <option key={m.id} value={m.id}>
                {m.id === me.id ? 'Mon espace' : m.name}
              </option>
            ))}
          </Select>
        )}
      </div>
      {absence && <Banner tone="warn">Absent jusqu’au {short(absence.to)} · les nouvelles demandes vont à {t.team.find((m) => m.id === absence.replacementId)?.name}.</Banner>}
      {!absence && nextAbsence && <Banner>Absence prévue du {short(nextAbsence.from)} au {short(nextAbsence.to)} · remplaçant : {t.team.find((m) => m.id === nextAbsence.replacementId)?.name}.</Banner>}
      {replacing.map((a) => (
        <Banner key={a.id}>Vous remplacez {t.team.find((m) => m.id === a.memberId)?.name} jusqu’au {short(a.to)} : ses nouvelles demandes arrivent ici.</Banner>
      ))}

      <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
        <div className="space-y-5">
          <Bucket title="En retard" tone="crit" items={late} />
          <Bucket title="Aujourd’hui" items={today} />
          <Bucket title="À venir · 14 jours" items={soon} />
          {items.length === 0 && <div className="card p-8 text-center text-[14px] text-muted">Rien à traiter. Belle journée.</div>}
        </div>
        <aside className="card h-fit p-5">
          <div className="text-[14px] font-bold">{member.id === me.id ? 'Mes biens' : 'Ses biens'}</div>
          <div className="mt-3 space-y-1">
            {buildings.length === 0 && <div className="text-[13px] text-faint">Aucun bien attribué.</div>}
            {buildings.map((bId) => {
              const b = t.buildings.find((x) => x.id === bId)!
              const n = myLots.filter((l) => l.buildingId === bId).length
              const all = t.lots.filter((l) => l.buildingId === bId).length
              return (
                <button key={bId} onClick={() => nav(`/immeubles/${bId}`)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-mist">
                  <Building2 size={15} className="text-brand" />
                  <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{b.name}</span>
                  <span className="text-[12px] text-muted">{n === all ? `${n} lots` : `${n}/${all} lots`}</span>
                </button>
              )
            })}
          </div>
        </aside>
      </div>
    </div>
  )
}

function Banner({ children, tone }: { children: ReactNode; tone?: 'warn' }) {
  return <div className={cn('flex items-center gap-2.5 rounded-2xl px-4 py-3 text-[14px]', tone === 'warn' ? 'bg-warn-bg text-body' : 'bg-frost/70 text-body')}><Repeat size={15} className={tone === 'warn' ? 'text-warn' : 'text-brand'} /> {children}</div>
}

function Bucket({ title, items, tone }: { title: string; items: Item[]; tone?: 'crit' }) {
  const nav = useNavigate()
  const update = useStore((s) => s.updateTask)
  const toast = useStore((s) => s.toast)
  if (items.length === 0) return null
  return (
    <section>
      <div className={cn('mb-2 px-1 text-[13px] font-bold', tone === 'crit' ? 'text-crit' : 'text-ink')}>
        {title} <span className="font-medium text-faint">· {items.length}</span>
      </div>
      <div className="card divide-y divide-line">
        {items.map((i) => (
          <div key={i.kind + i.id} className="flex items-center gap-3 px-4 py-3">
            <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-xl', KIND[i.kind].cls)}>{KIND[i.kind].icon}</span>
            <button onClick={() => i.to && nav(i.to)} className="min-w-0 flex-1 text-left">
              <span className="block truncate text-[14px] font-semibold">{i.title}</span>
              <span className="block truncate text-[12px] text-muted">
                {KIND[i.kind].label} · {i.sub}
                {i.date !== TODAY ? ` · ${short(i.date)}` : ''}
              </span>
            </button>
            {i.task && !i.task.started && (
              <Button size="sm" onClick={() => (update(i.task!.id, { started: true }), toast({ title: 'Tâche en cours' }))}>
                Commencer
              </Button>
            )}
            {i.task && (
              <Button size="sm" variant="brand" icon={<Check size={13} />} onClick={() => (update(i.task!.id, { done: true }), toast({ title: 'Tâche terminée', description: i.title }))}>
                Terminé
              </Button>
            )}
            {!i.task && <ArrowRight size={15} className="text-faint" />}
          </div>
        ))}
      </div>
    </section>
  )
}

// ═════════════════════════════════════════════════════════════════
// Boîte de réception commune : agrège ce qui existe déjà (pas de copie)
// ═════════════════════════════════════════════════════════════════
type InboxItem = { key: string; type: string; icon: ReactNode; title: string; sub: string; date: string; to: string; status: InboxStatus; assigneeId?: string; suggested?: string; assign: (memberId: string) => void }

function useInbox(): InboxItem[] {
  const t = useTeam()
  const canGrowth = useCan('growth_crm')
  const canIncidents = useCan('incident_management')
  const updateProspect = t.updateProspect
  const assignTicket = t.assignTicket
  return useMemo(() => {
    const out: InboxItem[] = []
    const st = (key: string) => t.inbox[key] ?? { status: 'a_traiter' as InboxStatus }
    if (canIncidents) {
      t.tickets.filter((x) => x.stage === 'nouveau').forEach((x) => {
        const k = `inc-${x.id}`
        out.push({ key: k, type: x.urgency === 'urgent' ? 'Incident urgent' : 'Nouvel incident', icon: <Wrench size={14} />, title: x.title, sub: `${t.place(x.lotId)} · déclaré par ${x.reportedBy.toLowerCase()}`, date: x.reported, to: `/interventions?id=${x.id}`, ...st(k), assigneeId: x.assigneeId ?? st(k).assigneeId, suggested: t.owner(x), assign: (m) => assignTicket(x.id, m) })
      })
      t.tickets.filter((x) => x.approval && x.approval.status !== 'demandee' && x.stage !== 'termine').forEach((x) => {
        const k = `app-${x.id}`
        out.push({ key: k, type: 'Réponse du propriétaire', icon: <Check size={14} />, title: `Devis ${x.approval!.status === 'acceptee' ? 'validé' : 'refusé'} · ${x.title}`, sub: t.place(x.lotId), date: x.approval!.answeredAt ?? TODAY, to: `/interventions?id=${x.id}`, ...st(k), suggested: t.owner(x), assign: (m) => assignTicket(x.id, m) })
      })
    }
    t.threads.filter((x) => x.unread > 0).forEach((x) => {
      const k = `msg-${x.id}`
      const tn = t.tenants.find((p) => p.id === x.personId)
      const ow = t.owners.find((p) => p.id === x.personId)
      const last = x.messages[x.messages.length - 1]
      out.push({ key: k, type: tn ? 'Message de locataire' : 'Message de propriétaire', icon: <MessageCircle size={14} />, title: tn ? `${tn.firstName} ${tn.lastName}` : ow?.name ?? '', sub: last.text, date: last.date, to: `/messages?t=${x.personId}`, ...st(k), suggested: x.lotId ? principalOf(t.teamState, x.lotId) : undefined, assign: () => {} })
    })
    if (canGrowth)
      t.prospects.filter((p) => p.stage === 'nouveau' && (p.origin === 'Formulaire LocMate' || p.origin === 'Simulateur' || p.origin === 'Site de l’agence')).forEach((p) => {
        const k = `pro-${p.id}`
        out.push({ key: k, type: 'Demande de gestion', icon: <Sparkles size={14} />, title: p.name, sub: `${p.quartier} · ${p.origin}`, date: p.createdAt, to: `/growth?p=${p.id}`, ...st(k), assigneeId: p.assigneeId, assign: (m) => updateProspect(p.id, { assigneeId: m }, { kind: 'note', text: 'Attribué depuis la boîte commune' }) })
      })
    return out.sort((a, b) => b.date.localeCompare(a.date))
  }, [t.tickets, t.threads, t.prospects, t.inbox, t.lotManager, t.buildingManager, t.absences, canGrowth, canIncidents])
}

function SharedInbox() {
  const nav = useNavigate()
  const me = useMe()
  const team = useStore((s) => s.team)
  const setInbox = useStore((s) => s.setInbox)
  const toast = useStore((s) => s.toast)
  const items = useInbox()
  const [filter, setFilter] = useState<InboxStatus>('a_traiter')
  const shown = items.filter((i) => i.status === filter)
  const unassigned = items.filter((i) => i.status === 'a_traiter' && !i.assigneeId).length
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-[640px] text-[14px] text-muted">Toutes les nouvelles demandes de l’agence au même endroit : incidents, messages, réponses des propriétaires, demandes de gestion. Attribuez-les, rien ne se perd.</p>
        <Pills
          value={filter}
          onChange={setFilter}
          items={[
            { value: 'a_traiter', label: 'À traiter', count: items.filter((i) => i.status === 'a_traiter').length },
            { value: 'pris', label: 'Pris en charge', count: items.filter((i) => i.status === 'pris').length },
            { value: 'termine', label: 'Terminé' },
          ]}
        />
      </div>
      {filter === 'a_traiter' && unassigned > 0 && <Banner tone="warn">{unassigned} demande{unassigned > 1 ? 's' : ''} sans responsable : choisissez qui s’en occupe.</Banner>}
      <div className="card divide-y divide-line">
        {shown.length === 0 && <div className="px-5 py-8 text-center text-[14px] text-muted">Rien ici.</div>}
        {shown.map((i) => (
          <div key={i.key} className="flex flex-wrap items-center gap-3 px-5 py-3.5 md:flex-nowrap">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-frost text-brand">{i.icon}</span>
            <button onClick={() => nav(i.to)} className="min-w-0 flex-1 text-left">
              <span className="block text-[12px] font-semibold text-brand">{i.type}</span>
              <span className="block truncate text-[14px] font-semibold">{i.title}</span>
              <span className="block truncate text-[12px] text-muted">
                {i.sub} · {short(i.date)}
              </span>
            </button>
            <Select value={i.assigneeId ?? ''} onChange={(e) => (i.assign(e.target.value), setInbox(i.key, { assigneeId: e.target.value }), toast({ title: 'Demande attribuée', description: team.find((m) => m.id === e.target.value)?.name }))} className="!h-9 !w-[180px] !text-[13px]">
              <option value="">{i.suggested ? `Suggéré : ${team.find((m) => m.id === i.suggested)?.name}` : 'Sans responsable'}</option>
              {team.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
            {i.status === 'a_traiter' && (
              <Button size="sm" onClick={() => (i.assign(i.assigneeId ?? me.id), setInbox(i.key, { status: 'pris', assigneeId: i.assigneeId ?? me.id }), toast({ title: 'Pris en charge' }))}>
                Je m’en occupe
              </Button>
            )}
            {i.status !== 'termine' && (
              <Button size="sm" variant="brand" icon={<Check size={13} />} onClick={() => setInbox(i.key, { status: 'termine' })}>
                Terminé
              </Button>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

// ═════════════════════════════════════════════════════════════════
// Vue d'ensemble responsable
// ═════════════════════════════════════════════════════════════════
function Overview({ onMember }: { onMember: (id: string) => void }) {
  const nav = useNavigate()
  const t = useTeam()
  const inbox = useInbox()
  const canGrowth = useCan('growth_crm')
  const lateTasks = t.tasks.filter((x) => !x.done && x.due < TODAY)
  const openInc = t.tickets.filter((x) => x.stage !== 'termine')
  const ending = t.leases.filter((l) => l.status === 'actif' && daysBetween(TODAY, l.end) >= 0 && daysBetween(TODAY, l.end) <= 60).sort((a, b) => a.end.localeCompare(b.end))
  const noOwner = inbox.filter((i) => i.status === 'a_traiter' && !i.assigneeId && !i.suggested).length + openInc.filter((x) => !t.owner(x)).length
  const plan = usePlanEvents()
  const week = plan.filter((e) => e.date >= TODAY && e.date <= addDays(TODAY, 6))
  return (
    <div className="space-y-5">
      <div className="card overflow-x-auto">
        <div className="min-w-[700px]">
        <div className="grid grid-cols-[1.6fr_1fr_0.5fr_0.6fr_0.8fr_0.6fr_1fr_90px] gap-3 border-b border-[#eef1f6] px-5 py-3 text-[12px] font-semibold text-[#6b7487]">
          <span>Collaborateur</span>
          <span>Rôle</span>
          <span className="text-right">Lots</span>
          <span className="text-right">Incidents</span>
          <span className="text-right">Rendez-vous · 7 j</span>
          <span className="text-right">En retard</span>
          <span className="text-right">Disponibilité</span>
          <span />
        </div>
        {t.team.map((m) => {
          const abs = absenceOf(t.teamState, m.id, TODAY)
          const next = t.absences.find((a) => a.memberId === m.id && a.from > TODAY)
          return (
            <button key={m.id} onClick={() => onMember(m.id)} className="grid w-full grid-cols-[1.6fr_1fr_0.5fr_0.6fr_0.8fr_0.6fr_1fr_90px] items-center gap-3 border-b border-[#f1f3f8] px-5 py-3 text-left text-[14px] last:border-0 hover:bg-mist/50">
              <span className="flex min-w-0 items-center gap-3">
                <Avatar name={m.name} hue={m.hue} size={32} />
                <span className="truncate text-[15px] font-semibold">{m.name}</span>
              </span>
              <span className="text-body">{ROLES[m.role].short}</span>
              <span className="num text-right">{m.role === 'comptable' ? '—' : t.lotsOf(m.id).length}</span>
              <span className="num text-right">{m.role === 'comptable' ? '—' : openInc.filter((x) => t.owner(x) === m.id).length}</span>
              <span className="num text-right">{week.filter((e) => (e.replacedBy ?? e.assigneeId) === m.id && e.start).length}</span>
              <span className={cn('num text-right', t.tasks.some((x) => !x.done && x.due < TODAY && x.assigneeId === m.id) && 'font-bold text-crit')}>{t.tasks.filter((x) => !x.done && x.due < TODAY && x.assigneeId === m.id).length}</span>
              <span className="text-right">{abs ? <Status tone="warn">Absent · remplacé</Status> : next ? <Status tone="neutral">Absent dès le {short(next.from)}</Status> : <Status tone="ok">Disponible</Status>}</span>
              <span onClick={(e) => (e.stopPropagation(), nav(`/planning?vue=equipe`))} className="text-right text-[13px] font-semibold text-brand hover:underline" role="link">
                Planning
              </span>
            </button>
          )
        })}
      </div>
      </div>
      <div className="card p-5">
        <div className="text-[17px] font-bold">Attribution automatique des incidents</div>
        <div className="text-[13px] text-muted">Un nouvel incident va au gestionnaire du bien, sinon à celui de l’immeuble ; pendant une absence, au remplaçant.{noOwner ? ` ${noOwner} demande${noOwner > 1 ? 's' : ''} sans responsable.` : ''}</div>
      </div>
      <div className="card p-5">
        <div className="text-[17px] font-bold">Échéances importantes</div>
        <div className="mt-2 divide-y divide-line">
          {ending.length === 0 && <div className="py-3 text-[13px] text-faint">Aucune fin de bail dans les 60 jours.</div>}
          {ending.map((l) => {
            const who = t.team.find((m) => m.id === principalOf(t.teamState, l.lotId))
            return (
              <button key={l.id} onClick={() => nav(`/biens/${l.lotId}`)} className="flex w-full items-center gap-3 py-2.5 text-left text-[14px]">
                <span className="w-16 shrink-0 font-semibold text-brand">{short(l.end)}</span>
                <span className="min-w-0 flex-1 truncate">Fin de bail · {t.place(l.lotId)}</span>
                <span className="text-[13px] text-muted">{who?.name ?? 'Sans gestionnaire'}</span>
              </button>
            )
          })}
        </div>
      </div>
      <p className="text-[12px] text-faint">Chiffres calculés à partir des biens, tâches et demandes enregistrés. Pas de score de performance individuelle.</p>
    </div>
  )
}

function Kpi({ k, v, alert }: { k: string; v: number; alert?: boolean }) {
  return (
    <div className="card p-5">
      <div className="text-[13px] text-muted">{k}</div>
      <div className={cn('num mt-1 text-[28px] font-bold tracking-[-0.03em]', alert && v > 0 && 'text-crit')}>{v}</div>
    </div>
  )
}

// ═════════════════════════════════════════════════════════════════
// Portefeuilles : attribution, logements individuels, passation, absences
// ═════════════════════════════════════════════════════════════════
function Portfolios() {
  const t = useTeam()
  const me = useMe()
  const toast = useStore((s) => s.toast)
  const [scope, setScope] = useState<'tous' | 'miens'>('tous')
  const [transfer, setTransfer] = useState(false)
  const [absence, setAbsence] = useState(false)
  const [lotPick, setLotPick] = useState({ lotId: '', memberId: '' })
  const managers = t.team.filter((m) => m.role !== 'comptable')
  const name = (id?: string) => t.team.find((m) => m.id === id)?.name
  const buildings = t.buildings.filter((b) => scope === 'tous' || t.buildingManager[b.id] === me.id || t.lots.some((l) => l.buildingId === b.id && t.lotManager[l.id] === me.id))
  const overrides = Object.entries(t.lotManager)
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Pills value={scope} onChange={setScope} items={[{ value: 'tous', label: 'Tous les biens' }, { value: 'miens', label: 'Mes biens' }]} />
        <div className="flex gap-2">
          <Button icon={<UserMinus size={15} />} onClick={() => setAbsence(true)}>
            Déclarer une absence
          </Button>
          <Button icon={<Repeat size={15} />} onClick={() => setTransfer(true)}>
            Réattribuer un portefeuille
          </Button>
        </div>
      </div>
      <p className="-mt-2 text-[13px] text-muted">Le gestionnaire principal reçoit les incidents et les échéances de ses biens ; le remplaçant prend le relais pendant ses absences. Ces attributions ne changent pas les droits d’accès.</p>

      <div className="card overflow-x-auto">
        <div className="grid min-w-[620px] grid-cols-[1.6fr_70px_1fr_1fr] gap-3 border-b border-line bg-mist/60 px-5 py-3 text-[13px] font-semibold text-muted">
          <span>Immeuble</span>
          <span className="text-right">Lots</span>
          <span>Gestionnaire principal</span>
          <span>Remplaçant</span>
        </div>
        <div className="max-h-[440px] min-w-[620px] overflow-y-auto">
          {buildings.map((b) => (
            <div key={b.id} className="grid grid-cols-[1.6fr_70px_1fr_1fr] items-center gap-3 border-b border-line px-5 py-2.5 text-[14px] last:border-0">
              <span className="min-w-0">
                <span className="block truncate font-semibold">{b.name}</span>
                <span className="block text-[12px] text-muted">{b.quartier}</span>
              </span>
              <span className="num text-right">{t.lots.filter((l) => l.buildingId === b.id).length}</span>
              <Select value={t.buildingManager[b.id] ?? ''} onChange={(e) => (t.setBuildingManager(b.id, e.target.value), toast({ title: 'Gestionnaire mis à jour', description: `${b.name} · ${name(e.target.value) ?? 'non attribué'}` }))} className={cn('!h-9 !text-[13px]', !t.buildingManager[b.id] && '!border-warn/50')}>
                <option value="">Non attribué</option>
                {managers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </Select>
              <Select value={t.buildingBackup[b.id] ?? ''} onChange={(e) => t.setBuildingBackup(b.id, e.target.value)} className="!h-9 !text-[13px]">
                <option value="">Aucun</option>
                {managers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </Select>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <div className="text-[14px] font-bold">Logements attribués individuellement</div>
          <p className="mt-0.5 text-[13px] text-muted">Pour un appartement suivi par quelqu’un d’autre que le gestionnaire de l’immeuble.</p>
          <div className="mt-3 divide-y divide-line">
            {overrides.length === 0 && <div className="py-3 text-[13px] text-faint">Aucun.</div>}
            {overrides.map(([lotId, m]) => (
              <div key={lotId} className="flex items-center gap-3 py-2 text-[14px]">
                <span className="min-w-0 flex-1 truncate">{t.place(lotId)}</span>
                <span className="text-muted">{name(m)}</span>
                <button onClick={() => t.setLotManager(lotId, '')} title="Revenir au gestionnaire de l’immeuble" className="flex h-7 w-7 items-center justify-center rounded-full text-faint hover:bg-mist">
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-[1fr_150px_auto] gap-2">
            <Select value={lotPick.lotId} onChange={(e) => setLotPick({ ...lotPick, lotId: e.target.value })} className="!h-9 !text-[13px]">
              <option value="">Choisir un logement</option>
              {t.lots.map((l) => (
                <option key={l.id} value={l.id}>
                  {t.place(l.id)}
                </option>
              ))}
            </Select>
            <Select value={lotPick.memberId} onChange={(e) => setLotPick({ ...lotPick, memberId: e.target.value })} className="!h-9 !text-[13px]">
              <option value="">Collaborateur</option>
              {managers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
            <Button size="sm" disabled={!lotPick.lotId || !lotPick.memberId} onClick={() => (t.setLotManager(lotPick.lotId, lotPick.memberId), setLotPick({ lotId: '', memberId: '' }), toast({ title: 'Logement attribué' }))}>
              Attribuer
            </Button>
          </div>
        </div>
        <div className="card p-5">
          <div className="text-[14px] font-bold">Absences et remplacements</div>
          <div className="mt-2 divide-y divide-line">
            {t.absences.length === 0 && <div className="py-3 text-[13px] text-faint">Aucune absence déclarée.</div>}
            {t.absences.map((a) => (
              <div key={a.id} className="flex items-center gap-3 py-2.5 text-[14px]">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{name(a.memberId)}</span>
                  <span className="block text-[12px] text-muted">
                    Du {short(a.from)} au {short(a.to)} · remplacé par {name(a.replacementId)}
                  </span>
                </span>
                {a.from <= TODAY && TODAY <= a.to && <Status tone="warn">En cours</Status>}
                <button onClick={() => t.removeAbsence(a.id)} className="flex h-7 w-7 items-center justify-center rounded-full text-faint hover:bg-mist">
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
          <div className="mt-4 text-[14px] font-bold">Historique des attributions</div>
          <div className="mt-2 max-h-[180px] space-y-2 overflow-y-auto">
            {t.assignmentLog.map((l) => (
              <div key={l.id} className="text-[13px]">
                <div>{l.label}</div>
                <div className="text-faint">
                  {short(l.date)} · {l.by}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <TransferDialog open={transfer} onClose={() => setTransfer(false)} />
      <AbsenceDialog open={absence} onClose={() => setAbsence(false)} />
    </div>
  )
}

function TransferDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTeam()
  const toast = useStore((s) => s.toast)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [opts, setOpts] = useState({ tasks: true, incidents: true })
  const managers = t.team.filter((m) => m.role !== 'comptable')
  const bIds = Object.entries(t.buildingManager).filter(([, m]) => m === from).map(([b]) => b)
  const lIds = Object.entries(t.lotManager).filter(([, m]) => m === from).map(([l]) => l)
  const tasks = t.tasks.filter((x) => !x.done && x.assigneeId === from).length
  const incidents = t.tickets.filter((x) => x.stage !== 'termine' && x.assigneeId === from).length
  const go = () => {
    const r = t.transferPortfolio(from, to, opts)
    toast({ title: 'Portefeuille réattribué', description: `${r.buildings} immeuble(s), ${r.lots} lot(s)${opts.tasks ? `, ${r.tasks} tâche(s)` : ''}${opts.incidents ? `, ${r.incidents} incident(s)` : ''}` })
    setFrom('')
    setTo('')
    onClose()
  }
  return (
    <Dialog open={open} onClose={onClose} width={520}>
      <h2 className="text-[22px] font-bold tracking-[-0.02em]">Réattribuer un portefeuille</h2>
      <p className="mt-1.5 text-[14px] text-muted">Départ, changement de poste : transférez en une fois les biens d’un collaborateur. L’historique est conservé.</p>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Field label="De">
          <Select value={from} onChange={(e) => setFrom(e.target.value)}>
            <option value="">Collaborateur sortant</option>
            {managers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Vers">
          <Select value={to} onChange={(e) => setTo(e.target.value)}>
            <option value="">Nouveau responsable</option>
            {managers
              .filter((m) => m.id !== from)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
          </Select>
        </Field>
      </div>
      {from && (
        <div className="mt-4 rounded-2xl bg-mist p-4 text-[13px]">
          <div className="font-semibold">Biens concernés</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {bIds.map((b) => (
              <span key={b} className="rounded-full bg-white px-2.5 py-1">
                {t.buildings.find((x) => x.id === b)?.name}
              </span>
            ))}
            {lIds.map((l) => (
              <span key={l} className="rounded-full bg-white px-2.5 py-1">
                {t.place(l)}
              </span>
            ))}
            {bIds.length + lIds.length === 0 && <span className="text-faint">Aucun bien attribué.</span>}
          </div>
          <label className="mt-3 flex items-center gap-2">
            <input type="checkbox" checked={opts.tasks} onChange={() => setOpts({ ...opts, tasks: !opts.tasks })} className="h-4 w-4 accent-[#1f6bff]" /> Transférer aussi ses {tasks} tâche(s) ouverte(s)
          </label>
          <label className="mt-1.5 flex items-center gap-2">
            <input type="checkbox" checked={opts.incidents} onChange={() => setOpts({ ...opts, incidents: !opts.incidents })} className="h-4 w-4 accent-[#1f6bff]" /> Transférer aussi ses {incidents} incident(s) en cours
          </label>
        </div>
      )}
      <Button variant="brand" className="mt-6 w-full" disabled={!from || !to} onClick={go}>
        Confirmer la passation
      </Button>
    </Dialog>
  )
}

function AbsenceDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const team = useStore((s) => s.team)
  const addAbsence = useStore((s) => s.addAbsence)
  const toast = useStore((s) => s.toast)
  const [f, setF] = useState({ memberId: '', from: TODAY, to: addDays(TODAY, 4), replacementId: '' })
  const ok = f.memberId && f.replacementId && f.memberId !== f.replacementId && f.from <= f.to
  return (
    <Dialog open={open} onClose={onClose} width={480}>
      <h2 className="text-[22px] font-bold tracking-[-0.02em]">Déclarer une absence</h2>
      <p className="mt-1.5 text-[14px] text-muted">Pendant ces dates, les nouvelles demandes sur ses biens vont au remplaçant. Le portefeuille reste attribué à son gestionnaire.</p>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Field label="Absent" className="col-span-2">
          <Select value={f.memberId} onChange={(e) => setF({ ...f, memberId: e.target.value })}>
            <option value="">Choisir</option>
            {team.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Du">
          <Input type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} />
        </Field>
        <Field label="Au">
          <Input type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} />
        </Field>
        <Field label="Remplaçant" className="col-span-2">
          <Select value={f.replacementId} onChange={(e) => setF({ ...f, replacementId: e.target.value })}>
            <option value="">Choisir</option>
            {team
              .filter((m) => m.id !== f.memberId)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
          </Select>
        </Field>
      </div>
      <Button variant="brand" className="mt-6 w-full" disabled={!ok} onClick={() => (addAbsence(f), toast({ title: 'Absence enregistrée', description: 'Les nouvelles demandes seront orientées vers le remplaçant' }), onClose())}>
        Enregistrer
      </Button>
    </Dialog>
  )
}

// ═════════════════════════════════════════════════════════════════
// Règles automatiques (gestion)
// ═════════════════════════════════════════════════════════════════
function Rules() {
  const t = useTeam()
  const workflows = t.workflows.filter((w) => w.area === 'gestion')
  const toast = useStore((s) => s.toast)
  const on = (id: string) => workflows.find((w) => w.id === id)?.enabled
  /** Règles déterministes : mêmes données, mêmes tâches, jamais de doublon. */
  const run = () => {
    let n = 0
    const push = (x: Omit<Task, 'id' | 'done'>) => {
      if (t.tasks.some((y) => y.title === x.title && !y.done)) return
      t.addTask(x)
      n++
    }
    const resp = (lotId: string) => responsibleFor(t.teamState, lotId, TODAY).memberId || 'u1'
    if (on('wf3')) t.leases.filter((l) => l.status === 'actif' && daysBetween(TODAY, l.end) >= 0 && daysBetween(TODAY, l.end) <= 90).forEach((l) => push({ title: `Préparer la fin du bail ${t.place(l.lotId)}`, kind: 'bail', assigneeId: resp(l.lotId), due: addDays(TODAY, 7), link: `/biens/${l.lotId}`, source: 'workflow' }))
    if (on('wf4')) t.echeances.filter((e) => e.period === PERIOD && statusOf(e) === 'retard' && dueOf(e) > 0).slice(0, 4).forEach((e) => push({ title: `Impayé ${t.place(e.lotId)} : relance à valider`, kind: 'impaye', assigneeId: t.team.find((m) => m.role === 'comptable')?.id ?? resp(e.lotId), due: addDays(TODAY, 2), link: `/biens/${e.lotId}`, source: 'workflow' }))
    if (on('wf2')) t.tickets.filter((x) => x.stage === 'validation').forEach((x) => push({ title: `Relancer le propriétaire : devis « ${x.title} »`, kind: 'incident', assigneeId: t.owner(x) || 'u1', due: addDays(TODAY, 1), link: `/interventions?id=${x.id}`, source: 'workflow' }))
    t.logAutomation(`Règles exécutées : ${n} tâche${n > 1 ? 's' : ''} créée${n > 1 ? 's' : ''} pour les responsables des biens`)
    toast({ title: n ? `${n} tâche${n > 1 ? 's' : ''} créée${n > 1 ? 's' : ''}` : 'Rien de nouveau', description: 'Dans l’espace de chaque responsable' })
  }
  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
      <section>
        <div className="mb-1 flex items-center justify-between">
          <h2 className="text-[17px] font-bold">Règles actives</h2>
          <Button size="sm" icon={<Play size={13} />} onClick={run}>
            Lancer maintenant
          </Button>
        </div>
        <p className="mb-4 text-[14px] text-muted">Chaque matin, LocMate crée les tâches pour le responsable du bien (ou son remplaçant). Rien n’est envoyé ni décidé sans un collaborateur.</p>
        <div className="card divide-y divide-line">
          <div className="flex items-center gap-4 px-5 py-3.5">
            <div className="min-w-0 flex-1">
              <div className="text-[14px] font-semibold">Attribution automatique des incidents</div>
              <div className="text-[13px] text-muted">Un incident déclaré par un locataire va au gestionnaire du bien, ou à son remplaçant pendant une absence. Modifiable à tout moment.</div>
            </div>
            <Status tone="ok">Toujours active</Status>
          </div>
          {workflows.map((w) => (
            <div key={w.id} className="flex items-center gap-4 px-5 py-3.5">
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-semibold">{w.label}</div>
                <div className="text-[13px] text-muted">{w.description}</div>
              </div>
              <button onClick={() => t.toggleWorkflow(w.id)} role="switch" aria-checked={w.enabled} className={cn('relative h-7 w-12 shrink-0 rounded-full transition-colors', w.enabled ? 'bg-brand' : 'bg-line-strong')}>
                <motion.span className="absolute top-1 left-1 h-5 w-5 rounded-full bg-white shadow" animate={{ x: w.enabled ? 20 : 0 }} transition={{ type: 'spring', stiffness: 600, damping: 35 }} />
              </button>
            </div>
          ))}
        </div>
      </section>
      <section>
        <h2 className="mb-4 text-[17px] font-bold">Dernières actions automatiques</h2>
        <div className="card divide-y divide-line">
          {t.automationLog.slice(0, 6).map((e) => (
            <div key={e.id} className="px-5 py-3 text-[14px]">
              <div>{e.label}</div>
              <div className="text-[12px] text-faint">
                {fmtDate(e.date)} · {e.channel}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

// ── Tâche : création depuis n'importe où ──────────────────────────
export function TaskDialog({ open, onClose, link, linkLabel, defaultAssignee }: { open: boolean; onClose: () => void; link?: string; linkLabel?: string; defaultAssignee?: string }) {
  const team = useStore((s) => s.team)
  const addTask = useStore((s) => s.addTask)
  const toast = useStore((s) => s.toast)
  const me = useMe()
  const [f, setF] = useState({ title: '', description: '', assigneeId: defaultAssignee ?? me.id, due: addDays(TODAY, 2), priority: 'normale' as 'haute' | 'normale' })
  return (
    <Dialog open={open} onClose={onClose} width={480}>
      <h2 className="text-[22px] font-bold tracking-[-0.02em]">Nouvelle tâche</h2>
      {linkLabel && <p className="mt-1.5 text-[14px] text-muted">Rattachée à {linkLabel}</p>}
      <div className="mt-5 space-y-4">
        <Field label="À faire">
          <Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Ex. appeler le syndic du Port Lumière" />
        </Field>
        <Field label="Détails (facultatif)">
          <Input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Responsable">
            <Select value={f.assigneeId} onChange={(e) => setF({ ...f, assigneeId: e.target.value })}>
              {team.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name.split(' ')[0]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Échéance">
            <Input type="date" value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} />
          </Field>
          <Field label="Priorité">
            <Select value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value as 'haute' | 'normale' })}>
              <option value="normale">Normale</option>
              <option value="haute">Haute</option>
            </Select>
          </Field>
        </div>
      </div>
      <Button variant="brand" className="mt-6 w-full" disabled={f.title.trim().length < 3} onClick={() => (addTask({ title: f.title.trim(), description: f.description || undefined, assigneeId: f.assigneeId, due: f.due, priority: f.priority, kind: link?.startsWith('/growth') ? 'prospect' : link?.startsWith('/interventions') ? 'incident' : 'autre', link, source: 'manuel' }), toast({ title: 'Tâche créée', description: `Dans l’espace de ${team.find((m) => m.id === f.assigneeId)?.name}` }), setF({ ...f, title: '', description: '' }), onClose())}>
        Créer la tâche
      </Button>
    </Dialog>
  )
}

void Inbox
void AlertTriangle
void ChevronDown
