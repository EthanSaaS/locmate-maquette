/**
 * Planning dans l'application de l'agence : carte d'accueil, journée, fiche d'un rendez-vous.
 * Mêmes composants visuels que le reste de l'application mobile (cartes blanches arrondies, en-tête « Back »).
 */
import { ArrowLeft, CalendarDays, ChevronRight, FileText, MapPin, Phone } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { TODAY, addDays } from '../data/seed'
import { KIND_META, dayLabel, mondayOf, usePlanEvents, type PlanEvent } from '../lib/planning'
import { useMe, useStore } from '../store/store'
import { cn } from './kit'
import { KindDot } from './PlanningKit'

function WeekStrip({ events, day, onDay }: { events: PlanEvent[]; day: string; onDay: (d: string) => void }) {
  const mon = mondayOf(day)
  const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i))
  return (
    <div className="grid grid-cols-7">
      {days.map((d) => {
        const on = d === day
        const kinds = [...new Set(events.filter((e) => e.date === d).map((e) => e.kind))].slice(0, 3)
        return (
          <button key={d} onClick={() => onDay(d)} className="flex flex-col items-center gap-1 text-[11px] text-muted capitalize" aria-label={dayLabel(d, { weekday: 'long', day: 'numeric' })}>
            {dayLabel(d, { weekday: 'short' }).replace('.', '')}
            <span className={cn('flex h-8 w-8 items-center justify-center rounded-full text-[14px] font-bold', on ? 'bg-navy text-white' : d === TODAY ? 'text-brand' : 'text-ink')}>{Number(d.slice(8))}</span>
            <span className="flex h-1 gap-0.5">
              {kinds.map((k) => (
                <span key={k} className={cn('h-1 w-1 rounded-full', KIND_META[k].dot)} />
              ))}
            </span>
          </button>
        )
      })}
    </div>
  )
}

function Line({ e, onOpen }: { e: PlanEvent; onOpen: (e: PlanEvent) => void }) {
  return (
    <button onClick={() => onOpen(e)} className="flex w-full items-center gap-3 border-b border-line py-2.5 text-left last:border-0" data-testid="m-plan-event">
      <span className="w-11 shrink-0 text-[12.5px] font-bold">{e.start ?? 'Journée'}</span>
      <KindDot kind={e.kind} />
      <span className="min-w-0 flex-1">
        <span className={cn('block truncate text-[13.5px] font-semibold', e.done && 'text-faint line-through')}>{e.title}</span>
        <span className="block truncate text-[11.5px] text-muted">{e.sub}</span>
      </span>
    </button>
  )
}

/** Rendez-vous à heure fixe d'abord, puis ce qui est « dans la journée ». */
export const timedFirst = (a: PlanEvent, b: PlanEvent) => Number(!a.start) - Number(!b.start) || (a.start ?? '').localeCompare(b.start ?? '')
export const mine = (e: PlanEvent, me: string) => (e.replacedBy ?? e.assigneeId) === me || !e.assigneeId

/** Accueil : la semaine et le programme du jour, en tête de page. */
export function PlanningCard({ onOpen, onAll }: { onOpen: (e: PlanEvent) => void; onAll: () => void }) {
  const me = useMe()
  const all = usePlanEvents().filter((e) => mine(e, me.id))
  const [day, setDay] = useState(TODAY)
  const list = all.filter((e) => e.date === day).sort(timedFirst)
  return (
    <div className="mb-4 rounded-[20px] bg-white px-4 pt-3.5 pb-2 shadow-[var(--shadow-card)]" data-testid="m-planning-card">
      <div className="mb-2.5 flex items-center justify-between">
        <span className="text-[16px] font-bold">{day === TODAY ? 'Aujourd’hui' : dayLabel(day, { weekday: 'long', day: 'numeric' })}</span>
        <button onClick={onAll} className="flex items-center text-[12.5px] font-semibold text-brand">
          Planning <ChevronRight size={14} />
        </button>
      </div>
      <WeekStrip events={all} day={day} onDay={setDay} />
      <div className="mt-1.5">
        {list.length === 0 && <div className="py-3 text-center text-[13px] text-muted">Rien de prévu ce jour-là.</div>}
        {list.slice(0, 4).map((e) => (
          <Line key={e.id} e={e} onOpen={onOpen} />
        ))}
        {list.length > 4 && (
          <button onClick={onAll} className="w-full py-2 text-[12.5px] font-semibold text-brand">
            + {list.length - 4} autre{list.length - 4 > 1 ? 's' : ''}
          </button>
        )}
      </div>
    </div>
  )
}

