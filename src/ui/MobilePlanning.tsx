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
const timedFirst = (a: PlanEvent, b: PlanEvent) => Number(!a.start) - Number(!b.start) || (a.start ?? '').localeCompare(b.start ?? '')
const mine = (e: PlanEvent, me: string) => (e.replacedBy ?? e.assigneeId) === me || !e.assigneeId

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
