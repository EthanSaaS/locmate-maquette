import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, ArrowLeft, ArrowRight, DoorOpen, FileText, Plus, Wallet, Wrench } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { PERIOD, TODAY, daysBetween } from '../data/seed'
import type { Lot } from '../data/types'
import { dueOf, statusOf, totalOf } from '../lib/finance'
import { eur, fmtDate } from '../lib/format'
import { lotStatusMeta, regimeMeta } from '../lib/status'
import { REGIME_LABEL, effectiveRegime, vatOf } from '../lib/vat'
import { useCan, usePerm, useStore, type CommonItem, useTickets } from '../store/store'
import { Button, Dialog, Field, Input, Pills, Seg, Select, Status, cn } from '../ui/kit'

/**
 * L'immeuble comme espace de gestion : façade 2D étage par étage,
 * logements colorés selon ce qui demande de l'attention, parties communes à part.
 * Carte → Immeuble → Étage → Logement.
 */
type Filter = 'tout' | 'incidents' | 'loyers' | 'vacants'
type Sel = { kind: 'floor'; floor: number } | { kind: 'lot'; id: string } | { kind: 'common' } | null

const tone: Record<string, string> = {
  ok: 'bg-[#f1faf5] text-ink ring-[#cfe9da]',
  brand: 'bg-[#eef4ff] text-ink ring-[#c9dafc]',
  warn: 'bg-[#fff8ec] text-ink ring-[#f6dfb2]',
  crit: 'bg-[#fdf0f0] text-ink ring-[#f3c4c4]',
  neutral: 'bg-[#f6f8fc] text-ink ring-[#e6eaf2]',
  faint: 'bg-white text-faint ring-[#eef1f6]',
}

