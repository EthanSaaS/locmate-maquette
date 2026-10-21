import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, Camera, Check, ChevronLeft, ChevronRight, ClipboardCheck, FileText, Home, ImagePlus, Mic, Pencil, Sparkles, UserRound, Wrench, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { CONDITION, DOCS_TO_GET, EQUIPMENTS, FIN_STATUS, HIGHLIGHTS, PROPERTY_TYPES, demoPhoto, type Condition, type FinKey, type FinStatus, type Visit, type VisitPhoto } from '../data/growth'
import { TODAY, addDays } from '../data/seed'
import type { Quartier } from '../data/types'
import { eur, fmtDate } from '../lib/format'
import { rentalProposalHtml, visitHtml } from '../lib/growthDocs'
import { useCan, useMe, useStore } from '../store/store'
import { HtmlPrintPreview } from '../ui/LeasePrint'
import { Button, Symbol, cn } from '../ui/kit'

/**
 * Visites & création de biens : la visite sur téléphone, debout, en quatre étapes courtes.
 * Tout est enregistré au fil de l'eau (brouillon). Offre Automatiser : la fin de visite crée la fiche du bien.
 * Offre Performance : la visite est en plus rattachée au prospect dans Growth.
 * Pas de mode hors ligne : une connexion est nécessaire.
 */
const QUARTIERS: Quartier[] = ['Monte-Carlo', 'La Condamine', 'Fontvieille', 'Larvotto', 'Jardin Exotique', 'Moneghetti', 'Monaco-Ville', 'Saint-Roman']
const STEPS = ['Le bien', 'Photos et état', 'Location', 'Synthèse']
const norm = (x: string) => x.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '')

/** Réduit une photo du téléphone (≤ 1280 px) pour un enregistrement léger. */
export function readPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onerror = reject
    r.onload = () => {
      const img = new Image()
      img.onload = () => {
        const k = Math.min(1, 1280 / Math.max(img.width, img.height))
        const c = document.createElement('canvas')
        c.width = Math.round(img.width * k)
        c.height = Math.round(img.height * k)
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
        resolve(c.toDataURL('image/jpeg', 0.82))
      }
      img.onerror = () => resolve(String(r.result))
      img.src = String(r.result)
    }
    r.readAsDataURL(file)
  })
}

/** Les missions sur le terrain : trois parcours complets, plus la visite commerciale existante. */
type Mission = 'edl' | 'incident' | 'mise_en_location' | 'commerciale'
const MISSIONS: { id: Mission; label: string; sub: string; icon: ReactNode }[] = [
  { id: 'edl', label: 'État des lieux', sub: 'Entrée ou sortie, pièce par pièce, PDF signé', icon: <ClipboardCheck size={19} /> },
  { id: 'incident', label: 'Inspection d’un incident', sub: 'Constater sur place, dans l’incident existant', icon: <Wrench size={19} /> },
  { id: 'mise_en_location', label: 'Première visite', sub: 'Bien confié en gestion : tout pour le créer et le louer', icon: <Home size={19} /> },
  { id: 'commerciale', label: 'Visite commerciale', sub: 'Avec un candidat : intérêt, objections, suite', icon: <UserRound size={19} /> },
]
const LEASE_TYPES = ['Habitation vide', 'Habitation meublée', 'Usage mixte', 'Bureau / professionnel']
const DURATIONS = ['1 an', '3 ans', '6 ans', 'À définir']
const KITCHENS = ['Équipée', 'Américaine', 'Séparée', 'Kitchenette']
const ANNEXES = ['Balcon', 'Terrasse', 'Parking', 'Cave']
const ROOMS = ['Séjour', 'Cuisine', 'Chambre 1', 'Chambre 2', 'Salle de bains', 'Terrasse', 'Vue', 'Entrée', 'Autre']

/** Chaque ouverture de « Nouvelle mission » repart d'un écran vierge (le brouillon précédent reste enregistré). */
export default function Visite() {
  const loc = useLocation()
  return <VisitScreen key={loc.key + loc.search} />
}

