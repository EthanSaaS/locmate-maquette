import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, Camera, Check, FileText, ImagePlus, Pencil, Sparkles, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { CONDITION, EQUIPMENTS, PROPERTY_TYPES, demoPhoto, type Condition, type Visit, type VisitPhoto } from '../data/growth'
import { TODAY, addDays } from '../data/seed'
import type { Quartier } from '../data/types'
import { eur, fmtDate } from '../lib/format'
import { visitHtml } from '../lib/growthDocs'
import { useMe, useStore } from '../store/store'
import { HtmlPrintPreview } from '../ui/LeasePrint'
import { Button, Symbol, cn } from '../ui/kit'

/**
 * LocMate Visite : la visite d'un bien sur téléphone, debout, en quatre étapes courtes.
 * Tout est enregistré au fil de l'eau (brouillon) et rattaché au prospect dans Growth.
 * Pas de mode hors ligne : une connexion est nécessaire.
 */
const QUARTIERS: Quartier[] = ['Monte-Carlo', 'La Condamine', 'Fontvieille', 'Larvotto', 'Jardin Exotique', 'Moneghetti', 'Monaco-Ville', 'Saint-Roman']
const STEPS = ['Le bien', 'Photos et état', 'Location', 'Synthèse']
const norm = (x: string) => x.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '')

