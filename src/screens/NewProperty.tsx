import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, Building2, Check, ChevronDown, FileText, PenLine, Plus, ScanFace, Sparkles, UploadCloud, X } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { MANDAT_ARTICLES, MANDAT_PARTIES, MANDAT_SIGNATURES, MANDAT_TITRES, BASES, LIBELLES_HONORAIRES, OBJETS, fill } from '../contracts/mandat/template'
import { NAT_ALL, NAT_TOP } from '../data/nationalites'
import { TODAY } from '../data/seed'
import type { Owner, Quartier } from '../data/types'
import {
  DEMO_ID_PERSONNE,
  DEMO_ID_SOCIETE,
  createMissing,
  fmtPct,
  freshForm,
  fullAddress,
  isHousing,
  isValid,
  lireFin,
  mandatFin,
  newOwner,
  newRep,
  ownerName,
  ownersLabel,
  partsInfo,
  splitParts,
  useDrafts,
  type CoOwner,
  type LotMandate,
  type OnbForm,
  type OnbOwner,
  type Rep,
} from '../domain/onboarding'
import { addressOf, displayName, identityOf, partyRows, repName, saveIdentity, useLotParties } from '../domain/party'
import { SHEET_KIND_LABEL, type PropertySheet, type Sector, type SheetKind } from '../domain/sheet'
import { useStore } from '../store/store'
import { Mate, Button, Input, Select, Spinner, Status, Symbol, Wordmark, cn } from '../ui/kit'
import { useSheet } from '../ui/PropertySheet'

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

const fmt = (d?: string) => (d ? new Date(d + 'T12:00:00').toLocaleDateString('fr-FR') : '—')
const fmtLong = (d: string) => (d ? new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '')
const dayLabel = () => {
  const s = new Date(TODAY + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}
const fsize = (n: number) => (n > 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' Mo' : Math.max(1, Math.round(n / 1024)) + ' Ko')
const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1)
const SECT_CHOICES: [Sector, string, string][] = [
  ['libre', 'Libre', 'Droit commun monégasque'],
  ['protege', 'Protégé', 'Loi n° 1.235'],
  ['loi887', 'Libéralisé', 'Loi n° 887'],
]
const SECT_LABEL: Record<Sector, string> = { libre: 'Secteur libre', protege: 'Secteur protégé', loi887: 'Secteur libéralisé' }

/** Fiche propriétaire LocMate → propriétaire du parcours (identité préremplie, à vérifier). */
/** Fiche propriétaire LocMate → propriétaire du parcours : l'identité complète vient de la source unique (domain/party.ts). */
const fromOwner = (o: Owner): OnbOwner => identityOf(o)

type View = 'form' | 'mandat' | 'created'

/**
 * Nouveau bien sous gestion : le formulaire en quatre informations et le mandat (importé ou créé),
 * la validation du mandat (s'il est créé dans LocMate), puis « Bien et mandat enregistrés ».
 * « Revenir plus tard » enregistre un brouillon et ramène à la liste des biens, d'où l'on reprend à la même étape.
 */
