import { AnimatePresence, motion, useDragControls } from 'motion/react'
import { AlertTriangle, ArrowLeft, Camera, Check, ChevronRight, CloudOff, FileText, Gauge, ImagePlus, KeyRound, Mic, PenLine, Plus, Sparkles, Trash2, Wand2, Wrench, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { STATE, VERDICT, anomalies, contentHash, defaultKeys, defaultMeters, entryItem, newItem, newRoom, progress, roomDone, roomsFor, suggestVerdict, tidy, ROOM_KINDS, type Edl, type EdlItem, type EdlKind, type EdlPhoto, type EdlRoom, type ItemState, type Verdict } from '../data/edl'
import { demoPhoto } from '../data/growth'
import { TODAY } from '../data/seed'
import { fmtDate } from '../lib/format'
import { useCan, useMe, useStore } from '../store/store'
import { EdlPreview } from '../ui/EdlPreview'
import { DepartureDialog } from '../ui/Departure'
import { Button, cn } from '../ui/kit'
import { Area, Big, Bottom, Frame, H, Label, readPhoto, useDictation } from './Visite'

/**
 * État des lieux d'entrée ou de sortie, sur le téléphone, de l'arrivée dans le logement au PDF signé.
 * Pièce par pièce : un toucher pour « Bon », photo et précision quand quelque chose ne va pas.
 * Rien n'est réputé en bon état sans avoir été contrôlé. Brouillon enregistré à chaque saisie.
 */
type View = { k: 'home' } | { k: 'room'; id: string } | { k: 'meters' } | { k: 'keys' } | { k: 'general' } | { k: 'recap' } | { k: 'sign' } | { k: 'done' }
const QUICK: ItemState[] = ['bon', 'usage', 'degrade', 'hs']

export default function EtatDesLieux() {
  const { id } = useParams()
  const loc = useLocation()
  const edl = useStore((s) => s.edls.find((x) => x.id === id))
  if (id === 'nouveau' || !edl) return <Start key={loc.key + loc.search} />
  return <Inspection key={edl.id} initial={edl} />
}

// ── 1. Démarrer : le bien, entrée ou sortie, tout le reste est repris ──
function Start() {
  const nav = useNavigate()
  const [sp] = useSearchParams()
  const me = useMe()
  const s = useStore()
  const [kind, setKind] = useState<EdlKind>((sp.get('kind') as EdlKind) ?? 'sortie')
  const [lotId, setLotId] = useState(sp.get('lot') ?? '')
  const [incoming, setIncoming] = useState('')
  const place = (lid: string) => {
    const l = s.lots.find((x) => x.id === lid)
    return l ? `${s.buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}` : ''
  }
  // Sortie : logements occupés, préavis d'abord · Entrée : logements libres ou bail en préparation
  const list = useMemo(() => {
    const ls = kind === 'sortie' ? s.lots.filter((l) => l.tenantId).sort((a, b) => Number(b.status === 'preavis') - Number(a.status === 'preavis')) : s.lots.filter((l) => !l.tenantId || s.leases.some((x) => x.lotId === l.id && (x.status === 'brouillon' || x.status === 'signature'))).sort((a, b) => Number(s.leases.some((x) => x.lotId === b.id && x.status !== 'actif')) - Number(s.leases.some((x) => x.lotId === a.id && x.status !== 'actif')))
    return ls.slice(0, 10)
  }, [kind, s.lots, s.leases])
  const lot = s.lots.find((l) => l.id === lotId)
  const b = s.buildings.find((x) => x.id === lot?.buildingId)
  const lease = s.leases.find((x) => x.lotId === lotId && (kind === 'sortie' ? x.id === lot?.leaseId : x.status !== 'termine')) ?? s.leases.find((x) => x.id === lot?.leaseId)
  const tenant = s.tenants.find((t) => t.id === (kind === 'sortie' ? lot?.tenantId : lease?.tenantId ?? lot?.tenantId))
  const owner = s.owners.find((o) => o.id === lot?.ownerId)
  const entry = kind === 'sortie' ? s.edls.filter((e) => e.lotId === lotId && e.kind === 'entree' && e.status === 'signe' && (!tenant || e.tenantId === tenant.id)).sort((a, c) => c.date.localeCompare(a.date))[0] : undefined
  const draft = s.edls.find((e) => e.lotId === lotId && e.kind === kind && e.status !== 'signe')
  const tenantName = tenant ? `${tenant.firstName} ${tenant.lastName}` : incoming.trim()
  const ok = !!lot && !!owner && tenantName.length > 1

  const begin = () => {
    if (!lot || !owner) return
    // Sortie : on reprend les pièces et éléments de l'entrée (mêmes libellés → comparaison directe), sans leurs constats
    const rooms: EdlRoom[] = entry ? entry.rooms.map((r) => ({ ...newRoom(r.name), items: r.items.map((i) => newItem(i.label, i.added)) })) : roomsFor(lot)
    const e: Edl = {
      id: `edl${Date.now().toString(36)}`,
      kind,
      lotId: lot.id,
      leaseId: lease?.id,
      tenantId: tenant?.id,
      ownerId: owner.id,
      tenantName,
      ownerName: owner.name,
      date: TODAY,
      by: me.name,
      status: 'brouillon',
      entryId: entry?.id,
      rooms,
      meters: entry ? entry.meters.map((m) => ({ id: m.id + 'x', label: m.label, number: m.number })) : defaultMeters(),
      keys: entry ? entry.keys.map((k) => ({ id: k.id + 'x', label: k.label })) : defaultKeys(lot),
      signatures: [],
      updatedAt: new Date().toISOString(),
    }
    s.saveEdl(e)
    nav(`/edl/${e.id}`, { replace: true })
  }

  return (
    <Frame title="État des lieux" onBack={() => nav(-1)}>
      <div className="space-y-5 px-5 pt-6 pb-6">
        <div>
          <div className="text-[24px] leading-tight font-bold tracking-[-0.02em]">Nouvel état des lieux</div>
          <p className="mt-1 text-[14px] text-muted">Choisissez le logement : adresse, parties, bail et compteurs sont repris de LocMate.</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ['entree', 'Entrée', 'Arrivée d’un locataire'],
              ['sortie', 'Sortie', 'Comparée à l’entrée'],
            ] as const
          ).map(([k, l, d]) => (
            <button key={k} onClick={() => (setKind(k), setLotId(''))} className={cn('rounded-2xl border p-3.5 text-left', kind === k ? 'border-brand bg-frost' : 'border-line bg-white')}>
              <span className={cn('block text-[15px] font-semibold', kind === k && 'text-electric')}>{l}</span>
              <span className="block text-[12px] text-muted">{d}</span>
            </button>
          ))}
        </div>
        <div className="space-y-1.5">
          <Label>{kind === 'sortie' ? 'Logements occupés · préavis en premier' : 'Logements libres ou bail en préparation'}</Label>
          {list.map((l) => {
            const t = s.tenants.find((x) => x.id === l.tenantId)
            return (
              <button key={l.id} onClick={() => setLotId(l.id)} className={cn('flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left text-[14px]', lotId === l.id ? 'border-brand bg-frost' : 'border-transparent bg-white shadow-[var(--shadow-card)]')}>
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{place(l.id)}</span>
                  <span className="block truncate text-[12px] text-muted">
                    {l.type} · {l.surface} m²{t ? ` · ${t.firstName} ${t.lastName}` : ''}
                  </span>
                </span>
                {l.status === 'preavis' && <span className="shrink-0 rounded-full bg-warn-bg px-2 py-0.5 text-[11px] font-semibold text-warn">Préavis</span>}
              </button>
            )
          })}
        </div>
        {lot && b && owner && (
          <div className="space-y-2 rounded-[20px] bg-white p-4 shadow-[var(--shadow-card)]" data-testid="edl-prefill">
            <div className="text-[11.5px] font-semibold tracking-wide text-faint uppercase">Repris de LocMate</div>
            <Info k="Adresse" v={`${b.address}, ${lot.floor}e étage · lot ${lot.number}`} />
            <Info k="Logement" v={`${lot.type} · ${lot.surface} m²${lot.annexes.length ? ` · ${lot.annexes.join(', ')}` : ''}`} />
            <Info k="Bailleur" v={owner.name} />
            {tenant ? <Info k="Locataire" v={`${tenant.firstName} ${tenant.lastName}`} /> : <Big label="Locataire entrant (à compléter)" value={incoming} onChange={setIncoming} placeholder="Nom et prénom" />}
            {lease && <Info k="Bail" v={`du ${fmtDate(lease.start)} au ${fmtDate(lease.end)}`} />}
            {kind === 'sortie' &&
              (entry ? (
                <div className="mt-1 flex items-start gap-2 rounded-xl bg-ok-bg px-3 py-2 text-[12.5px] text-ok">
                  <Check size={14} className="mt-0.5 shrink-0" />
                  <span>
                    État des lieux d’entrée du {fmtDate(entry.date)} retrouvé : observations et photos affichées pièce par pièce pour comparer.
                  </span>
                </div>
              ) : (
                <div className="mt-1 rounded-xl bg-warn-bg px-3 py-2 text-[12.5px] text-body">Aucun état des lieux d’entrée dans LocMate pour ce bail : la sortie sera faite sans comparaison automatique.</div>
              ))}
          </div>
        )}
        {draft && (
          <button onClick={() => nav(`/edl/${draft.id}`, { replace: true })} className="flex w-full items-center gap-3 rounded-2xl border border-brand/40 bg-frost/60 px-4 py-3 text-left">
            <PenLine size={16} className="text-brand" />
            <span className="min-w-0 flex-1 text-[13.5px]">
              <b>Reprendre l’état des lieux commencé</b>
              <span className="block text-[12px] text-muted">
                {progress(draft).done} / {progress(draft).total} éléments contrôlés · {fmtDate(draft.date)}
              </span>
            </span>
            <ChevronRight size={16} className="text-brand" />
          </button>
        )}
      </div>
      <Bottom>
        <Button variant="brand" size="lg" className="w-full" disabled={!ok} onClick={begin}>
          {draft ? 'Recommencer un nouvel état des lieux' : 'Commencer l’état des lieux'}
        </Button>
      </Bottom>
    </Frame>
  )
}
const Info = ({ k, v }: { k: string; v: string }) => (
  <div className="flex justify-between gap-3 text-[13px]">
    <span className="text-muted">{k}</span>
    <span className="text-right font-semibold">{v}</span>
  </div>
)