/** Écran Planning : Moi / Toute l'équipe / À planifier. */
export function MobilePlanningView({ onBack, onOpen, onNew }: { onBack: () => void; onOpen: (e: PlanEvent) => void; onNew: () => void }) {
  const me = useMe()
  const team = useStore((s) => s.team)
  const all = usePlanEvents()
  const [who, setWho] = useState<'moi' | 'equipe'>('moi')
  const [day, setDay] = useState(TODAY)
  const evs = all.filter((e) => who === 'equipe' || mine(e, me.id))
  const list = evs.filter((e) => e.date === day).sort(timedFirst)
  return (
    <>
      <div className="flex shrink-0 items-center gap-3 border-b border-line bg-white/90 px-4 pt-5 pb-3 backdrop-blur md:pt-14">
        <button onClick={onBack} className="flex h-9 w-9 items-center justify-center rounded-full bg-mist" aria-label="Retour">
          <ArrowLeft size={18} />
        </button>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[16px] font-bold">Planning</div>
          <div className="truncate text-[12px] text-muted capitalize">{dayLabel(day, { weekday: 'long', day: 'numeric', month: 'long' })}</div>
        </div>
        <button onClick={onNew} className="btn-brand flex h-9 items-center rounded-full px-3.5 text-[13px] font-semibold text-white">
          + Rendez-vous
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-10" data-testid="m-planning">
        <div className="flex gap-1 rounded-full bg-white p-1 shadow-[var(--shadow-card)]">
          {(
            [
              ['moi', 'Moi'],
              ['equipe', 'Toute l’équipe'],
            ] as const
          ).map(([k, l]) => (
            <button key={k} onClick={() => setWho(k)} className={cn('h-8 flex-1 rounded-full text-[13px] font-semibold', who === k ? 'bg-navy text-white' : 'text-muted')}>
              {l}
            </button>
          ))}
        </div>
        <div className="mt-3 rounded-[20px] bg-white px-2 py-3 shadow-[var(--shadow-card)]">
          <WeekStrip events={evs} day={day} onDay={setDay} />
        </div>
        <div className="mt-4 space-y-2.5">
          {list.length === 0 && <div className="rounded-[20px] bg-white px-4 py-6 text-center text-[13.5px] text-muted shadow-[var(--shadow-card)]">Rien de prévu ce jour-là.</div>}
          {list.map((e) => {
            const m = team.find((x) => x.id === (e.replacedBy ?? e.assigneeId))
            return (
              <button key={e.id} onClick={() => onOpen(e)} className={cn('flex w-full gap-3 rounded-[20px] border-l-4 bg-white px-4 py-3 text-left shadow-[var(--shadow-card)]', KIND_META[e.kind].border)} data-testid="m-plan-event">
                <span className="w-11 shrink-0 pt-0.5 text-[13px] font-bold">{e.start ?? 'Journée'}</span>
                <span className="min-w-0 flex-1">
                  <span className={cn('block text-[14px] font-semibold', e.done && 'text-faint line-through')}>{e.title}</span>
                  <span className="block truncate text-[12px] text-muted">{e.sub}</span>
                  {who === 'equipe' && m && <span className="mt-1 block text-[11.5px] font-semibold text-brand">{m.name}{e.replacedBy ? ' · remplaçant' : ''}</span>}
                </span>
                <ChevronRight size={16} className="mt-1 text-faint" />
              </button>
            )
          })}
        </div>
      </div>
    </>
  )
}

