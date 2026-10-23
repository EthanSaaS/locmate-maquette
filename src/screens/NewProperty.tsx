import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, Building2, Check, FileText, MapPin, PenLine, Plus, Sparkles, UploadCloud, X } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Quartier } from '../data/types'
import { SECTORS, SHEET_KIND_LABEL, type PropertySheet, type Sector, type SheetKind } from '../domain/sheet'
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

// Bail de démonstration lu par LocMate (mode « À partir du bail ») : alimente la fiche du bien, puis le futur bail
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
/** Informations du bail importé qui complètent la fiche (désignation, état, conditions financières). */
const FROM_LEASE_SHEET: Partial<PropertySheet> = {
  lotCopro: '87',
  composition: 'entrée, séjour, cuisine, deux chambres, salle de bains, WC',
  hasCave: false,
  hasParking: false,
  etat: 'bon',
  furnished: false,
  appliances: { present: true, list: ['Réfrigérateur', 'Four', 'Plaques de cuisson'], etat: 'bon' },
  finance: { annuel: FROM_LEASE.rent * 12, mode: 'hors_charges', chargesMode: 'provisions', chargesParPeriode: FROM_LEASE.charges * 3, chargesAnnuelles: FROM_LEASE.charges * 12, periodicite: 'trimestre', jour: 1, paiement: 'virement', depot: FROM_LEASE.deposit, depotDest: 'agence', indice: 'IRL', trimestre: 2, annee: 2026, valeur: 145.17, premiere: '2027-11-01' },
  migratedFrom: 'Bail_Delacroix_Mimosas.pdf',
}
const READ_FIELDS = ['Adresse et immeuble', 'Appartement, lot et étage', 'Pièces et composition', 'État et équipements', 'Loyer et charges', 'Dépôt de garantie', 'Indexation', 'Bailleur', 'Locataire']

interface Draft {
  sector: Sector | ''
  kind: SheetKind | ''
  address: string
  buildingName: string
  built: number
  number: string
  floor: number | ''
  ownerId: string
}
const DRAFT_KEY = 'locmate-bien-brouillon'
const EMPTY: Draft = { sector: '', kind: '', address: '', buildingName: '', built: 1985, number: '', floor: '', ownerId: '' }
const loadDraft = (): Draft | null => {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null')
    return d && 'sector' in d ? d : null
  } catch {
    return null
  }
}

/**
 * Nouveau bien : une seule étape courte (secteur, type, immeuble et adresse), puis la fiche s'ouvre pour être complétée.
 * Brouillon enregistré à chaque modification. Un bien déjà existant (même immeuble, même numéro) n'est pas recréé.
 */