// ── 2. L'inspection ──
function Inspection({ initial }: { initial: Edl }) {
  const nav = useNavigate()
  const s = useStore()
  const [e, setE] = useState<Edl>(initial)
  const [view, setView] = useState<View>(initial.status === 'signe' ? { k: 'done' } : { k: 'home' })
  const [pdf, setPdf] = useState(false)
  const entry = s.edls.find((x) => x.id === e.entryId)
  const lot = s.lots.find((l) => l.id === e.lotId)!
  const b = s.buildings.find((x) => x.id === lot.buildingId)!
  const online = useOnline()
  // Verrou lu dans la version enregistrée : après signature, plus aucune saisie ne peut l'écraser
  const live = s.edls.find((x) => x.id === e.id) ?? e
  const locked = live.status === 'signe'
  // Chaque saisie est enregistrée tout de suite (store + copie locale sur le téléphone)
  const dirty = useRef(false)
  const update = (fn: (x: Edl) => Edl) => {
    if (locked) return
    dirty.current = true
    setE((x) => fn(x))
  }
  useEffect(() => {
    if (dirty.current && !locked) s.saveEdl(e)
  }, [e]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    document.getElementById('edl-scroll')?.scrollTo({ top: 0 })
    window.scrollTo({ top: 0 })
  }, [view])
  const setItem = (roomId: string, itemId: string, patch: Partial<EdlItem>) => update((x) => ({ ...x, rooms: x.rooms.map((r) => (r.id !== roomId ? r : { ...r, items: r.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)) })) }))
  const setRoom = (roomId: string, patch: Partial<EdlRoom>) => update((x) => ({ ...x, rooms: x.rooms.map((r) => (r.id === roomId ? { ...r, ...patch } : r)) }))
  const p = progress(e)
  const title = `${e.kind === 'entree' ? 'Entrée' : 'Sortie'} · ${b.name} ${lot.number}`
  const sub = locked ? 'Signé · archivé' : online ? 'Enregistré · synchronisé' : 'Hors ligne · enregistré sur le téléphone'
  const back = () => (view.k === 'home' || view.k === 'done' ? nav(-1) : setView(view.k === 'sign' ? { k: 'recap' } : { k: 'home' }))

  return (
    <Frame title={title} sub={sub} onBack={back}>
      {!online && !locked && (
        <div className="flex items-center gap-2 bg-warn-bg px-5 py-2 text-[12px] text-body">
          <CloudOff size={14} className="text-warn" /> Pas de réseau : continuez, tout est gardé sur le téléphone et sera envoyé au retour de la connexion.
        </div>
      )}
      {!locked && view.k !== 'sign' && (
        <div className="px-5 pt-4">
          <div className="flex items-center justify-between text-[12px] font-semibold">
            <span className="text-muted">
              {p.done} / {p.total} éléments contrôlés
            </span>
            {p.missing > 0 && <span className="text-faint">{p.missing} non contrôlés</span>}
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line">
            <motion.div className="h-full rounded-full bg-brand" animate={{ width: `${(p.done / Math.max(1, p.total)) * 100}%` }} />
          </div>
        </div>
      )}
      <AnimatePresence mode="wait">
        <motion.div key={view.k + ('id' in view ? view.id : '')} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.16 }} className="px-5 pt-4 pb-6">
          {view.k === 'home' && <Home e={e} entry={entry} go={setView} onAddRoom={(name) => update((x) => ({ ...x, rooms: [...x.rooms, newRoom(name)] }))} />}
          {view.k === 'room' && (
            <RoomView
              room={e.rooms.find((r) => r.id === view.id)!}
              e={e}
              entry={entry}
              setItem={(iid, patch) => setItem(view.id, iid, patch)}
              setRoom={(patch) => setRoom(view.id, patch)}
              onRemove={() => (update((x) => ({ ...x, rooms: x.rooms.filter((r) => r.id !== view.id) })), setView({ k: 'home' }))}
              onPrev={() => {
                const i = e.rooms.findIndex((r) => r.id === view.id)
                setView(i > 0 ? { k: 'room', id: e.rooms[i - 1].id } : { k: 'home' })
              }}
              onGo={(d) => {
                const i = e.rooms.findIndex((r) => r.id === view.id)
                const next = e.rooms[i + d]
                if (next) setView({ k: 'room', id: next.id })
                else if (d > 0) setView({ k: 'meters' })
                else setView({ k: 'home' })
              }}
              onNext={() => {
                const i = e.rooms.findIndex((r) => r.id === view.id)
                const next = e.rooms.slice(i + 1).find((r) => !roomDone(r)) ?? e.rooms.find((r) => !roomDone(r) && r.id !== view.id)
                setView(next ? { k: 'room', id: next.id } : { k: 'meters' })
              }}
            />
          )}
          {view.k === 'meters' && <MetersView e={e} entry={entry} update={update} onNext={() => setView({ k: 'keys' })} />}
          {view.k === 'keys' && <KeysView e={e} entry={entry} update={update} onNext={() => setView({ k: 'general' })} />}
          {view.k === 'general' && <GeneralView e={e} update={update} onNext={() => setView({ k: 'recap' })} />}
          {view.k === 'recap' && <Recap e={e} entry={entry} go={setView} onPdf={() => setPdf(true)} update={update} />}
          {view.k === 'sign' && <Sign e={e} onSigned={() => setView({ k: 'done' })} />}
          {view.k === 'done' && <Done e={live} onPdf={() => setPdf(true)} />}
        </motion.div>
      </AnimatePresence>
      {view.k === 'home' && !locked && (
        <Bottom>
          <Button variant="brand" size="lg" className="w-full" onClick={() => setView({ k: 'recap' })}>
            Récapitulatif et signature
          </Button>
        </Bottom>
      )}
      <EdlPreview id={e.id} open={pdf} onClose={() => setPdf(false)} />
    </Frame>
  )
}

