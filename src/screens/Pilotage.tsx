import { motion } from 'motion/react'
import { AlertTriangle, CalendarClock, Check, ListChecks, Play, Plus, Wrench } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { TODAY, addDays, daysBetween } from '../data/seed'
import { ROLES } from '../data/team'
import { dueOf, statusOf } from '../lib/finance'
import { fmtDate } from '../lib/format'
import { useStore, type Task } from '../store/store'
import { Avatar, Button, Dialog, Field, Input, Pills, Select, cn } from '../ui/kit'
import { Page, PageHead } from '../ui/Shell'

/**
 * Pilotage de l'équipe (offre Performance) : qui fait quoi, ce qui est en retard,
 * comment les dossiers sont répartis. Les workflows créent des tâches ; les décisions restent humaines.
 */
const KIND_LABEL: Record<Task['kind'], string> = { prospect: 'Prospect', incident: 'Incident', bail: 'Bail', impaye: 'Impayé', mandat: 'Nouveau mandat', autre: 'Autre' }

export default function Pilotage() {
  const nav = useNavigate()
  const team = useStore((s) => s.team)
  const tasks = useStore((s) => s.tasks)
  const tickets = useStore((s) => s.tickets)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const prospects = useStore((s) => s.prospects)
  const manager = useStore((s) => s.buildingManager)
  const setManager = useStore((s) => s.setBuildingManager)
  const toggleTask = useStore((s) => s.toggleTask)
  const [filter, setFilter] = useState<'ouvertes' | 'retard' | 'faites'>('ouvertes')
  const [who, setWho] = useState('')
  const [adding, setAdding] = useState(false)

  const open = tasks.filter((t) => !t.done)
  const late = open.filter((t) => t.due < TODAY)
  const untreated = tickets.filter((t) => t.stage === 'nouveau')
  const rdv = prospects.filter((p) => p.nextAction?.kind === 'rdv' && p.stage !== 'perdu').sort((a, b) => a.nextAction!.date.localeCompare(b.nextAction!.date))
  const ticketOwner = (lotId: string) => manager[lots.find((l) => l.id === lotId)?.buildingId ?? ''] ?? ''
  const shown = tasks.filter((t) => (filter === 'faites' ? t.done : filter === 'retard' ? !t.done && t.due < TODAY : !t.done) && (!who || t.assigneeId === who)).sort((a, b) => a.due.localeCompare(b.due))

  return (
    <Page width={1200}>
      <PageHead eyebrow={<><ListChecks size={15} /> Pilotage · offre Performance</>} title="Votre équipe, en un coup d’œil" subtitle="Les tâches, les retards, les incidents à prendre et la répartition des dossiers." right={<Button variant="brand" icon={<Plus size={16} />} onClick={() => setAdding(true)}>Nouvelle tâche</Button>} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi k="Tâches ouvertes" v={open.length} />
        <Kpi k="En retard" v={late.length} alert={late.length > 0} />
        <Kpi k="Incidents non pris en charge" v={untreated.length} alert={untreated.length > 0} />
        <Kpi k="Rendez-vous commerciaux à venir" v={rdv.length} />
      </div>

      <h2 className="mt-10 mb-4 text-[17px] font-bold">Par collaborateur</h2>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {team.filter((m) => m.status === 'actif').map((m) => {
          const bs = Object.entries(manager).filter(([, id]) => id === m.id).map(([b]) => b)
          const mine = open.filter((t) => t.assigneeId === m.id)
          const lateMine = mine.filter((t) => t.due < TODAY)
          const inc = tickets.filter((t) => t.stage !== 'termine' && ticketOwner(t.lotId) === m.id)
          const pros = prospects.filter((p) => p.assigneeId === m.id && p.stage !== 'signe' && p.stage !== 'perdu')
          return (
            <button key={m.id} onClick={() => setWho(who === m.id ? '' : m.id)} className={cn('card p-5 text-left transition', who === m.id && 'shadow-[0_0_0_3px_rgba(31,107,255,0.3)]')}>
              <div className="flex items-center gap-3">
                <Avatar name={m.name} hue={m.hue} size={40} />
                <div className="min-w-0">
                  <div className="truncate text-[15px] font-semibold">{m.name}</div>
                  <div className="text-[12.5px] text-muted">{ROLES[m.role].short}</div>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-y-2 text-[13px]">
                <span className="text-muted">Immeubles</span>
                <span className="num text-right font-semibold">{bs.length} · {lots.filter((l) => bs.includes(l.buildingId)).length} lots</span>
                <span className="text-muted">Tâches</span>
                <span className={cn('num text-right font-semibold', lateMine.length && 'text-crit')}>{mine.length}{lateMine.length ? ` · ${lateMine.length} en retard` : ''}</span>
                <span className="text-muted">Incidents</span>
                <span className="num text-right font-semibold">{inc.length}</span>
                <span className="text-muted">Prospects</span>
                <span className="num text-right font-semibold">{pros.length}</span>
              </div>
            </button>
          )
        })}
      </div>

      <div className="mt-10 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <section>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-[17px] font-bold">Tâches{who ? ` · ${team.find((m) => m.id === who)?.name}` : ''}</h2>
            <Pills value={filter} onChange={setFilter} items={[{ value: 'ouvertes', label: 'Ouvertes', count: open.length }, { value: 'retard', label: 'En retard', count: late.length }, { value: 'faites', label: 'Faites' }]} />
          </div>
          <div className="card divide-y divide-line">
            {shown.length === 0 && <div className="px-5 py-6 text-[13.5px] text-faint">Rien à afficher.</div>}
            {shown.map((t) => {
              const m = team.find((x) => x.id === t.assigneeId)
              const isLate = !t.done && t.due < TODAY
              return (
                <motion.div layout key={t.id} className="flex items-center gap-3 px-5 py-3.5">
                  <button onClick={() => toggleTask(t.id)} className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2', t.done ? 'border-brand bg-brand text-white' : 'border-line-strong')}>
                    {t.done && <Check size={13} strokeWidth={3} />}
                  </button>
                  <button onClick={() => t.link && nav(t.link)} className="min-w-0 flex-1 text-left">
                    <span className={cn('block truncate text-[14px] font-semibold', t.done && 'text-faint line-through')}>{t.title}</span>
                    <span className="block text-[12px] text-muted">
                      {KIND_LABEL[t.kind]} · {t.source === 'workflow' ? 'créée par un workflow' : 'créée à la main'}
                    </span>
                  </button>
                  <span className={cn('shrink-0 text-[12.5px]', isLate ? 'font-semibold text-crit' : 'text-muted')}>{isLate ? `En retard · ${fmtDate(t.due)}` : fmtDate(t.due)}</span>
                  {m && <Avatar name={m.name} hue={m.hue} size={26} />}
                </motion.div>
              )
            })}
          </div>
        </section>

        <section className="space-y-6">
          <div>
            <h2 className="mb-4 flex items-center gap-2 text-[17px] font-bold"><CalendarClock size={17} /> Rendez-vous commerciaux</h2>
            <div className="card divide-y divide-line">
              {rdv.length === 0 && <div className="px-5 py-4 text-[13.5px] text-faint">Aucun rendez-vous planifié.</div>}
              {rdv.map((p) => (
                <button key={p.id} onClick={() => nav(`/growth?p=${p.id}`)} className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-mist/50">
                  <span className="w-16 shrink-0 text-[12.5px] font-semibold text-brand">{fmtDate(p.nextAction!.date)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold">{p.name}</span>
                    <span className="block truncate text-[12px] text-muted">{p.nextAction!.label}</span>
                  </span>
                  <span className="text-[12px] text-muted">{team.find((m) => m.id === p.assigneeId)?.name.split(' ')[0]}</span>
                </button>
              ))}
            </div>
          </div>
          <div>
            <h2 className="mb-4 flex items-center gap-2 text-[17px] font-bold"><Wrench size={17} /> Incidents à prendre en charge</h2>
            <div className="card divide-y divide-line">
              {untreated.length === 0 && <div className="px-5 py-4 text-[13.5px] text-faint">Tous les incidents sont pris en charge.</div>}
              {untreated.map((t) => {
                const l = lots.find((x) => x.id === t.lotId)
                const m = team.find((x) => x.id === ticketOwner(t.lotId))
                return (
                  <button key={t.id} onClick={() => nav(`/interventions?id=${t.id}`)} className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-mist/50">
                    <AlertTriangle size={15} className={t.urgency === 'urgent' ? 'text-crit' : 'text-warn'} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold">{t.title}</span>
                      <span className="block truncate text-[12px] text-muted">{buildings.find((b) => b.id === l?.buildingId)?.name} · {l?.number}</span>
                    </span>
                    <span className="text-[12px] text-muted">{m ? m.name.split(' ')[0] : 'Non attribué'}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </section>
      </div>

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <Workflows />
        <section>
          <h2 className="mb-1 text-[17px] font-bold">Répartition des immeubles</h2>
          <p className="mb-4 text-[13.5px] text-muted">Le gestionnaire responsable reçoit les incidents et les tâches de ses immeubles.</p>
          <div className="card max-h-[420px] divide-y divide-line overflow-y-auto">
            {buildings.slice(0, 16).map((b) => (
              <div key={b.id} className="flex items-center gap-3 px-5 py-2.5 text-[13.5px]">
                <span className="min-w-0 flex-1 truncate font-medium">{b.name}</span>
                <span className="w-16 text-right text-[12px] text-muted">{lots.filter((l) => l.buildingId === b.id).length} lots</span>
                <Select value={manager[b.id] ?? ''} onChange={(e) => setManager(b.id, e.target.value)} className="!h-9 !w-[170px] !text-[13px]">
                  <option value="">Non attribué</option>
                  {team.filter((m) => m.role !== 'comptable').map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </Select>
              </div>
            ))}
          </div>
        </section>
      </div>
      <NewTask open={adding} onClose={() => setAdding(false)} />
    </Page>
  )
}

function Kpi({ k, v, alert }: { k: string; v: number; alert?: boolean }) {
  return (
    <div className="card p-5">
      <div className="text-[13px] text-muted">{k}</div>
      <div className={cn('num mt-1 text-[28px] font-bold tracking-[-0.03em]', alert && 'text-crit')}>{v}</div>
    </div>
  )
}

function Workflows() {
  const workflows = useStore((s) => s.workflows)
  const toggle = useStore((s) => s.toggleWorkflow)
  const tasks = useStore((s) => s.tasks)
  const addTask = useStore((s) => s.addTask)
  const logAutomation = useStore((s) => s.logAutomation)
  const toast = useStore((s) => s.toast)
  const prospects = useStore((s) => s.prospects)
  const leases = useStore((s) => s.leases)
  const lots = useStore((s) => s.lots)
  const echeances = useStore((s) => s.echeances)
  const buildings = useStore((s) => s.buildings)
  const manager = useStore((s) => s.buildingManager)
  const on = (id: string) => workflows.find((w) => w.id === id)?.enabled
  /** Règles déterministes : les mêmes données créent les mêmes tâches, sans doublon. */
  const run = () => {
    const exists = (title: string) => tasks.some((t) => t.title === title && !t.done)
    let n = 0
    const push = (t: Omit<Task, 'id' | 'done'>) => {
      if (exists(t.title)) return
      addTask(t)
      n++
    }
    if (on('wf1')) prospects.filter((p) => p.stage !== 'signe' && p.stage !== 'perdu' && daysBetween(p.lastContact, TODAY) >= 14).forEach((p) => push({ title: `Relancer ${p.name} (sans nouvelles depuis ${daysBetween(p.lastContact, TODAY)} j)`, kind: 'prospect', assigneeId: p.assigneeId, due: addDays(TODAY, 1), link: `/growth?p=${p.id}`, source: 'workflow' }))
    if (on('wf3'))
      leases.filter((l) => l.status === 'actif' && daysBetween(TODAY, l.end) <= 90 && daysBetween(TODAY, l.end) >= 0).forEach((l) => {
        const lot = lots.find((x) => x.id === l.lotId)!
        push({ title: `Préparer la fin du bail ${buildings.find((b) => b.id === lot.buildingId)?.name} ${lot.number}`, kind: 'bail', assigneeId: manager[lot.buildingId] ?? 'u1', due: addDays(TODAY, 7), link: `/biens/${lot.id}`, source: 'workflow' })
      })
    if (on('wf4'))
      echeances.filter((e) => statusOf(e) === 'retard' && daysBetween(e.due, TODAY) >= 10 && dueOf(e) > 0).slice(0, 4).forEach((e) => {
        const lot = lots.find((x) => x.id === e.lotId)!
        push({ title: `Impayé ${buildings.find((b) => b.id === lot.buildingId)?.name} ${lot.number} : relance à valider`, kind: 'impaye', assigneeId: 'u3', due: addDays(TODAY, 2), link: `/biens/${lot.id}`, source: 'workflow' })
      })
    logAutomation(`Workflows exécutés : ${n} tâche${n > 1 ? 's' : ''} créée${n > 1 ? 's' : ''}`)
    toast({ title: n ? `${n} tâche${n > 1 ? 's' : ''} créée${n > 1 ? 's' : ''}` : 'Rien de nouveau', description: 'Les décisions restent à valider par l’équipe' })
  }
  return (
    <section>
      <div className="mb-1 flex items-center justify-between">
        <h2 className="text-[17px] font-bold">Workflows prédéfinis</h2>
        <Button size="sm" icon={<Play size={13} />} onClick={run}>
          Lancer maintenant
        </Button>
      </div>
      <p className="mb-4 text-[13.5px] text-muted">Chaque matin, LocMate crée les tâches correspondantes. Rien n’est envoyé ni décidé sans un collaborateur.</p>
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