function VisitScreen() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const me = useMe()
  const crm = useCan('growth_crm')
  const visits = useStore((s) => s.visits)
  const prospects = useStore((s) => s.prospects)
  const buildings = useStore((s) => s.buildings)
  const owners = useStore((s) => s.owners)
  const allLots = useStore((s) => s.lots)
  const saveVisit = useStore((s) => s.saveVisit)
  const addProspect = useStore((s) => s.addProspect)
  const updateProspect = useStore((s) => s.updateProspect)
  const createProperty = useStore((s) => s.createPropertyFromVisit)
  const agency = useStore((s) => s.agency)
  const toast = useStore((s) => s.toast)

  const existing = visits.find((v) => v.id === id)
  // Automatiser : visite et création de bien, sans CRM (le rattachement au prospect relève du CRM, hors offre).
  const bienMode = existing ? !existing.prospectId : !crm || params.get('mode') === 'bien'
  const [prospectId, setProspectId] = useState(existing?.prospectId ?? params.get('prospect') ?? '')
  const prospect = prospects.find((p) => p.id === prospectId)
  const [step, setStep] = useState(existing ? 3 : 0)
  const [saved, setSaved] = useState(false)
  const [pdf, setPdf] = useState<null | 'proprietaire' | 'interne' | 'proposition'>(null)
  const [v, setV] = useState<Visit | null>(existing ?? null)
  const [mini, setMini] = useState({ name: '', contact: '' })
  const [start, setStart] = useState({ kind: 'mise_en_location' as NonNullable<Visit['kind']>, source: 'nouveau' as 'nouveau' | 'portefeuille', lotId: '', ownerId: '', name: '', contact: '' })
  const [mission, setMission] = useState<Mission | null>(params.get('mission') as Mission | null)
  const tickets = useStore((s) => s.tickets)
  const addEvent = useStore((s) => s.addEvent)

  // Nouvelle visite depuis un prospect : pré-remplie avec ce que Growth sait déjà
  useEffect(() => {
    if (v || !prospect || bienMode) return
    const b = buildings.find((x) => x.id === prospect.buildingId)
    setV({
      id: `vi${Date.now() % 1000000}`,
      prospectId: prospect.id,
      date: TODAY,
      by: me.name,
      status: 'brouillon',
      property: { buildingId: b?.id, buildingName: b?.name ?? '', address: b?.address ?? prospect.address ?? '', quartier: b?.quartier ?? prospect.quartier, floor: prospect.units[0] ? parseInt(prospect.units[0]) || undefined : undefined, unit: prospect.units[0] ?? '', type: prospect.propertyType ?? '3 pièces', surface: prospect.surface },
      photos: [],
      equipments: [],
      works: '',
      toCheck: '',
      notesPublic: '',
      notesInternal: '',
      rent: prospect.rentEstimate || undefined,
      rate: prospect.rate || 6,
    })
  }, [prospect?.id])

  // Mises à jour toujours appliquées à la dernière version (saisies rapides successives)
  const dirty = useRef(false)
  const set = (patch: Partial<Visit>) => {
    dirty.current = true
    setV((prev) => (prev ? { ...prev, ...patch } : prev))
  }
  const setP = (patch: Partial<Visit['property']>) => {
    dirty.current = true
    setV((prev) => (prev ? { ...prev, property: { ...prev.property, ...patch } } : prev))
  }
  // Brouillon enregistré au fil de l'eau, dès la première saisie
  useEffect(() => {
    if (!v || !dirty.current) return
    saveVisit(v)
    setSaved(true)
  }, [v])

  // ── Quelle mission ? ──
  if (bienMode && !v && (!mission || mission === 'incident')) {
    const open = tickets.filter((t) => t.stage !== 'termine' && t.stage !== 'resolu').sort((a, c) => Number(c.urgency === 'urgent') - Number(a.urgency === 'urgent'))
    const place = (lotId: string) => {
      const l = allLots.find((x) => x.id === lotId)
      return l ? `${buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}` : ''
    }
    return (
      <Frame title={mission === 'incident' ? 'Inspection d’un incident' : 'Nouvelle mission'} onBack={() => (mission ? setMission(null) : nav(-1))}>
        <div className="space-y-3 px-5 pt-6 pb-6">
          {!mission ? (
            <>
              <div className="text-[24px] leading-tight font-bold tracking-[-0.02em]">Sur place, pour quoi ?</div>
              <p className="text-[14px] text-muted">Ce que vous saisissez ici alimente directement la fiche du bien, le bail ou l’incident.</p>
              {MISSIONS.map((m) => (
                <button key={m.id} onClick={() => (m.id === 'edl' ? nav('/edl/nouveau') : (setMission(m.id), m.id !== 'incident' && setStart({ ...start, kind: m.id, source: m.id === 'commerciale' ? 'portefeuille' : start.source })))} className="flex w-full items-center gap-3.5 rounded-[20px] bg-white px-4 py-3.5 text-left shadow-[var(--shadow-card)]" data-testid={`mission-${m.id}`}>
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-frost text-brand">{m.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15.5px] font-semibold">{m.label}</span>
                    <span className="block text-[12.5px] text-muted">{m.sub}</span>
                  </span>
                  <ChevronRight size={16} className="text-faint" />
                </button>
              ))}
            </>
          ) : (
            <>
              <div className="text-[22px] leading-tight font-bold tracking-[-0.02em]">Quel incident ?</div>
              <p className="text-[13.5px] text-muted">Votre constat (photos, gravité, suite à donner) est enregistré dans l’incident : rien à ressaisir au bureau.</p>
              {open.slice(0, 8).map((t) => (
                <button key={t.id} onClick={() => nav(`/mobile?ticket=${t.id}&constat=1`)} className="flex w-full items-center gap-3 rounded-[18px] bg-white px-4 py-3 text-left shadow-[var(--shadow-card)]" data-testid="inspect-ticket">
                  <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', t.urgency === 'urgent' ? 'bg-crit-bg text-crit' : 'bg-warn-bg text-warn')}>
                    <Wrench size={16} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14.5px] font-semibold">{t.title}</span>
                    <span className="block truncate text-[12px] text-muted">
                      {place(t.lotId)}
                      {t.inspection ? ' · déjà constaté' : ''}
                    </span>
                  </span>
                  <ChevronRight size={15} className="text-faint" />
                </button>
              ))}
              <button onClick={() => nav('/mobile?signaler=1')} className="w-full rounded-2xl border border-dashed border-line-strong py-3 text-[13.5px] font-semibold text-brand">
                Problème découvert sur place : le signaler
              </button>
            </>
          )}
        </div>
      </Frame>
    )
  }

  // ── Automatiser : démarrage d'une visite de bien (nouveau ou du portefeuille) ──
  if (bienMode && !v) {
    const candidates = allLots.filter((l) => !l.tenantId || l.status === 'preavis' || l.status === 'preparation')
    const pick = allLots.find((l) => l.id === start.lotId)
    const pickOwner = owners.find((o) => o.id === (pick?.ownerId ?? start.ownerId))
    const ok = start.source === 'portefeuille' ? !!pick : !!pickOwner || (start.name.trim().length > 1 && start.contact.trim().length > 4)
    const begin = () => {
      const b = buildings.find((x) => x.id === pick?.buildingId)
      const c = start.contact.trim()
      const contact = pickOwner ? { name: pickOwner.name, email: pickOwner.email, phone: pickOwner.phone, existingOwnerId: pickOwner.id } : { name: start.name.trim(), email: c.includes('@') ? c : undefined, phone: c.includes('@') ? undefined : c }
      dirty.current = true
      setV({
        id: `vi${Date.now() % 1000000}`,
        prospectId: '',
        kind: start.kind,
        ...(start.kind === 'commerciale' && pick ? { lotId: pick.id, candidate: { name: '' } } : {}),
        contact,
        date: TODAY,
        by: me.name,
        status: 'brouillon',
        property: pick && b ? { buildingId: b.id, buildingName: b.name, address: b.address, quartier: b.quartier, floor: pick.floor, unit: pick.number, type: pick.type, surface: pick.surface, rooms: pick.rooms, bedrooms: pick.details?.bedrooms, bathrooms: pick.details?.bathrooms, kitchen: pick.details?.kitchen, furnished: pick.details?.furnished, annexes: pick.annexes, regime: pick.regime } : { buildingName: '', address: '', quartier: 'Monte-Carlo', unit: '', type: '3 pièces' },
        photos: [],
        equipments: pick?.details?.equipments ?? [],
        works: '',
        toCheck: '',
        notesPublic: '',
        notesInternal: '',
        rent: pick?.rent || undefined,
        charges: pick?.charges || undefined,
        rate: 6,
      })
    }
    return (
      <Frame title={start.kind === 'commerciale' ? 'Visite commerciale' : 'Première visite'} onBack={() => setMission(null)}>
        <div className="space-y-6 px-5 pt-6 pb-6">
          <div>
            <div className="text-[24px] leading-tight font-bold tracking-[-0.02em]">{start.kind === 'commerciale' ? 'Visite avec un candidat' : 'Première visite du bien'}</div>
            <p className="mt-1 text-[14px] text-muted">{start.kind === 'commerciale' ? 'Choisissez le logement visité : vous noterez le retour du candidat.' : 'Le bien, ses conditions de location, ses photos : la fiche du bien est créée ou complétée à la fin, sans ressaisie.'}</p>
          </div>
          {start.kind !== 'commerciale' && <div>
            <Label>Le bien</Label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['nouveau', 'Nouveau bien', 'Pas encore dans LocMate'],
                  ['portefeuille', 'Bien existant', 'Déjà dans le portefeuille'],
                ] as const
              ).map(([k, l, d]) => (
                <button key={k} onClick={() => setStart({ ...start, source: k, lotId: '' })} className={cn('rounded-2xl border p-3.5 text-left', start.source === k ? 'border-brand bg-frost' : 'border-line bg-white')}>
                  <span className={cn('block text-[14.5px] font-semibold', start.source === k && 'text-electric')}>{l}</span>
                  <span className="block text-[12px] text-muted">{d}</span>
                </button>
              ))}
            </div>
          </div>}
          {start.source === 'portefeuille' ? (
            <div className="space-y-1.5">
              <Label>Logements libres, en préavis ou en préparation</Label>
              {candidates.slice(0, 8).map((l) => {
                const b = buildings.find((x) => x.id === l.buildingId)
                return (
                  <button key={l.id} onClick={() => setStart({ ...start, lotId: l.id })} className={cn('flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left text-[14px]', start.lotId === l.id ? 'border-brand bg-frost' : 'border-transparent bg-white shadow-[var(--shadow-card)]')}>
                    <span>
                      <span className="font-semibold">{b?.name} · {l.number}</span>
                      <span className="block text-[12px] text-muted">{l.type} · {l.surface} m² · {owners.find((o) => o.id === l.ownerId)?.name}</span>
                    </span>
                    <span className="text-[11.5px] font-semibold text-muted">{l.status === 'preavis' ? 'Préavis' : l.status === 'preparation' ? 'En préparation' : 'Vacant'}</span>
                  </button>
                )
              })}
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <Label>Propriétaire ou contact</Label>
                <select value={start.ownerId} onChange={(e) => setStart({ ...start, ownerId: e.target.value })} className="h-13 w-full rounded-2xl border border-line-strong bg-white px-4 text-[16px] outline-none">
                  <option value="">Nouveau contact</option>
                  {owners.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>
              {!start.ownerId && (
                <>
                  <Big label="Nom" value={start.name} onChange={(x) => setStart({ ...start, name: x })} placeholder="Ex. M. Antoine Rossi" />
                  <Big label="Téléphone ou e-mail" value={start.contact} onChange={(x) => setStart({ ...start, contact: x })} placeholder="+377 6 …" />
                </>
              )}
            </div>
          )}
          {pickOwner && start.source === 'portefeuille' && (
            <div className="rounded-2xl bg-mist px-4 py-3 text-[13px]">
              <span className="text-muted">Propriétaire · </span>
              <b>{pickOwner.name}</b>
            </div>
          )}
        </div>
        <Bottom>
          <Button variant="brand" size="lg" className="w-full" disabled={!ok} onClick={begin}>
            Commencer la visite
          </Button>
        </Bottom>
      </Frame>
    )
  }
  if (v?.kind === 'commerciale') return <CommercialVisit v={v} set={set} onDone={() => {
    const final = { ...v, status: 'terminee' as const }
    setV(final)
    saveVisit(final)
    const c = v.candidate
    addEvent({ date: TODAY, lotId: v.lotId, kind: 'note', label: `Visite commerciale · ${c?.name || 'candidat'}${c?.interest ? ` · intérêt ${c.interest}` : ''}${c?.next ? ` · suite : ${c.next.toLowerCase()}` : ''}`, actor: me.name })
    toast({ title: 'Visite enregistrée', description: 'Retour du candidat ajouté à l’historique du bien' })
    nav(-1)
  }} onBack={() => nav(-1)} />

  // ── Performance : démarrage sans prospect, fiche minimale ──
  if (!bienMode && !prospect) {
    const ok = mini.name.trim().length > 1 && mini.contact.trim().length > 4
    return (
      <Frame title="Nouvelle visite" onBack={() => nav(-1)}>
        <div className="px-5 pt-6">
          <div className="text-[24px] leading-tight font-bold tracking-[-0.02em]">Qui vous fait visiter ?</div>
          <p className="mt-1 text-[14px] text-muted">Une fiche prospect minimale suffit pour commencer. Vous complèterez le reste plus tard.</p>
          <div className="mt-6 space-y-3">
            <Big label="Nom du propriétaire" value={mini.name} onChange={(x) => setMini({ ...mini, name: x })} placeholder="Ex. M. Antoine Rossi" />
            <Big label="Téléphone ou e-mail" value={mini.contact} onChange={(x) => setMini({ ...mini, contact: x })} placeholder="+377 6 …" />
          </div>
          <div className="mt-4 text-[12.5px] text-muted">Déjà dans Growth ? Choisissez-le :</div>
          <div className="mt-2 space-y-1.5">
            {prospects
              .filter((p) => p.stage !== 'signe' && p.stage !== 'perdu')
              .slice(0, 5)
              .map((p) => (
                <button key={p.id} onClick={() => setProspectId(p.id)} className="flex w-full items-center justify-between rounded-2xl bg-white px-4 py-3 text-left text-[14px] shadow-[var(--shadow-card)]">
                  <span className="font-semibold">{p.name}</span>
                  <span className="text-[12px] text-muted">{p.quartier}</span>
                </button>
              ))}
          </div>
          <button onClick={() => nav('/visite/nouvelle?mode=bien', { replace: true })} className="mt-5 w-full text-center text-[13px] font-semibold text-brand">
            Visite d’un bien sans prospect
          </button>
        </div>
        <Bottom>
          <Button
            variant="brand"
            size="lg"
            className="w-full"
            disabled={!ok}
            onClick={() => {
              const c = mini.contact.trim()
              const pid = addProspect({ name: mini.name.trim(), kind: 'personne', email: c.includes('@') ? c : undefined, phone: c.includes('@') ? undefined : c, origin: 'Prospection manuelle', quartier: 'Monte-Carlo', units: [], lots: 1, rentEstimate: 0, rate: 6, assigneeId: me.id, stage: 'rdv', priority: 'normale', lastContact: TODAY, notes: 'Rencontré lors d’une visite' })
              setProspectId(pid)
              toast({ title: 'Prospect créé', description: 'Commencez la visite' })
            }}
          >
            Commencer la visite
          </Button>
        </Bottom>
      </Frame>
    )
  }
  if (!v) return null

  const pr = v.property
  const who = bienMode ? v.contact ?? { name: 'Contact à préciser' } : prospect!
  const b = buildings.find((x) => x.id === pr.buildingId)
  const sameName = !pr.buildingId && pr.buildingName.trim().length > 2 ? buildings.find((x) => norm(x.name) === norm(pr.buildingName)) : undefined
  const ownLot = allLots.find((l) => l.buildingId === b?.id && l.number === pr.unit)
  const freeSlots = b
    ? Array.from({ length: b.floors }, (_, i) => i + 1)
        .flatMap((f) => Array.from({ length: b.perFloor }, (_, k) => `${f}${'ABC'[k]}`))
        .filter((u) => !allLots.some((l) => l.buildingId === b.id && l.number === u) && (!pr.floor || parseInt(u) === pr.floor))
    : []
  const fees = v.rent ? Math.round(v.rent * 12 * (v.rate / 100)) : 0
  const created = allLots.find((l) => l.id === v.lotId)
  const createdB = buildings.find((x) => x.id === created?.buildingId)
  const missing = [!(pr.buildingName || pr.address) && 'Immeuble ou adresse', !pr.unit && 'Numéro du lot', !pr.surface && 'Surface', !v.rent && 'Loyer envisagé', !who.name.trim() && 'Propriétaire'].filter(Boolean) as string[]

  const finish = () => {
    // Enregistrement direct : la navigation qui suit démonte l'écran avant l'effet de sauvegarde
    const final = { ...v, status: 'terminee' as const }
    setV(final)
    saveVisit(final)
    if (!prospect) return final
    updateProspect(
      prospect.id,
      {
        buildingId: pr.buildingId ?? prospect.buildingId,
        units: pr.unit ? [pr.unit] : prospect.units,
        address: pr.address || prospect.address,
        quartier: pr.quartier,
        lots: Math.max(1, prospect.lots),
        rentEstimate: v.rent ?? prospect.rentEstimate,
        rate: v.rate,
        propertyType: pr.type,
        surface: pr.surface,
        stage: prospect.stage === 'nouveau' || prospect.stage === 'contact' ? 'rdv' : prospect.stage,
        nextAction: v.nextAction ?? { kind: 'proposition', date: addDays(TODAY, 2), label: 'Envoyer la proposition' },
      },
      { kind: 'rdv', text: `Visite réalisée : ${pr.buildingName || pr.address}${pr.unit ? ` ${pr.unit}` : ''} · ${v.photos.length} photo(s)` },
    )
    toast({ title: 'Visite enregistrée', description: 'Retrouvez-la dans la fiche du prospect' })
    return final
  }
  const createBien = () => {
    const final = finish()
    const r = createProperty(final, v.contact ?? { name: who.name })
    setV({ ...final, lotId: r.lotId })
    toast({ title: 'Fiche du bien créée', description: 'Visible sur la carte · statut En préparation', action: { label: 'Voir sur la carte', to: `/?focus=${r.lotId}` } })
  }
  const back = () => (prospect ? nav(`/growth?p=${prospect.id}`) : nav(-1))

  return (
    <Frame title={`Visite · ${who.name}`} sub={created ? 'Fiche du bien créée' : saved ? 'Brouillon enregistré' : v.status === 'terminee' ? 'Visite enregistrée' : 'Brouillon'} onBack={back}>
      <div className="flex gap-1.5 px-5 pt-4">
        {STEPS.map((s, i) => (
          <button key={s} onClick={() => setStep(i)} className="flex-1">
            <span className={cn('block h-1.5 rounded-full', i <= step ? 'bg-brand' : 'bg-line')} />
            <span className={cn('mt-1 block text-left text-[10.5px] font-semibold', i === step ? 'text-brand' : 'text-faint')}>{s}</span>
          </button>
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.18 }} className="px-5 pt-5 pb-6">
          {step === 0 && (
            <div className="space-y-4">
              <H>Le bien</H>
              {ownLot && bienMode ? (
                <div className="rounded-2xl bg-frost/60 px-4 py-3 text-[13.5px] text-electric">
                  Bien du portefeuille : <b>{b?.name} · {ownLot.number}</b>. Les informations connues sont reprises, complétez seulement ce qui manque.
                </div>
              ) : (
                <>
                  <div>
                    <Label>Immeuble</Label>
                    <select value={pr.buildingId ?? ''} onChange={(e) => {
                      const nb = buildings.find((x) => x.id === e.target.value)
                      setP(nb ? { buildingId: nb.id, buildingName: nb.name, address: nb.address, quartier: nb.quartier, unit: '' } : { buildingId: undefined, buildingName: '', address: '', unit: '' })
                    }} className="h-13 w-full rounded-2xl border border-line-strong bg-white px-4 text-[16px] outline-none">
                      <option value="">Autre immeuble (pas encore dans LocMate)</option>
                      {buildings.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.name} · {x.quartier}
                        </option>
                      ))}
                    </select>
                  </div>
                  {!pr.buildingId && (
                    <>
                      <Big label="Nom de l’immeuble" value={pr.buildingName} onChange={(x) => setP({ buildingName: x })} />
                      {sameName && (
                        <button onClick={() => setP({ buildingId: sameName.id, buildingName: sameName.name, address: sameName.address, quartier: sameName.quartier })} className="w-full rounded-2xl bg-warn-bg px-4 py-3 text-left text-[13px] text-body">
                          « {sameName.name} » existe déjà dans LocMate. <b>Utiliser cet immeuble</b> pour éviter un doublon.
                        </button>
                      )}
                      <Big label="Adresse" value={pr.address} onChange={(x) => setP({ address: x })} placeholder="Numéro et rue" />
                      <Chips label="Quartier" options={QUARTIERS} value={pr.quartier} onChange={(x) => setP({ quartier: x as Quartier })} />
                    </>
                  )}
                  <div className="grid grid-cols-2 gap-3">
                    <Num label="Étage" value={pr.floor} onChange={(x) => setP({ floor: x, unit: b ? '' : pr.unit })} />
                    {!b && <Big label="Lot ou n°" value={pr.unit} onChange={(x) => setP({ unit: x.toUpperCase() })} />}
                  </div>
                  {b && (
                    <div>
                      <Label>Appartement {pr.floor ? `au ${pr.floor}e` : ''} · lots non gérés</Label>
                      <div className="flex flex-wrap gap-2">
                        {freeSlots.length === 0 && <span className="text-[13px] text-faint">Aucun lot libre à cet étage.</span>}
                        {freeSlots.map((u) => (
                          <button key={u} onClick={() => setP({ unit: u, floor: parseInt(u) })} className={cn('h-11 min-w-14 rounded-2xl border px-3 text-[15px] font-semibold', pr.unit === u ? 'border-brand bg-frost text-electric' : 'border-line bg-white')}>
                            {u}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
              <Chips label="Type de bien" options={PROPERTY_TYPES} value={pr.type} onChange={(x) => setP({ type: x })} />
              <div className="grid grid-cols-2 gap-3">
                <Num label="Surface m²" value={pr.surface} onChange={(x) => setP({ surface: x })} />
                <Num label="Pièces" value={pr.rooms} onChange={(x) => setP({ rooms: x })} />
                <Num label="Chambres" value={pr.bedrooms} onChange={(x) => setP({ bedrooms: x })} />
                <Num label="Salles de bains" value={pr.bathrooms} onChange={(x) => setP({ bathrooms: x })} />
                <Num label="WC" value={pr.toilets} onChange={(x) => setP({ toilets: x })} />
              </div>
              <Chips label="Cuisine" options={KITCHENS} value={pr.kitchen ?? ''} onChange={(x) => setP({ kitchen: x })} />
              <div>
                <Label>Annexes</Label>
                <div className="flex flex-wrap gap-2">
                  {ANNEXES.map((a) => {
                    const on = (pr.annexes ?? []).includes(a)
                    return (
                      <button key={a} onClick={() => setP({ annexes: on ? pr.annexes!.filter((x) => x !== a) : [...(pr.annexes ?? []), a] })} className={cn('h-10 rounded-full border px-3.5 text-[13.5px] font-semibold', on ? 'border-brand bg-frost text-electric' : 'border-line bg-white')}>
                        {a}
                      </button>
                    )
                  })}
                </div>
              </div>
              <div>
                <Label>Meublé</Label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    [false, 'Non meublé'],
                    [true, 'Meublé'],
                  ].map(([k, l]) => (
                    <button key={String(k)} onClick={() => setP({ furnished: k as boolean })} className={cn('h-11 rounded-2xl border text-[13.5px] font-semibold', pr.furnished === k ? 'border-brand bg-frost text-electric' : 'border-line bg-white')}>
                      {l as string}
                    </button>
                  ))}
                </div>
              </div>
              {bienMode && <Area label="Immeuble : informations utiles (gardien, ascenseur, accès)" value={pr.buildingInfo ?? ''} onChange={(x) => setP({ buildingInfo: x })} rows={2} />}
              <div className="rounded-2xl bg-mist px-4 py-3 text-[13px]">
                <span className="text-muted">Propriétaire · </span>
                <b>{who.name}</b>
                {bienMode && v.contact && !v.contact.existingOwnerId && <span className="text-muted"> · nouveau, créé avec la fiche du bien</span>}
              </div>
            </div>
          )}

          {step === 1 && <PhotosStep v={v} set={set} />}

          {step === 2 && (
            <div className="space-y-4">
              <H>Location et conditions</H>
              {bienMode && <p className="text-[12.5px] text-muted">Pour chaque condition, indiquez si elle est confirmée par le propriétaire, proposée par l’agence ou encore à valider.</p>}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Num label="Loyer envisagé €" value={v.rent} onChange={(x) => set({ rent: x })} />
                  {bienMode && <Fin k="rent" v={v} set={set} />}
                </div>
                <div>
                  <Num label="Charges €" value={v.charges} onChange={(x) => set({ charges: x })} />
                  {bienMode && <Fin k="charges" v={v} set={set} />}
                </div>
                {bienMode ? (
                  <div>
                    <Num label="Dépôt de garantie €" value={v.deposit} onChange={(x) => set({ deposit: x })} />
                    <Fin k="deposit" v={v} set={set} />
                  </div>
                ) : (
                  <Num label="Travaux avant location €" value={v.worksBudget} onChange={(x) => set({ worksBudget: x })} />
                )}
                <div>
                  <Label>Disponible le</Label>
                  <input type="date" value={v.availability ?? ''} onChange={(e) => set({ availability: e.target.value })} className="h-13 w-full rounded-2xl border border-line-strong bg-white px-3 text-[15px] outline-none" />
                  {bienMode && <Fin k="availability" v={v} set={set} />}
                </div>
              </div>
              {bienMode && (
                <>
                  <Chips label="Nature des charges" options={['Provision avec régularisation', 'Forfait', 'À définir']} value={v.chargesKind ?? ''} onChange={(x) => set({ chargesKind: x })} />
                  <div>
                    <Chips label="Type de bail envisagé" options={LEASE_TYPES} value={v.leaseType ?? ''} onChange={(x) => set({ leaseType: x })} />
                    <Fin k="leaseType" v={v} set={set} />
                  </div>
                  <Chips label="Durée envisagée" options={DURATIONS} value={v.leaseDuration ?? ''} onChange={(x) => set({ leaseDuration: x })} />
                  <Area label="Conditions de location (garant, animaux, profil…)" value={v.conditions ?? ''} onChange={(x) => set({ conditions: x })} rows={2} />
                </>
              )}
              {bienMode && v.rent && !v.deposit && (
                <button onClick={() => set({ deposit: v.rent! * 3 })} className="text-[12.5px] font-semibold text-brand">
                  Proposer 3 mois de loyer ({eur(v.rent * 3)}) · usage à confirmer
                </button>
              )}
              {bienMode && (
                <>
                  <Chips label="Régime locatif" options={['Secteur libre', 'À confirmer']} value={pr.regime === 'libre' ? 'Secteur libre' : 'À confirmer'} onChange={(x) => setP({ regime: x === 'Secteur libre' ? 'libre' : undefined })} />
                  <Area label="Notes pour le bail" value={v.leaseNotes ?? ''} onChange={(x) => set({ leaseNotes: x })} rows={2} />
                </>
              )}
              <div>
                <Label>Honoraires de gestion {bienMode ? '(mandat)' : 'proposés'}</Label>
                {bienMode && (
                  <div className="-mt-1 mb-1.5">
                    <Fin k="rate" v={v} set={set} />
                  </div>
                )}
                <div className="flex items-center gap-2">
                  {[5, 6, 7, 8].map((r) => (
                    <button key={r} onClick={() => set({ rate: r })} className={cn('h-11 flex-1 rounded-2xl border text-[15px] font-semibold', v.rate === r ? 'border-brand bg-frost text-electric' : 'border-line bg-white')}>
                      {r} %
                    </button>
                  ))}
                  <input type="number" step="0.5" value={v.rate} onChange={(e) => set({ rate: Math.max(0, +e.target.value) })} className="h-11 w-20 rounded-2xl border border-line-strong bg-white px-3 text-center text-[15px] outline-none" />
                </div>
              </div>
              {bienMode && <Area label="Autres particularités financières" value={v.otherFinancial ?? ''} onChange={(x) => set({ otherFinancial: x })} rows={2} />}
              {fees > 0 && !bienMode && (
                <div className="rounded-2xl bg-navy p-4 text-white">
                  <div className="text-[12.5px] text-white/60">Honoraires annuels indicatifs</div>
                  <div className="num text-[24px] font-bold">{eur(fees)}</div>
                  <div className="text-[11.5px] text-white/55">
                    {eur(v.rent!)} × 12 × {v.rate} % · loyer indiqué lors de la visite, pas une estimation de marché
                  </div>
                </div>
              )}
              {!bienMode && (
                <div>
                  <Label>Prochaine action</Label>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        ['proposition', 'Envoyer la proposition', 2],
                        ['appel', 'Rappeler le propriétaire', 3],
                        ['rdv', 'Second rendez-vous', 7],
                        ['relance', 'Relancer', 5],
                      ] as const
                    ).map(([k, l, d]) => (
                      <button key={k} onClick={() => set({ nextAction: { kind: k, date: addDays(TODAY, d), label: l } })} className={cn('rounded-2xl border px-3 py-3 text-left text-[13px] font-semibold', v.nextAction?.kind === k ? 'border-brand bg-frost text-electric' : 'border-line bg-white')}>
                        {l}
                        <span className="block text-[11.5px] font-medium text-muted">{fmtDate(addDays(TODAY, d)).replace(' 2026', '')}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <H>{created ? 'Bien créé' : 'Synthèse'}</H>
              {created && createdB && (
                <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="rounded-[22px] bg-navy p-5 text-white">
                  <div className="flex items-center gap-2 text-[12.5px] text-white/60">
                    <Check size={14} className="text-[#7ee2b8]" /> Fiche créée · visible sur la carte
                  </div>
                  <div className="mt-1 text-[20px] font-bold">
                    {createdB.name} · {created.number}
                  </div>
                  <div className="mt-1 inline-flex rounded-full bg-[#ffe9c2] px-2.5 py-0.5 text-[12px] font-semibold text-[#b54708]">En préparation</div>
                  <div className="mt-2 text-[12.5px] text-white/60">Toutes les informations saisies sont reprises dans la proposition et le bail.</div>
                </motion.div>
              )}
              {v.photos.length > 0 && (
                <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
                  {v.photos.map((ph) => (
                    <figure key={ph.id} className="shrink-0">
                      <img src={ph.src} alt={ph.label} className="h-28 w-40 rounded-2xl object-cover" />
                      <figcaption className="mt-1 text-[11px] text-muted">{ph.room ?? ph.label}</figcaption>
                    </figure>
                  ))}
                </div>
              )}
              <Section title="Le bien" onEdit={() => setStep(0)}>
                <div className="text-[16px] font-bold">
                  {pr.buildingName || pr.address || 'Immeuble à préciser'}
                  {pr.unit ? ` · ${pr.unit}` : ''}
                </div>
                <div className="text-[13px] text-muted">
                  {[pr.address, pr.quartier, pr.floor !== undefined ? `${pr.floor}e étage` : '', pr.type, pr.surface ? `${pr.surface} m²` : '', pr.rooms && !pr.type.startsWith(String(pr.rooms)) ? `${pr.rooms} pièces` : '', pr.bedrooms ? `${pr.bedrooms} ch.` : '', pr.bathrooms ? `${pr.bathrooms} sdb` : '', pr.kitchen ? `cuisine ${pr.kitchen.toLowerCase()}` : '', pr.furnished ? 'meublé' : '', ...(pr.annexes ?? [])].filter(Boolean).join(' · ')}
                </div>
                {!pr.buildingId && !created && <div className="mt-1 text-[12px] text-warn">Nouvel immeuble : il sera créé avec la fiche, après vérification des doublons.</div>}
                <div className="mt-1 text-[12.5px] text-muted">Propriétaire : {who.name}</div>
              </Section>
              <Section title="État et observations" onEdit={() => setStep(1)}>
                <div className="text-[14px]">{v.condition ? CONDITION[v.condition] : 'État non renseigné'}</div>
                {v.equipments.length > 0 && <div className="text-[13px] text-muted">{v.equipments.join(' · ')}</div>}
                {v.notesPublic && <div className="mt-1 text-[13px]">{v.notesPublic}</div>}
                {v.works && <div className="mt-1 text-[13px]"><b>Travaux :</b> {v.works}</div>}
                {v.highlights?.length ? <div className="mt-1 text-[13px]"><b>Points forts :</b> {v.highlights.join(', ')}</div> : null}
                {v.docsMissing?.length ? <div className="mt-1 text-[13px] text-warn"><b>Documents à obtenir :</b> {v.docsMissing.join(', ')}</div> : null}
                {v.notesInternal && <div className="mt-1 rounded-xl bg-warn-bg/60 px-3 py-2 text-[12.5px]"><b>Note interne :</b> {v.notesInternal}</div>}
              </Section>
              <Section title="Location" onEdit={() => setStep(2)}>
                <div className="text-[14px]">
                  {v.rent ? `${eur(v.rent)} / mois` : 'Loyer à préciser'}
                  {v.charges ? ` + ${eur(v.charges)} de charges` : ''} · honoraires {v.rate} %
                </div>
                {v.deposit ? <div className="text-[13px] text-muted">Dépôt de garantie {eur(v.deposit)}</div> : null}
                {(v.leaseType || v.leaseDuration || v.chargesKind) && <div className="text-[13px] text-muted">{[v.leaseType, v.leaseDuration, v.chargesKind && `charges : ${v.chargesKind.toLowerCase()}`].filter(Boolean).join(' · ')}</div>}
                {v.fin && Object.values(v.fin).some((x) => x !== 'confirme') && (
                  <div className="mt-1 text-[12.5px] text-warn">
                    À valider ou proposé :{' '}
                    {(Object.entries(v.fin) as [FinKey, FinStatus][])
                      .filter(([, x]) => x !== 'confirme')
                      .map(([k, x]) => `${{ rent: 'loyer', charges: 'charges', deposit: 'dépôt', rate: 'honoraires', leaseType: 'type de bail', availability: 'disponibilité' }[k]} (${FIN_STATUS[x].toLowerCase()})`)
                      .join(', ')}
                  </div>
                )}
                {v.availability && <div className="text-[13px] text-muted">Disponible le {fmtDate(v.availability)}</div>}
                {!bienMode && fees > 0 && <div className="text-[13px] text-muted">≈ {eur(fees)} d’honoraires par an (indicatif)</div>}
                {v.nextAction && <div className="mt-1 text-[13px] text-brand">Ensuite : {v.nextAction.label} · {fmtDate(v.nextAction.date).replace(' 2026', '')}</div>}
              </Section>
              {bienMode && !created && missing.length > 0 && (
                <div className="rounded-2xl bg-warn-bg px-4 py-3 text-[13px] text-body">
                  <b>À compléter avant de créer la fiche :</b> {missing.join(', ')}.
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <Button icon={<FileText size={15} />} onClick={() => setPdf('proprietaire')}>
                  Fiche PDF
                </Button>
                <Button icon={<FileText size={15} />} onClick={() => setPdf('interne')}>
                  Version interne
                </Button>
              </div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
      <Bottom>
        {step < 3 ? (
          <div className="flex gap-2">
            {step > 0 && (
              <Button size="lg" className="w-28" onClick={() => setStep(step - 1)}>
                Retour
              </Button>
            )}
            <Button variant="brand" size="lg" className="flex-1" onClick={() => setStep(step + 1)}>
              {step === 2 ? 'Voir la synthèse' : 'Suivant'}
            </Button>
          </div>
        ) : bienMode ? (
          created ? (
            <div className="grid grid-cols-2 gap-2">
              <Button variant="brand" size="lg" className="col-span-2" icon={<Sparkles size={16} />} onClick={() => setPdf('proposition')}>
                Préparer une proposition de location
              </Button>
              <Button size="lg" onClick={() => nav(`/bail?lot=${created.id}`)}>
                Préparer le bail
              </Button>
              <Button size="lg" onClick={() => nav(`/?focus=${created.id}`)}>
                Voir sur la carte
              </Button>
              <button onClick={() => nav(`/biens/${created.id}`)} className="col-span-2 pt-1 text-[13px] font-semibold text-brand">
                Ouvrir la fiche du bien
              </button>
            </div>
          ) : (
            <Button variant="brand" size="lg" className="w-full" icon={<Check size={16} />} disabled={missing.length > 0} onClick={createBien}>
              {ownLot ? 'Terminer et compléter la fiche du bien' : 'Terminer et créer la fiche du bien'}
            </Button>
          )
        ) : v.status === 'brouillon' ? (
          <div className="flex flex-col-reverse gap-2">
            <Button size="lg" className="w-full" onClick={() => (finish(), nav(`/growth?p=${prospect!.id}`))}>
              Enregistrer la visite
            </Button>
            <Button variant="brand" size="lg" className="w-full" icon={<Sparkles size={16} />} onClick={() => (finish(), nav(`/growth?p=${prospect!.id}&preparer=proposition`))}>
              Préparer la proposition
            </Button>
          </div>
        ) : (
          <Button variant="brand" size="lg" className="w-full" onClick={() => nav(`/growth?p=${prospect!.id}`)}>
            Ouvrir la fiche du prospect
          </Button>
        )}
      </Bottom>
      <HtmlPrintPreview
        html={pdf === 'proposition' ? (created && createdB ? rentalProposalHtml(created, createdB, agency, v) : '') : pdf ? visitHtml(v, who, agency, pdf === 'interne') : ''}
        name={pdf === 'proposition' ? `proposition-location-${created?.id}.html` : `visite-${who.name.toLowerCase().replace(/\s+/g, '-')}.html`}
        title={pdf === 'proposition' ? 'Proposition de location · aperçu' : `Fiche de visite · ${pdf === 'interne' ? 'version interne' : 'version propriétaire'}`}
        sub={pdf === 'proposition' ? 'Reprise de la fiche du bien · conditions à confirmer' : pdf === 'interne' ? 'Contient les notes internes · ne pas transmettre' : 'Sans notes internes · document de démonstration'}
        open={!!pdf}
        onClose={() => setPdf(null)}
      />
    </Frame>
  )
}

/** Dictée : reconnaissance vocale du navigateur si disponible, sinon dictée simulée (clairement indiquée). */
export function useDictation(onText: (t: string) => void) {
  const toast = useStore((s) => s.toast)
  const [on, setOn] = useState(false)
  const start = () => {
    const W = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec }
    const SR = W.SpeechRecognition ?? W.webkitSpeechRecognition
    if (!SR) {
      onText('Appartement lumineux, double exposition, parquet en bon état. Prévoir un rafraîchissement des peintures de la chambre.')
      toast({ title: 'Dictée simulée', description: 'Micro indisponible ici : texte de démonstration inséré' })
      return
    }
    try {
      const r = new SR()
      r.lang = 'fr-FR'
      r.interimResults = false
      r.onresult = (e) => onText(Array.from(e.results).map((x) => x[0].transcript).join(' '))
      r.onend = () => setOn(false)
      r.onerror = () => setOn(false)
      setOn(true)
      r.start()
    } catch {
      setOn(false)
    }
  }
  return { on, start }
}
interface SpeechRec {
  lang: string
  interimResults: boolean
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void
  onend: () => void
  onerror: () => void
  start: () => void
}

function PhotosStep({ v, set }: { v: Visit; set: (p: Partial<Visit>) => void }) {
  const camera = useRef<HTMLInputElement>(null)
  const library = useRef<HTMLInputElement>(null)
  const toast = useStore((s) => s.toast)
  const [room, setRoom] = useState('Séjour')
  const dict = useDictation((t) => set({ notesPublic: `${v.notesPublic ? `${v.notesPublic} ` : ''}${t}` }))
  const add = async (files: FileList | null) => {
    if (!files?.length) return
    const out: VisitPhoto[] = []
    for (const f of Array.from(files).slice(0, 12)) {
      if (!f.type.startsWith('image/') || f.size > 15 * 1024 * 1024) continue
      out.push({ id: `ph${Date.now()}${out.length}`, label: room, room, src: await readPhoto(f) })
    }
    set({ photos: [...v.photos, ...out] })
    toast({ title: `${out.length} photo${out.length > 1 ? 's' : ''} · ${room}` })
  }
  const move = (i: number, d: -1 | 1) => {
    const j = i + d
    if (j < 0 || j >= v.photos.length) return
    const next = [...v.photos]
    ;[next[i], next[j]] = [next[j], next[i]]
    set({ photos: next })
  }
  return (
    <div className="space-y-4">
      <H>Photos et état</H>
      <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => add(e.target.files)} />
      <input ref={library} type="file" accept="image/*" multiple className="hidden" onChange={(e) => add(e.target.files)} />
      <div>
        <Label>Pièce photographiée</Label>
        <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
          {ROOMS.map((r) => (
            <button key={r} onClick={() => setRoom(r)} className={cn('h-9 shrink-0 rounded-full border px-3 text-[13px] font-semibold', room === r ? 'border-brand bg-frost text-electric' : 'border-line bg-white')}>
              {r}
              {v.photos.some((p) => p.room === r) && <span className="ml-1 text-[11px] text-faint">{v.photos.filter((p) => p.room === r).length}</span>}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button onClick={() => camera.current?.click()} className="btn-brand flex h-16 flex-col items-center justify-center rounded-2xl text-[13px] font-semibold text-white">
          <Camera size={20} /> Photo · {room}
        </button>
        <button onClick={() => library.current?.click()} className="flex h-16 flex-col items-center justify-center rounded-2xl border border-line-strong bg-white text-[13px] font-semibold">
          <ImagePlus size={20} className="text-brand" /> Depuis la galerie
        </button>
      </div>
      {v.photos.length === 0 && (
        <button onClick={() => set({ photos: [{ id: 'd1', label: 'Séjour lumineux', room: 'Séjour', src: demoPhoto('Séjour', 210), demo: true }, { id: 'd2', label: 'Vue depuis la terrasse', room: 'Vue', src: demoPhoto('Vue mer', 200), demo: true }, { id: 'd3', label: 'Cuisine équipée', room: 'Cuisine', src: demoPhoto('Cuisine', 30), demo: true }, { id: 'd4', label: 'Chambre principale', room: 'Chambre 1', src: demoPhoto('Chambre', 260), demo: true }] })} className="w-full text-center text-[12.5px] font-semibold text-brand">
          Ajouter des visuels de démonstration
        </button>
      )}
      {v.photos.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {v.photos.map((ph, i) => (
            <div key={ph.id} className="relative">
              <img src={ph.src} alt={ph.label} className="aspect-square w-full rounded-xl object-cover" />
              <button onClick={() => set({ photos: v.photos.filter((x) => x.id !== ph.id) })} className="absolute top-1 right-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/50 text-white">
                <X size={12} />
              </button>
              <div className="absolute bottom-7 left-1 flex gap-1">
                <button aria-label="Avancer" onClick={() => move(i, -1)} className="flex h-6 w-6 items-center justify-center rounded-full bg-black/45 text-white disabled:opacity-30" disabled={i === 0}>
                  <ChevronLeft size={13} />
                </button>
                <button aria-label="Reculer" onClick={() => move(i, 1)} className="flex h-6 w-6 items-center justify-center rounded-full bg-black/45 text-white disabled:opacity-30" disabled={i === v.photos.length - 1}>
                  <ChevronRight size={13} />
                </button>
              </div>
              <select value={ph.room ?? ''} onChange={(e) => set({ photos: v.photos.map((x) => (x.id === ph.id ? { ...x, room: e.target.value } : x)) })} className="mt-1 w-full bg-transparent text-[11px] font-semibold text-body outline-none">
                <option value="">Pièce ?</option>
                {ROOMS.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
              <input value={ph.label} onChange={(e) => set({ photos: v.photos.map((x) => (x.id === ph.id ? { ...x, label: e.target.value } : x)) })} placeholder="Légende" className="w-full bg-transparent text-[11px] text-muted outline-none" />
            </div>
          ))}
        </div>
      )}
      <div>
        <Label>État général</Label>
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(CONDITION) as Condition[]).map((c) => (
            <button key={c} onClick={() => set({ condition: c })} className={cn('h-11 rounded-2xl border text-[13.5px] font-semibold', v.condition === c ? 'border-brand bg-frost text-electric' : 'border-line bg-white')}>
              {CONDITION[c]}
            </button>
          ))}
        </div>
      </div>
      <div>
        <Label>Équipements</Label>
        <div className="flex flex-wrap gap-2">
          {EQUIPMENTS.map((e) => (
            <button key={e} onClick={() => set({ equipments: v.equipments.includes(e) ? v.equipments.filter((x) => x !== e) : [...v.equipments, e] })} className={cn('h-9 rounded-full border px-3 text-[13px] font-semibold', v.equipments.includes(e) ? 'border-brand bg-frost text-electric' : 'border-line bg-white')}>
              {e}
            </button>
          ))}
        </div>
      </div>
      <div className="relative">
        <Area label="Observations (communicables au propriétaire)" value={v.notesPublic} onChange={(x) => set({ notesPublic: x })} />
        <button onClick={dict.start} className={cn('absolute top-0 right-0 flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold', dict.on ? 'bg-crit-bg text-crit' : 'bg-frost text-electric')}>
          <Mic size={13} /> {dict.on ? 'J’écoute…' : 'Dicter'}
        </button>
      </div>
      <Toggles label="Points forts pour l’annonce" options={HIGHLIGHTS} value={v.highlights ?? []} onChange={(x) => set({ highlights: x })} />
      <Area label="Travaux à prévoir avant la mise en location" value={v.works} onChange={(x) => set({ works: x })} rows={2} />
      <Toggles label="Documents à obtenir du propriétaire" options={DOCS_TO_GET} value={v.docsMissing ?? []} onChange={(x) => set({ docsMissing: x })} />
      <Area label="À confirmer avec le propriétaire" value={v.toCheck} onChange={(x) => set({ toCheck: x })} rows={2} />
      <Area label="Note interne (jamais transmise au propriétaire)" value={v.notesInternal} onChange={(x) => set({ notesInternal: x })} rows={2} warn />
    </div>
  )
}

/** Visite commerciale : le retour du candidat en une page, ajouté à l'historique du bien. */
function CommercialVisit({ v, set, onDone, onBack }: { v: Visit; set: (p: Partial<Visit>) => void; onDone: () => void; onBack: () => void }) {
  const c = v.candidate ?? { name: '' }
  const setC = (p: Partial<NonNullable<Visit['candidate']>>) => set({ candidate: { ...c, ...p } })
  const dict = useDictation((t) => setC({ liked: `${c.liked ? `${c.liked} ` : ''}${t}` }))
  return (
    <Frame title={`Visite · ${v.property.buildingName} ${v.property.unit}`} sub="Brouillon enregistré" onBack={onBack}>
      <div className="space-y-4 px-5 pt-5 pb-6">
        <H>Le candidat</H>
        <Big label="Nom" value={c.name} onChange={(x) => setC({ name: x })} placeholder="Ex. Mme Laura Bianchi" />
        <Big label="Téléphone ou e-mail" value={c.contact ?? ''} onChange={(x) => setC({ contact: x })} />
        <div>
          <Label>Intérêt</Label>
          <div className="grid grid-cols-3 gap-2">
            {(['faible', 'moyen', 'fort'] as const).map((k) => (
              <button key={k} onClick={() => setC({ interest: k })} className={cn('h-11 rounded-2xl border text-[13.5px] font-semibold capitalize', c.interest === k ? 'border-brand bg-frost text-electric' : 'border-line bg-white')}>
                {k}
              </button>
            ))}
          </div>
        </div>
        <div className="relative">
          <Area label="Ce qui lui a plu" value={c.liked ?? ''} onChange={(x) => setC({ liked: x })} rows={2} />
          <button onClick={dict.start} className={cn('absolute top-0 right-0 flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold', dict.on ? 'bg-crit-bg text-crit' : 'bg-frost text-electric')}>
            <Mic size={13} /> {dict.on ? 'J’écoute…' : 'Dicter'}
          </button>
        </div>
        <Area label="Objections, questions" value={c.objections ?? ''} onChange={(x) => setC({ objections: x })} rows={2} />
        <Chips label="Suite à donner" options={['Envoyer le dossier de candidature', 'Seconde visite', 'Rappeler', 'Pas de suite']} value={c.next ?? ''} onChange={(x) => setC({ next: x })} />
      </div>
      <Bottom>
        <Button variant="brand" size="lg" className="w-full" disabled={c.name.trim().length < 2} onClick={onDone}>
          Enregistrer la visite
        </Button>
      </Bottom>
    </Frame>
  )
}

/** Fiabilité d'une information : confirmée par le propriétaire, proposée par l'agence, ou à valider. */
function Fin({ k, v, set }: { k: FinKey; v: Visit; set: (p: Partial<Visit>) => void }) {
  const cur = v.fin?.[k]
  return (
    <div className="mt-1 flex gap-1">
      {(Object.keys(FIN_STATUS) as FinStatus[]).map((st) => (
        <button key={st} onClick={() => set({ fin: { ...v.fin, [k]: st } })} className={cn('h-6 rounded-full px-2 text-[10.5px] font-semibold', cur === st ? (st === 'confirme' ? 'bg-ok text-white' : st === 'propose' ? 'bg-navy text-white' : 'bg-warn text-white') : 'bg-mist text-muted')}>
          {FIN_STATUS[st]}
        </button>
      ))}
    </div>
  )
}

function Toggles({ label, options, value, onChange }: { label: string; options: string[]; value: string[]; onChange: (x: string[]) => void }) {
  return (
    <div>
      <Label>{label}</Label>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = value.includes(o)
          return (
            <button key={o} onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])} className={cn('h-9 rounded-full border px-3 text-[13px] font-semibold', on ? 'border-brand bg-frost text-electric' : 'border-line bg-white')}>
              {o}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ── Petits éléments, pensés pour le pouce ─────────────────────────
export function Frame({ title, sub, onBack, children }: { title: string; sub?: string; onBack: () => void; children: ReactNode }) {
  return (
    <div className="min-h-full bg-[#eef2f8]">
      <div className="relative mx-auto flex min-h-full max-w-[460px] flex-col bg-mist md:my-6 md:min-h-[calc(100%-48px)] md:overflow-hidden md:rounded-[36px] md:shadow-[0_40px_100px_-30px_rgba(10,79,224,0.35)]">
        <div className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-white/90 px-4 pt-4 pb-3 backdrop-blur">
          <button onClick={onBack} className="flex h-10 w-10 items-center justify-center rounded-full bg-mist">
            <ArrowLeft size={18} />
          </button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[15.5px] font-bold">{title}</div>
            {sub && (
              <div className="flex items-center gap-1 text-[11.5px] text-muted">
                <Check size={11} className="text-ok" /> {sub}
              </div>
            )}
          </div>
          <Symbol size={26} glow={false} />
        </div>
        <div className="flex-1">{children}</div>
      </div>
    </div>
  )
}
export function Bottom({ children }: { children: ReactNode }) {
  return <div className="sticky bottom-0 z-20 mt-auto border-t border-line bg-white/95 px-5 pt-3 pb-6 backdrop-blur">{children}</div>
}
export const H = ({ children }: { children: ReactNode }) => <div className="text-[22px] font-bold tracking-[-0.02em]">{children}</div>
export const Label = ({ children }: { children: ReactNode }) => <div className="mb-1.5 text-[12.5px] font-semibold text-body">{children}</div>
export function Big({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (x: string) => void; placeholder?: string }) {
  return (
    <div>
      <Label>{label}</Label>
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="h-13 w-full rounded-2xl border border-line-strong bg-white px-4 text-[16px] outline-none focus:border-brand" />
    </div>
  )
}
export function Num({ label, value, onChange }: { label: string; value?: number; onChange: (x: number | undefined) => void }) {
  return (
    <div>
      <Label>{label}</Label>
      <input type="number" inputMode="numeric" value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? undefined : Math.max(0, +e.target.value))} className="h-13 w-full rounded-2xl border border-line-strong bg-white px-4 text-[16px] outline-none focus:border-brand" />
    </div>
  )
}
export function Chips({ label, options, value, onChange }: { label: string; options: string[]; value: string; onChange: (x: string) => void }) {
  return (
    <div>
      <Label>{label}</Label>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={o} onClick={() => onChange(o)} className={cn('h-10 rounded-full border px-3.5 text-[13.5px] font-semibold', value === o ? 'border-brand bg-frost text-electric' : 'border-line bg-white')}>
            {o}
          </button>
        ))}
      </div>
    </div>
  )
}
export function Area({ label, value, onChange, rows = 3, warn }: { label: string; value: string; onChange: (x: string) => void; rows?: number; warn?: boolean }) {
  return (
    <div>
      <Label>{label}</Label>
      <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={rows} className={cn('w-full rounded-2xl border px-4 py-3 text-[15px] outline-none focus:border-brand', warn ? 'border-warn/30 bg-warn-bg/40' : 'border-line-strong bg-white')} />
    </div>
  )
}
function Section({ title, onEdit, children }: { title: string; onEdit: () => void; children: ReactNode }) {
  return (
    <div className="rounded-[20px] bg-white p-4 shadow-[var(--shadow-card)]">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[12px] font-semibold tracking-wide text-faint uppercase">{title}</span>
        <button onClick={onEdit} className="flex items-center gap-1 text-[12.5px] font-semibold text-brand">
          <Pencil size={12} /> Modifier
        </button>
      </div>
      {children}
    </div>
  )
}