/** Fiche d'un rendez-vous sur le terrain : itinéraire, appel, documents, actions. */
export function MobileEventView({ ev, onBack }: { ev: PlanEvent; onBack: () => void }) {
  const nav = useNavigate()
  const appt = useStore((s) => s.appointments.find((a) => a.id === ev.appointmentId))
  const update = useStore((s) => s.updateAppointment)
  const toggleTask = useStore((s) => s.toggleTask)
  const lot = useStore((s) => s.lots.find((l) => l.id === ev.lotId))
  const b = useStore((s) => s.buildings.find((x) => x.id === lot?.buildingId))
  const tenant = useStore((s) => s.tenants.find((t) => t.id === (ev.tenantId ?? lot?.tenantId)))
  const docs = useStore((s) => s.documents).filter((d) => d.lotId && d.lotId === ev.lotId).slice(0, 3)
  const toast = useStore((s) => s.toast)
  const meta = KIND_META[ev.kind]
  return (
    <>
      <div className="flex shrink-0 items-center gap-3 border-b border-line bg-white/90 px-4 pt-5 pb-3 backdrop-blur md:pt-14">
        <button onClick={onBack} className="flex h-9 w-9 items-center justify-center rounded-full bg-mist" aria-label="Retour">
          <ArrowLeft size={18} />
        </button>
        <div className="min-w-0">
          <div className="truncate text-[16px] font-bold">{ev.title}</div>
          <div className="truncate text-[12px] text-muted">
            {dayLabel(ev.date, { weekday: 'long', day: 'numeric', month: 'long' })}
            {ev.start ? ` · ${ev.start.replace(':', ' h ')}${ev.end ? ` – ${ev.end.replace(':', ' h ')}` : ''}` : ''}
          </div>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-10" data-testid="m-event">
        <span className={cn('inline-flex h-6 items-center rounded-full px-2.5 text-[12px] font-semibold', meta.bg, meta.text)}>{meta.label}</span>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <button onClick={() => toast({ title: 'Itinéraire', description: `${b?.address ?? ''} · ouverture de Plans (simulation)` })} className="flex flex-col items-center gap-1.5 rounded-[20px] bg-white py-3 text-[12px] font-semibold shadow-[var(--shadow-card)]">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-frost text-brand"><MapPin size={17} /></span>Itinéraire
          </button>
          <a href={tenant?.phone ? `tel:${tenant.phone}` : undefined} className="flex flex-col items-center gap-1.5 rounded-[20px] bg-white py-3 text-[12px] font-semibold shadow-[var(--shadow-card)]">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-frost text-brand"><Phone size={17} /></span>Appeler
          </a>
          <button onClick={() => (ev.lotId ? nav(`/biens/${ev.lotId}`) : undefined)} className="flex flex-col items-center gap-1.5 rounded-[20px] bg-white py-3 text-[12px] font-semibold shadow-[var(--shadow-card)]">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-frost text-brand"><CalendarDays size={17} /></span>Le bien
          </button>
        </div>
        <div className="mt-3 overflow-hidden rounded-[20px] bg-white px-4 shadow-[var(--shadow-card)]">
          {[
            ['Lieu', b ? `${b.address} · ${lot?.number}` : 'À l’agence'],
            ['Avec', appt?.withName ?? (tenant ? `${tenant.firstName} ${tenant.lastName}` : '—')],
            ['Statut', appt ? (appt.status === 'fait' ? 'Fait' : appt.tenantConfirmed ? 'Confirmé par le locataire' : appt.tenantId ? 'En attente du locataire' : 'Prévu') : ev.done ? 'Terminé' : 'Prévu'],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 border-b border-line py-2.5 text-[13.5px] last:border-0">
              <span className="text-muted">{k}</span>
              <span className="text-right font-semibold">{v}</span>
            </div>
          ))}
        </div>
        {appt?.notes && <p className="mt-3 rounded-[20px] bg-white px-4 py-3 text-[13.5px] leading-relaxed text-body shadow-[var(--shadow-card)]">{appt.notes}</p>}
        {appt && appt.checklist.length > 0 && (
          <div className="mt-3 rounded-[20px] bg-white px-4 py-2 shadow-[var(--shadow-card)]">
            {appt.checklist.map((c, i) => (
              <label key={c.label} className="flex items-center gap-2.5 py-1.5 text-[13.5px]">
                <input type="checkbox" checked={c.done} onChange={() => update(appt.id, { checklist: appt.checklist.map((x, j) => (j === i ? { ...x, done: !x.done } : x)) })} className="h-4 w-4 accent-[#1f6bff]" />
                <span className={cn(c.done && 'text-faint line-through')}>{c.label}</span>
              </label>
            ))}
          </div>
        )}
        {docs.length > 0 && (
          <>
            <div className="mt-4 mb-2 text-[14px] font-bold">Documents</div>
            <div className="space-y-2">
              {docs.map((d) => (
                <div key={d.id} className="flex items-center gap-3 rounded-[20px] bg-white px-4 py-2.5 shadow-[var(--shadow-card)]">
                  <FileText size={16} className="text-brand" />
                  <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{d.name}</span>
                </div>
              ))}
            </div>
          </>
        )}
        <div className="mt-5 space-y-2">
          {appt?.status === 'prevu' && appt.type === 'edl' && appt.lotId && (
            <button onClick={() => nav(`/edl/nouveau?kind=sortie&lot=${appt.lotId}`)} className="btn-brand h-12 w-full rounded-2xl text-[15px] font-semibold text-white">
              Commencer l’état des lieux
            </button>
          )}
          {appt?.status === 'prevu' && (
            <button onClick={() => (update(appt.id, { status: 'fait' }, 'Marqué comme fait depuis le téléphone'), toast({ title: 'Rendez-vous fait' }), onBack())} className={cn('h-11 w-full rounded-2xl text-[14px] font-semibold', appt.type === 'edl' ? 'bg-white shadow-[var(--shadow-card)]' : 'btn-brand text-white')}>
              Marquer comme fait
            </button>
          )}
          {appt?.status === 'prevu' && appt.tenantId && (
            <button onClick={() => (update(appt.id, {}, 'Locataire prévenu d’un retard de 15 min'), toast({ title: 'Locataire prévenu', description: 'Retard de 15 min · dans son application (simulation)' }))} className="h-11 w-full rounded-2xl bg-white text-[14px] font-semibold shadow-[var(--shadow-card)]">
              Prévenir d’un retard de 15 min
            </button>
          )}
          {ev.ticketId && (
            <button onClick={() => nav(`/mobile?ticket=${ev.ticketId}`)} className="btn-brand h-12 w-full rounded-2xl text-[15px] font-semibold text-white">
              Ouvrir l’incident
            </button>
          )}
          {ev.taskId && (
            <button onClick={() => (toggleTask(ev.taskId!), toast({ title: 'Tâche terminée' }), onBack())} className="btn-brand h-12 w-full rounded-2xl text-[15px] font-semibold text-white">
              Terminer la tâche
            </button>
          )}
        </div>
      </div>
    </>
  )
}

