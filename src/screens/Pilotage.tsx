import { motion } from 'motion/react'
import { AlertTriangle, Check, ChevronDown, ListChecks, Play, Plus, Wallet, Wrench } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { PERIOD, TODAY, addDays, daysBetween } from '../data/seed'
import { ROLES } from '../data/team'
import { dueOf, statusOf } from '../lib/finance'
import { eur, fmtDate } from '../lib/format'
import { useStore, type Task } from '../store/store'
import { Avatar, Button, Dialog, Field, Input, Pills, Select, cn } from '../ui/kit'
import { Page, PageHead } from '../ui/Shell'

/**
 * Espace Équipe (offre Performance) : l'organisation de la GESTION locative.
 * Qui s'occupe de quels immeubles, ce que chacun doit faire aujourd'hui, ce qui est en retard.
 * La prospection commerciale est à part, dans Growth.
 */
type Item = { id: string; title: string; sub: string; due?: string; late: boolean; icon: ReactNode; to?: string; taskId?: string }
const KIND_LABEL: Record<Task['kind'], string> = { prospect: 'Prospect', incident: 'Incident', bail: 'Bail', impaye: 'Impayé', mandat: 'Nouveau mandat', autre: 'Tâche' }

function useTeamData() {
  const team = useStore((s) => s.team)
  const tasks = useStore((s) => s.tasks).filter((t) => t.kind !== 'prospect')
  const tickets = useStore((s) => s.tickets)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const echeances = useStore((s) => s.echeances)
  const leases = useStore((s) => s.leases)
  const relances = useStore((s) => s.relances)
  const manager = useStore((s) => s.buildingManager)
  const bOf = (lotId: string) => lots.find((l) => l.id === lotId)?.buildingId ?? ''
  const place = (lotId: string) => {
    const l = lots.find((x) => x.id === lotId)
    return `${buildings.find((b) => b.id === l?.buildingId)?.name} · ${l?.number}`
  }
  const incidents = tickets.filter((t) => t.stage !== 'termine')
  const unpaid = echeances.filter((e) => e.period === PERIOD && (statusOf(e) === 'retard' || statusOf(e) === 'partiel') && dueOf(e) > 0)
  const noAction = unpaid.filter((e) => !relances.some((r) => r.tenantId === e.tenantId && r.date >= addDays(TODAY, -10)))
  const ending = leases.filter((l) => l.status === 'actif' && daysBetween(TODAY, l.end) <= 90 && daysBetween(TODAY, l.end) >= 0)

  /** Ce que chaque personne doit faire : ses tâches + les incidents et impayés de ses immeubles. */
  const itemsFor = (memberId: string): Item[] => {
    const m = team.find((x) => x.id === memberId)
    const mine = (lotId: string) => manager[bOf(lotId)] === memberId
    const out: Item[] = tasks.filter((t) => !t.done && t.assigneeId === memberId).map((t) => ({ id: t.id, taskId: t.id, title: t.title, sub: KIND_LABEL[t.kind], due: t.due, late: t.due < TODAY, icon: <ListChecks size={14} />, to: t.link }))
    if (m?.role !== 'comptable')
      incidents.filter((t) => mine(t.lotId) && (t.stage === 'nouveau' || t.stage === 'validation')).forEach((t) => out.push({ id: t.id, title: t.title, sub: `${t.stage === 'nouveau' ? 'Incident à prendre en charge' : 'Validation du propriétaire attendue'} · ${place(t.lotId)}`, late: t.urgency === 'urgent', icon: <Wrench size={14} />, to: `/interventions?id=${t.id}` }))
    if (m?.role === 'comptable' || m?.role === 'admin')
      noAction.filter((e) => (m.role === 'comptable' ? true : mine(e.lotId))).slice(0, m.role === 'comptable' ? 6 : 3).forEach((e) => out.push({ id: e.id, title: `Impayé · reste ${eur(dueOf(e))}`, sub: `Aucune relance depuis 10 jours · ${place(e.lotId)}`, late: daysBetween(e.due, TODAY) > 10, icon: <Wallet size={14} />, to: `/biens/${e.lotId}` }))
    return out.sort((a, b) => Number(b.late) - Number(a.late) || (a.due ?? '9').localeCompare(b.due ?? '9'))
  }
  const unassigned = incidents.filter((t) => !manager[bOf(t.lotId)])
  return { team, tasks, incidents, unpaid, noAction, ending, itemsFor, unassigned, place, manager, lots, buildings, echeances, bOf }
}