export default function Immeuble() {
  const { id } = useParams()
  const nav = useNavigate()
  const b = useStore((s) => s.buildings.find((x) => x.id === id))
  const allLots = useStore((s) => s.lots)
  const echeances = useStore((s) => s.echeances)
  const leases = useStore((s) => s.leases)
  const tickets = useTickets()
  const canIncidents = useCan('incident_management')
  const common = useStore((s) => s.commonItems).filter((c) => c.buildingId === id)
  const canMoney = usePerm('argent')
  const canGrowth = useCan('growth_crm')
  const prospects = useStore((s) => s.prospects)
  const [filter, setFilter] = useState<Filter>('tout')
  const [sel, setSel] = useState<Sel>(null)
  const enabled = useStore((s) => s.features.immeuble)
  if (!enabled) return <Navigate to="/biens" replace />
  if (!b) return <div className="p-10">Immeuble introuvable.</div>
  const lots = allLots.filter((l) => l.buildingId === b.id)
  const cur = (l: Lot) => echeances.find((e) => e.lotId === l.id && e.period === PERIOD)
  const ticketOf = (l: Lot) => tickets.find((t) => t.lotId === l.id && t.stage !== 'termine')
  const late = (l: Lot) => {
    const e = cur(l)
    return e ? statusOf(e) === 'retard' || statusOf(e) === 'partiel' : false
  }

  const lotTone = (l: Lot) => {
    if (filter === 'incidents') return ticketOf(l) ? (ticketOf(l)!.urgency === 'urgent' ? 'crit' : 'warn') : 'faint'
    if (filter === 'loyers') {
      const e = cur(l)
      if (!e) return 'faint'
      const s = statusOf(e)
      return s === 'paye' ? 'ok' : s === 'partiel' ? 'warn' : s === 'retard' ? 'crit' : 'neutral'
    }
    if (filter === 'vacants') return l.status === 'vacant' || l.status === 'preavis' ? 'brand' : 'faint'
    if (ticketOf(l)?.urgency === 'urgent') return 'crit'
    if (late(l) && canMoney) return 'warn'
    return { loue: 'ok', vacant: 'brand', preavis: 'warn', travaux: 'neutral', signature: 'brand', preparation: 'warn', hors_gestion: 'neutral', brouillon: 'neutral', vente: 'neutral' }[l.status]
  }

  const floors = Array.from({ length: b.floors }, (_, i) => b.floors - i)
  const below = lots.filter((l) => l.floor < 0)
  const ground = lots.filter((l) => l.floor === 0)
  const occ = lots.filter((l) => l.status === 'loue' || l.status === 'preavis').length
  const openTickets = lots.filter((l) => ticketOf(l)).length + common.filter((c) => c.kind === 'incident' && c.status !== 'termine').length
  const lateCount = lots.filter(late).length
  const endingSoon = leases.filter((x) => x.status === 'actif' && lots.some((l) => l.id === x.lotId) && daysBetween(TODAY, x.end) <= 90 && daysBetween(TODAY, x.end) >= 0).length

  const tile = (l: Lot) => {
    const t = lotTone(l)
    const tk = ticketOf(l)
    const on = sel?.kind === 'lot' && sel.id === l.id
    return (
      <motion.button key={l.id} layout onClick={(e) => (e.stopPropagation(), setSel({ kind: 'lot', id: l.id }))} className={cn('relative flex h-[44px] min-w-0 flex-1 items-center justify-between rounded-xl px-3 text-left ring-1 transition-shadow', tone[t], on && 'shadow-[0_0_0_3px_rgba(31,107,255,0.45)]')}>
        <span className="min-w-0">
          <span className="block text-[13px] leading-tight font-bold">{l.number}</span>
          <span className="block truncate text-[12px] leading-tight text-muted">{ticketOf(l)?.urgency === 'urgent' ? 'Incident urgent' : canMoney && late(l) ? 'Retard' : lotStatusMeta[l.status].label}</span>
        </span>
        <span className="flex items-center gap-1">
          {tk && <Wrench size={12} />}
          {canMoney && late(l) && <Wallet size={12} />}
        </span>
      </motion.button>
    )
  }
  const empty = (k: string, slot?: string) => {
    const pr = canGrowth && slot ? prospects.find((p) => p.buildingId === b.id && p.units.includes(slot) && p.stage !== 'perdu' && !p.convertedOwnerId) : undefined
    if (pr)
      return (
        <button key={k} onClick={(e) => (e.stopPropagation(), nav(`/growth?p=${pr.id}`))} className="flex h-[46px] flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[#a78bfa] bg-[#f3efff] text-[10.5px] leading-tight font-semibold text-[#7c3aed]">
          <span>{slot} · prospect</span>
          <span className="font-medium opacity-80">{pr.name.split(' ').slice(-1)[0]}</span>
        </button>
      )
    return <span key={k} className="flex h-[44px] flex-1 items-center justify-center rounded-xl border border-dashed border-[#e6eaf2] text-[12px] text-faint">non géré</span>
  }

  return (
    <div className="mx-auto w-full max-w-[1240px] px-5 pt-[104px] pb-20 md:px-10">
      <div className="mb-4 flex items-center gap-1 text-[12.5px] text-muted">
        <button onClick={() => nav('/')} className="hover:text-ink">
          Carte
        </button>
        <span>›</span>
        <span className="font-semibold text-ink">{b.name}</span>
      </div>
      <div className="mb-6">
        <h1 className="text-[32px] leading-[1.08] font-extrabold tracking-[-0.035em]">{b.name}</h1>
        <p className="mt-2 text-[14px] text-muted">
          {b.address}, {b.quartier} · achevé en {b.built} · {b.floors} étages · {regimeMeta[b.regime].short.toLowerCase()} · syndic {b.syndic}
          {' · '}
          {occ}/{lots.length} loués{canIncidents ? ` · ${openTickets} incident${openTickets > 1 ? 's' : ''} ouvert${openTickets > 1 ? 's' : ''}` : ''}
          {canMoney ? ` · ${lateCount} loyer${lateCount > 1 ? 's' : ''} en attente` : ` · ${endingSoon} bail(aux) à échéance`}
        </p>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        {/* Étage par étage */}
        <div className="card p-5" onClick={() => setSel(null)}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-[17px] font-bold">Étage par étage</h2>
            <span className="text-[12.5px] text-muted">{lots.length} lots gérés</span>
          </div>
          <div className="mb-4" onClick={(e) => e.stopPropagation()}>
            <Seg
              value={filter}
              onChange={setFilter}
              items={[
                { value: 'tout', label: 'Tout' },
                ...(canIncidents ? [{ value: 'incidents' as Filter, label: 'Incidents' }] : []),
                ...(canMoney ? [{ value: 'loyers' as Filter, label: 'Loyers' }] : []),
                { value: 'vacants', label: 'À louer' },
              ]}
            />
          </div>
          <div>
            <div>
              {floors.map((f) => {
                const fl = lots.filter((l) => l.floor === f)
                const slots = Array.from({ length: b.perFloor }, (_, k) => `${f}${'ABC'[k]}`)
                const on = sel?.kind === 'floor' && sel.floor === f
                const hasLots = fl.length > 0
                return (
                  <div key={f} className={cn('group mb-1.5 flex items-center gap-2 rounded-xl p-0.5 transition-colors', on ? 'bg-frost' : '')}>
                    <button onClick={(e) => (e.stopPropagation(), hasLots && setSel({ kind: 'floor', floor: f }))} className={cn('num w-9 shrink-0 text-left text-[12px] font-semibold', on ? 'text-brand' : 'text-muted group-hover:text-body')}>
                      {f === 1 ? '1er' : `${f}e`}
                    </button>
                    <div className="flex min-w-0 flex-1 gap-2">{hasLots ? slots.map((sl) => ({ sl, l: fl.find((x) => x.number === sl) ?? null })).map(({ sl, l }, k) => (l ? tile(l) : empty(`${f}-${k}`, sl))) : <span className="flex h-[28px] flex-1 items-center justify-center rounded-xl border border-dashed border-[#eef1f6] text-[12px] text-faint">aucun lot géré</span>}</div>
                  </div>
                )
              })}
              {/* Rez-de-chaussée : hall + locaux */}
              <div className="mb-1.5 flex items-center gap-2 rounded-xl p-0.5">
                <span className="num w-9 shrink-0 text-left text-[12px] font-semibold text-muted">RDC</span>
                <div className="flex min-w-0 flex-1 gap-2">
                  {ground.map(tile)}
                  <button onClick={(e) => (e.stopPropagation(), setSel({ kind: 'common' }))} className={cn('flex h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border bg-white text-[12px] font-semibold text-body', sel?.kind === 'common' ? 'border-brand shadow-[0_0_0_3px_rgba(31,107,255,0.25)]' : 'border-line-strong')}>
                    <DoorOpen size={14} className="text-brand" /> Parties communes
                    {canIncidents && common.some((c) => c.kind === 'incident' && c.status !== 'termine') && <span className="h-2 w-2 rounded-full bg-[#f59e0b]" />}
                  </button>
                </div>
              </div>
            </div>

            {below.length > 0 && (
              <div className="mt-1.5 flex items-center gap-2 rounded-xl p-0.5">
                <span className="num w-9 shrink-0 text-left text-[12px] font-semibold text-muted">−1</span>
                <div className="flex min-w-0 flex-1 gap-2">{below.map(tile)}</div>
              </div>
            )}
          </div>
          <div className="mt-4 flex flex-wrap gap-4 text-[12px] text-muted">
            <Legend c="bg-[#f1faf5] ring-1 ring-[#cfe9da]" t="Loué, à jour" />
            <Legend c="bg-[#eef4ff] ring-1 ring-[#c9dafc]" t="À louer" />
            <Legend c="bg-[#fff8ec] ring-1 ring-[#f6dfb2]" t="À suivre" />
            <Legend c="bg-[#fdf0f0] ring-1 ring-[#f3c4c4]" t="Urgent" />
            <Legend c="border border-dashed border-line-strong bg-white" t="Non géré par l’agence" />
            {canGrowth && <Legend c="border border-dashed border-[#a78bfa] bg-[#f3efff]" t="Prospect Growth" />}
          </div>
        </div>

        {/* Panneau de contexte */}
        <aside className="lg:sticky lg:top-[100px] lg:h-fit">
          <AnimatePresence mode="wait">
            <motion.div key={sel ? (sel.kind === 'lot' ? sel.id : sel.kind === 'floor' ? `f${sel.floor}` : 'c') : 'none'} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -8 }} transition={{ duration: 0.2 }}>
              {sel?.kind === 'lot' ? (
                <LotPreview id={sel.id} />
              ) : sel?.kind === 'floor' ? (
                <FloorPanel floor={sel.floor} lots={lots.filter((l) => l.floor === sel.floor)} onLot={(lid) => setSel({ kind: 'lot', id: lid })} />
              ) : (
                <div className="space-y-4">
                  <section className="card p-5">
                    <h2 className="text-[17px] font-bold">L’immeuble</h2>
                    <dl className="mt-2 divide-y divide-[#eef1f6] text-[14px]">
                      {[
                        ['Concierge', b.info?.concierge == null ? 'À renseigner' : b.info.concierge ? 'Oui' : 'Non'],
                        ['Ascenseur', b.info?.elevator == null ? 'À renseigner' : b.info.elevator ? 'Oui' : 'Non'],
                        ['Chauffage', b.info?.heating ? (b.info.heating === 'collectif' ? 'Collectif' : 'Individuel') : 'À renseigner'],
                        ['Règlement de copropriété', b.info?.rules ? 'Disponible' : 'À joindre'],
                        ['Syndic', b.syndic],
                        ['Accès', 'Digicode transmis au cas par cas'],
                      ].map(([k, v]) => (
                        <div key={k} className="flex justify-between gap-3 py-2">
                          <dt className="text-muted">{k}</dt>
                          <dd className="truncate text-right font-semibold">{v}</dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                  <CommonPanel buildingId={b.id} items={common} intro={!sel} />
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </aside>
      </div>
    </div>
  )
}

function Legend({ c, t }: { c: string; t: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cn('h-3 w-5 rounded', c)} /> {t}
    </span>
  )
}

function Panel({ title, sub, children, right }: { title: ReactNode; sub?: ReactNode; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="card p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          {sub && <div className="text-[13px] font-semibold text-brand">{sub}</div>}
          <div className="text-[20px] font-bold tracking-[-0.02em]">{title}</div>
        </div>
        {right}
      </div>
      <div className="mt-4">{children}</div>
    </div>
  )
}

function LotPreview({ id }: { id: string }) {
  const nav = useNavigate()
  const lot = useStore((s) => s.lots.find((l) => l.id === id))!
  const lots = useStore((s) => s.lots)
  const tenant = useStore((s) => s.tenants.find((t) => t.id === lot.tenantId))
  const owner = useStore((s) => s.owners.find((o) => o.id === lot.ownerId))!
  const e = useStore((s) => s.echeances.find((x) => x.lotId === lot.id && x.period === PERIOD))
  const ticket = useTickets().find((t) => t.lotId === lot.id && t.stage !== 'termine')
  const docs = useStore((s) => s.documents.filter((d) => d.lotId === lot.id).length)
  const canMoney = usePerm('argent')
  const vatOn = useStore((s) => s.features.tva)
  const s = e ? statusOf(e) : null
  const vr = effectiveRegime(vatOf(lot), lots)
  return (
    <Panel title={`Lot ${lot.number}`} sub={`${lot.floor > 0 ? `${lot.floor === 1 ? '1er' : `${lot.floor}e`} étage` : lot.floor === 0 ? 'Rez-de-chaussée' : 'Sous-sol'} · ${lot.type}`} right={<Status tone={lotStatusMeta[lot.status].tone}>{lotStatusMeta[lot.status].label}</Status>}>
      <div className="space-y-2.5 text-[14px]">
        <Row k="Surface" v={`${lot.surface} m²`} />
        {tenant && <Row k="Locataire" v={`${tenant.firstName} ${tenant.lastName}`} />}
        <Row k="Propriétaire" v={owner.name} />
        {canMoney && e && <Row k="Loyer d’octobre" v={`${eur(totalOf(e))} · ${s === 'paye' ? 'payé' : s === 'partiel' ? `reste ${eur(dueOf(e))}` : s === 'retard' ? 'en retard' : 'à venir'}`} />}
        {vatOn && <Row k="TVA" v={vr === 'exonere' ? 'Exonéré' : `${REGIME_LABEL[vr]}${vr === 'option' || vr === 'taxable' ? ` · ${vatOf(lot).rate} %` : ''}`} />}
        <Row k="Documents" v={String(docs)} />
      </div>
      {ticket && (
        <div className="mt-4 flex items-center gap-2.5 rounded-2xl bg-warn-bg px-3.5 py-3 text-[13px]">
          <Wrench size={15} className="text-warn" />
          <span className="min-w-0 flex-1 truncate font-semibold text-warn">{ticket.title}</span>
        </div>
      )}
      <Button variant="brand" className="mt-5 w-full" iconRight={<ArrowRight size={16} />} onClick={() => nav(`/biens/${lot.id}`)}>
        Ouvrir le logement
      </Button>
    </Panel>
  )
}

function FloorPanel({ floor, lots, onLot }: { floor: number; lots: Lot[]; onLot: (id: string) => void }) {
  const tenants = useStore((s) => s.tenants)
  const tickets = useTickets()
  return (
    <Panel title={floor === 1 ? '1er étage' : `${floor}e étage`} sub={`${lots.length} logement${lots.length > 1 ? 's' : ''} géré${lots.length > 1 ? 's' : ''}`}>
      <div className="space-y-2">
        {lots.map((l) => {
          const t = tenants.find((x) => x.id === l.tenantId)
          const tk = tickets.find((x) => x.lotId === l.id && x.stage !== 'termine')
          return (
            <button key={l.id} onClick={() => onLot(l.id)} className="flex w-full items-center gap-3 rounded-2xl bg-mist px-3.5 py-3 text-left hover:bg-frost">
              <span className="num flex h-9 w-11 items-center justify-center rounded-xl bg-white text-[13px] font-bold">{l.number}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold">{t ? `${t.firstName} ${t.lastName}` : lotStatusMeta[l.status].label}</span>
                <span className="block truncate text-[12px] text-muted">
                  {l.type} · {l.surface} m²{tk ? ` · ${tk.title}` : ''}
                </span>
              </span>
              {tk && <Wrench size={14} className="text-warn" />}
            </button>
          )
        })}
      </div>
    </Panel>
  )
}

function CommonPanel({ buildingId, items, intro }: { buildingId: string; items: CommonItem[]; intro: boolean }) {
  const [add, setAdd] = useState<null | 'incident' | 'document'>(null)
  const canIncidents = useCan('incident_management')
  const incidents = canIncidents ? items.filter((i) => i.kind === 'incident') : []
  const docs = items.filter((i) => i.kind === 'document')
  return (
    <Panel title="Parties communes" sub={intro ? 'Touchez un étage ou un logement' : 'Immeuble'}>
      {canIncidents && <div className="text-[13px] font-semibold text-muted">Incidents</div>}
      <div className={cn('space-y-2', canIncidents && 'mt-2')}>
        {canIncidents && incidents.length === 0 && <div className="text-[13px] text-faint">Aucun incident en cours.</div>}
        {incidents.map((i) => (
          <div key={i.id} className="rounded-2xl bg-mist px-3.5 py-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2 text-[14px] font-semibold">
                <AlertTriangle size={14} className={i.status === 'termine' ? 'text-ok' : 'text-warn'} />
                <span className="truncate">{i.title}</span>
              </span>
              <span className="shrink-0 text-[12px] text-muted">{i.status === 'termine' ? 'Terminé' : i.status === 'en_cours' ? 'En cours' : 'Ouvert'}</span>
            </div>
            <div className="mt-0.5 text-[12px] text-muted">
              {i.area} · {fmtDate(i.date)}
              {i.note ? ` · ${i.note}` : ''}
            </div>
          </div>
        ))}
      </div>
      <div className={cn('text-[13px] font-semibold text-muted', canIncidents && 'mt-5')}>Documents</div>
      <div className="mt-2 space-y-1.5">
        {docs.map((d) => (
          <div key={d.id} className="flex items-center gap-2.5 rounded-xl px-1 py-1.5 text-[14px]">
            <FileText size={14} className="text-brand" />
            <span className="min-w-0 flex-1 truncate">{d.title}</span>
            <span className="text-[12px] text-faint">{fmtDate(d.date)}</span>
          </div>
        ))}
      </div>
      <div className={cn('mt-5 grid gap-2', canIncidents ? 'grid-cols-2' : 'grid-cols-1')}>
        {canIncidents && (
          <Button size="sm" icon={<Wrench size={14} />} onClick={() => setAdd('incident')}>
            Incident
          </Button>
        )}
        <Button size="sm" icon={<Plus size={14} />} onClick={() => setAdd('document')}>
          Document
        </Button>
      </div>
      <AddCommon buildingId={buildingId} kind={add} onClose={() => setAdd(null)} />
    </Panel>
  )
}

function AddCommon({ buildingId, kind, onClose }: { buildingId: string; kind: null | 'incident' | 'document'; onClose: () => void }) {
  const addCommonItem = useStore((s) => s.addCommonItem)
  const toast = useStore((s) => s.toast)
  const [title, setTitle] = useState('')
  const [area, setArea] = useState<CommonItem['area']>('Hall et circulations')
  const areas: CommonItem['area'][] = ['Hall et circulations', 'Ascenseur', 'Toiture et façade', 'Sous-sol et parkings', 'Syndic et assemblées']
  return (
    <Dialog open={!!kind} onClose={onClose} width={460}>
      <h2 className="text-[22px] font-bold tracking-[-0.02em]">{kind === 'incident' ? 'Incident des parties communes' : 'Document de l’immeuble'}</h2>
      <p className="mt-1.5 text-[14px] text-muted">Rattaché à l’immeuble, sans l’associer à un logement.</p>
      <div className="mt-5 space-y-4">
        <Field label={kind === 'incident' ? 'Ce qui se passe' : 'Nom du document'}>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={kind === 'incident' ? 'Ex. porte du hall qui ne ferme plus' : 'Ex. contrat d’entretien ascenseur'} />
        </Field>
        <Field label="Zone">
          <Select value={area} onChange={(e) => setArea(e.target.value as CommonItem['area'])}>
            {areas.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </Select>
        </Field>
        {kind === 'document' && <div className="rounded-2xl border-2 border-dashed border-ice bg-mist py-6 text-center text-[13px] text-muted">Déposer le fichier · démo</div>}
      </div>
      <Button variant="brand" className="mt-6 w-full" disabled={title.trim().length < 3} onClick={() => (addCommonItem({ buildingId, kind: kind!, area, title: title.trim(), date: '2026-10-15', status: kind === 'incident' ? 'ouvert' : undefined }), toast({ title: kind === 'incident' ? 'Incident enregistré' : 'Document ajouté', description: `${area} · parties communes` }), setTitle(''), onClose())}>
        Enregistrer
      </Button>
    </Dialog>
  )
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className="text-muted">{k}</span>
      <span className="num truncate text-right font-medium text-ink">{v}</span>
    </div>
  )
}

