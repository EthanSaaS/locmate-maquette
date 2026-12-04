/**
 * Finances › Opérations : toutes les opérations au même endroit, façon Pennylane.
 * Une ligne = un mouvement du compte mandant, une facture ou un paiement en attente, avec une seule question : est-ce classé ?
 * La banque n'est qu'un bandeau (solde au dernier relevé importé) ; la comptabilité se fait seule et se consulte dans le détail.
 * Aucune connexion bancaire, aucun virement exécuté : les relevés sont importés par l'agence.
 */
import { ed } from '../lib/edition'
import { ArrowDownLeft, ArrowUpRight, Check, FileText, Landmark, Paperclip, Receipt, Search, SlidersHorizontal, Sparkles, Trash2, Upload, Wand2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { MATCH_LABEL, norm, type Match } from '../data/accounting'
import { eur, fmtDayMonth } from '../lib/format'
import { useStore } from '../store/store'
import { BankImportDialog } from '../ui/BankImport'
import { ReasonField } from '../ui/CorrectionKit'
import { reasonMissing } from '../lib/corrections'
import { Mate, Button, Sheet, Status, cn, Seg, keepTabInView } from '../ui/kit'

const pill = 'h-9 rounded-full border border-line bg-white px-3.5 text-[13px] font-semibold text-body outline-none hover:border-line-strong focus:border-brand'
import { useBalances } from './Compta'
import { InvoiceImport, OpSheet, Releves, type Ref } from './ComptaHub'
import { BiensAccounts } from './FinanceLots'
import { statementCoverage } from '../lib/statements'
import { useNavigate } from 'react-router-dom'
import { CURRENT_PERIOD, PERIOD } from '../data/seed'
import { coverOf, dueOf, monthlyOf, monthsOf, paidOf, paymentGap, totalOf, monthName } from '../lib/finance'

export type OpState = 'atraiter' | 'justif' | 'attente' | 'ok'
export const OP_STATE: Record<OpState, { label: string; tone: 'ok' | 'warn' | 'crit' | 'brand' | 'neutral' }> = {
  atraiter: { label: 'À traiter', tone: 'warn' },
  justif: { label: 'Justificatif manquant', tone: 'crit' },
  attente: { label: 'En attente du relevé', tone: 'brand' },
  ok: { label: 'Classée', tone: 'ok' },
}
export interface OpRow {
  key: string
  ref: Ref
  date: string
  dir: 'in' | 'out' | 'doc'
  who: string
  label: string
  lotId?: string
  /** Facture commune : lots concernés et immeuble. */
  lotIds?: string[]
  where?: string
  category: string
  amount: number
  hasFile: boolean | null
  state: OpState
  stateLabel: string
  /** Loyer réglé autrement que le bail, signalé par le relevé : décision à prendre sur la ligne. */
  gap?: { echeanceId: string; text: string }
  /** Proposition de LocMate à valider (mouvement bancaire). */
  suggestion?: { lineId: string; match: Match; text: string }
}

/** Liste unique des opérations, construite depuis les relevés, les factures et les paiements déclarés. */
export function useOperations(): OpRow[] {
  const lines = useStore((s) => s.bankLines)
  const invoices = useStore((s) => s.invoices)
  const echeances = useStore((s) => s.echeances)
  const tenants = useStore((s) => s.tenants)
  const owners = useStore((s) => s.owners)
  const reversements = useStore((s) => s.reversements)
  const fundCalls = useStore((s) => s.fundCalls)
  const buildings = useStore((s) => s.buildings)
  return useMemo(() => {
    const T = (id?: string) => tenants.find((t) => t.id === id)
    const O = (id?: string) => owners.find((o) => o.id === id)
    const who = (m: Match) => {
      const inv = invoices.find((i) => i.id === m.invoiceId)
      const t = T(m.tenantId)
      return t ? `${t.firstName} ${t.lastName}` : inv ? inv.supplier : m.ownerId ? (O(m.ownerId)?.name ?? '') : ''
    }
    const out: OpRow[] = []
    const paidByLine = new Set<string>()
    for (const l of lines) {
      const m = l.match
      const inv = invoices.find((i) => i.id === m?.invoiceId)
      if (inv) paidByLine.add(inv.id)
      const e = echeances.find((x) => x.id === m?.echeanceId)
      const fc = fundCalls.find((x) => x.id === m?.fundCallId)
      const classed = l.status === 'identifie' && !!m
      const sug = l.status === 'a_verifier' && l.suggestion ? l.suggestion : undefined
      // Le relevé montre un loyer payé autrement que le bail (au mois sur un trimestre, trop-perçu, montant libre)
      const g = classed && m!.kind === 'loyer' && e && !e.arrangement ? paymentGap(e) : null
      const gapText = g && e ? (g.kind === 'un_mois' ? `Paie au mois, bail ${monthsOf(e) === 3 ? 'trimestriel' : `de ${monthsOf(e)} mois`} · ${g.monthsPaid} mois réglé${(g.monthsPaid ?? 0) > 1 ? 's' : ''} sur ${monthsOf(e)}` : g.kind === 'trop_percu' ? `A payé ${eur(g.extra ?? 0)} de plus que l’avis` : 'Montant qui ne correspond à aucun mois de l’avis') : ''
      out.push({
        key: l.id,
        ref: { type: 'line', id: l.id },
        date: l.date,
        dir: l.amount > 0 ? 'in' : 'out',
        who: classed ? who(m!) || MATCH_LABEL[m!.kind] : l.label,
        label: l.label,
        lotId: e?.lotId ?? inv?.lotId ?? fc?.lotId,
        // Virement du mois qui correspond au loyer d'un mois précédent : rapproché avec ce qui manquait, compté ce mois-ci
        category: classed ? (m!.kind === 'facture' ? (inv?.category ?? 'Facture') : m!.kind === 'loyer' && e && e.period < l.date.slice(0, 7) ? `Loyer ${/^[aeiouyàâéèêh]/i.test(monthName(e.period)) ? 'd’' : 'de '}${monthName(e.period)} · reçu en retard` : MATCH_LABEL[m!.kind]) : sug ? MATCH_LABEL[sug.kind] : '',
        amount: l.amount,
        hasFile: inv ? !!inv.file : null,
        gap: g && e ? { echeanceId: e.id, text: gapText } : undefined,
        state: g ? 'atraiter' : classed ? (inv && !inv.file ? 'justif' : 'ok') : 'atraiter',
        stateLabel: g ? 'Différent du bail' : classed ? (inv && !inv.file ? 'Justificatif manquant' : m!.kind === 'attente' ? 'À identifier' : 'Rapprochée') : sug ? (sug.doubt ? 'À décider' : 'Proposition à valider') : 'À rapprocher',
        suggestion: sug ? { lineId: l.id, match: { kind: sug.kind, echeanceId: sug.echeanceId, tenantId: sug.tenantId, invoiceId: sug.invoiceId, ownerId: sug.ownerId, fundCallId: sug.fundCallId, note: sug.note }, text: `${MATCH_LABEL[sug.kind]}${who(sug) ? ` · ${who(sug)}` : ''}` } : undefined,
      })
    }
    // Factures : celles déjà réglées par un mouvement bancaire apparaissent sur ce mouvement
    for (const i of invoices) {
      if (i.status === 'payee' && paidByLine.has(i.id)) continue
      const incomplete = i.status === 'a_verifier' || i.status === 'anomalie' || i.number === 'À compléter' || (i.payer !== 'agence' && !i.ownerId)
      const state: OpState = incomplete ? 'atraiter' : !i.file ? 'justif' : i.status === 'a_payer' || i.status === 'partiel' ? 'attente' : 'ok'
      out.push({ key: i.id, ref: { type: 'invoice', id: i.id }, date: i.date, dir: 'doc', who: i.supplier, label: i.split ? `Facture ${i.number} · répartie sur ${i.split.parts.length} lots` : `Facture ${i.number}`, lotId: i.lotId, lotIds: i.split?.parts.map((p) => p.lotId), where: i.split ? `${buildings.find((b) => b.id === i.split!.buildingId)?.name ?? 'Immeuble'} · ${i.split.parts.length} lots` : undefined, category: i.category, amount: -i.ttc, hasFile: !!i.file, state, stateLabel: incomplete ? 'À compléter' : !i.file ? 'Justificatif manquant' : state === 'attente' ? 'À payer' : 'Payée' })
    }
    for (const e of echeances)
      e.payments.forEach((p, idx) => {
        if (p.confirmed !== false) return
        const t = T(e.tenantId)
        out.push({ key: `${e.id}-${idx}`, ref: { type: 'declared', echeanceId: e.id, idx }, date: p.date, dir: 'in', who: `${t?.firstName} ${t?.lastName}`, label: `Paiement déclaré · ${p.mode.toLowerCase()}`, lotId: e.lotId, category: 'Loyer et charges', amount: p.amount, hasFile: null, state: 'attente', stateLabel: 'En attente du relevé' })
      })
    for (const r of reversements.filter((x) => x.status === 'en_cours'))
      out.push({ key: `rv-${r.ownerId}`, ref: { type: 'transfer', ownerId: r.ownerId }, date: r.transmittedAt ?? '', dir: 'out', who: O(r.ownerId)?.name ?? '', label: 'Virement saisi dans votre banque', category: 'Reversement propriétaire', amount: -(r.amountSent ?? 0), hasFile: null, state: 'attente', stateLabel: 'En attente du relevé' })
    // Mois passé consulté : seulement les opérations de ce mois-là, dont les loyers lus sur le relevé de la reprise
    if (PERIOD !== CURRENT_PERIOD)
      for (const e of echeances)
        e.payments.forEach((p, idx) => {
          if (p.confirmed === false || !p.date.startsWith(PERIOD) || (p.bankLineId && lines.some((l) => l.id === p.bankLineId))) return
          const t = T(e.tenantId)
          const late = e.period < PERIOD
          out.push({ key: `${e.id}-${idx}`, ref: { type: 'declared', echeanceId: e.id, idx }, date: p.date, dir: 'in', who: `${t?.firstName} ${t?.lastName}`, label: late ? `Loyer ${monthName(e.period)} reçu en retard · relevé de reprise` : e.period > PERIOD ? `Loyer ${monthName(e.period)} payé d’avance · relevé de reprise` : `Loyer ${monthName(e.period)} · relevé de reprise`, lotId: e.lotId, category: 'Loyer et charges', amount: p.amount, hasFile: null, state: 'ok', stateLabel: 'Rapprochée' })
        })
    const shown = PERIOD === CURRENT_PERIOD ? out : out.filter((r) => r.date.startsWith(PERIOD))
    return shown.sort((a, b) => b.date.localeCompare(a.date))
  }, [lines, invoices, echeances, tenants, owners, reversements, fundCalls, buildings])
}

export function Operations({ initial = 'tout', voir, go }: { initial?: OpState | 'tout'; voir?: string; go: (voir?: string) => void }) {
  const rows = useOperations()
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const account = useStore((s) => s.bankAccounts.find((a) => a.kind === 'mandant'))
  const last = useStore((s) => s.lastStatement)
  const rules = useStore((s) => s.matchRules)
  const resolveLine = useStore((s) => s.resolveLine)
  const deleteRule = useStore((s) => s.deleteRule)
  const toast = useStore((s) => s.toast)
  const bal = useBalances()
  const lines = useStore((s) => s.bankLines)
  const invoices = useStore((s) => s.invoices)
  const okLines = lines.filter((l) => l.status === 'identifie').length
  const statements = useStore((s) => s.bankStatements)
  const cov = statementCoverage(statements, useStore((s) => s.statementFrequency))
  const [stmt, setStmt] = useState('')
  const invoicesTodo = invoices.filter((i) => !i.file || i.number === 'À compléter' || i.status === 'a_verifier').length
  const tab = voir === 'biens' || voir === 'factures' || voir === 'releves' ? voir : 'ops'
  const [f, setF] = useState<OpState | 'tout'>(initial)
  const [dir, setDir] = useState<'tout' | 'in' | 'out'>('tout')
  const [lot, setLot] = useState('')
  const [q, setQ] = useState('')
  const [limit, setLimit] = useState(40)
  const [open, setOpen] = useState<Ref | null>(null)
  const [sel, setSel] = useState<Set<string>>(new Set())
  const filters = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState(false)
  const [dialog, setDialog] = useState<'' | 'releve' | 'facture' | 'releves' | 'regles'>('')
  const place = (id?: string) => {
    const l = lots.find((x) => x.id === id)
    return l ? `${buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}` : ''
  }
  const count = (s: OpState) => rows.filter((r) => r.state === s).length
  const list = rows.filter((r) => (!stmt || (r.ref.type === 'line' && lines.find((l) => l.id === (r.ref as { id: string }).id)?.statementId === stmt)) && (f === 'tout' || r.state === f) && (dir === 'tout' || (dir === 'in' ? r.amount > 0 : r.amount < 0)) && (!lot || r.lotId === lot || !!r.lotIds?.includes(lot)) && (!q || norm(`${r.who} ${r.label} ${r.category} ${place(r.lotId)} ${r.where ?? ''}`).includes(norm(q))))
  // Arrivée depuis l'accueil (« Traiter ») : la première opération à traiter s'ouvre directement
  const opened = useRef(false)
  useEffect(() => {
    if (voir === 'suivant' && !opened.current && list[0]) (opened.current = true), setOpen(list[0].ref)
  }, [voir, list])
  // « Suivante » : la prochaine opération encore à traiter (à rapprocher ou sans justificatif), dans l'ordre de la liste
  const todo = list.filter((r) => r.state === 'atraiter' || r.state === 'justif')
  const refKey = (r: Ref) => JSON.stringify(r)
  const nextRef = open ? todo.find((r) => refKey(r.ref) !== refKey(open))?.ref : undefined
  const withSug = list.filter((r) => r.suggestion)
  const chosen = withSug.filter((r) => sel.has(r.key))
  const lotOptions = useMemo(() => [...new Set(rows.map((r) => r.lotId).filter(Boolean) as string[])].map((id) => ({ id, name: place(id) })).sort((a, b) => a.name.localeCompare(b.name)), [rows]) // eslint-disable-line react-hooks/exhaustive-deps
  const accept = (items: OpRow[]) => {
    items.forEach((r) => resolveLine(r.suggestion!.lineId, r.suggestion!.match))
    setSel(new Set())
    toast({ title: `${items.length} opération${items.length > 1 ? 's' : ''} classée${items.length > 1 ? 's' : ''}`, description: 'Propositions de LocMate validées · comptabilité mise à jour' })
  }
  const toggle = (k: string) => setSel((s) => (s.has(k) ? (s.delete(k), new Set(s)) : new Set(s).add(k)))

  // Sens, relevé, bien : rangés derrière le bouton « Filtres », dans l'encadré de la liste
  const moreBtn = (
                <div className="relative shrink-0">
                  <button onClick={() => setMore(!more)} aria-expanded={more} className="flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-3.5 text-[13px] font-semibold text-body hover:border-line-strong">
                    <SlidersHorizontal size={14} /> Filtres
                    {(dir !== 'tout' ? 1 : 0) + (stmt ? 1 : 0) + (lot ? 1 : 0) > 0 && <span className="num flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-navy px-1 text-[10.5px] font-bold text-white">{(dir !== 'tout' ? 1 : 0) + (stmt ? 1 : 0) + (lot ? 1 : 0)}</span>}
                  </button>
                  {more && (
                    <div className="absolute top-11 right-0 z-30 flex w-[260px] flex-col gap-2 rounded-2xl bg-white p-3 shadow-[var(--shadow-float)] ring-1 ring-line [&>select]:w-full [&>select]:max-w-none" data-testid="op-more-filters">
                      <select value={dir} onChange={(e) => setDir(e.target.value as 'tout')} className={pill} aria-label="Sens">
              <option value="tout">Entrées et sorties</option>
              <option value="in">Entrées</option>
              <option value="out">Sorties</option>
                      </select>
                      <select value={stmt} onChange={(e) => setStmt(e.target.value)} className={cn(pill, 'max-w-[220px]')} aria-label="Relevé" data-testid="statement-filter">
              <option value="">Tous les relevés</option>
              {[...statements].filter((x) => x.accountId === 'ba-mandant').sort((a, b) => b.periodEnd.localeCompare(a.periodEnd)).map((x) => (
                <option key={x.id} value={x.id}>
                  Relevé du {fmtDayMonth(x.periodStart)} au {fmtDayMonth(x.periodEnd)}
                </option>
              ))}
                      </select>
                      <select value={lot} onChange={(e) => setLot(e.target.value)} className={cn(pill, 'max-w-[220px]')} aria-label="Bien">
              <option value="">Tous les biens</option>
              {lotOptions.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
                      </select>
                    </div>
                  )}
                </div>
  )

  return (
    <div data-testid="operations">
      {/* Banque : un simple bandeau sur une ligne (relevés importés et règles : onglet « Relevés et règles ») */}
      <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-[22px] border border-line bg-white px-5 py-3" data-testid="bank-banner">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-frost text-brand">
            <Landmark size={17} />
          </span>
          <div className="min-w-0 flex-1 text-[13px] text-muted">
            {cov.ofMonth.length} relevé{cov.ofMonth.length > 1 ? 's' : ''} ce mois · couvert jusqu’au {cov.coveredUntil ? fmtDayMonth(cov.coveredUntil) : '—'} · prochain attendu le {fmtDayMonth(cov.nextExpected)} · {okLines} ligne{okLines > 1 ? 's' : ''} rapprochée{okLines > 1 ? 's' : ''} sur {lines.length}
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="brand" icon={<Receipt size={14} />} onClick={() => setDialog('facture')}>
              Déposer une facture
            </Button>
            <Button size="sm" icon={<Upload size={14} />} onClick={() => setDialog('releve')}>
              Importer un relevé
            </Button>
          </div>
      </div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Seg
          value={tab}
          onChange={(v) => go(v === 'ops' ? undefined : v)}
          items={[
            { value: 'ops', label: 'Opérations' },
            { value: 'factures', label: 'Factures', count: invoicesTodo },
            { value: 'biens', label: 'Par bien' },
            { value: 'releves', label: 'Relevés et règles' },
          ]}
        />
        {tab === 'ops' && (
          <div className="relative w-full sm:w-72">
            <Search size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-faint" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Locataire, fournisseur, bien, montant…" aria-label="Rechercher une opération" className="h-10 w-full rounded-full border border-line bg-white pr-3 pl-9 text-[13.5px] outline-none focus:border-brand" />
          </div>
        )}
      </div>

      {tab === 'biens' ? (
        <BiensAccounts />
      ) : tab === 'factures' ? (
        <InvoicesTab onOpen={setOpen} onImport={() => setDialog('facture')} />
      ) : tab === 'releves' ? (
        <RelevesRegles />
      ) : (
        <>
          <div className="card min-h-[230px] overflow-hidden" data-testid="op-table">
            {/* Filtres dans l'encadré de la liste */}
              <div ref={filters} className="flex flex-wrap items-center gap-1 border-b border-line px-3 py-2.5" data-testid="op-filters">
                {(['tout', 'atraiter', 'justif', 'attente', 'ok'] as const).map((k) => (
                  <button key={k} onClick={() => (keepTabInView(filters.current), setF(k), setSel(new Set()))} className={cn('flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold whitespace-nowrap transition', f === k ? 'bg-navy text-white' : 'text-body hover:bg-mist')}>
                    {k === 'tout' ? 'Toutes' : k === 'ok' ? 'Classées' : OP_STATE[k].label}
                    {k !== 'tout' && k !== 'ok' && count(k) > 0 && <span className={cn('num rounded-full px-1.5 text-[11.5px]', f === k ? 'bg-white/20' : k === 'justif' ? 'bg-crit-bg text-crit' : k === 'atraiter' ? 'bg-warn-bg text-warn' : 'bg-frost text-electric')}>{count(k)}</span>}
                  </button>
                ))}
                <span className="ml-auto">{moreBtn}</span>
              </div>
            <div className="hidden grid-cols-[28px_64px_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.1fr)_112px_24px_164px] gap-3 border-b border-line px-5 py-3 text-[12px] font-semibold text-faint lg:grid">
              <span />
              <span>Date</span>
              <span>Opération</span>
              <span>Bien</span>
              <span>Catégorie</span>
              <span className="text-right">Montant</span>
              <span />
              <span>Statut</span>
            </div>
            {list.length === 0 && (f === 'atraiter' ? <div className="flex flex-col items-center gap-2 p-10 text-center text-[14px] text-muted"><Mate width={84} mood="content" />Tout est classé.</div> : <div className="p-10 text-center text-[14px] text-muted">Aucune opération.</div>)}
            {list.slice(0, limit).map((r) => (
              <div key={r.key} className={cn(r.gap && 'border-l-4 border-l-[#e8a33a] bg-[#fffaf0]')}>
              <div className={cn('group grid cursor-pointer grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-3 border-b border-line px-5 py-3 last:border-0 hover:bg-mist/60 lg:grid-cols-[28px_64px_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.1fr)_112px_24px_164px]', sel.has(r.key) && 'bg-frost/50', r.gap && 'border-b-0 hover:bg-[#fff4e0]')} onClick={() => setOpen(r.ref)} data-testid="op-row">
                <span onClick={(e) => e.stopPropagation()} className="flex items-center">
                  <span className={cn('flex h-7 w-7 items-center justify-center rounded-lg', r.dir === 'in' ? 'bg-ok-bg text-ok' : r.dir === 'out' ? 'bg-mist text-body' : 'bg-frost text-brand')}>{r.dir === 'in' ? <ArrowDownLeft size={14} /> : r.dir === 'out' ? <ArrowUpRight size={14} /> : <FileText size={14} />}</span>
                </span>
                <span className="hidden text-[13px] text-muted lg:block">{r.date ? fmtDayMonth(r.date) : '—'}</span>
                <span className="min-w-0">
                  <span className="block truncate text-[14px] font-semibold">{r.who}</span>
                  <span className="block truncate text-[12px] text-muted">
                    <span className="lg:hidden">{r.date ? `${fmtDayMonth(r.date)} · ` : ''}</span>
                    {r.suggestion ? <span className="font-semibold text-brand">Proposé : {r.suggestion.text}</span> : r.label}
                  </span>
                </span>
                <span className="hidden truncate text-[13px] text-body lg:block">{place(r.lotId) || r.where || <span className="text-faint">—</span>}</span>
                <span className={cn('hidden truncate text-[13px] lg:block', r.category.endsWith('reçu en retard') && 'font-semibold text-[#9a5a00]')}>{r.category || <span className="text-faint">À choisir</span>}</span>
                <span className={cn('num text-right text-[14.5px] font-bold', r.amount > 0 && 'text-ok')}>
                  {r.amount > 0 ? '+' : '−'}
                  {eur(Math.abs(r.amount), true)}
                </span>
                <span className="hidden lg:block">{r.hasFile === null ? null : <Paperclip size={14} className={r.hasFile ? 'text-brand' : 'text-crit'} aria-label={r.hasFile ? 'Justificatif joint' : 'Justificatif manquant'} />}</span>
                <span className="hidden lg:block">
                  <Status tone={r.stateLabel === 'Proposition à valider' ? 'brand' : r.stateLabel === 'À identifier' ? 'crit' : OP_STATE[r.state].tone}>{r.stateLabel}</Status>
                </span>
              </div>
              {r.gap && <GapDecision echeanceId={r.gap.echeanceId} text={r.gap.text} />}
              </div>
            ))}
            {list.length > limit && (
              <button onClick={() => setLimit(limit + 60)} className="w-full py-3.5 text-[13.5px] font-semibold text-brand hover:bg-mist">
                Afficher plus · {list.length - limit} opérations
              </button>
            )}
          </div>
          <p className="mt-3 text-[12px] text-faint">L’accueil des Finances compte ce qui reste à traiter et vous amène ici. Les écritures sont passées automatiquement : ouvrez une opération pour les voir.</p>
        </>
      )}

      <OpSheet r={open} onClose={() => setOpen(null)} next={nextRef ? { count: todo.filter((r) => refKey(r.ref) !== refKey(open!)).length, go: () => setOpen(nextRef) } : undefined} />
      <InvoiceImport open={dialog === 'facture'} onClose={() => setDialog('')} />
      <BankImportDialog open={dialog === 'releve'} onClose={() => setDialog('')} />
      <Sheet open={dialog === 'releves'} onClose={() => setDialog('')} width={880} title="Relevés importés" subtitle="Compte mandant · aucune connexion bancaire">
        <Releves />
      </Sheet>
      <Sheet open={dialog === 'regles'} onClose={() => setDialog('')} width={560} title="Règles automatiques" subtitle="Créées quand vous cochez « Mémoriser » en classant une opération">
        <div className="space-y-2" data-testid="rules">
          {rules.length === 0 && <div className="rounded-2xl bg-mist p-5 text-[13.5px] text-muted">Aucune règle pour l’instant. En classant une opération, cochez « Mémoriser pour les prochains relevés » : LocMate classera seul les suivantes.</div>}
          {rules.map((r) => (
            <div key={r.id} className="flex items-center gap-3 rounded-2xl border border-line px-4 py-3 text-[13.5px]">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">« {r.pattern} » → {MATCH_LABEL[r.match.kind]}</span>
                <span className="block text-[12px] text-muted">
                  {r.label} · utilisée {r.uses} fois
                </span>
              </span>
              <button onClick={() => deleteRule(r.id)} className="text-muted hover:text-crit" aria-label="Supprimer la règle">
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>
      </Sheet>
    </div>
  )
}

// ── Factures fournisseurs ─────────────────────────────────────────
const INV_FILTERS = [
  ['tout', 'Toutes'],
  ['completer', 'À compléter'],
  ['payer', 'À payer'],
  ['sans', 'Paiements sans facture'],
  ['payee', 'Payées'],
] as const
function InvoicesTab({ onOpen, onImport }: { onOpen: (r: Ref) => void; onImport: () => void }) {
  const invoices = useStore((s) => s.invoices)
  const lines = useStore((s) => s.bankLines)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const [f, setF] = useState<(typeof INV_FILTERS)[number][0]>('tout')
  const [q, setQ] = useState('')
  const place = (i: (typeof invoices)[number]) => {
    if (i.split) return `${buildings.find((b) => b.id === i.split!.buildingId)?.name ?? 'Immeuble'} · ${i.split.parts.length} lots`
    const l = lots.find((x) => x.id === i.lotId)
    return l ? `${buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}` : '—'
  }
  const kind = (i: (typeof invoices)[number]) => (i.status === 'a_verifier' || i.number === 'À compléter' ? 'completer' : !i.file && i.status === 'payee' ? 'sans' : i.status === 'payee' ? 'payee' : 'payer')
  const label = { completer: ['À compléter', 'warn'], payer: ['À payer', 'brand'], sans: ['Justificatif manquant', 'crit'], payee: ['Payée', 'ok'] } as const
  const noInvoice = lines.filter((l) => l.amount < 0 && l.status === 'identifie' && l.match?.kind === 'facture' && !invoices.find((i) => i.id === l.match?.invoiceId)?.file).length
  const count = (k: string) => (k === 'sans' ? invoices.filter((i) => !i.file).length : invoices.filter((i) => kind(i) === k).length)
  const list = invoices.filter((i) => (f === 'tout' || (f === 'sans' ? !i.file : kind(i) === f)) && (!q || norm(`${i.supplier} ${i.number} ${place(i)}`).includes(norm(q)))).sort((a, b) => b.date.localeCompare(a.date))
  return (
    <div data-testid="invoices-tab">
      <button onClick={onImport} className="mb-4 flex w-full items-center gap-4 rounded-[18px] border-2 border-dashed border-[#b8c8ee] bg-[#f7faff] px-5 py-4 text-left hover:border-brand" data-testid="invoice-drop">
        <Mate width={54} mood="regarde" />
        <span className="min-w-0 flex-1">
          <span className="block text-[14.5px] font-bold">Déposez vos factures ici, plusieurs à la fois</span>
          <span className="block text-[12.5px] text-muted">PDF ou photo · LocMate lit le fournisseur, le montant et propose le bien.{ed(' Les artisans peuvent aussi l’envoyer depuis leur lien.', '')}</span>
        </span>
        <span className="rounded-xl border border-line bg-white px-3 py-2 text-[13px] font-semibold">Choisir des fichiers</span>
      </button>
      <div className="card overflow-hidden">
        {/* Filtres et recherche dans l'encadré de la liste */}
        <div className="flex flex-wrap items-center gap-1 border-b border-line px-3 py-2.5">
          {INV_FILTERS.map(([k, l]) => (
            <button key={k} onClick={() => setF(k)} className={cn('flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold whitespace-nowrap transition', f === k ? 'bg-navy text-white' : 'text-body hover:bg-mist')}>
              {l}
              {k !== 'tout' && k !== 'payee' && count(k) > 0 && <span className={cn('num rounded-full px-1.5 text-[11.5px]', f === k ? 'bg-white/20' : k === 'sans' ? 'bg-crit-bg text-crit' : k === 'completer' ? 'bg-warn-bg text-warn' : 'bg-frost text-electric')}>{count(k)}</span>}
            </button>
          ))}
          <div className="relative ml-auto w-full sm:w-64">
            <Search size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-faint" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Fournisseur, n° de facture…" aria-label="Rechercher une facture" className="h-9 w-full rounded-full border border-transparent bg-mist pr-3 pl-9 text-[13.5px] outline-none focus:border-brand focus:bg-white" />
          </div>
        </div>
        <div className="hidden grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_110px_110px_24px_170px] gap-3 border-b border-line px-5 py-3 text-[12px] font-semibold text-faint lg:grid">
          <span>Fournisseur · n°</span>
          <span>Bien</span>
          <span>Échéance</span>
          <span className="text-right">Montant</span>
          <span />
          <span>État</span>
        </div>
        {list.length === 0 && <div className="p-10 text-center text-[14px] text-muted">Aucune facture.</div>}
        {list.slice(0, 80).map((i) => {
          const k = kind(i)
          return (
            <div key={i.id} onClick={() => onOpen({ type: 'invoice', id: i.id })} className="grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-line px-5 py-3 last:border-0 hover:bg-mist/60 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_110px_110px_24px_170px]" data-testid="invoice-row">
              <span className="min-w-0">
                <span className="block truncate text-[14px] font-semibold">{i.supplier}</span>
                <span className="block truncate text-[12px] text-muted">{i.number} · reçue le {fmtDayMonth(i.createdAt ?? i.date)}</span>
              </span>
              <span className="hidden truncate text-[13px] lg:block">{place(i)}</span>
              <span className="hidden text-[13px] text-muted lg:block">{i.status === 'payee' ? 'payée' : i.due ? fmtDayMonth(i.due) : '—'}</span>
              <span className="num text-right text-[14.5px] font-bold">{eur(i.ttc, true)}</span>
              <span className="hidden lg:block"><Paperclip size={14} className={i.file ? 'text-brand' : 'text-crit'} aria-label={i.file ? 'Justificatif joint' : 'Justificatif manquant'} /></span>
              <span className="hidden lg:block"><Status tone={!i.file ? 'crit' : label[k][1]}>{!i.file ? 'Justificatif manquant' : label[k][0]}</Status></span>
            </div>
          )
        })}
      </div>
      <p className="mt-3 text-[12px] text-faint">Une facture payée est rapprochée toute seule avec la sortie d’argent sur le relevé.{noInvoice ? ` ${noInvoice} sortie${noInvoice > 1 ? 's' : ''} attend${noInvoice > 1 ? 'ent' : ''} sa pièce.` : ''}</p>
    </div>
  )
}

// ── Relevés importés et règles automatiques ──────────────────────
function RelevesRegles() {
  const rules = useStore((s) => s.matchRules)
  const deleteRule = useStore((s) => s.deleteRule)
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-start" data-testid="releves-regles">
      <section className="card p-6">
        <h3 className="text-[16px] font-bold">Relevés importés</h3>
        <p className="mb-3 text-[13px] text-muted">Compte mandant · aucune connexion bancaire, la suite des relevés est vérifiée à chaque import.</p>
        <Releves />
      </section>
      <section className="card p-6" data-testid="rules">
        <h3 className="text-[16px] font-bold">Règles automatiques · {rules.length}</h3>
        <p className="mb-3 text-[13px] text-muted">Créées quand vous cochez « Mémoriser » en rapprochant une opération.</p>
        <div className="space-y-2">
          {rules.length === 0 && <div className="rounded-2xl bg-mist p-5 text-[13.5px] text-muted">Aucune règle pour l’instant. En rapprochant une opération, cochez « Mémoriser pour les prochains relevés » : LocMate rapprochera seul les suivantes.</div>}
          {rules.map((r) => (
            <div key={r.id} className="flex items-center gap-3 rounded-2xl border border-line px-4 py-3 text-[13.5px]">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">« {r.pattern} » → {MATCH_LABEL[r.match.kind]}</span>
                <span className="block text-[12px] text-muted">{r.label} · utilisée {r.uses} fois</span>
              </span>
              <button onClick={() => deleteRule(r.id)} className="text-muted hover:text-crit" aria-label="Supprimer la règle">
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

/**
 * Loyer payé autrement que le bail, signalé par le relevé : la décision se prend sur la ligne du relevé elle-même
 * (aucun bandeau à part, pas de doublon). Rien n'est appliqué sans choix de l'agence.
 */
function GapDecision({ echeanceId, text }: { echeanceId: string; text: string }) {
  const s = useStore()
  const nav = useNavigate()
  const e = s.echeances.find((x) => x.id === echeanceId)
  const [refund, setRefund] = useState(false)
  const [reason, setReason] = useState('')
  if (!e) return null
  const g = paymentGap(e)
  // Trop-perçu : reporté par défaut sur l'avis suivant (règle du 03/12/2026) ; rembourser reste possible, avec un motif
  if (g?.kind === 'trop_percu')
    return (
      <div className="border-b border-line px-5 pt-0 pb-3.5 lg:pl-[128px]" data-testid="rent-excess">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="min-w-[240px] flex-1 text-[13px]">
            <span className="font-semibold text-[#9a5a00]">Trop-perçu · </span>
            <span className="text-body">{e.excessRefund ? `${eur(g.extra ?? 0)} à rembourser au locataire` : `${eur(g.extra ?? 0)} reportés sur l’avis suivant, déduits du total à régler`}</span>
            <span className="num block text-[12px] text-muted">{e.excessRefund ? `Décidé par ${e.excessRefund.by} · motif : ${e.excessRefund.reason}` : `Avis ${coverOf(e)} · réglé ${eur(paidOf(e))} sur ${eur(totalOf(e))} · report par défaut, rien à faire`}</span>
          </div>
          {!e.excessRefund && !refund && (
            <Button size="sm" variant="ghost" onClick={() => setRefund(true)} data-testid="excess-refund">
              Rembourser plutôt
            </Button>
          )}
        </div>
        {refund && !e.excessRefund && (
          <div className="mt-3 max-w-[560px] space-y-2.5">
            <ReasonField value={reason} onChange={setReason} placeholder="Ex. : le locataire quitte le logement fin novembre" />
            <div className="flex gap-2">
              <Button size="sm" variant="brand" disabled={reasonMissing(reason)} onClick={() => (s.refundExcess(e.id, reason), s.toast({ title: 'Remboursement à faire', description: `${eur(g.extra ?? 0)} · retirés de l’avis suivant` }), setRefund(false))}>
                Rembourser {eur(g.extra ?? 0)}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setRefund(false)}>
                Garder le report
              </Button>
            </div>
          </div>
        )}
      </div>
    )
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-5 pt-0 pb-3.5 lg:pl-[128px]" data-testid="rent-gap">
      <div className="min-w-[240px] flex-1 text-[13px]">
        <span className="font-semibold text-[#9a5a00]">Loyer payé autrement que le bail · </span>
        <span className="text-body">{text}</span>
        <span className="num block text-[12px] text-muted">
          Avis {coverOf(e)} · réglé {eur(paidOf(e))} sur {eur(totalOf(e))} · à décider, rien n’est appliqué sans votre choix
        </span>
      </div>
      {g?.kind === 'un_mois' ? (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => (s.setArrangement(e.id, 'garder', 'Solde à relancer'), s.toast({ title: 'Trimestre gardé', description: `Solde de ${eur(dueOf(e))} à relancer` }))}>
            Garder le trimestre · relancer {eur(dueOf(e))}
          </Button>
          <Button size="sm" variant="brand" onClick={() => (s.setArrangement(e.id, 'mensuel_accepte', 'Paiement mensuel accepté pour cet avis'), s.toast({ title: 'Paiement au mois accepté', description: `${eur(monthlyOf(e))} par mois pour cet avis` }))}>
            Accepter au mois · {eur(monthlyOf(e))}
          </Button>
        </div>
      ) : (
        <Button size="sm" onClick={() => nav('/argent?vue=loyers&sous=echeances')}>
          Traiter dans Loyers
        </Button>
      )}
    </div>
  )
}
