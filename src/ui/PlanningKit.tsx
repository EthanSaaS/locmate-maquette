/**
 * Planning : fiche d'un événement (façon page Notion) et création d'un rendez-vous.
 * Partagés par l'écran Planning et la vue Équipe.
 */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { TODAY } from '../data/seed'
import { APPOINTMENT_TYPE, DEFAULT_CHECKLIST, DEFAULT_DURATION, type AppointmentType } from '../data/appointments'
import { KIND_META, addMinutes, dayLabel, type PlanEvent } from '../lib/planning'
import { useMe, useStore } from '../store/store'
import { Avatar, Button, Dialog, Input, Select, Sheet, Textarea, cn } from './kit'

export function KindDot({ kind, className }: { kind: PlanEvent['kind']; className?: string }) {
  return <span className={cn('inline-block h-2 w-2 shrink-0 rounded-full', KIND_META[kind].dot, className)} />
}

function Prop({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[120px_1fr] items-center gap-3 py-1.5 text-[14px]">
      <span className="text-[#6b7487]">{k}</span>
      <span className="min-w-0">{children}</span>
    </div>
  )
}

/** Fiche d'un événement du planning : propriétés, notes, à faire, documents, liens, activité. */
export function EventSheet({ ev, onClose }: { ev: PlanEvent | null; onClose: () => void }) {
  const nav = useNavigate()
  const team = useStore((s) => s.team)
  const appt = useStore((s) => s.appointments.find((a) => a.id === ev?.appointmentId))
  const update = useStore((s) => s.updateAppointment)
  const toggleTask = useStore((s) => s.toggleTask)
  const docs = useStore((s) => s.documents)
  const ticket = useStore((s) => s.tickets.find((t) => t.id === ev?.ticketId))
  const lot = useStore((s) => s.lots.find((l) => l.id === ev?.lotId))
  const building = useStore((s) => s.buildings.find((b) => b.id === lot?.buildingId))
  const tenant = useStore((s) => s.tenants.find((t) => t.id === (ev?.tenantId ?? lot?.tenantId)))
  const toast = useStore((s) => s.toast)
  const [noteEdit, setNoteEdit] = useState(false)
  const [newDate, setNewDate] = useState<string | null>(null)
  if (!ev) return <Sheet open={false} onClose={onClose}>{null}</Sheet>
  const who = team.find((m) => m.id === ev.assigneeId)
  const repl = team.find((m) => m.id === ev.replacedBy)
  const lotDocs = docs.filter((d) => d.lotId && d.lotId === ev.lotId).slice(0, 5)
  const ticketFiles = ticket?.files ?? []
  const meta = KIND_META[ev.kind]
  return (
    <Sheet open={!!ev} onClose={onClose} width={720} title={ev.title} subtitle={ev.sub}>
      <div data-testid="event-sheet">
        <div className="grid gap-x-8 sm:grid-cols-2">
          <div>
            <Prop k="Date">
              {dayLabel(ev.date, { weekday: 'long', day: 'numeric', month: 'long' })}
              {ev.start ? ` · ${ev.start.replace(':', ' h ')}${ev.end ? ` – ${ev.end.replace(':', ' h ')}` : ''}` : ' · toute la journée'}
            </Prop>
            <Prop k="Type">
              <span className={cn('inline-flex h-[26px] items-center gap-1.5 rounded-full px-2.5 text-[12px] font-semibold', meta.bg, meta.text)}>{appt ? APPOINTMENT_TYPE[appt.type] : meta.label}</span>
            </Prop>
            <Prop k="Statut">
              {appt ? (appt.status === 'fait' ? 'Fait' : appt.tenantId ? (appt.tenantConfirmed ? 'Confirmé par le locataire' : appt.tenantConfirmed === false ? 'Le locataire demande un autre moment' : 'En attente du locataire') : 'Prévu') : ev.done ? 'Terminé' : 'Prévu'}
            </Prop>
          </div>
          <div>
            <Prop k="Responsable">
              {appt ? (
                <Select value={appt.assigneeId} onChange={(e) => (update(appt.id, { assigneeId: e.target.value }, `Réattribué à ${team.find((m) => m.id === e.target.value)?.name}`), toast({ title: 'Rendez-vous réattribué', description: team.find((m) => m.id === e.target.value)?.name }))} className="h-9" aria-label="Responsable">
                  {team.filter((m) => m.role !== 'comptable').map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </Select>
              ) : (
                <span className="flex items-center gap-2">{who ? <><Avatar name={who.name} hue={who.hue} size={22} /> {who.name}</> : '—'}</span>
              )}
              {repl && <span className="mt-1 block text-[12px] text-[#9a5a00]">Absent ce jour · remplacé par {repl.name}</span>}
            </Prop>
            <Prop k="Avec">{appt?.withName ?? (tenant ? `${tenant.firstName} ${tenant.lastName}` : '—')}</Prop>
            <Prop k="Lieu">{building ? `${building.address} · ${lot?.number}` : 'À l’agence'}</Prop>
          </div>
        </div>

        <div className="mt-6 grid gap-8 sm:grid-cols-[1.1fr_1fr]">
          <div>
            {appt && (
              <>
                <div className="mb-2 flex items-baseline justify-between">
                  <h3 className="text-[15px] font-bold">Notes</h3>
                  <button onClick={() => setNoteEdit(!noteEdit)} className="text-[13px] font-semibold text-brand">
                    {noteEdit ? 'Terminé' : 'Modifier'}
                  </button>
                </div>
                {noteEdit ? <Textarea rows={4} value={appt.notes ?? ''} onChange={(e) => update(appt.id, { notes: e.target.value })} aria-label="Notes du rendez-vous" /> : <p className="text-[14px] leading-relaxed whitespace-pre-wrap text-body">{appt.notes || <span className="text-faint">Aucune note.</span>}</p>}
                {appt.checklist.length > 0 && (
                  <>
                    <div className="mt-6 mb-2 flex items-baseline justify-between">
                      <h3 className="text-[15px] font-bold">À faire sur place</h3>
                      <span className="text-[13px] font-semibold text-brand">
                        {appt.checklist.filter((c) => c.done).length} / {appt.checklist.length}
                      </span>
                    </div>
                    {appt.checklist.map((c, i) => (
                      <label key={c.label} className="flex cursor-pointer items-center gap-2.5 py-1 text-[14px]">
                        <input type="checkbox" checked={c.done} onChange={() => update(appt.id, { checklist: appt.checklist.map((x, j) => (j === i ? { ...x, done: !x.done } : x)) })} className="h-4 w-4 accent-[#1f6bff]" />
                        <span className={cn(c.done && 'text-faint line-through')}>{c.label}</span>
                      </label>
                    ))}
                  </>
                )}
                <h3 className="mt-6 mb-2 text-[15px] font-bold">Activité</h3>
                <div className="space-y-1 text-[12.5px] text-[#6b7487]">
                  {appt.log.map((l, i) => (
                    <div key={i}>
                      {new Date(l.date + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} · {l.label}
                    </div>
                  ))}
                </div>
              </>
            )}
            {!appt && ticket && (
              <p className="text-[14px] text-body">
                Intervention liée à l’incident « {ticket.title} ». Le rendez-vous se déplace depuis l’incident : artisan et locataire sont prévenus.
              </p>
            )}
            {!appt && !ticket && <p className="text-[14px] text-body">Ajouté automatiquement au planning à partir des {ev.kind === 'tache' ? 'tâches de l’équipe' : ev.kind === 'echeance' ? 'règles des baux' : 'finances'}.</p>}
          </div>
          <div>
            <h3 className="mb-2 text-[15px] font-bold">Documents</h3>
            <div className="space-y-1.5" data-testid="event-docs">
              {lotDocs.length + ticketFiles.length === 0 && <div className="text-[13px] text-faint">Aucun document lié.</div>}
              {lotDocs.map((d) => (
                <button key={d.id} onClick={() => nav(`/biens/${d.lotId}?tab=documents`)} className="flex w-full items-center gap-2.5 rounded-xl border border-[#eef1f6] px-3 py-2 text-left hover:bg-mist/60">
                  <span className="flex h-8 w-7 items-center justify-center rounded-md bg-[#e8f0ff] text-[8.5px] font-bold text-brand">PDF</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-semibold">{d.name}</span>
                    <span className="block text-[12px] text-muted">{d.kind}</span>
                  </span>
                </button>
              ))}
              {ticketFiles.slice(0, 4).map((f) => (
                <div key={f.name} className="flex items-center gap-2.5 rounded-xl border border-[#eef1f6] px-3 py-2">
                  <span className="flex h-8 w-7 items-center justify-center rounded-md bg-[#e4f6ec] text-[8.5px] font-bold text-[#0f7a4a] uppercase">{f.kind.slice(0, 4)}</span>
                  <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">{f.name}</span>
                </div>
              ))}
            </div>
            <h3 className="mt-6 mb-2 text-[15px] font-bold">Lié à</h3>
            <div className="space-y-1.5 text-[13.5px]">
              {lot && (
                <button onClick={() => nav(`/biens/${lot.id}`)} className="block w-full rounded-xl bg-[#f6f8fc] px-3 py-2 text-left hover:bg-frost">
                  Bien · <b>{building?.name} · {lot.number}</b>
                </button>
              )}
              {tenant && <div className="rounded-xl bg-[#f6f8fc] px-3 py-2">Locataire · <b>{tenant.firstName} {tenant.lastName}</b></div>}
              {ticket && (
                <button onClick={() => nav(`/interventions?id=${ticket.id}`)} className="block w-full rounded-xl bg-[#f6f8fc] px-3 py-2 text-left hover:bg-frost">
                  Incident · <b>{ticket.title}</b>
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap gap-2 border-t border-[#eef1f6] pt-5">
          {appt && appt.status === 'prevu' && (
            <>
              {appt.type === 'edl' && appt.lotId && (
                <Button variant="brand" onClick={() => nav(`/edl/nouveau?kind=sortie&lot=${appt.lotId}`)}>
                  Commencer l’état des lieux
                </Button>
              )}
              <Button variant={appt.type === 'edl' ? 'secondary' : 'brand'} onClick={() => (update(appt.id, { status: 'fait' }, 'Marqué comme fait'), toast({ title: 'Rendez-vous fait' }), onClose())}>
                Marquer comme fait
              </Button>
              {newDate === null ? (
                <Button onClick={() => setNewDate(appt.date)}>Reporter</Button>
              ) : (
                <span className="flex items-center gap-2">
                  <Input type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} className="h-10 w-44" aria-label="Nouvelle date" />
                  <Button variant="brand" onClick={() => (update(appt.id, { date: newDate, tenantConfirmed: undefined }, `Reporté au ${new Date(newDate + 'T12:00:00').toLocaleDateString('fr-FR')}`), toast({ title: 'Rendez-vous reporté', description: appt.tenantId ? 'Le locataire est prévenu dans son application' : undefined }), setNewDate(null))}>
                    Valider
                  </Button>
                </span>
              )}
              <Button variant="ghost" onClick={() => (update(appt.id, { status: 'annule' }, 'Annulé'), toast({ title: 'Rendez-vous annulé' }), onClose())}>
                Annuler le rendez-vous
              </Button>
            </>
          )}
          {ev.ticketId && (
            <Button variant="brand" onClick={() => nav(`/interventions?id=${ev.ticketId}`)}>
              Ouvrir l’incident
            </Button>
          )}
          {ev.taskId && (
            <Button variant="brand" onClick={() => (toggleTask(ev.taskId!), toast({ title: 'Tâche terminée' }), onClose())}>
              Terminer la tâche
            </Button>
          )}
          {!appt && !ev.ticketId && !ev.taskId && ev.link && (
            <Button variant="brand" onClick={() => nav(ev.link!)}>
              Ouvrir
            </Button>
          )}
        </div>
      </div>
    </Sheet>
  )
}

export type NewApptPreset = { type?: AppointmentType; lotId?: string; date?: string; start?: string; assigneeId?: string } | null

/** Nouveau rendez-vous : type, bien, personne, date, heure, responsable. Le locataire peut être prévenu. */
export function AppointmentDialog({ preset, onClose }: { preset: NewApptPreset; onClose: () => void }) {
  return (
    <Dialog open={!!preset} onClose={onClose} width={600}>
      {preset && <AppointmentForm key={JSON.stringify(preset)} preset={preset} onClose={onClose} />}
    </Dialog>
  )
}

function AppointmentForm({ preset, onClose }: { preset: NonNullable<NewApptPreset>; onClose: () => void }) {
  const me = useMe()
  const team = useStore((s) => s.team)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const tenants = useStore((s) => s.tenants)
  const add = useStore((s) => s.addAppointment)
  const toast = useStore((s) => s.toast)
  const [type, setType] = useState<AppointmentType>(preset.type ?? 'visite')
  const [lotId, setLotId] = useState(preset.lotId ?? '')
  const lot = lots.find((l) => l.id === lotId)
  const tenant = tenants.find((t) => t.id === lot?.tenantId)
  const [withName, setWith] = useState(preset.type === 'edl' && tenant ? `${tenant.firstName} ${tenant.lastName}` : '')
  const [date, setDate] = useState(preset.date ?? TODAY)
  const [start, setStart] = useState(preset.start ?? '10:00')
  const [assigneeId, setAssignee] = useState(preset.assigneeId ?? (me.role === 'comptable' ? team[0].id : me.id))
  const [notes, setNotes] = useState('')
  const [notify, setNotify] = useState(true)
  const place = (id: string) => {
    const l = lots.find((x) => x.id === id)
    return l ? `${buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}` : ''
  }
  const title = type === 'edl' ? `État des lieux${lot?.status === 'preavis' ? ' de sortie' : ''}` : type === 'visite' ? `Visite${lot ? ` du lot ${lot.number}` : ''}` : type === 'rdv' ? `Rendez-vous${withName ? ` · ${withName}` : ''}` : 'Rendez-vous'
  const save = () => {
    add({ type, title, date, start, end: addMinutes(start, DEFAULT_DURATION[type]), assigneeId, lotId: lotId || undefined, withName: withName || (tenant && type === 'edl' ? `${tenant.firstName} ${tenant.lastName}` : undefined), tenantId: type === 'edl' || (notify && tenant) ? tenant?.id : undefined, notes, checklist: DEFAULT_CHECKLIST[type].map((label) => ({ label, done: false })) }, notify)
    toast({ title: 'Ajouté au planning', description: `${title} · ${dayLabel(date, { weekday: 'long', day: 'numeric', month: 'long' })} à ${start.replace(':', ' h ')}` })
    onClose()
  }
  return (
    <div data-testid="appointment-form">
      <h2 className="text-[24px] font-extrabold tracking-[-0.02em]">Nouveau rendez-vous</h2>
      <p className="mt-0.5 text-[14px] text-muted">Ajouté au planning et à la fiche du bien.</p>
      <div className="mt-5 flex flex-wrap gap-2">
        {(Object.keys(APPOINTMENT_TYPE) as AppointmentType[]).map((k) => (
          <button key={k} onClick={() => setType(k)} className={cn('flex h-9 items-center gap-2 rounded-xl border px-3 text-[13px] font-semibold', type === k ? 'border-brand bg-[#eef4ff] text-electric' : 'border-[#dfe4ee] bg-white')}>
            <KindDot kind={k === 'autre' ? 'rdv' : k} /> {APPOINTMENT_TYPE[k]}
          </button>
        ))}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold text-body">Bien</span>
          <Select value={lotId} onChange={(e) => setLotId(e.target.value)} aria-label="Bien">
            <option value="">Aucun (à l’agence, au téléphone…)</option>
            {lots.map((l) => (
              <option key={l.id} value={l.id}>
                {place(l.id)}
              </option>
            ))}
          </Select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold text-body">Avec</span>
          <Input value={withName} onChange={(e) => setWith(e.target.value)} placeholder={tenant ? `${tenant.firstName} ${tenant.lastName}` : 'Nom, société…'} aria-label="Avec" />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold text-body">Date</span>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold text-body">Heure · durée {DEFAULT_DURATION[type]} min</span>
          <Input type="time" value={start} onChange={(e) => setStart(e.target.value)} aria-label="Heure" />
        </label>
        <label className="block sm:col-span-2">
          <span className="mb-1.5 block text-[13px] font-semibold text-body">Responsable</span>
          <Select value={assigneeId} onChange={(e) => setAssignee(e.target.value)} aria-label="Responsable">
            {team.filter((m) => m.role !== 'comptable').map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        </label>
        <label className="block sm:col-span-2">
          <span className="mb-1.5 block text-[13px] font-semibold text-body">Notes</span>
          <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ce qu’il faut savoir avant d’y aller" aria-label="Notes" />
        </label>
      </div>
      {tenant && (
        <label className="mt-3 flex items-start gap-2.5 text-[14px]">
          <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#1f6bff]" />
          <span>
            <b>Prévenir {tenant.firstName} {tenant.lastName}</b>
            <span className="block text-[12.5px] text-muted">Le rendez-vous apparaît dans son application ; il confirme sa présence en un geste.</span>
          </span>
        </label>
      )}
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          Annuler
        </Button>
        <Button variant="brand" onClick={save} data-testid="appointment-save">
          Ajouter au planning
        </Button>
      </div>
    </div>
  )
}
