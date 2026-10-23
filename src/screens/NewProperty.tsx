import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, Building2, Check, FileText, MapPin, PenLine, Plus, Sparkles, UploadCloud, X } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { TODAY } from '../data/seed'
import type { Quartier, Regime } from '../data/types'
import { regimeMeta } from '../lib/status'
import { DEPENDENCY_LABEL, DOC_KIND_LABEL, INITIAL_STATUS_LABEL, KIND_LABEL, MANDATE_LABEL, REGIME_INFO, VALIDATION_PREFS, checkProperty, type DependencyKind, type InitialStatus, type MandateType, type PropertyDocKind, type PropertyDraft, type PropertyKind } from '../domain/property'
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

// Bail de démonstration lu par LocMate (mode « À partir du bail ») : alimente le bien, puis le futur bail
export const FROM_LEASE = {
  address: '23 boulevard du Larvotto',
  buildingName: 'Villa Les Mimosas',
  built: 1984,
  floors: 7,
  door: '3B',
  floor: 3,
  rooms: 3,
  surface: 92,
  rent: 11800,
  charges: 480,
  deposit: 35400,
  ownerId: 'o6',
  tenant: { civility: 'Mme' as const, firstName: 'Sophie', lastName: 'Delacroix', email: 'sophie.delacroix@exemple.com' },
  start: '2026-11-01',
  months: 36,
}

const DRAFT_KEY = 'locmate-bien-brouillon'
const EMPTY = (accountId: string): PropertyDraft => ({ kind: 'appartement', dependencies: [], address: '', quartier: null, buildingName: '', built: 1985, floors: 8, block: '', floor: 1, door: '', internalRef: '', initialStatus: 'vacant', ownerId: '', mandateType: 'gestion_complete', depositHolder: 'agence', validation: [], surface: 0, rooms: 3, bedrooms: 2, bathrooms: 1, furnished: false, annexes: [], technical: {}, regime: 'a_confirmer', docs: [], accountId, chargesMode: 'provisions_regularisation', reportFrequency: 'mensuel', rent: 0, charges: 0 })
const STEPS = ['Nature', 'Adresse', 'Propriétaire', 'Caractéristiques', 'Régime', 'Documents et gestion', 'Résumé']
const loadDraft = (): PropertyDraft | null => {
  try {
    return JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null')
  } catch {
    return null
  }
}

/**
 * Nouveau bien : le dossier permanent du bien, sans bail. Assistant court, brouillon sauvegardé à chaque étape.
 * Le régime prépare le futur bail sans le créer.
 */
