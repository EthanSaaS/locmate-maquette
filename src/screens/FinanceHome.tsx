/**
 * Finances › Accueil : où en est l'argent, et ce qu'il faut faire. Trois chiffres, une liste courte d'actions, rien d'autre.
 * Chaque action mène directement au bon écran, déjà filtré.
 */
import { ArrowDownLeft, ArrowRight, ArrowUpRight, BellRing, CalendarCheck, Check, Download, FileText, RefreshCw, Send, Tags } from 'lucide-react'
import type { ReactNode } from 'react'
import { PERIOD } from '../data/seed'
import { capitalize, eur, fmtDayMonth, monthLabel } from '../lib/format'
import { useMetrics } from '../lib/selectors'
import { useStore } from '../store/store'
import { Bar, Count, cn } from '../ui/kit'
import { useBalances } from './Compta'
import { useControls } from './ComptaHub'
import { useOperations } from './Operations'

export type FinanceGo = (vue: 'operations' | 'loyers' | 'proprietaires' | 'mois', sous?: string, filtre?: string) => void

export function FinanceHome({ go }: { go: FinanceGo }) {
  const m = useMetrics()
  const bal = useBalances()
  const ops = useOperations()
  const c = useControls()
  const last = useStore((s) => s.lastStatement)
  const closed = useStore((s) => s.closedPeriods.includes(PERIOD))
  const fundCalls = useStore((s) => s.fundCalls)
  const invoices = useStore((s) => s.invoices)
  const month = capitalize(monthLabel(PERIOD).split(' ')[0])
  const expected = m.called
  const toClassify = ops.filter((o) => o.state === 'atraiter').length
  const noFile = ops.filter((o) => o.state === 'justif').length
  const calls = fundCalls.filter((x) => x.status === 'a_valider').length
  const toPay = invoices.filter((i) => i.status === 'a_payer' || i.status === 'partiel')
  const todos: { key: string; n: number; icon: ReactNode; title: string; sub: string; tone: 'warn' | 'crit' | 'brand'; act: () => void }[] = [
    { key: 'classer', n: toClassify, icon: <Tags size={17} />, title: `${toClassify} opération${toClassify > 1 ? 's' : ''} à classer`, sub: 'Mouvements du relevé et factures à rattacher', tone: 'warn' as const, act: () => go('operations', undefined, 'atraiter') },
    { key: 'relancer', n: m.lateTenants.length, icon: <BellRing size={17} />, title: `${m.lateTenants.length} locataire${m.lateTenants.length > 1 ? 's' : ''} en retard`, sub: `${eur(m.unpaid)} à recouvrer`, tone: 'crit' as const, act: () => go('loyers', 'impayes') },
    { key: 'reverser', n: m.readyVirements, icon: <RefreshCw size={17} />, title: `${m.readyVirements} reversement${m.readyVirements > 1 ? 's' : ''} à valider`, sub: `${eur(m.toReverse)} pour les propriétaires`, tone: 'brand' as const, act: () => go('proprietaires') },
    { key: 'justif', n: noFile, icon: <FileText size={17} />, title: `${noFile} justificatif${noFile > 1 ? 's' : ''} manquant${noFile > 1 ? 's' : ''}`, sub: 'Factures payées sans pièce jointe', tone: 'crit' as const, act: () => go('operations', undefined, 'justif') },
    { key: 'appels', n: calls, icon: <Send size={17} />, title: `${calls} appel${calls > 1 ? 's' : ''} de fonds à envoyer`, sub: 'Propriétaires à solliciter pour une dépense', tone: 'brand' as const, act: () => go('loyers', 'appels') },
    { key: 'payer', n: toPay.length, icon: <ArrowUpRight size={17} />, title: `${toPay.length} facture${toPay.length > 1 ? 's' : ''} à payer`, sub: eur(toPay.reduce((a, i) => a + i.ttc - i.paid, 0)), tone: 'brand' as const, act: () => go('operations', undefined, 'attente') },
  ].filter((x) => x.n > 0)
  const shown = todos.slice(0, 5)

  return (
    <div className="space-y-5" data-testid="finance-home">
      <div className="grid gap-3 md:grid-cols-3">
        <Figure label="Sur le compte des propriétaires" value={<Count value={bal.total} format={(n) => eur(n)} />} sub={`Compte mandant · relevé du ${fmtDayMonth(last.date)}`} onClick={() => go('operations')} />
        <Figure label={`Loyers de ${month.toLowerCase()}`} value={<Count value={m.collected} format={(n) => eur(n)} />} sub={`encaissés sur ${eur(expected)} attendus`} onClick={() => go('loyers')}>
          <Bar value={expected ? (m.collected / expected) * 100 : 0} className="mt-3" tone="ok" />
        </Figure>
        <Figure label="À reverser aux propriétaires" value={<Count value={m.toReverse} format={(n) => eur(n)} />} sub={`${m.readyVirements} virement${m.readyVirements > 1 ? 's' : ''} prêt${m.readyVirements > 1 ? 's' : ''} à valider`} onClick={() => go('proprietaires')} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <section className="card p-6" data-testid="finance-todo">
          <h2 className="text-[17px] font-bold">À faire</h2>
          <p className="text-[13px] text-muted">Dans l’ordre où nous vous conseillons de les traiter.</p>
          <div className="mt-4 space-y-2">
            {shown.length === 0 && (
              <div className="flex items-center gap-3 rounded-2xl bg-ok-bg/60 px-4 py-4 text-[14px] font-semibold text-ok">
                <Check size={18} /> Tout est à jour.
              </div>
            )}
            {shown.map((t) => (
              <button key={t.key} onClick={t.act} className="group flex w-full items-center gap-3.5 rounded-2xl border border-line px-4 py-3 text-left transition hover:border-brand/40 hover:bg-frost/30" data-testid={`todo-${t.key}`}>
                <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', t.tone === 'crit' ? 'bg-crit-bg text-crit' : t.tone === 'warn' ? 'bg-warn-bg text-warn' : 'bg-frost text-brand')}>{t.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14.5px] font-semibold">{t.title}</span>
                  <span className="block truncate text-[12.5px] text-muted">{t.sub}</span>
                </span>
                <ArrowRight size={16} className="text-faint transition group-hover:translate-x-0.5 group-hover:text-brand" />
              </button>
            ))}
            {todos.length > shown.length && <div className="pt-1 text-[12.5px] text-muted">Et {todos.length - shown.length} autre{todos.length - shown.length > 1 ? 's' : ''} action{todos.length - shown.length > 1 ? 's' : ''} ensuite.</div>}
          </div>
        </section>

        <div className="space-y-5">
          <button onClick={() => go('mois', closed ? 'documents' : 'controles')} className="card card-hover flex w-full items-start gap-3.5 p-6 text-left" data-testid="month-card">
            <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', closed ? 'bg-ok-bg text-ok' : 'bg-frost text-brand')}>
              <CalendarCheck size={18} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15.5px] font-bold">Fin de mois · {month}</span>
              <span className="block text-[13px] text-muted">{closed ? 'Mois clôturé. Les documents du comptable sont prêts.' : c.ready ? 'Tous les contrôles sont validés : vous pouvez clôturer.' : `${c.checks.filter((x) => x.status !== 'valide').length} contrôle${c.checks.filter((x) => x.status !== 'valide').length > 1 ? 's' : ''} restant${c.checks.filter((x) => x.status !== 'valide').length > 1 ? 's' : ''} avant la clôture`}</span>
              <Bar value={(c.checks.filter((x) => x.status === 'valide').length / c.checks.length) * 100} className="mt-3" />
            </span>
          </button>
          <button onClick={() => go('mois', 'documents')} className="card card-hover flex w-full items-center gap-3.5 p-6 text-left" data-testid="export-accountant">
            <span className="btn-brand flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white">
              <Download size={18} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15.5px] font-bold">Exporter pour le comptable</span>
              <span className="block text-[13px] text-muted">Grand livre et balance par lot, relevés, écritures</span>
            </span>
          </button>
          <LastMoves go={go} />
        </div>
      </div>
    </div>
  )
}

