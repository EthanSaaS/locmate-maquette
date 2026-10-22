import { AnimatePresence, motion } from 'motion/react'
import { ArrowDownLeft, ArrowUpRight, BellRing, BookOpen, Check, ChevronDown, Download, Receipt, RefreshCw, Upload, Search, ChevronRight, Send } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { PERIOD, TODAY } from '../data/seed'
import { capitalize, eur, fmtDate, fmtDayMonth, monthLabel, pct } from '../lib/format'
import { BankImportDialog } from '../ui/BankImport'
import { useMetrics } from '../lib/selectors'
import { useStore } from '../store/store'
import { Area } from '../ui/charts'
import { Avatar, Count, Pills, Seg, Status, cn } from '../ui/kit'
import { useBalances } from './Compta'
import { ComptaHub, type ComptaTab } from './ComptaHub'
import { ObligationsPanel } from '../ui/Departure'
import { BiensAccounts, FundCallsView } from './FinanceLots'
import { BankConnection, Echeances, Impayes } from './Encaissements'
import { Reversements } from './Finances'
import { Essentiel } from './Essentiel'
import { Moteur } from './Moteur'

type Vue = 'essentiel' | 'biens' | 'encaissements' | 'proprietaires' | 'compta'
type Nav = { vue: Vue; sous?: string; voir?: string }

/** Anciennes adresses (notifications, liens, portail comptable) → nouvelle organisation de Finances. */
const OLD_SUB: Record<string, [ComptaTab, string?]> = { comptes: ['comptes', 'comptes'], journal: ['comptes', 'journal'], charges: ['comptes', 'charges'], loyers: ['comptes', 'loyers'], releves: ['operations', 'releves'], tva: ['tva'], cloture: ['cloture', 'cloture'], exports: ['cloture', 'exports'], documents: ['cloture', 'documents'], honoraires: ['honoraires'] }
export function financeNav(p: URLSearchParams): Nav {
  const v = p.get('vue') ?? 'essentiel'
  const sous = p.get('sous') ?? undefined
  const voir = p.get('voir') ?? undefined
  const espace = p.get('espace')
  switch (v) {
    case 'impayes':
      return { vue: 'encaissements', sous: 'impayes' }
    case 'echeances':
      return { vue: 'encaissements', sous: 'echeances' }
    case 'loyers':
      return { vue: 'encaissements', sous: sous ?? 'echeances' }
    case 'appels':
      return { vue: 'encaissements', sous: 'appels' }
    case 'agence':
      return { vue: 'compta', sous: 'honoraires' }
    case 'reversements':
      return { vue: 'proprietaires', sous: 'reversements' }
    case 'calculs':
      return { vue: 'proprietaires', sous: 'releves' }
    case 'flux':
      return { vue: 'compta', sous: 'operations', voir: 'fil' }
    case 'compta': {
      if (espace === 'flux') return { vue: 'compta', sous: 'operations', voir: 'ops' }
      if (espace === 'controles') return { vue: 'compta', sous: 'controles' }
      const old = OLD_SUB[sous ?? (espace === 'comptes' ? 'comptes' : '')]
      if (old) return { vue: 'compta', sous: old[0], voir: voir ?? old[1] }
      return { vue: 'compta', sous: sous ?? 'controles', voir }
    }
    default:
      return { vue: (['essentiel', 'biens', 'encaissements', 'proprietaires', 'compta'].includes(v) ? v : 'essentiel') as Vue, sous, voir }
  }
}
const navParams = (n: Nav & { lot?: string }) => (n.vue === 'essentiel' ? {} : Object.fromEntries(Object.entries({ vue: n.vue, sous: n.sous, voir: n.voir, lot: n.lot }).filter(([, x]) => x)) as Record<string, string>)