export default function NewProperty() {
  const nav = useNavigate()
  const buildings = useStore((s) => s.buildings)
  const owners = useStore((s) => s.owners)
  const mandates = useStore((s) => s.mandates)
  const lots = useStore((s) => s.lots)
  const bankAccounts = useStore((s) => s.bankAccounts)
  const accounts = useMemo(() => bankAccounts.filter((a) => a.kind === 'mandant'), [bankAccounts])
  const createProperty = useStore((s) => s.createProperty)
  const addOwner = useStore((s) => s.addOwner)
  const toast = useStore((s) => s.toast)
  const saved = useMemo(loadDraft, [])
  const [mode, setMode] = useState<'choix' | 'bail' | 'manuel'>('choix')
  const [scan, setScan] = useState<'drop' | 'read' | 'done'>('drop')
  const [found, setFound] = useState(0)
  const [d, setD] = useState<PropertyDraft>(saved ?? EMPTY(accounts[0]?.id ?? 'ba-mandant'))
  const [step, setStep] = useState(0)
  const [done, setDone] = useState(false)
  const [created, setCreated] = useState<string | null>(null)
  const [newOwner, setNewOwner] = useState<null | { name: string; kind: 'personne' | 'societe'; email: string; phone: string }>(null)

  // Brouillon : sauvegardé à chaque modification (reprise après interruption)
  useEffect(() => {
    if (mode === 'choix' || done) return
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(d))
    } catch {
      /* stockage indisponible : le parcours continue */
    }
  }, [d, mode, done])

  const quartier = quartierOf(d.address)
  const existing = useMemo(() => buildings.find((b) => d.address.length > 5 && norm(b.address) === norm(d.address)), [buildings, d.address])
  const lotsHere = lots.filter((l) => l.buildingId === existing?.id).length
  const full: PropertyDraft = { ...d, quartier, buildingId: existing?.id }
  const refs = lots.map((l) => l.file?.internalRef).filter(Boolean) as string[]
  const check = checkProperty(full, refs)
  const suggestedRegime = (existing?.built ?? d.built) < 1947 ? 'protege' : 'libre'
  const set = <K extends keyof PropertyDraft>(k: K, v: PropertyDraft[K]) => setD((x) => ({ ...x, [k]: v }))
  const stepOk = [true, !!quartier && !!d.door.trim() && (!!existing || !!d.buildingName.trim()) && !check.blocking.includes('Référence interne déjà utilisée'), d.initialStatus === 'hors_gestion' || !!d.ownerId, true, true, true, check.blocking.length === 0]
  const mandate = mandates.find((m) => m.ownerId === d.ownerId)

  const runScan = () => {
    setScan('read')
    setFound(0)
    const fields = 9
    for (let i = 1; i <= fields; i++) setTimeout(() => setFound(i), 500 + i * 230)
    setTimeout(() => {
      setScan('done')
      setD((x) => ({ ...x, address: FROM_LEASE.address, buildingName: FROM_LEASE.buildingName, built: FROM_LEASE.built, floors: FROM_LEASE.floors, door: FROM_LEASE.door, floor: FROM_LEASE.floor, rooms: FROM_LEASE.rooms, bedrooms: 2, surface: FROM_LEASE.surface, rent: FROM_LEASE.rent, charges: FROM_LEASE.charges, ownerId: FROM_LEASE.ownerId, initialStatus: 'occupe', regime: 'libre', docs: [{ id: 'imp', kind: 'ancien_bail', name: 'Bail_Delacroix_Mimosas.pdf', at: TODAY }] }))
    }, 500 + fields * 230 + 300)
  }

  const create = () => {
    const id = createProperty(full)
    try {
      localStorage.removeItem(DRAFT_KEY)
    } catch {
      /* rien */
    }
    setCreated(id)
    setDone(true)
    toast({ title: 'Nouveau bien créé', description: `${existing?.name ?? d.buildingName} · ${d.door} · ${quartier}` })
  }
  const restart = () => (setDone(false), setMode('choix'), setD(EMPTY(accounts[0]?.id ?? 'ba-mandant')), setScan('drop'), setStep(0))
  const showSteps = !done && (mode === 'manuel' || scan === 'done')

  return (
    <div className="luminous flex min-h-full flex-col">
      <header className="flex h-20 shrink-0 items-center gap-4 px-6 md:px-10">
        <div className="flex items-center gap-2.5">
          <Symbol size={32} />
          <Wordmark className="text-[18px]" />
        </div>
        <div className="flex flex-1 justify-center gap-1.5">
          {showSteps && STEPS.map((_, i) => <motion.span key={i} className={cn('h-1 rounded-full', i <= step ? 'bg-brand' : 'bg-ice')} animate={{ width: i === step ? 36 : 16 }} />)}
        </div>
        {showSteps && <span className="hidden text-[13px] font-medium text-faint sm:block">{step + 1} / {STEPS.length} · brouillon enregistré</span>}
        <button onClick={() => nav(-1)} className="flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-white">
          <X size={19} />
        </button>
      </header>

      <div className="mx-auto w-full max-w-[720px] flex-1 px-6 pt-6 pb-16">
        <AnimatePresence mode="wait">
          {done ? (
            <motion.div key="fin" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center pt-12 text-center" data-testid="property-created">
              <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }} className="btn-brand flex h-20 w-20 items-center justify-center rounded-full text-white">
                <MapPin size={34} />
              </motion.div>
              <h1 className="mt-7 text-[34px] font-bold tracking-[-0.03em]">Le bien est créé.</h1>
              <p className="mt-3 max-w-md text-[16px] text-muted">
                {existing ? `Ajouté à ${existing.name}` : `${d.buildingName} a été créé`} à {quartier}. {REGIME_INFO[d.regime].badge}. Aucun bail n’est créé à ce stade.
              </p>
              {check.toComplete.length > 0 && <p className="mt-2 max-w-md text-[13px] text-warn">À compléter dans la fiche : {check.toComplete.join(', ')}.</p>}
              <div className="mt-10 flex flex-wrap justify-center gap-3">
                <Button variant="brand" size="lg" iconRight={<ArrowRight size={17} />} onClick={() => nav(`/bail?lot=${created}${mode === 'bail' ? '&import=1' : ''}`)}>
                  {mode === 'bail' ? 'Reprendre le bail importé' : 'Créer un bail'}
                </Button>
                <Button size="lg" icon={<UploadCloud size={17} />} onClick={() => nav(`/biens/${created}?tab=documents`)}>
                  Ajouter des documents
                </Button>
                <Button size="lg" onClick={() => nav('/biens')}>
                  Retour au portefeuille
                </Button>
              </div>
              <button onClick={restart} className="mt-6 text-[13.5px] font-semibold text-muted hover:text-ink">
                Créer un autre bien
              </button>
            </motion.div>
          ) : mode === 'choix' ? (
            <motion.div key="choix" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <div className="text-[13.5px] font-semibold text-brand">Nouveau bien</div>
              <h1 className="mt-2 text-[36px] leading-[1.1] font-bold tracking-[-0.03em]">Comment voulez-vous l’ajouter ?</h1>
              <div className="mt-10 grid gap-4 md:grid-cols-2">
                <Choice icon={<FileText size={22} />} title="À partir du bail" sub="Déposez le bail en cours : LocMate lit l’adresse, le lot, le propriétaire. Le bail sera repris ensuite, à part." badge="Le plus rapide" onClick={() => (setMode('bail'), setStep(0))} />
                <Choice icon={<PenLine size={22} />} title="Saisie manuelle" sub="Pour un bien vacant, en mise en location, occupé ou repris d’un autre logiciel." onClick={() => setMode('manuel')} />
              </div>
              {saved && (
                <button onClick={() => setMode('manuel')} className="mt-6 flex w-full items-center gap-3 rounded-2xl border border-brand/30 bg-white/80 px-5 py-4 text-left" data-testid="resume-property-draft">
                  <PenLine size={17} className="text-brand" />
                  <span className="min-w-0 flex-1 text-[14px]">
                    <b>Reprendre le bien commencé</b>
                    <span className="block text-[12.5px] text-muted">{saved.address || 'Adresse non renseignée'} {saved.door && `· ${saved.door}`}</span>
                  </span>
                  <ArrowRight size={16} className="text-brand" />
                </button>
              )}
            </motion.div>
          ) : (
            <motion.div key={'form' + step} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              {mode === 'bail' && scan !== 'done' && (
                <>
                  <button onClick={() => (setMode('choix'), setScan('drop'))} className="mb-6 flex items-center gap-1.5 text-[14px] font-medium text-muted hover:text-ink">
                    <ArrowLeft size={16} /> Retour
                  </button>
                  <h1 className="text-[34px] leading-[1.1] font-bold tracking-[-0.03em]">Déposez le bail en cours.</h1>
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

              {showSteps && (
                <>
                  <div className="text-[13.5px] font-semibold text-brand">
                    Nouveau bien · {STEPS[step]}
                  </div>
                  {mode === 'bail' && step === 0 && (
                    <p className="mt-2 flex items-center gap-2 text-[14px] text-brand">
                      <Sparkles size={15} /> Informations lues dans le bail : vérifiez chaque étape. Le bail lui-même sera repris dans « Créer un bail ».
                    </p>
                  )}

                  {step === 0 && (
                    <>
                      <H1>Quel type de bien ?</H1>
                      <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {(Object.keys(KIND_LABEL) as PropertyKind[]).map((k) => (
                          <Pick key={k} on={d.kind === k} onClick={() => set('kind', k)}>
                            {KIND_LABEL[k]}
                          </Pick>
                        ))}
                      </div>
                      <Section title="Dépendances (cave, parking, chambre de service, box)">
                        <p className="-mt-1 mb-3 text-[13px] text-muted">Rattachées au bien principal si elles suivent le même bail. Louée à part : elle devient un bien autonome relié à celui-ci.</p>
                        <div className="space-y-2">
                          {d.dependencies.map((x) => (
                            <div key={x.id} className="flex flex-wrap items-center gap-2 rounded-2xl bg-white/80 px-4 py-3">
                              <span className="min-w-0 flex-1 text-[14px] font-semibold">
                                {DEPENDENCY_LABEL[x.kind]} · {x.label}
                              </span>
                              <label className="flex items-center gap-2 text-[13px]">
                                <input type="checkbox" checked={!!x.separate} onChange={(e) => set('dependencies', d.dependencies.map((y) => (y.id === x.id ? { ...y, separate: e.target.checked } : y)))} className="accent-[#1f6bff]" />
                                Louée séparément
                              </label>
                              <button onClick={() => set('dependencies', d.dependencies.filter((y) => y.id !== x.id))} className="text-[12.5px] font-semibold text-muted hover:text-crit">
                                Retirer
                              </button>
                            </div>
                          ))}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {(Object.keys(DEPENDENCY_LABEL) as DependencyKind[]).map((k) => (
                            <button key={k} onClick={() => set('dependencies', [...d.dependencies, { id: `dep${Date.now()}`, kind: k, label: `${DEPENDENCY_LABEL[k]} n° ${d.dependencies.filter((x) => x.kind === k).length + 1}` }])} className="h-9 rounded-full border border-line bg-white px-3.5 text-[13px] font-semibold text-body hover:border-brand">
                              + {DEPENDENCY_LABEL[k]}
                            </button>
                          ))}
                        </div>
                      </Section>
                    </>
                  )}

                  {step === 1 && (
                    <>
                      <H1>Identification et adresse</H1>
                      <Section title="Adresse">
                        <Input value={d.address} onChange={(e) => set('address', e.target.value)} placeholder="Ex. 17 boulevard des Moulins" list="streets" aria-label="Adresse" />
                        <datalist id="streets">
                          {STREETS.map(([st]) => (
                            <option key={st} value={`1 ${st}`} />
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
                            <L t="Immeuble / résidence" className="col-span-3 md:col-span-1">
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
                      <Section title="Dans l’immeuble">
                        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                          <L t="Bloc / entrée (si utile)">
                            <Input value={d.block} onChange={(e) => set('block', e.target.value)} />
                          </L>
                          <L t="Étage">
                            <Input type="number" value={d.floor} onChange={(e) => set('floor', +e.target.value)} />
                          </L>
                          <L t="Porte / lot interne">
                            <Input value={d.door} onChange={(e) => set('door', e.target.value.toUpperCase())} placeholder="3B" aria-label="Porte" />
                          </L>
                          <L t="Référence agence (facultative)">
                            <Input value={d.internalRef} onChange={(e) => set('internalRef', e.target.value)} placeholder="Unique si renseignée" />
                          </L>
                        </div>
                        {check.blocking.includes('Référence interne déjà utilisée') && <div className="mt-2 text-[12.5px] font-semibold text-crit">Cette référence est déjà utilisée par un autre bien.</div>}
                      </Section>
                      <Section title="Statut initial">
                        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                          {(Object.keys(INITIAL_STATUS_LABEL) as InitialStatus[]).map((k) => (
                            <Pick key={k} on={d.initialStatus === k} onClick={() => set('initialStatus', k)}>
                              {INITIAL_STATUS_LABEL[k]}
                            </Pick>
                          ))}
                        </div>
                      </Section>
                    </>
                  )}

                  {step === 2 && (
                    <>
                      <H1>Propriétaire et mandat</H1>
                      <Section title="Propriétaire">
                        {newOwner ? (
                          <div className="space-y-3 rounded-2xl bg-white/80 p-4" data-testid="new-owner">
                            <div className="grid grid-cols-2 gap-2">
                              <Pick on={newOwner.kind === 'personne'} onClick={() => setNewOwner({ ...newOwner, kind: 'personne' })}>
                                Personne
                              </Pick>
                              <Pick on={newOwner.kind === 'societe'} onClick={() => setNewOwner({ ...newOwner, kind: 'societe' })}>
                                Société (SCI, SAM…)
                              </Pick>
                            </div>
                            <Input value={newOwner.name} onChange={(e) => setNewOwner({ ...newOwner, name: e.target.value })} placeholder="Nom complet ou raison sociale" aria-label="Nom du propriétaire" />
                            <div className="grid grid-cols-2 gap-2">
                              <Input value={newOwner.email} onChange={(e) => setNewOwner({ ...newOwner, email: e.target.value })} placeholder="E-mail" />
                              <Input value={newOwner.phone} onChange={(e) => setNewOwner({ ...newOwner, phone: e.target.value })} placeholder="Téléphone" />
                            </div>
                            <div className="flex gap-2">
                              <Button variant="brand" size="sm" disabled={newOwner.name.trim().length < 3} onClick={() => { const id = addOwner({ name: newOwner.name.trim(), kind: newOwner.kind, email: newOwner.email || undefined, phone: newOwner.phone || undefined }); set('ownerId', id); setNewOwner(null); toast({ title: 'Propriétaire créé', description: 'Fiche et mandat créés, à compléter (adresse, IBAN)' }) }}>
                                Créer la fiche
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => setNewOwner(null)}>
                                Annuler
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            <Select value={d.ownerId} onChange={(e) => set('ownerId', e.target.value)} className="min-w-[240px] flex-1" aria-label="Propriétaire">
                              <option value="">Choisir un propriétaire…</option>
                              {owners.map((o) => (
                                <option key={o.id} value={o.id}>
                                  {o.name}
                                </option>
                              ))}
                            </Select>
                            <Button icon={<Plus size={15} />} onClick={() => setNewOwner({ name: '', kind: 'personne', email: '', phone: '' })}>
                              Nouveau propriétaire
                            </Button>
                          </div>
                        )}
                        {d.initialStatus === 'hors_gestion' && !d.ownerId && <p className="mt-2 text-[12.5px] text-muted">Bien hors gestion : le propriétaire peut être renseigné plus tard.</p>}
                      </Section>
                      <Section title="Type de relation">
                        <div className="grid grid-cols-3 gap-2">
                          {(Object.keys(MANDATE_LABEL) as MandateType[]).map((k) => (
                            <Pick key={k} on={d.mandateType === k} onClick={() => set('mandateType', k)}>
                              {MANDATE_LABEL[k]}
                            </Pick>
                          ))}
                        </div>
                      </Section>
                      <Section title="Qui conserve le dépôt de garantie par défaut ?">
                        <div className="grid grid-cols-2 gap-2">
                          <Pick on={d.depositHolder === 'agence'} onClick={() => set('depositHolder', 'agence')}>
                            L’agence
                          </Pick>
                          <Pick on={d.depositHolder === 'proprietaire'} onClick={() => set('depositHolder', 'proprietaire')}>
                            Le propriétaire
                          </Pick>
                        </div>
                        <p className="mt-2 text-[12px] text-faint">Valeur reprise par défaut dans chaque bail, modifiable bail par bail.</p>
                      </Section>
                      <Section title="Préférences de validation du propriétaire (si connues)">
                        <div className="flex flex-wrap gap-2">
                          {VALIDATION_PREFS.map((v) => {
                            const on = d.validation.includes(v)
                            return (
                              <button key={v} onClick={() => set('validation', on ? d.validation.filter((x) => x !== v) : [...d.validation, v])} className={cn('h-9 rounded-full border px-3.5 text-[13px] font-semibold', on ? 'border-brand bg-frost text-electric' : 'border-line bg-white text-body')}>
                                {v}
                              </button>
                            )
                          })}
                        </div>
                      </Section>
                    </>
                  )}

                  {step === 3 && (
                    <>
                      <H1>Caractéristiques</H1>
                      <Section title="Le bien">
                        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                          <L t="Surface">
                            <Input type="number" value={d.surface || ''} onChange={(e) => set('surface', +e.target.value)} suffix="m²" aria-label="Surface" />
                          </L>
                          <L t="Pièces">
                            <Input type="number" value={d.rooms} onChange={(e) => set('rooms', +e.target.value)} />
                          </L>
                          <L t="Chambres">
                            <Input type="number" value={d.bedrooms} onChange={(e) => set('bedrooms', +e.target.value)} />
                          </L>
                          <L t="Salles d’eau">
                            <Input type="number" value={d.bathrooms} onChange={(e) => set('bathrooms', +e.target.value)} />
                          </L>
                        </div>
                        <div className="mt-3 grid gap-3 md:grid-cols-[180px_1fr]">
                          <L t="N° de lot (copropriété)">
                            <Input value={d.lotCopro ?? ''} onChange={(e) => set('lotCopro', e.target.value)} placeholder="Ex. 142" />
                          </L>
                          <L t="Composition (reprise dans le bail)">
                            <Input value={d.composition ?? ''} onChange={(e) => set('composition', e.target.value)} placeholder="Ex. entrée, séjour, cuisine, deux chambres, salle de bains, WC" />
                          </L>
                        </div>
                        <label className="mt-3 flex items-center gap-2 text-[14px]">
                          <input type="checkbox" checked={d.furnished} onChange={(e) => set('furnished', e.target.checked)} className="accent-[#1f6bff]" /> Meublé
                        </label>
                      </Section>
                      <Section title="Informations techniques utiles">
                        <div className="grid grid-cols-2 gap-3">
                          <L t="Compteur (n° ou PDL)">
                            <Input value={d.technical.meter ?? ''} onChange={(e) => set('technical', { ...d.technical, meter: e.target.value })} />
                          </L>
                          <L t="Références électriques (SMEG)">
                            <Input value={d.technical.electricity ?? ''} onChange={(e) => set('technical', { ...d.technical, electricity: e.target.value })} />
                          </L>
                          <L t="Eau">
                            <Input value={d.technical.water ?? ''} onChange={(e) => set('technical', { ...d.technical, water: e.target.value })} />
                          </L>
                          <L t="Pour une déclaration de vacance">
                            <Input value={d.technical.vacancyInfo ?? ''} onChange={(e) => set('technical', { ...d.technical, vacancyInfo: e.target.value })} placeholder="Ex. n° de logement Habitat" />
                          </L>
                        </div>
                      </Section>
                      <Section title="Loyer envisagé (facultatif)">
                        <div className="grid grid-cols-2 gap-3">
                          <L t="Loyer mensuel">
                            <Input type="number" value={d.rent || ''} onChange={(e) => set('rent', +e.target.value)} suffix="€" />
                          </L>
                          <L t="Charges">
                            <Input type="number" value={d.charges || ''} onChange={(e) => set('charges', +e.target.value)} suffix="€" />
                          </L>
                        </div>
                        <p className="mt-2 text-[12px] text-faint">Repris comme suggestion dans le futur bail ; aucune obligation n’est créée.</p>
                      </Section>
                    </>
                  )}

                  {step === 4 && (
                    <>
                      <H1>Régime locatif monégasque</H1>
                      <p className="mt-2 text-[14.5px] text-muted">Le régime configure les champs du futur bail, sans le créer.</p>
                      <div className="mt-6 space-y-2.5" data-testid="regime-choices">
                        {(['libre', 'protege', 'loi887', 'autre', 'a_confirmer'] as Regime[]).map((r) => (
                          <button key={r} onClick={() => set('regime', r)} className={cn('w-full rounded-[20px] border bg-white p-4 text-left transition-all', d.regime === r ? 'border-brand shadow-[0_0_0_4px_rgba(31,107,255,0.12)]' : 'border-line hover:border-[#c3d6fb]')}>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[16px] font-bold">{regimeMeta[r].label}</span>
                              <Status tone={REGIME_INFO[r].tone}>{REGIME_INFO[r].badge}</Status>
                              {suggestedRegime === r && <Status tone="brand">Suggestion LocMate · immeuble de {existing?.built ?? d.built}</Status>}
                            </div>
                            <div className="mt-1 text-[13.5px] text-muted">{REGIME_INFO[r].explain}</div>
                            {d.regime === r && (
                              <ul className="mt-2 space-y-0.5 text-[12.5px] text-body">
                                {REGIME_INFO[r].obligations.map((o) => (
                                  <li key={o}>· {o}</li>
                                ))}
                              </ul>
                            )}
                          </button>
                        ))}
                      </div>
                      <p className="mt-3 text-[12px] text-faint">Repères à valider juridiquement. Le régime reste modifiable dans la fiche du bien.</p>
                    </>
                  )}

                  {step === 5 && (
                    <>
                      <H1>Documents et gestion</H1>
                      <Section title="Documents du bien (facultatifs)">
                        <p className="-mt-1 mb-3 text-[13px] text-muted">Chaque document est typé et rattaché au bien ; un bail pourra le référencer sans le dupliquer.</p>
                        <div className="space-y-2">
                          {d.docs.map((x) => (
                            <div key={x.id} className="flex items-center gap-3 rounded-2xl bg-white/80 px-4 py-2.5 text-[13.5px]">
                              <FileText size={15} className="text-brand" />
                              <span className="min-w-0 flex-1 truncate">{x.name}</span>
                              <span className="text-[12px] text-muted">{DOC_KIND_LABEL[x.kind]}</span>
                              <button onClick={() => set('docs', d.docs.filter((y) => y.id !== x.id))} className="text-[12px] font-semibold text-muted hover:text-crit">
                                Retirer
                              </button>
                            </div>
                          ))}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {(Object.keys(DOC_KIND_LABEL) as PropertyDocKind[]).map((k) => (
                            <button key={k} onClick={() => set('docs', [...d.docs, { id: `doc${Date.now()}`, kind: k, name: `${DOC_KIND_LABEL[k]} · ${d.door || 'bien'}.pdf`, at: TODAY }])} className="h-9 rounded-full border border-line bg-white px-3.5 text-[12.5px] font-semibold text-body hover:border-brand">
                              + {DOC_KIND_LABEL[k]}
                            </button>
                          ))}
                        </div>
                        <p className="mt-2 text-[12px] text-faint">Démo : un document fictif est ajouté pour le type choisi.</p>
                      </Section>
                      <Section title="Compte de gestion">
                        <Select value={d.accountId} onChange={(e) => set('accountId', e.target.value)}>
                          {accounts.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name} · {a.bank} · {a.iban}
                            </option>
                          ))}
                        </Select>
                        <p className="mt-2 text-[12px] text-faint">Seuls les comptes mandant (fonds de tiers) sont proposés : jamais la trésorerie de l’agence.</p>
                      </Section>
                      <Section title="Paramètres comptables (hérités, modifiables)">
                        <div className="grid grid-cols-2 gap-3">
                          <L t="Traitement des charges">
                            <Select value={d.chargesMode} onChange={(e) => set('chargesMode', e.target.value as PropertyDraft['chargesMode'])}>
                              <option value="provisions_regularisation">Provisions et régularisation</option>
                              <option value="forfait">Forfait</option>
                              <option value="reel">Au réel</option>
                            </Select>
                          </L>
                          <L t="Rapport au propriétaire">
                            <Select value={d.reportFrequency} onChange={(e) => set('reportFrequency', e.target.value as PropertyDraft['reportFrequency'])}>
                              <option value="mensuel">Mensuel</option>
                              <option value="trimestriel">Trimestriel</option>
                              <option value="annuel">Annuel</option>
                            </Select>
                          </L>
                          {d.mandateType !== 'location_seule' && (
                            <L t="Frais de gestion (mandat)">
                              <Input type="number" step="0.5" value={d.feeRate ?? ''} onChange={(e) => set('feeRate', e.target.value === '' ? undefined : +e.target.value)} placeholder={mandate ? `${mandate.rate} (mandat)` : 'Ex. 6'} suffix="%" />
                            </L>
                          )}
                        </div>
                      </Section>
                    </>
                  )}

                  {step === 6 && (
                    <>
                      <H1>Résumé avant création</H1>
                      <div className="mt-6 space-y-2 rounded-[22px] bg-white/85 p-5 text-[14px]" data-testid="property-summary">
                        {[
                          ['Nature', `${KIND_LABEL[d.kind]}${d.dependencies.length ? ` · ${d.dependencies.map((x) => `${x.label}${x.separate ? ' (bien autonome)' : ''}`).join(', ')}` : ''}`],
                          ['Adresse', `${d.address}${quartier ? ` · ${quartier}` : ''}`],
                          ['Immeuble', `${existing?.name ?? d.buildingName}${d.block ? ` · bloc ${d.block}` : ''} · étage ${d.floor} · porte ${d.door || '—'}`],
                          ['Statut initial', INITIAL_STATUS_LABEL[d.initialStatus]],
                          ['Propriétaire', owners.find((o) => o.id === d.ownerId)?.name ?? '—'],
                          ['Relation', `${MANDATE_LABEL[d.mandateType]} · dépôt conservé par ${d.depositHolder === 'agence' ? 'l’agence' : 'le propriétaire'}`],
                          ['Caractéristiques', `${d.surface ? `${d.surface} m²` : 'surface ?'} · ${d.rooms} pièces · ${d.bedrooms} ch. · ${d.bathrooms} sdb${d.furnished ? ' · meublé' : ''}`],
                          ['Régime', regimeMeta[d.regime].label],
                          ['Documents', d.docs.length ? `${d.docs.length} document${d.docs.length > 1 ? 's' : ''}` : 'Aucun'],
                        ].map(([k, v]) => (
                          <div key={k} className="flex justify-between gap-4 border-b border-line pb-2 last:border-0">
                            <span className="text-muted">{k}</span>
                            <span className="text-right font-semibold">{v}</span>
                          </div>
                        ))}
                      </div>
                      {check.blocking.length > 0 && (
                        <div className="mt-4 rounded-2xl bg-crit-bg px-4 py-3 text-[13.5px] text-body" data-testid="property-blocking">
                          <b className="text-crit">Bloquant :</b> {check.blocking.join(' · ')}
                        </div>
                      )}
                      {check.toComplete.length > 0 && (
                        <div className="mt-3 rounded-2xl bg-warn-bg px-4 py-3 text-[13.5px] text-body">
                          <b>À compléter plus tard :</b> {check.toComplete.join(' · ')}
                        </div>
                      )}
                    </>
                  )}

                  <div className="mt-10 flex items-center justify-between">
                    <button onClick={() => (step === 0 ? (setMode('choix'), setScan('drop')) : setStep(step - 1))} className="flex items-center gap-1.5 text-[14.5px] font-medium text-muted hover:text-ink">
                      <ArrowLeft size={16} /> Retour
                    </button>
                    {step < STEPS.length - 1 ? (
                      <Button variant="dark" size="lg" iconRight={<ArrowRight size={17} />} disabled={!stepOk[step]} onClick={() => setStep(step + 1)}>
                        Continuer
                      </Button>
                    ) : (
                      <Button variant="brand" size="lg" icon={<MapPin size={17} />} disabled={!stepOk[step]} onClick={create}>
                        Créer le bien
                      </Button>
                    )}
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

const H1 = ({ children }: { children: ReactNode }) => <h1 className="mt-2 text-[34px] leading-[1.1] font-bold tracking-[-0.03em]">{children}</h1>
function Pick({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} className={cn('h-12 rounded-2xl border px-3 text-[14px] font-semibold transition', on ? 'border-brand bg-frost text-electric' : 'border-line bg-white text-body hover:border-line-strong')}>
      {children}
    </button>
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
