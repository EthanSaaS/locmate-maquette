import { MVP } from '../lib/edition'
import { motion } from 'motion/react'
import { AlertTriangle, ArrowDownLeft, ArrowRight, ArrowUpRight, BookOpen, Check, ChevronDown, ChevronRight, Clock, FileText, Landmark, Lock, Paperclip, Receipt, Scale, Search, ShieldCheck, Upload, UploadCloud } from 'lucide-react'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CATEGORIES, CATEGORY_DEFAULT_PAYER, INVOICE_STATUS, LINE_STATUS, MATCH_LABEL, FORMAT_LABEL, norm, type BankLine, type Match, type MatchKind, type SupplierInvoice, FUNDS_LABEL, BEARER_LABEL } from '../data/accounting'
import { PERIOD, TODAY, addDays } from '../data/seed'
import { dueOf, r2, monthName } from '../lib/finance'
import { eur, fmtDate, fmtDayMonth, monthLabel } from '../lib/format'
import { JOURNALS, useLedger } from '../lib/ledger'
import { useMetrics } from '../lib/selectors'
import { revStatusMeta } from '../lib/status'
import { useStore, usePlanHas } from '../store/store'
import { planHas } from '../lib/access'
import { useLotAccounts } from '../lib/lotAccounts'
import { DocumentsCenter, useAccountantDocs } from './FinanceLots'
import { AgencyIncome } from './AgencyIncome'
import { BankImportDialog } from '../ui/BankImport'
import { Mate, Button, Dialog, Input, Pills, Select, Sheet, Spinner, Status, cn, Seg } from '../ui/kit'
import { VatCenter } from './VatCenter'
import { YearEndCard } from '../ui/AccountDocs'
import { useMoney } from './FinanceHome'
import { allocate, SPLIT_LABEL, type SplitMethod } from '../lib/allocation'
import { useVatReturn } from '../lib/vatReturn'
import { Exports, Journal, Tresorerie, useBalances } from './Compta'
import { Comptes, Regularisation, Revisions } from './ComptaPlus'
import { PostingNotice, PostingPlan, ReasonField, usePosting } from '../ui/CorrectionKit'
import { reasonMissing } from '../lib/corrections'

/**
 * Comptabilité LocMate en trois espaces, pensée pour un gestionnaire non comptable :
 * on suit des opérations et des documents ; les écritures se font seules, en arrière-plan,
 * et restent consultables pour qui en a besoin.
 */
export type Ref = { type: 'line'; id: string } | { type: 'invoice'; id: string } | { type: 'declared'; echeanceId: string; idx: number } | { type: 'transfer'; ownerId: string }
interface Op {
  key: string
  date: string
  dir: 'in' | 'out' | 'doc'
  title: string
  sub: string
  amount: number
  status: { label: string; tone: 'ok' | 'warn' | 'crit' | 'brand' | 'neutral' }
  todo: boolean
  file?: boolean
  ref: Ref
  group: 'encaissement' | 'decaissement' | 'facture'
}

export type ComptaTab = 'controles' | 'operations' | 'comptes' | 'tva' | 'honoraires' | 'cloture'
/** Anciennes sous-vues → onglet et vue (liens des contrôles) */
const SUB_TO: Record<string, [ComptaTab, string?]> = { comptes: ['comptes', 'comptes'], journal: ['comptes', 'journal'], charges: ['comptes', 'charges'], loyers: ['comptes', 'loyers'], releves: ['operations', 'releves'], tva: ['tva'], cloture: ['controles'], exports: ['cloture', 'exports'], documents: ['cloture', 'documents'] }

/**
 * Comptabilité : un seul niveau d'onglets, chacun répond à une question.
 * Les vues secondaires (« Voir ») restent dans la page, sans troisième menu.
 */
export function ComptaHub({ tab, voir, go, bankFeed }: { tab: ComptaTab; voir?: string; go: (t: ComptaTab, voir?: string) => void; bankFeed: ReactNode }) {
  const [open, setOpen] = useState<Ref | null>(null)
  const c = useControls()
  const vatOn = useStore((s) => s.features.tva)
  const exportsOn = usePlanHas('accountant_portal')
  const t: ComptaTab = tab === 'tva' && !vatOn ? 'controles' : tab
  const view = (opts: [string, string][], def: string) => {
    const cur = opts.some(([k]) => k === voir) ? voir! : def
    return {
      cur,
      bar: (
        <div className="mb-5 flex flex-wrap items-center gap-1 text-[13px]" data-testid="compta-voir">
          <span className="mr-1 text-faint">Voir :</span>
          {opts.map(([k, l]) => (
            <button key={k} onClick={() => go(t, k)} className={cn('rounded-full px-3 py-1 font-semibold transition-colors', cur === k ? 'bg-frost text-electric' : 'text-muted hover:text-ink')}>
              {l}
            </button>
          ))}
        </div>
      ),
    }
  }
  const ops = view([['ops', 'Opérations et factures'], ['fil', 'Fil du compte'], ['releves', 'Relevés importés']], 'ops')
  const cpt = view([['comptes', 'Comptes'], ['journal', 'Journal'], ['charges', 'Régularisation des charges'], ['loyers', 'Indexation des loyers']], 'comptes')
  const clo = view([['documents', 'Documents (PDF)'], ['exports', 'Exports et cabinet']], 'documents')
  return (
    <div>
      <div className="mb-5">
        <Seg
          value={t}
          onChange={(x) => go(x)}
          items={[
            { value: 'controles' as const, label: 'Rapprochement du mois', count: c.todo },
            { value: 'operations' as const, label: 'Opérations et banque' },
            { value: 'comptes' as const, label: 'Journal et comptes' },
            ...(vatOn ? [{ value: 'tva' as const, label: 'TVA' }] : []),
            { value: 'honoraires' as const, label: 'Honoraires' },
            { value: 'cloture' as const, label: 'Documents et exports' },
          ]}
        />
      </div>
      <motion.div key={t} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
        {t === 'controles' && <Controles onOpen={setOpen} goComptes={(x = 'cloture') => go(...(SUB_TO[x] ?? ['cloture', 'cloture']))} />}
        {t === 'operations' && (
          <>
            {ops.bar}
            {ops.cur === 'ops' && <Flux onOpen={setOpen} />}
            {ops.cur === 'fil' && bankFeed}
            {ops.cur === 'releves' && <Releves />}
          </>
        )}
        {t === 'comptes' && (
          <>
            {cpt.bar}
            {cpt.cur === 'comptes' && <Comptes />}
            {cpt.cur === 'journal' && <Journal />}
            {cpt.cur === 'charges' && <Regularisation />}
            {cpt.cur === 'loyers' && <Revisions />}
          </>
        )}
        {t === 'tva' && <VatCenter />}
        {t === 'honoraires' && <AgencyIncome />}
        {t === 'cloture' && (
          <>
            {clo.bar}
            {clo.cur === 'documents' && <DocumentsCenter />}
            {clo.cur === 'exports' && !exportsOn && !MVP && <PlanNote plan="Connecter" text="Exports FEC, ACD, Quadra, Sage, Pennylane et Dext, et espace sécurisé où votre cabinet comptable récupère écritures, relevés et pièces sans vous les demander." />}
            {clo.cur === 'exports' && exportsOn && (
              <>
                <CabinetSection />
                <div className="mt-6">
                  <Exports />
                </div>
              </>
            )}
          </>
        )}
      </motion.div>
      <OpSheet r={open} onClose={() => setOpen(null)} />
    </div>
  )
}

// ── Données : une seule liste d'opérations, dérivée des mêmes sources que tout le logiciel ──
function useOps(): Op[] {
  const lines = useStore((s) => s.bankLines)
  const invoices = useStore((s) => s.invoices)
  const echeances = useStore((s) => s.echeances)
  const tenants = useStore((s) => s.tenants)
  const owners = useStore((s) => s.owners)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const reversements = useStore((s) => s.reversements)
  return useMemo(() => {
    const place = (id?: string) => {
      const l = lots.find((x) => x.id === id)
      return l ? `${buildings.find((b) => b.id === l.buildingId)?.name} ${l.number}` : ''
    }
    const T = (id?: string) => tenants.find((t) => t.id === id)
    const out: Op[] = []
    lines.forEach((l) => {
      const m = l.match
      const inv = invoices.find((i) => i.id === m?.invoiceId)
      const t = T(m?.tenantId)
      const title =
        l.status === 'identifie' && m
          ? m.kind === 'loyer'
            ? `Loyer · ${t?.firstName} ${t?.lastName}`
            : m.kind === 'facture'
              ? `Règlement · ${inv?.supplier}`
              : m.kind === 'reversement'
                ? `Reversement · ${owners.find((o) => o.id === m.ownerId)?.name}`
                : MATCH_LABEL[m.kind]
          : l.label
      const e = echeances.find((x) => x.id === m?.echeanceId)
      out.push({ key: l.id, date: l.date, dir: l.amount > 0 ? 'in' : 'out', title, sub: l.status === 'identifie' ? `${place(e?.lotId ?? inv?.lotId)}${m?.note === 'confirme-declare' ? ' · paiement déclaré confirmé' : ''}` || l.label : 'Mouvement bancaire importé', amount: l.amount, status: LINE_STATUS[l.status], todo: l.status !== 'identifie', ref: { type: 'line', id: l.id }, group: l.amount > 0 ? 'encaissement' : 'decaissement' })
    })
    invoices.forEach((i) => out.push({ key: i.id, date: i.date, dir: 'doc', title: `Facture · ${i.supplier}`, sub: `${i.category}${i.lotId ? ` · ${place(i.lotId)}` : ''}`, amount: -i.ttc, status: INVOICE_STATUS[i.status], todo: i.status === 'a_verifier' || i.status === 'anomalie' || !i.file || !i.ownerId, file: !!i.file, ref: { type: 'invoice', id: i.id }, group: 'facture' }))
    echeances.forEach((e) =>
      e.payments.forEach((p, idx) => {
        if (p.confirmed !== false) return
        const t = T(e.tenantId)
        out.push({ key: `${e.id}-${idx}`, date: p.date, dir: 'in', title: `Paiement déclaré · ${t?.firstName} ${t?.lastName}`, sub: `${place(e.lotId)} · ${p.mode.toLowerCase()} · en attente du relevé`, amount: p.amount, status: { label: 'À confirmer par relevé', tone: 'warn' }, todo: false, ref: { type: 'declared', echeanceId: e.id, idx }, group: 'encaissement' })
      }),
    )
    reversements.filter((r) => r.status === 'en_cours').forEach((r) => out.push({ key: `rv-${r.ownerId}`, date: r.transmittedAt ?? TODAY, dir: 'out', title: `Virement transmis · ${owners.find((o) => o.id === r.ownerId)?.name}`, sub: 'Saisi dans votre banque · en attente de débit sur relevé', amount: -(r.amountSent ?? 0), status: { label: 'En attente de relevé', tone: 'brand' }, todo: false, ref: { type: 'transfer', ownerId: r.ownerId }, group: 'decaissement' }))
    return out.sort((a, b) => b.date.localeCompare(a.date))
  }, [lines, invoices, echeances, tenants, owners, lots, buildings, reversements])
}

// ── 1. Flux & opérations ──────────────────────────────────────────
function Flux({ onOpen }: { onOpen: (r: Ref) => void }) {
  const ops = useOps()
  const last = useStore((s) => s.lastStatement)
  const [f, setF] = useState<'tout' | 'encaissement' | 'decaissement' | 'facture' | 'atraiter'>('tout')
  const [q, setQ] = useState('')
  const [limit, setLimit] = useState(30)
  const [inv, setInv] = useState(false)
  const [bank, setBank] = useState(false)
  const list = ops.filter((o) => (f === 'tout' || (f === 'atraiter' ? o.todo : o.group === f)) && (!q || norm(`${o.title} ${o.sub}`).includes(norm(q))))
  const month = ops.filter((o) => o.date.startsWith(PERIOD))
  const inConfirmed = month.filter((o) => o.ref.type === 'line' && o.amount > 0 && o.status.label === 'Identifié').reduce((a, o) => a + o.amount, 0)
  const toPay = useStore((s) => s.invoices).filter((i) => i.status === 'a_payer' || i.status === 'partiel')
  return (
    <>
      <div className="grid gap-3 md:grid-cols-[1fr_1fr_1.2fr]">
        <button onClick={() => setInv(true)} className="flex items-center gap-4 rounded-2xl border-2 border-dashed border-ice bg-white p-5 text-left transition hover:border-brand">
          <span className="btn-brand flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white">
            <Receipt size={20} />
          </span>
          <span>
            <span className="block text-[15px] font-bold">Importer une facture</span>
            <span className="block text-[13px] text-muted">PDF ou photo · lue, associée au bien, comptabilisée</span>
          </span>
        </button>
        <button onClick={() => setBank(true)} className="flex items-center gap-4 rounded-2xl border border-line bg-white p-5 text-left transition hover:border-line-strong">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-frost text-brand">
            <Upload size={20} />
          </span>
          <span>
            <span className="block text-[15px] font-bold">Importer un relevé</span>
            <span className="block text-[13px] text-muted">Dernier relevé rapproché : {fmtDayMonth(last.date)}</span>
          </span>
        </button>
        <div className="grid grid-cols-2 gap-2">
          <Kpi label="Encaissé (confirmé)" value={eur(inConfirmed)} sub="ce mois, d’après les relevés" />
          <Kpi label="Factures à payer" value={eur(toPay.reduce((a, i) => a + i.ttc - i.paid, 0))} sub={`${toPay.length} facture${toPay.length > 1 ? 's' : ''}`} />
        </div>
      </div>

      <div className="mt-6 mb-4 flex flex-wrap items-center justify-between gap-3">
        <Pills
          value={f}
          onChange={setF}
          items={[
            { value: 'tout', label: 'Tout' },
            { value: 'encaissement', label: 'Encaissements' },
            { value: 'decaissement', label: 'Décaissements' },
            { value: 'facture', label: 'Factures' },
            { value: 'atraiter', label: 'À traiter', count: ops.filter((o) => o.todo).length },
          ]}
        />
        <div className="relative w-full sm:w-64">
          <Search size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-faint" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Locataire, fournisseur, bien…" className="h-10 w-full rounded-full border border-line bg-white pr-3 pl-9 text-[14px] outline-none focus:border-brand" />
        </div>
      </div>

      <div className="card overflow-hidden">
        {list.length === 0 && <div className="p-8 text-center text-[14px] text-muted">Aucune opération.</div>}
        {list.slice(0, limit).map((o) => (
          <button key={o.key} onClick={() => onOpen(o.ref)} className="group flex w-full items-center gap-3 border-b border-line px-5 py-3 text-left last:border-0 hover:bg-mist/60">
            <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', o.dir === 'in' ? 'bg-ok-bg text-ok' : o.dir === 'out' ? 'bg-mist text-body' : 'bg-frost text-brand')}>{o.dir === 'in' ? <ArrowDownLeft size={16} /> : o.dir === 'out' ? <ArrowUpRight size={16} /> : <FileText size={16} />}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold">{o.title}</span>
              <span className="block truncate text-[12px] text-muted">
                {fmtDayMonth(o.date)} · {o.sub}
              </span>
            </span>
            {o.dir === 'doc' && <Paperclip size={14} className={o.file ? 'text-brand' : 'text-crit'} />}
            <span className={cn('num w-28 text-right text-[15px] font-bold', o.amount > 0 && 'text-ok')}>
              {o.amount > 0 ? '+' : '−'}
              {eur(Math.abs(o.amount), true)}
            </span>
            <span className="hidden w-40 justify-end md:flex">
              <Status tone={o.status.tone}>{o.status.label}</Status>
            </span>
            <ChevronRight size={16} className="text-faint group-hover:text-brand" />
          </button>
        ))}
        {list.length > limit && (
          <button onClick={() => setLimit(limit + 50)} className="w-full py-3.5 text-[14px] font-semibold text-brand hover:bg-mist">
            Afficher plus · {list.length - limit} opérations
          </button>
        )}
      </div>
      <InvoiceImport open={inv} onClose={() => setInv(false)} />
      <BankImportDialog open={bank} onClose={() => setBank(false)} />
    </>
  )
}

