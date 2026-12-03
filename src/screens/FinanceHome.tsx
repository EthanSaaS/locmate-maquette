/**
 * Accueil des Finances. En cours de mois : « Ce qui demande votre attention » (ce que LocMate a vu au relevé,
 * rangé en à valider, à décider, à compléter, en attente d'un tiers), le mois en cours et l'argent du mois.
 * Rien ne bloque : chaque élément se traite aussi dans Opérations ou Loyers, et ce qui reste ouvert est reporté.
 * Mois clôturé : le bilan du mois (chiffres définitifs, comparaison, ce qui est reporté, documents).
 */
import { ed } from '../lib/edition'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, Check, ChevronDown, FileText, Lock, RotateCcw, Upload } from 'lucide-react'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { MATCH_LABEL, type BankLine, type Match } from '../data/accounting'
import { PERIOD, TODAY, addDays, addMonths, daysBetween } from '../data/seed'
import type { Echeance } from '../data/types'
import { coverOf, dueOf, lotStatement, monthlyOf, monthsOf, paidOf, paymentGap, r2, statusOf, totalOf } from '../lib/finance'
import { eur, fmtDate, fmtDayMonth, monthLabel, pct } from '../lib/format'
import { useMetrics, useStatementInput } from '../lib/selectors'
import { useStore } from '../store/store'
import { BankImportDialog } from '../ui/BankImport'
import { useDepositsToSettle } from '../ui/Deposit'
import { Button, Mate, type MateMood, Status, cn } from '../ui/kit'
import { OpSheet, type Ref } from './ComptaHub'
import { relanceState } from '../lib/relances'
import { statementCoverage } from '../lib/statements'
import { useMonthCalendar } from '../lib/monthCalendar'

export type FinanceGo = (n: { vue: 'accueil' | 'operations' | 'loyers' | 'proprietaires' | 'mois'; sous?: string; voir?: string; filtre?: string }) => void

/** Nom du mois affiché, et « d’octobre » / « de septembre ». */
const monthOf = () => monthLabel(PERIOD).split(' ')[0]
const dMonth = () => (/^[aeiouyàâéèêëîïôûüh]/i.test(monthOf()) ? `d’${monthOf()}` : `de ${monthOf()}`)

/** Tout ce qui attend une action, calculé à partir des données : rien n'est stocké à part. */
export function useAttention() {
  const lines = useStore((s) => s.bankLines)
  const invoices = useStore((s) => s.invoices)
  const echeances = useStore((s) => s.echeances)
  const reversements = useStore((s) => s.reversements)
  const fundCalls = useStore((s) => s.fundCalls)
  return useMemo(() => {
    const ready = lines.filter((l) => l.status === 'a_verifier' && l.suggestion && !l.suggestion.doubt)
    const decideLines = lines.filter((l) => (l.status === 'a_verifier' && l.suggestion?.doubt) || l.status === 'non_identifie')
    const gaps = echeances.filter((e) => e.period <= PERIOD && !e.arrangement && paymentGap(e)?.kind === 'un_mois')
    const complete = invoices.filter((i) => (!i.file || i.number === 'À compléter') && i.status !== 'a_verifier')
    const declared = echeances.flatMap((e) => e.payments.filter((p) => p.confirmed === false).map((p) => ({ e, p })))
    const transfers = reversements.filter((r) => r.status === 'en_cours')
    const calls = fundCalls.filter((c) => c.status === 'envoye')
    return {
      ready,
      decide: [...decideLines.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)).map((l) => ({ type: 'line' as const, id: l.id, l })), ...gaps.map((e) => ({ type: 'gap' as const, id: e.id, e }))],
      complete,
      waiting: { declared, transfers, calls, count: declared.length + transfers.length + calls.length },
    }
  }, [lines, invoices, echeances, reversements, fundCalls])
}

export function FinanceHome({ go }: { go: FinanceGo }) {
  const closed = useStore((s) => s.closedPeriods.includes(PERIOD))
  // Pas de mois « terminé » (29/11/2026) : le rapprochement validé se coche dans la frise
  void closed
  return <OpenHome go={go} />
}

// ── En cours de mois ──────────────────────────────────────────────
function OpenHome({ go }: { go: FinanceGo }) {
  const a = useAttention()
  const [open, setOpen] = useState<Ref | null>(null)
  const [importing, setImporting] = useState(false)
  const cov = statementCoverage(useStore((s) => s.bankStatements), useStore((s) => s.statementFrequency))
  const total = a.ready.length + a.decide.length + a.complete.length + a.waiting.count + (cov.late ? 1 : 0)
  const close = a.decide.length + a.complete.length
  const pending = useStore((s) => s.pendingStatement)
  // Démo : tant que le relevé n'est pas importé, rien n'est encore préparé
  const todo = pending ? 0 : a.ready.length + a.decide.length + a.complete.length
  return (
    <div data-testid="finance-home">
      <MonthTimeline />
      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <div>
          <StatementFlow todo={todo} late={cov.late} onImport={() => setImporting(true)} />
          {/* Ce qui découle du relevé : présent seulement tant qu'il reste quelque chose à faire */}
          {todo > 0 && (
            <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }} className="relative mt-3 pl-7" data-testid="attention">
              <span className="absolute top-0 bottom-4 left-[13px] w-0.5 rounded-full bg-[repeating-linear-gradient(to_bottom,#c9d3e6_0_6px,transparent_6px_11px)]" aria-hidden />
              {(
                <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-[12px] font-bold tracking-[0.07em] text-faint uppercase">Ce qui demande votre attention</span>
                  <span className="text-[13px] text-muted">
                    {todo} élément{todo > 1 ? 's' : ''} · rien ne bloque
                  </span>
                </div>
              )}
              <div className="space-y-3">
                <ReadyCard lines={a.ready} go={go} onOpen={setOpen} />
                <ToTreat a={a} go={go} />
                <WaitingCard w={a.waiting} />
              </div>
            </motion.div>
          )}
          {/* Le tableau de bord suit : il remonte quand tout est traité */}
          <div className="mt-5">
            <MoneyAndWeek go={go} part="money" />
          </div>
          {todo === 0 && !pending && (
            <div className="mt-5">
              <WaitingCard w={a.waiting} />
            </div>
          )}
        </div>
        <div className="space-y-5">
          <MoneyAndWeek go={go} part="week" />
        </div>
      </div>
      <OpSheet r={open} onClose={() => setOpen(null)} />
      <BankImportDialog open={importing} onClose={() => setImporting(false)} />
    </div>
  )
}

