import { AnimatePresence, motion } from 'motion/react'
import { ArrowDownLeft, ArrowUpRight, BellRing, BookOpen, ChevronRight, Download, RefreshCw, Search, Send, Upload } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { TenantAccountSheet } from '../ui/TenantAccount'
import { useMetrics } from '../lib/selectors'
import { useStore } from '../store/store'
import { Count, Mate, Pills, Seg, cn } from '../ui/kit'
import { financeLocked, useInstall } from '../domain/install'
import { Area } from '../ui/charts'
import { BankImportDialog } from '../ui/BankImport'
import { CURRENT_PERIOD, PERIOD, setViewedPeriod } from '../data/seed'
import { eur, fmtDayMonth, monthLabel, pct } from '../lib/format'
import { useBalances } from './Compta'
import { FinanceHome } from './FinanceHome'
import { MonthEnd, type MonthTab } from './ComptaHub'
import { Regularisation } from './ComptaPlus'
import { ObligationsPanel } from '../ui/Departure'
import { FundCallsView } from './FinanceLots'
import { Echeances, Impayes } from './Encaissements'
import { Reversements } from './Finances'
import { GenerateReadyButton, Moteur } from './Moteur'
import { Operations, type OpState } from './Operations'
import { DepositsView, useDepositsToSettle } from '../ui/Deposit'
import { CarriedOver, MonthPicker, PastMonthNotice, useCarriedRows } from './MonthView'

/**
 * Finances, pensé pour l'agent gestionnaire : cinq entrées, chacune répond à une question.
 * Accueil (solde du compte mandant façon Revolut, raccourcis, l'essentiel du mois) · Opérations (tout est-il classé ?) · Loyers (qui a payé ?)
 * · Propriétaires (combien reverser ?) · Fin de mois (contrôler, clôturer, exporter pour le comptable).
 * La banque n'est qu'un bandeau des Opérations ; la comptabilité se fait seule, en arrière-plan.
 */
type Vue = 'accueil' | 'operations' | 'loyers' | 'proprietaires' | 'mois'
type Nav = { vue: Vue; sous?: string; voir?: string; filtre?: string }

/** Anciennes adresses (notifications, liens internes, favoris) → nouvelle organisation. */
const OLD_COMPTA: Record<string, Nav> = {
  operations: { vue: 'operations' },
  flux: { vue: 'operations' },
  releves: { vue: 'operations' },
  controles: { vue: 'mois', sous: 'controles' },
  banque: { vue: 'mois', sous: 'banque' },
  honoraires: { vue: 'mois', sous: 'honoraires' },
  tva: { vue: 'mois', sous: 'tva' },
  cloture: { vue: 'mois', sous: 'cloture' },
  documents: { vue: 'mois', sous: 'documents' },
  exports: { vue: 'mois', sous: 'documents' },
  charges: { vue: 'loyers', sous: 'charges' },
  comptes: { vue: 'mois', sous: 'documents' },
  journal: { vue: 'mois', sous: 'documents' },
  loyers: { vue: 'loyers' },
}
export function financeNav(p: URLSearchParams): Nav {
  const v = p.get('vue') ?? 'accueil'
  const sous = p.get('sous') ?? undefined
  const voir = p.get('voir') ?? undefined
  const filtre = p.get('filtre') ?? undefined
  const espace = p.get('espace')
  switch (v) {
    case 'essentiel':
      return { vue: 'accueil' }
    case 'biens':
      return { vue: 'operations', voir: 'biens' }
    case 'impayes':
    case 'echeances':
    case 'appels':
      return { vue: 'loyers', sous: v }
    case 'encaissements':
      return { vue: 'loyers', sous }
    case 'agence':
      return { vue: 'mois', sous: 'honoraires' }
    case 'reversements':
      return { vue: 'proprietaires', sous: 'reversements' }
    case 'calculs':
      return { vue: 'proprietaires', sous: 'releves' }
    case 'flux':
      return { vue: 'operations' }
    case 'compta': {
      if (espace === 'flux') return { vue: 'operations' }
      if (espace === 'controles') return { vue: 'mois', sous: 'controles' }
      const key = voir === 'exports' || voir === 'documents' || voir === 'releves' || voir === 'journal' || voir === 'charges' ? voir : (sous ?? (espace === 'comptes' ? 'comptes' : 'controles'))
      return OLD_COMPTA[key] ?? { vue: 'mois', sous: 'controles' }
    }
    default:
      return { vue: (['accueil', 'operations', 'loyers', 'proprietaires', 'mois'].includes(v) ? v : 'accueil') as Vue, sous, voir, filtre }
  }
}
const navParams = (n: Nav & { lot?: string }) => (n.vue === 'accueil' ? {} : Object.fromEntries(Object.entries({ vue: n.vue, sous: n.sous, voir: n.voir, filtre: n.filtre, lot: n.lot }).filter(([, x]) => x)) as Record<string, string>)

