import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, ArrowLeft, ArrowRight, Building2, CalendarClock, Check, Copy, FileText, LayoutGrid, List, Phone, Plus, Sparkles, UserPlus } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { MESSAGE_TEMPLATES, STAGES, potentialFees, stageOf, weightedFees, type GrowthStage, type Origin, type Prospect } from '../data/growth'
import { TODAY, addDays, daysBetween } from '../data/seed'
import type { Quartier } from '../data/types'
import { eur, fmtDate } from '../lib/format'
import { useMe, useStore } from '../store/store'
import { Avatar, Button, Dialog, Field, Input, Pills, Select, Sheet, Status, cn } from '../ui/kit'
import { Page, PageHead } from '../ui/Shell'

/**
 * LocMate Growth : transformer des propriétaires prospects en mandats de gestion.
 * Saisie manuelle ou import de fichiers détenus par l'agence. Pas de collecte automatique,
 * pas d'envoi massif : les messages sont préparés, l'utilisateur les envoie lui-même.
 */
const QUARTIERS: Quartier[] = ['Monte-Carlo', 'La Condamine', 'Fontvieille', 'Larvotto', 'Jardin Exotique', 'Moneghetti', 'Monaco-Ville', 'Saint-Roman']
const active = (p: Prospect) => p.stage !== 'signe' && p.stage !== 'perdu'
const stale = (p: Prospect) => daysBetween(p.lastContact, TODAY) >= 14
const overdue = (p: Prospect) => !!p.nextAction && p.nextAction.date <= TODAY

export default function Growth() {
  const [params, setParams] = useSearchParams()
  const prospects = useStore((s) => s.prospects)
  const [tab, setTab] = useState<'afaire' | 'pipeline' | 'gagnes'>('afaire')
  const [view, setView] = useState<'kanban' | 'liste'>('kanban')
  const [creating, setCreating] = useState(false)
  const open = params.get('p')
  useEffect(() => {
    if (params.get('nouveau')) {
      setCreating(true)
      setParams({}, { replace: true })
    }
  }, [params])
  const setOpen = (id: string | null) => setParams(id ? { p: id } : {}, { replace: true })
  const todo = useTodo()
  const won = prospects.filter((p) => p.stage === 'signe')

  return (
    <Page width={1200}>
      <PageHead
        eyebrow={
          <>
            <Sparkles size={15} /> LocMate Growth · développement des mandats
          </>
        }
        title="Gagnez de nouveaux mandats"
        subtitle="Suivez chaque propriétaire que vous démarchez jusqu’à la signature, puis intégrez-le à votre gestion sans rien ressaisir."
        right={
          <Button variant="brand" icon={<UserPlus size={16} />} onClick={() => setCreating(true)}>
            Nouveau prospect
          </Button>
        }
      />
      <HowItWorks />
      <Goal />
      <div className="mt-8 mb-6 flex items-center justify-between gap-3">
        <Pills
          value={tab}
          onChange={setTab}
          items={[
            { value: 'afaire', label: 'À faire', count: todo.total },
            { value: 'pipeline', label: 'Pipeline', count: prospects.filter(active).length },
            { value: 'gagnes', label: 'Mandats gagnés', count: won.length },
          ]}
        />
        {tab === 'pipeline' && (
          <div className="flex rounded-full bg-white p-1 shadow-[var(--shadow-card)]">
            {(
              [
                ['kanban', <LayoutGrid key="k" size={15} />],
                ['liste', <List key="l" size={15} />],
              ] as const
            ).map(([k, icon]) => (
              <button key={k} onClick={() => setView(k)} className={cn('flex h-8 w-9 items-center justify-center rounded-full', view === k ? 'bg-navy text-white' : 'text-muted')}>
                {icon}
              </button>
            ))}
          </div>
        )}
      </div>
      {tab === 'afaire' && <Todo onOpen={setOpen} />}
      {tab === 'pipeline' && (view === 'kanban' ? <Kanban onOpen={setOpen} /> : <ListView onOpen={setOpen} />)}
      {tab === 'gagnes' && <Won onOpen={setOpen} />}
      <ProspectSheet id={open} onClose={() => setOpen(null)} />
      <NewProspect open={creating} onClose={() => setCreating(false)} onCreated={(id) => (setCreating(false), setOpen(id))} />
    </Page>
  )
}

// ── En-tête : le principe en trois étapes, puis l'objectif du mois ─
function HowItWorks() {
  const steps: [ReactNode, string, string][] = [
    [<UserPlus key="a" size={17} />, 'Ajoutez un propriétaire démarché', 'Un contact, une recommandation, un copropriétaire d’un immeuble que vous gérez déjà.'],
    [<CalendarClock key="b" size={17} />, 'Suivez-le jusqu’à la signature', 'Chaque prospect a toujours une prochaine action : appel, rendez-vous, proposition, relance.'],
    [<Building2 key="c" size={17} />, 'Intégrez-le à votre gestion', 'Mandat signé : propriétaire, mandat et lots rejoignent votre portefeuille en un clic.'],
  ]
  return (
    <div className="grid gap-3 md:grid-cols-3">
      {steps.map(([icon, t, d], i) => (
        <div key={t} className="flex gap-3 rounded-[20px] bg-white p-4 shadow-[var(--shadow-card)]">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f3efff] text-[#7c3aed]">{icon}</span>
          <span>
            <span className="block text-[14px] font-bold">
              {i + 1}. {t}
            </span>
            <span className="mt-0.5 block text-[12.5px] leading-snug text-muted">{d}</span>
          </span>
        </div>
      ))}
    </div>
  )
}