// ── Refonte « épurée » : carte Aujourd'hui de l'accueil et onglet Planning (jour, semaine, équipe) ──

/** Heure « maintenant » au format HH:MM (le jour de démonstration reste TODAY). */
export const nowHHMM = () => {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
const toMin = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5))
export const BAR: Record<string, string> = { intervention: 'border-l-[#9a5a00] bg-[#fff4e0]', visite: 'border-l-[#6d3fd8] bg-[#efe9ff]', rdv: 'border-l-[#3a4356] bg-[#eef1f6]', edl: 'border-l-brand bg-frost', tache: 'border-l-[#3a4356] bg-mist', echeance: 'border-l-[#0f7a4a] bg-[#e4f6ec]', limite: 'border-l-crit bg-crit-bg' }

/** Accueil : les prochains rendez-vous du jour, avec la ligne de l'heure actuelle. */
export function TodayCard({ onOpen, onAll }: { onOpen: (e: PlanEvent) => void; onAll: () => void }) {
  const me = useMe()
  const timed = usePlanEvents().filter((e) => mine(e, me.id) && e.date === TODAY && e.start).sort(timedFirst)
  const now = nowHHMM()
  const shown = timed.slice(0, 2)
  const rest = timed.slice(2)
  const nowAt = shown.findIndex((e) => (e.start ?? '') > now)
  return (
    <section data-testid="m-today">
      <div className="mt-6 mb-2 flex items-baseline justify-between">
        <span className="text-[16px] font-bold">Planning</span>
        <button onClick={onAll} className="text-[13px] font-semibold text-brand">Semaine</button>
      </div>
      <div className="rounded-[20px] bg-white px-3 py-2 shadow-[var(--shadow-card)]">
        {timed.length === 0 && <div className="py-4 text-center text-[13px] text-muted">Aucun rendez-vous aujourd’hui.</div>}
        {shown.map((e, i) => (
          <div key={e.id}>
            {i === nowAt && <NowLine now={now} />}
            <button onClick={() => onOpen(e)} className="flex w-full items-stretch gap-3 py-1 text-left" data-testid="m-plan-event">
              <span className={cn('w-11 shrink-0 pt-2.5 text-[13px] font-bold', i === 0 ? 'text-ink' : 'text-muted')}>{e.start}</span>
              <span className={cn('min-w-0 flex-1 rounded-xl border-l-[3px] px-3 py-2', BAR[e.kind] ?? 'border-l-brand bg-frost', e.done && 'opacity-50')}>
                <span className="block truncate text-[13.5px] font-semibold">{e.title}</span>
                <span className="block truncate text-[12px] text-muted">{e.sub}</span>
              </span>
            </button>
          </div>
        ))}
        {nowAt === -1 && shown.length > 0 && rest.length === 0 && <NowLine now={now} />}
        {rest.length > 0 && (
          <button onClick={onAll} className="block w-full py-1.5 pl-14 text-left text-[12.5px] font-semibold text-brand">
            + {rest.length} à {rest[0].start} · {rest[0].title.toLowerCase()}
          </button>
        )}
      </div>
    </section>
  )
}
function NowLine({ now }: { now: string }) {
  return (
    <div className="flex items-center gap-1.5 py-0.5 pl-11" aria-label={`Il est ${now}`}>
      <span className="h-[7px] w-[7px] rounded-full bg-crit" />
      <span className="h-[1.5px] flex-1 bg-crit/60" />
      <span className="text-[10.5px] font-bold text-crit">{now}</span>
    </div>
  )
}