/**
 * Finances : le mois affiché se choisit avec le sélecteur (mois en cours, ou un mois passé en consultation).
 * Toute l'interface est remontée avec les données du mois choisi.
 */
export default function Argent() {
  const [month, setMonth] = useState(CURRENT_PERIOD)
  setViewedPeriod(month)
  useEffect(() => () => setViewedPeriod(CURRENT_PERIOD), [])
  return <ArgentView key={month} month={month} setMonth={setMonth} />
}

function ArgentView({ month, setMonth }: { month: string; setMonth: (p: string) => void }) {
  const [params, setParams] = useSearchParams()
  const install = useInstall((x) => x.i)
  const setInstall = useInstall((x) => x.set)
  const locked = financeLocked(install)
  const navTo = useNavigate()
  const cur = financeNav(params)
  const vue = cur.vue
  const m = useMetrics()
  const fundCalls = useStore((s) => s.fundCalls)
  const callsToValidate = fundCalls.filter((c) => c.status === 'a_valider').length
  // Loyers d'un mois précédent reçus ce mois-ci : alerte de l'onglet Loyers, jusqu'à ce qu'elle soit prise en compte
  const carried = useCarriedRows()
  const depositsTodo = useDepositsToSettle().length
  const bal = useBalances()
  const lastStatement = useStore((s) => s.lastStatement)
  const [importing, setImporting] = useState(false)
  const callsOpen = fundCalls.filter((c) => c.status === 'a_valider' || c.status === 'envoye').reduce((a, c) => a + c.amount, 0)
  const history = useMemo(() => {
    const base = bal.total - 420000
    return [0, 0.08, 0.12, 0.31, 0.55, 0.71, 0.78, 0.82, 0.86, 0.88, 0.74, 0.79, 0.83, 0.9, 1].map((k) => base + k * 420000)
  }, [bal.total])
  // Changer d'onglet ne fait pas sauter la page : les onglets restent là où on les a touchés (ou remontent s'ils étaient bas)
  const navTopBefore = useRef<number | null>(null)
  const go = (n: Nav) => {
    const el = document.querySelector('[data-testid=finance-nav]')
    navTopBefore.current = el ? el.getBoundingClientRect().top : null
    setParams(navParams({ ...n, lot: n.voir === 'biens' ? (params.get('lot') ?? undefined) : undefined }), { replace: true })
  }
  useLayoutEffect(() => {
    const before = navTopBefore.current
    navTopBefore.current = null
    const el = document.querySelector('[data-testid=finance-nav]')
    const panel = document.getElementById('panel')
    if (before === null || !el || !panel) return
    const target = before > window.innerHeight * 0.45 ? 110 : before
    panel.style.overflowAnchor = 'none'
    const fix = () => (panel.scrollTop += el.getBoundingClientRect().top - target)
    fix()
    // le contenu du nouvel onglet finit de s'afficher (animation, listes) : on recale une fois après
    const t1 = setTimeout(fix, 120)
    const t2 = setTimeout(fix, 400)
    const t3 = setTimeout(fix, 800)
    return () => (clearTimeout(t1), clearTimeout(t2), clearTimeout(t3))
  }, [vue])

  return (
    <div className="mx-auto w-full max-w-[1200px] px-5 pt-[104px] pb-20 md:px-10">
      {/* Solde : le tableau de bord complet (avec les raccourcis) sur l'accueil, le solde seul sur les autres onglets */}
      {vue !== 'accueil' && <FinanceBar total={bal.total} gap={bal.gap} waiting={bal.waiting} last={lastStatement.date} go={go} />}
      <div className={cn('lm-keep', vue !== 'accueil' && 'hidden')}>
      <section className="luminous relative overflow-hidden rounded-[32px] border border-white p-8 shadow-[0_30px_80px_-40px_rgba(10,79,224,0.45)] md:p-10" data-testid="finance-hero">
        <div className="grid gap-8 lg:grid-cols-[1fr_420px] lg:items-end">
          <div>
            <div className="flex items-center gap-2 text-[13.5px] font-semibold text-muted">
              <span className="relative inline-flex h-2 w-2 rounded-full bg-ok" />
              Compte mandant · solde au relevé du {fmtDayMonth(lastStatement.date)}
            </div>
            <Count value={bal.total} format={(n) => eur(n, true)} className="mt-3 block text-[44px] leading-none font-bold tracking-[-0.045em] md:text-[56px]" />
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className={cn('num inline-flex items-center gap-1 rounded-full px-3 py-1 text-[13px] font-semibold', bal.delta >= 0 ? 'bg-ok-bg text-ok' : 'bg-white text-body')}>
                {bal.delta >= 0 ? <ArrowDownLeft size={14} /> : <ArrowUpRight size={14} />} {bal.delta >= 0 ? '+' : '−'}{eur(Math.abs(bal.delta))} au dernier relevé
              </span>
              <button onClick={() => setImporting(true)} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[13px] font-semibold text-brand shadow-sm hover:bg-frost">
                <Upload size={13} /> Importer un relevé
              </button>
              <span className={cn('text-[13px]', Math.abs(bal.gap) < 0.01 ? 'text-muted' : 'font-semibold text-warn')}>{bal.pending ? `Justification ${bal.waiting}` : Math.abs(bal.gap) < 0.01 ? 'Solde justifié en comptabilité, écart 0,00 €' : `Écart de justification : ${eur(bal.gap, true)}`}</span>
            </div>
            <div className="mt-8 flex flex-wrap gap-5">
              <Quick icon={<BellRing size={19} />} label="Relancer" onClick={() => go({ vue: 'loyers', sous: 'impayes' })} badge={m.lateTenants.length} />
              <Quick icon={<RefreshCw size={19} />} label="Reverser" onClick={() => go({ vue: 'proprietaires', sous: 'reversements' })} badge={m.readyVirements} />
              <Quick icon={<Send size={19} />} label="Appels de fonds" onClick={() => go({ vue: 'loyers', sous: 'appels' })} badge={callsToValidate} />
              <Quick icon={<BookOpen size={19} />} label="Comptabilité" onClick={() => go({ vue: 'operations' })} />
              <Quick icon={<Download size={19} />} label="Documents" onClick={() => go({ vue: 'mois', sous: 'documents' })} />
            </div>
          </div>
          <div>
            <Area data={history} labels={['1 oct.', '', '', '', '', '', '', '', '', '', '', '', '', '', 'auj.']} format={(n) => eur(n)} height={180} />
          </div>
        </div>
      </section>

      <BankImportDialog open={importing} onClose={() => setImporting(false)} />

      {/* Synthèse */}
      <section className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Mini label={`Encaissé en ${monthLabel(PERIOD).split(' ')[0]}`} value={<Count value={m.collected} format={(n) => eur(n)} />} sub={`${pct(m.collectionRate * 100, 0)} des loyers`} onClick={() => go({ vue: 'loyers', sous: 'echeances' })} />
        <Mini label="Impayés" value={<Count value={m.unpaid} format={(n) => eur(n)} />} sub={`${m.lateTenants.length} locataires`} alert onClick={() => go({ vue: 'loyers', sous: 'impayes' })} />
        <Mini label="À reverser" value={<Count value={m.toReverse} format={(n) => eur(n)} />} sub={`${m.readyVirements} virements prêts`} onClick={() => go({ vue: 'proprietaires', sous: 'reversements' })} />
        <Mini label="Appels de fonds en cours" value={<Count value={callsOpen} format={(n) => eur(n)} />} sub={callsToValidate ? `${callsToValidate} à valider` : 'aucun à valider'} onClick={() => go({ vue: 'loyers', sous: 'appels' })} />
      </section>
      </div>

      <div className={cn('mb-6 flex flex-wrap items-center justify-between gap-4', vue === 'accueil' ? 'mt-10' : 'mt-5')} data-testid="finance-nav">
        <Pills
          value={vue}
          onChange={(v) => go({ vue: v })}
          items={[
            { value: 'accueil', label: 'Accueil' },
            { value: 'operations', label: 'Opérations' },
            { value: 'loyers', label: 'Loyers', count: m.lateTenants.length + callsToValidate + depositsTodo + carried.unseen.length },
            { value: 'proprietaires', label: 'Propriétaires', count: m.readyVirements },
            { value: 'mois', label: 'Fin de mois' },
          ]}
        />
        <div className="flex flex-wrap items-center gap-3">
          <MonthPicker value={month} onChange={setMonth} />
          {/* Opérations a sa propre recherche, dans la liste : une seule à l'écran */}
          {!(vue === 'operations' && !cur.voir) && <FinanceSearch go={go} />}
        </div>
      </div>
      {month !== CURRENT_PERIOD && <PastMonthNotice onBack={() => setMonth(CURRENT_PERIOD)} />}

      <motion.div key={vue} className="min-h-[75vh]" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}>
        {vue === 'accueil' && <FinanceHome go={go} />}
        {vue === 'operations' && <div className="lm-keep"><Operations key={cur.filtre ?? 'tout'} initial={(cur.filtre as OpState) ?? 'tout'} voir={cur.voir} go={(voir) => go({ vue: 'operations', voir })} /></div>}
        {vue === 'loyers' && (
          <>
            <div className="mb-5">
              <Seg
                value={cur.sous === 'impayes' || cur.sous === 'appels' || cur.sous === 'charges' || cur.sous === 'depots' ? cur.sous : 'echeances'}
                onChange={(x) => go({ vue: 'loyers', sous: x })}
                items={[
                  { value: 'echeances', label: 'Loyers du mois', count: carried.unseen.length },
                  { value: 'impayes', label: 'Retards et relances', count: m.lateTenants.length },
                  { value: 'appels', label: 'Appels de fonds', count: callsToValidate },
                  { value: 'depots', label: 'Dépôts de garantie', count: depositsTodo },
                  { value: 'charges', label: 'Régularisation des charges' },
                ]}
              />
            </div>
            {(cur.sous ?? 'echeances') === 'echeances' && month === CURRENT_PERIOD && <CarriedOver onOpen={setMonth} />}
            {cur.sous === 'impayes' ? <Impayes /> : cur.sous === 'appels' ? <FundCallsView /> : cur.sous === 'charges' ? <Regularisation /> : cur.sous === 'depots' ? <DepositsView /> : <Echeances />}
            {(cur.sous ?? 'echeances') === 'echeances' && <div className="mt-8"><ObligationsPanel /></div>}
          </>
        )}
        {vue === 'proprietaires' && (
          <>
            {(() => {
              const tabs = (
                <Seg
                  value={cur.sous === 'releves' ? 'releves' : 'reversements'}
                  onChange={(x) => go({ vue: 'proprietaires', sous: x })}
                  items={[
                    { value: 'reversements', label: 'Reversements', count: m.readyVirements },
                    { value: 'releves', label: 'Relevés de gestion' },
                  ]}
                />
              )
              return cur.sous === 'releves' ? (
                <>
                  <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                    {tabs}
                    <GenerateReadyButton />
                  </div>
                  <Moteur />
                </>
              ) : (
                locked ? (
                  <>
                    <div className="mb-5">{tabs}</div>
                    <div className="card flex flex-wrap items-center gap-5 px-7 py-6" data-testid="install-lock">
                      <Mate width={72} mood="regarde" />
                      <div className="min-w-0 flex-1">
                        <div className="text-[18px] font-bold">Les reversements s’ouvrent dès que vos soldes de départ sont validés.</div>
                        <div className="mt-1 max-w-[640px] text-[14px] leading-relaxed text-muted">Je ne calcule aucun virement tant que votre point de départ n’est pas juste à l’euro près. Il reste une étape : comparer vos soldes à votre relevé.</div>
                      </div>
                      <button onClick={() => (setInstall({ step: install.bascule ? '6c' : '6a' }), navTo('/installation'))} className="lm-btn lm-brand h-12 shrink-0 rounded-xl px-5 text-[15px] font-semibold text-white">Valider mes soldes de départ</button>
                    </div>
                    <div className="mt-4 text-[13.5px] text-muted">Déjà ouverts : la carte, vos biens, les baux, les loyers attendus, les relances et les messages.</div>
                  </>
                ) : (
                <Reversements tabs={tabs} onReleves={() => go({ vue: 'proprietaires', sous: 'releves' })} />
                )
              )
            })()}
          </>
        )}
        {vue === 'mois' && <MonthEnd tab={((cur.sous as MonthTab) ?? 'controles')} go={(t) => go({ vue: 'mois', sous: t })} />}
      </motion.div>
    </div>
  )
}

