import { motion } from 'motion/react'
import { ArrowRight, Check, Download, FileSpreadsheet, FileText, Scale, Send } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { feesHistory } from '../data/extra'
import { AGENCY, PERIOD } from '../data/seed'
import { baseLabels, r2 } from '../lib/finance'
import { eur, fmtDate, monthLabel, pct } from '../lib/format'
import { useMetrics } from '../lib/selectors'
import { useStore } from '../store/store'
import { Bars } from '../ui/charts'
import { Avatar, Button, Dialog, Pills, Status, Symbol, cn } from '../ui/kit'
import { Page } from '../ui/Shell'

type Vue = 'tresorerie' | 'honoraires' | 'journal' | 'exports'

export default function Compta() {
  const [params, setParams] = useSearchParams()
  const vue = (params.get('vue') as Vue) ?? 'tresorerie'
  return (
    <Page width={1160}>
      <h1 className="text-[36px] leading-[1.1] font-bold tracking-[-0.03em] md:text-[42px]">Comptabilité</h1>
      <p className="mt-3 max-w-[680px] text-[16px] text-muted">Comptabilité mandant tenue automatiquement à partir des opérations. Chaque solde est justifié et chaque écriture est traçable.</p>
      <div className="mt-8 mb-8">
        <Pills
          value={vue}
          onChange={(v) => setParams(v === 'tresorerie' ? {} : { vue: v }, { replace: true })}
          items={[
            { value: 'tresorerie', label: 'Trésorerie et soldes' },
            { value: 'honoraires', label: 'Honoraires' },
            { value: 'journal', label: 'Journal' },
            { value: 'exports', label: 'Exports' },
          ]}
        />
      </div>
      <motion.div key={vue} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
        {vue === 'tresorerie' && <Tresorerie />}
        {vue === 'honoraires' && <Honoraires />}
        {vue === 'journal' && <Journal />}
        {vue === 'exports' && <Exports />}
      </motion.div>
    </Page>
  )
}

export function useBalances() {
  const m = useMetrics()
  const leases = useStore((s) => s.leases)
  const feed = useStore((s) => s.bankFeed)
  return useMemo(() => {
    const owners = r2(m.statements.filter((s) => s.rev.status !== 'vire' && s.rev.status !== 'en_cours').reduce((a, s) => a + s.st.net, 0))
    const deposits = r2(leases.filter((l) => l.status === 'actif' || l.status === 'preavis').reduce((a, l) => a + l.deposit, 0))
    const fees = r2(m.statements.reduce((a, s) => a + s.st.commission + s.st.fees, 0))
    const charges = r2(m.statements.reduce((a, s) => a + s.st.chargesKept, 0))
    const total = r2(owners + deposits + fees + charges)
    const nDeposits = leases.filter((l) => l.status === 'actif' || l.status === 'preavis').length
    return { owners, deposits, fees, charges, total, live: feed.length, nDeposits }
  }, [m, leases, feed])
}

