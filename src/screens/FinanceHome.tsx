/**
 * Accueil des Finances. En cours de mois : « Ce qui demande votre attention » (ce que LocMate a vu au relevé,
 * rangé en à valider, à décider, à compléter, en attente d'un tiers), le mois en cours et l'argent du mois.
 * Rien ne bloque : chaque élément se traite aussi dans Opérations ou Loyers, et ce qui reste ouvert est reporté.
 * Mois clôturé : le bilan du mois (chiffres définitifs, comparaison, ce qui est reporté, documents).
 */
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
import { Button, Status, cn } from '../ui/kit'
import { AttachZone, FlowPath, OpSheet, type Ref } from './ComptaHub'
import { relanceState } from '../lib/relances'
import { statementCoverage } from '../lib/statements'

export type FinanceGo = (n: { vue: 'accueil' | 'operations' | 'loyers' | 'proprietaires' | 'mois'; sous?: string; voir?: string; filtre?: string }) => void

const month = monthLabel(PERIOD).split(' ')[0]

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
  return closed ? <ClosedHome go={go} /> : <OpenHome go={go} />
}

// ── En cours de mois ──────────────────────────────────────────────
function OpenHome({ go }: { go: FinanceGo }) {
  const a = useAttention()
  const [open, setOpen] = useState<Ref | null>(null)
  const [importing, setImporting] = useState(false)
  const cov = statementCoverage(useStore((s) => s.bankStatements), useStore((s) => s.statementFrequency))
  const total = a.ready.length + a.decide.length + a.complete.length + a.waiting.count + (cov.late ? 1 : 0)
  const close = a.decide.length + a.complete.length
  return (
    <div data-testid="finance-home">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <div>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-[12px] font-bold tracking-[0.07em] text-faint uppercase">Ce qui demande votre attention{cov.coveredUntil ? ` · relevés jusqu’au ${fmtDayMonth(cov.coveredUntil)}` : ''}</span>
            <span className="text-[13px] text-muted">
              {total ? `${total} élément${total > 1 ? 's' : ''} · ${close} à regarder de près · rien ne bloque` : 'Tout est à jour'}
            </span>
          </div>
          <div className="space-y-3" data-testid="attention">
            {cov.late && (
              <section className="card p-5" data-testid="att-statement">
                <CardHead tone="warn" tag="Relevé à importer" title={`Le relevé était attendu le ${fmtDayMonth(cov.nextExpected)}`} sub={`Dernier relevé jusqu’au ${cov.coveredUntil ? fmtDayMonth(cov.coveredUntil) : '—'} · tant qu’il manque, aucune relance ne part au-delà de cette date`} right={<Button size="sm" variant="brand" icon={<Upload size={14} />} onClick={() => setImporting(true)}>Importer le relevé</Button>} />
              </section>
            )}
            <ReadyCard lines={a.ready} go={go} onOpen={setOpen} />
            <DecideCard items={a.decide} go={go} onOpen={setOpen} />
            <CompleteCard invoices={a.complete} go={go} />
            <WaitingCard w={a.waiting} />
            {total === 0 && <div className="card p-6 text-[14px] text-muted">Rien n’attend votre décision. Les nouveaux éléments apparaîtront au prochain relevé importé.</div>}
          </div>
          {/* Le tableau de bord suit directement les cartes : il remonte quand elles sont traitées */}
          <div className="mt-5">
            <MoneyAndWeek go={go} part="money" />
          </div>
        </div>
        <div className="space-y-5 lg:mt-9">
          <MoneyAndWeek go={go} part="week" />
          <MonthRail decide={a.decide.length} complete={a.complete.length} />
        </div>
      </div>
      <OpSheet r={open} onClose={() => setOpen(null)} />
      <BankImportDialog open={importing} onClose={() => setImporting(false)} />
    </div>
  )
}