/** Recherche dans Finances : mène directement au bon écran, sans connaître l'organisation. */
const DESTS: { label: string; keys: string; to: Nav }[] = [
  { label: 'Opérations à classer', keys: 'operations classer banque mouvements releve rapprochement', to: { vue: 'operations', filtre: 'atraiter' } },
  { label: 'Justificatifs manquants', keys: 'justificatif piece facture manquant', to: { vue: 'operations', filtre: 'justif' } },
  { label: 'Comptes des biens (par lot)', keys: 'biens lots compte lot solde disponible', to: { vue: 'operations', voir: 'biens' } },
  { label: 'Loyers du mois', keys: 'loyers appels quittances echeances', to: { vue: 'loyers', sous: 'echeances' } },
  { label: 'Retards et relances', keys: 'retard relance impayes locataires', to: { vue: 'loyers', sous: 'impayes' } },
  { label: 'Appels de fonds aux propriétaires', keys: 'appels de fonds avance remboursement proprietaires', to: { vue: 'loyers', sous: 'appels' } },
  { label: 'Régularisation des charges', keys: 'charges regularisation', to: { vue: 'loyers', sous: 'charges' } },
  { label: 'Dépôts de garantie', keys: 'depot garantie restitution caution registre', to: { vue: 'loyers', sous: 'depots' } },
  { label: 'Obligations légales (vacance, Journal de Monaco)', keys: 'obligations habitat vacance journal monaco declaration', to: { vue: 'loyers', sous: 'echeances' } },
  { label: 'Reversements aux propriétaires', keys: 'reversements virements proprietaires', to: { vue: 'proprietaires', sous: 'reversements' } },
  { label: 'Relevés de gestion des propriétaires', keys: 'releves comptes rendus gestion proprietaires crg', to: { vue: 'proprietaires', sous: 'releves' } },
  { label: 'Honoraires de gestion', keys: 'honoraires revenus agence commissions virement tva', to: { vue: 'mois', sous: 'honoraires' } },
  { label: 'TVA de l’agence', keys: 'tva taxe declaration collectee deductible honoraires', to: { vue: 'mois', sous: 'honoraires' } },
  { label: 'Rapprochement du mois', keys: 'cloture rapprochement lettrage mois periode controles anomalies a verifier', to: { vue: 'mois', sous: 'controles' } },
  { label: 'Documents pour le comptable', keys: 'documents exports fec grand livre balance comptable cabinet', to: { vue: 'mois', sous: 'documents' } },
]
const fold = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
function FinanceSearch({ go }: { go: (n: Nav) => void }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [tenant, setTenant] = useState<string | null>(null)
  const nav = useNavigate()
  const tenants = useStore((s) => s.tenants)
  const owners = useStore((s) => s.owners)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const words = fold(q).split(/\s+/).filter(Boolean)
  const match = (txt: string) => words.length > 0 && words.every((w) => fold(txt).includes(w))
  const people = q.trim().length < 2 ? [] : [
    ...tenants.filter((t) => t.lotId && match(`${t.firstName} ${t.lastName}`)).slice(0, 4).map((t) => ({ key: `t${t.id}`, kind: 'Locataire', label: `${t.firstName} ${t.lastName}`, run: () => setTenant(t.id) })),
    ...owners.filter((o) => match(o.name)).slice(0, 3).map((o) => ({ key: `o${o.id}`, kind: 'Propriétaire', label: o.name, run: () => go({ vue: 'proprietaires', sous: 'reversements' }) })),
    ...lots.filter((l) => match(`${buildings.find((b) => b.id === l.buildingId)?.name} ${l.number}`)).slice(0, 3).map((l) => ({ key: `l${l.id}`, kind: 'Bien', label: `${buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}`, run: () => nav(`/biens/${l.id}?tab=paiements`) })),
  ]
  const hits = words.length ? DESTS.filter((d) => words.every((w) => fold(`${d.label} ${d.keys}`).includes(w))).slice(0, 6) : []
  const pick = (d: (typeof DESTS)[number]) => (go(d.to), setQ(''), setOpen(false))
  const pickPerson = (p: (typeof people)[number]) => (p.run(), setQ(''), setOpen(false))
  return (
    <div className="relative w-full sm:w-[280px]" data-testid="finance-search">
      <Search size={15} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-faint" />
      <input
        value={q}
        onChange={(e) => (setQ(e.target.value), setOpen(true))}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => e.key === 'Enter' && (people[0] ? pickPerson(people[0]) : hits[0] && pick(hits[0]))}
        placeholder="Locataire, bien, relances…"
        className="h-10 w-full rounded-full border border-line bg-white pr-4 pl-9 text-[13.5px] outline-none focus:border-brand"
      />
      <AnimatePresence>
        {open && (hits.length > 0 || people.length > 0) && (
          <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} className="absolute top-12 right-0 left-0 z-30 rounded-2xl bg-white p-1.5 shadow-[var(--shadow-float)] ring-1 ring-line" data-testid="finance-search-results">
            {people.map((p) => (
              <button key={p.key} onMouseDown={() => pickPerson(p)} className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[13.5px] hover:bg-frost" data-testid="search-person">
                <span className="min-w-0 truncate"><span className="mr-1.5 text-[11px] font-bold tracking-[0.05em] text-faint uppercase">{p.kind}</span>{p.label}</span>
                <ChevronRight size={14} className="shrink-0 text-faint" />
              </button>
            ))}
            {people.length > 0 && hits.length > 0 && <div className="mx-3 my-1 h-px bg-line" />}
            {hits.map((d) => (
              <button key={d.label} onMouseDown={() => pick(d)} className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13.5px] hover:bg-frost">
                {d.label}
                <ChevronRight size={14} className="text-faint" />
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
      <TenantAccountSheet tenantId={tenant} onClose={() => setTenant(null)} />
    </div>
  )
}

/** Solde du compte mandant (onglets autres que l'accueil) : solde et justification. Les raccourcis sont sur l'accueil. */
function FinanceBar({ total, gap, waiting, last, go }: { total: number; gap: number; waiting?: string; last: string; go: (n: Nav) => void }) {
  return (
    <section className="luminous flex flex-wrap items-center gap-4 rounded-[22px] border border-white px-5 py-3.5 shadow-[0_16px_40px_-28px_rgba(10,79,224,0.45)]" data-testid="finance-bar">
      <button onClick={() => go({ vue: 'accueil' })} className="min-w-0 text-left">
        <span className="flex items-center gap-1.5 text-[12px] font-semibold text-muted">
          <span className="h-[7px] w-[7px] rounded-full bg-ok" /> Compte mandant · relevé du {fmtDayMonth(last)}
        </span>
        <span className="flex flex-wrap items-baseline gap-2.5">
          <span className="num text-[24px] font-bold tracking-[-0.035em]">{eur(total, true)}</span>
          <span className={cn('text-[12.5px] font-semibold', waiting ? 'text-muted' : Math.abs(gap) < 0.01 ? 'text-ok' : 'text-warn')}>{waiting ? `Justification ${waiting}` : Math.abs(gap) < 0.01 ? 'Solde justifié · écart 0,00 €' : `Écart ${eur(gap, true)}`}</span>
        </span>
      </button>
    </section>
  )
}

function Quick({ icon, label, onClick, badge }: { icon: ReactNode; label: string; onClick: () => void; badge?: number }) {
  return (
    <button onClick={onClick} className="group flex flex-col items-center gap-2">
      <span className="relative flex h-14 w-14 items-center justify-center rounded-full bg-white text-electric shadow-[0_10px_24px_-12px_rgba(10,79,224,0.55)] transition group-hover:-translate-y-0.5 group-hover:bg-brand group-hover:text-white">
        {icon}
        {!!badge && <span className="num absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-navy px-1 text-[11px] font-bold text-white">{badge}</span>}
      </span>
      <span className="text-[12.5px] font-semibold text-body">{label}</span>
    </button>
  )
}

function Mini({ label, value, sub, alert, onClick }: { label: string; value: ReactNode; sub: string; alert?: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className="card card-hover p-5 text-left">
      <div className="text-[13px] text-muted">{label}</div>
      <div className={cn('num mt-1.5 text-[22px] font-bold tracking-[-0.025em]', alert && 'text-crit')}>{value}</div>
      <div className="mt-0.5 text-[12.5px] text-muted">{sub}</div>
    </button>
  )
}