/** Du relevé à la compta : relevé importé → reconnu automatiquement → ce qui reste à traiter (ou « tout est à jour »). */
function StatementFlow({ todo, late, onImport }: { todo: number; late: boolean; onImport: () => void }) {
  const statements = useStore((s) => s.bankStatements)
  const lines = useStore((s) => s.bankLines)
  const freq = useStore((s) => s.statementFrequency)
  const cov = statementCoverage(statements, freq)
  const last = [...statements].filter((x) => x.accountId === 'ba-mandant').sort((x, y) => x.periodEnd.localeCompare(y.periodEnd)).pop()
  const ofLast = last ? lines.filter((l) => l.statementId === last.id) : lines
  const auto = ofLast.filter((l) => l.status === 'identifie').length
  const pending = useStore((s) => s.pendingStatement)
  const done = todo === 0 && !pending
  const steps: { n: number; t: string; s: string; st: 'done' | 'now' | 'warn' | 'todo' }[] = pending ? [
    { n: 1, t: 'Relevé à importer', s: `${pending.statement.file} · ${pending.lines.length} lignes`, st: 'now' },
    { n: 2, t: 'Reconnu par LocMate', s: 'automatique, à l’import', st: 'todo' },
    { n: 3, t: 'À vérifier par vous', s: 'ce qui reste, ici même', st: 'todo' },
  ] : [
    { n: 1, t: late ? 'Relevé à importer' : 'Relevé importé', s: late ? `attendu le ${fmtDayMonth(cov.nextExpected)}` : last ? `au ${fmtDayMonth(last.periodEnd)} · ${ofLast.length} lignes` : '—', st: late ? 'warn' : 'done' },
    { n: 2, t: 'Reconnu par LocMate', s: `${auto} ligne${auto > 1 ? 's' : ''} reconnue${auto > 1 ? 's' : ''}`, st: 'done' },
    { n: 3, t: done ? 'Tout est à jour' : 'À vérifier par vous', s: done ? 'rien en attente' : `${todo} élément${todo > 1 ? 's' : ''} ci-dessous`, st: done ? 'done' : 'now' },
  ]
  return (
    <section className={cn('card p-5', done && 'ring-1 ring-ok/30')} data-testid="statement-flow">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="relative pl-[78px]">
          <span className="absolute top-1 left-0"><Mate width={62} mood={done ? 'content' : pending ? 'regarde' : late ? 'surpris' : 'concentre'} /></span>
          <div className="text-[12px] font-bold tracking-[0.07em] text-faint uppercase">Votre relevé bancaire</div>
          <div className="mt-1 text-[18px] font-bold">
            {pending ? `Votre relevé au ${fmtDayMonth(pending.statement.periodEnd)} est arrivé` : late ? `Le relevé attendu le ${fmtDayMonth(cov.nextExpected)} n’est pas encore importé` : done ? `Relevé du ${last ? fmtDayMonth(last.periodEnd) : '—'} entièrement traité` : `Relevé du ${last ? fmtDayMonth(last.periodEnd) : '—'} : LocMate a fait le tri, il reste ${todo} élément${todo > 1 ? 's' : ''}`}
          </div>
          <div className="text-[13.5px] text-muted">{pending ? 'Importez-le : LocMate lit les opérations, reconnaît les paiements et vous prépare ce qui demande votre attention.' : late ? 'Tant qu’il manque, aucune relance ne part au-delà du dernier relevé.' : `Prochain relevé attendu le ${fmtDayMonth(cov.nextExpected)} · importez-le, LocMate fait le reste.`}</div>
        </div>
        <Button size={pending ? 'lg' : 'sm'} variant={late || pending ? 'brand' : 'secondary'} icon={<Upload size={pending ? 16 : 14} />} onClick={onImport} data-testid="flow-import">
          {pending ? 'Importer le relevé' : 'Importer un relevé'}
        </Button>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {steps.map((x, i) => (
          <div key={x.n} className="relative">
            <div className={cn('flex h-full items-center gap-3 rounded-2xl px-3.5 py-3', x.st === 'done' ? 'bg-ok-bg/60' : x.st === 'warn' ? 'bg-warn-bg' : x.st === 'todo' ? 'border border-dashed border-line-strong bg-white' : 'bg-frost ring-2 ring-brand/60')}>
              <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[13px] font-bold', x.st === 'done' ? 'bg-ok text-white' : x.st === 'warn' ? 'bg-[#f79009] text-white' : x.st === 'todo' ? 'bg-mist text-faint' : 'bg-brand text-white')}>{x.st === 'done' ? <Check size={15} strokeWidth={3} /> : x.n}</span>
              <span className="min-w-0">
                <b className="block text-[14px] leading-tight">{x.t}</b>
                <span className="block truncate text-[12.5px] text-muted">{x.s}</span>
              </span>
            </div>
            {i < steps.length - 1 && <ArrowRight size={14} className="absolute top-1/2 -right-[11px] z-10 -translate-y-1/2 rounded-full bg-white text-faint" />}
          </div>
        ))}
      </div>
    </section>
  )
}

function CardHead({ tone, tag, title, sub, link, right, mate }: { tone: 'ok' | 'warn' | 'crit' | 'neutral'; tag: string; title: ReactNode; sub?: ReactNode; link?: () => void; right?: ReactNode; mate?: MateMood }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className={cn('min-w-0', mate && 'relative pl-[70px]')}>
        {mate && <span className="absolute top-1 left-0"><Mate width={56} mood={mate} /></span>}
        <div className={cn('text-[11.5px] font-bold tracking-[0.06em] uppercase', { ok: 'text-ok', warn: 'text-warn', crit: 'text-crit', neutral: 'text-muted' }[tone])}>{tag}</div>
        <div className="mt-0.5 text-[16px] font-bold">{title}</div>
        {(sub || link) && (
          <div className="text-[13px] text-muted">
            {sub}
            {link && (
              <>
                {sub ? ' · ' : ''}
                <button onClick={link} className="font-semibold text-brand hover:underline" data-testid="see-in-ops">
                  Voir dans Opérations
                </button>
              </>
            )}
          </div>
        )}
      </div>
      {right}
    </div>
  )
}

function ReadyCard({ lines, go, onOpen }: { lines: BankLine[]; go: FinanceGo; onOpen: (r: Ref) => void }) {
  const resolveLine = useStore((s) => s.resolveLine)
  const toast = useStore((s) => s.toast)
  const describe = useDescribe()
  if (!lines.length) return null
  const sum = r2(lines.reduce((x, l) => x + l.amount, 0))
  const accept = () => {
    lines.forEach((l) => resolveLine(l.id, matchOf(l.suggestion!)))
    toast({ title: `${lines.length} opération${lines.length > 1 ? 's' : ''} rapprochée${lines.length > 1 ? 's' : ''}`, description: 'Propositions de LocMate validées · comptabilité mise à jour' })
  }
  return (
    <section className="card p-5" data-testid="att-ready">
      <CardHead
        tone="ok"
        tag={`Prêt à valider · ${lines.length}`}
        title="LocMate a tout préparé, vous vérifiez en un coup d’œil"
        sub="Correspondances sûres. Rien n’est validé sans votre clic."
        link={() => go({ vue: 'operations', filtre: 'atraiter' })}
        right={
          <Button variant="brand" size="sm" icon={<Check size={14} />} onClick={accept} data-testid="att-accept-all">
            Tout valider · {lines.length}
          </Button>
        }
      />
      <div className="mt-3 rounded-xl bg-mist/70 px-3">
        {lines.slice(0, 4).map((l) => (
          <button key={l.id} onClick={() => onOpen({ type: 'line', id: l.id })} className="flex w-full items-center justify-between gap-3 border-b border-line/70 py-2 text-left text-[13px] last:border-0 hover:text-brand">
            <span className="min-w-0 truncate">
              <b>{l.label}</b> <span className="text-muted">· {describe(l.suggestion!)}</span>
            </span>
            <span className={cn('num shrink-0 font-bold', l.amount > 0 && 'text-ok')}>
              {l.amount > 0 ? '+' : '−'}
              {eur(Math.abs(l.amount), true)}
            </span>
          </button>
        ))}
        {lines.length > 4 && <div className="py-2 text-[12.5px] text-muted">et {lines.length - 4} autres · total {eur(sum, true)}</div>}
      </div>
    </section>
  )
}

