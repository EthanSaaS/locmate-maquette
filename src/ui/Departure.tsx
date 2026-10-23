import { CalendarClock, Check, DoorOpen, Scale } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { DECLARATION_DELAY, OBLIGATION, declarationDue, needsLegalSteps, type Obligation } from '../data/obligations'
import { TODAY, daysBetween } from '../data/seed'
import type { Lot } from '../data/types'
import { fmtDate } from '../lib/format'
import { regimeMeta } from '../lib/status'
import { useStore } from '../store/store'
import { Button, Dialog, Status, cn } from './kit'

/**
 * Fin de location : l'agence indique la date de départ, LocMate retire le locataire du bien,
 * passe le logement en « à louer » et crée les obligations à suivre dans les échéances.
 */
export function DepartureDialog({ lot, open, onClose, defaultDate }: { lot: Lot; open: boolean; onClose: () => void; defaultDate?: string }) {
  const s = useStore()
  const nav = useNavigate()
  const lease = s.leases.find((l) => l.id === lot.leaseId)
  const tenant = s.tenants.find((t) => t.id === lot.tenantId)
  const b = s.buildings.find((x) => x.id === lot.buildingId)
  const regime = lease?.regime ?? lot.regime ?? b?.regime ?? 'libre'
  const exit = s.edls.find((e) => e.lotId === lot.id && e.kind === 'sortie' && e.status === 'signe' && e.tenantId === tenant?.id)
  const [date, setDate] = useState(defaultDate ?? (lease?.end && lease.end <= TODAY ? lease.end : TODAY))
  const [keys, setKeys] = useState(!!exit)
  const due = declarationDue(regime, date)
  const go = () => {
    const r = s.recordDeparture(lot.id, date)
    s.toast({ title: 'Départ enregistré', description: 'Logement à louer · visible sur la carte' })
    // Rappel immédiat : il reste ensuite sur la carte et dans les notifications jusqu'à « Fait »
    if (r.created && due) s.toast({ title: 'Rappel : déclarez la vacance à la Direction de l’Habitat', description: `Avant le ${fmtDate(due)} · ${DECLARATION_DELAY[regime]!.label} (${DECLARATION_DELAY[regime]!.law})`, action: { label: 'Voir', to: '/argent?vue=echeances' } })
    onClose()
  }
  return (
    <Dialog open={open} onClose={onClose} width={520}>
      <div className="p-7" data-testid="departure-dialog">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-brand">
          <DoorOpen size={15} /> Fin de location
        </div>
        <h2 className="mt-1 text-[22px] font-bold tracking-[-0.02em]">Départ de {tenant ? `${tenant.firstName} ${tenant.lastName}` : 'l’occupant'}</h2>
        <p className="mt-1 text-[13.5px] text-muted">
          {b?.name} · {lot.number} · {regimeMeta[regime].label}
        </p>
        <div className="mt-5 space-y-3">
          <label className="block">
            <span className="mb-1.5 block text-[12.5px] font-semibold text-body">Date effective du départ</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-12 w-full rounded-2xl border border-line-strong bg-white px-4 text-[15px] outline-none" aria-label="Date de départ" />
          </label>
          <div className={cn('flex items-start gap-2.5 rounded-2xl px-4 py-3 text-[13px]', exit ? 'bg-ok-bg text-ok' : 'bg-warn-bg text-body')}>
            {exit ? <Check size={15} className="mt-0.5 shrink-0" /> : <CalendarClock size={15} className="mt-0.5 shrink-0 text-warn" />}
            <span>
              {exit ? `État des lieux de sortie signé le ${fmtDate(exit.signatures[0]?.at.slice(0, 10) ?? exit.date)}.` : 'Aucun état des lieux de sortie signé dans LocMate.'}{' '}
              {!exit && (
                <button onClick={() => (onClose(), nav(`/edl/nouveau?kind=sortie&lot=${lot.id}`))} className="font-semibold text-brand">
                  Le faire maintenant
                </button>
              )}
            </span>
          </div>
          <label className="flex items-center gap-2.5 text-[13.5px]">
            <input type="checkbox" checked={keys} onChange={(e) => setKeys(e.target.checked)} className="h-4 w-4 accent-[#1f6bff]" /> Clés et badges restitués
          </label>
          <div className="rounded-2xl bg-mist px-4 py-3 text-[13px] text-body">
            <div className="font-semibold">Ce que LocMate fait ensuite</div>
            <ul className="mt-1 space-y-0.5 text-muted">
              <li>· Bail terminé, locataire retiré du bien, plus d’appel de loyer après {new Date(date + 'T12:00:00').toLocaleDateString('fr-FR', { month: 'long' })}</li>
              <li>· Logement passé « à louer » sur la carte, propriétaire prévenu</li>
              {lease && lease.deposit > 0 && <li className="text-ink">· Dépôt de garantie de {lease.deposit.toLocaleString('fr-FR')} € : décompte à préparer depuis la fiche du bien (retenues proposées d’après l’état des lieux de sortie)</li>}
              {needsLegalSteps(regime) ? (
                <>
                  <li className="text-ink">
                    · Échéance : <b>déclaration à la Direction de l’Habitat</b> avant le {fmtDate(due!)} ({DECLARATION_DELAY[regime]!.label}, {DECLARATION_DELAY[regime]!.law})
                  </li>
                  <li className="text-ink">
                    · Échéance : <b>insertion au Journal de Monaco</b> avant tout nouveau contrat
                  </li>
                </>
              ) : (
                <li>· Secteur libre : aucune déclaration de vacance prévue</li>
              )}
            </ul>
            {needsLegalSteps(regime) && <div className="mt-1.5 text-[11.5px] text-faint">Délais et procédures à confirmer juridiquement.</div>}
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button variant="brand" disabled={!date || !keys} onClick={go}>
            Enregistrer le départ
          </Button>
        </div>
      </div>
    </Dialog>
  )
}