type PlanMode = 'jour' | 'semaine' | 'equipe'
/** Onglet Planning : jour heure par heure, semaine, équipe. */
export function MobilePlanningTab({ onOpen, onNew }: { onOpen: (e: PlanEvent) => void; onNew: () => void }) {
  const me = useMe()
  const all = usePlanEvents()
  const [mode, setMode] = useState<PlanMode>('jour')
  const [day, setDay] = useState(TODAY)
  const mineAll = all.filter((e) => mine(e, me.id))
  const dayTimed = mineAll.filter((e) => e.date === day && e.start).sort(timedFirst)
  const dayAll = mineAll.filter((e) => e.date === day && !e.start)
  const week = Array.from({ length: 7 }, (_, i) => addDays(day, i))
  const weekCount = mineAll.filter((e) => e.start && week.includes(e.date)).length
  const sub = mode === 'jour' ? `${dayLabel(day, { weekday: 'long', day: 'numeric', month: 'long' })} · ${dayTimed.length} rendez-vous` : mode === 'semaine' ? `7 prochains jours · ${weekCount} rendez-vous` : `Aujourd’hui · ${nowHHMM()}`
  return (
    <div data-testid="m-planning-tab">
      <div className="flex items-end justify-between gap-3 pt-5 pb-3 md:pt-14">
        <div className="min-w-0">
          <div className="truncate text-[13px] text-muted first-letter:uppercase">{sub}</div>
          <div className="text-[26px] leading-tight font-bold tracking-[-0.03em]">Planning</div>
        </div>
        <button onClick={onNew} aria-label="Nouveau rendez-vous" className="btn-brand flex h-10 w-10 items-center justify-center rounded-full text-[20px] font-semibold text-white">+</button>
      </div>
      <div className="grid grid-cols-3 gap-1 rounded-[14px] bg-[#e9edf5] p-1" data-testid="m-plan-mode">
        {(
          [
            ['jour', 'Jour'],
            ['semaine', 'Semaine'],
            ['equipe', 'Équipe'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} onClick={() => setMode(k)} className={cn('h-9 rounded-[11px] text-[13.5px] font-bold', mode === k ? 'bg-white text-ink shadow-sm' : 'text-muted')}>
            {l}
          </button>
        ))}
      </div>
      {mode === 'jour' && (
        <>
          <div className="mt-3 rounded-[20px] bg-white px-2 py-3 shadow-[var(--shadow-card)]">
            <WeekStrip events={mineAll} day={day} onDay={setDay} />
          </div>
          {dayAll.length > 0 && (
            <div className="mt-2.5 rounded-xl bg-white px-3 py-2 text-[12.5px] text-muted shadow-[var(--shadow-card)]">
              <b className="text-ink">Toute la journée</b> · {dayAll.slice(0, 2).map((e) => e.title.toLowerCase()).join(' · ')}
              {dayAll.length > 2 ? ` · +${dayAll.length - 2}` : ''}
            </div>
          )}
          <HourGrid events={dayTimed} onOpen={onOpen} showNow={day === TODAY} />
        </>
      )}
      {mode === 'semaine' && (
        <div className="mt-3 overflow-hidden rounded-[20px] bg-white shadow-[var(--shadow-card)]" data-testid="m-plan-week">
          {week.map((d) => {
            const evs = mineAll.filter((e) => e.date === d && e.start).sort(timedFirst)
            return (
              <div key={d} className="border-b border-line px-4 py-2.5 last:border-0">
                <div className="flex items-baseline gap-2">
                  <span className={cn('text-[14px] font-extrabold capitalize', d === TODAY && 'text-brand')}>{dayLabel(d, { weekday: 'long' })}</span>
                  <span className="text-[12.5px] text-faint">{dayLabel(d, { day: 'numeric', month: 'short' })}</span>
                  {d === TODAY && <span className="ml-auto text-[11.5px] font-bold text-brand">Aujourd’hui</span>}
                </div>
                {evs.length === 0 && <div className="py-1.5 text-[13px] text-faint">Rien de prévu</div>}
                {evs.map((e) => (
                  <button key={e.id} onClick={() => onOpen(e)} className="flex w-full items-center gap-2.5 py-1.5 text-left" data-testid="m-plan-event">
                    <span className="w-10 shrink-0 text-[12.5px] font-bold text-muted">{e.start}</span>
                    <span className={cn('h-7 w-[3px] shrink-0 rounded-full', KIND_META[e.kind].dot)} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-semibold">{e.title}</span>
                      <span className="block truncate text-[11.5px] text-faint">{e.sub}</span>
                    </span>
                  </button>
                ))}
              </div>
            )
          })}
        </div>
      )}
      {mode === 'equipe' && <TeamDay all={all} onOpen={onOpen} />}
    </div>
  )
}