export default function Pilotage() {
  const [tab, setTab] = useState<'jour' | 'portefeuilles' | 'regles'>('jour')
  const [adding, setAdding] = useState(false)
  const d = useTeamData()
  const lateTasks = d.tasks.filter((t) => !t.done && t.due < TODAY)
  return (
    <Page width={1200}>
      <PageHead eyebrow={<><ListChecks size={15} /> Équipe · organisation de la gestion</>} title="Votre équipe" subtitle="Qui s’occupe de quels immeubles, ce que chacun doit faire aujourd’hui, ce qui est en retard." right={<Button variant="brand" icon={<Plus size={16} />} onClick={() => setAdding(true)}>Nouvelle tâche</Button>} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi k="Tâches en retard" v={lateTasks.length} alert />
        <Kpi k="Incidents à prendre en charge" v={d.incidents.filter((t) => t.stage === 'nouveau').length} alert />
        <Kpi k="Impayés sans relance récente" v={d.noAction.length} alert />
        <Kpi k="Baux à échéance sous 90 jours" v={d.ending.length} />
      </div>
      <div className="mt-8 mb-6">
        <Pills value={tab} onChange={setTab} items={[{ value: 'jour', label: 'Aujourd’hui' }, { value: 'portefeuilles', label: 'Portefeuilles' }, { value: 'regles', label: 'Règles automatiques' }]} />
      </div>
      {tab === 'jour' && <Today />}
      {tab === 'portefeuilles' && <Portfolios />}
      {tab === 'regles' && <Rules />}
      <NewTask open={adding} onClose={() => setAdding(false)} />
    </Page>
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

// ── Aujourd'hui : une colonne par personne, triée par urgence ──────
function Today() {
  const nav = useNavigate()
  const toggleTask = useStore((s) => s.toggleTask)
  const toast = useStore((s) => s.toast)
  const d = useTeamData()
  const members = d.team.filter((m) => m.status === 'actif')
  return (
    <div className="space-y-4">
      {d.unassigned.length > 0 && (
        <div className="flex items-center gap-3 rounded-2xl bg-warn-bg px-5 py-3.5 text-[13.5px]">
          <AlertTriangle size={16} className="text-warn" />
          <span className="flex-1">
            <b>{d.unassigned.length} incident{d.unassigned.length > 1 ? 's' : ''}</b> dans des immeubles sans gestionnaire attribué. Attribuez ces immeubles dans « Portefeuilles ».
          </span>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {members.map((m) => {
          const items = d.itemsFor(m.id)
          const late = items.filter((i) => i.late).length
          return (
            <div key={m.id} className="flex flex-col rounded-[22px] bg-mist/70 p-3">
              <div className="flex items-center gap-3 px-2 pt-1 pb-3">
                <Avatar name={m.name} hue={m.hue} size={36} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14.5px] font-semibold">{m.name}</div>
                  <div className="text-[12px] text-muted">
                    {ROLES[m.role].short} · {items.length} à faire{late ? <span className="font-semibold text-crit"> · {late} urgent{late > 1 ? 's' : ''}</span> : ''}
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                {items.length === 0 && <div className="rounded-2xl bg-white px-4 py-5 text-center text-[13px] text-faint">Rien en attente.</div>}
                {items.map((i) => (
                  <motion.div layout key={i.id} className={cn('rounded-2xl bg-white p-3 shadow-[var(--shadow-card)]', i.late && 'ring-1 ring-crit/25')}>
                    <button onClick={() => i.to && nav(i.to)} className="flex w-full items-start gap-2.5 text-left">
                      <span className={cn('mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg', i.late ? 'bg-crit-bg text-crit' : 'bg-frost text-brand')}>{i.icon}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] leading-snug font-semibold">{i.title}</span>
                        <span className="block text-[11.5px] text-muted">
                          {i.sub}
                          {i.due ? ` · ${i.late ? 'en retard, ' : ''}${fmtDate(i.due).replace(' 2026', '')}` : ''}
                        </span>
                      </span>
                    </button>
                    {i.taskId && (
                      <button onClick={() => (toggleTask(i.taskId!), toast({ title: 'Tâche terminée', description: i.title }))} className="mt-2 flex items-center gap-1 pl-8 text-[12px] font-semibold text-brand">
                        <Check size={13} /> Marquer comme fait
                      </button>
                    )}
                  </motion.div>
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── Portefeuilles : la répartition des immeubles et la charge de chacun ─
function Portfolios() {
  const d = useTeamData()
  const setManager = useStore((s) => s.setBuildingManager)
  const toast = useStore((s) => s.toast)
  const [open, setOpen] = useState<string | null>(null)
  const managers = d.team.filter((m) => m.role !== 'comptable')
  const stats = (bIds: string[]) => {
    const ls = d.lots.filter((l) => bIds.includes(l.buildingId))
    return {
      lots: ls.length,
      rent: ls.filter((l) => l.tenantId).reduce((a, l) => a + l.rent, 0),
      incidents: d.incidents.filter((t) => bIds.includes(d.bOf(t.lotId))).length,
      unpaid: d.unpaid.filter((e) => bIds.includes(d.bOf(e.lotId))).reduce((a, e) => a + dueOf(e), 0),
      ending: d.ending.filter((x) => bIds.includes(d.bOf(x.lotId))).length,
    }
  }
  const unassigned = d.buildings.filter((b) => !d.manager[b.id])
  const reassign = (bId: string, mId: string) => {
    setManager(bId, mId)
    toast({ title: 'Immeuble réattribué', description: `${d.buildings.find((b) => b.id === bId)?.name} · ${d.team.find((m) => m.id === mId)?.name ?? 'non attribué'}` })
  }
  const row = (key: string, head: ReactNode, bIds: string[]) => {
    const st = stats(bIds)
    const on = open === key
    return (
      <div key={key} className="card overflow-hidden">
        <button onClick={() => setOpen(on ? null : key)} className="grid w-full grid-cols-[1.6fr_repeat(5,1fr)_24px] items-center gap-3 px-5 py-4 text-left">
          {head}
          <Cell v={`${bIds.length}`} k="immeubles" />
          <Cell v={`${st.lots}`} k="lots" />
          <Cell v={eur(st.rent)} k="loyers / mois" />
          <Cell v={`${st.incidents}`} k="incidents" alert={st.incidents > 3} />
          <Cell v={eur(st.unpaid)} k="impayés" alert={st.unpaid > 0} />
          <ChevronDown size={16} className={cn('text-faint transition-transform', on && 'rotate-180')} />
        </button>
        {on && (
          <div className="divide-y divide-line border-t border-line bg-mist/40">
            {bIds.length === 0 && <div className="px-5 py-3 text-[13px] text-faint">Aucun immeuble.</div>}
            {bIds.map((bId) => {
              const b = d.buildings.find((x) => x.id === bId)!
              return (
                <div key={bId} className="flex items-center gap-3 px-5 py-2.5 text-[13.5px]">
                  <span className="min-w-0 flex-1 truncate font-medium">{b.name}</span>
                  <span className="w-28 text-[12px] text-muted">{b.quartier}</span>
                  <span className="w-16 text-right text-[12px] text-muted">{d.lots.filter((l) => l.buildingId === bId).length} lots</span>
                  <Select value={d.manager[bId] ?? ''} onChange={(e) => reassign(bId, e.target.value)} className="!h-9 !w-[180px] !text-[13px]">
                    <option value="">Non attribué</option>
                    {managers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </Select>
                </div>
              )
            })}
          </div>
        )}
      </div>
    )
  }
  return (
    <div className="space-y-3">
      <p className="text-[13.5px] text-muted">Chaque immeuble a un gestionnaire responsable : il reçoit ses incidents, ses échéances et ses tâches. Ouvrez une ligne pour réattribuer.</p>
      {managers.map((m) =>
        row(
          m.id,
          <span className="flex items-center gap-3">
            <Avatar name={m.name} hue={m.hue} size={34} />
            <span>
              <span className="block text-[14.5px] font-semibold">{m.name}</span>
              <span className="block text-[12px] text-muted">{ROLES[m.role].short}</span>
            </span>
          </span>,
          Object.entries(d.manager).filter(([, id]) => id === m.id).map(([b]) => b),
        ),
      )}
      {row(
        'none',
        <span>
          <span className="block text-[14.5px] font-semibold text-warn">Non attribués</span>
          <span className="block text-[12px] text-muted">À répartir</span>
        </span>,
        unassigned.map((b) => b.id),
      )}
    </div>
  )
}
function Cell({ v, k, alert }: { v: string; k: string; alert?: boolean }) {
  return (
    <span>
      <span className={cn('num block text-[14.5px] font-bold', alert && 'text-crit')}>{v}</span>
      <span className="block text-[11.5px] text-muted">{k}</span>
    </span>
  )
}

// ── Règles automatiques de la gestion ─────────────────────────────
function Rules() {
  const workflows = useStore((s) => s.workflows).filter((w) => w.area === 'gestion')
  const toggle = useStore((s) => s.toggleWorkflow)
  const tasks = useStore((s) => s.tasks)
  const addTask = useStore((s) => s.addTask)
  const logAutomation = useStore((s) => s.logAutomation)
  const log = useStore((s) => s.automationLog)
  const toast = useStore((s) => s.toast)
  const d = useTeamData()
  const on = (id: string) => workflows.find((w) => w.id === id)?.enabled
  /** Règles déterministes : mêmes données, mêmes tâches, jamais de doublon. */
  const run = () => {
    let n = 0
    const push = (t: Omit<Task, 'id' | 'done'>) => {
      if (tasks.some((x) => x.title === t.title && !x.done)) return
      addTask(t)
      n++
    }
    if (on('wf3'))
      d.ending.forEach((l) => {
        const lot = d.lots.find((x) => x.id === l.lotId)!
        push({ title: `Préparer la fin du bail ${d.place(lot.id)}`, kind: 'bail', assigneeId: d.manager[lot.buildingId] ?? 'u1', due: addDays(TODAY, 7), link: `/biens/${lot.id}`, source: 'workflow' })
      })
    if (on('wf4')) d.noAction.slice(0, 4).forEach((e) => push({ title: `Impayé ${d.place(e.lotId)} : relance à valider`, kind: 'impaye', assigneeId: 'u3', due: addDays(TODAY, 2), link: `/biens/${e.lotId}`, source: 'workflow' }))
    if (on('wf2')) d.incidents.filter((t) => t.stage === 'validation').forEach((t) => push({ title: `Relancer le propriétaire : devis « ${t.title} »`, kind: 'incident', assigneeId: d.manager[d.bOf(t.lotId)] ?? 'u1', due: addDays(TODAY, 1), link: `/interventions?id=${t.id}`, source: 'workflow' }))
    logAutomation(`Règles de gestion exécutées : ${n} tâche${n > 1 ? 's' : ''} créée${n > 1 ? 's' : ''}`)
    toast({ title: n ? `${n} tâche${n > 1 ? 's' : ''} créée${n > 1 ? 's' : ''}` : 'Rien de nouveau', description: 'Visibles dans « Aujourd’hui », attribuées au bon responsable' })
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
        <p className="mb-4 text-[13.5px] text-muted">Chaque matin, LocMate crée les tâches correspondantes pour le bon responsable. Rien n’est envoyé ni décidé sans un collaborateur.</p>
        <div className="card divide-y divide-line">
          {workflows.map((w) => (
            <div key={w.id} className="flex items-center gap-4 px-5 py-3.5">
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-semibold">{w.label}</div>
                <div className="text-[12.5px] text-muted">{w.description}</div>
              </div>
              <button onClick={() => toggle(w.id)} role="switch" aria-checked={w.enabled} className={cn('relative h-7 w-12 shrink-0 rounded-full transition-colors', w.enabled ? 'bg-brand' : 'bg-line-strong')}>
                <motion.span className="absolute top-1 left-1 h-5 w-5 rounded-full bg-white shadow" animate={{ x: w.enabled ? 20 : 0 }} transition={{ type: 'spring', stiffness: 600, damping: 35 }} />
              </button>
            </div>
          ))}
        </div>
      </section>
      <section>
        <h2 className="mb-4 text-[17px] font-bold">Dernières actions automatiques</h2>
        <div className="card divide-y divide-line">
          {log.slice(0, 6).map((e) => (
            <div key={e.id} className="px-5 py-3 text-[13.5px]">
              <div>{e.label}</div>
              <div className="text-[11.5px] text-faint">
                {fmtDate(e.date)} · {e.channel}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

function NewTask({ open, onClose }: { open: boolean; onClose: () => void }) {
  const team = useStore((s) => s.team)
  const addTask = useStore((s) => s.addTask)
  const toast = useStore((s) => s.toast)
  const [f, setF] = useState({ title: '', assigneeId: 'u2', due: '2026-10-22', kind: 'autre' as Task['kind'] })
  return (
    <Dialog open={open} onClose={onClose} width={460}>
      <h2 className="text-[22px] font-bold tracking-[-0.02em]">Nouvelle tâche</h2>
      <div className="mt-5 space-y-4">
        <Field label="À faire">
          <Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Ex. appeler le syndic du Port Lumière" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Attribuée à">
            <Select value={f.assigneeId} onChange={(e) => setF({ ...f, assigneeId: e.target.value })}>
              {team.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Échéance">
            <Input type="date" value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} />
          </Field>
        </div>
      </div>
      <Button variant="brand" className="mt-6 w-full" disabled={f.title.trim().length < 3} onClick={() => (addTask({ ...f, title: f.title.trim(), source: 'manuel' }), toast({ title: 'Tâche créée', description: team.find((m) => m.id === f.assigneeId)?.name }), setF({ ...f, title: '' }), onClose())}>
        Créer
      </Button>
    </Dialog>
  )
}