export function Tresorerie() {
  const b = useBalances()
  const m = useMetrics()
  const lines = [
    ['Comptes propriétaires · à reverser', b.owners, `${m.statements.length} comptes`],
    ['Dépôts de garantie détenus', b.deposits, 'Conservés, jamais reversés'],
    ['Honoraires d’octobre à prélever', b.fees, 'Facture d’honoraires à émettre'],
    ['Provisions sur charges', b.charges, 'Pour régularisation annuelle'],
  ] as const
  return (
    <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
      <div className="card p-7">
        <div className="flex items-center justify-between">
          <h2 className="text-[17px] font-bold">Justification du compte mandant</h2>
          <Status tone="ok">Équilibré</Status>
        </div>
        <div className="mt-6 space-y-4">
          {lines.map(([k, v, sub]) => (
            <div key={k} className="flex items-baseline justify-between gap-4 border-b border-line pb-4">
              <span>
                <span className="block text-[15px] text-ink">{k}</span>
                <span className="block text-[12.5px] text-faint">{sub}</span>
              </span>
              <span className="num text-[16px] font-semibold">{eur(v, true)}</span>
            </div>
          ))}
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-[15px] font-bold">Solde attendu</span>
            <span className="num text-[20px] font-bold">{eur(b.total, true)}</span>
          </div>
        </div>
        <div className="mt-6 flex items-center gap-3 rounded-2xl bg-ok-bg px-5 py-4 text-ok">
          <Scale size={19} />
          <div className="text-[14px]">
            <b className="font-semibold">Relevé bancaire : {eur(b.total, true)}</b> · écart 0,00 €
            <div className="text-[12.5px] text-ok/80">Contrôle quotidien après lecture du relevé</div>
          </div>
        </div>
      </div>
      <div className="space-y-5">
        <div className="card p-6">
          <div className="text-[13.5px] text-muted">Locataires débiteurs</div>
          <div className="num mt-1 text-[28px] font-bold tracking-[-0.03em] text-crit">{eur(m.unpaid)}</div>
          <div className="text-[13px] text-muted">{m.lateTenants.length + m.partialCount} comptes · suivis dans Encaissements</div>
        </div>
        <div className="card p-6">
          <div className="text-[13.5px] text-muted">Dépôts de garantie</div>
          <div className="num mt-1 text-[28px] font-bold tracking-[-0.03em]">{eur(b.deposits)}</div>
          <div className="text-[13px] text-muted">{b.nDeposits} dépôts rattachés à leur bail</div>
        </div>
        <div className="card p-6">
          <div className="text-[13.5px] text-muted">Garantie financière</div>
          <div className="num mt-1 text-[24px] font-bold tracking-[-0.02em]">{eur(3_500_000)}</div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-gradient-to-r from-electric to-sky" style={{ width: `${Math.min(100, (b.total / 3_500_000) * 100)}%` }} />
          </div>
          <div className="mt-1.5 text-[12.5px] text-muted">Fonds détenus pour compte de tiers : {Math.round((b.total / 3_500_000) * 100)} % du plafond garanti</div>
        </div>
        <div className="card p-6 text-[13px] leading-relaxed text-muted">Plan de comptes et schémas d’écritures d’exemple. La comptabilité mandant de production sera définie et validée avec un expert-comptable.</div>
      </div>
    </div>
  )
}