const matchOf = (m: Match): Match => ({ kind: m.kind, echeanceId: m.echeanceId, tenantId: m.tenantId, invoiceId: m.invoiceId, ownerId: m.ownerId, fundCallId: m.fundCallId, note: m.note })

function useDescribe() {
  const tenants = useStore((s) => s.tenants)
  const invoices = useStore((s) => s.invoices)
  const owners = useStore((s) => s.owners)
  const echeances = useStore((s) => s.echeances)
  return (m: Match) => {
    if (m.kind === 'attente') return 'Compte d’attente · à justifier plus tard'
    if (m.tenantId) {
      const t = tenants.find((x) => x.id === m.tenantId)
      const e = echeances.find((x) => x.id === m.echeanceId)
      return `${m.kind === 'loyer' ? 'Loyer' : MATCH_LABEL[m.kind]} · ${t?.firstName} ${t?.lastName}${e ? ` · ${coverOf(e)}` : ''}`
    }
    if (m.invoiceId) {
      const i = invoices.find((x) => x.id === m.invoiceId)
      return `Facture ${i?.supplier} · ${i?.number}`
    }
    if (m.ownerId) return `${MATCH_LABEL[m.kind]} · ${owners.find((o) => o.id === m.ownerId)?.name}`
    return m.note ? m.note.replace(/\s*\?$/, '') : MATCH_LABEL[m.kind]
  }
}

type DecideItem = { type: 'line'; id: string; l: BankLine } | { type: 'gap'; id: string; e: Echeance }
function DecideCard({ items, go, onOpen }: { items: DecideItem[]; go: FinanceGo; onOpen: (r: Ref) => void }) {
  const [i, setI] = useState(0)
  const [pick, setPick] = useState(0)
  const s = useStore()
  const describe = useDescribe()
  if (!items.length) return null
  const idx = Math.min(i, items.length - 1)
  const it = items[idx]
  const next = () => (setI((idx + 1) % items.length), setPick(0))
  if (it.type === 'gap') {
    const e = it.e
    const t = s.tenants.find((x) => x.id === e.tenantId)
    const g = paymentGap(e)!
    const opts = [
      { label: 'Garder le trimestre', sub: `relancer le solde de ${eur(dueOf(e))}`, run: () => s.setArrangement(e.id, 'garder', 'Solde à relancer') },
      { label: 'Accepter le paiement au mois', sub: `pour ce trimestre · ${eur(monthlyOf(e))} le 1er de chaque mois`, run: () => s.setArrangement(e.id, 'mensuel_accepte', 'Paiement mensuel accepté pour cet avis') },
    ]
    return (
      <section className="card p-5" data-testid="att-decide">
        <CardHead
          tone="warn"
          tag={`À décider · ${items.length}`}
          title={`${t?.firstName} ${t?.lastName} paie au mois, son bail est trimestriel`}
          sub={`${g.monthsPaid} mois réglé${(g.monthsPaid ?? 0) > 1 ? 's' : ''} sur ${monthsOf(e)} · ${eur(paidOf(e))} sur ${eur(totalOf(e))} · avis ${coverOf(e)}`}
          link={() => go({ vue: 'loyers', sous: 'echeances' })}
          right={<Counter i={idx} n={items.length} next={next} />}
        />
        <Options opts={opts.map((o) => ({ label: o.label, sub: o.sub }))} pick={pick} setPick={setPick} />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="sm" variant="brand" onClick={() => (opts[pick].run(), s.toast({ title: 'Décision enregistrée', description: `${opts[pick].label} · visible dans Loyers et sur le compte du locataire` }), setPick(0))} data-testid="att-decide-ok">
            Valider ce choix
          </Button>
          <span className="text-[12.5px] text-muted">Changer le rythme du bail lui-même se fait dans le bail.</span>
        </div>
      </section>
    )
  }
  const l = it.l
  const opts = candidates(l, s).map((m) => ({ m, label: describe(m), sub: m === l.suggestion ? `Proposé par LocMate · ${l.suggestion?.reason ?? ''}` : m.kind === 'attente' ? 'le montant reste visible jusqu’à son affectation' : MATCH_LABEL[m.kind] }))
  return (
    <section className="card p-5" data-testid="att-decide">
      <CardHead
        tone="warn"
        tag={`À décider · ${items.length}`}
        title={
          <>
            {l.label} · <span className={cn('num', l.amount > 0 && 'text-ok')}>{l.amount > 0 ? '+' : '−'}{eur(Math.abs(l.amount), true)}</span>
          </>
        }
        sub={`${fmtDayMonth(l.date)} · ${opts.length > 2 ? `${opts.length - 1} explications possibles. Laquelle ?` : 'Aucune correspondance sûre. Que faire ?'}`}
        link={() => go({ vue: 'operations', filtre: 'atraiter' })}
        right={<Counter i={idx} n={items.length} next={next} />}
      />
      <Options opts={opts.map((o) => ({ label: o.label, sub: o.sub }))} pick={pick} setPick={setPick} extra={{ label: 'Autre…', sub: 'chercher une échéance, une facture, un propriétaire', run: () => onOpen({ type: 'line', id: l.id }) }} />
      <div className="mt-3">
        <Button size="sm" variant="brand" onClick={() => (s.resolveLine(l.id, matchOf(opts[pick].m)), s.toast({ title: 'Opération rapprochée', description: opts[pick].label }), setPick(0))} data-testid="att-decide-ok">
          Valider ce choix
        </Button>
      </div>
    </section>
  )
}

/** Explications possibles d'une ligne : la proposition de LocMate et ses alternatives, sinon les correspondances de montant. */
function candidates(l: BankLine, s: ReturnType<typeof useStore.getState>): Match[] {
  const out: Match[] = []
  if (l.suggestion) out.push(l.suggestion, ...(l.suggestion.alternatives ?? []))
  else if (l.amount > 0) {
    s.echeances.filter((e) => Math.abs(dueOf(e) - l.amount) < 0.01).slice(0, 2).forEach((e) => out.push({ kind: 'loyer', echeanceId: e.id, tenantId: e.tenantId }))
    s.fundCalls.filter((c) => c.status === 'envoye' && Math.abs(c.amount - l.amount) < 0.01).slice(0, 1).forEach((c) => out.push({ kind: 'appel_fonds', fundCallId: c.id, ownerId: c.ownerId }))
  } else {
    s.invoices.filter((i) => (i.status === 'a_payer' || i.status === 'partiel') && Math.abs(i.ttc - i.paid + l.amount) < 0.01).slice(0, 2).forEach((i) => out.push({ kind: 'facture', invoiceId: i.id }))
  }
  out.push({ kind: 'attente' })
  return out
}

function Counter({ i, n, next }: { i: number; n: number; next: () => void }) {
  if (n < 2) return null
  return (
    <span className="flex items-center gap-2 text-[12.5px] text-muted">
      {i + 1} sur {n}
      <button onClick={next} className="font-semibold text-brand" data-testid="att-next">
        Suivant →
      </button>
    </span>
  )
}

