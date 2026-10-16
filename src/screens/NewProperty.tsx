import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, Building2, Check, FileText, MapPin, PenLine, Sparkles, UploadCloud, X } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { TODAY, addMonths } from '../data/seed'
import type { LotType, Quartier } from '../data/types'
import { eur } from '../lib/format'
import { useStore } from '../store/store'
import { Button, Input, Select, Spinner, Status, Symbol, Wordmark, cn } from '../ui/kit'

/** Rues de la Principauté et leur quartier (sert à déduire le quartier depuis l'adresse). */
const STREETS: [string, Quartier][] = [
  ['boulevard des Moulins', 'Monte-Carlo'],
  ['avenue de la Costa', 'Monte-Carlo'],
  ['avenue Saint-Michel', 'Monte-Carlo'],
  ['avenue des Citronniers', 'Monte-Carlo'],
  ['boulevard Princesse Charlotte', 'Monte-Carlo'],
  ['avenue de Grande-Bretagne', 'Monte-Carlo'],
  ['rue Bellevue', 'Monte-Carlo'],
  ['avenue Princesse Grace', 'Larvotto'],
  ['boulevard du Larvotto', 'Larvotto'],
  ['avenue Albert II', 'Fontvieille'],
  ['quai Jean-Charles Rey', 'Fontvieille'],
  ['avenue des Papalins', 'Fontvieille'],
  ['avenue de Fontvieille', 'Fontvieille'],
  ['rue Grimaldi', 'La Condamine'],
  ['boulevard Albert-Ier', 'La Condamine'],
  ['rue de Millo', 'La Condamine'],
  ['rue Princesse Caroline', 'La Condamine'],
  ['rue Basse', 'Monaco-Ville'],
  ['rue Comte Félix Gastaldi', 'Monaco-Ville'],
  ['boulevard du Jardin Exotique', 'Jardin Exotique'],
  ['boulevard de Belgique', 'Moneghetti'],
  ['boulevard Rainier-III', 'Moneghetti'],
  ['chemin de la Turbie', 'Moneghetti'],
  ['avenue Hector Otto', 'Moneghetti'],
  ['boulevard d’Italie', 'Saint-Roman'],
  ['avenue de l’Annonciade', 'Saint-Roman'],
  ['avenue Saint-Roman', 'Saint-Roman'],
]
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, ' ').replace(/\s+/g, ' ').trim()
export function quartierOf(address: string): Quartier | null {
  const a = norm(address)
  return STREETS.find(([s]) => a.includes(norm(s)))?.[1] ?? null
}

interface Draft {
  address: string
  buildingName: string
  built: number
  floors: number
  number: string
  floor: number
  type: LotType
  surface: number
  rent: number
  charges: number
  deposit: number
  ownerId: string
  tenant: { civility: 'M.' | 'Mme'; firstName: string; lastName: string; email: string } | null
  start: string
  months: number
}

// Bail de démonstration lu par LocMate
const FROM_LEASE: Draft = {
  address: '23 boulevard du Larvotto',
  buildingName: 'Villa Les Mimosas',
  built: 1984,
  floors: 7,
  number: '3B',
  floor: 3,
  type: '3 pièces',
  surface: 92,
  rent: 11800,
  charges: 480,
  deposit: 35400,
  ownerId: 'o6',
  tenant: { civility: 'Mme', firstName: 'Sophie', lastName: 'Delacroix', email: 'sophie.delacroix@exemple.com' },
  start: '2026-11-01',
  months: 36,
}
const EMPTY: Draft = { address: '', buildingName: '', built: 1985, floors: 8, number: '', floor: 1, type: '3 pièces', surface: 0, rent: 0, charges: 0, deposit: 0, ownerId: 'o1', tenant: null, start: TODAY, months: 36 }

