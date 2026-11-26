import { motion } from 'motion/react'
import { ArrowRight, Check, Download, FileSpreadsheet, FileText, Scale, Send } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { feesHistory } from '../data/extra'
import { AGENCY, PERIOD } from '../data/seed'
import { baseLabels, r2 } from '../lib/finance'
import { eur, fmtDate, monthLabel, pct } from '../lib/format'
import { useMetrics, useStatementInput } from '../lib/selectors'
import { justify } from '../lib/justify'
import { useStore } from '../store/store'
import { Bars } from '../ui/charts'
import { Avatar, Button, Dialog, Pills, Status, Symbol, cn } from '../ui/kit'
import { Page } from '../ui/Shell'
import { BOOKS, JOURNALS, useLedger } from '../lib/ledger'

type Vue = 'tresorerie' | 'honoraires' | 'journal' | 'exports'

export default function Compta() {
  const [params, setParams] = useSearchParams()
  const vue = (params.get('vue') as Vue) ?? 'tresorerie'
  return (
    <Page width={1160}>
      <h1 className="text-[32px] leading-[1.1] font-extrabold tracking-[-0.035em]">Comptabilité</h1>
      <p className="mt-3 max-w-[680px] text-[15px] text-muted">Comptabilité mandant tenue automatiquement à partir des opérations. Chaque solde est justifié et chaque écriture est traçable.</p>
      <div className="mt-8 mb-8">
        <Pills
          value={vue}
          onChange={(v) => setParams(v === 'tresorerie' ? {} : { vue: v }, { replace: true })}
          items={[
            { value: 'tresorerie', label: 'Trésorerie et soldes' },
            { value: 'journal', label: 'Journal' },
            { value: 'exports', label: 'Exports' },
          ]}
        />
      </div>
      <motion.div key={vue} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
        {vue === 'tresorerie' && <Tresorerie />}
        {vue === 'journal' && <Journal />}
        {vue === 'exports' && <Exports />}
      </motion.div>
    </Page>
  )
}

export function useBalances() {
  const input = useStatementInput()
  const s = useStore()
  const feed = s.bankFeed
  return useMemo(() => {
    const j = justify({ input, owners: s.owners, leases: s.leases, echeances: s.echeances, reversements: s.reversements, invoices: s.invoices, lines: s.bankLines, statements: s.bankStatements })
    // Solde affiché = solde réel du dernier relevé importé ; la justification explique ce qu'il contient.
    return { ...j, total: j.bank, live: feed.length, delta: r2((j.last?.closing ?? 0) - (j.last?.opening ?? 0)) }
  }, [input, s.owners, s.leases, s.echeances, s.reversements, s.invoices, s.bankLines, s.bankStatements, feed])
}