export function Honoraires() {
  const m = useMetrics()
  const mandates = useStore((s) => s.mandates)
  const toast = useStore((s) => s.toast)
  const [invoice, setInvoice] = useState(false)
  const [moved, setMoved] = useState(false)
  const rows = m.statements.map(({ owner, st }) => ({ owner, st, md: mandates.find((x) => x.ownerId === owner.id)! })).sort((a, b) => b.st.commission - a.st.commission)
  const ttc = r2(rows.reduce((a, r) => a + r.st.commission + r.st.fees, 0))
  const ht = r2(ttc / 1.2)
  const vat = r2(ttc - ht)
  const yoy = ((m.commissions - feesHistory[0].v) / feesHistory[0].v) * 100
  return (
    <>
      <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
        <div className="luminous rounded-[22px] border border-line p-7">
          <div className="text-[14px] font-medium text-muted">Honoraires et frais de gestion · {monthLabel(PERIOD)}</div>
          <div className="num mt-2 text-[44px] font-bold tracking-[-0.04em]">{eur(ttc, true)}</div>
          <div className="num mt-1 text-[14px] text-muted">
            {eur(ht, true)} HT · {eur(vat, true)} de TVA (20 %)
          </div>
          <div className="num mt-1 text-[13px] text-muted">
            dont honoraires {eur(m.commissions)} · frais prévus aux mandats {eur(ttc - m.commissions)}
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button variant="brand" icon={<FileText size={16} />} onClick={() => setInvoice(true)}>
              Voir la facture
            </Button>
            <Button icon={moved ? <Check size={16} /> : <Send size={16} />} disabled={moved} onClick={() => (setMoved(true), toast({ title: 'Honoraires transférés', description: `${eur(ttc, true)} du compte mandant vers le compte de l’agence · simulation` }))}>
              {moved ? 'Transféré' : 'Transférer vers l’agence'}
            </Button>
          </div>
        </div>
        <div className="card p-7">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[17px] font-bold">Honoraires · 12 derniers mois</h2>
            <Status tone="ok">+{yoy.toFixed(1).replace('.', ',')} % sur un an</Status>
          </div>
          <div className="mt-6">
            <Bars data={[...feesHistory.map((f) => ({ label: f.m, value: f.v })), { label: 'oct.', value: m.commissions }]} height={150} format={(n) => eur(n)} />
          </div>
        </div>
      </div>

      <h2 className="mt-10 mb-4 text-[17px] font-bold">Détail par mandat</h2>
      <div className="card overflow-hidden">
        <div className="hidden grid-cols-[1.6fr_1fr_0.6fr_0.8fr_0.8fr] gap-4 border-b border-line px-6 py-3.5 text-[12.5px] font-semibold text-faint md:grid">
          <span>Propriétaire</span>
          <span className="text-right">Assiette</span>
          <span className="text-right">Taux</span>
          <span className="text-right">HT</span>
          <span className="text-right">TTC</span>
        </div>
        {rows.map(({ owner, st, md }) => (
          <div key={owner.id} className="grid grid-cols-[1fr_auto] items-center gap-4 border-b border-line px-6 py-3.5 last:border-0 md:grid-cols-[1.6fr_1fr_0.6fr_0.8fr_0.8fr]">
            <span className="flex min-w-0 items-center gap-3">
              <Avatar name={owner.name} hue={owner.hue} size={32} square={owner.kind === 'societe'} />
              <span className="min-w-0">
                <span className="block truncate text-[14.5px] font-semibold">{owner.name}</span>
                <span className="block truncate text-[12px] text-faint">
                  {md.ref} · {baseLabels[md.base].toLowerCase()}
                  {md.cap ? ` · plafond ${eur(md.cap)}` : ''}
                  {md.fees.length ? ` · ${md.fees.map((f) => f.label.toLowerCase()).join(', ')}` : ''}
                </span>
              </span>
            </span>
            <span className="num hidden text-right text-[14px] text-muted md:block">{eur(md.base === 'cc_encaisse' ? st.collected : st.rentCollected)}</span>
            <span className="num hidden text-right text-[14px] md:block">{pct(md.rate, md.rate % 1 ? 1 : 0)}</span>
            <span className="num hidden text-right text-[14px] text-muted md:block">{eur(r2((st.commission + st.fees) / 1.2), true)}</span>
            <span className="num text-right text-[14.5px] font-semibold">{eur(st.commission + st.fees, true)}</span>
          </div>
        ))}
      </div>
      <p className="mt-4 text-[12.5px] text-faint">Honoraires calculés sur les loyers réellement encaissés, selon le taux, l’assiette, les plafonds et les frais prévus à chaque mandat. Règles paramétrables dans Paramètres.</p>

      <Dialog open={invoice} onClose={() => setInvoice(false)} width={640}>
        <div className="-m-8 bg-mist p-8">
          <div className="rounded-[18px] bg-white p-9 text-[13px] text-body shadow-[0_20px_60px_-30px_rgba(10,79,224,0.4)] ring-1 ring-line">
            <div className="h-1 -mx-9 -mt-9 mb-8 rounded-t-[18px] bg-gradient-to-r from-electric to-sky" />
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <Symbol size={30} />
                <div className="text-[11px] leading-tight">
                  <div className="font-semibold text-ink">{AGENCY.legal}</div>
                  {AGENCY.address}
                </div>
              </div>
              <div className="text-right text-[11px] text-muted">
                Facture HON-2026-10
                <br />
                Émise le {fmtDate('2026-10-20', 'long')}
              </div>
            </div>
            <h2 className="mt-8 text-[22px] font-bold tracking-[-0.02em] text-ink">Honoraires de gestion · octobre 2026</h2>
            <p className="mt-1 text-[12px] text-muted">Prélevés sur le compte mandant, conformément aux mandats de gestion.</p>
            <div className="mt-6 divide-y divide-line">
              {rows.slice(0, 6).map(({ owner, st }) => (
                <div key={owner.id} className="flex justify-between py-2">
                  <span>{owner.name}</span>
                  <span className="num">{eur(r2((st.commission + st.fees) / 1.2), true)}</span>
                </div>
              ))}
              <div className="flex justify-between py-2 text-muted">
                <span>{rows.length - 6} autres mandats</span>
                <span className="num">{eur(r2(rows.slice(6).reduce((a, r) => a + r.st.commission + r.st.fees, 0) / 1.2), true)}</span>
              </div>
            </div>
            <div className="mt-4 ml-auto w-64 space-y-1.5">
              <div className="flex justify-between"><span className="text-muted">Total HT</span><span className="num">{eur(ht, true)}</span></div>
              <div className="flex justify-between"><span className="text-muted">TVA 20 %</span><span className="num">{eur(vat, true)}</span></div>
              <div className="flex justify-between border-t border-ink pt-2 text-[15px] font-bold text-ink"><span>Total TTC</span><span className="num">{eur(ttc, true)}</span></div>
            </div>
            <p className="mt-8 text-center text-[10.5px] text-faint">Document de démonstration · données fictives</p>
          </div>
          <div className="mt-5 flex justify-end gap-3">
            <Button onClick={() => toast({ title: 'Facture téléchargée', description: 'HON-2026-10.pdf · simulation' })} icon={<Download size={16} />}>
              PDF
            </Button>
            <Button variant="brand" onClick={() => setInvoice(false)}>
              Fermer
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  )
}