function Goal() {
  const prospects = useStore((s) => s.prospects)
  const goal = useStore((s) => s.growthGoal)
  const setGoal = useStore((s) => s.setGrowthGoal)
  const [edit, setEdit] = useState(false)
  const month = TODAY.slice(0, 7)
  const signed = prospects.filter((p) => p.stage === 'signe' && p.lastContact.startsWith(month))
  const lots = signed.reduce((a, p) => a + p.lots, 0)
  const act = prospects.filter(active)
  const weighted = act.reduce((a, p) => a + weightedFees(p), 0)
  const bar = (v: number, max: number) => <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-gradient-to-r from-[#a78bfa] to-[#c4b5fd]" style={{ width: `${Math.min(100, (v / Math.max(1, max)) * 100)}%` }} /></div>
  return (
    <div className="mt-4 grid gap-3 rounded-[24px] bg-navy p-5 text-white md:grid-cols-[1fr_1fr_1.2fr_auto] md:items-center">
      <div>
        <div className="text-[12.5px] text-white/60">Mandats signés en octobre</div>
        <div className="num mt-0.5 text-[24px] font-bold">
          {signed.length} <span className="text-[15px] font-medium text-white/50">/ {goal.mandats}</span>
        </div>
        {bar(signed.length, goal.mandats)}
      </div>
      <div>
        <div className="text-[12.5px] text-white/60">Lots gagnés en octobre</div>
        <div className="num mt-0.5 text-[24px] font-bold">
          {lots} <span className="text-[15px] font-medium text-white/50">/ {goal.lots}</span>
        </div>
        {bar(lots, goal.lots)}
      </div>
      <div>
        <div className="text-[12.5px] text-white/60">Honoraires en jeu, pondérés</div>
        <div className="num mt-0.5 text-[24px] font-bold">{eur(weighted)} <span className="text-[13px] font-medium text-white/50">/ an</span></div>
        <div className="mt-1 text-[11.5px] text-white/50">{act.length} prospects actifs · estimation, pas une garantie</div>
      </div>
      <button onClick={() => setEdit(true)} className="h-9 rounded-full bg-white/10 px-4 text-[12.5px] font-semibold hover:bg-white/15">
        Objectif
      </button>
      <Dialog open={edit} onClose={() => setEdit(false)} width={400}>
        <h2 className="text-[20px] font-bold">Objectif mensuel</h2>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Field label="Mandats">
            <Input type="number" value={goal.mandats} onChange={(e) => setGoal({ ...goal, mandats: Math.max(0, +e.target.value) })} />
          </Field>
          <Field label="Lots">
            <Input type="number" value={goal.lots} onChange={(e) => setGoal({ ...goal, lots: Math.max(0, +e.target.value) })} />
          </Field>
        </div>
        <Button variant="brand" className="mt-5 w-full" onClick={() => setEdit(false)}>
          Enregistrer
        </Button>
      </Dialog>
    </div>
  )
}

// ── À faire : la liste du jour, groupée par urgence ───────────────
function useTodo() {
  const prospects = useStore((s) => s.prospects)
  return useMemo(() => {
    const act = prospects.filter(active)
    const late = act.filter((p) => p.nextAction && p.nextAction.date < TODAY)
    const soon = act.filter((p) => p.nextAction && p.nextAction.date >= TODAY && p.nextAction.date <= addDays(TODAY, 1))
    const week = act.filter((p) => p.nextAction && p.nextAction.date > addDays(TODAY, 1) && p.nextAction.date <= addDays(TODAY, 7))
    const asleep = act.filter((p) => !p.nextAction || (stale(p) && !late.includes(p) && !soon.includes(p) && !week.includes(p)))
    return { late, soon, week, asleep, total: late.length + soon.length + week.length + asleep.length }
  }, [prospects])
}

function Todo({ onOpen }: { onOpen: (id: string) => void }) {
  const { late, soon, week, asleep } = useTodo()
  const prospects = useStore((s) => s.prospects)
  const workflows = useStore((s) => s.workflows)
  const toggleWorkflow = useStore((s) => s.toggleWorkflow)
  const auto = workflows.find((w) => w.area === 'growth')
  const act = prospects.filter(active)
  const rdv = act.filter((p) => p.nextAction?.kind === 'rdv' && p.nextAction.date >= TODAY).sort((a, b) => a.nextAction!.date.localeCompare(b.nextAction!.date))
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="space-y-6">
        <Group title="En retard" tone="crit" items={late} onOpen={onOpen} />
        <Group title="Aujourd’hui et demain" items={soon} onOpen={onOpen} />
        <Group title="Cette semaine" items={week} onOpen={onOpen} />
        <Group title="À réactiver · sans prochaine action ou sans nouvelles depuis 14 jours" tone="warn" items={asleep} onOpen={onOpen} />
        {late.length + soon.length + week.length + asleep.length === 0 && <div className="card p-8 text-center text-[14px] text-muted">Rien à faire : chaque prospect a une action planifiée.</div>}
      </div>
      <aside className="space-y-4">
        <div className="card p-5">
          <div className="text-[14px] font-bold">Votre pipeline</div>
          <div className="mt-3 space-y-2">
            {STAGES.filter((st) => st.key !== 'perdu' && st.key !== 'signe').map((st) => {
              const n = act.filter((p) => p.stage === st.key)
              return (
                <div key={st.key} className="text-[13px]">
                  <div className="flex justify-between">
                    <span>{st.label}</span>
                    <span className="num text-muted">
                      {n.length} · {n.reduce((a, p) => a + p.lots, 0)} lots
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-mist">
                    <div className="h-full rounded-full bg-[#8b5cf6]" style={{ width: `${Math.min(100, n.length * 25)}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
        <div className="card p-5">
          <div className="text-[14px] font-bold">Rendez-vous à venir</div>
          <div className="mt-2 space-y-1">
            {rdv.length === 0 && <div className="py-1 text-[13px] text-faint">Aucun rendez-vous planifié.</div>}
            {rdv.map((p) => (
              <button key={p.id} onClick={() => onOpen(p.id)} className="flex w-full items-center gap-3 rounded-xl px-1 py-2 text-left hover:bg-mist">
                <span className="w-14 shrink-0 text-[12.5px] font-semibold text-[#7c3aed]">{fmtDate(p.nextAction!.date).replace(' 2026', '')}</span>
                <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">{p.name}</span>
              </button>
            ))}
          </div>
        </div>
        {auto && (
          <label className="flex cursor-pointer items-start gap-3 rounded-[20px] bg-mist p-4 text-[12.5px] text-body">
            <input type="checkbox" checked={auto.enabled} onChange={() => toggleWorkflow(auto.id)} className="mt-0.5 h-4 w-4 accent-[#7c3aed]" />
            <span>
              <b className="text-ink">Relance automatique</b> : un prospect sans nouvelles depuis 14 jours repasse dans « À réactiver » avec une tâche pour son responsable.
            </span>
          </label>
        )}
      </aside>
    </div>
  )
}

const ACTION_LABEL = { appel: 'Appeler', rdv: 'Rendez-vous', relance: 'Relancer', proposition: 'Envoyer la proposition' } as const

function Group({ title, items, onOpen, tone }: { title: string; items: Prospect[]; onOpen: (id: string) => void; tone?: 'crit' | 'warn' }) {
  const team = useStore((s) => s.team)
  const update = useStore((s) => s.updateProspect)
  const toast = useStore((s) => s.toast)
  if (items.length === 0) return null
  const done = (p: Prospect) => {
    const k = p.nextAction?.kind
    update(p.id, { nextAction: undefined }, { kind: k === 'rdv' ? 'rdv' : k === 'proposition' ? 'proposition' : 'appel', text: `${p.nextAction?.label ?? 'Contact'} : fait` })
    toast({ title: 'C’est noté', description: 'Planifiez maintenant la prochaine étape' })
    onOpen(p.id)
  }
  return (
    <section>
      <div className={cn('mb-2 px-1 text-[13px] font-bold', tone === 'crit' ? 'text-crit' : tone === 'warn' ? 'text-warn' : 'text-ink')}>
        {title} <span className="font-medium text-faint">· {items.length}</span>
      </div>
      <div className="card divide-y divide-line">
        {items.map((p) => {
          const who = team.find((m) => m.id === p.assigneeId)
          return (
            <div key={p.id} className="flex items-center gap-4 px-5 py-3.5">
              <button onClick={() => onOpen(p.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                <Avatar name={p.name} hue={(p.id.charCodeAt(2) * 47) % 360} size={38} square={p.kind === 'societe'} />
                <span className="min-w-0">
                  <span className="block truncate text-[14.5px] font-semibold">{p.name}</span>
                  <span className="block truncate text-[12.5px] text-muted">
                    {p.nextAction ? `${ACTION_LABEL[p.nextAction.kind]} · ${p.nextAction.label} · ${fmtDate(p.nextAction.date).replace(' 2026', '')}` : `Dernier contact le ${fmtDate(p.lastContact)}`}
                  </span>
                </span>
              </button>
              <span className="hidden text-right md:block">
                <span className="block text-[12px] text-faint">{stageOf(p.stage).label}</span>
                <span className="num block text-[13px] font-semibold text-[#7c3aed]">{eur(potentialFees(p))} / an</span>
              </span>
              {who && <Avatar name={who.name} hue={who.hue} size={26} />}
              {p.nextAction ? (
                <Button size="sm" icon={<Check size={14} />} onClick={() => done(p)}>
                  Fait
                </Button>
              ) : (
                <Button size="sm" onClick={() => onOpen(p.id)}>
                  Planifier
                </Button>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}

// ── Mandats gagnés : ce que Growth a apporté au portefeuille ──────
function Won({ onOpen }: { onOpen: (id: string) => void }) {
  const nav = useNavigate()
  const prospects = useStore((s) => s.prospects)
  const won = prospects.filter((p) => p.stage === 'signe')
  const lost = prospects.filter((p) => p.stage === 'perdu')
  const lots = won.reduce((a, p) => a + p.lots, 0)
  const fees = won.reduce((a, p) => a + potentialFees(p), 0)
  const closed = won.length + lost.length
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card p-5">
          <div className="text-[13px] text-muted">Lots ajoutés au portefeuille</div>
          <div className="num mt-1 text-[26px] font-bold">{lots}</div>
        </div>
        <div className="card p-5">
          <div className="text-[13px] text-muted">Honoraires annuels estimés</div>
          <div className="num mt-1 text-[26px] font-bold text-[#7c3aed]">{eur(fees)}</div>
        </div>
        <div className="card p-5">
          <div className="text-[13px] text-muted">Taux de transformation</div>
          <div className="num mt-1 text-[26px] font-bold">{closed ? Math.round((won.length / closed) * 100) : 0} %</div>
          <div className="text-[12px] text-muted">
            {won.length} gagné{won.length > 1 ? 's' : ''} · {lost.length} perdu{lost.length > 1 ? 's' : ''}
          </div>
        </div>
      </div>
      <div className="card divide-y divide-line">
        {won.length === 0 && <div className="px-5 py-6 text-[14px] text-muted">Aucun mandat signé pour l’instant.</div>}
        {won.map((p) => (
          <div key={p.id} className="flex items-center gap-4 px-5 py-4">
            <span className="min-w-0 flex-1">
              <span className="block text-[14.5px] font-semibold">{p.name}</span>
              <span className="block text-[12.5px] text-muted">
                Signé le {fmtDate(p.lastContact)} · {p.lots} lot{p.lots > 1 ? 's' : ''} · {eur(potentialFees(p))} / an
              </span>
            </span>
            {p.convertedOwnerId ? (
              <Button size="sm" iconRight={<ArrowRight size={14} />} onClick={() => nav(`/proprietaires/${p.convertedOwnerId}`)}>
                Dans votre gestion
              </Button>
            ) : (
              <Button size="sm" variant="brand" icon={<Building2 size={14} />} onClick={() => onOpen(p.id)}>
                Créer le dossier de gestion
              </Button>
            )}
          </div>
        ))}
      </div>
      {lost.length > 0 && (
        <div>
          <div className="mb-2 px-1 text-[13px] font-bold text-muted">Perdus</div>
          <div className="card divide-y divide-line">
            {lost.map((p) => (
              <button key={p.id} onClick={() => onOpen(p.id)} className="flex w-full items-center justify-between px-5 py-3 text-left text-[13.5px] hover:bg-mist/50">
                <span className="font-semibold">{p.name}</span>
                <span className="text-muted">{p.lostReason ?? 'Raison non renseignée'}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ── Pipeline ──────────────────────────────────────────────────────
function Kanban({ onOpen }: { onOpen: (id: string) => void }) {
  const prospects = useStore((s) => s.prospects)
  const update = useStore((s) => s.updateProspect)
  const toast = useStore((s) => s.toast)
  const cols = STAGES.filter((s) => s.key !== 'perdu')
  const move = (p: Prospect, dir: 1 | -1) => {
    const i = cols.findIndex((c) => c.key === p.stage)
    const to = cols[i + dir]
    if (!to) return
    if (to.key === 'signe') return onOpen(p.id) // la signature se confirme dans la fiche
    update(p.id, { stage: to.key }, { kind: 'note', text: `Étape : ${to.label}` })
    toast({ title: `${p.name} · ${to.label}` })
  }
  return (
    <div className="no-scrollbar -mx-2 flex gap-3 overflow-x-auto px-2 pb-4">
      {cols.map((c) => {
        const items = prospects.filter((p) => p.stage === c.key)
        return (
          <div key={c.key} className="w-[250px] shrink-0">
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-[13px] font-bold">{c.label}</span>
              <span className="text-[12px] text-faint">
                {items.length} · {c.probability} %
              </span>
            </div>
            <div className="space-y-2 rounded-[20px] bg-mist/70 p-2">
              {items.length === 0 && <div className="px-2 py-6 text-center text-[12px] text-faint">Aucun</div>}
              <AnimatePresence>
                {items.map((p) => (
                  <motion.div key={p.id} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="card p-3.5">
                    <button onClick={() => onOpen(p.id)} className="w-full text-left">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[14px] leading-snug font-semibold">{p.name}</span>
                        {p.priority === 'haute' && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#f59e0b]" />}
                      </div>
                      <div className="mt-1 text-[12px] text-muted">
                        {p.lots} lot{p.lots > 1 ? 's' : ''} · {p.quartier}
                      </div>
                      <div className="num mt-2 text-[13.5px] font-bold text-brand">{eur(potentialFees(p))} / an</div>
                      {p.nextAction && <div className={cn('mt-1 text-[11.5px]', overdue(p) ? 'font-semibold text-warn' : 'text-faint')}>{p.nextAction.label} · {fmtDate(p.nextAction.date)}</div>}
                      {p.convertedOwnerId && <div className="mt-1 text-[11.5px] font-semibold text-ok">Dossier de gestion créé</div>}
                    </button>
                    {c.key !== 'signe' && (
                      <div className="mt-2 flex justify-between border-t border-line pt-2">
                        <button onClick={() => move(p, -1)} disabled={c.key === 'nouveau'} className="flex h-7 w-7 items-center justify-center rounded-full text-faint hover:bg-mist disabled:opacity-30">
                          <ArrowLeft size={14} />
                        </button>
                        <button onClick={() => move(p, 1)} className="flex h-7 items-center gap-1 rounded-full px-2 text-[12px] font-semibold text-brand hover:bg-frost">
                          Étape suivante <ArrowRight size={13} />
                        </button>
                      </div>
                    )}
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function ListView({ onOpen }: { onOpen: (id: string) => void }) {
  const prospects = useStore((s) => s.prospects)
  const team = useStore((s) => s.team)
  const rows = [...prospects].sort((a, b) => STAGES.findIndex((s) => s.key === a.stage) - STAGES.findIndex((s) => s.key === b.stage))
  return (
    <div className="card overflow-hidden">
      <div className="grid grid-cols-[1.6fr_1.1fr_70px_1fr_1fr_1.2fr] border-b border-line bg-mist/60 px-5 py-3 text-[12.5px] font-semibold text-muted">
        <span>Prospect</span>
        <span>Étape</span>
        <span className="text-right">Lots</span>
        <span className="text-right">Potentiel / an</span>
        <span className="pl-4">Responsable</span>
        <span>Prochaine action</span>
      </div>
      {rows.map((p) => (
        <button key={p.id} onClick={() => onOpen(p.id)} className="grid w-full grid-cols-[1.6fr_1.1fr_70px_1fr_1fr_1.2fr] items-center border-b border-line px-5 py-3 text-left text-[13.5px] last:border-0 hover:bg-mist/50">
          <span className="truncate font-semibold">{p.name}</span>
          <span>
            <Status tone={p.stage === 'signe' ? 'ok' : p.stage === 'perdu' ? 'neutral' : p.stage === 'negociation' || p.stage === 'proposition' ? 'brand' : 'neutral'}>{stageOf(p.stage).label}</Status>
          </span>
          <span className="num text-right">{p.lots}</span>
          <span className="num text-right font-semibold">{eur(potentialFees(p))}</span>
          <span className="truncate pl-4 text-muted">{team.find((m) => m.id === p.assigneeId)?.name}</span>
          <span className={cn('truncate text-[12.5px]', overdue(p) ? 'font-semibold text-warn' : 'text-muted')}>{p.nextAction ? `${p.nextAction.label} · ${fmtDate(p.nextAction.date)}` : '—'}</span>
        </button>
      ))}
    </div>
  )
}

// ── Fiche d'opportunité ───────────────────────────────────────────
function ProspectSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const nav = useNavigate()
  const p = useStore((s) => s.prospects.find((x) => x.id === id))
  const team = useStore((s) => s.team)
  const buildings = useStore((s) => s.buildings)
  const update = useStore((s) => s.updateProspect)
  const addTask = useStore((s) => s.addTask)
  const toast = useStore((s) => s.toast)
  const me = useMe()
  const [note, setNote] = useState('')
  const [kind, setKind] = useState<'appel' | 'rdv' | 'email' | 'note'>('appel')
  const [tpl, setTpl] = useState('')
  const [confirmSign, setConfirmSign] = useState(false)
  const [converting, setConverting] = useState(false)
  const [next, setNext] = useState({ kind: 'relance' as 'appel' | 'rdv' | 'relance' | 'proposition', date: '2026-10-22', label: '' })
  useEffect(() => {
    setNote('')
    setTpl('')
  }, [id])
  if (!p) return <Sheet open={false} onClose={onClose}>{null}</Sheet>
  const b = buildings.find((x) => x.id === p.buildingId)
  const fees = potentialFees(p)
  const setStage = (s: GrowthStage) => {
    if (s === p.stage) return
    if (s === 'signe') return setConfirmSign(true)
    update(p.id, { stage: s }, { kind: 'note', text: `Étape : ${stageOf(s).label}` })
  }
  const template = MESSAGE_TEMPLATES.find((t) => t.id === tpl)
  const filled = template?.text.replace('{nom}', 'M. Davin').replace('{lots}', String(p.lots))

  return (
    <Sheet open={!!p} onClose={onClose} width={640} title={p.name} subtitle={`${p.kind === 'societe' ? 'Société' : 'Particulier'} · ${p.origin} · depuis le ${fmtDate(p.createdAt)}`}>
      <div className="space-y-7">
        <div className="flex flex-wrap gap-1.5">
          {STAGES.map((s) => (
            <button key={s.key} onClick={() => setStage(s.key)} className={cn('h-8 rounded-full border px-3 text-[12.5px] font-semibold transition', p.stage === s.key ? (s.key === 'perdu' ? 'border-line-strong bg-mist text-body' : 'border-navy bg-navy text-white') : 'border-line bg-white text-body hover:border-line-strong')}>
              {s.label}
            </button>
          ))}
        </div>

        {p.stage === 'signe' && !p.convertedOwnerId && (
          <div className="rounded-[20px] border border-ok/25 bg-ok-bg/60 p-5">
            <div className="text-[15px] font-bold text-ok">Mandat signé</div>
            <p className="mt-1 text-[13.5px] text-body">Créez le dossier de gestion : propriétaire, mandat et lots sont pré-remplis depuis cette fiche. Vous vérifiez avant de valider.</p>
            <Button variant="brand" className="mt-4" icon={<Building2 size={16} />} onClick={() => setConverting(true)}>
              Créer le dossier de gestion
            </Button>
          </div>
        )}
        {p.convertedOwnerId && (
          <button onClick={() => nav(`/proprietaires/${p.convertedOwnerId}`)} className="flex w-full items-center justify-between rounded-[20px] bg-ok-bg px-5 py-4 text-left text-[14px] font-semibold text-ok">
            Dossier de gestion créé · voir le propriétaire <ArrowRight size={16} />
          </button>
        )}

        <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-[14px]">
          <Info k="Contact" v={[p.email, p.phone].filter(Boolean).join(' · ') || 'À compléter'} />
          <Info k="Biens" v={b ? `${b.name} · ${p.units.length ? `lots ${p.units.join(', ')}` : `${p.lots} lots`}` : `${p.address ?? p.quartier} · ${p.lots} lots`} />
          <div>
            <div className="text-[12px] text-faint">Responsable</div>
            <select value={p.assigneeId} onChange={(e) => update(p.id, { assigneeId: e.target.value }, { kind: 'note', text: `Attribué à ${team.find((m) => m.id === e.target.value)?.name}` })} className="mt-0.5 w-full bg-transparent text-[14px] font-medium outline-none">
              {team.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <div className="text-[12px] text-faint">Priorité</div>
            <select value={p.priority} onChange={(e) => update(p.id, { priority: e.target.value as Prospect['priority'] })} className="mt-0.5 w-full bg-transparent text-[14px] font-medium outline-none">
              <option value="haute">Haute</option>
              <option value="normale">Normale</option>
              <option value="basse">Basse</option>
            </select>
          </div>
        </div>
        {p.notes && <p className="rounded-2xl bg-mist p-4 text-[13.5px] leading-relaxed text-body">{p.notes}</p>}
        {b ? (
          <button onClick={() => nav(`/immeubles/${b.id}`)} className="flex items-center gap-1.5 text-[13.5px] font-semibold text-brand">
            <Building2 size={14} /> Voir {b.name} : les lots du prospect y sont signalés
          </button>
        ) : (
          <p className="text-[12.5px] text-faint">Adresse non rattachée à un immeuble connu : pas de point sur la carte tant qu’elle n’est pas vérifiée.</p>
        )}

        <div className="rounded-[20px] border border-line p-5">
          <div className="text-[13px] font-semibold text-body">Potentiel du mandat</div>
          <div className="mt-3 grid grid-cols-3 gap-3">
            <Field label="Lots">
              <Input type="number" value={p.lots} onChange={(e) => update(p.id, { lots: Math.max(0, +e.target.value) })} />
            </Field>
            <Field label="Loyer / lot / mois">
              <Input type="number" value={p.rentEstimate} onChange={(e) => update(p.id, { rentEstimate: Math.max(0, +e.target.value) })} suffix="€" />
            </Field>
            <Field label="Honoraires">
              <Input type="number" step="0.5" value={p.rate} onChange={(e) => update(p.id, { rate: Math.max(0, +e.target.value) })} suffix="%" />
            </Field>
          </div>
          <div className="mt-4 flex items-end justify-between">
            <div>
              <div className="text-[12.5px] text-muted">Honoraires annuels potentiels</div>
              <div className="num text-[26px] font-bold tracking-[-0.03em] text-brand">{eur(fees)}</div>
            </div>
            <div className="text-right text-[12.5px] text-muted">
              {p.lots} × {eur(p.rentEstimate)} × 12 × {p.rate} %
              <br />
              Pondéré ({stageOf(p.stage).probability} %) : {eur(weightedFees(p))}
            </div>
          </div>
          <p className="mt-2 text-[11.5px] text-faint">Hypothèse de travail, modifiable, jamais un chiffre d’affaires garanti.</p>
        </div>

        <div>
          <div className="mb-3 text-[13px] font-semibold text-body">Prochaine action</div>
          {p.nextAction && (
            <div className={cn('mb-3 flex items-center justify-between rounded-2xl px-4 py-3 text-[13.5px]', overdue(p) ? 'bg-warn-bg text-warn' : 'bg-frost/60 text-electric')}>
              <span className="font-semibold">{p.nextAction.label}</span>
              <span>{fmtDate(p.nextAction.date)}</span>
            </div>
          )}
          <div className="grid grid-cols-[140px_150px_1fr_auto] gap-2">
            <Select value={next.kind} onChange={(e) => setNext({ ...next, kind: e.target.value as typeof next.kind })} className="!h-10 !text-[13.5px]">
              <option value="appel">Appel</option>
              <option value="rdv">Rendez-vous</option>
              <option value="relance">Relance</option>
              <option value="proposition">Proposition</option>
            </Select>
            <Input type="date" value={next.date} onChange={(e) => setNext({ ...next, date: e.target.value })} className="!h-10 !text-[13.5px]" />
            <Input value={next.label} onChange={(e) => setNext({ ...next, label: e.target.value })} placeholder="Ex. rappeler après le conseil" className="!h-10 !text-[13.5px]" />
            <Button
              disabled={!next.label.trim()}
              onClick={() => (
                update(p.id, { nextAction: { kind: next.kind, date: next.date, label: next.label.trim() } }, { kind: 'note', text: `Action planifiée : ${next.label.trim()} le ${fmtDate(next.date)}` }),
                addTask({ title: `${next.label.trim()} · ${p.name}`, kind: 'prospect', assigneeId: p.assigneeId, due: next.date, link: `/growth?p=${p.id}`, source: 'manuel' }),
                toast({ title: 'Action planifiée', description: `Tâche créée pour ${team.find((m) => m.id === p.assigneeId)?.name}` }),
                setNext({ ...next, label: '' })
              )}
            >
              Planifier
            </Button>
          </div>
        </div>

        <div>
          <div className="mb-3 text-[13px] font-semibold text-body">Historique des échanges</div>
          <div className="relative space-y-3.5 pl-5">
            <span className="absolute top-1 bottom-1 left-[5px] w-px bg-line" />
            {[...p.interactions].reverse().map((it, i) => (
              <div key={i} className="relative">
                <span className="absolute top-1.5 -left-5 h-[11px] w-[11px] rounded-full border-2 border-white bg-brand" />
                <div className="text-[13.5px]">{it.text}</div>
                <div className="text-[12px] text-faint">
                  {fmtDate(it.date)} · {{ appel: 'Appel', rdv: 'Rendez-vous', email: 'E-mail', note: 'Note', proposition: 'Proposition' }[it.kind]} · {it.by}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 flex gap-2">
            <Select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className="!h-11 !w-[150px] !text-[13.5px]">
              <option value="appel">Appel</option>
              <option value="rdv">Compte rendu de RDV</option>
              <option value="email">E-mail</option>
              <option value="note">Note</option>
            </Select>
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ce qui s’est dit" />
            <Button disabled={!note.trim()} onClick={() => (update(p.id, {}, { kind, text: note.trim() }), setNote(''))}>
              Ajouter
            </Button>
          </div>
        </div>

        <div>
          <div className="mb-3 flex items-center justify-between text-[13px] font-semibold text-body">
            <span>Documents et propositions</span>
            <button onClick={() => (update(p.id, { documents: [...p.documents, { name: `Proposition de mandat — ${p.name}.pdf`, date: TODAY }], stage: p.stage === 'nouveau' || p.stage === 'contact' || p.stage === 'rdv' ? 'proposition' : p.stage }, { kind: 'proposition', text: 'Proposition de mandat préparée' }), toast({ title: 'Proposition ajoutée', description: 'Document de démonstration · à envoyer vous-même' }))} className="flex items-center gap-1 text-brand">
              <Plus size={14} /> Proposition
            </button>
          </div>
          {p.documents.length === 0 && <div className="text-[13px] text-faint">Aucun document.</div>}
          {p.documents.map((d) => (
            <div key={d.name} className="flex items-center gap-2.5 py-1.5 text-[13.5px]">
              <FileText size={14} className="text-brand" />
              <span className="min-w-0 flex-1 truncate">{d.name}</span>
              <span className="text-[12px] text-faint">{fmtDate(d.date)}</span>
            </div>
          ))}
        </div>

        <div>
          <div className="mb-3 text-[13px] font-semibold text-body">Message préparé</div>
          <Select value={tpl} onChange={(e) => setTpl(e.target.value)} className="!h-11 !text-[13.5px]">
            <option value="">Choisir un modèle</option>
            {MESSAGE_TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </Select>
          {filled && (
            <div className="mt-3 rounded-2xl bg-mist p-4 text-[13.5px] leading-relaxed">
              {filled}
              <div className="mt-3 flex items-center justify-between">
                <span className="text-[11.5px] text-faint">Préparé, pas envoyé : copiez-le dans votre messagerie.</span>
                <Button size="sm" icon={<Copy size={13} />} onClick={() => (navigator.clipboard?.writeText(filled).catch(() => {}), update(p.id, {}, { kind: 'email', text: `Message préparé : ${template!.label}` }), toast({ title: 'Message copié' }))}>
                  Copier
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
      <ConfirmSign open={confirmSign} onClose={() => setConfirmSign(false)} onConfirm={() => (update(p.id, { stage: 'signe', nextAction: undefined }, { kind: 'note', text: `Mandat signé, confirmé par ${me.name}` }), setConfirmSign(false))} name={p.name} />
      <ConvertDialog p={p} open={converting} onClose={() => setConverting(false)} />
    </Sheet>
  )
}

function Info({ k, v }: { k: string; v: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[12px] text-faint">{k}</div>
      <div className="truncate font-medium">{v}</div>
    </div>
  )
}

function ConfirmSign({ open, onClose, onConfirm, name }: { open: boolean; onClose: () => void; onConfirm: () => void; name: string }) {
  const [ok, setOk] = useState(false)
  return (
    <Dialog open={open} onClose={onClose} width={460}>
      <h2 className="text-[22px] font-bold tracking-[-0.02em]">Confirmer le mandat signé</h2>
      <p className="mt-1.5 text-[14px] text-muted">LocMate ne fait pas signer le mandat : vous confirmez qu’il a été signé avec {name}, sur papier ou par un service de signature.</p>
      <label className="mt-5 flex cursor-pointer items-start gap-3 text-[14px]">
        <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#1f6bff]" /> Je confirme que le mandat de gestion est signé par les deux parties.
      </label>
      <Button variant="brand" className="mt-6 w-full" icon={<Check size={16} />} disabled={!ok} onClick={() => (onConfirm(), setOk(false))}>
        Confirmer
      </Button>
    </Dialog>
  )
}

function ConvertDialog({ p, open, onClose }: { p: Prospect; open: boolean; onClose: () => void }) {
  const nav = useNavigate()
  const owners = useStore((s) => s.owners)
  const buildings = useStore((s) => s.buildings)
  const convert = useStore((s) => s.convertProspect)
  const toast = useStore((s) => s.toast)
  const b = buildings.find((x) => x.id === p.buildingId)
  const [d, setD] = useState({ name: p.name, email: p.email ?? '', phone: p.phone ?? '', address: b ? `${b.address}, 98000 Monaco` : p.address ?? '', kind: p.kind, rate: p.rate, units: p.units, rent: p.rentEstimate })
  useEffect(() => setD({ name: p.name, email: p.email ?? '', phone: p.phone ?? '', address: b ? `${b.address}, 98000 Monaco` : p.address ?? '', kind: p.kind, rate: p.rate, units: p.units, rent: p.rentEstimate }), [p.id, open])
  const norm = (x: string) => x.trim().toLowerCase()
  const dup = useMemo(() => owners.find((o) => (d.email && norm(o.email) === norm(d.email)) || norm(o.name) === norm(d.name)), [owners, d.email, d.name])
  const go = () => {
    const r = convert(p.id, d)
    toast({ title: 'Dossier de gestion créé', description: `${r.existing ? 'Propriétaire existant rattaché' : 'Nouveau propriétaire'} · ${r.lots.length} lot(s) ajouté(s) · origine Growth tracée` })
    onClose()
    nav(b ? `/immeubles/${b.id}` : `/proprietaires/${r.ownerId}`)
  }
  return (
    <Dialog open={open} onClose={onClose} width={540}>
      <h2 className="text-[22px] font-bold tracking-[-0.02em]">Créer le dossier de gestion</h2>
      <p className="mt-1.5 text-[14px] text-muted">Repris de la fiche prospect. Vérifiez avant de valider : le propriétaire, son mandat et ses lots rejoignent votre portefeuille.</p>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Field label="Propriétaire" className="col-span-2">
          <Input value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
        </Field>
        <Field label="E-mail">
          <Input value={d.email} onChange={(e) => setD({ ...d, email: e.target.value })} />
        </Field>
        <Field label="Téléphone">
          <Input value={d.phone} onChange={(e) => setD({ ...d, phone: e.target.value })} />
        </Field>
        <Field label="Adresse" className="col-span-2">
          <Input value={d.address} onChange={(e) => setD({ ...d, address: e.target.value })} />
        </Field>
        <Field label="Honoraires du mandat">
          <Input type="number" step="0.5" value={d.rate} onChange={(e) => setD({ ...d, rate: +e.target.value })} suffix="% TTC" />
        </Field>
        <Field label="Loyer estimé par lot">
          <Input type="number" value={d.rent} onChange={(e) => setD({ ...d, rent: +e.target.value })} suffix="€" />
        </Field>
      </div>
      {b ? (
        <div className="mt-4 rounded-2xl bg-mist p-4 text-[13.5px]">
          <div className="font-semibold">Lots créés dans {b.name}</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {p.units.map((u) => (
              <label key={u} className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[13px]">
                <input type="checkbox" checked={d.units.includes(u)} onChange={() => setD({ ...d, units: d.units.includes(u) ? d.units.filter((x) => x !== u) : [...d.units, u] })} className="accent-[#1f6bff]" /> {u}
              </label>
            ))}
          </div>
        </div>
      ) : (
        <div className="mt-4 rounded-2xl bg-mist p-4 text-[13px] text-muted">Immeuble non encore connu : le propriétaire et son mandat sont créés, les biens s’ajoutent ensuite depuis « Nouveau bien ».</div>
      )}
      {dup && <div className="mt-3 rounded-2xl bg-warn-bg px-4 py-3 text-[13px] text-body">Propriétaire déjà présent : <b>{dup.name}</b>. Il sera rattaché, sans doublon.</div>}
      <Button variant="brand" className="mt-6 w-full" disabled={!d.name.trim()} onClick={go}>
        Valider et créer le dossier
      </Button>
    </Dialog>
  )
}

function NewProspect({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const add = useStore((s) => s.addProspect)
  const team = useStore((s) => s.team)
  const buildings = useStore((s) => s.buildings)
  const lots = useStore((s) => s.lots)
  const me = useMe()
  const toast = useStore((s) => s.toast)
  const blank = { name: '', kind: 'personne' as Prospect['kind'], email: '', phone: '', origin: 'Recommandation' as Origin, quartier: 'Monte-Carlo' as Quartier, buildingId: '', units: [] as string[], lots: 1, rent: 5000, rate: 6, assigneeId: me.id }
  const [f, setF] = useState(blank)
  useEffect(() => {
    if (open) setF({ ...blank, assigneeId: me.id })
  }, [open])
  const b = buildings.find((x) => x.id === f.buildingId)
  const free = b ? Array.from({ length: b.floors }, (_, i) => i + 1).flatMap((fl) => Array.from({ length: b.perFloor }, (_, k) => `${fl}${'ABC'[k]}`)).filter((u) => !lots.some((l) => l.buildingId === b.id && l.number === u)) : []
  const save = () => {
    const id = add({ name: f.name.trim(), kind: f.kind, email: f.email || undefined, phone: f.phone || undefined, origin: f.origin, quartier: b?.quartier ?? f.quartier, buildingId: b?.id, units: f.units, lots: f.units.length || f.lots, rentEstimate: f.rent, rate: f.rate, assigneeId: f.assigneeId, stage: 'nouveau', priority: 'normale', nextAction: { kind: 'appel', date: '2026-10-21', label: 'Premier appel' }, lastContact: TODAY, notes: '' })
    toast({ title: 'Prospect ajouté', description: 'Premier appel planifié le 21 octobre' })
    onCreated(id)
  }
  return (
    <Dialog open={open} onClose={onClose} width={560}>
      <h2 className="text-[22px] font-bold tracking-[-0.02em]">Nouveau prospect propriétaire</h2>
      <p className="mt-1.5 text-[14px] text-muted">Saisi par vous, à partir d’un contact que vous avez eu. Aucune donnée n’est récupérée automatiquement.</p>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Field label="Nom" className="col-span-2">
          <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Ex. M. Olivier Grimaldi" />
        </Field>
        <Field label="E-mail">
          <Input value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        </Field>
        <Field label="Téléphone">
          <Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        </Field>
        <Field label="Origine du contact">
          <Select value={f.origin} onChange={(e) => setF({ ...f, origin: e.target.value as Origin })}>
            {(['Recommandation', 'Copropriété gérée', 'Appel entrant', 'Site web', 'Réseau', 'Salon'] as Origin[]).map((o) => (
              <option key={o}>{o}</option>
            ))}
          </Select>
        </Field>
        <Field label="Responsable">
          <Select value={f.assigneeId} onChange={(e) => setF({ ...f, assigneeId: e.target.value })}>
            {team.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Immeuble (s’il est déjà sur la carte)" className="col-span-2">
          <Select value={f.buildingId} onChange={(e) => setF({ ...f, buildingId: e.target.value, units: [] })}>
            <option value="">Autre adresse · pas de point sur la carte</option>
            {buildings.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} · {x.quartier}
              </option>
            ))}
          </Select>
        </Field>
        {b ? (
          <div className="col-span-2 flex flex-wrap gap-1.5">
            {free.map((u) => (
              <button key={u} onClick={() => setF({ ...f, units: f.units.includes(u) ? f.units.filter((x) => x !== u) : [...f.units, u] })} className={cn('h-8 rounded-full border px-3 text-[12.5px] font-semibold', f.units.includes(u) ? 'border-brand bg-frost text-electric' : 'border-line text-body')}>
                {u}
              </button>
            ))}
          </div>
        ) : (
          <Field label="Quartier">
            <Select value={f.quartier} onChange={(e) => setF({ ...f, quartier: e.target.value as Quartier })}>
              {QUARTIERS.map((q) => (
                <option key={q}>{q}</option>
              ))}
            </Select>
          </Field>
        )}
        {!b && (
          <Field label="Nombre de lots">
            <Input type="number" value={f.lots} onChange={(e) => setF({ ...f, lots: Math.max(1, +e.target.value) })} />
          </Field>
        )}
        <Field label="Loyer estimé / lot / mois">
          <Input type="number" value={f.rent} onChange={(e) => setF({ ...f, rent: +e.target.value })} suffix="€" />
        </Field>
        <Field label="Taux d’honoraires envisagé">
          <Input type="number" step="0.5" value={f.rate} onChange={(e) => setF({ ...f, rate: +e.target.value })} suffix="%" />
        </Field>
      </div>
      <Button variant="brand" className="mt-6 w-full" disabled={f.name.trim().length < 2} onClick={save}>
        Ajouter le prospect
      </Button>
    </Dialog>
  )
}

