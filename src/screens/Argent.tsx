import { AnimatePresence, motion } from 'motion/react'
import { ArrowDownLeft, ArrowUpRight, BellRing, BookOpen, Check, ChevronDown, Download, Receipt, RefreshCw, Upload } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { PERIOD, TODAY } from '../data/seed'
import { capitalize, eur, fmtDate, fmtDayMonth, monthLabel, pct } from '../lib/format'
import { BankImportDialog } from '../ui/BankImport'
import { VatOverview } from '../ui/Vat'
import { useMetrics } from '../lib/selectors'
import { useStore } from '../store/store'
import { Area } from '../ui/charts'
import { Avatar, Count, Pills, Status, cn } from '../ui/kit'
import { useBalances, Exports, Honoraires, Journal, Tresorerie } from './Compta'
import { BankConnection, Echeances, Impayes } from './Encaissements'
import { Reversements } from './Finances'
import { Essentiel } from './Essentiel'
import { Moteur } from './Moteur'
import { AgencyRevenue, useAgencyRevenue } from './Agence'
import { Cloture, Comptes, Factures, Rapprochement, Regularisation, Revisions } from './ComptaPlus'

type Vue = 'essentiel' | 'flux' | 'impayes' | 'echeances' | 'reversements' | 'calculs' | 'tva' | 'honoraires' | 'agence' | 'compta'

export default function Argent() {
  const [params, setParams] = useSearchParams()
  const vue = (params.get('vue') as Vue) ?? 'essentiel'
  const nav = useNavigate()
  const m = useMetrics()
  const bal = useBalances()
  const feed = useStore((s) => s.bankFeed)
  const lastStatement = useStore((s) => s.lastStatement)
  const vatOn = useStore((s) => s.features.tva)
  const [importing, setImporting] = useState(false)
  const today = feed.reduce((a, t) => a + t.amount, 0) + 9120
  const agency = useAgencyRevenue()
  const set = (v: Vue) => setParams(v === 'essentiel' ? {} : { vue: v }, { replace: true })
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
              <span className="num inline-flex items-center gap-1 rounded-full bg-ok-bg px-3 py-1 text-[13px] font-semibold text-ok">
                <ArrowDownLeft size={14} /> +{eur(today)} au dernier relevé
              </span>
              <button onClick={() => setImporting(true)} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[13px] font-semibold text-brand shadow-sm hover:bg-frost">
                <Upload size={13} /> Importer un relevé
              </button>
              <span className="text-[13px] text-muted">Solde justifié en comptabilité, écart 0,00 €</span>
            </div>
            <div className="mt-8 flex flex-wrap gap-5">
              <Quick icon={<BellRing size={19} />} label="Relancer" onClick={() => set('impayes')} badge={m.lateTenants.length} />
              <Quick icon={<RefreshCw size={19} />} label="Reverser" onClick={() => set('reversements')} badge={m.readyVirements} />
              <Quick icon={<Receipt size={19} />} label="Revenus agence" onClick={() => set('agence')} />
              <Quick icon={<BookOpen size={19} />} label="Comptabilité" onClick={() => set('compta')} />
              <Quick icon={<Download size={19} />} label="Exporter" onClick={() => set('compta')} />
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
        <Mini label="Impayés" value={eur(m.unpaid)} sub={`${m.lateTenants.length} locataires`} alert onClick={() => set('impayes')} />
        <Mini label="À reverser" value={eur(m.toReverse)} sub={`${m.readyVirements} virements prêts`} onClick={() => set('reversements')} />
        <Mini label="Revenus de l’agence" value={eur(agency.totalHT)} sub="HT · gestion, location, travaux" onClick={() => set('agence')} />
      </section>

      <div className="mt-10 mb-6 flex flex-wrap items-center justify-between gap-4">
        <Pills
          value={vue}
          onChange={set}
          items={[
            { value: 'essentiel', label: 'L’essentiel' },
            { value: 'flux', label: 'Flux' },
            { value: 'impayes', label: 'Impayés', count: m.lateTenants.length },
            { value: 'echeances', label: 'Échéances' },
            { value: 'reversements', label: 'Reversements', count: m.readyVirements },
            { value: 'calculs', label: 'Relevés & calculs' },
            ...(vatOn ? [{ value: 'tva' as Vue, label: 'TVA' }] : []),
            { value: 'honoraires', label: 'Honoraires' },
            { value: 'agence', label: 'Revenus agence' },
            { value: 'compta', label: 'Comptabilité' },
          ]}
        />
        {vue === 'flux' && <BankConnection />}
      </div>

      <motion.div key={vue} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
        {vue === 'essentiel' && <Essentiel />}
        {vue === 'flux' && <Flux />}
        {vue === 'impayes' && <Impayes />}
        {vue === 'echeances' && <Echeances />}
        {vue === 'reversements' && <Reversements />}
        {vue === 'calculs' && <Moteur />}
        {vue === 'tva' && vatOn && <VatOverview />}
        {vue === 'honoraires' && <Honoraires />}
        {vue === 'agence' && <AgencyRevenue />}
        {vue === 'compta' && <Compta />}
      </motion.div>
    </div>
  )
}

function Compta() {
  const [v, setV] = useState('tresorerie')
  return (
    <>
      <div className="mb-6">
        <Pills
          value={v}
          onChange={setV}
          items={[
            { value: 'tresorerie', label: 'Justification' },
            { value: 'comptes', label: 'Comptes' },
            { value: 'rappro', label: 'Rapprochement' },
            { value: 'factures', label: 'Factures' },
            { value: 'charges', label: 'Charges' },
            { value: 'revisions', label: 'Révisions' },
            { value: 'cloture', label: 'Clôture' },
            { value: 'journal', label: 'Journal' },
            { value: 'exports', label: 'Exports' },
          ]}
        />
      </div>
      {v === 'tresorerie' && <Tresorerie />}
      {v === 'comptes' && <Comptes />}
      {v === 'rappro' && <Rapprochement />}
      {v === 'factures' && <Factures />}
      {v === 'charges' && <Regularisation />}
      {v === 'revisions' && <Revisions />}
      {v === 'cloture' && <Cloture />}
      {v === 'journal' && <Journal />}
      {v === 'exports' && <Exports />}
    </>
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