function useOnline() {
  const [on, setOn] = useState(typeof navigator === 'undefined' ? true : navigator.onLine)
  useEffect(() => {
    const up = () => setOn(true)
    const down = () => setOn(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => (window.removeEventListener('online', up), window.removeEventListener('offline', down))
  }, [])
  return on
}

// ── Accueil de l'état des lieux : les pièces, puis compteurs, clés, observations ──
function Home({ e, entry, go, onAddRoom }: { e: Edl; entry?: Edl; go: (v: View) => void; onAddRoom: (name: string) => void }) {
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const meters = e.meters.filter((m) => m.index).length
  const keys = e.keys.filter((k) => k.qty !== undefined).length
  return (
    <div className="space-y-4">
      {entry && (
        <div className="rounded-2xl bg-frost/70 px-4 py-3 text-[12.5px] text-electric">
          Comparaison avec l’entrée du <b>{fmtDate(entry.date)}</b> : l’état d’origine et ses photos s’affichent sous chaque élément.
        </div>
      )}
      <H>Pièce par pièce</H>
      <div className="space-y-2">
        {e.rooms.map((r) => {
          const done = r.items.filter((i) => i.state).length
          const bad = r.items.filter((i) => i.state === 'degrade' || i.state === 'hs' || i.verdict === 'degradation').length
          const photo = r.items.flatMap((i) => i.photos)[0]
          return (
            <button key={r.id} onClick={() => go({ k: 'room', id: r.id })} className="flex w-full items-center gap-3 rounded-[20px] bg-white px-3.5 py-3 text-left shadow-[var(--shadow-card)]" data-testid="edl-room">
              <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl', roomDone(r) ? 'bg-ok-bg text-ok' : 'bg-mist text-faint')}>{photo ? <img src={photo.src} className="h-full w-full object-cover" /> : roomDone(r) ? <Check size={18} /> : <span className="text-[12px] font-bold">{done}</span>}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold">{r.name}</span>
                <span className="block text-[12px] text-muted">
                  {done} / {r.items.length} contrôlés{bad ? ` · ` : ''}
                  {bad > 0 && <b className="text-crit">{bad} anomalie{bad > 1 ? 's' : ''}</b>}
                </span>
              </span>
              <ChevronRight size={16} className="text-faint" />
            </button>
          )
        })}
      </div>
      {adding ? (
        <div className="space-y-2 rounded-[20px] bg-white p-3.5 shadow-[var(--shadow-card)]">
          <div className="flex flex-wrap gap-1.5">
            {ROOM_KINDS.map((k) => (
              <button key={k} onClick={() => setName(k)} className={cn('h-9 rounded-full border px-3 text-[12.5px] font-semibold', name === k ? 'border-brand bg-frost text-electric' : 'border-line bg-white')}>
                {k}
              </button>
            ))}
          </div>
          <input value={name} onChange={(x) => setName(x.target.value)} placeholder="Ou un nom (Dressing, Bureau…)" className="h-12 w-full rounded-2xl border border-line-strong bg-white px-4 text-[15px] outline-none" />
          <Button variant="brand" className="w-full" disabled={!name.trim()} onClick={() => (onAddRoom(name.trim()), setAdding(false), setName(''))}>
            Ajouter la pièce
          </Button>
        </div>
      ) : (
        <button onClick={() => setAdding(true)} className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-line-strong py-3 text-[13.5px] font-semibold text-brand">
          <Plus size={15} /> Ajouter une pièce
        </button>
      )}
      <H>Le reste</H>
      <div className="space-y-2">
        <Tile icon={<Gauge size={17} />} title="Compteurs" sub={`${meters} / ${e.meters.length} relevés`} ok={meters === e.meters.length} onClick={() => go({ k: 'meters' })} />
        <Tile icon={<KeyRound size={17} />} title="Clés, badges, télécommandes" sub={`${keys} / ${e.keys.length} comptés`} ok={keys === e.keys.length} onClick={() => go({ k: 'keys' })} />
        <Tile icon={<Sparkles size={17} />} title="Propreté et observations" sub={e.cleanliness ? { propre: 'Propre', a_nettoyer: 'À nettoyer', sale: 'Sale' }[e.cleanliness] : 'À renseigner'} ok={!!e.cleanliness} onClick={() => go({ k: 'general' })} />
      </div>
    </div>
  )
}
function Tile({ icon, title, sub, ok, onClick }: { icon: ReactNode; title: string; sub: string; ok: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 rounded-[20px] bg-white px-3.5 py-3 text-left shadow-[var(--shadow-card)]">
      <span className={cn('flex h-11 w-11 items-center justify-center rounded-xl', ok ? 'bg-ok-bg text-ok' : 'bg-frost text-brand')}>{ok ? <Check size={18} /> : icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold">{title}</span>
        <span className="block text-[12px] text-muted">{sub}</span>
      </span>
      <ChevronRight size={16} className="text-faint" />
    </button>
  )
}

// ── Une pièce : la liste de ses éléments, un toucher par élément ──
function RoomView({ room, e, entry, setItem, setRoom, onRemove, onNext, onPrev, onGo }: { room: EdlRoom; e: Edl; entry?: Edl; setItem: (id: string, p: Partial<EdlItem>) => void; setRoom: (p: Partial<EdlRoom>) => void; onRemove: () => void; onNext: () => void; onPrev: () => void; onGo: (d: 1 | -1) => void }) {
  const [open, setOpen] = useState<string | null>(null)
  const [adding, setAdding] = useState('')
  const sortie = e.kind === 'sortie'
  const rest = room.items.filter((i) => !i.state)
  const dict = useDictation((t) => setRoom({ note: `${room.note ? `${room.note} ` : ''}${t}` }))
  // À revérifier en priorité : ce que l'entrée signalait déjà
  const watch = sortie ? room.items.filter((i) => {
    const b = entryItem(entry, room.name, i.label)
    return b && (b.note || (b.state && STATE[b.state].rank >= 2))
  }) : []
  const pick = (it: EdlItem, st: ItemState, quiet = false) => {
    const b = entryItem(entry, room.name, it.label)
    const v = sortie ? suggestVerdict(b?.state, st) : undefined
    setItem(it.id, { state: st, verdict: v })
    if (quiet) return
    if (st === 'degrade' || st === 'hs' || v === 'degradation') setOpen(it.id)
    else if (open === it.id) setOpen(null)
  }
  const idx = e.rooms.findIndex((r) => r.id === room.id)
  const swipe = useDragControls()
  return (
    <motion.div
      className="space-y-3"
      drag="x"
      dragListener={false}
      dragControls={swipe}
      // Jamais depuis un champ de saisie (sélection de texte, dictée)
      onPointerDown={(ev) => !(ev.target as HTMLElement).closest('input, textarea') && swipe.start(ev)}
      dragDirectionLock
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.18}
      dragSnapToOrigin
      onDragEnd={(_, i) => (i.offset.x < -110 ? onGo(1) : i.offset.x > 110 ? onGo(-1) : undefined)}>
      <div className="flex items-center justify-between text-[11.5px] font-semibold text-faint">
        <button onClick={onPrev} className="hover:text-brand">‹ {idx > 0 ? e.rooms[idx - 1].name : 'Pièces'}</button>
        <span>
          Pièce {idx + 1} / {e.rooms.length} · glissez pour changer
        </span>
        <button onClick={() => onGo(1)} className="hover:text-brand">{idx < e.rooms.length - 1 ? e.rooms[idx + 1].name : 'Compteurs'} ›</button>
      </div>
      <div className="flex items-center justify-between gap-2">
        <input value={room.name} onChange={(x) => setRoom({ name: x.target.value })} className="min-w-0 flex-1 bg-transparent text-[22px] font-bold tracking-[-0.02em] outline-none" aria-label="Nom de la pièce" />
        <button onClick={onRemove} aria-label="Retirer la pièce" className="flex h-9 w-9 items-center justify-center rounded-full text-faint hover:bg-crit-bg hover:text-crit">
          <Trash2 size={15} />
        </button>
      </div>
      {watch.length > 0 && (
        <div className="rounded-2xl bg-warn-bg px-4 py-2.5 text-[12.5px] text-body">
          <b>À revérifier (signalé à l’entrée) :</b> {watch.map((i) => i.label).join(', ')}
        </div>
      )}
      <div className="space-y-2">
        {room.items.map((it) => {
          const before = sortie ? entryItem(entry, room.name, it.label) : undefined
          const isOpen = open === it.id
          return (
            <div key={it.id} className={cn('rounded-[18px] bg-white shadow-[var(--shadow-card)]', it.state === 'degrade' || it.state === 'hs' ? 'ring-1 ring-crit/25' : '')} data-testid="edl-item">
              <button onClick={() => setOpen(isOpen ? null : it.id)} className="flex w-full items-start justify-between gap-2 px-3.5 pt-3 text-left">
                <span className="min-w-0">
                  <span className="block text-[14.5px] font-semibold">{it.label}</span>
                  {before && (
                    <span className="mt-0.5 block text-[11.5px] text-muted">
                      Entrée : <b>{before.state ? STATE[before.state].label : 'non contrôlé'}</b>
                      {before.note ? ` · ${before.note}` : ''}
                      {before.photos.length ? ` · ${before.photos.length} photo` : ''}
                    </span>
                  )}
                  {!before && it.note && <span className="mt-0.5 block truncate text-[11.5px] text-muted">{it.note}</span>}
                </span>
                <span className="flex shrink-0 items-center gap-1 text-[11.5px] text-faint">
                  {it.photos.length > 0 && (
                    <span className="flex items-center gap-0.5">
                      <Camera size={12} /> {it.photos.length}
                    </span>
                  )}
                  {it.verdict && <span className={cn('rounded-full px-2 py-0.5 font-semibold', VERDICT[it.verdict].tone === 'crit' ? 'bg-crit-bg text-crit' : VERDICT[it.verdict].tone === 'ok' ? 'bg-ok-bg text-ok' : 'bg-mist text-body')}>{VERDICT[it.verdict].label}</span>}
                </span>
              </button>
              <div className="grid grid-cols-4 gap-1.5 px-3 pt-2.5 pb-3">
                {QUICK.map((st) => (
                  <button key={st} onClick={() => pick(it, st)} className={cn('h-10 rounded-xl border text-[13px] font-semibold transition', it.state === st ? (st === 'bon' ? 'border-ok bg-ok text-white' : st === 'usage' ? 'border-navy bg-navy text-white' : st === 'degrade' ? 'border-warn bg-warn text-white' : 'border-crit bg-crit text-white') : 'border-line bg-white text-body')}>
                    {STATE[st].short}
                  </button>
                ))}
              </div>
              <AnimatePresence>
                {isOpen && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                    <ItemDetail it={it} before={before} sortie={sortie} roomName={room.name} set={(patch) => setItem(it.id, patch)} />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )
        })}
      </div>
      {adding ? (
        <div className="flex gap-2">
          <input autoFocus value={adding === ' ' ? '' : adding} onChange={(x) => setAdding(x.target.value || ' ')} placeholder="Équipement ou élément" className="h-12 min-w-0 flex-1 rounded-2xl border border-line-strong bg-white px-4 text-[15px] outline-none" />
          <Button variant="brand" disabled={!adding.trim()} onClick={() => (setRoom({ items: [...room.items, newItem(adding.trim(), true)] }), setAdding(''))}>
            Ajouter
          </Button>
        </div>
      ) : (
        <button onClick={() => setAdding(' ')} className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-line-strong py-2.5 text-[13px] font-semibold text-brand">
          <Plus size={14} /> Ajouter un équipement ou un élément
        </button>
      )}
      <div className="relative">
        <Area label="Observation sur la pièce" value={room.note ?? ''} onChange={(x) => setRoom({ note: x })} rows={2} />
        <button onClick={dict.start} className={cn('absolute top-0 right-0 flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold', dict.on ? 'bg-crit-bg text-crit' : 'bg-frost text-electric')}>
          <Mic size={13} /> {dict.on ? 'J’écoute…' : 'Dicter'}
        </button>
      </div>
      <div className="sticky bottom-0 -mx-5 space-y-2 border-t border-line bg-white/95 px-5 pt-3 pb-5 backdrop-blur">
        {rest.length > 0 && (
          <button onClick={() => rest.forEach((i) => pick(i, 'bon', true))} className="h-11 w-full rounded-2xl border border-ok/40 bg-ok-bg text-[13.5px] font-semibold text-ok">
            J’ai vérifié : les {rest.length} éléments restants sont en bon état
          </button>
        )}
        <Button variant="brand" size="lg" className="w-full" onClick={onNext}>
          {rest.length ? `Pièce suivante (${rest.length} non contrôlé${rest.length > 1 ? 's' : ''})` : 'Pièce suivante'}
        </Button>
      </div>
    </motion.div>
  )
}

/** Détail d'un élément : photos, précision (dictée), et à la sortie la comparaison avec l'entrée. */
function ItemDetail({ it, before, sortie, roomName, set }: { it: EdlItem; before?: EdlItem; sortie: boolean; roomName: string; set: (p: Partial<EdlItem>) => void }) {
  const dict = useDictation((t) => set({ note: `${it.note ? `${it.note} ` : ''}${t}` }))
  const suggested = it.note ? tidy(it.note) : ''
  return (
    <div className="space-y-3 border-t border-line px-3.5 pt-3 pb-3.5">
      {sortie && (
        <div className="grid grid-cols-2 gap-2" data-testid="edl-compare">
          <figure className="min-w-0">
            <div className="mb-1 text-[11px] font-semibold text-muted">À l’entrée{before?.state ? ` · ${STATE[before.state].short}` : ''}</div>
            {before?.photos[0] ? <img src={before.photos[0].src} className="aspect-[4/3] w-full rounded-xl object-cover" /> : <div className="flex aspect-[4/3] items-center justify-center rounded-xl bg-mist text-center text-[11px] text-faint">Pas de photo à l’entrée</div>}
          </figure>
          <figure className="min-w-0">
            <div className="mb-1 text-[11px] font-semibold text-muted">Aujourd’hui{it.state ? ` · ${STATE[it.state].short}` : ''}</div>
            {it.photos[0] ? <img src={it.photos[0].src} className="aspect-[4/3] w-full rounded-xl object-cover" /> : <div className="flex aspect-[4/3] items-center justify-center rounded-xl border border-dashed border-line-strong text-center text-[11px] text-faint">Photo à prendre</div>}
          </figure>
        </div>
      )}
      <PhotoRow photos={it.photos} label={`${roomName} · ${it.label}`} onChange={(photos) => set({ photos })} />
      <div className="relative">
        <Label>Précision</Label>
        <textarea value={it.note ?? ''} onChange={(x) => set({ note: x.target.value })} rows={2} placeholder="Ex. tache de 5 cm sur le mur gauche" className="w-full rounded-2xl border border-line-strong bg-white px-4 py-2.5 text-[14.5px] outline-none focus:border-brand" />
        <button onClick={dict.start} className={cn('absolute top-0 right-0 flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold', dict.on ? 'bg-crit-bg text-crit' : 'bg-frost text-electric')}>
          <Mic size={13} /> {dict.on ? 'J’écoute…' : 'Dicter'}
        </button>
        {suggested && suggested !== it.note && (
          <button onClick={() => set({ note: suggested })} className="mt-1 flex items-center gap-1 text-[12px] font-semibold text-brand">
            <Wand2 size={12} /> Mettre au propre : « {suggested.length > 60 ? suggested.slice(0, 60) + '…' : suggested} »
          </button>
        )}
      </div>
      {sortie && it.state && (
        <div>
          <Label>Votre lecture (validée par vous, jamais automatique)</Label>
          <div className="grid grid-cols-2 gap-1.5">
            {(Object.keys(VERDICT) as Verdict[]).map((v) => (
              <button key={v} onClick={() => set({ verdict: v })} className={cn('h-10 rounded-xl border text-[12.5px] font-semibold', it.verdict === v ? (v === 'degradation' ? 'border-crit bg-crit text-white' : 'border-navy bg-navy text-white') : 'border-line bg-white text-body')}>
                {VERDICT[v].label}
              </button>
            ))}
          </div>
          {before?.state && <div className="mt-1 text-[11.5px] text-faint">Proposition à partir des deux états : {VERDICT[suggestVerdict(before.state, it.state)!].label.toLowerCase()}.</div>}
        </div>
      )}
    </div>
  )
}

/** Photos : appareil du téléphone, galerie, ou visuel de démonstration. */
function PhotoRow({ photos, label, onChange, max = 6 }: { photos: EdlPhoto[]; label: string; onChange: (p: EdlPhoto[]) => void; max?: number }) {
  const cam = useRef<HTMLInputElement>(null)
  const gal = useRef<HTMLInputElement>(null)
  const add = async (files: FileList | null) => {
    if (!files?.length) return
    const out: EdlPhoto[] = []
    for (const f of Array.from(files).slice(0, max)) {
      if (!f.type.startsWith('image/') || f.size > 15 * 1024 * 1024) continue
      out.push({ id: `p${Date.now()}${out.length}`, src: await readPhoto(f), at: new Date().toISOString() })
    }
    onChange([...photos, ...out].slice(0, max))
  }
  return (
    <div>
      <input ref={cam} type="file" accept="image/*" capture="environment" className="hidden" onChange={(x) => add(x.target.files)} />
      <input ref={gal} type="file" accept="image/*" multiple className="hidden" onChange={(x) => add(x.target.files)} />
      <div className="no-scrollbar flex gap-2 overflow-x-auto">
        {photos.map((ph) => (
          <div key={ph.id} className="relative shrink-0">
            <img src={ph.src} className="h-20 w-24 rounded-xl object-cover" />
            <button onClick={() => onChange(photos.filter((x) => x.id !== ph.id))} aria-label="Retirer la photo" className="absolute top-1 right-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/50 text-white">
              <X size={12} />
            </button>
          </div>
        ))}
        {photos.length < max && (
          <>
            <button onClick={() => cam.current?.click()} className="btn-brand flex h-20 w-24 shrink-0 flex-col items-center justify-center gap-1 rounded-xl text-[11.5px] font-semibold text-white">
              <Camera size={18} /> Photo
            </button>
            <button onClick={() => gal.current?.click()} className="flex h-20 w-20 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-line-strong bg-white text-[11px] font-semibold">
              <ImagePlus size={16} className="text-brand" /> Galerie
            </button>
            <button onClick={() => onChange([...photos, { id: `pd${Date.now()}`, src: demoPhoto(label, 20 + ((photos.length * 70 + label.length * 13) % 300)), at: new Date().toISOString(), demo: true }])} className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border border-dashed border-line-strong text-center text-[10.5px] font-semibold text-faint">
              Visuel démo
            </button>
          </>
        )}
      </div>
    </div>
  )
}

// ── Compteurs, clés, observations générales ──
function MetersView({ e, entry, update, onNext }: { e: Edl; entry?: Edl; update: (fn: (x: Edl) => Edl) => void; onNext: () => void }) {
  const set = (id: string, patch: Partial<Edl['meters'][number]>) => update((x) => ({ ...x, meters: x.meters.map((m) => (m.id === id ? { ...m, ...patch } : m)) }))
  return (
    <div className="space-y-3">
      <H>Compteurs</H>
      {e.meters.map((m) => {
        const before = entry?.meters.find((x) => x.label === m.label)
        return (
          <div key={m.id} className="space-y-2 rounded-[20px] bg-white p-3.5 shadow-[var(--shadow-card)]">
            <div className="flex items-center justify-between">
              <span className="text-[15px] font-semibold">{m.label}</span>
              {before?.index && <span className="text-[11.5px] text-muted">Entrée : {before.index}</span>}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input value={m.number ?? ''} onChange={(x) => set(m.id, { number: x.target.value })} placeholder="N° du compteur" className="h-11 rounded-xl border border-line-strong bg-white px-3 text-[14px] outline-none" />
              <input value={m.index ?? ''} onChange={(x) => set(m.id, { index: x.target.value })} placeholder="Index relevé" inputMode="decimal" className="h-11 rounded-xl border border-line-strong bg-white px-3 text-[14px] font-semibold outline-none" aria-label={`Index ${m.label}`} />
            </div>
            <PhotoRow photos={m.photo ? [m.photo] : []} label={`Compteur ${m.label}`} max={1} onChange={(p) => set(m.id, { photo: p[0] })} />
          </div>
        )
      })}
      <button onClick={() => update((x) => ({ ...x, meters: [...x.meters, { id: `m${Date.now()}`, label: x.meters.some((m) => m.label === 'Gaz') ? 'Autre compteur' : 'Gaz' }] }))} className="w-full text-center text-[13px] font-semibold text-brand">
        + Ajouter un compteur
      </button>
      <Button variant="brand" size="lg" className="w-full" onClick={onNext}>
        Clés et accès
      </Button>
    </div>
  )
}
function KeysView({ e, entry, update, onNext }: { e: Edl; entry?: Edl; update: (fn: (x: Edl) => Edl) => void; onNext: () => void }) {
  const [label, setLabel] = useState('')
  const set = (id: string, qty: number) => update((x) => ({ ...x, keys: x.keys.map((k) => (k.id === id ? { ...k, qty: Math.max(0, qty) } : k)) }))
  return (
    <div className="space-y-3">
      <H>{e.kind === 'sortie' ? 'Clés restituées' : 'Clés remises'}</H>
      {e.keys.map((k) => {
        const before = entry?.keys.find((x) => x.label === k.label)?.qty
        const short = before !== undefined && k.qty !== undefined && k.qty < before
        return (
          <div key={k.id} className="flex items-center gap-3 rounded-[20px] bg-white px-3.5 py-3 shadow-[var(--shadow-card)]">
            <span className="min-w-0 flex-1">
              <span className="block text-[14.5px] font-semibold">{k.label}</span>
              {before !== undefined && <span className={cn('block text-[11.5px]', short ? 'font-semibold text-crit' : 'text-muted')}>{short ? `${before - k.qty!} manquante(s) · ` : ''}remis à l’entrée : {before}</span>}
            </span>
            <button onClick={() => set(k.id, (k.qty ?? 1) - 1)} className="h-10 w-10 rounded-full bg-mist text-[18px] font-bold" aria-label="Moins">
              −
            </button>
            <span className="num w-7 text-center text-[18px] font-bold">{k.qty ?? '—'}</span>
            <button onClick={() => set(k.id, (k.qty ?? 0) + 1)} className="h-10 w-10 rounded-full bg-frost text-[18px] font-bold text-brand" aria-label="Plus">
              +
            </button>
          </div>
        )
      })}
      <div className="flex gap-2">
        <input value={label} onChange={(x) => setLabel(x.target.value)} placeholder="Autre (vigik, clé de garage…)" className="h-11 min-w-0 flex-1 rounded-2xl border border-line-strong bg-white px-4 text-[14px] outline-none" />
        <Button disabled={!label.trim()} onClick={() => (update((x) => ({ ...x, keys: [...x.keys, { id: `k${Date.now()}`, label: label.trim(), qty: 1 }] })), setLabel(''))}>
          Ajouter
        </Button>
      </div>
      <Button variant="brand" size="lg" className="w-full" onClick={onNext}>
        Propreté et observations
      </Button>
    </div>
  )
}
function GeneralView({ e, update, onNext }: { e: Edl; update: (fn: (x: Edl) => Edl) => void; onNext: () => void }) {
  const dict = useDictation((t) => update((x) => ({ ...x, generalNote: `${x.generalNote ? `${x.generalNote} ` : ''}${t}` })))
  return (
    <div className="space-y-4">
      <H>Propreté et observations</H>
      <div>
        <Label>Propreté du logement</Label>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ['propre', 'Propre'],
              ['a_nettoyer', 'À nettoyer'],
              ['sale', 'Sale'],
            ] as const
          ).map(([k, l]) => (
            <button key={k} onClick={() => update((x) => ({ ...x, cleanliness: k }))} className={cn('h-11 rounded-2xl border text-[13.5px] font-semibold', e.cleanliness === k ? 'border-brand bg-frost text-electric' : 'border-line bg-white')}>
              {l}
            </button>
          ))}
        </div>
      </div>
      <div className="relative">
        <Area label="Observations générales" value={e.generalNote ?? ''} onChange={(x) => update((y) => ({ ...y, generalNote: x }))} />
        <button onClick={dict.start} className={cn('absolute top-0 right-0 flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold', dict.on ? 'bg-crit-bg text-crit' : 'bg-frost text-electric')}>
          <Mic size={13} /> {dict.on ? 'J’écoute…' : 'Dicter'}
        </button>
      </div>
      {e.kind === 'sortie' && <Big label="Nouvelle adresse du locataire" value={e.newAddress ?? ''} onChange={(x) => update((y) => ({ ...y, newAddress: x }))} placeholder="Pour la restitution du dépôt de garantie" />}
      <Button variant="brand" size="lg" className="w-full" onClick={onNext}>
        Récapitulatif
      </Button>
    </div>
  )
}