function Options({ opts, pick, setPick, extra }: { opts: { label: string; sub: string }[]; pick: number; setPick: (i: number) => void; extra?: { label: string; sub: string; run: () => void } }) {
  return (
    <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {opts.map((o, k) => (
        <button key={k} onClick={() => setPick(k)} className={cn('rounded-xl px-3.5 py-2.5 text-left transition', pick === k ? 'bg-frost ring-2 ring-brand' : 'bg-mist hover:bg-white hover:ring-1 hover:ring-line')} data-testid="att-option">
          <span className="block text-[13.5px] font-semibold">{o.label}</span>
          {o.sub && <span className="block text-[12px] text-muted">{o.sub}</span>}
        </button>
      ))}
      {extra && (
        <button onClick={extra.run} className="rounded-xl bg-mist px-3.5 py-2.5 text-left hover:bg-white hover:ring-1 hover:ring-line">
          <span className="block text-[13.5px] font-semibold">{extra.label}</span>
          <span className="block text-[12px] text-muted">{extra.sub}</span>
        </button>
      )}
    </div>
  )
}

function CompleteCard({ invoices, go }: { invoices: ReturnType<typeof useAttention>['complete']; go: FinanceGo }) {
  const s = useStore()
  const file = useRef<HTMLInputElement>(null)
  if (!invoices.length) return null
  const i = invoices[0]
  const attach = (name: string) => (s.updateInvoice(i.id, { file: name }, 'Justificatif joint depuis l’accueil'), s.toast({ title: 'Justificatif joint', description: `${i.supplier} · ${i.number}` }))
  const place = (() => {
    const l = s.lots.find((x) => x.id === i.lotId)
    return l ? `${s.buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}` : 'facture commune'
  })()
  return (
    <section className="card p-5" data-testid="att-complete">
      <CardHead tone="crit" tag={`À compléter · ${invoices.length}`} title={`${i.supplier} · ${eur(i.ttc, true)} sans justificatif`} sub={`Facture ${i.number} · ${place}`} link={() => go({ vue: 'operations', filtre: 'justif' })} />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button onClick={() => file.current?.click()} className="flex min-w-[240px] flex-1 items-center gap-2 rounded-xl border-2 border-dashed border-[#b8c8ee] bg-[#f7faff] px-3.5 py-2.5 text-left text-[13px] text-muted hover:border-brand">
          <Upload size={15} className="text-brand" /> Glissez la facture ici, ou choisissez un fichier
        </button>
        <input ref={file} type="file" accept=".pdf,image/*" className="hidden" onChange={(e) => e.target.files?.[0] && attach(e.target.files[0].name)} />
        <Button size="sm" variant="brand" onClick={() => attach(`facture_${i.supplier.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${i.number}.pdf`)} data-testid="att-attach">
          Joindre la facture de démonstration
        </Button>
      </div>
    </section>
  )
}

/**
 * Ce qui se traite dans Opérations : l'accueil ne fait que compter et y envoyer, déjà filtré,
 * sur la première opération à traiter. Un seul écran pour décider (le panneau de l'opération).
 */