interface Entry {
  date: string
  j: 'BQ' | 'HO' | 'AC' | 'VI' | 'AG'
  piece: string
  label: string
  account: string
  debit: number
  credit: number
}

function useEntries() {
  const m = useMetrics()
  const echeances = useStore((s) => s.echeances)
  const tenants = useStore((s) => s.tenants)
  const lots = useStore((s) => s.lots)
  const expenses = useStore((s) => s.expenses)
  return useMemo(() => {
    const out: Entry[] = []
    echeances
      .filter((e) => e.period === PERIOD)
      .forEach((e) => {
        const t = tenants.find((x) => x.id === e.tenantId)!
        e.payments.forEach((p, i) => out.push({ date: p.date, j: 'BQ', piece: `BQ-${e.lotId}-${i}`, label: `Loyer octobre · ${t.lastName}`, account: `411 ${t.lastName.toUpperCase()}`, debit: 0, credit: p.amount }))
      })
    m.statements.forEach(({ owner, st }) => st.commission && out.push({ date: '2026-10-15', j: 'HO', piece: `HO-${owner.id}`, label: `Honoraires octobre · ${owner.name}`, account: `467 ${owner.id.toUpperCase()}`, debit: st.commission, credit: 0 }))
    // Chaque facture est passée au compte de celui qui la supporte
    expenses.forEach((x) => {
      const lot = lots.find((l) => l.id === x.lotId)
      const tn = tenants.find((t) => t.id === lot?.tenantId)
      const account = x.nature === 'agence' ? '615 FRAIS PROPRES AGENCE' : x.nature === 'recuperable' ? `411 ${tn?.lastName.toUpperCase() ?? 'LOCATAIRE'} (à refacturer)` : `467 ${x.ownerId.toUpperCase()}`
      out.push({ date: x.date, j: x.nature === 'agence' ? 'AG' : 'AC', piece: `AC-${x.id}`, label: `${x.label} · ${x.supplier}${x.ticketId ? ' · intervention' : ''}`, account, debit: x.amount, credit: 0 })
    })
    m.statements.filter((s) => s.rev.status === 'vire' || s.rev.status === 'en_cours').forEach(({ owner, st }) => out.push({ date: '2026-10-10', j: 'VI', piece: `VIR-${owner.id}`, label: `Reversement octobre · ${owner.name}`, account: `467 ${owner.id.toUpperCase()}`, debit: st.net, credit: 0 }))
    return out.sort((a, b) => b.date.localeCompare(a.date))
  }, [m, echeances, tenants, expenses, lots])
}