const H0 = 8
const H1 = 19
const PX = 52
function HourGrid({ events, onOpen, showNow }: { events: PlanEvent[]; onOpen: (e: PlanEvent) => void; showNow: boolean }) {
  const now = nowHHMM()
  const nowMin = toMin(now)
  const top = (h: string) => ((toMin(h) - H0 * 60) / 60) * PX
  return (
    <div className="relative mt-4" style={{ height: (H1 - H0) * PX + 10 }} data-testid="m-hour-grid">
      {Array.from({ length: H1 - H0 + 1 }, (_, i) => H0 + i).map((h) => (
        <div key={h} className="absolute inset-x-0 flex items-start gap-2" style={{ top: (h - H0) * PX }}>
          <span className="-mt-[7px] w-10 text-[11.5px] font-semibold text-faint">{String(h).padStart(2, '0')}:00</span>
          <span className="h-px flex-1 bg-[#e6eaf2]" />
        </div>
      ))}
      {events.map((e) => {
        const end = e.end ?? `${String(Number(e.start!.slice(0, 2)) + 1).padStart(2, '0')}${e.start!.slice(2)}`
        const h = Math.max(30, top(end) - top(e.start!) - 4)
        return (
          <button key={e.id} onClick={() => onOpen(e)} className={cn('absolute right-0 left-12 overflow-hidden rounded-xl border-l-[3px] px-2.5 py-1.5 text-left', BAR[e.kind] ?? 'border-l-brand bg-frost', e.done && 'opacity-50')} style={{ top: top(e.start!) + 2, height: h }} data-testid="m-plan-event">
            <span className="block truncate text-[13px] font-bold">{e.title}</span>
            <span className="block truncate text-[11.5px] text-muted">{e.sub}</span>
          </button>
        )
      })}
      {showNow && nowMin >= H0 * 60 && nowMin <= H1 * 60 && (
        <div className="absolute right-0 left-10 flex items-center" style={{ top: top(now) }}>
          <span className="h-2 w-2 rounded-full bg-crit" />
          <span className="h-[1.5px] flex-1 bg-crit" />
        </div>
      )}
    </div>
  )
}

