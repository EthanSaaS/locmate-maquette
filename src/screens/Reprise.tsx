import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, Check, Download, FileSpreadsheet, FileText, Keyboard, Landmark, Lock, Sparkles, Upload } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { PERIOD, TODAY, addMonths } from '../data/seed'
import { docPage } from '../lib/financeDocs'
import { eur, fmtDate } from '../lib/format'
import { useStore } from '../store/store'
import { HtmlPrintPreview, esc } from '../ui/LeasePrint'
import { Button, Select, Spinner, Status, Symbol, Wordmark, cn } from '../ui/kit'
import { useBalances } from './Compta'

/**
 * Reprise des données d'une agence : 6 étapes, chacune fermée par un contrôle bloquant.
 * Les fichiers de l'agence (exports de son logiciel ou ses Excel) sont importés tels quels ;
 * LocMate propose la correspondance de leurs colonnes avec son modèle, l'agence la confirme,
 * puis tout ce qui ne passe pas arrive dans « À vérifier ». Dans la maquette, l'import est simulé
 * à partir des données de démonstration.
 */
type StepKey = 'cadrage' | 'proprietaires' | 'lots' | 'baux' | 'soldes' | 'verification'
const STEPS: { key: StepKey; label: string; time: string }[] = [
  { key: 'cadrage', label: 'Cadrage', time: '10 min' },
  { key: 'proprietaires', label: 'Propriétaires', time: '15 min' },
  { key: 'lots', label: 'Immeubles et lots', time: '20 min' },
  { key: 'baux', label: 'Locataires et baux', time: '30 min' },
  { key: 'soldes', label: 'Soldes à la bascule', time: '20 min' },
  { key: 'verification', label: 'Vérification finale', time: '10 min' },
]
const TEMPLATE = `${import.meta.env.BASE_URL}modele-reprise-locmate.xlsx`
/** La version publiée en ligne ne peut pas servir de fichier Excel : le modèle y est fourni à part. */
const CAN_DOWNLOAD = !import.meta.env.VITE_ARTIFACT

interface MapRow {
  theirs: string
  sample: string
  ours: string
  sure: boolean
  why?: string
}
interface Issue {
  id: string
  title: string
  detail: string
  fixes: string[]
}
interface ImportCfg {
  file: string
  rows: number
  what: string
  map: MapRow[]
  issues: Issue[]
  ready: string
}