export function Journal() {
  const entries = useEntries()
  const [j, setJ] = useState('tous')
  const [limit, setLimit] = useState(20)
  const list = entries.filter((e) => j === 'tous' || e.j === j)
  return (
    <>
      <div className="mb-5">
        <Pills value={j} onChange={setJ} items={[{ value: 'tous', label: 'Tous', count: entries.length }, { value: 'BQ', label: 'Banque' }, { value: 'HO', label: 'Honoraires' }, { value: 'AC', label: 'Factures' }, { value: 'AG', label: 'Frais agence' }, { value: 'VI', label: 'Reversements' }]} />
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[820px] text-[13.5px]">
          <thead>
            <tr className="border-b border-line text-left text-[12.5px] font-semibold text-faint">
              <th className="px-6 py-3.5 font-semibold">Date</th>
              <th className="font-semibold">Journal</th>
              <th className="font-semibold">Libellé</th>
              <th className="font-semibold">Compte</th>
              <th className="text-right font-semibold">Débit</th>
              <th className="px-6 text-right font-semibold">Crédit</th>
            </tr>
          </thead>
          <tbody>
            {list.slice(0, limit).map((e, i) => (
              <tr key={i} className="border-b border-line last:border-0">
                <td className="num px-6 py-3 text-muted">{fmtDate(e.date, 'numeric')}</td>
                <td><span className="rounded-md bg-frost px-2 py-0.5 font-mono text-[11px] font-semibold text-electric">{e.j}</span></td>
                <td className="max-w-[320px] truncate">{e.label}</td>
                <td className="font-mono text-[12px] text-muted">{e.account}</td>
                <td className="num text-right">{e.debit ? eur(e.debit, true) : ''}</td>
                <td className="num px-6 text-right">{e.credit ? eur(e.credit, true) : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {list.length > limit && (
          <button onClick={() => setLimit(limit + 50)} className="w-full py-4 text-[14px] font-semibold text-brand hover:bg-mist">
            Afficher plus · {list.length - limit} écritures
          </button>
        )}
      </div>
    </>
  )
}

export function Exports() {
  const entries = useEntries()
  const toast = useStore((s) => s.toast)
  const csv = () => {
    const rows = ['Date;Journal;Pièce;Libellé;Compte;Débit;Crédit', ...entries.map((e) => [e.date, e.j, e.piece, e.label, e.account, e.debit.toFixed(2).replace('.', ','), e.credit.toFixed(2).replace('.', ',')].join(';'))]
    try {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob(['﻿' + rows.join('\n')], { type: 'text/csv;charset=utf-8' }))
      a.download = 'locmate-ecritures-octobre-2026.csv'
      a.click()
    } catch {}
    toast({ title: `${entries.length} écritures exportées`, description: 'Format CSV compatible avec les logiciels comptables' })
  }
  const items = [
    { t: 'Écritures pour l’expert-comptable', d: 'CSV ou format FEC, période au choix', icon: <FileSpreadsheet size={20} />, act: csv },
    { t: 'Balance des comptes mandants', d: 'Propriétaires, locataires, dépôts', icon: <Scale size={20} />, act: () => toast({ title: 'Balance générée', description: 'Simulation' }) },
    { t: 'Grand livre par propriétaire', d: 'Un PDF par mandant, prêt à transmettre', icon: <FileText size={20} />, act: () => toast({ title: '22 grands livres générés', description: 'Simulation' }) },
    { t: 'Fichier de virements SEPA', d: 'Format pain.001, à déposer en banque ou via EBICS', icon: <Send size={20} />, act: () => toast({ title: 'Fichier SEPA généré', description: 'virements-2026-10-20.xml · simulation' }) },
  ]
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {items.map((i) => (
        <button key={i.t} onClick={i.act} className="card card-hover flex items-center gap-4 p-6 text-left">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-frost text-brand">{i.icon}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15.5px] font-semibold">{i.t}</span>
            <span className="block text-[13px] text-muted">{i.d}</span>
          </span>
          <ArrowRight size={18} className="text-faint" />
        </button>
      ))}
    </div>
  )
}