/** Équipe : où en est chacun maintenant, en une phrase, puis ses rendez-vous du jour. */
function TeamDay({ all, onOpen }: { all: PlanEvent[]; onOpen: (e: PlanEvent) => void }) {
  const me = useMe()
  const team = useStore((s) => s.team)
  const absences = useStore((s) => s.absences)
  const [who, setWho] = useState<string>('tous')
  const now = nowHHMM()
  const members = team.filter((m) => m.status !== 'invite' && (who === 'tous' || m.id === who))
  const name = (id: string) => team.find((m) => m.id === id)?.name.split(' ')[0] ?? ''
  return (
    <div data-testid="m-plan-team">
      <div className="mt-4 flex justify-between gap-1">
        {[{ id: 'tous', name: 'Tous', hue: 0 }, ...team.filter((m) => m.status !== 'invite')].map((m) => (
          <button key={m.id} onClick={() => setWho(m.id)} className="flex min-w-0 flex-1 flex-col items-center gap-1 text-[11.5px] font-semibold">
            <span className={cn('flex h-11 w-11 items-center justify-center rounded-full text-[13px] font-bold', m.id === 'tous' ? 'bg-navy text-white' : 'bg-frost text-electric', who === m.id && 'ring-2 ring-brand ring-offset-2')}>
              {m.id === 'tous' ? '★' : m.name.split(' ').map((w) => w[0]).join('').slice(0, 2)}
            </span>
            <span className={cn('max-w-full truncate', who === m.id ? 'text-ink' : 'text-faint')}>{m.name.split(' ')[0]}</span>
          </button>
        ))}
      </div>
      <div className="mt-4 space-y-2.5">
        {members.map((m) => {
          const abs = absences.find((a) => a.memberId === m.id && a.from <= TODAY && TODAY <= a.to)
          const evs = all.filter((e) => (e.replacedBy ?? e.assigneeId) === m.id && e.date === TODAY && e.start).sort(timedFirst)
          const cur = evs.find((e) => e.start! <= now && now < (e.end ?? e.start!))
          const next = evs.find((e) => e.start! > now)
          const status = abs
            ? { dot: 'bg-warn', text: <><b>Absence</b> jusqu’au {dayLabel(abs.to, { day: 'numeric', month: 'short' })} · remplacement par {name(abs.replacementId)}</> }
            : cur
              ? { dot: 'bg-[#6d3fd8]', text: <><b>{KIND_META[cur.kind].label}</b> jusqu’à {(cur.end ?? '').replace(':', ' h ')} · {cur.sub.split(' · ')[0]}</> }
              : { dot: 'bg-ok', text: <><b>Disponible</b>{next ? ` · prochain rendez-vous à ${next.start!.replace(':', ' h ')}` : ' · aucun autre rendez-vous'}</> }
          return (
            <div key={m.id} className="rounded-[20px] bg-white px-4 py-3.5 shadow-[var(--shadow-card)]" data-testid="m-team-member">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-frost text-[12.5px] font-bold text-electric">{m.name.split(' ').map((w) => w[0]).join('').slice(0, 2)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold">
                    {m.name}
                    {m.id === me.id && <span className="ml-1 text-[12px] font-semibold text-brand">· vous</span>}
                  </span>
                  <span className="block text-[12px] text-muted">{evs.length} rendez-vous aujourd’hui</span>
                </span>
                <a href={`mailto:${m.email}`} aria-label={`Contacter ${m.name}`} className="flex h-9 w-9 items-center justify-center rounded-full bg-mist text-body">
                  <Phone size={15} />
                </a>
              </div>
              <div className="mt-2.5 flex items-center gap-2 rounded-xl bg-mist px-3 py-2 text-[13px]">
                <span className={cn('h-2 w-2 shrink-0 rounded-full', status.dot)} />
                <span className="min-w-0">{status.text}</span>
              </div>
              {evs.map((e) => (
                <button key={e.id} onClick={() => onOpen(e)} className={cn('flex w-full items-center gap-2.5 pt-2 text-left', (e.end ?? e.start!) <= now && 'opacity-45')}>
                  <span className="w-10 shrink-0 text-[12.5px] font-bold text-muted">{e.start}</span>
                  <span className={cn('h-7 w-[3px] shrink-0 rounded-full', KIND_META[e.kind].dot)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-semibold">{e.title}</span>
                    <span className="block truncate text-[11.5px] text-faint">{e.sub}</span>
                  </span>
                </button>
              ))}
            </div>
          )
        })}
      </div>
    </div>
  )
}