export default function Reprise() {
  const s = useStore()
  const done = useStore((x) => x.completeMigration)
  const bal = useBalances()
  const [step, setStep] = useState(0)
  const [ok, setOk] = useState<Record<StepKey, boolean>>({ cadrage: false, proprietaires: false, lots: false, baux: false, soldes: false, verification: false })
  const pass = (k: StepKey, v: boolean) => setOk((o) => (o[k] === v ? o : { ...o, [k]: v }))
  const key = STEPS[step].key
  const active = s.leases.filter((l) => l.status === 'actif' || l.status === 'preavis')
  const place = (lotId: string) => {
    const l = s.lots.find((x) => x.id === lotId)
    return l ? `${s.buildings.find((b) => b.id === l.buildingId)?.name ?? ''} · ${l.number}` : ''
  }

  // Fichiers « de l'agence » simulés, construits sur les données de démonstration
  const cfg = useMemo<Record<'proprietaires' | 'lots' | 'baux', ImportCfg>>(() => {
    const o = s.owners
    const lot0 = s.lots[0]
    const l1 = active[1] ?? active[0]
    const t1 = s.tenants.find((t) => t.id === l1?.tenantId)
    const vacantLoue = s.lots.find((l) => l.status === 'loue' && !active.some((x) => x.lotId === l.id)) ?? s.lots[3]
    return {
      proprietaires: {
        file: 'Liste propriétaires 2026.xlsx',
        rows: o.length + 1,
        what: 'propriétaires',
        map: [
          { theirs: 'Code', sample: 'PR-014', ours: 'Code propriétaire', sure: true },
          { theirs: 'Nom / Raison sociale', sample: o[0]?.name ?? '', ours: 'Nom ou raison sociale', sure: true },
          { theirs: 'Adresse postale', sample: o[0]?.address ?? '', ours: 'Adresse', sure: true },
          { theirs: 'Mail', sample: o[0]?.email ?? '', ours: 'E-mail', sure: true },
          { theirs: 'Tél', sample: o[0]?.phone ?? '', ours: 'Téléphone', sure: true },
          { theirs: 'RIB', sample: (o[0]?.iban ?? '').slice(0, 14) + '…', ours: 'IBAN', sure: false, why: 'La colonne s’appelle « RIB » mais contient des IBAN' },
          { theirs: 'Hono. %', sample: '6', ours: 'Taux d’honoraires (% HT)', sure: false, why: 'Vérifiez s’il s’agit d’un taux HT ou TTC' },
          { theirs: 'Début mandat', sample: '01/03/2019', ours: 'Date du mandat', sure: true },
          { theirs: 'Observations', sample: 'Préfère être appelé le matin', ours: 'Ne pas importer', sure: false, why: 'Texte libre : à garder en note ou à ignorer' },
        ],
        issues: [
          { id: 'dup', title: `Doublon probable : « ${o[0]?.name} » et « ${(o[0]?.name ?? '').replace('SCI ', 'S.C.I. ')} »`, detail: 'Même adresse et même IBAN, deux lignes dans le fichier.', fixes: ['Fusionner les deux lignes', 'Ce sont deux propriétaires différents'] },
          { id: 'iban', title: `IBAN invalide pour ${o[3]?.name ?? 'un propriétaire'}`, detail: '26 caractères au lieu de 27 : un chiffre manque.', fixes: ['Corriger l’IBAN', 'Compléter après la reprise (reversements bloqués)'] },
        ],
        ready: `${o.length} propriétaires prêts, avec mandat et IBAN`,
      },
      lots: {
        file: 'Lots par immeuble.xlsx',
        rows: s.lots.length,
        what: 'lots',
        map: [
          { theirs: 'Immeuble', sample: s.buildings[0]?.name ?? '', ours: 'Immeuble (nom)', sure: true, why: `${s.buildings.length} immeubles reconnus` },
          { theirs: 'Appt', sample: lot0?.number ?? '', ours: 'N° du lot', sure: true },
          { theirs: 'Etage', sample: String(lot0?.floor ?? ''), ours: 'Étage', sure: true },
          { theirs: 'Typologie', sample: lot0?.type ?? '', ours: 'Type', sure: true },
          { theirs: 'm2', sample: String(lot0?.surface ?? ''), ours: 'Surface (m²)', sure: true },
          { theirs: 'Bailleur', sample: o.find((x) => x.id === lot0?.ownerId)?.name ?? '', ours: 'Propriétaire', sure: false, why: 'Rapproché par le nom avec l’onglet Propriétaires (pas de code)' },
          { theirs: 'Situation', sample: 'Loué', ours: 'Statut', sure: true },
        ],
        issues: [
          { id: 'secteur', title: `Secteur absent du fichier pour ${s.lots.length} lots`, detail: 'Libre, protégé ou loi 887 : obligatoire, il décide du modèle de bail et des règles de révision.', fixes: ['Mettre « Libre » partout, puis corriger les exceptions', 'Choisir lot par lot'] },
          { id: 'proprio', title: `Lot ${place(s.lots[5]?.id ?? '')} : propriétaire introuvable`, detail: '« Mme Ferrero » ne correspond à aucun propriétaire importé.', fixes: [`Rattacher à ${o[2]?.name ?? 'un propriétaire'}`, 'Ajouter ce propriétaire'] },
        ],
        ready: `${s.buildings.length} immeubles et ${s.lots.length} lots prêts, chacun avec propriétaire et secteur`,
      },
      baux: {
        file: 'Baux en cours.xlsx',
        rows: active.length,
        what: 'baux en cours',
        map: [
          { theirs: 'Locataire', sample: t1 ? `${t1.lastName.toUpperCase()} ${t1.firstName}` : '', ours: 'Nom + prénom du locataire', sure: false, why: 'Une seule colonne : LocMate sépare nom et prénom' },
          { theirs: 'Appt', sample: l1 ? place(l1.lotId) : '', ours: 'Lot', sure: true },
          { theirs: 'Entrée', sample: l1 ? fmtDate(l1.start) : '', ours: 'Date de début', sure: true },
          { theirs: 'Échéance', sample: l1 ? fmtDate(l1.end) : '', ours: 'Date de fin', sure: true },
          { theirs: 'Loyer HC', sample: l1 ? String(l1.rent) : '', ours: 'Loyer mensuel HC', sure: true },
          { theirs: 'Prov. charges', sample: l1 ? String(l1.charges) : '', ours: 'Provision sur charges', sure: true },
          { theirs: 'DG', sample: l1 ? String(l1.deposit) : '', ours: 'Dépôt de garantie', sure: false, why: '« DG » lu comme dépôt de garantie' },
          { theirs: 'Indice base', sample: '140,00', ours: 'Indice de référence', sure: true },
        ],
        issues: [
          { id: 'sansbail', title: `Lot ${place(vacantLoue?.id ?? '')} indiqué « loué » sans bail dans le fichier`, detail: 'Le lot ne peut pas être appelé sans bail en cours.', fixes: ['Ajouter le bail (PDF ou saisie)', 'Passer le lot en vacant'] },
          { id: 'fin', title: '3 baux sans date de fin', detail: 'LocMate propose la fin calculée sur la durée du bail (3 ans), à confirmer.', fixes: ['Confirmer les dates calculées', 'Saisir les dates'] },
          { id: 'loyer', title: `Loyer à vérifier : ${t1 ? `${t1.firstName} ${t1.lastName}` : 'un locataire'}`, detail: `Fichier : ${l1 ? eur(l1.rent - 50) : ''} · dernier avis d’échéance : ${l1 ? eur(l1.rent) : ''}. Une révision n’a peut-être pas été reportée.`, fixes: [`Garder ${l1 ? eur(l1.rent) : ''} (dernier avis)`, `Garder ${l1 ? eur(l1.rent - 50) : ''} (fichier)`] },
        ],
        ready: `${active.length} baux en cours et ${s.tenants.filter((t) => t.lotId).length} locataires prêts`,
      },
    }
  }, [s.owners, s.lots, s.buildings, s.tenants, active.length]) // eslint-disable-line react-hooks/exhaustive-deps

  const next = () => (step < STEPS.length - 1 ? setStep(step + 1) : done())
  const canNext = ok[key]

  return (
    <div className="min-h-full bg-mist" data-testid="reprise">
      <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-line bg-white/85 px-6 py-3.5 backdrop-blur">
        <div className="flex items-center gap-3">
          <Symbol size={30} />
          <Wordmark className="text-[20px]" />
          <span className="ml-2 hidden text-[14px] text-muted sm:inline">Reprise des données · {s.agency.name}</span>
        </div>
        <div className="flex items-center gap-3">
          {CAN_DOWNLOAD ? (
            <a href={TEMPLATE} download="Modèle de reprise LocMate.xlsx" className="hidden items-center gap-1.5 text-[13px] font-semibold text-brand md:flex" data-testid="template-download">
              <Download size={14} /> Modèle Excel LocMate
            </a>
          ) : (
            <span className="hidden items-center gap-1.5 text-[13px] text-muted md:flex">
              <FileSpreadsheet size={14} /> Modèle Excel LocMate fourni à part
            </span>
          )}
          <button onClick={done} className="text-[13px] font-semibold text-muted hover:text-ink">
            Passer la reprise (démo)
          </button>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1180px] gap-8 px-5 py-8 lg:grid-cols-[250px_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="text-[12px] font-semibold tracking-[0.08em] text-faint uppercase">6 étapes · 1 h 30 à 2 h</div>
          <ol className="mt-3 space-y-1">
            {STEPS.map((x, i) => (
              <li key={x.key}>
                <button disabled={i > step && !STEPS.slice(0, i).every((p) => ok[p.key])} onClick={() => setStep(i)} className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[14px]', i === step ? 'bg-white font-semibold shadow-[var(--shadow-card)]' : 'text-body hover:bg-white/60 disabled:text-faint disabled:hover:bg-transparent')}>
                  <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-bold', ok[x.key] ? 'bg-ok text-white' : i === step ? 'bg-navy text-white' : 'bg-line text-muted')}>{ok[x.key] ? <Check size={13} strokeWidth={3} /> : i + 1}</span>
                  <span className="min-w-0 flex-1">{x.label}</span>
                  <span className="text-[11.5px] font-normal text-faint">{x.time}</span>
                </button>
              </li>
            ))}
          </ol>
          <div className="mt-5 rounded-2xl bg-white p-4 text-[12.5px] leading-relaxed text-muted shadow-[var(--shadow-card)]">
            <b className="block text-ink">Comment ça marche</b>
            Vous importez vos fichiers tels quels. LocMate relie leurs colonnes à son modèle, vous confirmez, puis chaque anomalie arrive dans « À vérifier ». Rien n’entre sans validation.
          </div>
        </aside>

        <main className="min-w-0">
          <AnimatePresence mode="wait">
            <motion.div key={key} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }}>
              {key === 'cadrage' && <Cadrage bank={bal.bank} onOk={(v) => pass('cadrage', v)} />}
              {(key === 'proprietaires' || key === 'lots' || key === 'baux') && <ImportStep key={key} n={step + 1} title={STEPS[step].label} cfg={cfg[key]} onOk={(v) => pass(key, v)} />}
              {key === 'soldes' && <Soldes lines={bal.lines} bank={bal.bank} unpaid={s.echeances.filter((e) => e.due <= TODAY && e.payments.reduce((a, p) => a + p.amount, 0) < e.rent + e.charges).length} onOk={(v) => pass('soldes', v)} />}
              {key === 'verification' && <Verification place={place} onOk={(v) => pass('verification', v)} counts={{ owners: s.owners.length, buildings: s.buildings.length, lots: s.lots.length, leases: active.length, tenants: s.tenants.filter((t) => t.lotId).length }} bank={bal.bank} lines={bal.lines} />}
            </motion.div>
          </AnimatePresence>

          <div className="mt-8 flex items-center justify-between border-t border-line pt-5">
            <Button variant="ghost" icon={<ArrowLeft size={16} />} onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0}>
              Retour
            </Button>
            <div className="flex items-center gap-3">
              {!canNext && <span className="flex items-center gap-1.5 text-[13px] text-muted"><Lock size={13} /> Contrôle de l’étape à valider</span>}
              <Button variant="brand" iconRight={<ArrowRight size={16} />} disabled={!canNext} onClick={next} data-testid="reprise-next">
                {step === STEPS.length - 1 ? 'Valider la reprise et ouvrir LocMate' : 'Étape suivante'}
              </Button>
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}