function Kpi({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-2xl border border-line bg-white px-4 py-3">
      <div className="text-[12px] text-muted">{label}</div>
      <div className="num text-[17px] font-bold">{value}</div>
      <div className="truncate text-[12px] text-faint">{sub}</div>
    </div>
  )
}

// ── Parcours de l'argent : rend la contrepartie évidente ─────────
export function FlowPath({ steps }: { steps: { label: string; state: 'done' | 'wait' | 'todo'; sub?: string }[] }) {
  return (
    <div className="no-scrollbar -mx-1 overflow-x-auto px-1 pb-1">
      <div className="flex min-w-max items-start gap-1">
        {steps.map((s, i) => (
          <div key={s.label} className="flex items-start gap-1">
            <div className="w-[104px] text-center">
              <span className={cn('mx-auto flex h-8 w-8 items-center justify-center rounded-full', s.state === 'done' ? 'bg-ok text-white' : s.state === 'wait' ? 'bg-warn-bg text-warn' : 'border-2 border-dashed border-line-strong text-faint')}>{s.state === 'done' ? <Check size={15} strokeWidth={3} /> : s.state === 'wait' ? <Clock size={14} /> : i + 1}</span>
              <div className="mt-1.5 text-[12px] leading-tight font-semibold">{s.label}</div>
              {s.sub && <div className="mt-0.5 text-[10.5px] leading-tight text-muted">{s.sub}</div>}
            </div>
            {i < steps.length - 1 && <ArrowRight size={14} className="mt-2.5 shrink-0 text-faint" />}
          </div>
        ))}
      </div>
    </div>
  )
}

function Entries({ ids }: { ids: string[] }) {
  const ledger = useLedger()
  const [open, setOpen] = useState(false)
  const rows = ledger.entries.filter((e) => ids.includes(e.eventId))
  if (!rows.length) return null
  return (
    <div className="rounded-2xl border border-line">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center justify-between px-4 py-3 text-[13px] font-semibold">
        <span className="flex items-center gap-2">
          <BookOpen size={14} className="text-brand" /> Écritures comptables générées ({rows.length})
        </span>
        <ChevronDown size={15} className={cn('transition', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="border-t border-line px-4 py-2">
          {rows.map((e) => (
            <div key={e.id} className="grid grid-cols-[34px_1fr_80px_80px] gap-2 py-1.5 text-[12px]">
              <span title={e.book === 'agence' ? 'Comptabilité de l’agence' : 'Comptabilité de gestion'} className="rounded bg-frost px-1 text-center font-mono text-[10.5px] text-electric">{e.book === 'agence' ? 'AG' : 'GE'}</span>
              <span className="truncate">
                <span className="font-mono">{e.account}</span> <span className="text-muted">{e.accountName}</span>
              </span>
              <span className="num text-right">{e.debit ? eur(e.debit, true) : ''}</span>
              <span className="num text-right">{e.credit ? eur(e.credit, true) : ''}</span>
            </div>
          ))}
          <div className="pt-1 text-[12px] text-faint">Débit = crédit · journaux BQ et OD en gestion · gestion et agence séparées · plan des comptes revu avec le cabinet le 26/11/2026</div>
        </div>
      )}
    </div>
  )
}