/** Obligations légales à suivre (échéances), avec la date limite et le geste « c'est fait ». */
export function ObligationsPanel({ lotId, compact }: { lotId?: string; compact?: boolean }) {
  const s = useStore()
  const nav = useNavigate()
  const list = s.obligations.filter((o) => (!lotId || o.lotId === lotId) && (o.status === 'a_faire' || (!compact && o.doneAt && daysBetween(o.doneAt, TODAY) <= 30))).sort((a, b) => Number(a.status === 'fait') - Number(b.status === 'fait') || (a.due ?? '9999').localeCompare(b.due ?? '9999'))
  const [doing, setDoing] = useState<Obligation | null>(null)
  const [form, setForm] = useState({ date: TODAY, ref: '' })
  if (!list.length) return null
  const place = (id: string) => {
    const l = s.lots.find((x) => x.id === id)
    return l ? `${s.buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}` : ''
  }
  return (
    <section className="card mb-6 overflow-hidden" data-testid="obligations">
      <div className="flex items-center justify-between border-b border-line px-5 py-4 md:px-6">
        <div>
          <div className="flex items-center gap-2 text-[15px] font-bold">
            <Scale size={15} className="text-brand" /> Obligations légales
          </div>
          <div className="text-[12.5px] text-muted">Créées automatiquement au départ d’un locataire (lois n° 887 et n° 1.235) · délais à confirmer juridiquement</div>
        </div>
      </div>
      {list.map((o) => {
        const late = o.status === 'a_faire' && o.due && o.due < TODAY
        const left = o.due ? daysBetween(TODAY, o.due) : undefined
        return (
          <div key={o.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-5 py-3.5 last:border-0 md:px-6">
            <span className="min-w-0 basis-full md:basis-0 md:flex-1">
              <span className="block text-[14.5px] font-semibold">{OBLIGATION[o.kind].label}</span>
              <span className="block text-[12.5px] text-muted">
                {!lotId && (
                  <button onClick={() => nav(`/biens/${o.lotId}`)} className="font-semibold text-body hover:text-brand">
                    {place(o.lotId)}
                  </button>
                )}
                {!lotId && ' · '}
                {o.regime === 'loi887' ? 'loi n° 887' : 'loi n° 1.235'} · départ le {fmtDate(o.from)}
                {o.status === 'fait' ? ` · fait le ${fmtDate(o.doneAt!)}${o.ref ? ` (réf. ${o.ref})` : ''}` : ''}
              </span>
            </span>
            {o.status === 'fait' ? (
              <Status tone="ok">Fait</Status>
            ) : (
              <>
                <span className={cn('flex-1 text-[13px] font-semibold md:flex-none', late ? 'text-crit' : left !== undefined && left <= 3 ? 'text-warn' : 'text-muted')}>{o.due ? (late ? `En retard · limite le ${fmtDate(o.due)}` : `Avant le ${fmtDate(o.due)} · J-${left}`) : 'Avant tout nouveau bail'}</span>
                <Button size="sm" onClick={() => (setDoing(o), setForm({ date: TODAY, ref: '' }))}>
                  C’est fait
                </Button>
              </>
            )}
          </div>
        )
      })}
      <Dialog open={!!doing} onClose={() => setDoing(null)} width={440}>
        {doing && (
          <div className="p-6">
            <div className="text-[18px] font-bold">{OBLIGATION[doing.kind].label}</div>
            <div className="mt-1 text-[13px] text-muted">{place(doing.lotId)}</div>
            <div className="mt-4 grid gap-2">
              <input type="date" value={form.date} max={TODAY} onChange={(e) => setForm({ ...form, date: e.target.value })} className="h-11 rounded-xl border border-line-strong px-3 text-[14px] outline-none" aria-label="Date" />
              <input value={form.ref} onChange={(e) => setForm({ ...form, ref: e.target.value })} placeholder={doing.kind === 'insertion_jdm' ? 'N° de parution (facultatif)' : 'N° d’enregistrement (facultatif)'} className="h-11 rounded-xl border border-line-strong px-3 text-[14px] outline-none" />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setDoing(null)}>
                Annuler
              </Button>
              <Button variant="brand" onClick={() => (s.completeObligation(doing.id, { date: form.date, ref: form.ref.trim() || undefined }), s.toast({ title: 'Obligation marquée comme faite' }), setDoing(null))}>
                Confirmer
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </section>
  )
}