function Head({ n, title, sub }: { n: number; title: string; sub: string }) {
  return (
    <div className="mb-6">
      <div className="text-[13px] font-semibold text-brand">Étape {n} sur 6</div>
      <h1 className="mt-1 text-[28px] leading-tight font-extrabold tracking-[-0.03em]">{title}</h1>
      <p className="mt-1.5 max-w-[680px] text-[15px] text-muted">{sub}</p>
    </div>
  )
}

function Control({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <div className={cn('mt-5 flex items-start gap-3 rounded-2xl px-5 py-4 text-[14px]', ok ? 'bg-ok-bg text-ok' : 'bg-warn-bg text-warn')} data-testid="step-control">
      <span className={cn('mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full', ok ? 'bg-ok text-white' : 'bg-white text-warn')}>{ok ? <Check size={12} strokeWidth={3} /> : <Lock size={11} />}</span>
      <div>{children}</div>
    </div>
  )
}

function FakeUpload({ label, file, sub, onDone, done }: { label: string; file: string; sub: string; onDone: () => void; done: boolean }) {
  const [busy, setBusy] = useState(false)
  if (done)
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3">
        <FileSpreadsheet size={20} className="shrink-0 text-ok" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-semibold">{file}</div>
          <div className="text-[12.5px] text-muted">{sub}</div>
        </div>
        <Status tone="ok">Importé</Status>
      </div>
    )
  return (
    <button onClick={() => (setBusy(true), setTimeout(() => (setBusy(false), onDone()), 700))} className="flex w-full items-center gap-4 rounded-2xl border-2 border-dashed border-brand/35 bg-white px-5 py-5 text-left hover:border-brand" data-testid="fake-upload">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-frost text-brand">{busy ? <Spinner /> : <Upload size={19} />}</span>
      <span>
        <span className="block text-[15px] font-semibold">{label}</span>
        <span className="block text-[13px] text-muted">Excel, CSV ou export de votre logiciel · démo : « {file} »</span>
      </span>
    </button>
  )
}