export default function NewProperty() {
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const buildings = useStore((s) => s.buildings)
  const owners = useStore((s) => s.owners)
  const lots = useStore((s) => s.lots)
  const createProperty = useStore((s) => s.createProperty)
  const addOwner = useStore((s) => s.addOwner)
  const addDocument = useStore((s) => s.addDocument)
  const toast = useStore((s) => s.toast)
  const drafts = useDrafts()
  const resume = useMemo(() => drafts.drafts.find((x) => x.id === params.get('brouillon')), [])
  const createdParam = params.get('bien')
  const [mode, setMode] = useState<'choix' | 'bail' | 'manuel'>(resume ? (resume.fromLease ? 'bail' : 'manuel') : createdParam ? 'manuel' : 'choix')
  const [scan, setScan] = useState<'drop' | 'read' | 'done'>(resume?.fromLease ? 'done' : 'drop')
  const [found, setFound] = useState(0)
  const [f, setF] = useState<OnbForm>(resume?.form ?? freshForm())
  const [draftId, setDraftId] = useState<string | undefined>(resume?.id)
  const [view, setView] = useState<View>(createdParam ? 'created' : resume?.step === 'mandat' ? 'mandat' : 'form')
  const [createdId, setCreatedId] = useState<string | null>(createdParam)
  const [readIdx, setReadIdx] = useState(0)

  const set = <K extends keyof OnbForm>(k: K, v: OnbForm[K]) => setF((x) => ({ ...x, [k]: v }))
  const setOwner = (i: number, p: Partial<OnbOwner>) => setF((x) => ({ ...x, owners: x.owners.map((o, j) => (j === i ? { ...o, ...p } : o)) }))
  const address = fullAddress(f)
  const monacoCity = /^\s*monaco\s*$/i.test(f.adrVille)
  const quartier = monacoCity ? quartierOf(address) : null
  const existing = useMemo(() => buildings.find((b) => address.length > 5 && norm(b.address) === norm(address)), [buildings, address])
  const lotsHere = lots.filter((l) => l.buildingId === existing?.id)
  const duplicate = existing && f.lot.trim() ? lotsHere.find((l) => norm(l.number) === norm(f.lot)) : undefined
  const suggested: Sector | null = (existing ? existing.built : f.built) < 1947 ? null : 'libre'
  const miss = createMissing(f, { monaco: !!quartier, needsName: !existing })
  const fromLease = mode === 'bail' && scan === 'done'

  const runScan = () => {
    setScan('read')
    setFound(0)
    for (let i = 1; i <= READ_FIELDS.length; i++) setTimeout(() => setFound(i), 500 + i * 230)
    setTimeout(() => {
      setScan('done')
      const [num, ...voie] = FROM_LEASE.address.split(' ')
      const o = owners.find((x) => x.id === FROM_LEASE.ownerId)
      setF({ ...freshForm(), typeBien: 'appartement', secteur: 'libre', adrNum: num, adrVoie: voie.join(' '), buildingName: FROM_LEASE.buildingName, built: FROM_LEASE.built, lot: FROM_LEASE.door, etage: String(FROM_LEASE.floor), owners: o ? [fromOwner(o)] : [newOwner()] })
    }, 500 + READ_FIELDS.length * 230 + 300)
  }

  /** Démo : remplit le formulaire avec un bien fictif complet (adresse à Monaco, propriétaire, mandat à créer). */
  const fillDemo = () => {
    const adr = { adrNum: '8', adrVoie: 'avenue Princesse Grace' }
    const b = buildings.find((x) => norm(x.address) === norm(fullAddress(adr)))
    const taken = new Set(lots.filter((l) => l.buildingId === b?.id).map((l) => norm(l.number)))
    const lot = ['4A', '4B', '5A', '5B', '6A', '6B', '7A', '7B'].find((n) => !taken.has(norm(n))) ?? `${(taken.size % 9) + 1}C`
    // Deux propriétaires fictifs : une personne et une société avec son représentant (fiche complète)
    const o = { ...newOwner(), ...DEMO_ID_PERSONNE[0], part: '60', email: 'giulia.rossi@exemple.com', tel: '+377 6 80 12 34 56', iban: 'MC58 1123 9000 0100 0000 0123 456', prof: 'Architecte' }
    const sci: OnbOwner = { ...newOwner(), type: 'societe', ...DEMO_ID_SOCIETE[0], part: '40', email: 'contact@mirabel-patrimoine.mc', tel: '+377 93 15 22 40' }
    setMode('manuel')
    setF({ ...freshForm(), typeBien: 'appartement', secteur: 'libre', adrCp: '98000', adrVille: 'Monaco', ...adr, buildingName: b ? '' : 'Le Larvotto Démo', built: 1988, lot, etage: lot.charAt(0), owners: [o, sci], mode: 'create', mandat: 'gestion', duree: '3', honoraires: '8' })
    toast({ title: 'Données de démonstration ajoutées', description: 'Bien fictif au Larvotto · vous pouvez tout modifier avant d’enregistrer' })
  }

  const later = () => {
    drafts.save({ id: draftId, step: view === 'mandat' ? 'mandat' : 'form', form: f, fromLease })
    toast({ title: 'Brouillon enregistré', description: 'Reprenez-le depuis Biens, à la même étape.' })
    nav('/biens')
  }

  const finalize = () => {
    if (miss.length || duplicate) return
    const imp = f.mode === 'import'
    // Chaque propriétaire a sa fiche LocMate (créée si besoin) qui porte son identité complète : source unique des deux parcours
    const ids = f.owners.map((o, i) => o.existingId ?? addOwner({ name: displayName(o) || ownerName(o), kind: o.type, email: o.email || undefined, phone: o.tel || undefined, address: addressOf(o) || undefined, rate: imp || i > 0 ? undefined : +f.honoraires }))
    f.owners.forEach((o, i) => saveIdentity(ids[i], o))
    const ownerId = ids[0]
    const coOwners: CoOwner[] = f.owners.map(({ existingId, more, email, tel, prof, iban, ...o }, i) => ({ ...o, ownerId: ids[i] }))
    const mandat: LotMandate = imp ? { type: f.mandat, source: 'pdf', debut: TODAY, fin: f.echeance, fichier: f.pdfName, statut: 'importe' } : { type: f.mandat, source: 'cree', duree: +f.duree, debut: TODAY, fin: mandatFin(f), honoraires: +f.honoraires, statut: 'envoye' }
    const floor = parseInt(f.etage, 10)
    const id = createProperty({
      sector: isHousing(f.typeBien) && f.secteur ? f.secteur : 'libre',
      kind: f.typeBien as SheetKind,
      address: existing?.address ?? address,
      quartier: existing?.quartier ?? quartier!,
      buildingId: existing?.id,
      buildingName: existing?.name ?? f.buildingName,
      built: f.built,
      number: f.lot,
      floor: isNaN(floor) ? undefined : floor,
      ownerId,
      sheet: { ...(fromLease ? FROM_LEASE_SHEET : {}), mandat, coOwners, mandateType: f.mandat === 'gestion' ? 'gestion_complete' : 'location_seule' },
      ...(fromLease ? { status: 'loue' as const, rooms: FROM_LEASE.rooms, surface: FROM_LEASE.surface, rent: FROM_LEASE.rent, charges: FROM_LEASE.charges } : {}),
    })
    const lot = useStore.getState().lots.find((l) => l.id === id)
    const b = useStore.getState().buildings.find((x) => x.id === lot?.buildingId)
    addDocument({ name: imp ? f.pdfName : `Mandat de ${f.mandat === 'gestion' ? 'gestion' : 'location'} · ${b?.name ?? address} ${lot?.number ?? ''}.pdf`, kind: 'Mandat', lotId: id, ownerId, date: TODAY, size: imp ? fsize(f.pdfSize) : '84 Ko', status: imp ? 'signe' : 'envoye' })
    if (draftId) drafts.remove(draftId)
    setDraftId(undefined)
    setCreatedId(id)
    setView('created')
    setParams({ bien: id }, { replace: true })
    window.scrollTo({ top: 0 })
  }
  const submit = () => {
    if (miss.length || duplicate) return
    if (f.mode === 'create') {
      setView('mandat')
      window.scrollTo({ top: 0 })
    } else finalize()
  }
  const newBien = () => {
    setF(freshForm())
    setDraftId(undefined)
    setCreatedId(null)
    setView('form')
    setParams({}, { replace: true })
    window.scrollTo({ top: 0 })
  }

  if (view === 'mandat') return <MandatReview f={f} onBack={() => setView('form')} onLater={later} onSend={finalize} />

  const showForm = mode === 'manuel' || scan === 'done' || view === 'created'

  return (
    <div className="luminous flex min-h-full flex-col">
      <header className="flex h-20 shrink-0 items-center gap-4 px-6 md:px-10">
        <div className="flex items-center gap-2.5">
          <Symbol size={32} beside />
          <Wordmark className="text-[17px]" />
        </div>
        <div className="hidden text-[13px] text-muted sm:block">
          Biens <span className="text-faint">›</span> <b className="text-ink">Nouveau bien sous gestion</b>
        </div>
        <div className="flex-1" />
        {view === 'form' && (
          <Button size="sm" variant="ghost" icon={<Sparkles size={14} />} onClick={fillDemo} data-testid="property-demo-fill">
            Remplir pour tester
          </Button>
        )}
        <button onClick={() => nav('/biens')} className="flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-white" aria-label="Fermer">
          <X size={19} />
        </button>
      </header>

      <div className={cn('mx-auto w-full flex-1 px-4 pt-6 pb-16 sm:px-6', showForm ? 'max-w-[1120px]' : 'max-w-[720px]')}>
        <AnimatePresence mode="wait">
          {!showForm && mode === 'choix' ? (
            <motion.div key="choix" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <div className="text-[14px] font-semibold text-brand">Nouveau bien</div>
              <h1 className="mt-2 text-[32px] leading-[1.1] font-extrabold tracking-[-0.035em] sm:text-[32px]">Comment voulez-vous l’ajouter ?</h1>
              <div className="mt-10 grid gap-4 md:grid-cols-2">
                <Choice icon={<FileText size={22} />} title="À partir du bail" sub="Déposez le bail en cours : LocMate lit le bien, le bailleur et les conditions, et remplit la fiche." badge="Le plus rapide" onClick={() => setMode('bail')} />
                <Choice icon={<PenLine size={22} />} title="Saisie manuelle" sub="Quatre informations suffisent pour créer la fiche. Vous la complétez ensuite, à votre rythme." onClick={() => setMode('manuel')} />
              </div>
              {drafts.drafts.length > 0 && (
                <button onClick={() => nav('/biens')} className="mt-6 flex w-full items-center gap-3 rounded-2xl border border-brand/30 bg-white/80 px-5 py-4 text-left" data-testid="resume-property-draft">
                  <PenLine size={17} className="text-brand" />
                  <span className="min-w-0 flex-1 text-[14px]">
                    <b>{drafts.drafts.length > 1 ? `${drafts.drafts.length} biens en cours de saisie` : 'Un bien en cours de saisie'}</b>
                    <span className="block text-[13px] text-muted">Reprenez-le depuis Biens, là où vous vous étiez arrêté.</span>
                  </span>
                </button>
              )}
            </motion.div>
          ) : !showForm ? (
            <motion.div key="scan" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <button onClick={() => (setMode('choix'), setScan('drop'))} className="mb-6 flex items-center gap-1.5 text-[14px] font-medium text-muted hover:text-ink">
                <ArrowLeft size={16} /> Retour
              </button>
              <h1 className="text-[32px] leading-[1.1] font-extrabold tracking-[-0.035em]">Déposez le bail en cours.</h1>
              <p className="mt-3 text-[15px] text-muted">PDF scanné ou numérique. Vous vérifierez tout avant de créer la fiche.</p>
              {scan === 'drop' ? (
                <button onClick={runScan} className="mt-8 flex w-full flex-col items-center rounded-[28px] border-2 border-dashed border-ice bg-white/70 py-14 hover:border-brand hover:bg-white">
                  <span className="btn-brand flex h-14 w-14 items-center justify-center rounded-2xl text-white">
                    <UploadCloud size={24} />
                  </span>
                  <span className="mt-4 text-[15px] font-semibold">Déposer le bail</span>
                  <span className="mt-1 text-[13px] text-muted">Démo : « Bail_Delacroix_Mimosas.pdf » sera utilisé</span>
                </button>
              ) : (
                <div className="mt-8 grid gap-6 md:grid-cols-[240px_1fr]">
                  <div className="relative h-[320px] overflow-hidden rounded-2xl bg-white p-5 shadow-[0_20px_50px_-24px_rgba(10,79,224,0.4)] ring-1 ring-line">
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
                    {READ_FIELDS.map((x, i) => (
                      <div key={x} className="flex items-center gap-3 text-[15px]">
                        {found > i ? <Check size={16} className="text-brand" strokeWidth={3} /> : <Spinner className="text-faint" />}
                        <span className={found > i ? 'text-ink' : 'text-faint'}>{x}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          ) : (
            <motion.div key={view} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="grid items-start gap-6 lg:grid-cols-[300px_1fr]">
              <SideBien view={view} f={f} createdId={createdId} />
              <main className="min-w-0">
                {view === 'created' && createdId ? (
                  <Created lotId={createdId} onNew={newBien} />
                ) : (
                  <FormView
                    f={f}
                    set={set}
                    setF={setF}
                    setOwner={setOwner}
                    miss={miss}
                    fromLease={fromLease}
                    quartier={quartier}
                    existing={existing ? { name: existing.name, lots: lotsHere.length } : null}
                    duplicate={duplicate ? { id: duplicate.id, label: `${existing!.name} · n° ${duplicate.number}` } : null}
                    suggested={suggested}
                    owners={owners}
                    readIdx={readIdx}
                    onRead={() => setReadIdx((n) => n + 1)}
                    onLater={later}
                    onSubmit={submit}
                    onOpenDuplicate={(id) => nav(`/biens/${id}?tab=fiche`)}
                  />
                )}
              </main>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

// ── Panneau latéral : étapes et avancement ─────────────────────────
function SideBien({ view, f, createdId }: { view: View; f: OnbForm; createdId: string | null }) {
  const lot = useStore((s) => s.lots.find((l) => l.id === createdId))
  const building = useStore((s) => s.buildings.find((b) => b.id === lot?.buildingId))
  const owner = useStore((s) => s.owners.find((o) => o.id === lot?.ownerId))
  const sheet = useSheet(createdId ?? undefined)
  const m = lot?.sheet?.mandat
  const fo = !!sheet?.res.ready
  const mc = m ? m.source === 'cree' : f.mode === 'create'
  const L: [string, boolean, string][] = [['Bien et mandat', view !== 'form', 'Bien créé']]
  if (mc) L.push(['Validation du mandat', !!lot, 'Mandat envoyé'])
  L.push(['Fiche du bien', fo, 'Fiche complète'])
  const n = L.length
  const cur = L.findIndex((x) => !x[1])
  const pct = Math.round((L.filter((x) => x[1]).length / n) * 100)
  const co = lot?.sheet?.coOwners
  const proprio = co && co.length ? ownersLabel(co) : owner?.name ?? '—'
  return (
    <aside className="card p-5 lg:sticky lg:top-6" data-testid="onb-side">
      <div className="text-[13px] font-medium text-muted">{dayLabel()}</div>
      <div className="mt-1 text-[22px] leading-tight font-extrabold tracking-[-0.02em]">Nouveau bien sous gestion.</div>
      <div className="mt-1 text-[13px] text-muted">
        Étape {Math.min(cur < 0 ? n : cur + 1, n)} sur {n} · {L[cur < 0 ? n - 1 : cur][0]}
      </div>
      <div className="mt-4 rounded-2xl bg-navy p-4 text-white">
        <div className="text-[12px] font-semibold tracking-wide text-white/60 uppercase">Bien en cours</div>
        {lot && building && m ? (
          <>
            <div className="mt-1 text-[16px] font-bold">
              {building.name} · lot {lot.number}
            </div>
            <div className="text-[13px] text-white/70">{lot.regime === 'libre' || lot.regime === 'protege' || lot.regime === 'loi887' ? SECT_LABEL[lot.regime] : 'Secteur à définir'}</div>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px]">
              <dt className="text-white/60">Propriétaire</dt>
              <dd className="min-w-0 truncate">{proprio}</dd>
              <dt className="text-white/60">Mandat</dt>
              <dd>
                {m.type === 'gestion' ? 'Gestion' : 'Location seule'}, jusqu’au {fmt(m.fin)}
              </dd>
            </dl>
          </>
        ) : (
          <>
            <div className="mt-1 text-[16px] font-bold">Nouveau bien</div>
            <div className="text-[13px] text-white/70">Type, secteur, adresse, propriétaire et mandat.</div>
          </>
        )}
        <div className="mt-4 flex items-center justify-between text-[12px] text-white/70">
          <span>Avancement</span>
          <b className="text-white">{pct} %</b>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/15">
          <i className="block h-full rounded-full bg-sky transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>
      <div className="mt-5 text-[12px] font-semibold tracking-wide text-muted uppercase">Étapes</div>
      <ol className="mt-2 space-y-1">
        {L.map(([t, done, lab], i) => (
          <li key={t} className={cn('flex items-center gap-3 rounded-xl px-2 py-2', i === cur && 'bg-frost')} aria-current={i === cur ? 'step' : undefined}>
            <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-full', done ? 'bg-ok text-white' : i === cur ? 'border-2 border-brand bg-white' : 'border border-line-strong bg-white')}>{done && <Check size={12} strokeWidth={3} />}</span>
            <span className="min-w-0 flex-1 text-[14px] font-semibold">{t}</span>
            {done ? <span className="text-[12px] text-ok">{lab}</span> : i === cur ? <span className="text-[12px] text-brand">En cours</span> : null}
          </li>
        ))}
      </ol>
    </aside>
  )
}

// ── 1. Le formulaire ───────────────────────────────────────────────
function FormView(p: {
  f: OnbForm
  set: <K extends keyof OnbForm>(k: K, v: OnbForm[K]) => void
  setF: (fn: (x: OnbForm) => OnbForm) => void
  setOwner: (i: number, o: Partial<OnbOwner>) => void
  miss: string[]
  fromLease: boolean
  quartier: Quartier | null
  existing: { name: string; lots: number } | null
  duplicate: { id: string; label: string } | null
  suggested: Sector | null
  owners: Owner[]
  readIdx: number
  onRead: () => void
  onLater: () => void
  onSubmit: () => void
  onOpenDuplicate: (id: string) => void
}) {
  const { f, set, setF, miss } = p
  const hs = isHousing(f.typeBien)
  const parts = partsInfo(f.owners)
  const blocked = miss.length > 0 || !!p.duplicate
  return (
    <div data-testid="new-property-form">
      <div className="text-[13px] font-semibold text-brand">Nouveau bien · l’essentiel</div>
      <h1 className="mt-1 text-[32px] leading-[1.1] font-extrabold tracking-[-0.035em]">Quatre informations, et la fiche est créée.</h1>
      <p className="mt-2 text-[14px] text-muted">Le reste se complète dans la fiche, à votre rythme.</p>
      {p.fromLease && (
        <p className="mt-4 flex items-center gap-3 rounded-2xl bg-frost px-4 py-3 text-[14px] text-electric">
          <Mate width={48} mood="clin" /> Lu dans le bail : vérifiez ci-dessous. La composition, l’état, les conditions financières et l’indexation seront ajoutés à la fiche.
        </p>
      )}

      <div className="card mt-6 p-5" data-testid="essential-card">
        <Section n={1} title="Type de bien" first>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Type de bien">
            {(Object.keys(SHEET_KIND_LABEL) as SheetKind[]).map((k) => (
              <Pick key={k} on={f.typeBien === k} onClick={() => set('typeBien', k)}>
                {SHEET_KIND_LABEL[k]}
              </Pick>
            ))}
          </div>
        </Section>

        <Section n={2} title="Secteur">
          {!hs && <p className="mb-2 text-[13px] text-muted">Le secteur ne s’applique qu’aux appartements, studios et villas.</p>}
          <div className={cn('grid gap-2 sm:grid-cols-3', !hs && 'pointer-events-none opacity-40')} data-testid="sector-choices">
            {SECT_CHOICES.map(([k, t, d]) => (
              <button key={k} disabled={!hs} aria-pressed={hs && f.secteur === k} onClick={() => set('secteur', k)} className={cn('rounded-xl border bg-white px-3 py-2.5 text-left transition-all', hs && f.secteur === k ? 'border-brand shadow-[0_0_0_3px_rgba(31,107,255,0.12)]' : 'border-[#dfe4ee] hover:border-[#c3d6fb]')}>
                <div className="text-[14px] font-bold">{t}</div>
                <div className="truncate text-[12px] text-muted">{d}</div>
                {k === 'libre' && p.suggested === 'libre' && <div className="mt-1.5 text-[12px] font-semibold text-brand">Suggéré · immeuble récent</div>}
              </button>
            ))}
          </div>
        </Section>

        <Section n={3} title="Adresse et immeuble">
          <AddressInputs o={f} onChange={(x) => setF((y) => ({ ...y, ...x }))} idp="form" />
          <datalist id="streets">
            {STREETS.map(([st]) => (
              <option key={st} value={st} />
            ))}
          </datalist>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px]">
            {p.quartier ? <Status tone="brand">{p.quartier} · MC 98000 Monaco</Status> : f.adrVoie.trim().length > 3 && <Status tone="warn">Adresse hors de Monaco ou non reconnue</Status>}
            {p.existing && (
              <span className="flex items-center gap-1.5 text-ok" data-testid="building-known">
                <Building2 size={14} /> {p.existing.name} · {p.existing.lots} lots déjà gérés · informations de l’immeuble reprises
              </span>
            )}
          </div>
          {p.quartier && !p.existing && (
            <div className="mt-3 grid grid-cols-[1fr_120px] gap-3">
              <L t="Nom de l’immeuble">
                <Input value={f.buildingName} onChange={(e) => set('buildingName', e.target.value)} placeholder="Ex. Le Belvédère" aria-label="Nom de l’immeuble" />
              </L>
              <L t="Construit en">
                <Input type="number" value={f.built} onChange={(e) => set('built', +e.target.value)} />
              </L>
            </div>
          )}
          <div className="mt-3 grid grid-cols-2 gap-3">
            <L t="N° de l’appartement (porte)">
              <Input value={f.lot} onChange={(e) => set('lot', e.target.value.toUpperCase())} placeholder="Ex. 3B" aria-label="Numéro de l’appartement" />
            </L>
            <L t="Étage">
              <Input value={f.etage} onChange={(e) => set('etage', e.target.value)} placeholder="Ex. 3" aria-label="Étage" />
            </L>
          </div>
          {p.duplicate && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-crit-bg px-4 py-3 text-[14px]" data-testid="duplicate-lot">
              <span>
                <b className="text-crit">Ce bien existe déjà :</b> {p.duplicate.label}.
              </span>
              <Button size="sm" onClick={() => p.onOpenDuplicate(p.duplicate!.id)}>
                Ouvrir la fiche existante
              </Button>
            </div>
          )}
        </Section>

        <Section n={4} title={f.owners.length > 1 ? 'Propriétaires' : 'Propriétaire'}>
          <div className="space-y-3">
            {f.owners.map((o, i) => (
              <OwnerCard
                key={i}
                o={o}
                i={i}
                n={f.owners.length}
                owners={p.owners}
                onChange={(x) => p.setOwner(i, x)}
                onDel={() => setF((y) => ({ ...y, owners: y.owners.length > 1 ? splitParts(y.owners.filter((_, j) => j !== i)) : [newOwner()] }))}
                onRead={() => {
                  const l = o.type === 'societe' ? DEMO_ID_SOCIETE : DEMO_ID_PERSONNE
                  p.setOwner(i, { ...l[(i + p.readIdx) % l.length], existingId: undefined })
                  p.onRead()
                }}
                onPick={(id) => {
                  const x = p.owners.find((y) => y.id === id)
                  p.setOwner(i, x ? { ...fromOwner(x), part: o.part, more: o.more } : { ...newOwner(), part: o.part })
                }}
              />
            ))}
          </div>
          {!parts.ok ? (
            <div className="mt-3 rounded-2xl bg-crit-bg px-4 py-3 text-[14px] text-crit" role="alert">
              {parts.msg}
            </div>
          ) : (
            f.owners.length > 1 && <p className="mt-2 text-[13px] text-muted">Total des parts : 100 %</p>
          )}
          <button onClick={() => setF((y) => ({ ...y, owners: splitParts([...y.owners, newOwner()]) }))} className="mt-3 flex h-10 items-center gap-2 rounded-xl border border-dashed border-line-strong px-4 text-[14px] font-semibold text-ink hover:border-brand hover:text-brand" data-testid="owner-add">
            <Plus size={16} /> Ajouter un propriétaire
          </button>
        </Section>
      </div>

      <div className="card mt-4 p-5" data-testid="mandate-card">
        <div className="text-[15px] font-semibold text-ink">Le mandat</div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <ModeChoice on={f.mode === 'import'} onClick={() => set('mode', 'import')} title="Importer un mandat existant" sub="Le mandat est déjà signé : déposez son PDF." />
          <ModeChoice on={f.mode === 'create'} onClick={() => set('mode', 'create')} title="Créer le mandat" sub="Le mandat est établi dans LocMate." />
        </div>
        {f.mode && (
          <div className="mt-4">
            <span className="mb-1.5 block text-[13px] font-medium text-muted">Type de mandat</span>
            <div className="flex gap-2" role="group" aria-label="Type de mandat">
              <Pick on={f.mandat === 'gestion'} onClick={() => set('mandat', 'gestion')}>
                Gestion
              </Pick>
              <Pick on={f.mandat === 'location'} onClick={() => set('mandat', 'location')}>
                Location seule
              </Pick>
            </div>
          </div>
        )}
        {f.mode === 'import' && (
          <div className="mt-4">
            <label className={cn('flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-dashed px-4 py-4', f.pdfName ? 'border-brand/40 bg-frost/50' : 'border-ice bg-white/70 hover:border-brand')}>
              <input
                type="file"
                accept=".pdf,application/pdf"
                className="sr-only"
                aria-label="Choisir le PDF du mandat"
                data-testid="mandate-pdf"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (!file) return
                  if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') setF((x) => ({ ...x, pdfName: file.name, pdfSize: file.size, pdfErr: '', echeance: lireFin(file.name) }))
                  else setF((x) => ({ ...x, pdfName: '', pdfSize: 0, echeance: '', pdfErr: 'Le fichier doit être un PDF.' }))
                }}
              />
              <UploadCloud size={20} className="shrink-0 text-brand" />
              <span className="min-w-0">
                <b className="block truncate text-[14px]">{f.pdfName || 'Choisir le PDF du mandat'}</b>
                <small className="text-[12.5px] text-muted">{f.pdfName ? fsize(f.pdfSize) + ' · cliquez pour remplacer' : 'Fichier PDF'}</small>
              </span>
            </label>
            {f.pdfErr && <div className="mt-2 rounded-2xl bg-crit-bg px-4 py-3 text-[14px] text-crit">{f.pdfErr}</div>}
            {f.pdfName &&
              (isValid(f.echeance) ? (
                <Res tone="ok" t="Mandat en cours de validité" d={`Échéance le ${fmt(f.echeance)} · fin de validité lue dans le PDF · lecture automatique simulée (démo)`} pill="Valide" />
              ) : (
                <>
                  <Res tone="crit" t="Mandat expiré" d={`Échu le ${fmt(f.echeance)} · fin de validité lue dans le PDF · lecture automatique simulée (démo)`} pill="Expiré" />
                  <div className="mt-2 rounded-2xl bg-crit-bg px-4 py-3 text-[14px] text-crit" role="alert">
                    Ce mandat n’est plus valide. Importez un mandat en cours de validité ou créez-en un nouveau.
                  </div>
                </>
              ))}
          </div>
        )}
        {f.mode === 'create' && (
          <>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <L t="Durée du mandat">
                <Input type="number" min={0} step="any" inputMode="decimal" value={f.duree} onChange={(e) => set('duree', e.target.value)} placeholder="Ex. 3" suffix="ans" aria-label="Durée du mandat" />
              </L>
              <L t="Honoraires">
                <Input type="number" min={0} step="any" inputMode="decimal" value={f.honoraires} onChange={(e) => set('honoraires', e.target.value)} suffix="%" aria-label="Honoraires" />
              </L>
            </div>
            {+f.duree > 0 && <Res tone="ok" t="Mandat en cours de validité" d={`Valable jusqu’au ${fmt(mandatFin(f))}`} pill="Valide" />}
          </>
        )}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button onClick={p.onLater} data-testid="later-create">
          Revenir plus tard
        </Button>
        <span className="min-w-0 flex-1 text-[13px] text-muted" data-testid="create-missing">
          {miss.length ? (
            <>
              Pour enregistrer : <b className="text-ink">{miss.join(', ')}</b>
            </>
          ) : (
            'Tout est renseigné.'
          )}
        </span>
        <Button variant="brand" size="lg" disabled={blocked} onClick={p.onSubmit} data-testid="create-save">
          {f.mode === 'import' ? 'Enregistrer le bien et le mandat' : 'Créer la gestion'}
        </Button>
      </div>
    </div>
  )
}

function AddressInputs({ o, onChange, idp }: { o: Pick<OnbOwner, 'adrNum' | 'adrVoie' | 'adrCp' | 'adrVille'>; onChange: (p: Partial<OnbOwner>) => void; idp: string }) {
  const monaco = /^\s*monaco\s*$/i.test(o.adrVille || '')
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-[88px_1fr] gap-2">
        <Input value={o.adrNum} maxLength={8} onChange={(e) => onChange({ adrNum: e.target.value })} placeholder="N°" aria-label="Numéro" id={`${idp}-adrNum`} />
        <Input value={o.adrVoie} onChange={(e) => onChange({ adrVoie: e.target.value })} placeholder="Voie (choisir ou saisir)" aria-label="Voie" list={monaco ? 'streets' : undefined} autoComplete="off" id={`${idp}-adrVoie`} />
      </div>
      <div className="grid grid-cols-[120px_1fr] gap-2">
        <Input value={o.adrCp} maxLength={10} onChange={(e) => onChange({ adrCp: e.target.value })} placeholder="Code postal" aria-label="Code postal" />
        <Input value={o.adrVille} onChange={(e) => onChange({ adrVille: e.target.value })} placeholder="Ville" aria-label="Ville" />
      </div>
    </div>
  )
}

/** Liste des nationalités (les plus fréquentes d'abord), partagée par toutes les fiches de personne. */
export function NatSelect({ value, onChange, label = 'Nationalité' }: { value: string; onChange: (v: string) => void; label?: string }) {
  const rest = [...NAT_ALL.filter((x) => !NAT_TOP.includes(x))].sort((a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' }))
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
      <option value="">Choisir une nationalité</option>
      <optgroup label="Les plus fréquentes">
        {NAT_TOP.map((x) => (
          <option key={x} value={x}>
            {cap(x)}
          </option>
        ))}
      </optgroup>
      <optgroup label="Toutes les autres">
        {rest.map((x) => (
          <option key={x} value={x}>
            {cap(x)}
          </option>
        ))}
      </optgroup>
    </Select>
  )
}

/**
 * Fiche d'une partie, la même partout : propriétaire (Nouveau bien sous gestion, fiche du bien), bailleur (engagement, bail)
 * et candidat locataire ou preneur. Personne : Civilité, Nom, Prénom, Né(e) le, Lieu de naissance, Nationalité, Adresse.
 * Société : Dénomination, Forme, N° RCI, Siège, puis « Représentée par » qui ouvre la fiche complète du représentant.
 */
export function OwnerCard({ o, i, n, owners, onChange, onDel, onRead, onPick, kind = 'own', title, showPart }: { o: OnbOwner; i: number; n: number; owners?: Owner[]; onChange: (p: Partial<OnbOwner>) => void; onDel?: () => void; onRead?: () => void; onPick?: (id: string) => void; kind?: 'own' | 'cand' | 'bailleur'; title?: string; showPart?: boolean }) {
  const own = kind === 'own'
  const cand = kind === 'cand'
  const soc = o.type === 'societe'
  const rep = o.rep ?? newRep()
  const [repOpen, setRepOpen] = useState(!repName(o.rep))
  const tid = own ? 'owner' : cand ? 'cand' : 'bailleur'
  const fld = (k: keyof OnbOwner, label: string, x: { ph?: string; type?: string; full?: boolean } = {}) => (
    <L t={label} className={x.full ? 'sm:col-span-2' : ''}>
      <Input type={x.type ?? 'text'} value={String(o[k] ?? '')} onChange={(e) => onChange({ [k]: e.target.value } as Partial<OnbOwner>)} placeholder={x.ph} aria-label={label} />
    </L>
  )
  const setRep = (p: Partial<Rep>) => {
    const r = { ...rep, ...p }
    onChange({ rep: r, repNom: repName(r), repQualite: r.qualite })
  }
  const repFld = (k: keyof Rep, label: string, x: { ph?: string; type?: string } = {}) => (
    <L t={label}>
      <Input type={x.type ?? 'text'} value={rep[k]} onChange={(e) => setRep({ [k]: e.target.value } as Partial<Rep>)} placeholder={x.ph} aria-label={`Représentant · ${label}`} />
    </L>
  )
  const civ = (v: OnbOwner['civ'], set: (c: 'Madame' | 'Monsieur') => void, aria: string) => (
    <div className="flex gap-2" role="group" aria-label={aria}>
      {(['Madame', 'Monsieur'] as const).map((c) => (
        <Pick key={c} on={v === c} onClick={() => set(c)}>
          {c}
        </Pick>
      ))}
    </div>
  )
  const label = title ?? (own ? (n > 1 ? `Propriétaire ${i + 1}` : 'Le propriétaire') : cand ? (n > 1 ? `Candidat locataire ${i + 1}` : 'Le candidat locataire') : n > 1 ? `Bailleur ${i + 1}` : 'Le bailleur')
  return (
    <div className="rounded-2xl border border-[#e6eaf2] bg-white p-4" data-testid={`${tid}-${i}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[14px] font-bold">{label}</span>
        <span className="flex-1" />
        {n > 1 && onDel && (
          <button onClick={onDel} className="text-[13px] font-semibold text-muted hover:text-crit">
            Retirer
          </button>
        )}
        <div className="flex rounded-xl bg-mist p-0.5" role="group" aria-label={`Type · ${label}`}>
          {(['personne', 'societe'] as const).map((k) => (
            <button key={k} aria-pressed={o.type === k} onClick={() => onChange({ type: k, ...(k === 'societe' && !o.rep ? { rep: newRep() } : {}) })} className={cn('h-8 rounded-[10px] px-3 text-[13px] font-semibold', o.type === k ? 'bg-white text-ink shadow-sm' : 'text-muted')}>
              {k === 'personne' ? 'Personne' : 'Société'}
            </button>
          ))}
        </div>
      </div>

      {(onRead || (own && owners && onPick)) && (
        <div className={cn('mt-3 grid gap-2', own && owners && onPick && 'sm:grid-cols-[1fr_auto]')}>
          {own && owners && onPick && (
            <Select value={o.existingId ?? ''} onChange={(e) => onPick(e.target.value)} aria-label="Propriétaire déjà dans LocMate" data-testid={`owner-pick-${i}`}>
              <option value="">Nouveau propriétaire (fiche créée)</option>
              {owners.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name} · déjà dans LocMate
                </option>
              ))}
            </Select>
          )}
          {onRead && (
            <button onClick={onRead} className="flex items-center gap-3 rounded-xl border border-[#dfe4ee] bg-white px-3 py-1.5 text-left hover:border-brand" data-testid={`${tid}-read-${i}`}>
              <Mate width={46} mood="regarde" />
              <span>
                <b className="block text-[13px]">{soc ? 'Lire un extrait d’immatriculation' : 'Lire une pièce d’identité'}</b>
                <small className="text-[12px] text-muted">Démo : {soc ? 'un extrait fictif remplit la société' : 'une pièce fictive remplit l’identité'}, vous vérifiez</small>
              </span>
            </button>
          )}
        </div>
      )}

      {soc ? (
        <>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {fld('denom', 'Dénomination sociale', { full: true })}
            {fld('forme', 'Forme juridique', { ph: 'Ex. SCI' })}
            {fld('rci', 'N° RCI', { ph: 'Ex. 19 S 07312' })}
            {fld('siege', 'Siège social', { ph: 'Ex. 9 avenue Princesse Grace, 98000 Monaco', full: true })}
          </div>
          <div className="mt-3 rounded-2xl border border-line bg-mist/50" data-testid={`${tid}-rep-${i}`}>
            <button onClick={() => setRepOpen(!repOpen)} aria-expanded={repOpen} className="flex w-full items-center gap-2 px-4 py-3 text-left">
              <span className="text-[13px] font-medium text-muted">Représentée par</span>
              <b className="min-w-0 flex-1 truncate text-[14px]">{repName(o.rep) || <span className="font-semibold text-warn">à renseigner</span>}</b>
              <ChevronDown size={15} className={cn('shrink-0 text-muted transition', repOpen && 'rotate-180')} />
            </button>
            {repOpen && (
              <div className="border-t border-line px-4 pt-3 pb-4">
                <div className="flex items-center gap-2">
                  <Status tone="neutral">Personne</Status>
                  {civ(rep.civ, (c) => setRep({ civ: c }), 'Civilité du représentant')}
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {repFld('nom', 'Nom')}
                  {repFld('prenom', 'Prénom')}
                  {repFld('ne', 'Né(e) le', { type: 'date' })}
                  {repFld('lieu', 'Lieu de naissance', { ph: 'Ville de naissance' })}
                  <L t="Nationalité">
                    <NatSelect value={rep.nat} onChange={(v) => setRep({ nat: v })} label="Représentant · Nationalité" />
                  </L>
                  {repFld('qualite', 'Qualité', { ph: 'Ex. gérant' })}
                </div>
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="mt-3">{civ(o.civ, (c) => onChange({ civ: c }), 'Civilité')}</div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {fld('nom', 'Nom')}
            {fld('prenom', 'Prénom')}
            {fld('ne', 'Né(e) le', { type: 'date' })}
            {fld('lieu', 'Lieu de naissance', { ph: 'Ville de naissance' })}
            <L t="Nationalité" className="sm:col-span-2">
              <NatSelect value={o.nat} onChange={(v) => onChange({ nat: v })} />
            </L>
            <div className="sm:col-span-2">
              <span className="mb-1.5 block text-[13px] font-medium text-muted">Adresse</span>
              <AddressInputs o={o} onChange={onChange} idp={`${tid}-${i}`} />
              <p className="mt-1 text-[12px] text-muted">Exemple : 18 Rue de la République, 69002 Lyon</p>
            </div>
          </div>
        </>
      )}
      {(own || showPart) && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <L t="Pourcentage de part dans le bien">
            <Input type="number" min={0} step="any" inputMode="decimal" value={o.part} onChange={(e) => onChange({ part: e.target.value })} suffix="%" aria-label="Pourcentage de part dans le bien" />
          </L>
        </div>
      )}
      <button onClick={() => onChange({ more: !o.more })} aria-expanded={o.more} className="mt-3 flex items-center gap-1.5 text-[13px] font-semibold text-muted hover:text-ink">
        Autres informations (hors contrat) <ChevronDown size={15} className={cn('transition', o.more && 'rotate-180')} />
      </button>
      {o.more && (
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          {fld('email', 'E-mail', { type: 'email' })}
          {fld('tel', 'Téléphone', { type: 'tel' })}
          {!soc && fld('prof', 'Profession', { full: true })}
          {fld('iban', cand ? 'IBAN pour le prélèvement du loyer' : 'IBAN pour le reversement des loyers', { full: true })}
        </div>
      )}
    </div>
  )
}

// ── 2. Vérifiez le mandat ──────────────────────────────────────────
function MandatReview({ f, onBack, onLater, onSend }: { f: OnbForm; onBack: () => void; onLater: () => void; onSend: () => void }) {
  const [big, setBig] = useState(false)
  const ges = f.mandat === 'gestion'
  const hs = isHousing(f.typeBien)
  const adr = (fullAddress(f) + ', ' + f.adrCp.trim() + ' ' + f.adrVille.trim()).trim()
  const row = (l: string, v: ReactNode) => (
    <div className="flex justify-between gap-4 border-t border-[#f1f3f8] py-2 text-[14px] first:border-0">
      <span className="text-muted">{l}</span>
      <span className="text-right font-semibold">{v}</span>
    </div>
  )
  const card = (t: string, rows: ReactNode) => (
    <div className="card p-4">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[13px] font-bold tracking-wide text-muted uppercase">{t}</span>
        <button onClick={onBack} className="text-[13px] font-semibold text-brand">
          Modifier
        </button>
      </div>
      {rows}
    </div>
  )
  return (
    <div className="luminous flex min-h-full flex-col" data-testid="mandat-review">
      <header className="flex h-20 shrink-0 items-center gap-4 px-6 md:px-10">
        <div className="flex items-center gap-2.5">
          <Symbol size={32} beside />
          <Wordmark className="text-[17px]" />
        </div>
        <div className="mx-auto flex gap-1.5" aria-label="Avancement">
          <i className="h-1.5 w-10 rounded-full bg-ok" />
          <i className="h-1.5 w-10 rounded-full bg-brand" />
          <i className="h-1.5 w-10 rounded-full bg-line" />
        </div>
        <span className="hidden text-[13px] font-medium text-muted sm:block">Étape 2 sur 3</span>
        <button onClick={onBack} className="flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-white" aria-label="Retour au formulaire">
          <X size={19} />
        </button>
      </header>
      <div className="mx-auto grid w-full max-w-[1240px] flex-1 items-start gap-6 px-4 pb-16 sm:px-6 lg:grid-cols-[minmax(0,440px)_1fr]">
        <section className="space-y-3">
          <div className="text-[13px] font-semibold text-brand">Nouveau bien sous gestion · Validation du mandat</div>
          <h1 className="text-[32px] leading-[1.1] font-extrabold tracking-[-0.035em]">Vérifiez le mandat</h1>
          <p className="text-[14px] text-muted">Le mandat est prérempli avec les informations saisies. Contrôlez-le à droite, puis envoyez-le à la signature.</p>
          {card(
            'Le bien',
            <>
              {row('Type', f.typeBien ? SHEET_KIND_LABEL[f.typeBien] : '—')}
              {row('Adresse', adr)}
              {f.lot.trim() && row('Appartement (porte)', f.lot.trim())}
              {f.etage.trim() && row('Étage', f.etage.trim())}
              {hs && f.secteur && row('Secteur', cap(SECT_LABEL[f.secteur].replace('Secteur ', '')))}
            </>,
          )}
          {card(
            f.owners.length > 1 ? 'Les propriétaires' : 'Le propriétaire',
            <>
              {row('Mandant', ownersLabel(f.owners))}
              {f.owners.length > 1 && row('Parts', f.owners.map((o) => fmtPct(parseFloat(o.part)) + ' %').join(' / '))}
            </>,
          )}
          {f.owners.map((o, i) => card(f.owners.length > 1 ? `Propriétaire ${i + 1}` : 'Identité du propriétaire', <div data-testid={`mandat-owner-${i}`}>{partyRows(o, fmt).map(([k, v], j) => <div key={j}>{row(k, v || '—')}</div>)}</div>))}
          {card(
            'Le mandat',
            <>
              {row('Type', ges ? 'Mandat de gestion' : 'Mandat de location seule')}
              {row('Durée', `${f.duree} an(s)`)}
              {row('Début', fmt(TODAY))}
              {row('Fin', fmt(mandatFin(f)))}
              {row('Honoraires', `${f.honoraires} %`)}
            </>,
          )}
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <Button variant="ghost" onClick={onBack}>
              ← Modifier
            </Button>
            <Button onClick={onLater} data-testid="later-mandat">
              Revenir plus tard
            </Button>
            <span className="flex-1" />
            <Button variant="brand" size="lg" onClick={onSend} data-testid="mandat-send">
              Envoyer le mandat à la signature ✉
            </Button>
          </div>
        </section>
        <aside className="card overflow-hidden lg:sticky lg:top-4">
          <div className="flex items-center justify-between border-b border-[#eef1f6] px-5 py-3">
            <span className="text-[13px] font-bold tracking-wide text-muted uppercase">Mandat prérempli</span>
            <button onClick={() => setBig(true)} className="text-[13px] font-semibold text-brand">
              ↗ Agrandir
            </button>
          </div>
          <div className="max-h-[72vh] overflow-auto bg-mist p-4">
            <MandatDoc f={f} />
          </div>
        </aside>
      </div>
      {big && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/50 p-4" onClick={() => setBig(false)}>
          <div className="flex max-h-[94vh] w-full max-w-[860px] flex-col" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setBig(false)} className="mb-2.5 self-end rounded-full bg-white px-4 py-2 text-[13.5px] font-semibold">
              Réduire ×
            </button>
            <div className="overflow-auto rounded-2xl">
              <MandatDoc f={f} />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/** Le mandat prérempli : le texte vient de contracts/mandat/template.ts (rédaction provisoire, à remplacer). */
function MandatDoc({ f }: { f: OnbForm }) {
  const agency = useStore((s) => s.agency)
  const k = f.mandat
  const hs = isHousing(f.typeBien)
  const adr = (fullAddress(f) + (f.adrCp.trim() || f.adrVille.trim() ? ', ' + f.adrCp.trim() + ' ' + f.adrVille.trim() : '')).trim()
  const comp = [f.lot.trim() && `lot ${f.lot.trim()}`, f.etage.trim() && `étage ${f.etage.trim()}`, hs && f.secteur && `relevant du ${SECT_LABEL[f.secteur].toLowerCase()}`].filter(Boolean).join(', ')
  const vars: Record<string, string> = {
    objet: OBJETS[k],
    bien: f.typeBien ? SHEET_KIND_LABEL[f.typeBien].toLowerCase() : '',
    adresse: adr,
    complement: comp ? ', ' + comp : '',
    duree: +f.duree > 0 ? `${f.duree} an(s)` : '',
    debut: fmt(TODAY),
    fin: +f.duree > 0 ? fmt(mandatFin(f)) : '',
    honoraires: String(f.honoraires).trim() !== '' ? `${f.honoraires} %` : '',
    baseHonoraires: BASES[k],
    libelleHonoraires: LIBELLES_HONORAIRES[k],
    agence: agency.name,
    agenceAdresse: agency.address,
    agenceRci: agency.rci,
    agenceGerant: agency.manager ?? '',
  }
  const Txt = ({ s }: { s: string }) => (
    <>
      {fill(s, vars).map((x, i) => (x.empty ? <span key={i} className="rounded bg-warn-bg px-1 text-warn italic">{x.t}</span> : x.v ? <b key={i}>{x.t}</b> : <span key={i}>{x.t}</span>))}
    </>
  )
  const Sec = ({ t }: { t: string }) => (
    <div className="mt-6">
      <div className="text-[12px] font-bold tracking-[0.12em] text-navy uppercase">{t}</div>
      <div className="mt-1.5 h-px bg-[#d9dfeb]" />
    </div>
  )
  return (
    <div className="mx-auto max-w-[680px] rounded-xl bg-white px-8 py-9 font-[Georgia,serif] text-[14.5px] leading-relaxed text-ink shadow-[0_10px_30px_-18px_rgba(10,30,80,0.35)]" data-testid="mandat-doc">
      <div className="flex items-center gap-3">
        {agency.logo ? <img src={agency.logo} alt={agency.name} className="h-12 w-auto" /> : null}
        <span className="text-[19px] font-bold text-navy">{agency.name}</span>
      </div>
      <h3 className="mt-6 text-center text-[20px] font-bold tracking-[0.06em]">{MANDAT_TITRES[k]}</h3>
      <hr className="my-4 border-[#d9dfeb]" />
      <div className="text-[12px] font-bold tracking-[0.12em] uppercase">{MANDAT_PARTIES.intro}</div>
      <div className="mt-2 space-y-2">
        {f.owners.map((o, i) => (
          <Party key={i} o={o} />
        ))}
      </div>
      <div className="mt-2 italic">{MANDAT_PARTIES.mandant}</div>
      <div className="mt-3">{MANDAT_PARTIES.et}</div>
      <div className="mt-2">
        <Txt s={MANDAT_PARTIES.agence} />
      </div>
      <div className="mt-2 italic">{MANDAT_PARTIES.mandataire}</div>
      {MANDAT_ARTICLES.map((a) => (
        <div key={a.titre}>
          <Sec t={a.titre} />
          <p className="mt-2 text-justify">
            <Txt s={a.texte} />
          </p>
        </div>
      ))}
      <Sec t={MANDAT_SIGNATURES.titre} />
      <div className="mt-4 grid grid-cols-2 gap-6">
        <div>
          {MANDAT_SIGNATURES.mandant}
          <br />
          <small className="text-muted">{ownersLabel(f.owners)}</small>
        </div>
        <div>
          {MANDAT_SIGNATURES.mandataire}
          <br />
          <small className="text-muted">{agency.name}</small>
        </div>
      </div>
    </div>
  )
}
function Party({ o }: { o: OnbOwner }) {
  const ph = <span className="rounded bg-warn-bg px-1 text-warn italic">à compléter</span>
  const V = (x: string, bold = true) => (x.trim() ? bold ? <b>{x.trim()}</b> : x.trim() : ph)
  if (o.type === 'societe')
    return (
      <div>
        {V(o.denom)}
        {o.forme.trim() ? ', ' + o.forme.trim() : ''}, immatriculée au RCI sous le numéro {V(o.rci)}
        <br />
        Dont le siège est {V(o.siege, false)}, représentée par {V(repName(o.rep) || o.repNom)}
        {o.rep ? (
          <>
            , {o.rep.civ === 'Madame' ? 'née' : 'né'} le {o.rep.ne ? <b>{fmtLong(o.rep.ne)}</b> : ph}, à {V(o.rep.lieu)}, de nationalité {V(o.rep.nat)}
          </>
        ) : null}
        {(o.rep?.qualite ?? o.repQualite).trim() ? ', ' + (o.rep?.qualite ?? o.repQualite).trim() : ''}
      </div>
    )
  const nm = ownerName(o)
  const civ = o.civ === 'Madame' ? 'Mme' : o.civ === 'Monsieur' ? 'M.' : ''
  const adr = [`${o.adrNum} ${o.adrVoie}`.trim(), [o.adrCp, o.adrVille].filter((x) => x.trim()).join(' ')].filter(Boolean).join(', ')
  return (
    <div>
      {nm ? <b>{(civ ? civ + ' ' : '') + nm}</b> : ph}, {o.civ === 'Madame' ? 'née' : 'né'} le {o.ne ? <b>{fmtLong(o.ne)}</b> : ph}, à {V(o.lieu)}, de nationalité {V(o.nat)}
      <br />
      Demeurant {adr && o.adrVoie.trim() ? <b>{adr}</b> : ph}
    </div>
  )
}

// ── 3. Bien et mandat enregistrés ──────────────────────────────────
function Created({ lotId, onNew }: { lotId: string; onNew: () => void }) {
  const nav = useNavigate()
  const lot = useStore((s) => s.lots.find((l) => l.id === lotId))
  const building = useStore((s) => s.buildings.find((b) => b.id === lot?.buildingId))
  const owner = useStore((s) => s.owners.find((o) => o.id === lot?.ownerId))
  const sheet = useSheet(lotId)
  const [gate, setGate] = useState(false)
  if (!lot || !building)
    return (
      <div className="card p-6 text-[15px]">
        Ce bien n’existe plus dans cette session de démonstration.{' '}
        <button onClick={onNew} className="font-semibold text-brand">
          Créer un autre bien
        </button>
      </div>
    )
  const m = lot.sheet?.mandat
  const co = lot.sheet?.coOwners ?? []
  const ok = m ? isValid(m.fin) : true
  const ficheOk = !!sheet?.res.ready
  const proprio = co.length ? ownersLabel(co) : owner?.name ?? '—'
  const kind = m ? (m.type === 'gestion' ? 'Mandat de gestion ' : 'Mandat de location seule ') + (m.source === 'pdf' ? 'importé' : 'créé') : 'Mandat'
  const stepLabel = m?.source === 'cree' ? '3 sur 3' : '2 sur 2'
  const launch = () => {
    if (!ficheOk) return setGate(true)
    nav(`/parcours-locatif?lot=${lotId}`)
  }
  return (
    <div data-testid="bien-created">
      <div className="text-[13px] font-semibold text-brand">Nouveau bien sous gestion · Étape {stepLabel} · Fiche du bien</div>
      <h1 className="mt-1 text-[32px] leading-[1.1] font-extrabold tracking-[-0.035em]">Bien et mandat enregistrés</h1>
      <p className="mt-2 text-[14px] text-muted">Le bien est sous gestion. Il reste à compléter sa fiche dans LocMate.</p>
      <div className="mt-6 space-y-2">
        <Res tone="ok" t={`${building.name} · lot ${lot.number}`} d={(co.length > 1 ? 'Propriétaires : ' : 'Propriétaire : ') + proprio + (co.length > 1 ? ' · parts : ' + co.map((o) => fmtPct(parseFloat(o.part)) + ' %').join(' / ') : '')} pill="Créé" />
        {m &&
          (ok ? (
            <Res tone="ok" t={kind} d={(m.source === 'pdf' ? m.fichier + ' · ' : '') + 'valable jusqu’au ' + fmt(m.fin) + (m.honoraires != null ? ' · honoraires : ' + m.honoraires + ' %' : '') + (m.statut === 'envoye' ? ' · envoyé à la signature' : m.statut === 'signe' ? ' · signé' : '')} pill="Valide" />
          ) : (
            <Res tone="crit" t={kind} d={(m.source === 'pdf' ? m.fichier + ' · ' : '') + 'échu le ' + fmt(m.fin) + '. Un renouvellement est nécessaire avant toute location.'} pill="Expiré" />
          ))}
      </div>
      <div className="mt-6 text-[12px] font-semibold tracking-wide text-muted uppercase">Fiche du bien</div>
      <div className="mt-2">
        {ficheOk ? (
          <Res tone="ok" t="Fiche du bien complète" d="Loyer, charges, dépôt de garantie, titre de propriété et composition renseignés." pill="Complète" />
        ) : (
          <Res tone="warn" t="Fiche du bien incomplète" d={`Loyer, charges, dépôt de garantie, titre de propriété, composition, cave et parking. Elle est requise pour le parcours locatif.${sheet ? ` Remplie à ${sheet.res.pct} %.` : ''}`} pill="À compléter" />
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {!ficheOk && (
          <Button variant="brand" onClick={() => nav(`/biens/${lotId}?tab=fiche`)} data-testid="fiche-open">
            Remplir la fiche du bien
          </Button>
        )}
        <Button onClick={() => nav('/biens')} data-testid="later-created">
          Revenir plus tard
        </Button>
      </div>
      {gate && !ficheOk && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-warn-bg px-4 py-3 text-[14px]" role="alert" data-testid="lease-blocked">
          <span>
            <b className="text-warn">Remplissez la fiche du bien</b> avant de créer le bail : il la reprend sans ressaisie.
          </span>
          <Button size="sm" onClick={() => nav(`/biens/${lotId}?tab=fiche`)}>
            Ouvrir la fiche du bien
          </Button>
        </div>
      )}
      <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-[#e6eaf2] pt-5">
        <span className="min-w-0 flex-1 text-[13px] text-muted">{ok ? (ficheOk ? 'Le bien est prêt pour une location : le parcours locatif peut commencer.' : 'Le bien est sous gestion. Le bail ne pourra pas être créé tant que la fiche est incomplète.') : 'Renouvelez le mandat avant toute location.'}</span>
        <Button onClick={onNew} data-testid="new-bien">
          Créer un autre bien
        </Button>
        <Button variant="brand" size="lg" disabled={!ok} onClick={launch} data-testid="launch-lease">
          Lancer un parcours locatif
        </Button>
      </div>
    </div>
  )
}

// ── Petits composants ──────────────────────────────────────────────
function Res({ tone, t, d, pill }: { tone: 'ok' | 'warn' | 'crit'; t: string; d: string; pill: string }) {
  return (
    <div className="mt-2 flex items-start gap-3 rounded-2xl border border-[#e6eaf2] bg-white px-4 py-3">
      <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', { ok: 'bg-ok', warn: 'bg-warn', crit: 'bg-crit' }[tone])} />
      <span className="min-w-0 flex-1">
        <b className="block text-[14px]">{t}</b>
        <small className="text-[13px] text-muted">{d}</small>
      </span>
      <Status tone={tone}>{pill}</Status>
    </div>
  )
}
function ModeChoice({ on, onClick, title, sub }: { on: boolean; onClick: () => void; title: string; sub: string }) {
  return (
    <button onClick={onClick} aria-pressed={on} className={cn('rounded-2xl border bg-white px-4 py-3 text-left transition-all', on ? 'border-brand shadow-[0_0_0_3px_rgba(31,107,255,0.12)]' : 'border-[#dfe4ee] hover:border-[#c3d6fb]')}>
      <b className="block text-[14px]">{title}</b>
      <span className="text-[13px] text-muted">{sub}</span>
    </button>
  )
}
function Pick({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} aria-pressed={on} className={cn('h-9 rounded-xl border px-3 text-[14px] font-semibold transition', on ? 'border-brand bg-[#eef4ff] text-electric' : 'border-[#dfe4ee] bg-white text-ink hover:border-line-strong')}>
      {children}
    </button>
  )
}
function Choice({ icon, title, sub, badge, onClick, mate }: { icon: ReactNode; title: string; sub: string; badge?: string; onClick: () => void; mate?: boolean }) {
  return (
    <button onClick={onClick} className="card card-hover flex flex-col items-start p-6 text-left">
      {mate ? <span className="flex h-12 items-center">{icon}</span> : <span className="btn-brand flex h-12 w-12 items-center justify-center rounded-2xl text-white">{icon}</span>}
      <span className="mt-5 flex items-center gap-2 text-[17px] font-bold">
        {title} {badge && <Status tone="brand">{badge}</Status>}
      </span>
      <span className="mt-1.5 text-[14px] leading-relaxed text-muted">{sub}</span>
    </button>
  )
}
function Section({ n, title, help, first, children }: { n?: number; title: string; help?: string; first?: boolean; children: ReactNode }) {
  return (
    <div className={first ? '' : 'mt-6'}>
      <div className="mb-2.5 flex items-center gap-2">
        {n && <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#eef4ff] text-[11px] font-bold text-electric">{n}</span>}
        <div>
          <div className="text-[15px] font-semibold text-ink">{title}</div>
          {help && <div className="text-[13px] text-muted">{help}</div>}
        </div>
      </div>
      {children}
    </div>
  )
}
function L({ t, children, className }: { t: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn('block', className)}>
      <span className="mb-1.5 block text-[13px] font-medium text-muted">{t}</span>
      {children}
    </label>
  )
}
