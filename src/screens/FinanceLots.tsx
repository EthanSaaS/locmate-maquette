import { BookOpen, ChevronRight, Download, FileText, Landmark, Receipt, Scale, Search, Send, ShieldCheck, Table2, Users } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { FUND_CALL_STATUS, FUND_REASON, FUNDS_LABEL } from '../data/accounting'
import { PERIOD } from '../data/seed'
import { download, ledgerByLotFile } from '../lib/exports'
import { balanceLotsHtml, bankStatementHtml, cacDossierHtml, feesRecapHtml, fundCallsHtml, grandLivreLotsHtml, ownerMultiHtml, reconciliationHtml } from '../lib/financeDocs'
import { eur, fmtDayMonth, monthLabel } from '../lib/format'
import { useLedger } from '../lib/ledger'
import { lotName, useLotAccounts, type LotAccount } from '../lib/lotAccounts'
import { useStore } from '../store/store'
import { VARIABLES, ctxOf, ownerVars, render as renderTemplate } from '../lib/templates'
import { HtmlPrintPreview } from '../ui/LeasePrint'
import { LotAccountSheet } from '../ui/LotAccount'
import { Button, Sheet, Status, cn } from '../ui/kit'
import { useBalances } from './Compta'

/**
 * Finances par bien : la comptabilité est tenue lot par lot. Le compte d'un lot s'ouvre en panneau,
 * sans quitter la liste. Le propriétaire n'est qu'un filtre.
 */