export default function Argent() {
  const [params, setParams] = useSearchParams()
  const cur = financeNav(params)
  const vue = cur.vue
  const nav = useNavigate()
  const m = useMetrics()
  const bal = useBalances()
  const feed = useStore((s) => s.bankFeed)
  const lastStatement = useStore((s) => s.lastStatement)
  const vatOn = useStore((s) => s.features.tva)
  const [importing, setImporting] = useState(false)
  const today = feed.reduce((a, t) => a + t.amount, 0) + 9120
  const fundCalls = useStore((s) => s.fundCalls)
  const callsToValidate = fundCalls.filter((c) => c.status === 'a_valider').length
  const callsOpen = fundCalls.filter((c) => c.status === 'a_valider' || c.status === 'envoye').reduce((a, c) => a + c.amount, 0)
  const go = (n: Nav) => setParams(navParams(n), { replace: true })
  // Accepte les anciens noms de vue (raccourcis du solde, liens internes)
  const set = (v: string) => go(financeNav(new URLSearchParams({ vue: v })))
  const history = useMemo(() => {
    const base = bal.total - 420000
    return [0, 0.08, 0.12, 0.31, 0.55, 0.71, 0.78, 0.82, 0.86, 0.88, 0.74, 0.79, 0.83, 0.9, 1].map((k) => base + k * 420000)
  }, [bal.total])

  return (
    <div className="mx-auto w-full max-w-[1080px] px-5 pt-[104px] pb-20 md:px-10">
      {/* Solde */}
      <section className="luminous relative overflow-hidden rounded-[32px] border border-white p-8 shadow-[0_30px_80px_-40px_rgba(10,79,224,0.45)] md:p-10">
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
              <span className={cn('text-[13px]', Math.abs(bal.gap) < 0.01 ? 'text-muted' : 'font-semibold text-warn')}>{Math.abs(bal.gap) < 0.01 ? 'Solde justifié en comptabilité, écart 0,00 €' : `Écart de justification : ${eur(bal.gap, true)}`}</span>
            </div>
            <div className="mt-8 flex flex-wrap gap-5">
              <Quick icon={<BellRing size={19} />} label="Relancer" onClick={() => set('impayes')} badge={m.lateTenants.length} />
              <Quick icon={<RefreshCw size={19} />} label="Reverser" onClick={() => set('reversements')} badge={m.readyVirements} />
              <Quick icon={<Send size={19} />} label="Appels de fonds" onClick={() => go({ vue: 'encaissements', sous: 'appels' })} badge={callsToValidate} />
              <Quick icon={<BookOpen size={19} />} label="Comptabilité" onClick={() => set('compta')} />
              <Quick icon={<Download size={19} />} label="Documents" onClick={() => go({ vue: 'compta', sous: 'cloture', voir: 'documents' })} />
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
        <Mini label={`Encaissé en ${monthLabel(PERIOD).split(' ')[0]}`} value={<Count value={m.collected} format={(n) => eur(n)} />} sub={`${pct(m.collectionRate * 100, 0)} des loyers`} onClick={() => set('echeances')} />
        <Mini label="Impayés" value={<Count value={m.unpaid} format={(n) => eur(n)} />} sub={`${m.lateTenants.length} locataires`} alert onClick={() => set('impayes')} />
        <Mini label="À reverser" value={<Count value={m.toReverse} format={(n) => eur(n)} />} sub={`${m.readyVirements} virements prêts`} onClick={() => set('reversements')} />
        <Mini label="Appels de fonds en cours" value={<Count value={callsOpen} format={(n) => eur(n)} />} sub={callsToValidate ? `${callsToValidate} à valider` : 'aucun à valider'} onClick={() => go({ vue: 'encaissements', sous: 'appels' })} />
      </section>

      <div className="mt-10 mb-6 flex flex-wrap items-center justify-between gap-4">
        <Pills
          value={vue}
          onChange={(v) => go({ vue: v })}
          items={[
            { value: 'essentiel', label: 'Aujourd’hui' },
            { value: 'biens', label: 'Biens' },
            { value: 'encaissements', label: 'Encaissements et appels', count: m.lateTenants.length + callsToValidate },
            { value: 'proprietaires', label: 'Propriétaires', count: m.readyVirements },
            { value: 'compta', label: 'Comptabilité et documents' },
          ]}
        />
        <FinanceSearch go={go} />
      </div>

      <motion.div key={vue} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
        {vue === 'essentiel' && <Essentiel />}
        {vue === 'biens' && <BiensAccounts />}
        {vue === 'encaissements' && (
          <>
            {cur.sous !== 'appels' && <ObligationsPanel />}
            <div className="mb-5">
              <Seg
                value={cur.sous === 'impayes' || cur.sous === 'appels' ? cur.sous : 'echeances'}
                onChange={(x) => go({ vue: 'encaissements', sous: x })}
                items={[
                  { value: 'echeances', label: 'Échéances du mois' },
                  { value: 'impayes', label: 'Impayés', count: m.lateTenants.length },
                  { value: 'appels', label: 'Appels de fonds', count: callsToValidate },
                ]}
              />
            </div>
            {cur.sous === 'impayes' ? <Impayes /> : cur.sous === 'appels' ? <FundCallsView /> : <Echeances />}
          </>
        )}
        {vue === 'proprietaires' && (
          <>
            <div className="mb-5">
              <Seg
                value={cur.sous === 'releves' ? 'releves' : 'reversements'}
                onChange={(x) => go({ vue: 'proprietaires', sous: x })}
                items={[
                  { value: 'reversements', label: 'Reversements', count: m.readyVirements },
                  { value: 'releves', label: 'Relevés propriétaires' },
                ]}
              />
            </div>
            {cur.sous === 'releves' ? <Moteur /> : <Reversements />}
          </>
        )}

        {vue === 'compta' && (
          <ComptaHub
            tab={(cur.sous as ComptaTab) ?? 'controles'}
            voir={cur.voir}
            go={(t, w) => go({ vue: 'compta', sous: t, voir: w })}
            bankFeed={
              <>
                <div className="mb-4 flex justify-end">
                  <BankConnection />
                </div>
                <Flux />
              </>
            }
          />
        )}
      </motion.div>
    </div>
  )
}