export function Tresorerie() {
  const b = useBalances()
  const m = useMetrics()
  const ok = !b.pending && Math.abs(b.gap) < 0.01
  return (
    <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
      <div className="card p-7">
        <div className="flex items-center justify-between">
          <h2 className="text-[17px] font-bold">Justification du compte mandant</h2>
          <Status tone={ok ? 'ok' : 'warn'}>{b.pending ? 'En attente du relevé' : ok ? 'Justifié' : 'Écart à expliquer'}</Status>
        </div>
        <div className="mt-6 space-y-4">
          {b.lines.map((l) => (
            <div key={l.k} className="flex items-baseline justify-between gap-4 border-b border-line pb-4">
              <span>
                <span className="block text-[15px] text-ink">{l.k}</span>
                <span className="block text-[13px] text-faint">{l.sub}</span>
              </span>
              <span className="num text-[15px] font-semibold">{eur(l.v, true)}</span>
            </div>
          ))}
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-[15px] font-bold">Solde attendu</span>
            <span className="num text-[20px] font-bold">{eur(b.expected, true)}</span>
          </div>
        </div>
        <div className={cn('mt-6 flex items-center gap-3 rounded-2xl px-5 py-4', ok ? 'bg-ok-bg text-ok' : 'bg-warn-bg text-warn')}>
          <Scale size={19} />
          <div className="text-[14px]">
            <b className="font-semibold">Relevé du {b.last ? fmtDate(b.last.periodEnd) : '—'} : {eur(b.bank, true)}</b> · {b.pending ? `justification ${b.waiting}` : `écart ${eur(b.gap, true)}`}
            <div className="text-[13px] opacity-80">Recalculé à chaque import de relevé, facture ou paiement</div>
          </div>
        </div>
      </div>
      <div className="space-y-5">
        <div className="card p-6">
          <div className="text-[14px] text-muted">Locataires débiteurs</div>
          <div className="num mt-1 text-[28px] font-bold tracking-[-0.03em] text-crit">{eur(m.unpaid)}</div>
          <div className="text-[13px] text-muted">{m.lateTenants.length + m.partialCount} comptes</div>
        </div>
        <div className="card p-6">
          <div className="text-[14px] text-muted">Garantie financière</div>
          <div className="num mt-1 text-[24px] font-bold tracking-[-0.02em]">{eur(3_500_000)}</div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-gradient-to-r from-electric to-sky" style={{ width: `${Math.min(100, (b.bank / 3_500_000) * 100)}%` }} />
          </div>
          <div className="mt-1.5 text-[13px] text-muted">Fonds détenus pour compte de tiers : {Math.round((b.bank / 3_500_000) * 100)} % du plafond garanti (montant d’exemple)</div>
        </div>
        <div className="card p-6 text-[13px] leading-relaxed text-muted">Deux comptabilités séparées (gestion : un 467 par lot ; agence : honoraires et TVA), journaux BQ et OD en gestion, AC, VT, BQ, OD et CA en agence. Système revu avec le cabinet le 26/11/2026.</div>
      </div>
    </div>
  )
}

const useEntries = () => useLedger().entries

export function Journal() {
  const entries = useEntries()
  const [j, setJ] = useState('tous')
  const [limit, setLimit] = useState(20)
  const list = entries.filter((e) => j === 'tous' || e.book === j)
  return (
    <>
      <div className="mb-5">
        <Pills value={j} onChange={setJ} items={[{ value: 'tous', label: `Tout · journal ${JOURNALS.OD.toLowerCase()}`, count: entries.length }, ...(Object.keys(BOOKS) as (keyof typeof BOOKS)[]).map((k) => ({ value: k, label: BOOKS[k], count: entries.filter((e) => e.book === k).length }))]} />
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[820px] text-[14px]">
          <thead>
            <tr className="border-b border-line text-left text-[13px] font-semibold text-faint">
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
                <td><span className="rounded-md bg-frost px-2 py-0.5 font-mono text-[12px] font-semibold text-electric">{e.j}</span></td>
                <td className="max-w-[320px] truncate">{e.label}</td>
                <td className="text-[12px] text-muted"><span className="font-mono">{e.account}</span> <span className="text-faint">{e.accountName}</span></td>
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
    const rows = ['JournalCode;JournalLib;EcritureNum;EcritureDate;CompteNum;CompteLib;PieceRef;EcritureLib;Debit;Credit;IdEvenement', ...entries.map((e) => [e.j, JOURNALS[e.j], e.id, e.date.replace(/-/g, ''), e.account, e.accountName, e.piece, e.label, e.debit.toFixed(2).replace('.', ','), e.credit.toFixed(2).replace('.', ','), e.eventId].join(';'))]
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
    { t: 'Liste des virements à saisir', d: 'Reversements approuvés : bénéficiaire, IBAN, montant. Fichier SEPA : évolution prévue', icon: <Send size={20} />, act: () => toast({ title: 'Liste des virements prête', description: 'À saisir dans votre banque · aucun virement exécuté par LocMate' }) },
  ]
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {items.map((i) => (
        <button key={i.t} onClick={i.act} className="card card-hover flex items-center gap-4 p-6 text-left">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-frost text-brand">{i.icon}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">{i.t}</span>
            <span className="block text-[13px] text-muted">{i.d}</span>
          </span>
          <ArrowRight size={18} className="text-faint" />
        </button>
      ))}
    </div>
  )
}