function CardHead({ tone, tag, title, sub, link, right }: { tone: 'ok' | 'warn' | 'crit' | 'neutral'; tag: string; title: ReactNode; sub?: ReactNode; link?: () => void; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <Tag tone={tone}>{tag}</Tag>
        <div className="mt-2 text-[18px] font-bold tracking-[-0.01em]">{title}</div>
        {(sub || link) && (
          <div className="mt-0.5 text-[14px] text-muted">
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

const TAG_TONE = { ok: 'bg-ok-bg text-ok', warn: 'bg-warn-bg text-warn', crit: 'bg-crit-bg text-crit', neutral: 'bg-mist text-muted' }
function Tag({ tone, children }: { tone: keyof typeof TAG_TONE; children: ReactNode }) {
  return <span className={cn('inline-flex h-7 items-center rounded-full px-3 text-[12px] font-bold tracking-[0.05em] uppercase', TAG_TONE[tone])}>{children}</span>
}

/** Le haut d'une carte, comme le panneau d'une opération : gros montant, d'où il vient, son état. */
function AmountHead({ amount, title, status, tone, meta }: { amount: number; title: ReactNode; status: string; tone: 'warn' | 'crit'; meta: ReactNode }) {
  return (
    <div>
      <div className={cn('num text-[30px] leading-tight font-extrabold tracking-[-0.02em]', amount > 0 && 'text-ok')}>
        {amount > 0 ? '+ ' : '− '}
        {eur(Math.abs(amount), true)}
      </div>
      <div className="text-[15px] text-muted">{title}</div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Status tone={tone}>{status}</Status>
        <span className="text-[13px] text-faint">{meta}</span>
      </div>
    </div>
  )
}

function BankLabel({ label }: { label: string }) {
  return (
    <div>
      <div className="mb-1 text-[12px] font-bold tracking-[0.08em] text-muted uppercase">Libellé de la banque</div>
      <div className="rounded-xl bg-mist px-3.5 py-2.5 font-mono text-[14px]">{label}</div>
    </div>
  )
}

/** Après un clic : la carte confirme en une phrase et propose d'annuler, puis l'élément suivant arrive. */
type Done = { title: string; sub: string; undo: () => void }
function DoneCard({ done, onUndo }: { done: Done; onUndo: () => void }) {
  return (
    <motion.section initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="card flex flex-col items-center px-6 py-9 text-center" data-testid="att-done">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-ok-bg text-ok">
        <Check size={28} strokeWidth={2.6} />
      </span>
      <div className="mt-3 text-[20px] font-extrabold">{done.title}</div>
      <div className="mt-1 max-w-[440px] text-[14.5px] text-muted">{done.sub}</div>
      <button onClick={onUndo} className="mt-4 flex h-10 items-center gap-2 rounded-full bg-mist px-4 text-[14px] font-bold hover:bg-frost" data-testid="att-undo">
        <RotateCcw size={15} /> Annuler
      </button>
    </motion.section>
  )
}
function useDone() {
  const [done, setDone] = useState<Done | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const show = (d: Done) => {
    window.clearTimeout(timer.current)
    setDone(d)
    timer.current = window.setTimeout(() => setDone(null), 3500)
  }
  const undo = () => {
    window.clearTimeout(timer.current)
    done?.undo()
    setDone(null)
  }
  return { done, show, undo }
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
    <section className="card p-6" data-testid="att-ready">
      <CardHead
        tone="ok"
        tag={`Prêt à valider · ${lines.length}`}
        title="LocMate a tout préparé, vous vérifiez en un coup d’œil"
        sub="Montant exact et nom dans le libellé. Rien n’est validé sans votre clic."
        link={() => go({ vue: 'operations', filtre: 'atraiter' })}
      />
      <div className="mt-4 rounded-2xl bg-mist/70 px-4">
        {lines.slice(0, 4).map((l) => (
          <button key={l.id} onClick={() => onOpen({ type: 'line', id: l.id })} className="flex w-full items-center gap-3 border-b border-line/70 py-3 text-left text-[14.5px] last:border-0 hover:text-brand">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ok-bg text-ok">
              <Check size={13} strokeWidth={3} />
            </span>
            <span className="min-w-0 flex-1 truncate">
              <b>{l.label}</b> <span className="text-muted">· {describe(l.suggestion!)}</span>
            </span>
            <span className={cn('num shrink-0 font-bold', l.amount > 0 && 'text-ok')}>
              {l.amount > 0 ? '+' : '−'}
              {eur(Math.abs(l.amount), true)}
            </span>
          </button>
        ))}
        {lines.length > 4 && <div className="py-3 text-[13.5px] text-muted">et {lines.length - 4} autres · total {eur(sum, true)}</div>}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button variant="brand" size="lg" icon={<Check size={16} />} onClick={accept} data-testid="att-accept-all">
          Tout valider · {lines.length}
        </Button>
        <Button size="lg" onClick={() => go({ vue: 'operations', filtre: 'atraiter' })}>
          Voir une par une
        </Button>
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

/** Ce que le choix va changer, en une phrase. */
const CONSEQUENCE: Record<Match['kind'], string> = {
  loyer: 'le loyer sera marqué payé sur le compte du locataire',
  depot: 'le dépôt de garantie sera enregistré comme reçu',
  facture: 'la facture sera marquée payée',
  reversement: 'le virement au propriétaire sera confirmé',
  frais_bancaires: 'classé en frais bancaires',
  honoraires: 'classé en honoraires transférés à l’agence',
  remboursement: 'classé en remboursement',
  appel_fonds: 'l’appel de fonds sera marqué réglé',
  attente: 'mis de côté, à affecter plus tard',
}

type DecideItem = { type: 'line'; id: string; l: BankLine } | { type: 'gap'; id: string; e: Echeance }
function DecideCard({ items, go, onOpen }: { items: DecideItem[]; go: FinanceGo; onOpen: (r: Ref) => void }) {
  const [i, setI] = useState(0)
  const [pick, setPick] = useState(0)
  const [remember, setRemember] = useState(false)
  const { done, show, undo } = useDone()
  const s = useStore()
  const describe = useDescribe()
  if (done) return <DoneCard done={done} onUndo={undo} />
  if (!items.length) return null
  const idx = Math.min(i, items.length - 1)
  const it = items[idx]
  const reset = () => (setPick(0), setRemember(false))
  const next = () => (setI((idx + 1) % items.length), reset())
  const head = (
    <div className="mb-4 flex items-center justify-between gap-3">
      <Tag tone="warn">À décider · {items.length}</Tag>
      <Counter i={idx} n={items.length} next={next} />
    </div>
  )

  if (it.type === 'gap') {
    const e = it.e
    const t = s.tenants.find((x) => x.id === e.tenantId)
    const g = paymentGap(e)!
    const line = s.bankLines.find((l) => l.match?.echeanceId === e.id)
    const lastPay = e.payments[e.payments.length - 1]
    const months = monthsOf(e)
    const opts = [
      { label: `Relancer les ${eur(dueOf(e))} restants`, why: 'le bail reste payé au trimestre', then: 'un rappel partira selon les règles de relance de l’agence', run: () => s.setArrangement(e.id, 'garder', 'Solde à relancer') },
      { label: 'Accepter le paiement au mois', why: 'pour ce trimestre seulement', then: `plus de relance ; ${eur(monthlyOf(e))} attendus le 1er de chaque mois`, run: () => s.setArrangement(e.id, 'mensuel_accepte', 'Paiement mensuel accepté pour cet avis') },
    ]
    const validate = () => {
      const o = opts[pick]
      o.run()
      reset()
      show({ title: 'C’est noté', sub: `${t?.firstName} ${t?.lastName} · ${o.label.toLowerCase()}. Visible dans Loyers et sur le compte du locataire.`, undo: () => useStore.setState((st) => ({ echeances: st.echeances.map((x) => (x.id === e.id ? { ...x, arrangement: undefined } : x)) })) })
    }
    return (
      <section className="card p-6" data-testid="att-decide">
        {head}
        <AmountHead amount={lastPay?.amount ?? paidOf(e)} title={`${t?.firstName} ${t?.lastName} · paiement reçu`} status="Différent du bail" tone="warn" meta={`${lastPay ? fmtDate(lastPay.date, 'long') : ''} · avis ${coverOf(e)}`} />
        <div className="mt-5">
          <FlowPath
            steps={[
              { label: 'Avis trimestriel', state: 'done', sub: `${eur(totalOf(e))} · ${coverOf(e)}` },
              { label: 'Paiement reçu', state: 'done', sub: `${g.monthsPaid} mois sur ${months}` },
              { label: 'Votre décision', state: 'wait', sub: 'relancer ou accepter' },
              { label: 'Suivi du solde', state: 'todo', sub: 'automatique ensuite' },
            ]}
          />
        </div>
        {line && (
          <div className="mt-5">
            <BankLabel label={line.label} />
          </div>
        )}
        <div className="mt-5 flex gap-2">
          {Array.from({ length: months }, (_, k) => {
            const paid = k < (g.monthsPaid ?? 0)
            return (
              <div key={k} className={cn('flex-1 rounded-2xl px-3 py-3 text-center', paid ? 'bg-ok-bg text-ok' : 'border-2 border-dashed border-line-strong text-muted')}>
                <div className="text-[13px] font-semibold capitalize">{monthLabel(addMonths(e.period, k)).split(' ')[0]}</div>
                <div className="mt-0.5 flex items-center justify-center gap-1 text-[15px] font-extrabold">{paid ? <><Check size={15} strokeWidth={3} /> payé</> : eur(monthlyOf(e))}</div>
              </div>
            )
          })}
        </div>
        <Proposals title="Que fait-on pour le reste ?" opts={opts} pick={pick} setPick={setPick} />
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button size="lg" variant="brand" icon={<Check size={16} />} onClick={validate} data-testid="att-decide-ok">
            {opts[pick].label}
          </Button>
          <Button size="lg" variant="ghost" onClick={() => go({ vue: 'loyers', sous: 'echeances' })}>
            Voir dans Loyers
          </Button>
        </div>
      </section>
    )
  }

  const l = it.l
  const ms = candidates(l, s).filter((m) => m.kind !== 'attente')
  const opts = ms.map((m) => ({ m, label: describe(m), why: m === l.suggestion ? (l.suggestion?.reason ?? 'proposé par LocMate') : m.kind === 'depot' || m.kind === 'remboursement' ? MATCH_LABEL[m.kind] : 'même montant', then: CONSEQUENCE[m.kind] }))
  const pattern = l.label.split(/\s+/).filter((w) => w.length > 2 && !/^\d+$/.test(w)).slice(0, 3).join(' ')
  const apply = (m: Match, text: string) => {
    const prev = l
    s.resolveLine(l.id, matchOf(m), { remember: remember && pattern && m.kind !== 'attente' ? pattern : undefined })
    reset()
    show({
      title: m.kind === 'attente' ? 'Mis de côté' : 'C’est rapproché',
      sub: `${text} · ${l.amount > 0 ? '+' : '−'}${eur(Math.abs(l.amount), true)}. ${m.kind === 'attente' ? 'Il reste visible dans Opérations, rien ne bloque.' : 'Comptabilité mise à jour.'}`,
      undo: () => (useStore.getState().resolveLine(prev.id, null), useStore.setState((st) => ({ bankLines: st.bankLines.map((x) => (x.id === prev.id ? prev : x)) }))),
    })
  }
  return (
    <section className="card p-6" data-testid="att-decide">
      {head}
      <AmountHead amount={l.amount} title={`${l.label.replace(/^(VIR|PRLV)( SEPA| INST)?\s+/, '').split(' REF')[0]} · ${l.amount > 0 ? 'virement reçu' : 'paiement émis'}`} status="À rapprocher" tone="warn" meta={fmtDate(l.date, 'long')} />
      <div className="mt-5">
        <FlowPath
          steps={[
            { label: 'Mouvement bancaire', state: 'done', sub: `relevé du ${fmtDayMonth(l.date)}` },
            { label: 'Rapprochement', state: 'wait', sub: opts.length > 1 ? `${opts.length} possibilités` : 'à décider' },
            { label: 'Justificatif', state: 'todo', sub: 'selon le choix' },
            { label: 'Comptabilisé', state: 'todo', sub: 'automatique' },
          ]}
        />
      </div>
      <div className="mt-5">
        <BankLabel label={l.label} />
      </div>
      {opts.length ? (
        <Proposals title={opts.length > 1 ? 'Rapprochements proposés par LocMate · à vous de choisir' : 'Proposition de LocMate'} opts={opts} pick={pick} setPick={setPick}>
          {pattern && (
            <label className="mt-3 flex items-center gap-2.5 text-[14px]">
              <input type="checkbox" checked={remember} onChange={(ev) => setRemember(ev.target.checked)} className="h-4 w-4 accent-[#1f6bff]" /> Mémoriser pour les prochains relevés (« {pattern} »)
            </label>
          )}
        </Proposals>
      ) : (
        <div className="mt-5 rounded-2xl bg-warn-bg/60 px-4 py-3.5 text-[14.5px]">LocMate n’a rien trouvé de sûr. Cherchez à quoi correspond ce mouvement, ou mettez-le de côté.</div>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {opts.length > 0 && (
          <Button size="lg" variant="brand" icon={<Check size={16} />} onClick={() => apply(opts[pick].m, opts[pick].label)} data-testid="att-decide-ok">
            Rapprocher : {opts[pick].label.split(' · ').slice(0, 2).join(' · ')}
          </Button>
        )}
        <Button size="lg" variant="ghost" onClick={() => onOpen({ type: 'line', id: l.id })}>
          Autre rapprochement
        </Button>
        <Button size="lg" variant="ghost" onClick={() => apply({ kind: 'attente' }, 'Compte d’attente')}>
          Compte d’attente
        </Button>
      </div>
    </section>
  )
}

/** L'encadré des propositions, comme dans le détail d'une opération : grandes options, la raison, ce qui va changer. */
function Proposals({ title, opts, pick, setPick, children }: { title: string; opts: { label: string; why: string; then: string }[]; pick: number; setPick: (i: number) => void; children?: ReactNode }) {
  return (
    <div className="mt-5 rounded-2xl border border-[#f3d9a4] bg-[#fffaf0] p-4">
      <div className="text-[13.5px] font-bold text-warn">{title}</div>
      <div className="mt-3 space-y-2">
        {opts.map((o, k) => (
          <button key={k} onClick={() => setPick(k)} className={cn('flex w-full items-start gap-3 rounded-xl px-4 py-3.5 text-left transition', pick === k ? 'bg-white ring-2 ring-brand' : 'bg-white/70 hover:bg-white')} data-testid="att-option">
            <span className={cn('mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full', pick === k ? 'bg-brand' : 'ring-2 ring-line-strong')}>{pick === k && <span className="h-2 w-2 rounded-full bg-white" />}</span>
            <span className="min-w-0">
              <span className="block text-[15.5px] font-bold">{o.label}</span>
              <span className="block text-[13.5px] text-muted">{o.why}</span>
              <span className="mt-1 block text-[13.5px] font-semibold text-ok">→ {o.then}</span>
            </span>
          </button>
        ))}
      </div>
      {children}
    </div>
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
    <span className="flex items-center gap-3 text-[13.5px] text-muted">
      <span className="flex gap-1">
        {Array.from({ length: n }, (_, k) => (
          <span key={k} className={cn('h-2 rounded-full transition-all', k === i ? 'w-5 bg-brand' : 'w-2 bg-line-strong')} />
        ))}
      </span>
      {i + 1} sur {n}
      <button onClick={next} className="font-bold text-brand" data-testid="att-next">
        Suivant →
      </button>
    </span>
  )
}

function CompleteCard({ invoices, go }: { invoices: ReturnType<typeof useAttention>['complete']; go: FinanceGo }) {
  const s = useStore()
  const { done, show, undo } = useDone()
  if (done) return <DoneCard done={done} onUndo={undo} />
  if (!invoices.length) return null
  const i = invoices[0]
  const line = s.bankLines.find((l) => l.match?.invoiceId === i.id)
  const attach = (name: string) => {
    s.updateInvoice(i.id, { file: name }, 'Justificatif joint depuis l’accueil')
    show({ title: 'Facture jointe', sub: `${i.supplier} · ${i.number} · ${eur(i.ttc, true)}. Le comptable la retrouvera dans les documents du mois.`, undo: () => s.updateInvoice(i.id, { file: undefined }, 'Justificatif retiré') })
  }
  const place = (() => {
    const l = s.lots.find((x) => x.id === i.lotId)
    return l ? `${s.buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}` : 'facture commune'
  })()
  return (
    <section className="card p-6" data-testid="att-complete">
      <div className="mb-4 flex items-center justify-between gap-3">
        <Tag tone="crit">À compléter · {invoices.length}</Tag>
        <button onClick={() => go({ vue: 'operations', filtre: 'justif' })} className="text-[13.5px] font-bold text-brand" data-testid="see-in-ops">
          Voir dans Opérations →
        </button>
      </div>
      <AmountHead amount={-(line ? Math.abs(line.amount) : i.ttc)} title={`${i.supplier} · ${line ? 'paiement émis' : `facture ${i.number}`}`} status="Justificatif manquant" tone="crit" meta={`${place}${line ? ` · ${fmtDate(line.date, 'long')}` : ''}`} />
      <div className="mt-5">
        <FlowPath
          steps={[
            { label: line ? 'Mouvement bancaire' : 'Facture saisie', state: 'done', sub: line ? `relevé du ${fmtDayMonth(line.date)}` : i.number },
            { label: 'Rapprochement', state: 'done', sub: i.supplier },
            { label: 'Justificatif', state: 'wait', sub: 'la facture à joindre' },
            { label: 'Comptabilisé', state: 'todo', sub: 'dès la pièce jointe' },
          ]}
        />
      </div>
      {line && (
        <div className="mt-5">
          <BankLabel label={line.label} />
        </div>
      )}
      <div className="mt-5">
        <AttachZone onFile={attach} demo={`facture_${i.supplier.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${i.number}.pdf`} />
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

function MonthRail({ decide, complete }: { decide: number; complete: number }) {
  const echeances = useStore((s) => s.echeances)
  const relances = useStore((s) => s.relances)
  const lines = useStore((s) => s.bankLines)
  const last = useStore((s) => s.lastStatement)
  const closed = useStore((s) => s.closedPeriods.includes(PERIOD))
  const cov = statementCoverage(useStore((s) => s.bankStatements), useStore((s) => s.statementFrequency))
  const m = useMetrics()
  const cur = echeances.filter((e) => e.period === PERIOD)
  const quarterly = cur.filter((e) => monthsOf(e) > 1).length
  const rel = relances.filter((r) => r.date.startsWith(PERIOD)).length
  const ok = lines.filter((l) => l.status === 'identifie').length
  const steps: { t: string; s: string; st: 'done' | 'now' | 'todo' }[] = [
    { t: `1er ${month} · Avis envoyés`, s: `${cur.length} avis${quarterly ? ` · dont ${quarterly} trimestriel${quarterly > 1 ? 's' : ''}` : ''}`, st: 'done' },
    { t: 'Relances', s: rel ? `${rel} envoyée${rel > 1 ? 's' : ''} ce mois-ci` : `${m.lateTenants.length} locataire${m.lateTenants.length > 1 ? 's' : ''} à relancer`, st: rel ? 'done' : 'todo' },
    { t: `Relevés du mois · ${cov.ofMonth.length}`, s: `${cov.ofMonth.map((x) => fmtDayMonth(x.periodEnd)).join(', ') || '—'} · ${ok} lignes sur ${lines.length} rapprochées · prochain attendu le ${fmtDayMonth(cov.nextExpected)}`, st: cov.late ? 'todo' : ok === lines.length ? 'done' : 'now' },
    { t: `${fmtDayMonth(TODAY)} · Aujourd’hui`, s: `${decide} décision${decide > 1 ? 's' : ''}, ${complete} pièce${complete > 1 ? 's' : ''} à joindre`, st: 'now' },
    { t: 'Reversements', s: m.readyVirements ? `${m.readyVirements} prêts · ${eur(m.toReverse)}` : 'à préparer après contrôle', st: 'todo' },
    { t: `Clôture d’${month}`, s: 'CRG, honoraires, TVA', st: closed ? 'done' : 'todo' },
  ]
  return (
    <aside className="card p-5" data-testid="month-rail">
      <div className="text-[12px] font-bold tracking-[0.07em] text-faint uppercase">{month} · où en est le mois</div>
      <div className="mt-2">
        {steps.map((x) => (
          <div key={x.t} className="flex gap-3 border-b border-line py-2.5 last:border-0">
            <span className={cn('mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full', x.st === 'done' ? 'bg-ok text-white' : x.st === 'now' ? 'ring-2 ring-brand ring-inset' : 'ring-2 ring-line ring-inset')}>{x.st === 'done' && <Check size={11} strokeWidth={3} />}</span>
            <span className="text-[13px]">
              <b>{x.t}</b>
              <span className="block text-[12px] text-muted">{x.s}</span>
            </span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[12.5px] text-muted">Rien ne bloque : ce qui reste ouvert est simplement reporté sur le mois suivant.</p>
    </aside>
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

function useMoney() {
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
    ...(m.readyVirements ? [{ c: '#1f6bff', t: `${m.readyVirements} reversements prêts`, s: 'à saisir dans votre banque', v: eur(ready), to: () => go({ vue: 'proprietaires', sous: 'reversements' }) }] : []),
  ]
  if (part === 'money')
    return (
      <section className="card p-6" data-testid="money-flows">
        <h3 className="text-[16px] font-bold">Où est passé l’argent d’{month}</h3>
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
              <div className="text-[18px] font-bold">{monthLabel(PERIOD).replace(/^./, (c) => c.toUpperCase())} clôturé{closure ? ` le ${fmtDayMonth(closure.at)}` : ''} · les étapes du mois sont terminées</div>
              <div className="text-[13px] text-[#2c6b48]">Le mois est figé : une correction éventuelle passera sur le mois suivant, avec son motif.</div>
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
            ['CRG', `${crg} relevés de gestion`, 'espace propriétaire'],
            ['Honoraires', `${eur(m.commissions)} HT`, 'facture émise'],
            ['Écritures', `${closure?.entries ?? 0} verrouillées`, 'export prêt pour le cabinet'],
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
            <h3 className="text-[16px] font-bold">Où est passé l’argent d’{month}</h3>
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
            <h3 className="text-[16px] font-bold">Documents d’{month}</h3>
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