export function BiensAccounts() {
  const accts = useLotAccounts().all
  const owners = useStore((s) => s.owners)
  const buildings = useStore((s) => s.buildings)
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const [b, setB] = useState('')
  const [o, setO] = useState(params.get('proprietaire') ?? '')
  const [todo, setTodo] = useState(false)
  const lotId = params.get('lot') ?? undefined
  const openLot = (id?: string) => {
    const p = new URLSearchParams(params)
    if (id) p.set('lot', id)
    else p.delete('lot')
    setParams(p, { replace: true })
  }
  const fold = (x: string) => x.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  const list = accts
    .filter((a) => !b || a.lot.buildingId === b)
    .filter((a) => !o || a.lot.ownerId === o)
    .filter((a) => !todo || a.unpaid > 0 || a.toCall > 0 || a.available < 0)
    .filter((a) => !q || fold(`${lotName(a)} ${a.owner?.name} ${a.tenant?.firstName} ${a.tenant?.lastName}`).includes(fold(q)))
    .sort((x, y) => Number(y.toCall > 0 || y.available < 0) - Number(x.toCall > 0 || x.available < 0) || lotName(x).localeCompare(lotName(y)))
  const sum = (k: 'collected' | 'available' | 'toCall' | 'unpaid') => list.reduce((s, a) => s + a[k], 0)
  const LIMIT = 40
  const [more, setMore] = useState(false)
  return (
    <div data-testid="biens-accounts">
      <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Tile label={`${list.length} lot${list.length > 1 ? 's' : ''}`} value={eur(sum('collected'))} sub={`encaissés en ${monthLabel(PERIOD).split(' ')[0]}`} />
        <Tile label="Restant dû par les locataires" value={eur(sum('unpaid'))} sub="impayés du mois" tone={sum('unpaid') ? 'warn' : undefined} />
        <Tile label="Appels de fonds en cours" value={eur(sum('toCall'))} sub="à valider ou envoyés" />
        <Tile label="Disponible sur les lots" value={eur(sum('available'))} sub="dû aux propriétaires" strong />
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search size={15} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-faint" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Lot, locataire, propriétaire…" className="h-10 w-full rounded-full border border-line bg-white pr-4 pl-9 text-[14px] outline-none focus:border-brand" />
        </div>
        <select value={b} onChange={(e) => setB(e.target.value)} className="h-10 rounded-full border border-line bg-white px-3 text-[13px] outline-none" aria-label="Immeuble">
          <option value="">Tous les immeubles</option>
          {buildings.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
        <select value={o} onChange={(e) => setO(e.target.value)} className="h-10 max-w-[220px] rounded-full border border-line bg-white px-3 text-[13px] outline-none" aria-label="Propriétaire">
          <option value="">Tous les propriétaires</option>
          {owners.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
        <button onClick={() => setTodo(!todo)} className={cn('h-10 rounded-full border px-3.5 text-[13px] font-semibold', todo ? 'border-navy bg-navy text-white' : 'border-line bg-white text-body')}>
          À traiter
        </button>
      </div>
      <div className="card overflow-hidden">
        <div className="hidden grid-cols-[1.5fr_1.3fr_0.9fr_0.8fr_0.8fr_0.9fr_20px] gap-3 border-b border-line px-5 py-3 text-[12px] font-semibold text-faint md:grid">
          <span>Lot</span>
          <span>Bail</span>
          <span className="text-right">Encaissé</span>
          <span className="text-right">Charges</span>
          <span className="text-right">À appeler</span>
          <span className="text-right">Disponible</span>
          <span />
        </div>
        {(more ? list : list.slice(0, LIMIT)).map((a) => (
          <button key={a.lot.id} onClick={() => openLot(a.lot.id)} className="grid w-full grid-cols-[1fr_auto] items-center gap-3 border-b border-line px-5 py-3 text-left last:border-0 hover:bg-mist/60 md:grid-cols-[1.5fr_1.3fr_0.9fr_0.8fr_0.8fr_0.9fr_20px]" data-testid="lot-row">
            <span className="min-w-0">
              <span className="block truncate text-[14px] font-semibold">{lotName(a)}</span>
              <span className="block truncate text-[12px] text-muted">{a.owner?.name}</span>
            </span>
            <span className="hidden min-w-0 md:block">
              <span className="block truncate text-[13px]">{a.tenant ? `${a.tenant.firstName} ${a.tenant.lastName}` : 'Vacant'}</span>
              <span className="block truncate text-[12px] text-faint">{a.lease ? `${a.lease.ref}` : a.lot.status === 'preparation' ? 'En préparation' : 'Sans bail'}</span>
            </span>
            <span className="num hidden text-right text-[14px] md:block">
              {eur(a.collected)}
              {a.unpaid > 0 && <span className="block text-[12px] font-semibold text-warn">reste {eur(a.unpaid)}</span>}
            </span>
            <span className="num hidden text-right text-[14px] text-body md:block">{a.charges ? eur(a.charges) : '—'}</span>
            <span className="num hidden text-right text-[14px] md:block">{a.toCall ? <span className="font-semibold text-[#7c3aed]">{eur(a.toCall)}</span> : '—'}</span>
            <span className={cn('num text-right text-[14px] font-bold', a.available < 0 && 'text-crit')}>{eur(a.available)}</span>
            <ChevronRight size={15} className="hidden text-faint md:block" />
          </button>
        ))}
        {list.length === 0 && <div className="px-5 py-6 text-[14px] text-muted">Aucun lot ne correspond.</div>}
        {list.length > LIMIT && !more && (
          <button onClick={() => setMore(true)} className="w-full py-3.5 text-[14px] font-semibold text-brand hover:bg-mist">
            Afficher les {list.length - LIMIT} autres lots
          </button>
        )}
      </div>
      <LotAccountSheet lotId={lotId} onClose={() => openLot(undefined)} />
    </div>
  )
}

function Tile({ label, value, sub, tone, strong }: { label: string; value: string; sub: string; tone?: 'warn'; strong?: boolean }) {
  return (
    <div className={cn('rounded-2xl px-4 py-3.5', strong ? 'bg-navy text-white' : 'border border-line bg-white')}>
      <div className={cn('text-[12px] font-semibold', strong ? 'text-white/60' : 'text-muted')}>{label}</div>
      <div className={cn('num mt-0.5 text-[20px] font-bold tracking-[-0.02em]', tone === 'warn' && 'text-warn')}>{value}</div>
      <div className={cn('text-[12px]', strong ? 'text-white/55' : 'text-faint')}>{sub}</div>
    </div>
  )
}

/** Appels de fonds : préparés par LocMate, validés par l'agence, réglés quand le relevé montre le versement. */
export function FundCallsView() {
  const s = useStore()
  const accts = useLotAccounts()
  const [sel, setSel] = useState<string[]>([])
  const [pdf, setPdf] = useState(false)
  const [one, setOne] = useState<string | null>(null)
  const [composing, setComposing] = useState<string[] | null>(null)
  const [draft, setDraft] = useState('')
  const [lot, setLot] = useState<string>()
  const calls = s.fundCalls.filter((c) => c.status !== 'annule')
  const groups = [
    { k: 'a_valider' as const, t: 'À valider', d: 'Préparés par LocMate à partir des factures : rien n’est envoyé sans vous' },
    { k: 'envoye' as const, t: 'Envoyés · en attente du versement', d: 'Rapprochés automatiquement à l’import du relevé' },
    { k: 'regle' as const, t: 'Réglés', d: 'Versement reçu sur le compte mandant' },
  ]
  const toValidate = calls.filter((c) => c.status === 'a_valider')
  const place = (id: string) => {
    const a = accts.byLot(id)
    return a ? lotName(a) : ''
  }
  return (
    <div data-testid="fund-calls">
      <HtmlPrintPreview html={pdf || one ? fundCallsHtml(one ? calls.filter((c) => c.id === one) : calls, accts.all, s.owners, s.invoices, s.agency) : ''} name={one ? `appel-de-fonds-${calls.find((c) => c.id === one)?.ref}.html` : `appels-de-fonds-${PERIOD}.html`} title={one ? `Appel de fonds ${calls.find((c) => c.id === one)?.ref ?? ''}` : `Appels de fonds · ${monthLabel(PERIOD)}`} sub={one ? 'Lettre au propriétaire, jointe à l’envoi' : 'Récapitulatif du mois et lettre par propriétaire, détaillée par lot'} open={pdf || !!one} onClose={() => (setPdf(false), setOne(null))} />
      <div className="grid gap-3 sm:grid-cols-3">
        {(() => {
          const sent = calls.filter((c) => c.status === 'envoye')
          const paid = calls.filter((c) => c.status === 'regle')
          const n = (k: number) => `${k} appel${k > 1 ? 's' : ''}`
          return [
            ['À valider', n(toValidate.length), 'préparés à partir des factures'],
            ['Envoyés · en attente', eur(sent.reduce((a, c) => a + c.amount, 0)), 'rapprochés à l’import du relevé'],
            ['Réglés ce mois', n(paid.length), 'versement reçu sur le compte mandant'],
          ].map(([k, v, d]) => (
            <div key={k} className="card p-5">
              <div className="text-[13px] text-muted">{k}</div>
              <div className="num mt-1 text-[22px] font-extrabold tracking-[-0.025em]">{v}</div>
              <div className="text-[12.5px] text-muted">{d}</div>
            </div>
          ))
        })()}
      </div>
      <div className="mt-6 mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-bold">À valider</h2>
          <p className="text-[13px] text-muted">Préparés par LocMate à partir des factures : rien n’est envoyé sans vous.</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setPdf(true)}>PDF du mois</Button>
          <Button
            variant="brand"
            disabled={!toValidate.length}
            onClick={() => (setDraft(s.messageTemplates.find((t) => t.id === 'appel-fonds')!.text), setComposing(sel.length ? sel : toValidate.map((c) => c.id)))}
            data-testid="fund-calls-send"
          >
            Valider et envoyer · {sel.length || toValidate.length}
          </Button>
        </div>
      </div>
      {calls.length > 0 && (
        <section className="card overflow-hidden">
          <div className="hidden grid-cols-[minmax(0,1.4fr)_minmax(0,1.5fr)_120px_170px] gap-4 border-b border-[#eef1f6] px-6 py-3 text-[12px] font-semibold text-[#6b7487] md:grid">
            <span>Propriétaire · lot</span>
            <span>Motif</span>
            <span className="text-right">Montant</span>
            <span className="text-right">Statut</span>
          </div>
          {[...calls].sort((x, y) => ['a_valider', 'envoye', 'regle'].indexOf(x.status) - ['a_valider', 'envoye', 'regle'].indexOf(y.status)).map((c) => {
            const inv = s.invoices.find((i) => i.id === c.invoiceId)
            const on = sel.includes(c.id)
            const pending = c.status === 'a_valider'
            const toggle = () => pending && setSel(on ? sel.filter((x) => x !== c.id) : [...sel, c.id])
            return (
              <div key={c.id} onClick={toggle} className={cn('grid grid-cols-1 items-center gap-x-4 gap-y-1 border-b border-[#f1f3f8] px-6 py-3.5 last:border-0 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.5fr)_120px_170px]', pending && 'cursor-pointer', on ? 'bg-frost/60' : pending && 'hover:bg-mist/60')} data-testid="fund-call-row">
                {pending && <input type="checkbox" checked={on} onChange={toggle} onClick={(e) => e.stopPropagation()} className="sr-only" aria-label={`Sélectionner ${c.ref}`} />}
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-semibold">{s.owners.find((o) => o.id === c.ownerId)?.name}</span>
                  <span className="block truncate text-[13px] text-muted">
                    <button onClick={(e) => (e.stopPropagation(), setLot(c.lotId))} className="hover:text-brand hover:underline">{place(c.lotId)}</button> · {c.ref}
                  </span>
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-semibold">
                    {c.label}
                    {inv?.supplier ? ` · ${inv.supplier}` : ''}
                  </span>
                  <span className="block truncate text-[13px] text-muted">{FUND_REASON[c.reason]}</span>
                </span>
                <span className="num text-[15px] font-bold md:text-right">{eur(c.amount, true)}</span>
                <span className="flex items-center gap-2 md:justify-end">
                  <button onClick={(e) => (e.stopPropagation(), setOne(c.id))} className="text-[12px] font-semibold text-brand hover:underline" data-testid="fund-call-pdf">
                    PDF
                  </button>
                  {pending && (
                    <button onClick={(e) => (e.stopPropagation(), s.cancelFundCall(c.id))} className="text-[12px] font-semibold text-[#6b7487] hover:text-crit">
                      Annuler
                    </button>
                  )}
                  <Status tone={FUND_CALL_STATUS[c.status].tone}>{c.status === 'regle' && c.paidAt ? `Réglé le ${fmtDayMonth(c.paidAt)}` : c.status === 'envoye' ? 'Envoyé · en attente' : FUND_CALL_STATUS[c.status].label}</Status>
                </span>
              </div>
            )
          })}
        </section>
      )}
      {calls.length === 0 && <div className="card px-5 py-6 text-[14px] text-muted">Aucun appel de fonds : les factures des lots sont couvertes par leurs fonds.</div>}
      {toValidate.length > 0 && <p className="mt-3 text-[12px] text-[#6b7487]">Touchez des lignes pour n’en valider qu’une partie. Un appel est préparé quand l’agence avance une facture, ou quand le solde du lot ne suffit pas à la régler. Le versement du propriétaire est reconnu sur le relevé bancaire (référence ou nom et montant).</p>}
      <LotAccountSheet lotId={lot} onClose={() => setLot(undefined)} />
      <Sheet
        open={!!composing}
        onClose={() => setComposing(null)}
        width={680}
        title={`Envoyer ${composing?.length ?? 0} appel${(composing?.length ?? 0) > 1 ? 's' : ''} de fonds`}
        subtitle="Message modifiable · les variables sont remplies pour chaque propriétaire · lettre PDF jointe"
        footer={
          <Button
            variant="brand"
            disabled={!draft.trim()}
            onClick={() => {
              const ids = composing ?? []
              s.sendFundCalls(ids, draft)
              s.toast({ title: `${ids.length} appel${ids.length > 1 ? 's' : ''} de fonds envoyé${ids.length > 1 ? 's' : ''}`, description: 'Lettre PDF jointe, rangée dans les documents du propriétaire et envoyée dans sa messagerie · e-mail simulé' })
              setSel([])
              setComposing(null)
            }}
            data-testid="fund-calls-confirm"
          >
            Envoyer avec les PDF
          </Button>
        }
      >
        <div className="space-y-4" data-testid="fund-call-composer">
          <div>
            <label htmlFor="fc-text" className="mb-1.5 block text-[13px] font-semibold">Message (modèle de l’agence)</label>
            <textarea id="fc-text" value={draft} onChange={(e) => setDraft(e.target.value)} rows={7} className="w-full rounded-2xl border border-line bg-white px-4 py-3 font-mono text-[13px] leading-relaxed outline-none focus:border-brand" />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {VARIABLES.proprietaire.map((v) => (
                <button key={v.key} onClick={() => setDraft((d) => `${d}{${v.key}}`)} className="rounded-full bg-frost px-2.5 py-1 text-[12px] font-semibold text-electric" title={v.label}>
                  {`{${v.key}}`}
                </button>
              ))}
            </div>
            <p className="mt-1 text-[12px] text-faint">Les modifications valent pour cet envoi. Le modèle commun se règle dans Paramètres › Relances et automatisations.</p>
          </div>
          {(composing ?? []).slice(0, 3).map((id) => {
            const c = calls.find((x) => x.id === id)
            if (!c) return null
            return (
              <div key={id} className="rounded-2xl bg-mist p-4">
                <div className="mb-1 flex items-center justify-between text-[12px] font-semibold text-muted">
                  <span>{s.owners.find((o) => o.id === c.ownerId)?.name} · {c.ref}</span>
                  <button onClick={() => setOne(c.id)} className="text-brand">Lettre PDF</button>
                </div>
                <div className="text-[13.5px] leading-relaxed whitespace-pre-line">{renderTemplate(draft, ownerVars(ctxOf(s), { ownerId: c.ownerId, amount: c.amount, reference: c.ref, motif: c.label, lotId: c.lotId }))}</div>
              </div>
            )
          })}
        </div>
      </Sheet>
    </div>
  )
}

/** Documents pour le comptable, le commissaire aux comptes et les propriétaires : tout est tenu par lot. */
/** Les documents du comptable (les mêmes partout) : titre, description, aperçu PDF et export CSV. */
export function useAccountantDocs() {
  const s = useStore()
  const accts = useLotAccounts().all
  const ledger = useLedger()
  const bal = useBalances()
  const [doc, setDoc] = useState<null | { title: string; sub: string; html: string; name: string }>(null)
  const [owner, setOwner] = useState(s.owners[0]?.id ?? '')
  const checks = useMemo(
    () => [
      { label: 'Écritures équilibrées (débit = crédit)', ok: ledger.balanced },
      { label: 'Compte mandant justifié par la comptabilité (écart nul)', ok: Math.abs(bal.gap) < 0.01 },
      { label: 'Tous les mouvements bancaires affectés', ok: !s.bankLines.some((l) => l.status !== 'identifie') },
      { label: 'Toutes les factures ont leur pièce justificative', ok: !s.invoices.some((i) => !i.file) },
      { label: 'Aucun lot en solde négatif sans appel de fonds', ok: !accts.some((a) => a.available < -0.01 && a.toCall < -a.available - 0.01) },
      { label: 'Dépôts de garantie conservés sur le compte mandant', ok: bal.bank >= accts.reduce((x, a) => x + a.deposit, 0) },
    ],
    [ledger.balanced, bal, s.bankLines, s.invoices, accts],
  )
  const open = (title: string, sub: string, html: string, name: string) => setDoc({ title, sub, html, name })
  const ownerAccts = accts.filter((a) => a.lot.ownerId === owner)
  const gl = () => grandLivreLotsHtml(accts, s.agency)
  const csvLedger = () => {
    const nm = (id?: string) => { const a = accts.find((x) => x.lot.id === id); return a ? lotName(a) : '' }
    download(`grand-livre-par-lot-${PERIOD}.csv`, ledgerByLotFile(ledger.entries, nm, (id) => s.owners.find((o) => o.id === id)?.name ?? ''))
    s.toast({ title: 'Grand livre par lot exporté', description: 'CSV, une ligne par écriture, rattachée à son lot et à son bail' })
  }
  const csvBalance = () => {
    download(`balance-lots-${PERIOD}.csv`, '﻿' + ['Lot;Propriétaire;Bail;Encaissé;Honoraires;Charges;Reversé;Appels réglés;Disponible;Solde 467;Dépôt', ...accts.map((a) => [lotName(a), a.owner?.name ?? '', a.lease?.ref ?? 'vacant', a.collected, a.fees, a.charges, a.reversed, a.callsPaid, a.available, a.ledgerBalance, a.deposit].map((x) => (typeof x === 'number' ? x.toFixed(2).replace('.', ',') : x)).join(';'))].join('\r\n'))
    s.toast({ title: 'Balance des lots exportée', description: 'CSV' })
  }
  const items: { icon: ReactNode; t: string; d: string; who: string; pdf: () => void; csv?: () => void }[] = [
    // Les quatre documents demandés par le cabinet, puis les compléments
    { icon: <Table2 size={18} />, t: 'Balance des lots', d: 'Solde de chaque compte 467 de lot : encaissé, honoraires, charges, reversé, disponible et dépôt', who: 'Cabinet · document 1 sur 4', pdf: () => open('Balance des comptes de lots', monthLabel(PERIOD), balanceLotsHtml(accts, s.agency), `balance-lots-${PERIOD}.html`), csv: csvBalance },
    { icon: <BookOpen size={18} />, t: 'Grand livre', d: 'Toutes les écritures du 467 de chaque lot (journaux BQ et OD), avec leurs libellés et le solde de chaque compte', who: 'Cabinet · document 2 sur 4', pdf: () => open('Grand livre par lot', monthLabel(PERIOD), gl(), `grand-livre-par-lot-${PERIOD}.html`), csv: csvLedger },
    { icon: <Landmark size={18} />, t: 'État de rapprochement bancaire', d: 'Solde du relevé, solde attendu, écart et lignes non lettrées en alerte', who: 'Cabinet · document 3 sur 4', pdf: () => open('État de rapprochement', monthLabel(PERIOD), reconciliationHtml(bal, s.bankLines, s.agency), `rapprochement-${PERIOD}.html`) },
    { icon: <Landmark size={18} />, t: 'Relevé du compte bancaire de gestion', d: 'Lignes du dernier relevé importé, avec leur lettrage', who: 'Cabinet · document 4 sur 4', pdf: () => { const st = [...s.bankStatements].filter((x) => x.accountId === 'ba-mandant').sort((a, b) => b.periodEnd.localeCompare(a.periodEnd))[0]; if (st) open('Relevé du compte de gestion', `${st.periodStart} → ${st.periodEnd}`, bankStatementHtml(st, s.bankLines, s.agency), `releve-gestion-${st.periodEnd}.html`) } },
    { icon: <Receipt size={18} />, t: 'Récapitulatif des honoraires de gestion', d: 'HT, TVA et TTC par lot, selon chaque mandat', who: 'Comptable', pdf: () => open('Honoraires de gestion', monthLabel(PERIOD), feesRecapHtml(accts, s.agency), `honoraires-${PERIOD}.html`) },
    { icon: <Send size={18} />, t: 'Appels de fonds du mois', d: 'Récapitulatif et lettre par propriétaire, détaillée par lot', who: 'Agence · propriétaires', pdf: () => open('Appels de fonds', monthLabel(PERIOD), fundCallsHtml(s.fundCalls, accts, s.owners, s.invoices, s.agency), `appels-de-fonds-${PERIOD}.html`) },
    { icon: <ShieldCheck size={18} />, t: 'Dossier de contrôle (CAC)', d: 'Concordance, justification du compte mandant, soldes des lots, dépôts, encaissements, factures, appels, attestation', who: 'Commissaire aux comptes', pdf: () => open('Dossier de contrôle (CAC)', monthLabel(PERIOD), cacDossierHtml({ accounts: accts, j: bal, lines: s.bankLines, invoices: s.invoices, calls: s.fundCalls, entries: ledger.entries, balanced: ledger.balanced, checks }, s.agency), `dossier-cac-${PERIOD}.html`) },
  ]
  const preview = <HtmlPrintPreview html={doc?.html ?? ''} name={doc?.name ?? 'document.html'} title={doc?.title ?? ''} sub={doc?.sub ?? ''} open={!!doc} onClose={() => setDoc(null)} />
  return { items, checks, preview, open, owner, setOwner, ownerAccts, s }
}

export function DocumentsCenter() {
  const { items, checks, preview, open, owner, setOwner, ownerAccts, s } = useAccountantDocs()
  return (
    <div data-testid="documents-center">
      {preview}
      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white px-4 py-3 text-[13px]">
        <Scale size={15} className="text-brand" />
        <span className="font-semibold">Contrôles du mois</span>
        {checks.map((c) => (
          <span key={c.label} className={cn('rounded-full px-2.5 py-0.5 text-[12px] font-semibold', c.ok ? 'bg-ok-bg text-ok' : 'bg-warn-bg text-warn')} title={c.label}>
            {c.ok ? '✓' : '!'} {c.label.split(' (')[0]}
          </span>
        ))}
      </div>
      <div className="card divide-y divide-line overflow-hidden">
        {items.map((it) => (
          <div key={it.t} className="flex flex-wrap items-center gap-3.5 px-5 py-4" data-testid="doc-card">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-frost text-brand">{it.icon}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold">{it.t}</span>
              <span className="block text-[13px] leading-snug text-muted">
                {it.d} · <span className="text-faint">pour : {it.who}</span>
              </span>
            </span>
            <span className="flex shrink-0 gap-2">
              <Button size="sm" icon={<FileText size={14} />} onClick={it.pdf}>
                PDF
              </Button>
              {it.csv && (
                <Button size="sm" variant="ghost" icon={<Download size={14} />} onClick={it.csv}>
                  CSV
                </Button>
              )}
            </span>
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-3.5 px-5 py-4" data-testid="doc-card">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-frost text-brand">
            <Users size={18} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">Relevé de gestion d’un propriétaire</span>
            <span className="block text-[13px] leading-snug text-muted">Total du mois, puis le détail de chacun de ses biens</span>
          </span>
          <span className="flex shrink-0 flex-wrap gap-2">
            <select value={owner} onChange={(e) => setOwner(e.target.value)} className="h-8 max-w-[200px] rounded-xl border border-line bg-white px-3 text-[13px] outline-none" aria-label="Propriétaire du relevé">
              {s.owners.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
            <Button size="sm" icon={<FileText size={14} />} onClick={() => { const o = s.owners.find((x) => x.id === owner); if (o) open(`Relevé de gestion · ${o.name}`, `${ownerAccts.length} bien${ownerAccts.length > 1 ? 's' : ''}`, ownerMultiHtml(o, ownerAccts, s.agency), `releve-${o.id}-${PERIOD}.html`) }}>
              PDF
            </Button>
          </span>
        </div>
      </div>
      <p className="mt-4 text-[12px] text-faint">Les exports aux formats des logiciels comptables (FEC, ACD, Quadra, Sage, Pennylane, Dext) sont dans « Exports et cabinet ». Présentations à valider avec l’expert-comptable et le commissaire aux comptes de l’agence.</p>
    </div>
  )
}

export type { LotAccount }