function ToTreat({ a, go }: { a: ReturnType<typeof useAttention>; go: FinanceGo }) {
  const tenants = useStore((s) => s.tenants)
  const lines = a.decide.flatMap((x) => (x.type === 'line' ? [x.l] : []))
  const gaps = a.decide.flatMap((x) => (x.type === 'gap' ? [x.e] : []))
  const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`
  const rows = [
    lines.length && {
      tone: 'warn' as const,
      t: plural(lines.length, 'mouvement à reconnaître', 'mouvements à reconnaître'),
      s: `LocMate hésite ou n’a rien trouvé · ${lines.slice(0, 2).map((l) => `${l.label.replace(/^(VIR|PRLV)( SEPA| INST)?\s+/, '').split(' REF')[0]} ${l.amount > 0 ? '+' : '−'}${eur(Math.abs(l.amount))}`).join(', ')}${lines.length > 2 ? '…' : ''}`,
      cta: 'Traiter',
      to: () => go({ vue: 'operations', filtre: 'atraiter', voir: 'suivant' }),
      id: 'treat-lines',
    },
    a.complete.length && {
      tone: 'crit' as const,
      t: plural(a.complete.length, 'facture sans justificatif', 'factures sans justificatif'),
      s: `À joindre pour le comptable · ${a.complete.slice(0, 2).map((i) => `${i.supplier} ${eur(i.ttc)}`).join(', ')}${a.complete.length > 2 ? '…' : ''}`,
      cta: 'Joindre',
      to: () => go({ vue: 'operations', filtre: 'justif', voir: 'suivant' }),
      id: 'treat-justif',
    },
    gaps.length && {
      tone: 'warn' as const,
      t: plural(gaps.length, 'loyer payé autrement que le bail', 'loyers payés autrement que le bail'),
      s: `Relancer le solde ou accepter le paiement au mois · ${gaps.slice(0, 2).map((e) => { const t = tenants.find((x) => x.id === e.tenantId); return `${t?.firstName} ${t?.lastName}` }).join(', ')}`,
      cta: 'Décider',
      to: () => go({ vue: 'loyers', sous: 'echeances' }),
      id: 'treat-gaps',
    },
  ].filter(Boolean) as { tone: 'warn' | 'crit'; t: string; s: string; cta: string; to: () => void; id: string }[]
  if (!rows.length) return null
  return (
    <section className="card p-5" data-testid="att-totreat">
      <CardHead tone="warn" tag={`À traiter · ${a.decide.length + a.complete.length}`} title="Quelques opérations attendent votre décision" sub="Elles s’ouvrent une par une dans Opérations, avec les propositions de LocMate." />
      <div className="mt-3 divide-y divide-line rounded-xl bg-mist/70 px-3">
        {rows.map((r) => (
          <div key={r.id} className="flex items-center gap-3 py-3">
            <span className={cn('h-8 w-1.5 shrink-0 rounded-full', r.tone === 'crit' ? 'bg-crit' : 'bg-[#f79009]')} />
            <span className="min-w-0 flex-1">
              <b className="block text-[14.5px]">{r.t}</b>
              <span className="block truncate text-[12.5px] text-muted">{r.s}</span>
            </span>
            <Button size="sm" variant="brand" iconRight={<ArrowRight size={14} />} onClick={r.to} data-testid={r.id}>
              {r.cta}
            </Button>
          </div>
        ))}
      </div>
    </section>
  )
}

function WaitingCard({ w }: { w: ReturnType<typeof useAttention>['waiting'] }) {
  const [open, setOpen] = useState(false)
  const tenants = useStore((s) => s.tenants)
  const owners = useStore((s) => s.owners)
  if (!w.count) return null
  const parts = [w.declared.length && `${w.declared.length} paiement${w.declared.length > 1 ? 's' : ''} déclaré${w.declared.length > 1 ? 's' : ''}, attendu${w.declared.length > 1 ? 's' : ''} sur le relevé`, w.transfers.length && `${w.transfers.length} virement${w.transfers.length > 1 ? 's' : ''} saisi${w.transfers.length > 1 ? 's' : ''} dans votre banque`, w.calls.length && `${w.calls.length} appel${w.calls.length > 1 ? 's' : ''} de fonds envoyé${w.calls.length > 1 ? 's' : ''}`].filter(Boolean)
  return (
    <section className="card p-5" data-testid="att-waiting">
      <CardHead tone="neutral" tag={`En attente d’un tiers · ${w.count}`} title="Rien à faire pour l’instant" sub={parts.join(' · ')} right={<button onClick={() => setOpen(!open)} className="flex items-center gap-1 text-[13px] font-semibold text-brand">{open ? 'Masquer' : 'Afficher'} <ChevronDown size={14} className={cn('transition', open && 'rotate-180')} /></button>} />
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="mt-3 space-y-1.5 text-[13px]">
              {w.declared.map(({ e, p }, k) => {
                const t = tenants.find((x) => x.id === e.tenantId)
                return <div key={`d${k}`}>{t?.firstName} {t?.lastName} · {p.mode.toLowerCase()} déclaré le {fmtDayMonth(p.date)} · <b className="num">{eur(p.amount)}</b></div>
              })}
              {w.transfers.map((r) => <div key={r.ownerId}>{owners.find((o) => o.id === r.ownerId)?.name} · virement saisi le {r.transmittedAt ? fmtDayMonth(r.transmittedAt) : '—'} · <b className="num">{eur(r.amountSent ?? 0)}</b></div>)}
              {w.calls.map((c) => <div key={c.id}>{owners.find((o) => o.id === c.ownerId)?.name} · appel de fonds {c.ref} · <b className="num">{eur(c.amount)}</b></div>)}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}

/**
 * Frise du mois (décision du 29/11/2026) : la comptabilité est mensuelle (rapprochement bancaire du mois précédent,
 * factures et frais des lots, rapprochement du mois) ; les loyers suivent le trimestre civil (encaissement et
 * reversement au 1er mois, avis du trimestre suivant et relevés de gestion au 3e mois). La frise n'affiche que les
 * étapes du mois et dit où l'on en est du trimestre ; aucun mois n'est clôturé, une étape se coche quand elle est faite.
 * Les autres mois du trimestre s'affichent en aperçu (étapes à venir), depuis les pastilles du trimestre.
 */
const pad2 = (n: number) => String(n).padStart(2, '0')
const lastDayOf = (p: string) => new Date(Number(p.slice(0, 4)), Number(p.slice(5, 7)), 0).getDate()
const dayOf = (p: string, d: number) => `${p}-${pad2(Math.min(Math.max(1, d), lastDayOf(p)))}`
const shiftM = (p: string, k: number) => addMonths(`${p}-01`, k).slice(0, 7)
const nameOf = (p: string) => monthLabel(p).split(' ')[0]
const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const deOf = (p: string) => (/^[aeiouyàâéèêh]/i.test(nameOf(p)) ? `d’${nameOf(p)}` : `de ${nameOf(p)}`)
/** Trimestre civil d'un mois : rang (1 à 4), premier mois, position du mois (0, 1, 2). */
export function quarterOf(p: string) {
  const mi = Number(p.slice(5, 7)) - 1
  const q = Math.floor(mi / 3)
  return { n: q + 1, year: p.slice(0, 4), first: `${p.slice(0, 4)}-${pad2(q * 3 + 1)}`, pos: mi % 3 }
}
const qShort = (p: string) => `T${quarterOf(p).n}`
const qLong = (p: string) => `${quarterOf(p).n === 1 ? '1er' : `${quarterOf(p).n}e`} trimestre ${quarterOf(p).year}`

function MonthTimeline() {
  const leases = useStore((s) => s.leases)
  const closure = useStore((s) => s.closures.find((c) => c.period === PERIOD))
  const closed = useStore((s) => s.closedPeriods.includes(PERIOD))
  const done = useStore((s) => s.calendarDone)
  const m = useMetrics()
  const calendar = useMonthCalendar()
  const cal = calendar.cal
  const quarter = quarterOf(PERIOD)
  const view = PERIOD
  const pos = quarter.pos
  // Baux en cours : trimestriels et mensuels (le rythme de chaque bail)
  const active = leases.filter((l) => l.status === 'actif')
  const nM = active.filter((l) => (l.terms?.frequency ?? l.frequency ?? 'mensuelle') === 'mensuelle').length
  type St = 'done' | 'now' | 'todo' | 'late'
  type Step = { iso: string; d: string; t: string; s: string; st: St; tag?: string }
  const ev = (kind: string, p: string) => calendar.events.find((e) => e.kind === kind && e.period === p)
  const stOf = (kind: string, p: string, date: string): St => {
    const e = ev(kind, p)
    if (kind === 'tiers' && p === PERIOD && closed) return 'done'
    if (!e) return done[`${kind}-${p}`] ? 'done' : date < TODAY ? 'done' : 'todo'
    return e.state === 'fait' ? 'done' : e.state === 'aujourdhui' ? 'now' : e.state === 'retard' ? 'late' : 'todo'
  }
  const dayNum = (date: string) => (Number(date.slice(8, 10)) === 1 ? '1er' : String(Number(date.slice(8, 10))))
  const dLabel = (date: string) => `Le ${fmtDayMonth(date)}`
  /** Fenêtre « Du 1er au 8 oct. » : rien ne se fait à la même date pour tous, l'étape s'étale sur ces jours. */
  const wLabel = (from: string | undefined, date: string) => (from && from < date ? `Du ${dayNum(from)} au ${fmtDayMonth(date)}` : dLabel(date))
  // La frise ne montre que les étapes datées du calendrier de l'agence : les loyers, charges, relevés de gestion et
  // honoraires se traitent au fil de l'eau (gestion courante, propriétaire par propriétaire) et n'y figurent pas.
  const steps: Step[] = []
  const prev = shiftM(view, -1)
  const next = shiftM(view, 1)
  // Rapprochement bancaire du mois précédent, s'il tombe ce mois-ci
  if (cal.bankDay > 0) {
    const date = dayOf(view, cal.bankDay)
    steps.push({ iso: date, d: dLabel(date), t: `Rapprochement bancaire ${deOf(prev)}`, s: 'relevé = comptabilité', st: stOf('bank', prev, date), tag: capital(nameOf(prev)) })
  }
  // Relevés de gestion : créés à partir de la date de l'agence, au fil des loyers reçus
  steps.push({ iso: dayOf(view, cal.releveDay), d: `Dès le ${dayNum(dayOf(view, cal.releveDay))} ${nameOf(view)}`, t: 'Relevés de gestion', s: m.releveReady ? `${m.releveReady} à valider` : 'tous validés', st: stOf('releve', view, dayOf(view, 31)) })
  // Reversements aux propriétaires : une fenêtre, un propriétaire à la fois
  {
    const e = ev('reversement', view)
    const date = dayOf(view, cal.reversementDay)
    const st = stOf('reversement', view, date)
    steps.push({ iso: date, d: wLabel(e?.from, date), t: 'Reversements aux propriétaires', s: m.pendingReversements ? `${m.pendingReversements} à reverser · chacun dès que ses loyers sont reçus` : 'tous reversés', st, tag: pos === 0 ? qShort(view) : undefined })
  }
  // Avis : du trimestre suivant au 3e mois, sinon ceux des baux mensuels
  {
    const e = ev('avis', next)
    const date = dayOf(view, cal.avisTo)
    const st = stOf('avis', next, date)
    if (pos === 2) steps.push({ iso: date, d: wLabel(e?.from, date), t: `Avis du ${qLong(next).replace(/ \d{4}$/, '')}`, s: st === 'done' ? 'envoyés' : 'trimestriels et mensuels, à envoyer', st, tag: `${qShort(next)} ${next.slice(0, 4)}` })
    else if (nM > 0) steps.push({ iso: date, d: wLabel(e?.from, date), t: `Avis d’échéance ${deOf(next)}`, s: st === 'done' ? 'envoyés' : 'baux mensuels, à envoyer', st })
  }
  // Rapprochement du mois (et rapprochement bancaire, s'il est réglé en fin de mois)
  {
    const date = cal.tiersDay === 0 ? dayOf(view, 31) : dayOf(next, cal.tiersDay)
    const st = stOf('tiers', view, date)
    steps.push({ iso: `${date}a`, d: dLabel(date), t: `Rapprochement ${deOf(view)}`, s: st === 'done' && closure ? `validé le ${fmtDayMonth(closure.at)}` : 'loyers reçus, reversements, alertes', st })
    if (cal.bankDay === 0) {
      const sb = stOf('bank', view, dayOf(view, 31))
      steps.push({ iso: `${dayOf(view, 31)}b`, d: dLabel(dayOf(view, 31)), t: `Rapprochement bancaire ${deOf(view)}`, s: 'relevé = comptabilité', st: sb })
    }
  }
  // Fin de trimestre : relevés de gestion du trimestre
  if (pos === 2) {
    const date = dayOf(view, 31)
    const st: St = done[`crg-${qShort(view)}-${view.slice(0, 4)}`] ? 'done' : 'todo'
    steps.push({ iso: `${date}c`, d: dLabel(date), t: `Relevé de gestion ${qShort(view)}`, s: st === 'done' ? 'Envoyé' : 'À envoyer', st, tag: qShort(view) })
  }
  steps.sort((x, y) => x.iso.localeCompare(y.iso))
  return (
    <section className="card px-5 pt-4 pb-5" data-testid="month-rail">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-[12px] font-bold tracking-[0.07em] text-faint uppercase">{nameOf(view)} · où en est le mois</span>
        {pos === 2 && <span className="text-[12.5px] text-muted">Dernier mois du trimestre</span>}
      </div>
      <div className="no-scrollbar -mx-1 mt-4 overflow-x-auto px-1">
        <ol className="grid min-w-[760px]" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
          {steps.map((x, i) => (
            <li key={x.t + x.iso} className="relative pr-3" title={x.s || undefined}>
              {i < steps.length - 1 && <span className={cn('absolute top-[11px] right-0 left-6 h-0.5', x.st === 'done' ? 'bg-ok/50' : 'bg-line')} aria-hidden />}
              {x.st === 'late' && <span className="relative flex h-6 w-6 items-center justify-center rounded-full bg-crit text-[12px] font-bold text-white">!</span>}
              {x.st !== 'late' && <span className={cn('relative flex h-6 w-6 items-center justify-center rounded-full', x.st === 'done' ? 'bg-ok text-white' : x.st === 'now' ? 'bg-brand text-white ring-4 ring-brand/15' : 'bg-white ring-2 ring-line ring-inset')}>{x.st === 'done' ? <Check size={12} strokeWidth={3} /> : x.st === 'now' ? <span className="h-2 w-2 rounded-full bg-white" /> : null}</span>}
              <div className="mt-2.5 text-[11.5px] font-semibold text-faint">{x.d}</div>
              <div className={cn('text-[14px] font-bold', x.st === 'now' && 'text-brand', x.st === 'late' && 'text-crit')}>{x.t}</div>
              {/* Frise courte : date et titre ; le détail de l'étape s'affiche au survol */}
              {x.tag && (
                <div className="flex flex-wrap gap-1">
                  <span className={cn('mt-1.5 inline-flex h-5 items-center rounded-full px-2 text-[10.5px] font-bold', x.tag.startsWith('T') ? 'bg-frost text-brand' : 'bg-mist text-muted ring-1 ring-line')}>{x.tag}</span>
                </div>
              )}
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

function Flow({ label, sub, amount, w, color }: { label: string; sub: string; amount: number; w: number; color: string }) {
  return (
    <div className="flex items-center gap-4">
      <span className="w-[210px] shrink-0">
        <span className="block text-[14px] font-semibold">{label}</span>
        <span className="block text-[12px] text-muted">{sub}</span>
      </span>
      <span className="relative hidden h-6 flex-1 overflow-hidden rounded-lg bg-[#f1f4fa] sm:block">
        <motion.span className="absolute inset-y-0 left-0 rounded-lg" style={{ background: color }} initial={{ width: 0 }} animate={{ width: `${Math.max(1, Math.min(100, w))}%` }} transition={{ duration: 0.7 }} />
      </span>
      <span className="num w-[110px] text-right text-[15px] font-bold">{eur(amount)}</span>
    </div>
  )
}

export function useMoney() {
  const m = useMetrics()
  const invoices = useStore((s) => s.invoices)
  const ready = r2(m.statements.filter((x) => x.rev.status === 'pret').reduce((a, x) => a + Math.max(0, x.st.net), 0))
  const sent = r2(m.statements.filter((x) => x.rev.status === 'vire' || x.rev.status === 'en_cours').reduce((a, x) => a + (x.rev.amountSent ?? Math.max(0, x.st.net)), 0))
  const paidBills = r2(invoices.filter((i) => i.status === 'payee' && i.date.startsWith(PERIOD)).reduce((a, i) => a + i.ttc, 0))
  return { m, ready, later: r2(Math.max(0, m.toReverse - ready)), sent, paidBills }
}

function MoneyAndWeek({ go, part }: { go: FinanceGo; part: 'money' | 'week' }) {
  const { m, ready, later, paidBills } = useMoney()
  const fundCalls = useStore((s) => s.fundCalls)
  const echeances = useStore((s) => s.echeances)
  const deposits = useDepositsToSettle()
  const calls = fundCalls.filter((c) => c.status === 'a_valider')
  const rules = useStore((s) => s.relanceRules)
  const coveredUntil = statementCoverage(useStore((s) => s.bankStatements), useStore((s) => s.statementFrequency)).coveredUntil
  const toValidate = [...new Set(echeances.filter((e) => e.due <= TODAY && dueOf(e) > 0).map((e) => e.tenantId))].filter((id) => {
    const r = relanceState(echeances, id, rules, TODAY, coveredUntil)
    return r?.isDue && r.next?.mode === 'validation'
  }).length
  const upcoming = r2(echeances.filter((e) => e.due > TODAY && e.due <= addDays(TODAY, 21)).reduce((a, e) => a + dueOf(e), 0))
  const base = Math.max(1, m.collected)
  const week: { c: string; t: string; s: string; v: string; to: () => void }[] = [
    ...(toValidate ? [{ c: '#f79009', t: `${toValidate} relance${toValidate > 1 ? 's' : ''} à valider`, s: 'selon les règles de l’agence', v: '', to: () => go({ vue: 'loyers', sous: 'impayes' }) }] : []),
    ...(m.lateTenants.length ? [{ c: '#1f6bff', t: `${m.lateTenants.length} locataire${m.lateTenants.length > 1 ? 's' : ''} en retard`, s: 'relances automatiques en cours', v: eur(m.unpaid), to: () => go({ vue: 'loyers', sous: 'impayes' }) }] : []),
    ...(calls.length ? [{ c: '#f79009', t: `${calls.length} appel${calls.length > 1 ? 's' : ''} de fonds à valider`, s: 'avant les travaux', v: eur(calls.reduce((a, x) => a + x.amount, 0)), to: () => go({ vue: 'loyers', sous: 'appels' }) }] : []),
    ...(deposits.length ? [{ c: '#1f6bff', t: `${deposits.length} dépôt${deposits.length > 1 ? 's' : ''} de garantie à rendre`, s: 'après un départ', v: '', to: () => go({ vue: 'loyers', sous: 'depots' }) }] : []),
    ...(m.quittancesReady ? [{ c: '#1f6bff', t: `${m.quittancesReady} quittances prêtes`, s: 'loyers identifiés au relevé · à envoyer', v: '', to: () => go({ vue: 'loyers' }) }] : []),
    ...(m.releveReady ? [{ c: '#1f6bff', t: `${m.releveReady} relevé${m.releveReady > 1 ? 's' : ''} de gestion à valider`, s: 'créés au fil des loyers · pièces à joindre', v: '', to: () => go({ vue: 'proprietaires', sous: 'releves' }) }] : []),
    ...(m.toOrderReversements ? [{ c: '#1f6bff', t: `${m.toOrderReversements} reversement${m.toOrderReversements > 1 ? 's' : ''} calculé${m.toOrderReversements > 1 ? 's' : ''}`, s: 'relevés validés · à mettre dans un ordre', v: eur(m.toOrderAmount), to: () => go({ vue: 'proprietaires', sous: 'reversements' }) }] : []),
    ...(m.ordersToTransmit ? [{ c: '#1f6bff', t: `${m.ordersToTransmit} ordre${m.ordersToTransmit > 1 ? 's' : ''} de virements à transmettre`, s: 'à remettre à votre banque', v: '', to: () => go({ vue: 'proprietaires', sous: 'reversements' }) }] : []),
  ]
  if (part === 'money')
    return (
      <section className="card p-6" data-testid="money-flows">
        <h3 className="text-[16px] font-bold">Où est passé l’argent {dMonth()}</h3>
        <div className="mt-4 space-y-3">
          <Flow label="Reçu des locataires" sub={`loyers et charges · ${pct(m.collectionRate * 100, 0)} de l’appelé`} amount={m.collected} w={100} color="#1f6bff" />
          <Flow label="À reverser · prêt" sub={`${m.readyVirements} propriétaires`} amount={ready} w={(ready / base) * 100} color="#0f7a4a" />
          <Flow label="À reverser · après contrôle" sub="les autres propriétaires" amount={later} w={(later / base) * 100} color="#9fd6b8" />
          <Flow label="Honoraires de l’agence" sub="HT · prélevés à la clôture" amount={m.commissions} w={(m.commissions / base) * 100} color="#6d3fd8" />
          <Flow label="Factures payées" sub="travaux et fournisseurs" amount={paidBills} w={(paidBills / base) * 100} color="#f0a64a" />
        </div>
      </section>
    )
  const days = (() => {
    const d = new Date(`${TODAY}T12:00:00`)
    const end = new Date(d)
    end.setDate(d.getDate() + ((7 - d.getDay()) % 7))
    return `${fmtDayMonth(TODAY)} → ${fmtDayMonth(end.toISOString().slice(0, 10))}`
  })()
  return (
    <section className="overflow-hidden rounded-[24px] bg-navy p-6 text-white shadow-[0_24px_60px_-30px_rgba(11,21,48,0.7)]" data-testid="this-week">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[22px] font-extrabold tracking-[-0.02em]">Cette semaine</h3>
        <span className="text-[13px] text-white/60">{days}</span>
      </div>
      <div className="mt-1 text-[14px] text-white/70">{week.length ? `${week.length} chose${week.length > 1 ? 's' : ''} à faire avancer` : 'Rien d’urgent cette semaine'}</div>
      <div className="mt-4 space-y-2">
        {week.map((x) => (
          <button key={x.t} onClick={x.to} className="group flex w-full items-center gap-3 rounded-2xl bg-white/[0.07] px-4 py-3.5 text-left transition hover:bg-white/[0.13]">
            <span className="h-9 w-1.5 shrink-0 rounded-full" style={{ background: x.c === '#1f6bff' ? '#7fb0ff' : x.c }} />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-3">
                <b className="text-[15.5px] leading-snug">{x.t}</b>
                {x.v && <span className="num shrink-0 text-[15.5px] font-extrabold">{x.v}</span>}
              </span>
              <span className="block text-[13px] text-white/60">{x.s}</span>
            </span>
            <ArrowRight size={16} className="shrink-0 text-white/50 transition group-hover:translate-x-0.5 group-hover:text-white" />
          </button>
        ))}
      </div>
      <div className="mt-4 flex justify-between border-t border-white/10 pt-3.5 text-[14px]">
        <span className="text-white/60">Prochaines échéances · 21 jours</span>
        <b className="num">{eur(upcoming)}</b>
      </div>
    </section>
  )
}

// ── Mois clôturé : le bilan ───────────────────────────────────────
function ClosedHome({ go }: { go: FinanceGo }) {
  const s = useStore()
  const input = useStatementInput()
  const { m, sent, paidBills } = useMoney()
  const deposits = useDepositsToSettle()
  const [importing, setImporting] = useState(false)
  const closure = s.closures.find((c) => c.period === PERIOD)
  const lines = s.bankLines
  const crg = s.documents.filter((d) => d.kind === 'Compte-rendu de gestion').length
  const transfers = m.statements.filter((x) => x.rev.status === 'vire' || x.rev.status === 'en_cours').length
  const cur = s.echeances.filter((e) => e.period === PERIOD)
  const delays = cur.flatMap((e) => e.payments.map((p) => Math.max(0, daysBetween(e.due, p.date))))
  const delay = delays.length ? delays.reduce((a, x) => a + x, 0) / delays.length : 0
  const prev = addMonths(`${PERIOD}-01`, -1).slice(0, 7)
  const prevE = s.echeances.filter((e) => e.period === prev)
  const prevRate = prevE.length ? prevE.reduce((a, e) => a + paidOf(e), 0) / Math.max(1, prevE.reduce((a, e) => a + totalOf(e), 0)) : 0
  const months = [-2, -1, 0].map((k) => {
    const per = addMonths(`${PERIOD}-01`, k).slice(0, 7)
    const es = s.echeances.filter((e) => e.period === per)
    return { per, recu: r2(es.reduce((a, e) => a + paidOf(e), 0)), hono: r2(input.lots.reduce((a, l) => a + lotStatement(input, l, per).commission, 0)), impayes: r2(es.reduce((a, e) => a + dueOf(e), 0)) }
  })
  const gaps = cur.filter((e) => paymentGap(e)?.kind === 'un_mois')
  const base = Math.max(1, m.collected)
  const remaining = r2(Math.max(0, m.collected - sent - m.commissions - paidBills))
  return (
    <div data-testid="finance-closed">
      <section className="rounded-[24px] border border-[#c4e8d3] bg-[#e9f7ef] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-ok text-white">
              <Check size={20} strokeWidth={3} />
            </span>
            <div>
              <div className="text-[18px] font-bold">Rapprochement de {monthLabel(PERIOD)} validé{closure ? ` le ${fmtDayMonth(closure.at)}` : ''} · les étapes du mois sont terminées</div>
              <div className="text-[13px] text-[#2c6b48]">Les comptes restent ouverts : ce qui n’est pas lettré reste en alerte et sera lettré au relevé suivant, avec son libellé.</div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="brand" icon={<Upload size={15} />} onClick={() => setImporting(true)}>
              Importer le relevé suivant
            </Button>
            <Button variant="ghost" icon={<RotateCcw size={14} />} onClick={() => (s.reopenPeriod(PERIOD), s.toast({ title: 'Mois rouvert (démonstration)', description: 'Pour rejouer le parcours' }))} data-testid="reopen-demo">
              Rouvrir (démo)
            </Button>
          </div>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {[
            ['Relevé', `${lines.filter((l) => l.status === 'identifie').length} / ${lines.length} lignes`, 'rapprochées'],
            ['Reversements', `${transfers} · ${eur(sent)}`, 'saisis dans la banque'],
            ['CRG', `${crg} relevés de gestion`, ed('espace propriétaire', 'envoyés aux propriétaires')],
            ['Honoraires', `${eur(m.commissions)} HT`, 'facture émise'],
            ['Écritures', `${closure?.entries ?? 0} passées`, 'comptes ouverts · export prêt pour le cabinet'],
          ].map(([k, v, sub]) => (
            <div key={k} className="rounded-2xl bg-white px-4 py-3">
              <div className="text-[12px] text-muted">{k}</div>
              <div className="num text-[14.5px] font-bold">{v}</div>
              <div className="text-[11.5px] text-faint">{sub}</div>
            </div>
          ))}
        </div>
      </section>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ['Taux d’encaissement', pct(m.collectionRate * 100, 1), `${monthLabel(prev).split(' ')[0]} : ${pct(prevRate * 100, 1)}`, ''],
          ['Impayés en fin de mois', eur(m.unpaid), `${m.lateTenants.length} locataires · relances en cours`, 'text-crit'],
          ['Lots vacants', `${m.vacant} sur ${m.lotsCount}`, 'en relocation', ''],
          ['Délai moyen de paiement', `${delay.toFixed(1).replace('.', ',')} jours`, 'après l’échéance', ''],
        ].map(([k, v, sub, c]) => (
          <div key={k} className="card p-5">
            <div className="text-[13px] text-muted">{k}</div>
            <div className={cn('num mt-1 text-[21px] font-bold tracking-[-0.02em]', c)}>{v}</div>
            <div className="text-[12.5px] text-muted">{sub}</div>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:items-start">
        <section className="card p-6">
          <div className="flex justify-between">
            <h3 className="text-[16px] font-bold">Où est passé l’argent {dMonth()}</h3>
            <span className="text-[13px] text-muted">chiffres définitifs</span>
          </div>
          <div className="mt-4 space-y-3">
            <Flow label="Reçu des locataires" sub={`${pct(m.collectionRate * 100, 1)} de l’appelé`} amount={m.collected} w={100} color="#1f6bff" />
            <Flow label="Reversé aux propriétaires" sub={`${transfers} propriétaires`} amount={sent} w={(sent / base) * 100} color="#0f7a4a" />
            <Flow label="Honoraires de l’agence" sub="HT · facture émise" amount={m.commissions} w={(m.commissions / base) * 100} color="#6d3fd8" />
            <Flow label="Factures payées" sub="travaux et fournisseurs" amount={paidBills} w={(paidBills / base) * 100} color="#f0a64a" />
            <Flow label="Reste sur les lots" sub="reversé avec le mois suivant" amount={remaining} w={(remaining / base) * 100} color="#c9d1e0" />
          </div>
          <div className="mt-5 text-[13px] font-bold">Sur trois mois</div>
          <div className="mt-1 grid grid-cols-[110px_repeat(3,minmax(0,1fr))] gap-2 py-1 text-[11.5px] font-semibold text-faint uppercase">
            <span />
            <span className="text-right">Reçu</span>
            <span className="text-right">Honoraires</span>
            <span className="text-right">Restant dû</span>
          </div>
          {months.map((x) => (
            <div key={x.per} className="grid grid-cols-[110px_repeat(3,minmax(0,1fr))] gap-2 border-t border-line py-2 text-[13px]">
              <b>{monthLabel(x.per).split(' ')[0]}</b>
              <span className="num text-right">{eur(x.recu)}</span>
              <span className="num text-right">{eur(x.hono)}</span>
              <span className="num text-right">{eur(x.impayes)}</span>
            </div>
          ))}
        </section>
        <div className="space-y-4">
          <section className="card p-5" data-testid="carried-over">
            <h3 className="text-[16px] font-bold">Reporté sur le mois suivant</h3>
            <div className="text-[12.5px] text-muted">Rien n’a empêché la clôture.</div>
            {[
              m.lateTenants.length > 0 && { t: `${m.lateTenants.length} impayés`, s: 'relances en cours, suivies dans Loyers', to: () => go({ vue: 'loyers', sous: 'impayes' }) },
              gaps.length > 0 && { t: `${gaps.length} avis réglé${gaps.length > 1 ? 's' : ''} au mois`, s: 'solde attendu sur les mois suivants', to: () => go({ vue: 'loyers', sous: 'echeances' }) },
              deposits.length > 0 && { t: `${deposits.length} dépôt${deposits.length > 1 ? 's' : ''} à rendre`, s: 'après un départ', to: () => go({ vue: 'loyers', sous: 'depots' }) },
            ]
              .filter(Boolean)
              .map((x) => {
                const r = x as { t: string; s: string; to: () => void }
                return (
                  <button key={r.t} onClick={r.to} className="flex w-full items-center justify-between gap-3 border-t border-line py-2.5 text-left text-[13px] first:mt-2">
                    <span>
                      <b>{r.t}</b>
                      <span className="block text-[12px] text-muted">{r.s}</span>
                    </span>
                    <Status tone="warn">Reporté</Status>
                  </button>
                )
              })}
          </section>
          <section className="card p-5">
            <h3 className="text-[16px] font-bold">Documents {dMonth()}</h3>
            {[
              ['Relevés de gestion (CRG)', 'envoyés aux propriétaires', () => go({ vue: 'proprietaires', sous: 'releves' })],
              ['Honoraires du mois', 'facture et détail par mandat', () => go({ vue: 'mois', sous: 'honoraires' })],
              ['Journal, grand livre, justificatifs', 'pour le cabinet comptable', () => go({ vue: 'mois', sous: 'documents' })],
            ].map(([t, sub, to]) => (
              <button key={t as string} onClick={to as () => void} className="flex w-full items-center gap-3 border-t border-line py-2.5 text-left text-[13px] first:mt-2">
                <FileText size={15} className="text-brand" />
                <span className="flex-1">
                  <b>{t as string}</b>
                  <span className="block text-[12px] text-muted">{sub as string}</span>
                </span>
                <span className="text-[12.5px] font-semibold text-brand">Ouvrir</span>
              </button>
            ))}
          </section>
        </div>
      </div>
      <BankImportDialog open={importing} onClose={() => setImporting(false)} />
    </div>
  )
}