/** Recherche dans Finances : mène directement au bon écran, sans connaître l'organisation. */
const DESTS: { label: string; keys: string; to: Nav }[] = [
  { label: 'Comptes des biens (par lot)', keys: 'biens lots compte lot comptabilite par bien solde disponible', to: { vue: 'biens' } },
  { label: 'Échéances du mois', keys: 'loyers appels quittances echeances', to: { vue: 'encaissements', sous: 'echeances' } },
  { label: 'Impayés et relances', keys: 'retard relance impayes locataires', to: { vue: 'encaissements', sous: 'impayes' } },
  { label: 'Appels de fonds aux propriétaires', keys: 'appels de fonds avance remboursement proprietaires', to: { vue: 'encaissements', sous: 'appels' } },
  { label: 'Obligations légales (vacance, Journal de Monaco)', keys: 'obligations habitat vacance journal monaco declaration', to: { vue: 'encaissements', sous: 'echeances' } },
  { label: 'Documents comptables (grand livre par lot, CAC…)', keys: 'documents grand livre balance cac commissaire pdf', to: { vue: 'compta', sous: 'cloture', voir: 'documents' } },
  { label: 'Reversements aux propriétaires', keys: 'reversements virements proprietaires', to: { vue: 'proprietaires', sous: 'reversements' } },
  { label: 'Relevés propriétaires', keys: 'releves comptes rendus gestion proprietaires', to: { vue: 'proprietaires', sous: 'releves' } },
  { label: 'Revenus de l’agence et honoraires', keys: 'honoraires revenus agence commissions', to: { vue: 'compta', sous: 'honoraires' } },
  { label: 'À contrôler', keys: 'controles revision anomalies a verifier', to: { vue: 'compta', sous: 'controles' } },
  { label: 'Opérations et factures', keys: 'operations factures fournisseurs flux', to: { vue: 'compta', sous: 'operations', voir: 'ops' } },
  { label: 'Fil du compte bancaire', keys: 'banque compte mandant mouvements fil', to: { vue: 'compta', sous: 'operations', voir: 'fil' } },
  { label: 'Relevés bancaires importés', keys: 'relevé releve bancaire import rapprochement', to: { vue: 'compta', sous: 'operations', voir: 'releves' } },
  { label: 'Comptes', keys: 'comptes balance grand livre', to: { vue: 'compta', sous: 'comptes', voir: 'comptes' } },
  { label: 'Journal comptable', keys: 'journal ecritures', to: { vue: 'compta', sous: 'comptes', voir: 'journal' } },
  { label: 'Régularisation des charges', keys: 'charges regularisation', to: { vue: 'compta', sous: 'comptes', voir: 'charges' } },
  { label: 'Indexation des loyers', keys: 'indexation revision loyers', to: { vue: 'compta', sous: 'comptes', voir: 'loyers' } },
  { label: 'TVA', keys: 'tva taxe declaration collectee deductible', to: { vue: 'compta', sous: 'tva' } },
  { label: 'Clôture du mois', keys: 'cloture mois periode', to: { vue: 'compta', sous: 'cloture', voir: 'cloture' } },
  { label: 'Exports et cabinet comptable', keys: 'exports fec acd sage quadra pennylane dext cabinet comptable', to: { vue: 'compta', sous: 'cloture', voir: 'exports' } },
]
const fold = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
function FinanceSearch({ go }: { go: (n: Nav) => void }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const words = fold(q).split(/\s+/).filter(Boolean)
  const hits = words.length ? DESTS.filter((d) => words.every((w) => fold(`${d.label} ${d.keys}`).includes(w))).slice(0, 6) : []
  const pick = (d: (typeof DESTS)[number]) => (go(d.to), setQ(''), setOpen(false))
  return (
    <div className="relative w-full sm:w-[280px]" data-testid="finance-search">
      <Search size={15} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-faint" />
      <input
        value={q}
        onChange={(e) => (setQ(e.target.value), setOpen(true))}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => e.key === 'Enter' && hits[0] && pick(hits[0])}
        placeholder="Rechercher : TVA, relevé, exports…"
        className="h-10 w-full rounded-full border border-line bg-white pr-4 pl-9 text-[13.5px] outline-none focus:border-brand"
      />
      <AnimatePresence>
        {open && hits.length > 0 && (
          <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} className="absolute top-12 right-0 left-0 z-30 rounded-2xl bg-white p-1.5 shadow-[var(--shadow-float)] ring-1 ring-line">
            {hits.map((d) => (
              <button key={d.label} onMouseDown={() => pick(d)} className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13.5px] hover:bg-frost">
                {d.label}
                <ChevronRight size={14} className="text-faint" />
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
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

interface Tx {
  id: string
  date: string
  amount: number
  title: string
  sub: string
  hue: number
  kind: 'in' | 'out'
  details: string[]
  live?: boolean
  to?: string
}

function Flux() {
  const m = useMetrics()
  const nav = useNavigate()
  const echeances = useStore((s) => s.echeances)
  const tenants = useStore((s) => s.tenants)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const leases = useStore((s) => s.leases)
  const feed = useStore((s) => s.bankFeed)
  const [open, setOpen] = useState<string | null>(null)
  const [limit, setLimit] = useState(4)
  const place = (id: string) => {
    const l = lots.find((x) => x.id === id)!
    return `${buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}`
  }
  const ref = (lotId: string) => `LM-${(leases.find((l) => l.lotId === lotId)?.ref ?? '').slice(-4)}`

  const groups = useMemo(() => {
    const txs: Tx[] = []
    feed.forEach((t) => {
      const tn = tenants.find((x) => x.id === t.tenantId)!
      txs.push({ id: t.id, date: TODAY, amount: t.amount, title: `${tn.firstName} ${tn.lastName}`, sub: `Loyer d’octobre · ${place(t.lotId)}`, hue: tn.hue, kind: 'in', live: true, to: `/biens/${t.lotId}`, details: [`Rapproché par la référence ${ref(t.lotId)} et le montant exact`, 'Échéance d’octobre soldée', 'Quittance envoyée au locataire'] })
    })
    echeances
      .filter((e) => e.period === PERIOD)
      .forEach((e) =>
        e.payments.forEach((p, i) => {
          const tn = tenants.find((x) => x.id === e.tenantId)!
          txs.push({ id: e.id + i, date: p.date, amount: p.amount, title: `${tn.firstName} ${tn.lastName}`, sub: `${p.mode === 'Prélèvement' ? 'Prélèvement' : 'Virement'} · ${place(e.lotId)}`, hue: tn.hue, kind: 'in', to: `/biens/${e.lotId}`, details: [p.mode === 'Prélèvement' ? 'Prélèvement SEPA émis par l’agence, encaissé à l’échéance' : `Rapproché par la référence ${ref(e.lotId)} et le montant`, p.amount >= e.rent + e.charges ? 'Échéance soldée, quittance envoyée' : 'Paiement partiel enregistré'] })
        }),
      )
    m.statements
      .filter((s) => s.rev.status === 'vire' || s.rev.status === 'en_cours')
      .forEach((s) => txs.push({ id: 'rv' + s.owner.id, date: s.rev.status === 'en_cours' ? TODAY : '2026-10-10', amount: -s.st.net, title: s.owner.name, sub: `Reversement d’octobre · ${s.st.lines.length} biens`, hue: s.owner.hue, kind: 'out', to: `/proprietaires/${s.owner.id}`, details: ['Virement SEPA émis depuis le compte mandant', 'Relevé de gestion envoyé au propriétaire'] }))
    const by = new Map<string, Tx[]>()
    txs.sort((a, b) => b.date.localeCompare(a.date) || Number(!!b.live) - Number(!!a.live)).forEach((t) => by.set(t.date, [...(by.get(t.date) ?? []), t]))
    return [...by.entries()]
  }, [feed, echeances, tenants, m.statements, lots])

  const label = (d: string) => (d === TODAY ? 'Aujourd’hui' : d === '2026-10-14' ? 'Hier' : capitalize(fmtDate(d, 'long').replace(' 2026', '')))

  return (
    <div className="space-y-6">
      {groups.slice(0, limit).map(([d, txs]) => {
        const sum = txs.reduce((a, t) => a + t.amount, 0)
        return (
          <section key={d}>
            <div className="mb-2 flex items-baseline justify-between px-2">
              <span className="text-[14px] font-bold">{label(d)}</span>
              <span className={cn('num text-[13px] font-semibold', sum >= 0 ? 'text-ok' : 'text-ink')}>
                {sum >= 0 ? '+' : '−'}
                {eur(Math.abs(sum))}
              </span>
            </div>
            <div className="card overflow-hidden">
              <AnimatePresence initial={false}>
                {txs.map((t) => {
                  const on = open === t.id
                  return (
                    <motion.div key={t.id} layout initial={t.live ? { opacity: 0, backgroundColor: 'rgba(31,107,255,0.12)' } : false} animate={{ opacity: 1, backgroundColor: 'rgba(255,255,255,0)' }} transition={{ duration: 1.2 }} className="border-b border-line last:border-0">
                      <button onClick={() => setOpen(on ? null : t.id)} className="flex w-full items-center gap-4 px-5 py-3.5 text-left hover:bg-mist/60">
                        <span className="relative">
                          <Avatar name={t.title} hue={t.hue} size={40} />
                          <span className={cn('absolute -right-1 -bottom-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white', t.kind === 'in' ? 'bg-ok text-white' : 'bg-navy text-white')}>{t.kind === 'in' ? <ArrowDownLeft size={11} strokeWidth={3} /> : <ArrowUpRight size={11} strokeWidth={3} />}</span>
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[14.5px] font-semibold">{t.title}</span>
                          <span className="block truncate text-[12.5px] text-muted">{t.sub}</span>
                        </span>
                        {t.live && <Status tone="brand">À l’instant</Status>}
                        <span className={cn('num w-28 text-right text-[15px] font-bold', t.kind === 'in' ? 'text-ok' : 'text-ink')}>
                          {t.kind === 'in' ? '+' : '−'}
                          {eur(Math.abs(t.amount), true)}
                        </span>
                        <ChevronDown size={16} className={cn('text-faint transition-transform', on && 'rotate-180')} />
                      </button>
                      <AnimatePresence>
                        {on && (
                          <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
                            <div className="flex flex-wrap items-end justify-between gap-3 bg-mist/70 px-5 py-4 pl-[76px]">
                              <div className="space-y-1.5">
                                {t.details.map((x) => (
                                  <div key={x} className="flex items-center gap-2 text-[13px] text-body">
                                    <Check size={14} className="text-brand" strokeWidth={2.6} /> {x}
                                  </div>
                                ))}
                              </div>
                              {t.to && (
                                <button onClick={() => nav(t.to!)} className="text-[13px] font-semibold text-brand">
                                  Ouvrir →
                                </button>
                              )}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.div>
                  )
                })}
              </AnimatePresence>
            </div>
          </section>
        )
      })}
      {groups.length > limit && (
        <button onClick={() => setLimit(limit + 4)} className="w-full rounded-2xl py-4 text-[14px] font-semibold text-brand hover:bg-white">
          Voir les jours précédents
        </button>
      )}
    </div>
  )
}