// ── 1. Cadrage ───────────────────────────────────────────────────
function Cadrage({ bank, onOk }: { bank: number; onOk: (v: boolean) => void }) {
  const [source, setSource] = useState<'logiciel' | 'excel' | 'saisie'>('excel')
  const ends = [-1, -2].map((k) => {
    const d = new Date(addMonths(`${PERIOD}-01`, k + 1) + 'T12:00:00')
    d.setDate(0)
    return d.toISOString().slice(0, 10)
  })
  const [date, setDate] = useState(ends[0])
  const [statement, setStatement] = useState(false)
  const good = !!date && statement
  useEffect(() => onOk(good), [good]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div>
      <Head n={1} title="Cadrage" sub="On fixe d’où viennent les données et la date à laquelle tous les soldes seront arrêtés." />
      <div className="text-[14px] font-semibold">D’où viennent vos données ?</div>
      <div className="mt-2 grid gap-3 sm:grid-cols-3">
        {(
          [
            ['logiciel', <Landmark key="l" size={18} />, 'Export de votre logiciel', 'CSV ou Excel exporté de votre logiciel actuel'],
            ['excel', <FileSpreadsheet key="e" size={18} />, 'Vos fichiers Excel', 'Vos tableaux tels quels, sans les remettre en forme'],
            ['saisie', <Keyboard key="k" size={18} />, 'Saisie à la main', 'Pour un petit portefeuille ou les cas isolés'],
          ] as const
        ).map(([k, icon, t, d]) => (
          <button key={k} onClick={() => setSource(k)} className={cn('rounded-2xl border bg-white p-4 text-left', source === k ? 'border-brand ring-2 ring-brand/15' : 'border-line hover:border-line-strong')}>
            <span className={cn('flex h-9 w-9 items-center justify-center rounded-xl', source === k ? 'bg-brand text-white' : 'bg-frost text-brand')}>{icon}</span>
            <span className="mt-3 block text-[14.5px] font-semibold">{t}</span>
            <span className="mt-0.5 block text-[12.5px] text-muted">{d}</span>
          </button>
        ))}
      </div>
      <div className="mt-3 flex items-start gap-2.5 rounded-2xl bg-white px-4 py-3 text-[13px] text-muted">
        <Sparkles size={15} className="mt-0.5 shrink-0 text-brand" />
        <span>
          {source === 'saisie' ? 'Chaque étape propose un formulaire guidé à la place de l’import. Vous pouvez aussi remplir notre modèle Excel et l’importer.' : 'Vous n’avez rien à remettre en forme : LocMate lit vos colonnes et les relie à son modèle. Vous confirmez seulement la correspondance.'}{' '}
          {CAN_DOWNLOAD ? (
            <a href={TEMPLATE} download="Modèle de reprise LocMate.xlsx" className="font-semibold text-brand">
              Télécharger le modèle Excel LocMate
            </a>
          ) : (
            <b className="font-semibold text-ink">Le modèle Excel LocMate est fourni à part.</b>
          )}
        </span>
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <div>
          <div className="text-[14px] font-semibold">Date de bascule</div>
          <div className="mb-2 text-[12.5px] text-muted">Une fin de mois, juste après les reversements aux propriétaires.</div>
          <Select value={date} onChange={(e) => setDate(e.target.value)}>
            {ends.map((d) => (
              <option key={d} value={d}>
                {fmtDate(d, 'long')}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <div className="text-[14px] font-semibold">Relevé du compte mandant à cette date</div>
          <div className="mb-2 text-[12.5px] text-muted">Il sert de contrôle final : les soldes repris devront l’égaler.</div>
          <FakeUpload label="Importer le relevé bancaire" file={`Releve_mandant_${date}.pdf`} sub={`Solde au ${fmtDate(date)} : ${eur(bank, true)}`} done={statement} onDone={() => setStatement(true)} />
        </div>
      </div>
      <Control ok={good}>{good ? <>Date de bascule fixée au {fmtDate(date, 'long')} · relevé reçu, solde {eur(bank, true)}.</> : 'Il manque le relevé du compte mandant à la date de bascule.'}</Control>
    </div>
  )
}

// ── 2 à 4. Import d'un fichier de l'agence ──────────────────────
const OUR_FIELDS = ['Code propriétaire', 'Nom ou raison sociale', 'Adresse', 'E-mail', 'Téléphone', 'IBAN', 'Taux d’honoraires (% HT)', 'Date du mandat', 'Immeuble (nom)', 'N° du lot', 'Étage', 'Type', 'Surface (m²)', 'Propriétaire', 'Statut', 'Nom + prénom du locataire', 'Lot', 'Date de début', 'Date de fin', 'Loyer mensuel HC', 'Provision sur charges', 'Dépôt de garantie', 'Indice de référence', 'Note interne', 'Ne pas importer']

function ImportStep({ n, title, cfg, onOk }: { n: number; title: string; cfg: ImportCfg; onOk: (v: boolean) => void }) {
  const [phase, setPhase] = useState<'idle' | 'map' | 'check'>('idle')
  const [map, setMap] = useState(cfg.map)
  const [confirmed, setConfirmed] = useState<Record<number, boolean>>({})
  const [remember, setRemember] = useState(true)
  const [fixed, setFixed] = useState<Record<string, string>>({})
  const toConfirm = map.filter((m, i) => !m.sure && !confirmed[i]).length
  const left = cfg.issues.filter((i) => !fixed[i.id]).length
  const good = phase === 'check' && left === 0
  useEffect(() => onOk(good), [good]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div>
      <Head n={n} title={title} sub={`Importez votre fichier des ${cfg.what}. LocMate relie ses colonnes à son modèle ; vous confirmez, puis vous traitez ce qui est à vérifier.`} />
      <FakeUpload label={`Importer votre fichier des ${cfg.what}`} file={cfg.file} sub={`${cfg.rows} lignes · ${cfg.map.length} colonnes lues`} done={phase !== 'idle'} onDone={() => setPhase('map')} />

      {phase !== 'idle' && (
        <section className="mt-5 card overflow-hidden" data-testid="mapping">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-5 py-3.5">
            <span className="text-[15px] font-bold">Correspondance des colonnes</span>
            <span className="text-[13px] text-muted">{toConfirm ? `${toConfirm} à confirmer` : 'Tout est confirmé'}</span>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1.2fr)_92px] gap-x-4 border-b border-line bg-mist/60 px-5 py-2 text-[12px] font-semibold text-faint uppercase">
            <span>Votre colonne</span>
            <span>Exemple</span>
            <span>Champ LocMate</span>
            <span />
          </div>
          {map.map((m, i) => (
            <div key={m.theirs} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1.2fr)_92px] items-center gap-x-4 border-b border-[#f1f3f8] px-5 py-2.5 text-[14px] last:border-0" data-testid="map-row">
              <span className="truncate font-semibold">{m.theirs}</span>
              <span className="truncate text-muted">{m.sample}</span>
              <span className="min-w-0">
                <Select value={m.ours} disabled={phase === 'check'} onChange={(e) => (setMap(map.map((x, j) => (j === i ? { ...x, ours: e.target.value } : x))), setConfirmed({ ...confirmed, [i]: true }))} className="h-9 text-[13.5px]">
                  {[m.ours, ...OUR_FIELDS.filter((f) => f !== m.ours)].map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </Select>
                {m.why && !m.sure && !confirmed[i] && <span className="mt-0.5 block text-[12px] text-warn">{m.why}</span>}
                {m.why && (m.sure || confirmed[i]) && <span className="mt-0.5 block text-[12px] text-faint">{m.why}</span>}
              </span>
              {m.sure || confirmed[i] ? (
                <Status tone="ok">{m.sure ? 'Sûr' : 'Confirmé'}</Status>
              ) : (
                <button onClick={() => setConfirmed({ ...confirmed, [i]: true })} className="h-8 rounded-full bg-warn-bg px-3 text-[12.5px] font-semibold text-warn" data-testid="map-confirm">
                  Confirmer
                </button>
              )}
            </div>
          ))}
          {phase === 'map' && (
            <div className="flex flex-wrap items-center justify-between gap-3 bg-mist/50 px-5 py-3.5">
              <label className="flex items-center gap-2 text-[13px]">
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Mémoriser cette correspondance pour les prochains imports
              </label>
              <Button variant="brand" disabled={toConfirm > 0} onClick={() => setPhase('check')} data-testid="apply-mapping">
                Appliquer et contrôler les {cfg.rows} lignes
              </Button>
            </div>
          )}
        </section>
      )}

      {phase === 'check' && (
        <section className="mt-5" data-testid="to-check">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-[17px] font-bold">À vérifier</h2>
            <span className="text-[13px] text-muted">{left ? `${left} point${left > 1 ? 's' : ''} à traiter` : 'Tout est traité'}</span>
          </div>
          <div className="mt-3 space-y-2.5">
            {cfg.issues.map((it) => (
              <div key={it.id} className={cn('rounded-2xl border bg-white px-5 py-4', fixed[it.id] ? 'border-line' : 'border-warn/40')} data-testid="issue">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[14.5px] font-semibold">{it.title}</div>
                    <div className="text-[13px] text-muted">{it.detail}</div>
                  </div>
                  {fixed[it.id] && <Status tone="ok">Traité</Status>}
                </div>
                {fixed[it.id] ? (
                  <div className="mt-2 text-[13px] text-ok">✓ {fixed[it.id]}</div>
                ) : (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {it.fixes.map((f, k) => (
                      <button key={f} onClick={() => setFixed({ ...fixed, [it.id]: f })} className={cn('h-9 rounded-xl px-3.5 text-[13px] font-semibold', k === 0 ? 'bg-navy text-white' : 'border border-line bg-white text-ink')} data-testid={k === 0 ? 'issue-fix' : undefined}>
                        {f}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
          <Control ok={good}>{good ? <>{cfg.ready}.{remember ? ' Correspondance mémorisée pour ce format de fichier.' : ''}</> : `${left} point${left > 1 ? 's' : ''} à traiter avant de continuer.`}</Control>
        </section>
      )}
    </div>
  )
}

// ── 5. Soldes à la date de bascule ──────────────────────────────
function Soldes({ lines, bank, unpaid, onOk }: { lines: { k: string; v: number; sub: string }[]; bank: number; unpaid: number; onOk: (v: boolean) => void }) {
  const files = [
    ['Impayés locataires', 'Etat_impayes.xlsx', `${unpaid} échéances non soldées, détaillées mois par mois`],
    ['Soldes propriétaires', 'Soldes_proprietaires.xlsx', 'Un solde par propriétaire'],
    ['Dépôts de garantie détenus', 'Depots_garantie.xlsx', 'Un dépôt par bail'],
    ['Factures fournisseurs non réglées', 'Factures_a_payer.xlsx', 'Avec la pièce si disponible'],
  ] as const
  const [got, setGot] = useState<Record<string, boolean>>({})
  const [missingFixed, setMissingFixed] = useState(false)
  const all = files.every(([k]) => got[k])
  const missing = 3600
  const shown = lines.map((l) => (l.k.startsWith('Dépôts') && !missingFixed ? { ...l, v: l.v - missing } : l))
  const total = shown.reduce((a, l) => a + l.v, 0)
  const gap = Math.round((bank - total) * 100) / 100
  const good = all && Math.abs(gap) < 0.01
  useEffect(() => onOk(good), [good]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div>
      <Head n={5} title="Soldes à la date de bascule" sub="On ne reprend pas l’historique des écritures : seulement ce qui est dû, détenu ou à payer à la date de bascule." />
      <div className="grid gap-3 sm:grid-cols-2">
        {files.map(([k, f, sub]) => (
          <div key={k}>
            <div className="mb-1.5 text-[13px] font-semibold">{k}</div>
            <FakeUpload label={`Importer : ${k.toLowerCase()}`} file={f} sub={sub} done={!!got[k]} onDone={() => setGot((g) => ({ ...g, [k]: true }))} />
          </div>
        ))}
      </div>

      {all && (
        <section className="mt-6 card p-6" data-testid="bascule-control">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-[17px] font-bold">Contrôle de bascule</h2>
            <span className="text-[13px] text-muted">La somme des soldes de tiers doit égaler le relevé, à l’euro près</span>
          </div>
          <div className="mt-4 divide-y divide-line">
            {shown.map((l) => (
              <div key={l.k} className="flex items-baseline justify-between gap-4 py-2.5 text-[14px]">
                <span>
                  {l.k}
                  <span className="ml-2 text-[12.5px] text-faint">{l.sub}</span>
                </span>
                <span className="num font-semibold">{eur(l.v, true)}</span>
              </div>
            ))}
            <div className="flex items-baseline justify-between gap-4 py-2.5 text-[14px] font-bold">
              <span>Total des soldes de tiers</span>
              <span className="num">{eur(total, true)}</span>
            </div>
            <div className="flex items-baseline justify-between gap-4 py-2.5 text-[14px]">
              <span>Relevé du compte mandant</span>
              <span className="num font-semibold">{eur(bank, true)}</span>
            </div>
          </div>
          {!missingFixed && (
            <div className="mt-3 rounded-2xl border border-warn/40 bg-white px-5 py-4" data-testid="issue">
              <div className="text-[14.5px] font-semibold">Écart de {eur(gap, true)} : un dépôt de garantie semble manquer</div>
              <div className="text-[13px] text-muted">L’écart correspond exactement au dépôt d’un bail importé à l’étape 4 mais absent du fichier des dépôts.</div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={() => setMissingFixed(true)} className="h-9 rounded-xl bg-navy px-3.5 text-[13px] font-semibold text-white" data-testid="issue-fix">
                  Ajouter ce dépôt ({eur(missing)})
                </button>
                <button className="h-9 rounded-xl border border-line bg-white px-3.5 text-[13px] font-semibold text-muted" disabled>
                  Expliquer l’écart autrement
                </button>
              </div>
            </div>
          )}
          <div className="mt-3 text-[12.5px] text-faint">Les impayés locataires sont repris pour les relances et les comptes locataires ; ils ne sont pas sur le compte bancaire, donc hors de ce total.</div>
        </section>
      )}
      <Control ok={good}>{!all ? 'Importez les quatre fichiers de soldes.' : good ? <>Reprise équilibrée : écart 0,00 €.</> : <>Écart de {eur(gap, true)} entre les soldes repris et le relevé : bloquant.</>}</Control>
    </div>
  )
}

// ── 6. Vérification finale ──────────────────────────────────────
function Verification({ place, onOk, counts, bank, lines }: { place: (id: string) => string; onOk: (v: boolean) => void; counts: { owners: number; buildings: number; lots: number; leases: number; tenants: number }; bank: number; lines: { k: string; v: number; sub: string }[] }) {
  const s = useStore()
  const sample = useMemo(() => {
    const l = s.leases.filter((x) => x.status === 'actif')
    return [l[2], l[Math.floor(l.length / 2)], l[l.length - 3]].filter(Boolean)
  }, [s.leases])
  const [checked, setChecked] = useState<Record<string, boolean>>({})
  const [report, setReport] = useState(false)
  const good = sample.every((l) => checked[l.id])
  useEffect(() => onOk(good), [good]) // eslint-disable-line react-hooks/exhaustive-deps
  const html = () =>
    docPage(
      'Rapport de reprise',
      'Reprise des données',
      s.agency,
      `<h2>Données reprises</h2><table class="money">${[
        ['Propriétaires', counts.owners],
        ['Immeubles', counts.buildings],
        ['Lots', counts.lots],
        ['Baux en cours', counts.leases],
        ['Locataires', counts.tenants],
      ]
        .map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`)
        .join('')}</table><h2>Contrôle de bascule</h2><table class="money">${lines.map((l) => `<tr><td>${esc(l.k)}</td><td>${eur(l.v, true)}</td></tr>`).join('')}<tr class="t"><td>Relevé du compte mandant</td><td>${eur(bank, true)}</td></tr></table><p>Écart : 0,00 €. Points « À vérifier » traités : tous.</p><h2>Contrôle par sondage</h2><ul>${sample.map((l) => `<li>${esc(place(l.lotId))} · bail ${esc(l.ref)} : conforme à l’ancien logiciel</li>`).join('')}</ul><div class="sign"><div><b>Pour l’agence</b>Nom, date, signature</div><div><b>Pour LocMate</b>Nom, date, signature</div></div>`,
      'Rapport de reprise · document de démonstration',
    )
  return (
    <div>
      <Head n={6} title="Vérification finale" sub="Trois baux tirés au hasard sont comparés avec votre ancien logiciel. Le rapport de reprise est ensuite signé par l’agence." />
      <div className="grid gap-3 md:grid-cols-3">
        {sample.map((l) => {
          const t = s.tenants.find((x) => x.id === l.tenantId)
          const o = s.owners.find((x) => x.id === s.lots.find((y) => y.id === l.lotId)?.ownerId)
          return (
            <div key={l.id} className={cn('card p-4', checked[l.id] && 'ring-2 ring-ok/40')} data-testid="sample-lease">
              <div className="text-[14.5px] font-bold">{place(l.lotId)}</div>
              <dl className="mt-2 space-y-1 text-[13px]">
                {[
                  ['Propriétaire', o?.name ?? '—'],
                  ['Locataire', t ? `${t.firstName} ${t.lastName}` : '—'],
                  ['Loyer + charges', `${eur(l.rent)} + ${eur(l.charges)}`],
                  ['Dépôt', eur(l.deposit)],
                  ['Fin du bail', fmtDate(l.end)],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-2">
                    <dt className="text-muted">{k}</dt>
                    <dd className="truncate text-right font-semibold">{v}</dd>
                  </div>
                ))}
              </dl>
              <label className="mt-3 flex items-center gap-2 rounded-xl bg-mist px-3 py-2 text-[13px] font-semibold">
                <input type="checkbox" checked={!!checked[l.id]} onChange={(e) => setChecked({ ...checked, [l.id]: e.target.checked })} data-testid="sample-ok" /> Identique à l’ancien logiciel
              </label>
            </div>
          )
        })}
      </div>
      <button onClick={() => setReport(true)} className="mt-5 flex w-full items-center gap-3 rounded-2xl border border-line bg-white px-5 py-4 text-left hover:border-brand" data-testid="report-open">
        <FileText size={19} className="text-brand" />
        <span className="min-w-0 flex-1">
          <span className="block text-[14.5px] font-semibold">Rapport de reprise (PDF)</span>
          <span className="block text-[12.5px] text-muted">Ce qui a été repris, le contrôle de bascule et le sondage, à signer par l’agence</span>
        </span>
        <ArrowRight size={16} className="text-muted" />
      </button>
      <Control ok={good}>{good ? 'Sondage conforme. La reprise peut être validée.' : `Cochez les ${sample.length} baux après comparaison.`}</Control>
      <HtmlPrintPreview open={report} onClose={() => setReport(false)} html={report ? html() : ''} name="rapport-de-reprise.html" title="Rapport de reprise" sub="À signer par l’agence" />
    </div>
  )
}