function Figure({ label, value, sub, onClick, children }: { label: string; value: ReactNode; sub: string; onClick: () => void; children?: ReactNode }) {
  return (
    <button onClick={onClick} className="card card-hover p-6 text-left">
      <div className="text-[13px] font-medium text-muted">{label}</div>
      <div className="num mt-1.5 text-[30px] leading-tight font-bold tracking-[-0.03em]">{value}</div>
      <div className="mt-1 text-[12.5px] text-muted">{sub}</div>
      {children}
    </button>
  )
}

function LastMoves({ go }: { go: FinanceGo }) {
  const ops = useOperations().filter((o) => o.ref.type === 'line').slice(0, 4)
  return (
    <section className="card p-5">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[14.5px] font-bold">Derniers mouvements</span>
        <button onClick={() => go('operations')} className="text-[12.5px] font-semibold text-brand">
          Tout voir
        </button>
      </div>
      {ops.map((o) => (
        <div key={o.key} className="flex items-center gap-2.5 py-1.5 text-[13px]">
          <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-lg', o.amount > 0 ? 'bg-ok-bg text-ok' : 'bg-mist text-body')}>{o.amount > 0 ? <ArrowDownLeft size={13} /> : <ArrowUpRight size={13} />}</span>
          <span className="min-w-0 flex-1 truncate">{o.who}</span>
          <span className={cn('num font-semibold', o.amount > 0 && 'text-ok')}>
            {o.amount > 0 ? '+' : '−'}
            {eur(Math.abs(o.amount))}
          </span>
        </div>
      ))}
    </section>
  )
}
