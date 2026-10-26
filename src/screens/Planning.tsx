/**
 * Planning de l'agence : rendez-vous, interventions, tâches et échéances au même endroit.
 * Vues Semaine, Équipe (une ligne par collaborateur, absences et remplaçants) et Liste ;
 * à droite, ce qui attend encore une date.
 */
import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { TODAY, addDays } from '../data/seed'
import { ROLES } from '../data/team'
import { KIND_META, dayLabel, minutesOf, mondayOf, useToPlan, usePlanEvents, type PlanEvent } from '../lib/planning'
import { absenceOf } from '../lib/team'
import { useMe, usePlanHas, useStore } from '../store/store'
import { Avatar, Button, Seg, cn } from '../ui/kit'
import { AppointmentDialog, EventSheet, KindDot, type NewApptPreset } from '../ui/PlanningKit'
import { Page, PageHead } from '../ui/Shell'

type View = 'semaine' | 'equipe' | 'liste'
const H0 = 8
const H1 = 20
const RH = 52

export default function Planning() {
  const [params, setParams] = useSearchParams()
  const me = useMe()
  const canTeam = usePlanHas('team_management')
  const team = useStore((s) => s.team)
  const absences = useStore((s) => s.absences)
  const lots = useStore((s) => s.lots)
  const lotManager = useStore((s) => s.lotManager)
  const buildingManager = useStore((s) => s.buildingManager)
  const buildingBackup = useStore((s) => s.buildingBackup)
  const all = usePlanEvents()
  const toPlan = useToPlan()
  const view = ((params.get('vue') as View) ?? 'semaine') === 'equipe' && !canTeam ? 'semaine' : ((params.get('vue') as View) ?? 'semaine')
  const member = params.get('membre') ?? 'tous'
  const week = mondayOf(params.get('semaine') ?? TODAY)
  const set = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => (v === null ? p.delete(k) : p.set(k, v)))
    setParams(p, { replace: true })
  }
  const [open, setOpen] = useState<PlanEvent | null>(null)
  const [preset, setPreset] = useState<NewApptPreset>(null)
  const events = useMemo(() => all.filter((e) => member === 'tous' || e.assigneeId === member || e.replacedBy === member || (!e.assigneeId && member === me.id)), [all, member, me.id])
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i))
  const teamState = { lots, lotManager, buildingManager, buildingBackup, absences }
  const field = team.filter((m) => m.role !== 'comptable')
  const current = open ? (all.find((e) => e.id === open.id) ?? open) : null

  return (
    <Page width={1240}>
      <PageHead
        title="Planning"
        subtitle="Rendez-vous, interventions, tâches et échéances de l’agence, au même endroit."
        right={
          <div className="flex flex-wrap items-center gap-2">
            <Seg
              value={view}
              onChange={(v) => set({ vue: v })}
              items={[{ value: 'semaine' as View, label: 'Semaine' }, ...(canTeam ? [{ value: 'equipe' as View, label: 'Équipe' }] : []), { value: 'liste' as View, label: 'Liste' }]}
            />
            <Button variant="brand" onClick={() => setPreset({ date: TODAY })} data-testid="new-appointment">
              + Rendez-vous
            </Button>
          </div>
        }
      />
      <div className="-mt-4 mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <Button size="sm" onClick={() => set({ semaine: addDays(week, -7) })} aria-label="Semaine précédente">
            ‹
          </Button>
          <Button size="sm" onClick={() => set({ semaine: null })}>
            Aujourd’hui
          </Button>
          <Button size="sm" onClick={() => set({ semaine: addDays(week, 7) })} aria-label="Semaine suivante">
            ›
          </Button>
          <span className="ml-2 text-[15px] font-bold">
            {dayLabel(week, { day: 'numeric', month: 'long' })} – {dayLabel(addDays(week, 6), { day: 'numeric', month: 'long', year: 'numeric' })}
          </span>
        </div>
        {view !== 'equipe' && canTeam && (
          <div className="flex flex-wrap gap-1.5" data-testid="member-filter">
            {[{ id: 'tous', name: 'Toute l’équipe', hue: 220 }, ...team].map((m) => (
              <button key={m.id} onClick={() => set({ membre: m.id === 'tous' ? null : m.id })} className={cn('flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-semibold', member === m.id ? 'border-navy bg-navy text-white' : 'border-[#dfe4ee] bg-white text-ink')}>
                {m.id !== 'tous' && <Avatar name={m.name} hue={m.hue} size={18} />}
                {m.id === 'tous' ? m.name : m.name.split(' ')[0]}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_270px]">
        <div className="min-w-0">
          {view === 'semaine' && <WeekView days={days} events={events} onOpen={setOpen} onSlot={(date, start) => setPreset({ date, start, assigneeId: member !== 'tous' ? member : undefined })} />}
          {view === 'equipe' && (
            <TeamView
              days={days.slice(0, 5)}
              members={field}
              events={all}
              absentOn={(id, d) => absenceOf(teamState, id, d)}
              nameOf={(id) => team.find((m) => m.id === id)?.name ?? ''}
              onOpen={setOpen}
              onSlot={(assigneeId, date) => setPreset({ date, assigneeId })}
            />
          )}
          {view === 'liste' && <ListView events={events.filter((e) => e.date >= week && e.date <= addDays(week, 20))} onOpen={setOpen} />}
        </div>
        <ToPlanPanel items={toPlan} onPlan={(p) => setPreset({ type: 'edl', lotId: p.lotId, date: addDays(TODAY, 1) })} />
      </div>
      <EventSheet ev={current} onClose={() => setOpen(null)} />
      <AppointmentDialog preset={preset} onClose={() => setPreset(null)} />
    </Page>
  )
}

function Block({ e, onOpen, compact }: { e: PlanEvent; onOpen: (e: PlanEvent) => void; compact?: boolean }) {
  const m = KIND_META[e.kind]
  return (
    <button onClick={(x) => (x.stopPropagation(), onOpen(e))} className={cn('block w-full overflow-hidden rounded-lg border-l-[3px] px-2 py-1 text-left', m.bg, m.border, e.done && 'opacity-55')} data-testid="plan-event">
      <span className={cn('block text-[11px] font-bold', m.text)}>{e.start ?? 'Journée'}</span>
      <span className={cn('block font-bold leading-tight text-ink', compact ? 'truncate text-[12px]' : 'text-[12.5px]')}>{e.title}</span>
      {!compact && <span className="block truncate text-[11px] text-muted">{e.sub}</span>}
    </button>
  )
}

function WeekView({ days, events, onOpen, onSlot }: { days: string[]; events: PlanEvent[]; onOpen: (e: PlanEvent) => void; onSlot: (date: string, start: string) => void }) {
  const hours = Array.from({ length: H1 - H0 }, (_, i) => H0 + i)
  const nowTop = ((10.5 - H0) * 60 * RH) / 60
  return (
    <section className="card overflow-hidden" data-testid="week-view">
      <div className="grid grid-cols-[52px_repeat(7,minmax(0,1fr))] border-b border-[#eef1f6]">
        <div />
        {days.map((d) => (
          <div key={d} className={cn('border-l border-[#eef1f6] py-2 text-center', d === TODAY && 'bg-[#f8faff]')}>
            <div className="text-[12px] text-muted capitalize">{dayLabel(d, { weekday: 'short' })}</div>
            <div className={cn('mx-auto mt-0.5 flex h-8 w-8 items-center justify-center rounded-full text-[15px] font-extrabold', d === TODAY && 'bg-navy text-white')}>{Number(d.slice(8))}</div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-[52px_repeat(7,minmax(0,1fr))] border-b border-[#eef1f6] bg-[#fbfcfe]">
        <div className="pt-2 pr-2 text-right text-[11px] text-muted">Journée</div>
        {days.map((d) => (
          <div key={d} className="min-h-[44px] space-y-1 border-l border-[#eef1f6] p-1">
            {events
              .filter((e) => e.date === d && !e.start)
              .slice(0, 3)
              .map((e) => (
                <Block key={e.id} e={e} onOpen={onOpen} compact />
              ))}
            {events.filter((e) => e.date === d && !e.start).length > 3 && <div className="px-1 text-[11px] font-semibold text-muted">+ {events.filter((e) => e.date === d && !e.start).length - 3}</div>}
          </div>
        ))}
      </div>
      <div className="relative grid grid-cols-[52px_repeat(7,minmax(0,1fr))]">
        <div>
          {hours.map((h) => (
            <div key={h} className="-translate-y-2 pr-2 text-right text-[11px] text-muted" style={{ height: RH }}>
              {h}:00
            </div>
          ))}
        </div>
        {days.map((d) => (
          <div key={d} className={cn('relative border-l border-[#eef1f6]', d === TODAY && 'bg-[#f8faff]')} style={{ height: hours.length * RH }}>
            {hours.map((h) => (
              <button key={h} onClick={() => onSlot(d, `${String(h).padStart(2, '0')}:00`)} className="absolute inset-x-0 border-t border-[#f1f3f8] hover:bg-frost/50" style={{ top: (h - H0) * RH, height: RH }} aria-label={`Ajouter un rendez-vous le ${d} à ${h} h`} />
            ))}
            {events
              .filter((e) => e.date === d && e.start)
              .map((e) => {
                const top = ((minutesOf(e.start!) - H0 * 60) * RH) / 60
                const h = Math.max(((minutesOf(e.end ?? e.start!) - minutesOf(e.start!)) * RH) / 60, 34)
                return (
                  <div key={e.id} className="absolute inset-x-1 z-10" style={{ top: Math.max(0, top) + 1, height: h - 2 }}>
                    <div className="h-full [&>button]:h-full">
                      <Block e={e} onOpen={onOpen} />
                    </div>
                  </div>
                )
              })}
            {d === TODAY && <div className="pointer-events-none absolute inset-x-0 z-[5] h-0.5 bg-[#b42318]" style={{ top: nowTop }} />}
          </div>
        ))}
      </div>
    </section>
  )
}

function TeamView({ days, members, events, absentOn, nameOf, onOpen, onSlot }: { days: string[]; members: { id: string; name: string; hue: number; role: keyof typeof ROLES }[]; events: PlanEvent[]; absentOn: (id: string, d: string) => { replacementId: string } | undefined; nameOf: (id: string) => string; onOpen: (e: PlanEvent) => void; onSlot: (assigneeId: string, date: string) => void }) {
  const absentNow = members.map((m) => ({ m, abs: days.map((d) => absentOn(m.id, d)).find(Boolean) })).filter((x) => x.abs)
  return (
    <div className="space-y-3" data-testid="team-view">
      {absentNow.map(({ m, abs }) => (
        <div key={m.id} className="rounded-xl bg-[#fff4e0] px-4 py-2.5 text-[13.5px]">
          <b className="text-[#9a5a00]">{m.name} est absent cette semaine.</b> Ses rendez-vous sont repris par {nameOf(abs!.replacementId)}, son remplaçant.
        </div>
      ))}
      <section className="card overflow-x-auto">
        <div className="min-w-[760px]">
          <div className="grid grid-cols-[200px_repeat(5,minmax(0,1fr))] border-b border-[#eef1f6] bg-[#fbfcfe] text-[12.5px] font-semibold">
            <div className="px-4 py-2.5 text-[#6b7487]">Collaborateur · semaine</div>
            {days.map((d) => (
              <div key={d} className={cn('border-l border-[#eef1f6] px-3 py-2.5 capitalize', d === TODAY && 'text-electric')}>
                {dayLabel(d)}
              </div>
            ))}
          </div>
          {members.map((m) => {
            const mine = events.filter((e) => days.includes(e.date) && (e.replacedBy ? e.replacedBy === m.id : e.assigneeId === m.id))
            const load = mine.filter((e) => e.start).length
            return (
              <div key={m.id} className="grid min-h-[96px] grid-cols-[200px_repeat(5,minmax(0,1fr))] border-b border-[#f1f3f8] last:border-0" data-testid="team-row">
                <div className="flex gap-2.5 px-4 py-3">
                  <Avatar name={m.name} hue={m.hue} size={32} />
                  <div className="min-w-0">
                    <div className="truncate text-[14px] font-bold">{m.name}</div>
                    <div className="text-[12px] text-muted">{ROLES[m.role].short}</div>
                    <div className="mt-1.5 text-[12px] text-[#6b7487]">
                      {load} rendez-vous · {mine.length - load} à faire
                    </div>
                  </div>
                </div>
                {days.map((d) => {
                  const abs = absentOn(m.id, d)
                  const list = mine.filter((e) => e.date === d)
                  return (
                    <div key={d} onClick={() => !abs && onSlot(m.id, d)} className={cn('cursor-pointer space-y-1 border-l border-[#eef1f6] p-1.5 hover:bg-frost/30', d === TODAY && 'bg-[#f8faff]')}>
                      {abs ? (
                        <div className="flex h-full min-h-[80px] flex-col items-center justify-center rounded-lg bg-[repeating-linear-gradient(135deg,#f6f8fc,#f6f8fc_8px,#eef1f6_8px,#eef1f6_16px)] p-2 text-center text-[12px] text-muted">
                          <b className="text-ink">Absent</b>remplacé par {nameOf(abs.replacementId).split(' ')[0]}
                        </div>
                      ) : (
                        list.map((e) => <Block key={e.id} e={e} onOpen={onOpen} compact />)
                      )}
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      </section>
      <p className="text-[12px] text-[#6b7487]">Touchez une case pour ajouter un rendez-vous à cette personne ce jour-là ; ouvrez un rendez-vous pour le réattribuer.</p>
    </div>
  )
}

function ListView({ events, onOpen }: { events: PlanEvent[]; onOpen: (e: PlanEvent) => void }) {
  const dates = [...new Set(events.map((e) => e.date))]
  return (
    <section className="card overflow-hidden" data-testid="list-view">
      {dates.length === 0 && <div className="px-5 py-8 text-center text-[14px] text-muted">Rien de prévu sur cette période.</div>}
      {dates.map((d) => (
        <div key={d}>
          <div className={cn('border-b border-[#eef1f6] bg-[#fbfcfe] px-5 py-2 text-[13px] font-bold capitalize', d === TODAY && 'text-electric')}>{d === TODAY ? 'Aujourd’hui · ' : ''}{dayLabel(d, { weekday: 'long', day: 'numeric', month: 'long' })}</div>
          {events
            .filter((e) => e.date === d)
            .map((e) => (
              <button key={e.id} onClick={() => onOpen(e)} className="flex w-full items-center gap-3 border-b border-[#f1f3f8] px-5 py-2.5 text-left last:border-0 hover:bg-mist/50">
                <span className="w-14 shrink-0 text-[13px] font-bold">{e.start ?? 'Journée'}</span>
                <KindDot kind={e.kind} />
                <span className="min-w-0 flex-1">
                  <span className={cn('block truncate text-[14px] font-semibold', e.done && 'text-faint line-through')}>{e.title}</span>
                  <span className="block truncate text-[12.5px] text-muted">{e.sub}</span>
                </span>
                <span className="text-[12px] text-muted">{KIND_META[e.kind].label}</span>
              </button>
            ))}
        </div>
      ))}
    </section>
  )
}

function ToPlanPanel({ items, onPlan }: { items: ReturnType<typeof useToPlan>; onPlan: (p: ReturnType<typeof useToPlan>[number]) => void }) {
  const nav = useNavigate()
  return (
    <aside className="card bg-[#fbfcfe] p-4" data-testid="to-plan">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[17px] font-bold">À planifier</h2>
        <span className="text-[13px] text-muted">{items.length}</span>
      </div>
      <p className="mt-0.5 mb-3 text-[12.5px] text-muted">Ce qui attend encore une date.</p>
      {items.length === 0 && <div className="text-[13px] text-muted">Tout est planifié.</div>}
      <div className="space-y-2">
        {items.slice(0, 6).map((p) => (
          <div key={p.id} className="rounded-xl border border-dashed border-[#c7cfdd] bg-white p-3">
            <div className="flex items-center gap-1.5 text-[13.5px] font-bold">
              <KindDot kind={p.kind} /> {p.title}
            </div>
            <div className="mt-0.5 text-[12px] text-muted">{p.sub}</div>
            <button onClick={() => (p.ticketId ? nav(`/interventions?id=${p.ticketId}`) : onPlan(p))} className={cn('mt-2 text-[12.5px] font-bold', p.ready ? 'text-brand' : 'text-[#6b7487]')}>
              {p.ticketId ? (p.ready ? 'Fixer le rendez-vous →' : 'Voir l’incident →') : 'Planifier →'}
            </button>
          </div>
        ))}
      </div>
    </aside>
  )
}