// ── Récapitulatif : vérifier, corriger les oublis, choisir les suivis ──
function Recap({ e, entry, go, onPdf, update }: { e: Edl; entry?: Edl; go: (v: View) => void; onPdf: () => void; update: (fn: (x: Edl) => Edl) => void }) {
  const canIncidents = useCan('incident_management')
  const an = anomalies(e)
  const p = progress(e)
  const meters = e.meters.filter((m) => !m.index)
  const keys = e.keys.filter((k) => k.qty === undefined)
  const notChecked = e.rooms.filter((r) => r.items.some((i) => !i.state))
  const toggle = (roomId: string, itemId: string) => update((x) => ({ ...x, rooms: x.rooms.map((r) => (r.id !== roomId ? r : { ...r, items: r.items.map((i) => (i.id === itemId ? { ...i, followUp: !i.followUp } : i)) })) }))
  const sortie = e.kind === 'sortie'
  const changes = sortie ? e.rooms.flatMap((r) => r.items.filter((i) => i.verdict && i.verdict !== 'inchange').map((i) => ({ r, i }))) : []
  return (
    <div className="space-y-4">
      <H>Récapitulatif</H>
      <div className="grid grid-cols-3 gap-2">
        <Stat n={p.done} l="contrôlés" />
        <Stat n={an.length} l="anomalies" tone={an.length ? 'crit' : undefined} />
        <Stat n={e.rooms.reduce((a, r) => a + r.items.reduce((c, i) => c + i.photos.length, 0), 0)} l="photos" />
      </div>
      {(p.missing > 0 || meters.length > 0 || keys.length > 0 || !e.cleanliness) && (
        <div className="space-y-1.5 rounded-[20px] bg-warn-bg p-4 text-[13px]" data-testid="edl-missing">
          <div className="flex items-center gap-1.5 font-bold">
            <AlertTriangle size={14} className="text-warn" /> Oublis possibles
          </div>
          {notChecked.map((r) => (
            <button key={r.id} onClick={() => go({ k: 'room', id: r.id })} className="block text-left underline-offset-2 hover:underline">
              {r.name} : {r.items.filter((i) => !i.state).length} élément(s) non contrôlé(s) →
            </button>
          ))}
          {meters.length > 0 && (
            <button onClick={() => go({ k: 'meters' })} className="block text-left">
              Compteurs non relevés : {meters.map((m) => m.label).join(', ')} →
            </button>
          )}
          {keys.length > 0 && (
            <button onClick={() => go({ k: 'keys' })} className="block text-left">
              Clés non comptées : {keys.length} →
            </button>
          )}
          {!e.cleanliness && (
            <button onClick={() => go({ k: 'general' })} className="block text-left">
              Propreté non renseignée →
            </button>
          )}
          <div className="pt-1 text-[11.5px] text-muted">Vous pouvez signer quand même : les éléments non contrôlés figureront comme tels dans le document, jamais comme « bon état ».</div>
        </div>
      )}
      {sortie && entry && (
        <div className="rounded-[20px] bg-white p-4 shadow-[var(--shadow-card)]">
          <div className="text-[12px] font-semibold tracking-wide text-faint uppercase">Comparaison avec l’entrée</div>
          {changes.length === 0 ? (
            <div className="mt-1 text-[13.5px] text-muted">Aucune différence relevée pour l’instant.</div>
          ) : (
            <div className="mt-2 space-y-2">
              {changes.map(({ r, i }) => {
                const before = entryItem(entry, r.name, i.label)
                return (
                  <div key={i.id} className="flex items-center gap-2.5">
                    <div className="flex shrink-0 gap-1">
                      {before?.photos[0] ? <img src={before.photos[0].src} className="h-11 w-14 rounded-lg object-cover" /> : <div className="h-11 w-14 rounded-lg bg-mist" />}
                      {i.photos[0] ? <img src={i.photos[0].src} className="h-11 w-14 rounded-lg object-cover" /> : <div className="h-11 w-14 rounded-lg border border-dashed border-line-strong" />}
                    </div>
                    <div className="min-w-0 flex-1 text-[12.5px]">
                      <div className="truncate font-semibold">
                        {r.name} · {i.label}
                      </div>
                      <div className="text-muted">
                        {before?.state ? STATE[before.state].short : '?'} → {i.state ? STATE[i.state].short : '?'} · <b className={i.verdict === 'degradation' ? 'text-crit' : 'text-body'}>{VERDICT[i.verdict!].label}</b>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
      {an.length > 0 && (
        <div className="rounded-[20px] bg-white p-4 shadow-[var(--shadow-card)]">
          <div className="text-[12px] font-semibold tracking-wide text-faint uppercase">Anomalies</div>
          {canIncidents && <div className="mt-0.5 text-[12px] text-muted">Cochez seulement celles qui demandent un suivi : un incident sera créé pour chacune à la signature.</div>}
          <div className="mt-2 space-y-1.5">
            {an.map(({ room, item }) => (
              <label key={item.id} className="flex items-start gap-2.5 text-[13.5px]">
                {canIncidents && <input type="checkbox" checked={!!item.followUp} disabled={!!item.incidentId} onChange={() => toggle(room.id, item.id)} className="mt-1 h-4 w-4 accent-[#1f6bff]" />}
                <span className="min-w-0 flex-1">
                  <b>
                    {room.name} · {item.label}
                  </b>{' '}
                  <span className="text-muted">
                    {item.state ? STATE[item.state].label : ''}
                    {item.verdict ? ` · ${VERDICT[item.verdict].label}` : ''}
                    {item.note ? ` — ${item.note}` : ''}
                  </span>
                  {item.incidentId && <span className="ml-1 text-[11.5px] font-semibold text-ok">Incident créé</span>}
                </span>
              </label>
            ))}
          </div>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button icon={<FileText size={15} />} onClick={onPdf}>
          Aperçu du PDF
        </Button>
        <Button onClick={() => go({ k: 'home' })}>Corriger</Button>
      </div>
      <Button variant="brand" size="lg" className="w-full" icon={<PenLine size={16} />} onClick={() => go({ k: 'sign' })}>
        Passer à la signature
      </Button>
    </div>
  )
}
const Stat = ({ n, l, tone }: { n: number; l: string; tone?: 'crit' }) => (
  <div className="rounded-2xl bg-white px-3 py-2.5 shadow-[var(--shadow-card)]">
    <div className={cn('num text-[20px] font-bold', tone === 'crit' && 'text-crit')}>{n}</div>
    <div className="text-[11.5px] text-muted">{l}</div>
  </div>
)

// ── Signature sur le téléphone, puis archivage ──
function Sign({ e, onSigned }: { e: Edl; onSigned: () => void }) {
  const s = useStore()
  const me = useMe()
  const [agent, setAgent] = useState('')
  const [tenant, setTenant] = useState('')
  const [read, setRead] = useState(false)
  const hash = contentHash(e)
  const ok = agent && tenant && read
  const sign = () => {
    const at = new Date()
    const stamp = `${TODAY}T${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`
    // Les anomalies cochées deviennent des incidents (validation de l'agent), puis le document est verrouillé
    const picks = e.rooms.flatMap((r) => r.items.filter((i) => i.followUp && !i.incidentId).map((i) => ({ roomId: r.id, itemId: i.id })))
    const made = picks.length ? s.edlIncidents(e.id, picks) : 0
    s.signEdl(e.id, [
      { role: 'agence', name: me.name, at: stamp, image: agent, hash },
      { role: 'locataire', name: e.tenantName, at: stamp, image: tenant, hash },
    ])
    s.toast({ title: 'État des lieux signé', description: `PDF archivé dans la fiche du bien${made ? ` · ${made} incident${made > 1 ? 's' : ''} créé${made > 1 ? 's' : ''}` : ''}` })
    onSigned()
  }
  return (
    <div className="space-y-4">
      <H>Signatures</H>
      <p className="text-[13px] text-muted">Faites relire le récapitulatif au locataire, puis chacun signe avec le doigt. Chaque signature est horodatée et liée au contenu (empreinte {hash}).</p>
      <SignPad label={`L’agent · ${me.name}`} value={agent} onChange={setAgent} />
      <SignPad label={`Le locataire · ${e.tenantName}`} value={tenant} onChange={setTenant} />
      <label className="flex items-start gap-2.5 text-[13px]">
        <input type="checkbox" checked={read} onChange={(x) => setRead(x.target.checked)} className="mt-0.5 h-4 w-4 accent-[#1f6bff]" />
        Le locataire a relu l’état des lieux et en reçoit un exemplaire (espace locataire et e-mail, envoi simulé).
      </label>
      <div className="rounded-2xl bg-mist px-4 py-2.5 text-[11.5px] text-muted">Démonstration : la procédure de signature (présence des parties, mentions, éventuelle signature électronique qualifiée) est à valider au regard des règles applicables à Monaco.</div>
      <Button variant="brand" size="lg" className="w-full" icon={<Check size={16} />} disabled={!ok} onClick={sign}>
        Signer et archiver
      </Button>
    </div>
  )
}

function SignPad({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const strokes = useRef(0)
  const pos = (ev: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    return [((ev.clientX - r.left) / r.width) * ref.current!.width, ((ev.clientY - r.top) / r.height) * ref.current!.height]
  }
  const start = (ev: React.PointerEvent) => {
    const c = ref.current!.getContext('2d')!
    drawing.current = true
    ref.current!.setPointerCapture(ev.pointerId)
    const [x, y] = pos(ev)
    c.lineWidth = 3
    c.lineCap = 'round'
    c.strokeStyle = '#0b1530'
    c.beginPath()
    c.moveTo(x, y)
  }
  const move = (ev: React.PointerEvent) => {
    if (!drawing.current) return
    const c = ref.current!.getContext('2d')!
    const [x, y] = pos(ev)
    c.lineTo(x, y)
    c.stroke()
    strokes.current++
  }
  const end = () => {
    if (!drawing.current) return
    drawing.current = false
    if (strokes.current > 3) onChange(ref.current!.toDataURL('image/png'))
  }
  const clear = () => {
    ref.current!.getContext('2d')!.clearRect(0, 0, ref.current!.width, ref.current!.height)
    strokes.current = 0
    onChange('')
  }
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-[12.5px] font-semibold text-body">{label}</span>
        {value && (
          <button onClick={clear} className="text-[12px] font-semibold text-muted">
            Effacer
          </button>
        )}
      </div>
      <canvas ref={ref} width={640} height={220} onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerLeave={end} className={cn('h-[120px] w-full touch-none rounded-2xl border bg-white', value ? 'border-ok/50' : 'border-dashed border-line-strong')} data-testid="sign-pad" />
      {!value && <div className="mt-1 text-[11.5px] text-faint">Signez dans le cadre avec le doigt</div>}
    </div>
  )
}

function Done({ e, onPdf }: { e: Edl; onPdf: () => void }) {
  const nav = useNavigate()
  const tickets = useStore((s) => s.tickets)
  const lot = useStore((s) => s.lots.find((l) => l.id === e.lotId))
  const [departure, setDeparture] = useState(false)
  // Sortie signée et locataire encore rattaché : proposer d'enregistrer le départ (fin de location)
  const canLeave = e.kind === 'sortie' && !!lot && lot.tenantId === e.tenantId && !!e.tenantId
  const made = e.rooms.flatMap((r) => r.items.filter((i) => i.incidentId))
  const label = e.kind === 'entree' ? 'État des lieux d’entrée' : 'État des lieux de sortie'
  return (
    <div className="space-y-4">
      <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="rounded-[22px] bg-navy p-5 text-white">
        <div className="flex items-center gap-2 text-[12.5px] text-white/60">
          <Check size={14} className="text-[#7ee2b8]" /> Signé le {fmtDate(e.signatures[0]?.at.slice(0, 10) ?? e.date)}
        </div>
        <div className="mt-1 text-[20px] font-bold">{label}</div>
        <div className="mt-2 text-[12.5px] text-white/70">Archivé dans la fiche du bien, rattaché au bail et au locataire ({e.tenantName}). Le propriétaire et le locataire sont prévenus.</div>
      </motion.div>
      {made.length > 0 && (
        <div className="rounded-[20px] bg-white p-4 shadow-[var(--shadow-card)]">
          <div className="flex items-center gap-1.5 text-[12px] font-semibold tracking-wide text-faint uppercase">
            <Wrench size={12} /> Suivis créés
          </div>
          {made.map((i) => (
            <button key={i.id} onClick={() => nav(`/interventions?id=${i.incidentId}`)} className="mt-1.5 block text-left text-[13.5px] font-semibold text-brand">
              {tickets.find((t) => t.id === i.incidentId)?.title ?? i.label} →
            </button>
          ))}
        </div>
      )}
      {canLeave && (
        <div className="rounded-[20px] border border-brand/30 bg-frost/50 p-4" data-testid="edl-departure">
          <div className="text-[14.5px] font-bold">Fin de location</div>
          <div className="mt-0.5 text-[12.5px] text-muted">Retirer {e.tenantName} du bien, le passer « à louer » et créer les obligations légales dans les échéances.</div>
          <Button variant="brand" className="mt-3 w-full" onClick={() => setDeparture(true)}>
            Enregistrer le départ du locataire
          </Button>
        </div>
      )}
      {lot && canLeave && <DepartureDialog lot={lot} open={departure} onClose={() => setDeparture(false)} defaultDate={e.date} />}
      <Button variant={canLeave ? 'secondary' : 'brand'} size="lg" className="w-full" icon={<FileText size={16} />} onClick={onPdf}>
        Voir le PDF
      </Button>
      <div className="grid grid-cols-2 gap-2">
        <Button size="lg" onClick={() => nav(`/biens/${e.lotId}?tab=documents`)}>
          Fiche du bien
        </Button>
        <Button size="lg" icon={<ArrowLeft size={15} />} onClick={() => nav('/mobile?onglet=visites')}>
          Application
        </Button>
      </div>
    </div>
  )
}