/** Réduit une photo du téléphone (≤ 1280 px) pour un enregistrement léger. */
function readPhoto(file: File): Promise<string> {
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

export default function Visite() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const me = useMe()
  const visits = useStore((s) => s.visits)
  const prospects = useStore((s) => s.prospects)
  const buildings = useStore((s) => s.buildings)
  const saveVisit = useStore((s) => s.saveVisit)
  const addProspect = useStore((s) => s.addProspect)
  const updateProspect = useStore((s) => s.updateProspect)
  const agency = useStore((s) => s.agency)
  const toast = useStore((s) => s.toast)

  const existing = visits.find((v) => v.id === id)
  const [prospectId, setProspectId] = useState(existing?.prospectId ?? params.get('prospect') ?? '')
  const prospect = prospects.find((p) => p.id === prospectId)
  const [step, setStep] = useState(existing ? 3 : 0)
  const [saved, setSaved] = useState(false)
  const [pdf, setPdf] = useState<null | 'proprietaire' | 'interne'>(null)
  const [v, setV] = useState<Visit | null>(existing ?? null)
  const [mini, setMini] = useState({ name: '', contact: '' })

  // Nouvelle visite depuis un prospect : pré-remplie avec ce que Growth sait déjà
  useEffect(() => {
    if (v || !prospect) return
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

  // Démarrage sans prospect : fiche minimale, rien d'autre
  if (!prospect) {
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
  const b = buildings.find((x) => x.id === pr.buildingId)
  const sameName = !pr.buildingId && pr.buildingName.trim().length > 2 ? buildings.find((x) => norm(x.name) === norm(pr.buildingName)) : undefined
  const lots = useStore.getState().lots
  const freeSlots = b
    ? Array.from({ length: b.floors }, (_, i) => i + 1)
        .flatMap((f) => Array.from({ length: b.perFloor }, (_, k) => `${f}${'ABC'[k]}`))
        .filter((u) => !lots.some((l) => l.buildingId === b.id && l.number === u) && (!pr.floor || parseInt(u) === pr.floor))
    : []
  const fees = v.rent ? Math.round(v.rent * 12 * (v.rate / 100)) : 0

  const finish = () => {
    // Enregistrement direct : la navigation qui suit démonte l'écran avant l'effet de sauvegarde
    const final = { ...v, status: 'terminee' as const }
    setV(final)
    saveVisit(final)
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
  }

  return (
    <Frame title={`Visite · ${prospect.name}`} sub={saved ? 'Brouillon enregistré' : v.status === 'terminee' ? 'Visite enregistrée' : 'Brouillon'} onBack={() => nav(`/growth?p=${prospect.id}`)}>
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
              <Chips label="Type de bien" options={PROPERTY_TYPES} value={pr.type} onChange={(x) => setP({ type: x })} />
              <div className="grid grid-cols-3 gap-3">
                <Num label="Surface m²" value={pr.surface} onChange={(x) => setP({ surface: x })} />
                <Num label="Pièces" value={pr.rooms} onChange={(x) => setP({ rooms: x })} />
                <Num label="Chambres" value={pr.bedrooms} onChange={(x) => setP({ bedrooms: x })} />
              </div>
              <div className="rounded-2xl bg-mist px-4 py-3 text-[13px]">
                <span className="text-muted">Propriétaire · </span>
                <b>{prospect.name}</b>
              </div>
            </div>
          )}

          {step === 1 && <PhotosStep v={v} set={set} />}

          {step === 2 && (
            <div className="space-y-4">
              <H>Location et conditions</H>
              <div className="grid grid-cols-2 gap-3">
                <Num label="Loyer envisagé €" value={v.rent} onChange={(x) => set({ rent: x })} />
                <Num label="Charges €" value={v.charges} onChange={(x) => set({ charges: x })} />
                <Num label="Travaux avant location €" value={v.worksBudget} onChange={(x) => set({ worksBudget: x })} />
                <div>
                  <Label>Disponible le</Label>
                  <input type="date" value={v.availability ?? ''} onChange={(e) => set({ availability: e.target.value })} className="h-13 w-full rounded-2xl border border-line-strong bg-white px-3 text-[15px] outline-none" />
                </div>
              </div>
              <div>
                <Label>Honoraires de gestion proposés</Label>
                <div className="flex items-center gap-2">
                  {[5, 6, 7, 8].map((r) => (
                    <button key={r} onClick={() => set({ rate: r })} className={cn('h-11 flex-1 rounded-2xl border text-[15px] font-semibold', v.rate === r ? 'border-brand bg-frost text-electric' : 'border-line bg-white')}>
                      {r} %
                    </button>
                  ))}
                  <input type="number" step="0.5" value={v.rate} onChange={(e) => set({ rate: Math.max(0, +e.target.value) })} className="h-11 w-20 rounded-2xl border border-line-strong bg-white px-3 text-center text-[15px] outline-none" />
                </div>
              </div>
              {fees > 0 && (
                <div className="rounded-2xl bg-navy p-4 text-white">
                  <div className="text-[12.5px] text-white/60">Honoraires annuels indicatifs</div>
                  <div className="num text-[24px] font-bold">{eur(fees)}</div>
                  <div className="text-[11.5px] text-white/55">
                    {eur(v.rent!)} × 12 × {v.rate} % · loyer indiqué lors de la visite, pas une estimation de marché
                  </div>
                </div>
              )}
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
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <H>Synthèse</H>
              {v.photos.length > 0 && (
                <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
                  {v.photos.map((ph) => (
                    <img key={ph.id} src={ph.src} alt={ph.label} className="h-28 w-40 shrink-0 rounded-2xl object-cover" />
                  ))}
                </div>
              )}
              <Section title="Le bien" onEdit={() => setStep(0)}>
                <div className="text-[16px] font-bold">
                  {pr.buildingName || pr.address || 'Immeuble à préciser'}
                  {pr.unit ? ` · ${pr.unit}` : ''}
                </div>
                <div className="text-[13px] text-muted">
                  {[pr.address, pr.quartier, pr.floor !== undefined ? `${pr.floor}e étage` : '', pr.type, pr.surface ? `${pr.surface} m²` : '', pr.rooms && !pr.type.startsWith(String(pr.rooms)) ? `${pr.rooms} pièces` : '', pr.bedrooms ? `${pr.bedrooms} ch.` : ''].filter(Boolean).join(' · ')}
                </div>
                {!pr.buildingId && <div className="mt-1 text-[12px] text-warn">Nouvel immeuble : il sera créé à l’ajout au portefeuille, après vérification des doublons.</div>}
              </Section>
              <Section title="État et observations" onEdit={() => setStep(1)}>
                <div className="text-[14px]">{v.condition ? CONDITION[v.condition] : 'État non renseigné'}</div>
                {v.equipments.length > 0 && <div className="text-[13px] text-muted">{v.equipments.join(' · ')}</div>}
                {v.notesPublic && <div className="mt-1 text-[13px]">{v.notesPublic}</div>}
                {v.works && <div className="mt-1 text-[13px]"><b>Travaux :</b> {v.works}</div>}
                {v.notesInternal && <div className="mt-1 rounded-xl bg-warn-bg/60 px-3 py-2 text-[12.5px]"><b>Note interne :</b> {v.notesInternal}</div>}
              </Section>
              <Section title="Location" onEdit={() => setStep(2)}>
                <div className="text-[14px]">
                  {v.rent ? `${eur(v.rent)} / mois` : 'Loyer à préciser'}
                  {v.charges ? ` + ${eur(v.charges)} de charges` : ''} · honoraires {v.rate} %
                </div>
                {fees > 0 && <div className="text-[13px] text-muted">≈ {eur(fees)} d’honoraires par an (indicatif)</div>}
                {v.nextAction && <div className="mt-1 text-[13px] text-brand">Ensuite : {v.nextAction.label} · {fmtDate(v.nextAction.date).replace(' 2026', '')}</div>}
              </Section>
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
        ) : v.status === 'brouillon' ? (
          <div className="flex flex-col-reverse gap-2">
            <Button size="lg" className="w-full" onClick={() => (finish(), nav(`/growth?p=${prospect.id}`))}>
              Enregistrer la visite
            </Button>
            <Button variant="brand" size="lg" className="w-full" icon={<Sparkles size={16} />} onClick={() => (finish(), nav(`/growth?p=${prospect.id}&preparer=proposition`))}>
              Préparer la proposition
            </Button>
          </div>
        ) : (
          <Button variant="brand" size="lg" className="w-full" onClick={() => nav(`/growth?p=${prospect.id}`)}>
            Ouvrir la fiche du prospect
          </Button>
        )}
      </Bottom>
      <HtmlPrintPreview html={pdf ? visitHtml(v, prospect, agency, pdf === 'interne') : ''} name={`visite-${prospect.name.toLowerCase().replace(/\s+/g, '-')}.html`} title={`Fiche de visite · ${pdf === 'interne' ? 'version interne' : 'version propriétaire'}`} sub={pdf === 'interne' ? 'Contient les notes internes · ne pas transmettre' : 'Sans notes internes · document de démonstration'} open={!!pdf} onClose={() => setPdf(null)} />
    </Frame>
  )
}

function PhotosStep({ v, set }: { v: Visit; set: (p: Partial<Visit>) => void }) {
  const camera = useRef<HTMLInputElement>(null)
  const library = useRef<HTMLInputElement>(null)
  const toast = useStore((s) => s.toast)
  const add = async (files: FileList | null) => {
    if (!files?.length) return
    const out: VisitPhoto[] = []
    for (const f of Array.from(files).slice(0, 12)) {
      if (!f.type.startsWith('image/') || f.size > 15 * 1024 * 1024) continue
      out.push({ id: `ph${Date.now()}${out.length}`, label: `Photo ${v.photos.length + out.length + 1}`, src: await readPhoto(f) })
    }
    set({ photos: [...v.photos, ...out] })
    toast({ title: `${out.length} photo${out.length > 1 ? 's' : ''} ajoutée${out.length > 1 ? 's' : ''}` })
  }
  return (
    <div className="space-y-4">
      <H>Photos et état</H>
      <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => add(e.target.files)} />
      <input ref={library} type="file" accept="image/*" multiple className="hidden" onChange={(e) => add(e.target.files)} />
      <div className="grid grid-cols-2 gap-2">
        <button onClick={() => camera.current?.click()} className="btn-brand flex h-16 flex-col items-center justify-center rounded-2xl text-[13px] font-semibold text-white">
          <Camera size={20} /> Prendre une photo
        </button>
        <button onClick={() => library.current?.click()} className="flex h-16 flex-col items-center justify-center rounded-2xl border border-line-strong bg-white text-[13px] font-semibold">
          <ImagePlus size={20} className="text-brand" /> Depuis la galerie
        </button>
      </div>
      {v.photos.length === 0 && (
        <button onClick={() => set({ photos: [{ id: 'd1', label: 'Séjour', src: demoPhoto('Séjour', 210), demo: true }, { id: 'd2', label: 'Vue', src: demoPhoto('Vue mer', 200), demo: true }, { id: 'd3', label: 'Cuisine', src: demoPhoto('Cuisine', 30), demo: true }, { id: 'd4', label: 'Chambre', src: demoPhoto('Chambre', 260), demo: true }] })} className="w-full text-center text-[12.5px] font-semibold text-brand">
          Ajouter des visuels de démonstration
        </button>
      )}
      {v.photos.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {v.photos.map((ph) => (
            <div key={ph.id} className="relative">
              <img src={ph.src} alt={ph.label} className="aspect-square w-full rounded-xl object-cover" />
              <button onClick={() => set({ photos: v.photos.filter((x) => x.id !== ph.id) })} className="absolute top-1 right-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/50 text-white">
                <X size={12} />
              </button>
              <input value={ph.label} onChange={(e) => set({ photos: v.photos.map((x) => (x.id === ph.id ? { ...x, label: e.target.value } : x)) })} className="mt-1 w-full bg-transparent text-[11.5px] text-muted outline-none" />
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
      <Area label="Observations (communicables au propriétaire)" value={v.notesPublic} onChange={(x) => set({ notesPublic: x })} />
      <Area label="Travaux éventuels" value={v.works} onChange={(x) => set({ works: x })} rows={2} />
      <Area label="Points à vérifier" value={v.toCheck} onChange={(x) => set({ toCheck: x })} rows={2} />
      <Area label="Note interne (jamais transmise au propriétaire)" value={v.notesInternal} onChange={(x) => set({ notesInternal: x })} rows={2} warn />
    </div>
  )
}

// ── Petits éléments, pensés pour le pouce ─────────────────────────
function Frame({ title, sub, onBack, children }: { title: string; sub?: string; onBack: () => void; children: ReactNode }) {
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
function Bottom({ children }: { children: ReactNode }) {
  return <div className="sticky bottom-0 z-20 mt-auto border-t border-line bg-white/95 px-5 pt-3 pb-6 backdrop-blur">{children}</div>
}
const H = ({ children }: { children: ReactNode }) => <div className="text-[22px] font-bold tracking-[-0.02em]">{children}</div>
const Label = ({ children }: { children: ReactNode }) => <div className="mb-1.5 text-[12.5px] font-semibold text-body">{children}</div>
function Big({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (x: string) => void; placeholder?: string }) {
  return (
    <div>
      <Label>{label}</Label>
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="h-13 w-full rounded-2xl border border-line-strong bg-white px-4 text-[16px] outline-none focus:border-brand" />
    </div>
  )
}
function Num({ label, value, onChange }: { label: string; value?: number; onChange: (x: number | undefined) => void }) {
  return (
    <div>
      <Label>{label}</Label>
      <input type="number" inputMode="numeric" value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? undefined : Math.max(0, +e.target.value))} className="h-13 w-full rounded-2xl border border-line-strong bg-white px-4 text-[16px] outline-none focus:border-brand" />
    </div>
  )
}
function Chips({ label, options, value, onChange }: { label: string; options: string[]; value: string; onChange: (x: string) => void }) {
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
function Area({ label, value, onChange, rows = 3, warn }: { label: string; value: string; onChange: (x: string) => void; rows?: number; warn?: boolean }) {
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