function History({ items }: { items: { date: string; by: string; label: string }[] }) {
  return (
    <div>
      <div className="mb-2 text-[12px] font-semibold tracking-[0.08em] text-muted uppercase">Historique</div>
      <div className="space-y-1.5">
        {[...items].reverse().map((h, i) => (
          <div key={i} className="text-[13px]">
            <span className="text-faint">
              {fmtDayMonth(h.date)} · {h.by} ·{' '}
            </span>
            {h.label}
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Détail d'une opération ────────────────────────────────────────
export function OpSheet({ r, onClose, next }: { r: Ref | null; onClose: () => void; next?: { count: number; go: () => void } }) {
  const s = useStore()
  if (!r) return <Sheet open={false} onClose={onClose}>{null}</Sheet>
  const place = (id?: string) => {
    const l = s.lots.find((x) => x.id === id)
    return l ? `${s.buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}` : '—'
  }
  const footer = next ? (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[13.5px] text-muted">{next.count} autre{next.count > 1 ? 's' : ''} à traiter</span>
      <Button variant="brand" iconRight={<ArrowRight size={15} />} onClick={next.go} data-testid="op-next">
        Suivante
      </Button>
    </div>
  ) : undefined
  if (r.type === 'line') {
    const l = s.bankLines.find((x) => x.id === r.id)!
    const st = s.bankStatements.find((x) => x.id === l.statementId)
    const m = l.match
    const e = s.echeances.find((x) => x.id === m?.echeanceId)
    const inv = s.invoices.find((x) => x.id === m?.invoiceId)
    const rev = s.reversements.find((x) => x.ownerId === m?.ownerId)
    const owner = s.owners.find((o) => o.id === (e ? s.lots.find((x) => x.id === e.lotId)?.ownerId : m?.ownerId))
    const steps =
      l.status === 'identifie' && m?.kind === 'loyer'
        ? [
            { label: 'Appel de loyer', state: 'done' as const, sub: e ? fmtDayMonth(e.due) : '' },
            { label: 'Créance locataire', state: 'done' as const, sub: e ? (dueOf(e) > 0 ? `reste ${eur(dueOf(e))}` : 'soldée') : '' },
            { label: 'Encaissement bancaire', state: 'done' as const, sub: `relevé du ${fmtDayMonth(l.date)}` },
            { label: 'Compte du lot', state: 'done' as const, sub: owner?.name },
            { label: 'Reversement', state: rev?.status === 'vire' ? ('done' as const) : rev?.status === 'en_cours' ? ('wait' as const) : ('todo' as const), sub: rev ? revStatusMeta[rev.status].label : '' },
          ]
        : l.status === 'identifie' && m?.kind === 'facture'
          ? [
              { label: 'Facture fournisseur', state: 'done' as const, sub: inv?.number },
              { label: 'Dette à payer', state: 'done' as const, sub: inv?.supplier },
              { label: 'Paiement bancaire', state: 'done' as const, sub: fmtDayMonth(l.date) },
              { label: `Imputée ${inv?.payer === 'agence' ? 'à l’agence' : inv?.payer === 'recuperable' ? 'au locataire' : 'au propriétaire'}`, state: 'done' as const },
            ]
          : l.status === 'identifie' && m?.kind === 'reversement'
            ? [
                { label: 'Compte du lot', state: 'done' as const, sub: owner?.name },
                { label: 'Approuvé', state: 'done' as const },
                { label: 'Transmis à la banque', state: 'done' as const },
                { label: 'Débit confirmé', state: 'done' as const, sub: `relevé du ${fmtDayMonth(l.date)}` },
              ]
            : [
                { label: 'Mouvement bancaire', state: 'done' as const, sub: `relevé du ${fmtDayMonth(l.date)}` },
                { label: 'Rapprochement', state: l.status === 'identifie' ? ('done' as const) : ('wait' as const), sub: l.status === 'identifie' ? MATCH_LABEL[m!.kind] : l.suggestion?.doubt || l.status === 'non_identifie' ? 'à décider' : 'proposition à valider' },
                { label: 'Justificatif', state: l.status === 'identifie' ? ('done' as const) : ('todo' as const), sub: l.status === 'identifie' ? 'non requis' : 'selon le rapprochement' },
                { label: 'Comptabilisé', state: l.status === 'identifie' ? ('done' as const) : ('todo' as const), sub: l.status === 'identifie' ? 'automatiquement' : 'après le rapprochement' },
              ]
    return (
      <Sheet open onClose={onClose} width={600} title={`${l.amount > 0 ? '+' : '−'}${eur(Math.abs(l.amount), true)}`} subtitle={l.label} footer={footer}>
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <Status tone={LINE_STATUS[l.status].tone}>{LINE_STATUS[l.status].label}</Status>
            <span className="text-[13px] text-muted">
              {fmtDate(l.date, 'long')} · {st?.file ?? 'relevé'}
            </span>
          </div>
          <FlowPath steps={steps} />
          <div>
            <div className="mb-1 text-[12px] font-semibold tracking-[0.08em] text-muted uppercase">Libellé de la banque</div>
            <div className="rounded-xl bg-mist px-3 py-2 font-mono text-[13px]" data-testid="bank-label">{l.label}</div>
          </div>
          <LineResolver line={l} />
          <Entries ids={[`ligne-${l.id}`, ...s.corrections.filter((c) => c.source?.id === l.id).map((c) => `correction-${c.id}`)]} />
          <History items={l.history} />
        </div>
      </Sheet>
    )
  }
  if (r.type === 'invoice') return <InvoiceSheet id={r.id} onClose={onClose} place={place} footer={footer} />
  if (r.type === 'declared') {
    const e = s.echeances.find((x) => x.id === r.echeanceId)!
    const p = e.payments[r.idx]
    const t = s.tenants.find((x) => x.id === e.tenantId)
    // Paiement d'un mois passé, lu sur un relevé de la reprise : déjà rapproché
    if (p && p.confirmed !== false)
      return (
        <Sheet open onClose={onClose} width={560} title={`+${eur(p.amount, true)}`} subtitle={`Loyer reçu · ${t?.firstName} ${t?.lastName}`}>
          <div className="space-y-5">
            <FlowPath steps={[{ label: 'Appel de loyer', state: 'done', sub: fmtDayMonth(e.due) }, { label: 'Lu sur le relevé', state: 'done', sub: `${p.mode} · ${fmtDayMonth(p.date)}` }, { label: 'Lettré', state: 'done', sub: `loyer ${monthName(e.period)}` }, { label: 'Compte du lot', state: 'done' }]} />
            <div className="rounded-2xl bg-ok-bg px-4 py-3 text-[14px] text-body">Paiement lu sur le relevé de {monthName(p.date.slice(0, 7))} (reprise des données) et lettré avec le loyer de {monthName(e.period)}{p.date.slice(0, 7) > e.period ? ' : reçu en retard, compté et reversé le mois de son arrivée' : ''}.</div>
          </div>
        </Sheet>
      )
    return (
      <Sheet open onClose={onClose} width={560} title={`+${eur(p?.amount ?? 0, true)}`} subtitle={`Paiement déclaré · ${t?.firstName} ${t?.lastName}`}>
        <div className="space-y-5">
          <FlowPath steps={[{ label: 'Appel de loyer', state: 'done', sub: fmtDayMonth(e.due) }, { label: 'Paiement déclaré', state: 'done', sub: p ? `${p.mode} · ${fmtDayMonth(p.date)}` : '' }, { label: 'Confirmation par relevé', state: 'wait', sub: 'au prochain import' }, { label: 'Compte propriétaire', state: 'todo' }]} />
          <div className="rounded-2xl bg-warn-bg px-4 py-3 text-[14px] text-body">Ce paiement a été saisi à la main. Il réduit la dette du locataire, mais reste <b>en attente de confirmation</b> : il sera rapproché automatiquement dès qu’il apparaîtra sur un relevé importé.</div>
          <Entries ids={[`paiement-${e.id}-${r.idx}`]} />
        </div>
      </Sheet>
    )
  }
  const rev = s.reversements.find((x) => x.ownerId === r.ownerId)!
  const o = s.owners.find((x) => x.id === r.ownerId)
  return (
    <Sheet open onClose={onClose} width={560} title={`−${eur(rev.amountSent ?? 0, true)}`} subtitle={`Reversement · ${o?.name}`}>
      <div className="space-y-5">
        <FlowPath steps={[{ label: 'Comptes des lots', state: 'done' }, { label: 'Approuvé', state: 'done', sub: rev.approvedAt ? fmtDayMonth(rev.approvedAt) : '' }, { label: 'Transmis à la banque', state: 'done', sub: rev.transmittedAt ? fmtDayMonth(rev.transmittedAt) : '' }, { label: 'Débit confirmé', state: 'wait', sub: 'au prochain relevé' }]} />
        <div className="rounded-2xl bg-frost/60 px-4 py-3 text-[14px] text-body">Le virement a été saisi par l’agence dans sa banque. LocMate ne l’exécute pas : il le considérera comme réalisé lorsqu’il apparaîtra au débit d’un relevé importé.</div>
        <CancelTransfer ownerId={rev.ownerId} onDone={onClose} />
      </div>
    </Sheet>
  )
}

/** Annuler un virement rejeté ou non exécuté : motif obligatoire, aucune écriture (rien n'a été débité). */
function CancelTransfer({ ownerId, onDone }: { ownerId: string; onDone: () => void }) {
  const s = useStore()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  if (!open)
    return (
      <Button variant="ghost" onClick={() => setOpen(true)}>
        Annuler ce virement (rejeté ou non exécuté)
      </Button>
    )
  return (
    <div className="space-y-3 rounded-2xl border border-line p-4" data-testid="cancel-transfer">
      <div className="text-[14px] font-semibold">Annuler ce virement</div>
      <ReasonField value={reason} onChange={setReason} placeholder="Ex. : rejeté par la banque, IBAN du propriétaire clôturé" />
      <PostingPlan rows={[{ label: 'Redevient à reverser au propriétaire', amount: 0 }]} foot="Aucune écriture : un reversement ne s’écrit qu’au débit lu sur le relevé bancaire, et rien n’a été débité." />
      <div className="flex gap-2">
        <Button size="sm" variant="brand" disabled={reasonMissing(reason)} onClick={() => (s.cancelTransfer(ownerId, reason), s.toast({ title: 'Virement annulé', description: 'Le montant redevient à reverser' }), onDone())}>
          Annuler le virement
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Garder
        </Button>
      </div>
    </div>
  )
}

/** Ce que le rapprochement va changer, en une phrase. */
const CONSEQUENCE: Record<MatchKind, string> = {
  loyer: 'le loyer sera marqué payé sur le compte du locataire',
  avance: 'inscrit au compte du lot comme loyer payé d’avance',
  depot: 'le dépôt de garantie sera enregistré comme reçu',
  facture: 'la facture sera marquée payée',
  reversement: 'le virement au propriétaire sera confirmé',
  frais_bancaires: 'classé en frais bancaires',
  honoraires: 'classé en honoraires transférés à l’agence',
  remboursement: 'classé en remboursement',
  appel_fonds: 'l’appel de fonds sera marqué réglé',
  attente: 'reste en alerte « à identifier », sans écriture, jusqu’à son affectation',
}

/** Associer un mouvement bancaire : en vocabulaire métier, jamais en comptes. */
function LineResolver({ line }: { line: BankLine }) {
  const s = useStore()
  const [edit, setEdit] = useState(line.status !== 'identifie' && !line.suggestion)
  const [kind, setKind] = useState<MatchKind>(line.amount > 0 ? 'loyer' : 'facture')
  const [target, setTarget] = useState('')
  const [remember, setRemember] = useState(false)
  const [alt, setAlt] = useState(0)
  const pattern = line.label.split(/\s+/).filter((w) => w.length > 2 && !/^\d+$/.test(w)).slice(0, 3).join(' ')
  const describe = (m: Match) => {
    if (m.tenantId) {
      const t = s.tenants.find((x) => x.id === m.tenantId)
      return `${MATCH_LABEL[m.kind]} · ${t?.firstName} ${t?.lastName}${m.note ? ` (${m.note})` : ''}`
    }
    if (m.invoiceId) {
      const i = s.invoices.find((x) => x.id === m.invoiceId)
      return `${MATCH_LABEL[m.kind]} · ${i?.supplier} ${i?.number}`
    }
    if (m.ownerId) return `${MATCH_LABEL[m.kind]} · ${s.owners.find((o) => o.id === m.ownerId)?.name}`
    return `${MATCH_LABEL[m.kind]}${m.note ? ` · ${m.note}` : ''}`
  }
  const openEch = s.echeances.filter((e) => dueOf(e) > 0).sort((a, b) => Math.abs(dueOf(a) - line.amount) - Math.abs(dueOf(b) - line.amount)).slice(0, 25)
  const openInv = s.invoices.filter((i) => i.status === 'a_payer' || i.status === 'partiel')
  const transfers = s.reversements.filter((r) => r.status === 'en_cours' || r.status === 'pret')
  const kinds: MatchKind[] = line.amount > 0 ? ['loyer', 'depot', 'remboursement', 'attente'] : ['facture', 'reversement', 'frais_bancaires', 'honoraires', 'remboursement', 'attente']
  const build = (): Match | null => {
    if (kind === 'loyer') {
      const e = s.echeances.find((x) => x.id === target)
      return e ? { kind, echeanceId: e.id, tenantId: e.tenantId } : null
    }
    if (kind === 'facture') return target ? { kind, invoiceId: target } : null
    if (kind === 'reversement') return target ? { kind, ownerId: target } : null
    return { kind }
  }
  // Corriger une ligne déjà rapprochée : motif obligatoire ; mois validé, seul un loyer se réaffecte ici (lib/corrections.ts)
  const fixing = line.status === 'identifie'
  const [reason, setReason] = useState('')
  // Avis sur lequel l'argent de la ligne est rangé aujourd'hui (corrections précédentes comprises)
  const heldOn = s.echeances.find((e) => r2(e.payments.filter((p) => p.bankLineId === line.id).reduce((a, p) => a + p.amount, 0)) > 0.004)
  const fromOwner = s.lots.find((x) => x.id === heldOn?.lotId)?.ownerId ?? line.match?.ownerId
  const toEch = kind === 'loyer' ? s.echeances.find((x) => x.id === target) : undefined
  const post = usePosting([fromOwner, s.lots.find((x) => x.id === toEch?.lotId)?.ownerId], line.date.slice(0, 7))
  const locked = fixing && post.validated
  const lockedOther = locked && (line.match?.kind !== 'loyer' || kind !== 'loyer')
  const place = (lotId?: string) => {
    const l = s.lots.find((x) => x.id === lotId)
    return l ? `${s.buildings.find((b) => b.id === l.buildingId)?.name ?? ''} · ${l.number}` : ''
  }
  const tName = (id?: string) => {
    const t = s.tenants.find((x) => x.id === id)
    return t ? `${t.firstName} ${t.lastName}` : ''
  }
  const save = (m: Match | null) => {
    s.resolveLine(line.id, m, { remember: remember && pattern ? pattern : undefined, reason: fixing ? reason.trim() : undefined })
    s.toast({ title: fixing ? 'Correction enregistrée' : m ? 'Opération associée' : 'Affectation retirée', description: fixing && post.corrects ? `Passée sur ${monthLabel(post.period)} · « corrige ${monthLabel(post.corrects)} »` : m ? 'Locataire, propriétaire et comptabilité mis à jour' : undefined })
    setReason('')
    setEdit(false)
  }
  if (!edit)
    return (
      <div className={cn('rounded-2xl border', line.status === 'identifie' ? 'border-ok/25 bg-ok-bg/40 p-4' : 'border-[#f3d9a4] bg-[#fffaf0] p-5')}>
        {line.status === 'identifie' && line.match ? (
          <>
            <div className="text-[12px] font-semibold text-ok">Associé</div>
            <div className="text-[15px] font-semibold">{describe(line.match)}</div>
          </>
        ) : line.suggestion ? (
          (() => {
            const opts = [line.suggestion, ...(line.suggestion.alternatives ?? [])]
            const pick = opts[alt] ?? line.suggestion
            const several = opts.length > 1
            return (
              <div data-testid="line-proposals">
                <div className="flex items-center gap-3 text-[17px] font-bold"><Mate width={50} mood={several ? 'surpris' : 'clin'} />{line.amount > 0 ? 'À quoi correspond ce virement ?' : 'À quoi correspond ce paiement ?'}</div>
                <div className="mt-0.5 text-[14px] text-warn">{several ? `LocMate propose ${opts.length} possibilités · choisissez la bonne` : 'Proposition de LocMate · vérifiez puis confirmez'}</div>
                <div className="mt-3 space-y-2" data-testid="line-options">
                  {opts.map((o, k) => (
                    <button key={k} onClick={() => setAlt(k)} className={cn('flex w-full items-start gap-3 rounded-2xl px-4 py-3.5 text-left transition', alt === k ? 'bg-white shadow-sm ring-2 ring-brand' : 'bg-white/60 hover:bg-white')}>
                      <span className={cn('mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full', alt === k ? 'bg-brand' : 'ring-2 ring-line-strong')}>{alt === k && <span className="h-2 w-2 rounded-full bg-white" />}</span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2 text-[15.5px] font-bold">
                          {describe(o)}
                          {k === 0 && several && <span className="rounded-full bg-brand px-2 py-0.5 text-[11px] font-bold text-white">Le plus probable</span>}
                        </span>
                        <span className="block text-[13.5px] text-muted">{k === 0 && line.suggestion!.reason ? line.suggestion!.reason : 'autre explication possible'}</span>
                        <span className="mt-1 block text-[13.5px] font-semibold text-ok">→ {CONSEQUENCE[o.kind]}</span>
                      </span>
                    </button>
                  ))}
                </div>
                <label className="mt-3 flex items-center gap-2.5 text-[14px]">
                  <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-4 w-4 accent-[#1f6bff]" /> Mémoriser pour les prochains relevés (« {pattern} »)
                </label>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button variant="brand" icon={<Check size={15} />} onClick={() => save({ kind: pick.kind, echeanceId: pick.echeanceId, tenantId: pick.tenantId, invoiceId: pick.invoiceId, ownerId: pick.ownerId, fundCallId: pick.fundCallId, note: pick.note })}>
                    {several ? 'Rapprocher' : 'Confirmer'} : {describe(pick).split(' · ').slice(0, 2).join(' · ')}
                  </Button>
                  <Button variant="ghost" onClick={() => setEdit(true)}>
                    Autre rapprochement
                  </Button>
                  <Button variant="ghost" onClick={() => save({ kind: 'attente' })}>
                    Laisser à identifier
                  </Button>
                </div>
                <div className="mt-2 text-[12.5px] text-muted">À identifier : aucune écriture n’est passée ; la ligne reste en alerte dans le rapprochement jusqu’à ce que l’agence l’affecte. Rien ne bloque.</div>
              </div>
            )
          })()
        ) : null}
        {line.status === 'identifie' && (
          <button onClick={() => setEdit(true)} className="mt-2 text-[13px] font-semibold text-brand">
            Annuler ou corriger le rapprochement
          </button>
        )}
      </div>
    )
  return (
    <div className="space-y-3 rounded-2xl border border-line p-4">
      <div className="text-[14px] font-semibold">Associer ce mouvement</div>
      <div className="flex flex-wrap gap-1.5">
        {kinds.map((k) => (
          <button key={k} onClick={() => (setKind(k), setTarget(''))} className={cn('h-8 rounded-full border px-3 text-[13px] font-semibold', kind === k ? 'border-brand bg-frost text-electric' : 'border-line')}>
            {MATCH_LABEL[k]}
          </button>
        ))}
      </div>
      {kind === 'loyer' && (
        <Select value={target} onChange={(e) => setTarget(e.target.value)}>
          <option value="">Choisir le locataire et l’échéance…</option>
          {openEch.map((e) => {
            const t = s.tenants.find((x) => x.id === e.tenantId)
            return (
              <option key={e.id} value={e.id}>
                {t?.firstName} {t?.lastName} · {monthLabel(e.period)} · reste {eur(dueOf(e))}
              </option>
            )
          })}
        </Select>
      )}
      {kind === 'facture' && (
        <Select value={target} onChange={(e) => setTarget(e.target.value)}>
          <option value="">Choisir la facture à payer…</option>
          {openInv.map((i) => (
            <option key={i.id} value={i.id}>
              {i.supplier} · {i.number} · {eur(i.ttc - i.paid)}
            </option>
          ))}
        </Select>
      )}
      {kind === 'reversement' && (
        <Select value={target} onChange={(e) => setTarget(e.target.value)}>
          <option value="">Choisir le propriétaire…</option>
          {transfers.map((r) => (
            <option key={r.ownerId} value={r.ownerId}>
              {s.owners.find((o) => o.id === r.ownerId)?.name} · {revStatusMeta[r.status].label}
            </option>
          ))}
        </Select>
      )}
      {kind === 'attente' && <div className="text-[13px] text-muted">Aucune écriture : la ligne reste en alerte « à identifier » dans le rapprochement, jusqu’à ce que l’agence l’affecte.</div>}
      {fixing && (
        <>
          <ReasonField value={reason} onChange={setReason} />
          <PostingNotice origin={line.date.slice(0, 7)} period={post.period} validated={post.validated} />
          {lockedOther && <div className="rounded-xl bg-crit-bg px-3.5 py-2.5 text-[13px]" data-testid="correction-locked">Mois validé : ici, seul un loyer se réaffecte à un autre avis. Une facture se corrige depuis sa fiche (montant, imputation), un reversement par « Annuler ce virement ».</div>}
          {!lockedOther && heldOn && toEch && toEch.id !== heldOn.id && (
            <PostingPlan
              rows={[
                { label: `Contre-passation : loyer ${monthLabel(heldOn.period)} · ${tName(heldOn.tenantId)} · ${place(heldOn.lotId)}`, amount: -Math.abs(line.amount) },
                { label: `Loyer ${monthLabel(toEch.period)} · ${tName(toEch.tenantId)} · ${place(toEch.lotId)}`, amount: Math.abs(line.amount), tone: 'ok' },
              ]}
              foot={`Une écriture d’opérations diverses entre les deux comptes de lots, datée d’aujourd’hui. La ligne bancaire ne change pas. ${tName(heldOn.tenantId)} doit de nouveau son loyer ${monthLabel(heldOn.period)}.`}
            />
          )}
        </>
      )}
      {!fixing && (
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="accent-[#1f6bff]" /> Mémoriser pour les prochains relevés (« {pattern} »)
        </label>
      )}
      <div className="flex gap-2">
        <Button size="sm" variant="brand" disabled={!build() || (fixing && (reasonMissing(reason) || lockedOther))} onClick={() => save(build())} data-testid="line-save">
          {fixing ? 'Enregistrer la correction' : 'Associer'}
        </Button>
        {line.status === 'identifie' && !locked && (
          <Button size="sm" variant="ghost" disabled={reasonMissing(reason)} onClick={() => save(null)}>
            Retirer l’affectation
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={() => setEdit(false)}>
          Annuler
        </Button>
      </div>
    </div>
  )
}

function InvoiceSheet({ id, onClose, place, footer }: { id: string; onClose: () => void; place: (id?: string) => string; footer?: ReactNode }) {
  const s = useStore()
  const i = s.invoices.find((x) => x.id === id)
  if (!i) return null
  const lines = s.bankLines.filter((l) => l.match?.invoiceId === i.id)
  const payerLabel = i.payer === 'agence' ? 'l’agence' : i.payer === 'recuperable' ? 'au locataire (récupérable)' : 'au propriétaire'
  return (
    <Sheet open onClose={onClose} width={600} title={`${i.supplier} · ${eur(i.ttc, true)}`} subtitle={`Facture ${i.number} du ${fmtDate(i.date)}`} footer={footer}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <Status tone={INVOICE_STATUS[i.status].tone}>{INVOICE_STATUS[i.status].label}</Status>
          {!i.file && <Status tone="crit">Justificatif manquant</Status>}
          {i.funds === 'agence' && <Status tone="neutral">Avancée par l’agence</Status>}
        </div>
        <FlowPath
          steps={[
            { label: 'Facture fournisseur', state: i.status === 'a_verifier' ? 'wait' : 'done', sub: i.number },
            { label: 'Dette à payer', state: i.status === 'a_verifier' ? 'todo' : 'done', sub: eur(i.ttc - i.paid) + (i.paid ? ' restants' : '') },
            { label: i.funds === 'agence' ? 'Payée par l’agence' : i.funds === 'proprietaire' ? 'Réglée à part' : 'Paiement bancaire', state: i.status === 'payee' ? 'done' : i.status === 'partiel' ? 'wait' : 'todo', sub: i.funds === 'proprietaire' ? 'hors compte du lot' : lines[0] ? `relevé du ${fmtDayMonth(lines[0].date)}` : 'en attente du relevé' },
            { label: `Imputée ${payerLabel.replace('l’agence', 'à l’agence')}`, state: i.ownerId || i.payer === 'agence' ? 'done' : 'todo', sub: i.lotId ? place(i.lotId) : '' },
          ]}
        />
        <div className="grid gap-x-6 gap-y-2 rounded-2xl bg-mist p-4 text-[13px] sm:grid-cols-2">
          <Row k="Montant HT" v={eur(i.ht, true)} />
          <Row k="TVA" v={i.vat ? eur(i.vat, true) : 'à vérifier sur la facture'} />
          <Row k="Montant TTC" v={eur(i.ttc, true)} />
          <Row k="Échéance" v={i.due ? fmtDate(i.due) : '—'} />
          <Row k="Nature" v={i.category} />
          <Row k="Bien" v={i.split ? `${s.buildings.find((b) => b.id === i.split!.buildingId)?.name} · ${i.split.parts.length} lots` : place(i.lotId)} />
          <Row k="Supportée par" v={BEARER_LABEL[i.payer]} />
          <Row k="Réglée par" v={FUNDS_LABEL[i.funds]} />
        </div>
        {/* Correction à tout moment : qui supporte la facture, et par où elle est réglée */}
        <div className="rounded-2xl border border-line p-4" data-testid="invoice-settle">
          <div className="text-[14px] font-bold">Imputation et règlement</div>
          <div className="mt-3 text-[12px] font-semibold text-muted">Qui la supporte</div>
          <div className="mt-1.5 grid grid-cols-3 gap-2">
            {([['proprietaire', 'Propriétaire'], ['recuperable', 'Locataire'], ['agence', 'Agence']] as const).map(([k, l]) => (
              <button key={k} aria-pressed={i.payer === k} onClick={() => i.payer !== k && (s.updateInvoice(i.id, { payer: k }, `Supportée par : ${l.toLowerCase()}`), s.toast({ title: 'Imputation corrigée', description: `${i.supplier} · ${l}` }))} className={cn('rounded-xl border px-2 py-2 text-[13px] font-semibold', i.payer === k ? 'border-brand bg-frost text-electric' : 'border-line')}>
                {l}
              </button>
            ))}
          </div>
          <div className="mt-3 text-[12px] font-semibold text-muted">Réglée par</div>
          <div className="mt-1.5 grid grid-cols-3 gap-2">
            {([['mandant', 'Compte du lot'], ['agence', 'Avance agence'], ['proprietaire', 'À part']] as const).map(([k, l]) => (
              <button key={k} aria-pressed={i.funds === k} onClick={() => i.funds !== k && (s.updateInvoice(i.id, { funds: k }, `Règlement : ${l.toLowerCase()}`), s.toast({ title: 'Règlement corrigé', description: k === 'proprietaire' ? `${i.supplier} · réglée à part, retirée du compte du lot` : `${i.supplier} · ${l.toLowerCase()}` }))} className={cn('rounded-xl border px-2 py-2 text-[13px] font-semibold', i.funds === k ? 'border-brand bg-frost text-electric' : 'border-line')}>
                {l}
              </button>
            ))}
          </div>
          <p className="mt-2.5 text-[12px] text-muted">
            {i.funds === 'proprietaire' ? 'Réglée à part : mentionnée sur le relevé, sans effet sur le net du propriétaire, et absente de l’avis du locataire.' : i.payer === 'recuperable' ? 'Avancée sur le compte du lot et ajoutée à l’avis du locataire.' : i.payer === 'proprietaire' ? 'Déduite du net du propriétaire.' : 'À la charge de l’agence : jamais sur le relevé.'} Si le relevé du mois est déjà validé, la correction passe au relevé suivant.
          </p>
        </div>
        {i.split && (
          <div className="rounded-2xl border border-line p-4 text-[13px]" data-testid="invoice-split-detail">
            <div className="mb-1.5 font-semibold">Répartition · {SPLIT_LABEL[i.split.method].toLowerCase()}</div>
            {i.split.parts.map((p) => (
              <div key={p.lotId} className="flex justify-between gap-3 py-0.5">
                <span className="text-muted">{place(p.lotId)}</span>
                <span className="num">{eur(p.amount, true)}</span>
              </div>
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {i.status === 'a_verifier' && (
            <Button variant="brand" icon={<Check size={14} />} onClick={() => s.updateInvoice(i.id, { status: 'a_payer' }, 'Facture vérifiée et comptabilisée')}>
              Valider la facture
            </Button>
          )}
          {!i.file && <AttachZone onFile={(name) => s.updateInvoice(i.id, { file: name }, 'Justificatif ajouté')} demo={`facture_${i.supplier.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${i.number}.pdf`} />}
          {i.funds === 'agence' && i.status !== 'payee' && (
            <Button onClick={() => s.updateInvoice(i.id, { status: 'payee', paid: i.ttc }, 'Payée par l’agence sur ses fonds propres · à rembourser par le propriétaire')}>
              Marquer payée par l’agence
            </Button>
          )}
          {i.status !== 'anomalie' && i.status !== 'payee' && (
            <Button variant="ghost" icon={<AlertTriangle size={14} />} onClick={() => s.updateInvoice(i.id, { status: 'anomalie' }, 'Signalée en anomalie')}>
              Signaler une anomalie
            </Button>
          )}
          {i.status === 'anomalie' && (
            <Button variant="ghost" onClick={() => s.updateInvoice(i.id, { status: i.paid ? 'partiel' : 'a_payer' }, 'Anomalie levée')}>
              Lever l’anomalie
            </Button>
          )}
        </div>
        {i.status !== 'payee' && i.funds === 'mandant' && <div className="text-[12px] text-faint">Importer une facture ne la rend pas payée : le règlement sera reconnu automatiquement sur un prochain relevé.</div>}
        <Entries ids={[`facture-${i.id}`, ...lines.map((l) => `ligne-${l.id}`)]} />
        <History items={i.history} />
      </div>
    </Sheet>
  )
}
/** Joindre un justificatif : déposer un fichier, ou la pièce de démonstration. */
export function AttachZone({ onFile, demo }: { onFile: (name: string) => void; demo: string }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <div className="w-full rounded-2xl border-2 border-dashed border-[#b8c8ee] bg-[#f7faff] p-5 text-center" data-testid="attach-zone">
      <Upload size={22} className="mx-auto text-brand" />
      <div className="mt-1.5 text-[15px] font-bold">Glissez la facture ici</div>
      <div className="text-[12.5px] text-muted">PDF, JPG ou PNG · ou prenez-la en photo depuis l’application</div>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <Button size="sm" onClick={() => ref.current?.click()}>Choisir un fichier</Button>
        <Button size="sm" variant="brand" onClick={() => onFile(demo)}>Joindre la pièce de démonstration</Button>
      </div>
      <input ref={ref} type="file" accept=".pdf,image/*" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0].name)} />
    </div>
  )
}
const Row = ({ k, v }: { k: string; v: ReactNode }) => (
  <div className="flex justify-between gap-3">
    <span className="text-muted">{k}</span>
    <span className="text-right font-semibold">{v}</span>
  </div>
)

// ── Importer une facture ──────────────────────────────────────────
const COMMON = ['Entretien courant', 'Ascenseur', 'Énergie (parties communes)', 'Frais de copropriété']
const SAMPLES = [
  { file: 'facture_plomberie_demo_F2026-1187.pdf', supplier: 'Plomberie Démo SARL', number: 'F2026-1187', ht: 200, vat: 40, ttc: 240, category: 'Plomberie', text: 'Remplacement flexible et joint sous évier' },
  { file: 'clim_cote_azur_FA-0932.pdf', supplier: 'Clim Côte d’Azur Démo', number: 'FA-0932', ht: 375, vat: 75, ttc: 450, category: 'Chauffage et climatisation', text: 'Recharge et entretien climatisation' },
  { file: 'entretien_parties_communes_oct.jpg', supplier: 'Nettoyage Riviera Démo', number: 'NR-10-26', ht: 520, vat: 104, ttc: 624, category: 'Entretien courant', text: 'Entretien mensuel des parties communes' },
]

export function InvoiceImport({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useStore()
  const ref = useRef<HTMLInputElement>(null)
  const [step, setStep] = useState<'drop' | 'read' | 'form'>('drop')
  const [f, setF] = useState({ file: '', supplier: '', number: '', date: TODAY, due: addDays(TODAY, 30), ht: 0, vat: 0, ttc: 0, category: 'Autre', lotId: '', payer: 'proprietaire' as SupplierInvoice['payer'], funds: 'mandant' as SupplierInvoice['funds'], reason: '' })
  // Facture commune à l'immeuble : répartie entre les lots gérés (tantièmes, surface ou parts égales)
  const [scope, setScope] = useState<'lot' | 'immeuble'>('lot')
  const [buildingId, setBuildingId] = useState('')
  const [method, setMethod] = useState<SplitMethod>('tantiemes')
  const [excluded, setExcluded] = useState<string[]>([])
  const reset = () => (setStep('drop'), setScope('lot'), setExcluded([]), setF({ ...f, file: '', supplier: '', number: '', ht: 0, vat: 0, ttc: 0, lotId: '', reason: '' }))
  const close = () => (reset(), onClose())
  const read = (sample: (typeof SAMPLES)[number], realName?: string) => {
    setStep('read')
    setTimeout(() => {
      // Proposition du bien : dernier logement où ce fournisseur est intervenu (historique), sinon à choisir
      const pv = s.providers.find((p) => norm(p.company) === norm(sample.supplier))
      const past = s.tickets.find((t) => t.intervention?.providerId === pv?.id || t.quotes?.some((q) => q.providerId === pv?.id))
      const prevInv = s.invoices.find((i) => norm(i.supplier) === norm(sample.supplier) && i.lotId)
      const lotId = prevInv?.lotId ?? past?.lotId ?? ''
      const payer = CATEGORY_DEFAULT_PAYER[sample.category] ?? 'proprietaire'
      setF((x) => ({ ...x, file: realName ?? sample.file, supplier: sample.supplier, number: sample.number, ht: sample.ht, vat: sample.vat, ttc: sample.ttc, category: sample.category, lotId, payer, reason: lotId ? (prevInv ? `Bien proposé : dernière facture de ${sample.supplier}` : `Bien proposé : ${sample.supplier} est intervenu sur un incident de ce logement`) : 'Bien à choisir : fournisseur sans historique' }))
      // Parties communes : proposée comme facture de l'immeuble, à répartir
      if (COMMON.includes(sample.category)) (setScope('immeuble'), setBuildingId(s.lots.find((l) => l.id === lotId)?.buildingId ?? 'b-helios'))
      setStep('form')
    }, 1300)
  }
  const lot = s.lots.find((l) => l.id === f.lotId)
  const owner = s.owners.find((o) => o.id === lot?.ownerId)
  const tenant = s.tenants.find((t) => t.id === lot?.tenantId)
  const dup = s.invoices.find((i) => norm(i.supplier) === norm(f.supplier) && i.number === f.number)
  const vatOk = Math.abs(f.ht + f.vat - f.ttc) < 0.02
  // Ce que le compte du lot peut couvrir : sinon un appel de fonds sera préparé (à valider)
  const acct = useLotAccounts().byLot(f.lotId || undefined)
  const avail = Math.max(0, acct?.available ?? 0)
  const callAmount = f.payer === 'agence' || f.funds === 'proprietaire' || !lot ? 0 : f.funds === 'agence' ? f.ttc : Math.max(0, Math.round((f.ttc - avail) * 100) / 100)
  const bLots = s.lots.filter((l) => l.buildingId === buildingId && l.ownerId)
  const parts = scope === 'immeuble' && f.ttc > 0 ? allocate(f.ttc, bLots.filter((l) => !excluded.includes(l.id)), method) : []
  const save = () => {
    if (scope === 'immeuble') {
      s.addInvoice({ supplier: f.supplier, providerId: s.providers.find((p) => norm(p.company) === norm(f.supplier))?.id, number: f.number, date: f.date, due: f.due, ht: f.ht, vat: f.vat, ttc: f.ttc, category: f.category, payer: f.payer, funds: f.funds, file: f.file, source: 'import', status: !vatOk ? 'a_verifier' : f.funds === 'mandant' ? 'a_payer' : 'payee', split: { buildingId, method, parts: parts.map(({ estimated, ...p }) => p) } })
      s.toast({ title: 'Facture répartie et comptabilisée', description: `${f.supplier} · ${eur(f.ttc)} sur ${parts.length} lots (${SPLIT_LABEL[method].toLowerCase()})` })
      return close()
    }
    s.addInvoice({ supplier: f.supplier, providerId: s.providers.find((p) => norm(p.company) === norm(f.supplier))?.id, number: f.number, date: f.date, due: f.due, ht: f.ht, vat: f.vat, ttc: f.ttc, category: f.category, lotId: f.lotId || undefined, ownerId: owner?.id, payer: f.payer, funds: f.funds, file: f.file, source: 'import', status: !vatOk ? 'a_verifier' : f.funds === 'mandant' ? 'a_payer' : 'payee', callAmount })
    s.toast({ title: 'Facture comptabilisée', description: `${f.supplier} · ${eur(f.ttc)} · compte du lot à jour${callAmount ? ` · appel de fonds de ${eur(callAmount)} préparé` : ''}`, action: callAmount ? { label: 'Voir', to: '/argent?vue=encaissements&sous=appels' } : undefined })
    close()
  }
  return (
    <Dialog open={open} onClose={close} width={620}>
      <h2 className="text-[22px] font-bold tracking-[-0.02em]">Importer une facture</h2>
      {step === 'drop' && (
        <>
          <p className="mt-1.5 text-[14px] text-muted">Déposez la facture (PDF ou photo). LocMate lit le fournisseur, les montants et propose le bien concerné. Vous vérifiez, c’est tout.</p>
          <input ref={ref} type="file" accept="application/pdf,image/*" className="hidden" onChange={(e) => e.target.files?.[0] && read(SAMPLES[0], e.target.files[0].name)} />
          <button onClick={() => ref.current?.click()} className="mt-5 flex w-full flex-col items-center rounded-2xl border-2 border-dashed border-ice bg-mist py-9 hover:border-brand">
            <UploadCloud size={24} className="text-brand" />
            <span className="mt-2 text-[15px] font-semibold">Déposer une facture</span>
            <span className="text-[13px] text-muted">PDF, JPG ou PNG</span>
          </button>
          <div className="mt-4 text-[13px] font-semibold text-body">Ou essayer avec une facture de démonstration :</div>
          <div className="mt-2 space-y-1.5">
            {SAMPLES.map((x) => (
              <button key={x.file} onClick={() => read(x)} className="flex w-full items-center gap-3 rounded-2xl border border-line px-4 py-2.5 text-left hover:border-line-strong">
                <FileText size={16} className="text-brand" />
                <span className="min-w-0 flex-1 truncate text-[14px]">{x.file}</span>
                <span className="num text-[13px] font-semibold">{eur(x.ttc)}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {step === 'read' && (
        <div className="mt-6 flex items-center gap-3 rounded-2xl bg-mist p-6 text-[14px] text-muted">
          <Mate width={54} mood="regarde" /> Lecture de la facture : fournisseur, numéro, montants, TVA…
        </div>
      )}
      {step === 'form' && (
        <div className="mt-4 space-y-4">
          <div className="flex items-center gap-2 rounded-2xl bg-frost/60 px-4 py-2.5 text-[13px] text-electric">
            <FileText size={14} /> {f.file} · informations lues, à vérifier (lecture simulée dans la maquette)
          </div>
          {dup && <div className="rounded-2xl bg-crit-bg px-4 py-2.5 text-[13px] text-crit">Cette facture ({f.supplier} {f.number}) est déjà enregistrée. Vérifiez avant de continuer.</div>}
          <div className="grid gap-3 sm:grid-cols-3">
            <Lab l="Fournisseur" c="sm:col-span-2">
              <Input value={f.supplier} onChange={(e) => setF({ ...f, supplier: e.target.value })} />
            </Lab>
            <Lab l="N° de facture">
              <Input value={f.number} onChange={(e) => setF({ ...f, number: e.target.value })} />
            </Lab>
            <Lab l="Montant HT">
              <Input type="number" value={f.ht || ''} onChange={(e) => setF({ ...f, ht: +e.target.value })} suffix="€" />
            </Lab>
            <Lab l="TVA (lue sur la facture)">
              <Input type="number" value={f.vat || ''} onChange={(e) => setF({ ...f, vat: +e.target.value })} suffix="€" />
            </Lab>
            <Lab l="Montant TTC">
              <Input type="number" value={f.ttc || ''} onChange={(e) => setF({ ...f, ttc: +e.target.value })} suffix="€" />
            </Lab>
            <Lab l="Date">
              <Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
            </Lab>
            <Lab l="Échéance">
              <Input type="date" value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} />
            </Lab>
            <Lab l="Nature">
              <Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value, payer: CATEGORY_DEFAULT_PAYER[e.target.value] ?? f.payer })}>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            </Lab>
          </div>
          {!vatOk && <div className="text-[13px] text-warn">HT + TVA ne correspond pas au TTC : la facture sera enregistrée « à vérifier ».</div>}
          <div className="rounded-2xl border border-line p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[13px] font-semibold">À quoi correspond cette dépense ?</div>
              <Seg value={scope} onChange={(v) => (setScope(v), v === 'immeuble' && !buildingId && setBuildingId(lot?.buildingId ?? s.buildings[0].id))} items={[{ value: 'lot' as const, label: 'Un bien' }, { value: 'immeuble' as const, label: 'Tout l’immeuble' }]} />
            </div>
            {scope === 'immeuble' ? (
              <div className="mt-2" data-testid="invoice-split">
                <Select value={buildingId} onChange={(e) => (setBuildingId(e.target.value), setExcluded([]))} aria-label="Immeuble">
                  {s.buildings.filter((b) => s.lots.filter((l) => l.buildingId === b.id).length > 1).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[13px]">
                  <span className="text-muted">Répartir selon</span>
                  {(Object.keys(SPLIT_LABEL) as SplitMethod[]).map((k) => (
                    <button key={k} onClick={() => setMethod(k)} className={cn('h-8 rounded-full border px-3 font-semibold', method === k ? 'border-brand bg-frost text-electric' : 'border-line')}>
                      {SPLIT_LABEL[k]}
                    </button>
                  ))}
                </div>
                <div className="mt-2 max-h-[180px] overflow-y-auto rounded-xl border border-line">
                  {bLots.map((l) => {
                    const p = parts.find((x) => x.lotId === l.id)
                    return (
                      <label key={l.id} className="flex items-center gap-2.5 border-b border-line px-3 py-2 text-[13px] last:border-0">
                        <input type="checkbox" checked={!excluded.includes(l.id)} onChange={(e) => setExcluded(e.target.checked ? excluded.filter((x) => x !== l.id) : [...excluded, l.id])} className="accent-[#1f6bff]" />
                        <span className="min-w-0 flex-1 truncate">
                          Lot {l.number} <span className="text-muted">· {s.owners.find((o) => o.id === l.ownerId)?.name}</span>
                        </span>
                        <span className="text-[12px] text-faint">{p ? `${p.weight}${method === 'surface' ? ' m²' : method === 'tantiemes' ? ' t.' : ''}${p.estimated ? ' (estimé)' : ''}` : ''}</span>
                        <span className="num w-20 text-right font-semibold">{p ? eur(p.amount, true) : '—'}</span>
                      </label>
                    )
                  })}
                </div>
                {method === 'tantiemes' && parts.some((p) => p.estimated) && <div className="mt-1 text-[12px] text-warn">Tantièmes non renseignés pour certains lots : estimés d’après la surface. Complétez-les dans la fiche du bien.</div>}
                <div className="mt-1 text-[12px] text-faint">Chaque lot supporte sa quote-part ; un appel de fonds est préparé pour les lots dont le solde ne suffit pas (à valider).</div>
              </div>
            ) : (
            <div className="mt-2">
              <Select value={f.lotId} onChange={(e) => setF({ ...f, lotId: e.target.value, reason: '' })}>
                <option value="">Choisir le bien…</option>
                {s.lots.slice(0, 200).map((l) => (
                  <option key={l.id} value={l.id}>
                    {s.buildings.find((b) => b.id === l.buildingId)?.name} · {l.number}
                  </option>
                ))}
              </Select>
              {f.reason && <div className="mt-1 text-[12px] text-brand">{f.reason}</div>}
              {lot && (
                <div className="mt-2 text-[13px] text-muted">
                  Propriétaire : <b className="text-ink">{owner?.name}</b>
                  {tenant ? ` · locataire : ${tenant.firstName} ${tenant.lastName}` : ' · logement vacant'}
                </div>
              )}
            </div>
            )}
            <div className="mt-3 text-[13px] font-semibold">Qui supporte la dépense ?</div>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {(
                [
                  ['proprietaire', 'Propriétaire'],
                  ['recuperable', 'Locataire (récupérable)'],
                  ['agence', 'Agence'],
                ] as const
              ).map(([k, l]) => (
                <button key={k} disabled={k === 'recuperable' && !tenant && scope === 'lot'} onClick={() => setF({ ...f, payer: k })} className={cn('rounded-xl border px-2 py-2 text-[13px] font-semibold disabled:opacity-40', f.payer === k ? 'border-brand bg-frost text-electric' : 'border-line')}>
                  {l}
                </button>
              ))}
            </div>
            {CATEGORY_DEFAULT_PAYER[f.category] && <div className="mt-1 text-[12px] text-faint">Proposé d’après votre paramétrage « {f.category} → récupérable » (paramètre de l’agence, à valider).</div>}
            <div className="mt-3 text-[13px] font-semibold">Qui la paie tout de suite ?</div>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {(
                [
                  ['mandant', 'Le compte du lot'],
                  ['agence', 'Avance de l’agence'],
                  ['proprietaire', 'À part, directement'],
                ] as const
              ).map(([k, l]) => (
                <button key={k} onClick={() => setF({ ...f, funds: k })} className={cn('rounded-xl border px-2 py-2 text-[13px] font-semibold', f.funds === k ? 'border-brand bg-frost text-electric' : 'border-line')}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          {scope === 'lot' && lot && f.payer !== 'agence' && f.ttc > 0 && (
            <div className={cn('rounded-2xl px-4 py-3 text-[13px]', callAmount ? 'bg-warn-bg text-body' : 'bg-ok-bg text-ok')} data-testid="invoice-call-hint">
              {f.funds === 'proprietaire'
                ? 'Réglée à part, hors compte du lot : mentionnée sur le relevé pour information, sans effet sur le net.'
                : f.funds === 'agence'
                  ? `L’agence avance ${eur(f.ttc)} : un appel de fonds du même montant sera préparé pour ${owner?.name ?? 'le propriétaire'} (à valider avant envoi).`
                  : callAmount
                    ? `Le compte du lot dispose de ${eur(avail)} : un appel de fonds de ${eur(callAmount)} sera préparé pour ${owner?.name ?? 'le propriétaire'} (à valider avant envoi).`
                    : `Le compte du lot dispose de ${eur(avail)} : la facture est couverte.`}
            </div>
          )}
          <div className="rounded-2xl bg-mist px-4 py-3 text-[13px] text-body">
            À la validation : facture rangée dans le compte du lot, {f.payer === 'agence' ? 'charge de l’agence' : f.payer === 'recuperable' ? 'refacturation au locataire' : 'imputée au lot (propriétaire)'}, écritures générées. {f.funds === 'mandant' ? 'Le règlement sera reconnu sur un prochain relevé.' : ''}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={reset}>
              Recommencer
            </Button>
            <Button variant="brand" icon={<Check size={15} />} disabled={!f.supplier || !f.ttc || (scope === 'immeuble' ? parts.length === 0 : !f.lotId && f.payer !== 'agence')} onClick={save}>
              Valider et comptabiliser
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  )
}
const Lab = ({ l, c, children }: { l: string; c?: string; children: ReactNode }) => (
  <label className={cn('space-y-1', c)}>
    <span className="text-[12px] font-semibold text-body">{l}</span>
    {children}
  </label>
)

// ── 2. Contrôles & révision ───────────────────────────────────────
type CheckStatus = 'a_faire' | 'a_verifier' | 'valide' | 'bloquant'
const CHECK: Record<CheckStatus, { label: string; tone: 'neutral' | 'warn' | 'ok' | 'crit' }> = { a_faire: { label: 'À faire', tone: 'neutral' }, a_verifier: { label: 'À vérifier', tone: 'warn' }, valide: { label: 'Validé', tone: 'ok' }, bloquant: { label: 'Bloquant', tone: 'crit' } }

export function useControls() {
  const s = useStore()
  const m = useMetrics()
  const ledger = useLedger()
  const ops = useOps()
  const bal = useBalances()
  const vatRet = useVatReturn()
  return useMemo(() => {
    const lines = s.bankLines
    const unidentified = lines.filter((l) => l.status === 'non_identifie')
    const toCheck = lines.filter((l) => l.status === 'a_verifier')
    const noFile = s.invoices.filter((i) => !i.file)
    const invCheck = s.invoices.filter((i) => i.status === 'a_verifier' || i.status === 'anomalie' || i.number === 'À compléter')
    const noOwner = s.invoices.filter((i) => i.payer !== 'agence' && !i.ownerId)
    const overdue = s.invoices.filter((i) => (i.status === 'a_payer' || i.status === 'partiel') && i.due && i.due < TODAY)
    const declared = ops.filter((o) => o.ref.type === 'declared')
    const transit = s.reversements.filter((r) => r.status === 'en_cours')
    const ownersToCheck = m.statements.filter((x) => x.st.net < 0 || x.rev.status === 'bloque' || x.rev.status === 'rejete')
    // Comptes de tiers : ce que les locataires devaient, ce que l'agence doit reverser (revue du 26/11/2026)
    const owedNow = s.echeances.filter((e) => e.period === PERIOD && e.due <= TODAY && dueOf(e) > 0.01)
    const owedBefore = s.echeances.filter((e) => e.period < PERIOD && e.due <= TODAY && dueOf(e) > 0.01)
    const owedSum = (es: typeof owedNow) => r2(es.reduce((a, e) => a + dueOf(e), 0))
    const toTransmit = m.statements.filter((x) => x.st.net > 0.01 && x.rev.status !== 'vire' && x.rev.status !== 'en_cours')
    const fee = s.feeTransfers.find((f) => f.period === PERIOD && f.status !== 'annule' as string)
    const callsOpen = s.fundCalls.filter((c) => c.status === 'envoye')
    const unusual = lines.filter((l) => Math.abs(l.amount) >= 10000 && (l.status !== 'identifie' || (l.match?.kind !== 'loyer' && l.match?.kind !== 'reversement')))
    const stmts = [...s.bankStatements].filter((x) => x.accountId === 'ba-mandant').sort((a, b) => a.periodStart.localeCompare(b.periodStart))
    const gaps = stmts.slice(1).filter((x, i) => x.periodStart > addDays(stmts[i].periodEnd, 1))
    const last = stmts[stmts.length - 1]
    // Solde comptable : solde d'ouverture du premier relevé détaillé + toutes les opérations importées depuis (par relevé, pas par date)
    const baseSt = stmts.find((st) => lines.some((l) => l.statementId === st.id))
    const fromBase = new Set(stmts.filter((st) => baseSt && st.periodStart >= baseSt.periodStart).map((st) => st.id))
    // Sans ligne détaillée importée (reprise seule), le solde comptable repris est celui du dernier relevé
    const book = baseSt ? r2(baseSt.opening + lines.filter((l) => l.accountId === 'ba-mandant' && fromBase.has(l.statementId)).reduce((a, l) => a + l.amount, 0)) : r2(last?.closing ?? 0)
    const covered = !!last && last.periodEnd >= `${PERIOD}-01`
    const gap = r2((last?.closing ?? 0) - book)
    const actions = [
      { key: 'mouvements', n: unidentified.length + toCheck.length, text: `${unidentified.length + toCheck.length} mouvement${unidentified.length + toCheck.length > 1 ? 's' : ''} bancaire${unidentified.length + toCheck.length > 1 ? 's' : ''} à identifier`, refs: [...unidentified, ...toCheck].map((l) => ({ type: 'line' as const, id: l.id })) },
      { key: 'justif', n: noFile.length, text: `${noFile.length} facture${noFile.length > 1 ? 's' : ''} sans justificatif`, refs: noFile.map((i) => ({ type: 'invoice' as const, id: i.id })) },
      { key: 'factures', n: invCheck.length, text: `${invCheck.length} facture${invCheck.length > 1 ? 's' : ''} à vérifier (numéro, TVA ou anomalie)`, refs: invCheck.map((i) => ({ type: 'invoice' as const, id: i.id })) },
      { key: 'proprio', n: noOwner.length, text: `${noOwner.length} dépense${noOwner.length > 1 ? 's' : ''} sans propriétaire associé`, refs: noOwner.map((i) => ({ type: 'invoice' as const, id: i.id })) },
      { key: 'echues', n: overdue.length, text: `${overdue.length} facture${overdue.length > 1 ? 's' : ''} échue${overdue.length > 1 ? 's' : ''} non payée${overdue.length > 1 ? 's' : ''}`, refs: overdue.map((i) => ({ type: 'invoice' as const, id: i.id })) },
      { key: 'declares', n: declared.length, text: `${declared.length} paiement${declared.length > 1 ? 's' : ''} déclaré${declared.length > 1 ? 's' : ''}, en attente de relevé`, refs: declared.map((o) => o.ref) },
      { key: 'ecart', n: Math.abs(gap) > 0.01 ? 1 : 0, text: `Écart bancaire de ${eur(gap, true)} à vérifier`, refs: [] },
      { key: 'cabinet', n: 0, text: `${s.accountantQuestions.filter((x) => x.status === 'ouverte').length} question(s) du cabinet comptable`, refs: [] },
      { key: 'comptes', n: ownersToCheck.length, text: `${ownersToCheck.length} compte${ownersToCheck.length > 1 ? 's' : ''} propriétaire${ownersToCheck.length > 1 ? 's' : ''} à contrôler`, refs: [] },
    ].filter((a) => a.n > 0)
    const val = (k: string) => s.reviewValidations.find((v) => v.key === k && v.period === PERIOD)
    const vat = s.vatReturns.find((r) => r.period === PERIOD)
    const vatChanged = vatRet.changed
    type Check = { key: string; label: string; status: CheckStatus; detail: string; auto?: boolean; manual?: boolean; fix?: string; go?: { label: string; to: string } }
    // Rapprochement du mois = contrôle des comptes de tiers (pas un rapprochement bancaire) : rien ne bloque, ce qui manque reste en alerte
    const checks: Check[] = [
      { key: 'releves', label: 'Relevés bancaires de la période importés', status: gaps.length ? 'bloquant' : covered ? 'valide' : 'a_faire', auto: !gaps.length && covered, detail: gaps.length ? `Période manquante après le ${fmtDayMonth(gaps[0].periodStart)}` : !covered ? `Aucun relevé ${monthLabel(PERIOD).replace(/^(\S+).*/, (_, m) => (/^[aeiouyàâéèêh]/i.test(m) ? `d’${m}` : `de ${m}`))} importé · couverture jusqu’au ${last ? fmtDayMonth(last.periodEnd) : '—'}` : `${((n) => `${n} relevé${n > 1 ? 's' : ''}`)(stmts.filter((x) => x.periodEnd >= `${PERIOD}-01`).length)} · couverture jusqu’au ${last ? fmtDayMonth(last.periodEnd) : '—'}` },
      { key: 'loyers', label: 'Loyers du mois reçus', status: owedNow.length ? 'a_verifier' : 'valide', auto: !owedNow.length, manual: owedNow.length > 0, detail: owedNow.length ? `${owedNow.length} loyer${owedNow.length > 1 ? 's' : ''} non reçu${owedNow.length > 1 ? 's' : ''} ou partiel${owedNow.length > 1 ? 's' : ''} · ${eur(owedSum(owedNow), true)} · restent en alerte` : 'Tous les loyers échus du mois sont arrivés', go: owedNow.length ? { label: 'Relancer les locataires', to: '/argent?vue=loyers&sous=impayes' } : undefined },
      { key: 'retards', label: 'Loyers des mois précédents suivis', status: owedBefore.length ? 'a_verifier' : 'valide', auto: !owedBefore.length, manual: owedBefore.length > 0, detail: owedBefore.length ? `${owedBefore.length} échéance${owedBefore.length > 1 ? 's' : ''} encore due${owedBefore.length > 1 ? 's' : ''} · ${eur(owedSum(owedBefore), true)} · relance suivante à envoyer` : 'Aucun loyer ancien en attente', go: owedBefore.length ? { label: 'Voir les impayés', to: '/argent?vue=loyers&sous=impayes' } : undefined },
      { key: 'mouvements', label: 'Mouvements du relevé identifiés', status: unidentified.length ? 'bloquant' : toCheck.length ? 'a_verifier' : 'valide', auto: !unidentified.length && !toCheck.length, detail: unidentified.length || toCheck.length ? `${unidentified.length} non identifié(s), ${toCheck.length} à vérifier` : `${lines.length} mouvements, tous associés`, fix: 'mouvements' },
      { key: 'reversements', label: 'Reversements aux propriétaires', status: toTransmit.length || ownersToCheck.length ? 'a_verifier' : 'valide', auto: !toTransmit.length && !ownersToCheck.length, manual: toTransmit.length + ownersToCheck.length > 0, detail: toTransmit.length || ownersToCheck.length ? `${toTransmit.length} à transmettre${ownersToCheck.length ? ` · ${ownersToCheck.length} compte(s) débiteur(s) ou bloqué(s)` : ''}${transit.length ? ` · ${transit.length} transmis, débit attendu` : ''}` : `Tous les reversements sont faits${transit.length ? ` · ${transit.length} transmis, débit attendu` : ''}`, go: toTransmit.length ? { label: 'Ouvrir les reversements', to: '/argent?vue=proprietaires&sous=reversements' } : undefined },
      { key: 'honoraires', label: 'Honoraires de gestion du mois', status: fee?.status === 'confirme' ? 'valide' : fee ? 'a_verifier' : 'a_faire', auto: fee?.status === 'confirme', manual: !!fee && fee.status !== 'confirme', detail: fee?.status === 'confirme' ? `Facture = virement · ${eur(fee.amount, true)} vus sur le relevé` : fee ? `Virement de ${eur(fee.amount, true)} transmis · débit attendu au prochain relevé` : 'Facture et virement du mois à faire', fix: 'honoraires' },
      { key: 'factures', label: 'Factures saisies suivies', status: invCheck.length || overdue.length || noFile.length ? 'a_verifier' : 'valide', auto: !invCheck.length && !overdue.length && !noFile.length, manual: invCheck.length + overdue.length + noFile.length > 0, detail: invCheck.length || overdue.length || noFile.length ? [overdue.length && `${overdue.length} échue(s) non payée(s)`, invCheck.length && `${invCheck.length} à vérifier`, noFile.length && `${noFile.length} sans justificatif`].filter(Boolean).join(' · ') : `${s.invoices.length} factures, aucune en retard`, fix: overdue.length ? 'echues' : 'factures' },
      { key: 'saisies', label: 'Opérations saisies à la main', status: declared.length || callsOpen.length ? 'a_verifier' : 'valide', auto: !declared.length && !callsOpen.length, manual: declared.length + callsOpen.length > 0, detail: declared.length || callsOpen.length ? [declared.length && `${declared.length} paiement(s) déclaré(s) pas encore sur un relevé`, callsOpen.length && `${callsOpen.length} appel(s) de fonds envoyé(s) non réglé(s)`].filter(Boolean).join(' · ') : 'Tout est confirmé par les relevés', fix: 'declares' },
      { key: 'inhabituel', label: 'Opérations inhabituelles examinées', status: unusual.length ? 'a_verifier' : 'valide', auto: !unusual.length, manual: unusual.length > 0, detail: unusual.length ? `${unusual.length} mouvement(s) supérieur(s) à 10 000 € hors loyers et reversements` : 'Aucune opération inhabituelle' },
      { key: 'tva', label: 'TVA contrôlée et validée', status: vatChanged ? 'a_verifier' : 'a_faire', manual: false, detail: vatChanged ? `Montant modifié depuis la validation (nouveaux encaissements) : ${eur(vatRet.agency.net, true)} à revalider` : vat ? `TVA nette de l’agence ${eur(vat.net, true)} · ${vat.status === 'declaree' ? 'déclarée' : 'validée'} le ${fmtDayMonth(vat.declaredAt ?? vat.validatedAt)}` : 'À valider dans Honoraires de gestion › Ce que l’agence a gagné (collectée − déductible = nette)', fix: 'tva' },
      { key: 'journal', label: 'Écritures équilibrées', status: ledger.balanced ? 'valide' : 'bloquant', auto: ledger.balanced, detail: `${ledger.entries.length} écritures · débit ${eur(ledger.debit, true)} = crédit ${eur(ledger.credit, true)}` },
    ]
    // Rapprochement bancaire (onglet Banque) : solde du relevé = solde comptable, compte de gestion justifié
    const bankChecks: Check[] = [
      { key: 'solde', label: 'Solde bancaire rapproché', status: Math.abs(gap) > 0.01 ? 'bloquant' : 'valide', auto: Math.abs(gap) <= 0.01, detail: `Relevé ${eur(last?.closing ?? 0, true)} · comptabilité ${eur(book, true)} · écart ${eur(gap, true)}${transit.length ? ` · ${transit.length} virement(s) transmis non encore débités` : ''}` },
      { key: 'mandant', label: 'Compte mandant justifié', status: bal.pending ? 'a_faire' : Math.abs(bal.gap) > 0.01 ? 'a_verifier' : 'valide', auto: !bal.pending && Math.abs(bal.gap) <= 0.01, manual: !bal.pending && Math.abs(bal.gap) > 0.01, detail: bal.pending ? `Justification ${bal.waiting} · solde du dernier relevé ${eur(bal.bank, true)}` : `Fonds détenus pour compte de tiers ${eur(bal.expected, true)} · relevé ${eur(bal.bank, true)} · écart ${eur(bal.gap, true)}` },
    ]
    const resolve = (list: Check[]) =>
      list.map((c) => {
        const v = val(c.key)
        if (v && c.status !== 'bloquant' && !(c.key === 'tva' && vatChanged)) return { ...c, status: 'valide' as CheckStatus, validation: v }
        return { ...c, validation: undefined }
      })
    // Rien ne bloque le rapprochement du mois : ce qui n'est pas réglé reste en alerte
    const resolved = resolve(checks.map((c) => (c.status === 'bloquant' && c.key !== 'journal' ? { ...c, status: 'a_verifier' as CheckStatus } : c)))
    const ready = resolved.every((c) => c.status === 'valide')
    return { actions, checks: resolved, bankChecks: resolve(bankChecks), ready, todo: actions.reduce((a, x) => a + (x.key === 'declares' ? 0 : x.n), 0), gap, book, last, transit, entries: ledger.entries.length }
  }, [s.bankLines, s.invoices, s.bankStatements, s.reversements, s.reviewValidations, s.vatReturns, s.accountantQuestions, s.echeances, s.feeTransfers, s.fundCalls, m, ledger, ops, bal, vatRet])
}

function Controles({ onOpen, goComptes }: { onOpen: (r: Ref) => void; goComptes: (tab?: string) => void }) {
  const c = useControls()
  const s = useStore()
  const nav = useNavigate()
  const [focus, setFocus] = useState<string | null>(null)
  const [noteFor, setNoteFor] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const opsMap = useOps()
  const label = (r: Ref) => opsMap.find((o) => JSON.stringify(o.ref) === JSON.stringify(r))
  const done = c.checks.filter((x) => x.status === 'valide').length
  const left = c.checks.length - done
  const closed = s.closedPeriods.includes(PERIOD)
  const closure = s.closures.find((x) => x.period === PERIOD)
  const month = monthLabel(PERIOD).split(' ')[0]
  const refsOf = (key: string) => c.actions.find((a) => a.key === key)?.refs ?? []
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0">
        <section className="card p-6" data-testid="month-checklist">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="flex flex-wrap items-center gap-2.5 text-[17px] font-bold">
              Rapprochement {/^[aeiouyàâéèêh]/i.test(month) ? `d’${month}` : `de ${month}`}
              {closed && <Status tone="ok">Validé{closure ? ` le ${fmtDayMonth(closure.at)}` : ''}</Status>}
            </h2>
            <span className="text-[13px] text-muted">
              {done} contrôles sur {c.checks.length} validés
            </span>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#eef1f6]">
            <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${(done / c.checks.length) * 100}%` }} />
          </div>
          <div className="mt-3 divide-y divide-[#f1f3f8]">
            {c.checks.map((x) => {
              const openRow = focus === x.key
              const refs = x.fix && x.fix !== 'tva' ? refsOf(x.fix) : []
              return (
                <div key={x.key} className="py-3">
                  <button onClick={() => setFocus(openRow ? null : x.key)} className="flex w-full items-center gap-3 text-left">
                    <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-bold', x.status === 'valide' ? 'bg-[#e4f6ec] text-[#0f7a4a]' : x.status === 'bloquant' ? 'bg-[#fde8e8] text-[#b42318]' : x.status === 'a_verifier' ? 'bg-[#fff4e0] text-[#9a5a00]' : 'bg-[#eef1f6] text-[#6b7487]')}>{x.status === 'valide' ? <Check size={14} strokeWidth={3} /> : x.status === 'bloquant' ? '×' : '!'}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-semibold">{x.label}</span>
                      <span className="block truncate text-[12.5px] text-muted">{x.detail}</span>
                    </span>
                    <Status tone={CHECK[x.status].tone}>{CHECK[x.status].label}</Status>
                  </button>
                  {openRow && (
                    <div className="mt-2 ml-10 space-y-2 text-[13px]">
                      {x.validation ? (
                        <div className="text-[#0f7a4a]">
                          Validé par {x.validation.by} le {fmtDayMonth(x.validation.at)}
                          {x.validation.note ? ` · « ${x.validation.note} »` : ''}
                        </div>
                      ) : x.status === 'valide' && x.auto ? (
                        <div className="text-[#6b7487]">Validé automatiquement · déjà contrôlé dans le parcours métier</div>
                      ) : null}
                      {refs.slice(0, 6).map((r) => {
                        const o = label(r)
                        return (
                          <button key={JSON.stringify(r)} onClick={() => onOpen(r)} className="flex w-full items-center gap-3 rounded-xl bg-[#f6f8fc] px-3 py-2 text-left hover:bg-frost">
                            <span className="min-w-0 flex-1 truncate">
                              {o?.title} <span className="text-muted">· {o ? fmtDayMonth(o.date) : ''}</span>
                            </span>
                            <span className="num font-semibold">{o ? eur(Math.abs(o.amount), true) : ''}</span>
                          </button>
                        )
                      })}
                      {x.status !== 'valide' && (
                        <div className="flex flex-wrap gap-4 font-semibold">
                          {x.fix === 'tva' && (
                            <button onClick={() => goComptes('tva')} className="text-brand">
                              Ouvrir la TVA
                            </button>
                          )}
                          {x.fix === 'honoraires' && (
                            <button onClick={() => goComptes('honoraires')} className="text-brand">
                              Ouvrir les honoraires de gestion
                            </button>
                          )}
                          {x.go && (
                            <button onClick={() => nav(x.go!.to)} className="text-brand">
                              {x.go.label}
                            </button>
                          )}
                          {x.status !== 'bloquant' && (x.manual || x.status === 'a_faire') && (
                            <button onClick={() => (setNoteFor(x.key), setNote(''))} className="text-brand">
                              Valider ce contrôle
                            </button>
                          )}
                        </div>
                      )}
                      {noteFor === x.key && (
                        <div className="flex gap-2">
                          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Justification (facultatif)" />
                          <Button size="sm" variant="brand" onClick={() => (s.validateCheck(x.key, PERIOD, note.trim() || undefined), setNoteFor(null), s.toast({ title: 'Contrôle validé', description: 'Justification conservée dans l’historique' }))}>
                            Valider
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
          <div className="mt-4">
            {closed ? (
              <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3 text-[13px] text-muted" data-testid="month-validated">
                <Status tone="ok">Validé</Status>
                <span>
                  {closure ? `le ${fmtDayMonth(closure.at)} par ${closure.by} · ${closure.entries} écritures · ` : ''}comptes toujours ouverts
                </span>
                <button onClick={() => (s.reopenPeriod(PERIOD), s.toast({ title: 'Rapprochement rouvert', description: 'Il se valide à nouveau quand vous le souhaitez' }))} className="ml-auto text-[12.5px] font-semibold text-muted hover:text-ink">
                  Rouvrir
                </button>
              </div>
            ) : (
              <Button variant="brand" size="lg" className="w-full" onClick={() => (s.closePeriod(PERIOD, c.entries), s.toast({ title: `Rapprochement de ${monthLabel(PERIOD)} validé`, description: left ? 'Les éléments non lettrés restent ouverts, en alerte, et seront lettrés au relevé suivant · documents prêts pour le cabinet' : 'Tout est lettré · documents prêts pour le cabinet' }))}>
                Valider le rapprochement de {monthLabel(PERIOD)}
                {left ? ` · ${left} point${left > 1 ? 's' : ''} resteront ouverts` : ''}
              </Button>
            )}
            <p className="mt-2 text-[12.5px] text-muted">Ce n’est pas un rapprochement bancaire : on vérifie que tout ce que les locataires devaient est arrivé et que tout ce qui est dû aux propriétaires est reversé. Rien n’est figé : ce qui manque reste en alerte le mois suivant, avec ses relances. Le rapprochement bancaire se fait dans l’onglet « Rapprochement bancaire ».</p>
            <div className="mt-4 border-t border-line pt-3 text-[12.5px] text-muted" data-testid="closures-history">
              <span className="font-semibold text-ink">Rapprochements validés</span>
              {s.closures.length === 0 && <span> · septembre 2026, validé le 5 octobre (reprise)</span>}
              {s.closures.map((x) => (
                <span key={x.period}>
                  {' '}· {monthLabel(x.period)}, validé le {fmtDayMonth(x.at)} par {x.by} ({x.entries} écritures)
                </span>
              ))}
            </div>
          </div>
        </section>
      </div>
      <MonthAside go={goComptes} />
    </div>
  )
}

/**
 * Rapprochement bancaire (revue du 26/11/2026) : obligatoire chaque fin de mois, distinct du rapprochement du mois.
 * Solde du relevé = solde comptable, écart justifié ligne par ligne ; puis justification du compte de gestion.
 * Première version : compte de gestion. Le compte de l'agence est à venir (portée à décider).
 */
function BankRec() {
  const c = useControls()
  const s = useStore()
  const ops = useOps()
  const [acc, setAcc] = useState<'gestion' | 'agence'>('gestion')
  const unidentified = s.bankLines.filter((l) => l.status === 'non_identifie' || l.status === 'a_verifier')
  const declared = ops.filter((o) => o.ref.type === 'declared')
  const pending = !c.last || c.last.periodEnd < `${PERIOD}-01`
  const month = monthLabel(PERIOD)
  const rows: { k: string; sub: string; v: number; sign: '+' | '−' }[] = [
    ...c.transit.map((r) => ({ k: `Reversement transmis · ${s.owners.find((o) => o.id === r.ownerId)?.name ?? ''}`, sub: 'virement transmis, pas encore débité sur le relevé', v: r.amountSent ?? 0, sign: '−' as const })),
    ...declared.map((o) => ({ k: o.title, sub: 'paiement déclaré, pas encore sur le relevé', v: Math.abs(o.amount), sign: '+' as const })),
    ...unidentified.map((l) => ({ k: l.label, sub: `au relevé du ${fmtDayMonth(l.date)} · à identifier`, v: l.amount, sign: (l.amount >= 0 ? '+' : '−') as '+' | '−' })),
  ]
  const accNote = 'Obligatoire chaque fin de mois · LocMate ne se connecte à aucune banque : les relevés sont importés'
  const accSeg = (
    <Seg
      value={acc}
      onChange={setAcc}
      items={[
        { value: 'gestion' as const, label: 'Compte de gestion' },
        { value: 'agence' as const, label: 'Compte de l’agence' },
      ]}
    />
  )
  return (
    <div className="space-y-5" data-testid="bank-rec">
      {acc === 'agence' ? (
        <section className="card p-6 text-[14px] text-muted" data-testid="bank-rec-agence">
          <div className="mb-5">{accSeg}</div>
          <div className="text-[15px] font-bold text-ink">Compte de l’agence · à venir</div>
          <p className="mt-1">Même principe que le compte de gestion : import du relevé de l’agence, solde du relevé comparé au solde du 512, écart justifié. La portée reste à décider : LocMate ne tient qu’une partie de la comptabilité de l’agence (honoraires, TVA, avances).</p>
        </section>
      ) : (
        <>
          <section className="card p-6">
            {/* Le choix du compte est dans l'encadré de l'état de rapprochement */}
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              {accSeg}
              <span className="text-[12.5px] text-muted">{accNote}</span>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-[17px] font-bold">État de rapprochement · {month}</h2>
              <Status tone={pending ? 'neutral' : Math.abs(c.gap) < 0.01 ? 'ok' : 'warn'}>{pending ? `En attente du relevé ${/^[aeiouyàâéèêh]/i.test(month) ? 'd’' : 'de '}${month.split(' ')[0]}` : Math.abs(c.gap) < 0.01 ? 'Rapproché' : 'Écart à justifier'}</Status>
            </div>
            <div className="mt-4 grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-3">
              {[
                ['Solde du relevé', c.last?.closing ?? 0, c.last ? `au ${fmtDayMonth(c.last.periodEnd)}` : 'aucun relevé'],
                ['Solde comptable (512100)', c.book, 'même date'],
                ['Écart', pending ? 0 : c.gap, pending ? 'calculé à l’import du relevé' : Math.abs(c.gap) < 0.01 ? 'aucun' : 'à justifier'],
              ].map(([k, v, d]) => (
                <div key={k as string} className="bg-white px-4 py-3">
                  <div className="text-[12.5px] text-muted">{k}</div>
                  <div className="num text-[18px] font-bold">{eur(v as number, true)}</div>
                  <div className="text-[12px] text-faint">{d}</div>
                </div>
              ))}
            </div>
            <div className="mt-5 text-[13px] font-semibold text-ink">Opérations en cours</div>
            <div className="mt-1 divide-y divide-[#f1f3f8] text-[13.5px]">
              {rows.length === 0 && <div className="py-2.5 text-muted">Aucune opération en cours.</div>}
              {rows.slice(0, 12).map((r, i) => (
                <div key={i} className="flex items-center gap-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{r.k}</span>
                    <span className="block text-[12px] text-muted">{r.sub}</span>
                  </span>
                  <span className="num font-semibold">
                    {r.sign} {eur(Math.abs(r.v), true)}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-4 divide-y divide-[#f1f3f8] border-t border-line">
              {c.bankChecks.map((x) => (
                <div key={x.key} className="flex items-center gap-3 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-semibold">{x.label}</span>
                    <span className="block truncate text-[12.5px] text-muted">{x.detail}</span>
                  </span>
                  <Status tone={CHECK[x.status].tone}>{CHECK[x.status].label}</Status>
                </div>
              ))}
            </div>
            <Concordance pending={pending} />
          </section>
          <Tresorerie />
        </>
      )}
    </div>
  )
}

/**
 * Concordance du rapprochement bancaire (29/11/2026) : ce que la comptabilité du mois montre (encaissé, reversé,
 * honoraires, factures) face aux relevés de gestion des propriétaires. Un trimestre encaissé apparaît le mois de son
 * encaissement. Rien ne bloque : la validation coche l'étape dans la frise du mois.
 */
function Concordance({ pending }: { pending: boolean }) {
  const s = useStore()
  const { m, sent, paidBills } = useMoney()
  const key = `bank-${PERIOD}`
  const doneBy = s.calendarDone[key]
  const month = monthLabel(PERIOD).split(' ')[0]
  const de = /^[aeiouyàâéèêh]/i.test(month) ? `d’${month}` : `de ${month}`
  const crg = m.statements.reduce((a, x) => ({ collected: a.collected + x.st.collected, net: a.net + (x.rev.status === 'vire' || x.rev.status === 'en_cours' ? (x.rev.amountSent ?? Math.max(0, x.st.net)) : 0), commission: a.commission + x.st.commission, expenses: a.expenses + x.st.expenses }), { collected: 0, net: 0, commission: 0, expenses: 0 })
  const rows: [string, number, number][] = [
    ['Loyers encaissés', m.collected, crg.collected],
    ['Reversé aux propriétaires', sent, crg.net],
    ['Honoraires de gestion', m.commissions, crg.commission],
    ['Factures payées pour les propriétaires', paidBills, crg.expenses],
  ]
  return (
    <div className="mt-5 border-t border-line pt-4" data-testid="bank-concordance">
      <div className="text-[15px] font-bold">Concordance avec les relevés de gestion {de}</div>
      <div className="text-[12.5px] text-muted">Ce que la comptabilité du mois montre, face à ce que les propriétaires lisent dans leur relevé de gestion.</div>
      <table className="mt-3 w-full text-[13.5px]">
        <thead>
          <tr className="text-[12px] text-muted">
            <th className="pb-2 text-left font-semibold" />
            <th className="w-[190px] pb-2 text-right font-semibold">Comptabilité du mois</th>
            <th className="w-[190px] pb-2 text-right font-semibold">Relevés de gestion</th>
            <th className="w-[120px] pb-2" />
          </tr>
        </thead>
        <tbody>
          {rows.map(([k, a, b]) => (
            <tr key={k} className="border-t border-line">
              <td className="py-2.5 font-semibold">{k}</td>
              <td className="num py-2.5 text-right">{eur(r2(a), true)}</td>
              <td className="num py-2.5 text-right">{eur(r2(b), true)}</td>
              <td className="py-2.5 text-right">{Math.abs(a - b) < 1 ? <Status tone="ok">Concorde</Status> : <Status tone="warn">Écart {eur(r2(a - b), true)}</Status>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {doneBy ? (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-[13px] text-muted" data-testid="bank-validated">
          <Status tone="ok">Validé</Status>
          <span>le {fmtDayMonth(doneBy.at)} par {doneBy.by}</span>
        </div>
      ) : (
        <div className="mt-4">
          <Button variant="brand" size="lg" onClick={() => (s.markCalendarDone(key), s.toast({ title: `Rapprochement bancaire ${de} validé`, description: 'Coché dans la frise du mois' }))} data-testid="bank-validate">
            Valider le rapprochement bancaire {de}
          </Button>
          <p className="mt-2 text-[12.5px] text-muted">{pending ? `Le relevé ${de} n’est pas encore complet : validez une fois le relevé de fin de mois importé, les loyers encaissés lettrés et les reversements débités.` : 'Relevé de fin de mois importé : vérifiez les écarts ci-dessus avant de valider.'}</p>
        </div>
      )}
    </div>
  )
}

/** À droite des contrôles : les documents du comptable (les 7 existants) et l'exercice en cours. */
function MonthAside({ go }: { go: (tab?: string) => void }) {
  const { items, preview } = useAccountantDocs()
  const exportsOn = usePlanHas('accountant_portal')
  return (
    <aside className="space-y-4" data-testid="month-aside">
      <section className="card p-5">
        <h2 className="text-[15px] font-bold">Documents pour le comptable</h2>
        <p className="text-[12.5px] text-muted">Les trois documents demandés par le cabinet, puis le récapitulatif des honoraires.</p>
        <div className="mt-2 divide-y divide-[#f1f3f8]">
          {[...items.map((it) => ({ t: it.t, kind: 'PDF', act: it.pdf })), ...(exportsOn ? [{ t: 'Écritures pour l’expert-comptable (FEC)', kind: 'CSV', act: () => go('documents') }] : [])].map((d) => (
            <div key={d.t} className="flex items-center gap-3 py-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#eef4ff] text-[9px] font-bold text-brand">{d.kind}</span>
              <span className="min-w-0 flex-1 truncate text-[13.5px]">{d.t}</span>
              <button onClick={d.act} className="shrink-0 text-[13px] font-semibold text-brand">
                Télécharger
              </button>
            </div>
          ))}
        </div>
      </section>
      <YearEndCard compact />
      {preview}
    </aside>
  )
}

// ── 3. Comptes, TVA, clôture ──────────────────────────────────────

export function Releves() {
  const s = useStore()
  const [open, setOpen] = useState(false)
  return (
    <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between px-6 pt-5 pb-3">
          <span className="text-[15px] font-bold">Relevés importés</span>
          <Button size="sm" icon={<Upload size={14} />} onClick={() => setOpen(true)}>
            Importer un relevé
          </Button>
        </div>
        {[...s.bankStatements].reverse().map((x) => (
          <div key={x.id} className="flex items-center gap-3 border-t border-line px-6 py-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-frost text-brand">
              <Landmark size={15} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold">{x.file}</span>
              <span className="block text-[12px] text-muted">
                Du {fmtDayMonth(x.periodStart)} au {fmtDayMonth(x.periodEnd)} · {FORMAT_LABEL[x.format]} · {x.lines} opérations{x.duplicates ? ` · ${x.duplicates} doublon(s) ignoré(s)` : ''}
              </span>
            </span>
            <span className="text-right text-[12px] text-muted">
              <span className="num block font-semibold text-ink">{eur(x.closing, true)}</span>
              importé le {fmtDayMonth(x.importedAt)}
            </span>
          </div>
        ))}
      </div>
      <div className="space-y-5">
        <div className="card p-6">
          <div className="text-[15px] font-bold">Comptes bancaires</div>
          {s.bankAccounts.map((a) => (
            <div key={a.id} className="mt-3 flex items-center justify-between text-[14px]">
              <span>
                <span className="block font-semibold">{a.name}</span>
                <span className="text-[12px] text-muted">
                  {a.bank} · {a.iban}
                </span>
              </span>
              <Status tone={a.kind === 'mandant' ? 'brand' : 'neutral'}>{a.kind === 'mandant' ? 'Fonds de tiers' : 'Fonds propres'}</Status>
            </div>
          ))}
          <div className="mt-4 text-[12px] text-faint">Aucune connexion bancaire : les relevés sont importés par l’agence, au rythme qu’elle choisit.</div>
        </div>
        <div className="card p-6">
          <div className="text-[15px] font-bold">Règles mémorisées</div>
          {s.matchRules.length === 0 && <div className="mt-2 text-[13px] text-muted">Aucune règle pour l’instant. Cochez « Mémoriser » en associant un mouvement.</div>}
          {s.matchRules.map((r) => (
            <div key={r.id} className="mt-3 flex items-start justify-between gap-3 text-[13px]">
              <span>
                <span className="block font-semibold">{r.label}</span>
                <span className="text-[12px] text-muted">
                  Créée par {r.by} le {fmtDayMonth(r.createdAt)} · utilisée {r.uses} fois
                </span>
              </span>
              <button onClick={() => s.deleteRule(r.id)} className="text-[12px] font-semibold text-muted hover:text-crit">
                Supprimer
              </button>
            </div>
          ))}
        </div>
      </div>
      <BankImportDialog open={open} onClose={() => setOpen(false)} />
    </div>
  )
}

// ── Cabinet comptable : accès sécurisé, formats, questions ───────
function CabinetSection() {
  const s = useStore()
  const nav = useNavigate()
  const [f, setF] = useState({ cabinet: '', name: '', email: '', software: 'acd' })
  const [adding, setAdding] = useState(false)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const SW: Record<string, string> = { fec: 'FEC', acd: 'ACD · ComptaExpert', quadra: 'Quadra · Cegid', sage: 'Sage 100', pennylane: 'Pennylane', dext: 'Dext', excel: 'Excel' }
  return (
    <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
      <div className="card p-6">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[15px] font-bold">Cabinet comptable</div>
            <div className="text-[13px] text-muted">Un lien sécurisé : votre comptable récupère tout, seul, au format de son logiciel.</div>
          </div>
          {!adding && (
            <Button size="sm" onClick={() => setAdding(true)}>
              Inviter un cabinet
            </Button>
          )}
        </div>
        {adding && (
          <div className="mt-4 grid gap-2 rounded-2xl bg-mist p-4 sm:grid-cols-2">
            <Input placeholder="Cabinet" value={f.cabinet} onChange={(e) => setF({ ...f, cabinet: e.target.value })} />
            <Input placeholder="Nom du comptable" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
            <Input placeholder="E-mail" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
            <Select value={f.software} onChange={(e) => setF({ ...f, software: e.target.value })}>
              {Object.entries(SW).map(([k, l]) => (
                <option key={k} value={k}>
                  Logiciel : {l}
                </option>
              ))}
            </Select>
            <Button variant="brand" className="sm:col-span-2" disabled={f.cabinet.trim().length < 2 || !f.email.includes('@')} onClick={() => (s.inviteAccountant(f), setAdding(false), setF({ cabinet: '', name: '', email: '', software: 'acd' }), s.toast({ title: 'Invitation envoyée', description: 'Lien sécurisé transmis par e-mail (simulé)' }))}>
              Envoyer l’invitation
            </Button>
          </div>
        )}
        <div className="mt-4 space-y-2">
          {s.accountants.map((a) => (
            <div key={a.token} className={cn('rounded-2xl border border-line p-4', a.status !== 'actif' && 'opacity-50')}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[14px] font-semibold">{a.cabinet}</div>
                  <div className="text-[12px] text-muted">
                    {a.name} · {a.email} · {SW[a.software] ?? a.software}
                  </div>
                </div>
                <Status tone={a.status === 'actif' ? 'ok' : 'neutral'}>{a.status === 'actif' ? (a.lastAccess ? `Vu le ${fmtDayMonth(a.lastAccess)}` : 'Invité') : 'Désactivé'}</Status>
              </div>
              {a.downloads[0] && <div className="mt-2 text-[12px] text-muted">Dernier téléchargement : {a.downloads[0].label} · {fmtDayMonth(a.downloads[0].date)}</div>}
              {a.status === 'actif' && (
                <div className="mt-2 flex gap-4 text-[13px] font-semibold">
                  <button onClick={() => nav(`/comptable/${a.token}`)} className="text-brand">
                    Voir son espace
                  </button>
                  <button onClick={() => s.revokeAccountant(a.token)} className="text-muted">
                    Désactiver
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="card p-6">
        <div className="text-[15px] font-bold">Questions du cabinet</div>
        {s.accountantQuestions.length === 0 && <div className="mt-2 text-[13px] text-muted">Aucune question.</div>}
        <div className="mt-3 space-y-2">
          {s.accountantQuestions.map((q) => (
            <div key={q.id} className="rounded-2xl border border-line p-3 text-[13px]">
              <div className="flex items-center justify-between">
                <span className="text-[12px] text-faint">
                  {q.by} · {fmtDayMonth(q.date)}
                </span>
                <Status tone={q.status === 'repondue' ? 'ok' : 'warn'}>{q.status === 'repondue' ? 'Répondue' : 'À répondre'}</Status>
              </div>
              <div className="mt-1">{q.text}</div>
              {q.answer ? (
                <div className="mt-2 rounded-lg bg-mist px-2.5 py-1.5">↳ {q.answer}</div>
              ) : (
                <div className="mt-2 flex gap-2">
                  <Input value={answers[q.id] ?? ''} onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })} placeholder="Votre réponse" />
                  <Button size="sm" variant="brand" disabled={!(answers[q.id] ?? '').trim()} onClick={() => (s.answerAccountant(q.id, answers[q.id].trim()), s.toast({ title: 'Réponse envoyée au cabinet' }))}>
                    Répondre
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/** Encart d'offre : la fonctionnalité existe mais n'est pas comprise dans l'offre de l'agence. */
function PlanNote({ plan, text }: { plan: string; text: string }) {
  return (
    <div className="card flex items-start gap-4 p-6" data-testid="plan-note">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-frost text-brand">
        <Lock size={18} />
      </span>
      <div>
        <div className="text-[15px] font-bold">Inclus dans l’offre {plan}</div>
        <div className="mt-1 text-[14px] leading-relaxed text-muted">{text}</div>
      </div>
    </div>
  )
}

// ── Fin de mois (Finances) : contrôles, honoraires, TVA, clôture, documents pour le comptable ──
export type MonthTab = 'controles' | 'banque' | 'honoraires' | 'tva' | 'cloture' | 'documents'
export function MonthEnd({ tab, go }: { tab: MonthTab; go: (t: MonthTab) => void }) {
  const [open, setOpen] = useState<Ref | null>(null)
  const c = useControls()
  // « Rapprochement du mois » et « Contrôles du mois » ne font qu'un : l'ancien lien « cloture » ouvre le même onglet
  // TVA de l'agence = TVA sur ses honoraires : validée et déclarée dans « Honoraires de gestion »
  const t: MonthTab = tab === 'cloture' ? 'controles' : tab === 'tva' ? 'honoraires' : tab
  const closed = useStore((x) => x.closedPeriods.includes(PERIOD))
  const bankDone = useStore((x) => !!x.calendarDone[`bank-${PERIOD}`])
  const ok = (label: string) => (
    <span className="inline-flex items-center gap-1.5">
      {label}
      <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-ok text-white" aria-label="validé">
        <Check size={11} strokeWidth={3.5} />
      </span>
    </span>
  )
  return (
    <div>
      <div className="mb-5">
        <Seg
          value={t}
          onChange={go}
          items={[
            { value: 'controles' as const, label: closed ? ok('Rapprochement du mois') : 'Rapprochement du mois', count: closed ? undefined : c.todo },
            { value: 'banque' as const, label: bankDone ? ok('Rapprochement bancaire') : 'Rapprochement bancaire' },
            { value: 'honoraires' as const, label: 'Honoraires de gestion' },
            { value: 'documents' as const, label: 'Documents pour le comptable' },
          ]}
        />
      </div>
      <motion.div key={t} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
        {t === 'controles' && <Controles onOpen={setOpen} goComptes={(x = 'cloture') => go(x === 'tva' ? 'tva' : x === 'honoraires' ? 'honoraires' : x === 'documents' || x === 'exports' ? 'documents' : 'cloture')} />}
        {t === 'banque' && <BankRec />}
        {t === 'honoraires' && <AgencyIncome />}
        {t === 'documents' && <AccountantDocs />}
      </motion.div>
      <OpSheet r={open} onClose={() => setOpen(null)} />
    </div>
  )
}

/** Ce que le comptable demande, en un clic : documents PDF par lot, puis fichiers d'écritures. Aucun espace dédié au cabinet. */
function AccountantDocs() {
  const exportsOn = usePlanHas('accountant_portal')
  return (
    <div className="space-y-6" data-testid="accountant-docs">
      <div className="rounded-2xl border border-line bg-white p-6">
        <h2 className="text-[17px] font-bold">Documents pour votre comptable</h2>
        <p className="mt-1 text-[14px] text-muted">Le cabinet demande trois documents : la balance des lots, le grand livre et l’état de rapprochement bancaire. Vient ensuite le récapitulatif des honoraires de gestion.</p>
      </div>
      <DocumentsCenter />
      {exportsOn && <Exports />}
    </div>
  )
}