export default function NewProperty() {
  const nav = useNavigate()
  const buildings = useStore((s) => s.buildings)
  const owners = useStore((s) => s.owners)
  const addBuilding = useStore((s) => s.addBuilding)
  const addLot = useStore((s) => s.addLot)
  const addTenant = useStore((s) => s.addTenant)
  const addLease = useStore((s) => s.addLease)
  const addEvent = useStore((s) => s.addEvent)
  const toast = useStore((s) => s.toast)
  const [mode, setMode] = useState<'choix' | 'bail' | 'manuel'>('choix')
  const [scan, setScan] = useState<'drop' | 'read' | 'done'>('drop')
  const [found, setFound] = useState(0)
  const [d, setD] = useState<Draft>(EMPTY)
  const [step, setStep] = useState<'saisie' | 'fin'>('saisie')
  const [created, setCreated] = useState<string | null>(null)

  const quartier = quartierOf(d.address)
  const existing = useMemo(() => buildings.find((b) => d.address.length > 5 && norm(b.address) === norm(d.address)), [buildings, d.address])
  const lotsHere = useStore((s) => (existing ? s.lots.filter((l) => l.buildingId === existing.id).length : 0))
  const valid = !!quartier && !!d.number && d.surface > 0 && d.rent > 0 && (existing || d.buildingName)

  const runScan = () => {
    setScan('read')
    setFound(0)
    const fields = 9
    for (let i = 1; i <= fields; i++) setTimeout(() => setFound(i), 500 + i * 230)
    setTimeout(() => {
      setScan('done')
      setD(FROM_LEASE)
    }, 500 + fields * 230 + 300)
  }

  const create = () => {
    const q = quartier!
    const buildingId =
      existing?.id ??
      addBuilding({ name: d.buildingName, address: d.address, quartier: q, built: d.built, floors: Math.max(d.floors, d.floor), perFloor: 2, regime: d.built < 1947 ? 'protege' : 'libre', syndic: 'À renseigner' })
    const lotId = addLot({ buildingId, number: d.number, floor: d.floor, type: d.type, rooms: parseInt(d.type) || (d.type === 'Studio' ? 1 : 5), surface: d.surface, ownerId: d.ownerId, tenantId: null, leaseId: null, rent: d.rent, charges: d.charges, status: d.tenant ? 'loue' : 'vacant', annexes: [], view: 'Ville' })
    if (d.tenant) {
      const tenantId = addTenant({ ...d.tenant, phone: '—', birthDate: '1988-01-01', birthPlace: '—', nationality: '—', profession: '—', employer: '—', insuranceExpiry: addMonths(d.start, 12), lotId })
      addLease({ lotId, tenantId, ownerId: d.ownerId, regime: d.built < 1947 ? 'protege' : 'libre', start: d.start, end: addMonths(d.start, d.months), months: d.months, rent: d.rent, charges: d.charges, deposit: d.deposit, paymentDay: 1, indexation: 'annuelle', status: 'actif' })
    }
    addEvent({ date: TODAY, lotId, kind: 'note', label: mode === 'bail' ? 'Bien créé à partir du bail importé' : 'Bien créé manuellement', actor: 'Camille Rinaldi' })
    setCreated(lotId)
    setStep('fin')
    toast({ title: 'Nouveau bien ajouté', description: `${existing?.name ?? d.buildingName} · ${d.number} · ${q}` })
  }

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }))

  return (
    <div className="luminous flex min-h-full flex-col">
      <header className="flex h-20 shrink-0 items-center gap-4 px-6 md:px-10">
        <div className="flex items-center gap-2.5">
          <Symbol size={32} />
          <Wordmark className="text-[18px]" />
        </div>
        <div className="flex-1" />
        <button onClick={() => nav(-1)} className="flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-white">
          <X size={19} />
        </button>
      </header>

      <div className="mx-auto w-full max-w-[720px] flex-1 px-6 pt-6 pb-16">
        <AnimatePresence mode="wait">
          {step === 'fin' ? (
            <motion.div key="fin" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center pt-12 text-center">
              <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }} className="btn-brand flex h-20 w-20 items-center justify-center rounded-full text-white">
                <MapPin size={34} />
              </motion.div>
              <h1 className="mt-7 text-[34px] font-bold tracking-[-0.03em]">Le bien est sur la carte.</h1>
              <p className="mt-3 max-w-md text-[16px] text-muted">
                {existing ? `Ajouté à ${existing.name}` : `${d.buildingName} a été créé`} à {quartier}. {d.tenant ? 'Le bail, le locataire et les échéances sont en place.' : 'Il apparaît comme disponible à la location.'}
              </p>
              <div className="mt-10 flex gap-3">
                <Button size="lg" onClick={() => (setStep('saisie'), setMode('choix'), setD(EMPTY), setScan('drop'))}>
                  Ajouter un autre bien
                </Button>
                <Button variant="brand" size="lg" iconRight={<ArrowRight size={17} />} onClick={() => nav(`/?focus=${created}`)}>
                  Voir sur la carte
                </Button>
              </div>
            </motion.div>
          ) : mode === 'choix' ? (
            <motion.div key="choix" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <div className="text-[13.5px] font-semibold text-brand">Nouveau bien</div>
              <h1 className="mt-2 text-[36px] leading-[1.1] font-bold tracking-[-0.03em]">Comment voulez-vous l’ajouter ?</h1>
              <div className="mt-10 grid gap-4 md:grid-cols-2">
                <Choice icon={<FileText size={22} />} title="À partir du bail" sub="Déposez le bail signé : LocMate lit l’adresse, le lot, le loyer, le propriétaire et le locataire." badge="Le plus rapide" onClick={() => setMode('bail')} />
                <Choice icon={<PenLine size={22} />} title="Saisie manuelle" sub="Pour un bien vacant ou sans bail numérique. L’adresse suffit à le placer sur la carte." onClick={() => setMode('manuel')} />
              </div>
            </motion.div>
          ) : (
            <motion.div key="form" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <button onClick={() => (setMode('choix'), setD(EMPTY), setScan('drop'))} className="mb-6 flex items-center gap-1.5 text-[14px] font-medium text-muted hover:text-ink">
                <ArrowLeft size={16} /> Retour
              </button>
              {mode === 'bail' && scan !== 'done' && (
                <>
                  <h1 className="text-[34px] leading-[1.1] font-bold tracking-[-0.03em]">Déposez le bail signé.</h1>
                  <p className="mt-3 text-[15.5px] text-muted">PDF scanné ou numérique. Vous vérifierez tout avant validation.</p>
                  {scan === 'drop' ? (
                    <button onClick={runScan} className="mt-8 flex w-full flex-col items-center rounded-[26px] border-2 border-dashed border-ice bg-white/70 py-14 hover:border-brand hover:bg-white">
                      <span className="btn-brand flex h-14 w-14 items-center justify-center rounded-2xl text-white">
                        <UploadCloud size={24} />
                      </span>
                      <span className="mt-4 text-[16px] font-semibold">Déposer le bail</span>
                      <span className="mt-1 text-[13px] text-muted">Démo : « Bail_Delacroix_Mimosas.pdf » sera utilisé</span>
                    </button>
                  ) : (
                    <div className="mt-8 grid gap-6 md:grid-cols-[240px_1fr]">
                      <div className="relative h-[320px] overflow-hidden rounded-[18px] bg-white p-5 shadow-[0_20px_50px_-24px_rgba(10,79,224,0.4)] ring-1 ring-line">
                        <div className="text-[9px] font-bold tracking-[0.14em] text-muted">CONTRAT DE LOCATION</div>
                        <div className="mt-3 space-y-2">
                          {Array.from({ length: 16 }).map((_, i) => (
                            <div key={i} className={cn('h-[6px] rounded transition-colors duration-300', found > i / 1.8 && i % 3 === 1 ? 'bg-brand/50' : 'bg-line')} style={{ width: `${55 + ((i * 29) % 45)}%` }} />
                          ))}
                        </div>
                        <div className="absolute inset-x-0 top-0 h-[12%]" style={{ animation: 'scan 1.6s cubic-bezier(.4,0,.2,1) infinite' }}>
                          <div className="h-full w-full bg-gradient-to-b from-transparent via-sky/30 to-transparent" />
                          <div className="h-[2px] w-full bg-brand shadow-[0_0_14px_3px_rgba(31,107,255,0.55)]" />
                        </div>
                      </div>
                      <div className="space-y-2">
                        {['Adresse du bien', 'Lot et étage', 'Surface et typologie', 'Loyer et charges', 'Dépôt de garantie', 'Bailleur', 'Locataire', 'Date d’effet', 'Durée'].map((f, i) => (
                          <div key={f} className="flex items-center gap-3 text-[14.5px]">
                            {found > i ? <Check size={16} className="text-brand" strokeWidth={3} /> : <Spinner className="text-faint" />}
                            <span className={found > i ? 'text-ink' : 'text-faint'}>{f}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}

              {(mode === 'manuel' || scan === 'done') && (
                <>
                  <h1 className="text-[34px] leading-[1.1] font-bold tracking-[-0.03em]">{mode === 'bail' ? 'Vérifiez ce que LocMate a lu.' : 'Les informations du bien.'}</h1>
                  {mode === 'bail' && (
                    <p className="mt-3 flex items-center gap-2 text-[14.5px] text-brand">
                      <Sparkles size={15} /> 9 informations extraites du bail · propriétaire reconnu dans vos mandats
                    </p>
                  )}

                  <Section title="Adresse">
                    <Input value={d.address} onChange={(e) => set('address', e.target.value)} placeholder="Ex. 17 boulevard des Moulins" list="streets" />
                    <datalist id="streets">
                      {STREETS.map(([s]) => (
                        <option key={s} value={`1 ${s}`} />
                      ))}
                    </datalist>
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-[13.5px]">
                      {quartier ? <Status tone="brand">Quartier : {quartier}</Status> : d.address.length > 3 && <Status tone="warn">Adresse hors de Monaco ou non reconnue</Status>}
                      {existing && (
                        <span className="flex items-center gap-1.5 text-ok">
                          <Building2 size={14} /> Immeuble reconnu : {existing.name} · {lotsHere} lots déjà gérés
                        </span>
                      )}
                    </div>
                    {quartier && !existing && (
                      <div className="mt-4 grid grid-cols-3 gap-3">
                        <L t="Nom de l’immeuble" className="col-span-3 md:col-span-1">
                          <Input value={d.buildingName} onChange={(e) => set('buildingName', e.target.value)} placeholder="Ex. Le Belvédère" />
                        </L>
                        <L t="Construit en">
                          <Input type="number" value={d.built} onChange={(e) => set('built', +e.target.value)} />
                        </L>
                        <L t="Étages">
                          <Input type="number" value={d.floors} onChange={(e) => set('floors', +e.target.value)} />
                        </L>
                      </div>
                    )}
                  </Section>

                  <Section title="Le lot">
                    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                      <L t="Numéro">
                        <Input value={d.number} onChange={(e) => set('number', e.target.value)} placeholder="3B" />
                      </L>
                      <L t="Étage">
                        <Input type="number" value={d.floor} onChange={(e) => set('floor', +e.target.value)} />
                      </L>
                      <L t="Typologie">
                        <Select value={d.type} onChange={(e) => set('type', e.target.value as LotType)}>
                          {['Studio', '2 pièces', '3 pièces', '4 pièces', '5 pièces', 'Penthouse'].map((t) => (
                            <option key={t}>{t}</option>
                          ))}
                        </Select>
                      </L>
                      <L t="Surface">
                        <Input type="number" value={d.surface || ''} onChange={(e) => set('surface', +e.target.value)} suffix="m²" />
                      </L>
                      <L t="Loyer mensuel">
                        <Input type="number" value={d.rent || ''} onChange={(e) => set('rent', +e.target.value)} suffix="€" />
                      </L>
                      <L t="Charges">
                        <Input type="number" value={d.charges || ''} onChange={(e) => set('charges', +e.target.value)} suffix="€" />
                      </L>
                      <L t="Propriétaire" className="col-span-2">
                        <Select value={d.ownerId} onChange={(e) => set('ownerId', e.target.value)}>
                          {owners.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.name}
                            </option>
                          ))}
                        </Select>
                      </L>
                    </div>
                  </Section>

                  <Section title="Locataire">
                    {d.tenant ? (
                      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                        <L t="Prénom">
                          <Input value={d.tenant.firstName} onChange={(e) => set('tenant', { ...d.tenant!, firstName: e.target.value })} />
                        </L>
                        <L t="Nom">
                          <Input value={d.tenant.lastName} onChange={(e) => set('tenant', { ...d.tenant!, lastName: e.target.value })} />
                        </L>
                        <L t="Entrée le">
                          <Input type="date" value={d.start} onChange={(e) => set('start', e.target.value)} />
                        </L>
                        <L t="Dépôt">
                          <Input type="number" value={d.deposit || ''} onChange={(e) => set('deposit', +e.target.value)} suffix="€" />
                        </L>
                        <button onClick={() => set('tenant', null)} className="col-span-2 text-left text-[13px] font-medium text-muted hover:text-ink">
                          Le bien est vacant
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/80 px-5 py-4">
                        <span className="text-[14.5px] text-body">Bien vacant, disponible à la location</span>
                        <Button size="sm" onClick={() => set('tenant', { civility: 'Mme', firstName: '', lastName: '', email: '' })}>
                          Ajouter un locataire en place
                        </Button>
                      </div>
                    )}
                  </Section>

                  <div className="mt-10 flex items-center justify-between">
                    <span className="text-[13px] text-muted">{d.rent > 0 && `${eur(d.rent)} / mois · ${d.surface} m²`}</span>
                    <Button variant="brand" size="lg" icon={<MapPin size={17} />} disabled={!valid} onClick={create}>
                      Ajouter et placer sur la carte
                    </Button>
                  </div>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

function Choice({ icon, title, sub, badge, onClick }: { icon: ReactNode; title: string; sub: string; badge?: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="card card-hover flex flex-col items-start p-6 text-left">
      <span className="btn-brand flex h-12 w-12 items-center justify-center rounded-2xl text-white">{icon}</span>
      <span className="mt-5 flex items-center gap-2 text-[18px] font-bold">
        {title} {badge && <Status tone="brand">{badge}</Status>}
      </span>
      <span className="mt-1.5 text-[14px] leading-relaxed text-muted">{sub}</span>
    </button>
  )
}
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mt-9">
      <div className="mb-3 text-[13px] font-semibold text-body">{title}</div>
      {children}
    </div>
  )
}
function L({ t, children, className }: { t: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn('block', className)}>
      <span className="mb-1.5 block text-[12.5px] font-medium text-muted">{t}</span>
      {children}
    </label>
  )
}
export const _u = useEffect