export default function NewProperty() {
  const nav = useNavigate()
  const buildings = useStore((s) => s.buildings)
  const owners = useStore((s) => s.owners)
  const lots = useStore((s) => s.lots)
  const cfg = useStore((s) => s.sectorConfig)
  const createProperty = useStore((s) => s.createProperty)
  const addOwner = useStore((s) => s.addOwner)
  const toast = useStore((s) => s.toast)
  const saved = useMemo(loadDraft, [])
  const [mode, setMode] = useState<'choix' | 'bail' | 'manuel'>('choix')
  const [scan, setScan] = useState<'drop' | 'read' | 'done'>('drop')
  const [found, setFound] = useState(0)
  const [d, setD] = useState<Draft>(saved ?? EMPTY)
  const [tried, setTried] = useState(false)
  const [newOwner, setNewOwner] = useState<null | { name: string; kind: 'personne' | 'societe'; email: string; phone: string }>(null)

  useEffect(() => {
    if (mode === 'choix') return
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(d))
    } catch {
      /* stockage indisponible : le parcours continue */
    }
  }, [d, mode])

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }))
  const quartier = quartierOf(d.address)
  const existing = useMemo(() => buildings.find((b) => d.address.length > 5 && norm(b.address) === norm(d.address)), [buildings, d.address])
  const lotsHere = lots.filter((l) => l.buildingId === existing?.id)
  const duplicate = existing && d.number.trim() ? lotsHere.find((l) => norm(l.number) === norm(d.number)) : undefined
  const suggested: Sector | null = existing ? (existing.built < 1947 ? null : 'libre') : d.built < 1947 ? null : 'libre'
  const missing = [!d.sector && 'le secteur', !d.kind && 'le type de bien', !d.address.trim() ? 'l’adresse' : !quartier && 'une adresse à Monaco', quartier && !existing && !d.buildingName.trim() && 'le nom de l’immeuble'].filter(Boolean) as string[]
  const canCreate = missing.length === 0 && !duplicate

  const runScan = () => {
    setScan('read')
    setFound(0)
    for (let i = 1; i <= READ_FIELDS.length; i++) setTimeout(() => setFound(i), 500 + i * 230)
    setTimeout(() => {
      setScan('done')
      setD({ sector: 'libre', kind: 'appartement', address: FROM_LEASE.address, buildingName: FROM_LEASE.buildingName, built: FROM_LEASE.built, number: FROM_LEASE.door, floor: FROM_LEASE.floor, ownerId: FROM_LEASE.ownerId })
    }, 500 + READ_FIELDS.length * 230 + 300)
  }

  const create = () => {
    setTried(true)
    if (!canCreate || !d.sector || !d.kind || !quartier) return
    const imported = mode === 'bail' && scan === 'done'
    const id = createProperty({
      sector: d.sector,
      kind: d.kind,
      address: existing?.address ?? d.address.trim(),
      quartier: existing?.quartier ?? quartier,
      buildingId: existing?.id,
      buildingName: existing?.name ?? d.buildingName,
      built: d.built,
      number: d.number,
      floor: d.floor === '' ? undefined : d.floor,
      ownerId: d.ownerId || undefined,
      ...(imported ? { status: 'loue' as const, rooms: FROM_LEASE.rooms, surface: FROM_LEASE.surface, sheet: FROM_LEASE_SHEET, rent: FROM_LEASE.rent, charges: FROM_LEASE.charges } : {}),
    })
    try {
      localStorage.removeItem(DRAFT_KEY)
    } catch {
      /* rien */
    }
    toast({ title: 'Fiche du bien créée', description: imported ? 'Complétée avec le bail importé · reprenez le bail depuis la fiche' : 'Complétez-la quand vous voulez : tout est enregistré automatiquement' })
    nav(`/biens/${id}?tab=fiche${imported ? '&import=1' : ''}`)
  }
  const showForm = mode === 'manuel' || scan === 'done'

  return (
    <div className="luminous flex min-h-full flex-col">
      <header className="flex h-20 shrink-0 items-center gap-4 px-6 md:px-10">
        <div className="flex items-center gap-2.5">
          <Symbol size={32} />
          <Wordmark className="text-[18px]" />
        </div>
        <div className="flex-1" />
        {showForm && <span className="hidden text-[13px] font-medium text-faint sm:block">Brouillon enregistré</span>}
        <button onClick={() => nav(-1)} className="flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-white" aria-label="Fermer">
          <X size={19} />
        </button>
      </header>

      <div className="mx-auto w-full max-w-[720px] flex-1 px-4 pt-6 pb-16 sm:px-6">
        <AnimatePresence mode="wait">
          {mode === 'choix' ? (
            <motion.div key="choix" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <div className="text-[13.5px] font-semibold text-brand">Nouveau bien</div>
              <h1 className="mt-2 text-[32px] leading-[1.1] font-bold tracking-[-0.03em] sm:text-[36px]">Comment voulez-vous l’ajouter ?</h1>
              <div className="mt-10 grid gap-4 md:grid-cols-2">
                <Choice icon={<FileText size={22} />} title="À partir du bail" sub="Déposez le bail en cours : LocMate lit le bien, le bailleur et les conditions, et remplit la fiche." badge="Le plus rapide" onClick={() => setMode('bail')} />
                <Choice icon={<PenLine size={22} />} title="Saisie manuelle" sub="Quatre informations suffisent pour créer la fiche. Vous la complétez ensuite, à votre rythme." onClick={() => setMode('manuel')} />
              </div>
              {saved && (saved.address || saved.sector) && (
                <button onClick={() => setMode('manuel')} className="mt-6 flex w-full items-center gap-3 rounded-2xl border border-brand/30 bg-white/80 px-5 py-4 text-left" data-testid="resume-property-draft">
                  <PenLine size={17} className="text-brand" />
                  <span className="min-w-0 flex-1 text-[14px]">
                    <b>Reprendre le bien commencé</b>
                    <span className="block text-[12.5px] text-muted">{saved.address || 'Adresse non renseignée'} {saved.number && `· ${saved.number}`}</span>
                  </span>
                  <ArrowRight size={16} className="text-brand" />
                </button>
              )}
            </motion.div>
          ) : !showForm ? (
            <motion.div key="scan" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <button onClick={() => (setMode('choix'), setScan('drop'))} className="mb-6 flex items-center gap-1.5 text-[14px] font-medium text-muted hover:text-ink">
                <ArrowLeft size={16} /> Retour
              </button>
              <h1 className="text-[32px] leading-[1.1] font-bold tracking-[-0.03em]">Déposez le bail en cours.</h1>
              <p className="mt-3 text-[15.5px] text-muted">PDF scanné ou numérique. Vous vérifierez tout avant de créer la fiche.</p>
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
                    {READ_FIELDS.map((f, i) => (
                      <div key={f} className="flex items-center gap-3 text-[14.5px]">
                        {found > i ? <Check size={16} className="text-brand" strokeWidth={3} /> : <Spinner className="text-faint" />}
                        <span className={found > i ? 'text-ink' : 'text-faint'}>{f}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          ) : (
            <motion.div key="form" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} data-testid="new-property-form">
              <button onClick={() => (setMode('choix'), setScan('drop'))} className="mb-5 flex items-center gap-1.5 text-[14px] font-medium text-muted hover:text-ink">
                <ArrowLeft size={16} /> Retour
              </button>
              <div className="text-[13.5px] font-semibold text-brand">Nouveau bien · l’essentiel</div>
              <h1 className="mt-2 text-[32px] leading-[1.1] font-bold tracking-[-0.03em]">Quatre informations, et la fiche est créée.</h1>
              <p className="mt-2 text-[14.5px] text-muted">Le reste se complète dans la fiche, à votre rythme : tout est enregistré automatiquement.</p>
              {mode === 'bail' && (
                <p className="mt-4 flex items-start gap-2 rounded-2xl bg-frost px-4 py-3 text-[13.5px] text-electric">
                  <Sparkles size={15} className="mt-0.5 shrink-0" /> Lu dans le bail : vérifiez ci-dessous. La composition, l’état, les conditions financières et l’indexation seront ajoutés à la fiche.
                </p>
              )}

              <Section n={1} title="Secteur" help="Il décide des champs demandés dans la fiche et du modèle de bail proposé." err={tried && !d.sector}>
                <div className="grid gap-2 sm:grid-cols-3" data-testid="sector-choices">
                  {SECTORS.map((k) => (
                    <button key={k} onClick={() => set('sector', k)} className={cn('rounded-[18px] border bg-white p-4 text-left transition-all', d.sector === k ? 'border-brand shadow-[0_0_0_4px_rgba(31,107,255,0.12)]' : 'border-line hover:border-[#c3d6fb]')}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[15.5px] font-bold">{cfg.sectors[k].label}</span>
                        {d.sector === k && <Check size={16} className="text-brand" strokeWidth={3} />}
                      </div>
                      <div className="mt-0.5 text-[12.5px] text-muted">{cfg.sectors[k].law}</div>
                      {suggested === k && !d.sector && <div className="mt-1.5 text-[11.5px] font-semibold text-brand">Suggéré · immeuble récent</div>}
                    </button>
                  ))}
                </div>
                {d.sector && (
                  <p className="mt-2 text-[12.5px] text-muted" data-testid="sector-law">
                    Loi applicable : <b className="text-ink">{cfg.sectors[d.sector].law}</b>. {cfg.sectors[d.sector].template ? 'Modèle de bail disponible.' : 'Pas encore de modèle de bail pour ce secteur.'}
                  </p>
                )}
              </Section>

              <Section n={2} title="Type de bien" err={tried && !d.kind}>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(Object.keys(SHEET_KIND_LABEL) as SheetKind[]).map((k) => (
                    <Pick key={k} on={d.kind === k} onClick={() => set('kind', k)}>
                      {SHEET_KIND_LABEL[k]}
                    </Pick>
                  ))}
                </div>
              </Section>

              <Section n={3} title="Adresse et immeuble" help="Si l’immeuble est déjà géré, ses informations sont reprises." err={tried && (!quartier || (!existing && !d.buildingName.trim()))}>
                <Input value={d.address} onChange={(e) => set('address', e.target.value)} placeholder="Ex. 17 boulevard des Moulins" list="streets" aria-label="Adresse" />
                <datalist id="streets">
                  {STREETS.map(([st]) => (
                    <option key={st} value={`1 ${st}`} />
                  ))}
                </datalist>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px]">
                  {quartier ? <Status tone="brand">{quartier} · MC 98000 Monaco</Status> : d.address.length > 3 && <Status tone="warn">Adresse hors de Monaco ou non reconnue</Status>}
                  {existing && (
                    <span className="flex items-center gap-1.5 text-ok" data-testid="building-known">
                      <Building2 size={14} /> {existing.name} · {lotsHere.length} lots déjà gérés · informations de l’immeuble reprises
                    </span>
                  )}
                </div>
                {quartier && !existing && (
                  <div className="mt-3 grid grid-cols-[1fr_120px] gap-3">
                    <L t="Nom de l’immeuble">
                      <Input value={d.buildingName} onChange={(e) => set('buildingName', e.target.value)} placeholder="Ex. Le Belvédère" aria-label="Nom de l’immeuble" />
                    </L>
                    <L t="Construit en">
                      <Input type="number" value={d.built} onChange={(e) => set('built', +e.target.value)} />
                    </L>
                  </div>
                )}
              </Section>

              <Section title="Pour aller plus vite (facultatif)" help="Vous pourrez aussi les renseigner dans la fiche.">
                <div className="grid grid-cols-2 gap-3">
                  <L t="N° de l’appartement (porte)">
                    <Input value={d.number} onChange={(e) => set('number', e.target.value.toUpperCase())} placeholder="Ex. 3B" aria-label="Numéro de l’appartement" />
                  </L>
                  <L t="Étage">
                    <Input type="number" value={d.floor} onChange={(e) => set('floor', e.target.value === '' ? '' : +e.target.value)} placeholder="Ex. 3" aria-label="Étage" />
                  </L>
                </div>
                {duplicate && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-crit-bg px-4 py-3 text-[13.5px]" data-testid="duplicate-lot">
                    <span>
                      <b className="text-crit">Ce bien existe déjà :</b> {existing!.name} · n° {duplicate.number}.
                    </span>
                    <Button size="sm" onClick={() => nav(`/biens/${duplicate.id}?tab=fiche`)}>
                      Ouvrir la fiche existante
                    </Button>
                  </div>
                )}
                <div className="mt-4">
                  <span className="mb-1.5 block text-[12.5px] font-medium text-muted">Propriétaire</span>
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
                      <Select value={d.ownerId} onChange={(e) => set('ownerId', e.target.value)} className="min-w-[220px] flex-1" aria-label="Propriétaire">
                        <option value="">Choisir plus tard</option>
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
                </div>
              </Section>

              <div className="mt-10 flex flex-wrap items-center justify-end gap-3">
                {tried && missing.length > 0 && <span className="text-[13px] font-medium text-crit" data-testid="create-missing">Il manque {missing.join(', ')}.</span>}
                <Button variant="brand" size="lg" icon={<MapPin size={17} />} disabled={!!duplicate} onClick={create}>
                  Créer la fiche
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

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
function Section({ n, title, help, err, children }: { n?: number; title: string; help?: string; err?: boolean; children: ReactNode }) {
  return (
    <div className="mt-8">
      <div className="mb-3 flex items-baseline gap-2">
        {n && <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-bold', err ? 'bg-crit text-white' : 'bg-frost text-electric')}>{n}</span>}
        <div>
          <div className="text-[14.5px] font-semibold text-ink">
            {title} {n && <span className="font-normal text-crit">*</span>}
          </div>
          {help && <div className="text-[12.5px] text-muted">{help}</div>}
        </div>
      </div>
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
