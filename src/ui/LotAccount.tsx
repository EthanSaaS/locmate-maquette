import { ArrowRight, BookOpen, FileText, Send } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BEARER_LABEL, FUNDS_LABEL, FUND_CALL_STATUS, FUND_REASON, INVOICE_STATUS } from '../data/accounting'
import { PERIOD, TODAY } from '../data/seed'
import { dueOf } from '../lib/finance'
import { eur, fmtDate, fmtDayMonth, monthLabel } from '../lib/format'
import { grandLivreLotsHtml, lotStatementHtml } from '../lib/financeDocs'
import { JOURNALS, lotAccountCode } from '../lib/ledger'
import { download } from '../lib/exports'
import { useLotAccounts, type LotAccount } from '../lib/lotAccounts'
import { useStore } from '../store/store'
import { TenantStatementButton } from './AccountDocs'
import { HtmlPrintPreview } from './LeasePrint'
import { Button, Field, Input, Seg, Sheet, Status, cn } from './kit'
import { PostingNotice, PostingPlan, ReasonField, usePosting } from './CorrectionKit'
import { deMonth, deName, reasonMissing } from '../lib/corrections'

type Tab = 'mouvements' | 'bail' | 'factures' | 'appels' | 'ecritures'
const KIND_DOT: Record<string, string> = { loyer: 'bg-ok', honoraires: 'bg-brand', charge: 'bg-warn', reversement: 'bg-navy', appel: 'bg-[#7c3aed]', depot: 'bg-mist', autre: 'bg-line-strong' }

/**
 * Compte d'un lot : ce qui est entré, ce qui est sorti, ce qui reste, mois par mois, rattaché au bail.
 * Même composant dans Finances → Biens (détaillé) et dans la fiche du bien (léger).
 */
export function LotAccountView({ lotId, compact }: { lotId: string; compact?: boolean }) {
  const a = useLotAccounts().byLot(lotId)
  const agency = useStore((s) => s.agency)
  const send = useStore((s) => s.sendFundCalls)
  const toast = useStore((s) => s.toast)
  const nav = useNavigate()
  const [tab, setTab] = useState<Tab>('mouvements')
  const [pdf, setPdf] = useState<null | 'releve' | 'gl'>(null)
  const [adding, setAdding] = useState(false)
  if (!a) return null
  const pending = a.calls.filter((c) => c.status === 'a_valider')
  const preview = <HtmlPrintPreview html={pdf === 'releve' ? lotStatementHtml(a, agency) : pdf === 'gl' ? grandLivreLotsHtml([a], agency) : ''} name={`compte-lot-${a.lot.id}-${PERIOD}.html`} title={pdf === 'gl' ? `Grand livre · ${a.building?.name} ${a.lot.number}` : `Relevé de compte · ${a.building?.name} ${a.lot.number}`} sub={`${monthLabel(PERIOD)} · comptabilité tenue par lot`} open={!!pdf} onClose={() => setPdf(null)} />
  // Fiche du bien › Comptabilité : la carte « Compte du lot » du canvas (chiffres, puis Mouvements · Écritures · Factures · Appels)
  if (compact)
    return (
      <section className="card p-5" data-testid="lot-account">
        {preview}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-bold">Compte du lot</h2>
            <p className="text-[13px] text-muted">La comptabilité est tenue par bien : ce que le lot a encaissé, payé, et ce qu’il reste.</p>
          </div>
          <span className="flex h-9 items-center rounded-xl border border-[#dfe4ee] bg-white px-3 text-[14px] font-semibold capitalize">{monthLabel(PERIOD)}</span>
        </div>
        <LeaseChips lotId={a.lot.id} />
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ['Encaissé', a.collected],
            ['Honoraires', a.fees],
            ['Charges et travaux', a.charges],
            ['Disponible · à reverser', a.available],
          ].map(([k, v]) => (
            <div key={k as string} className="rounded-xl bg-[#f6f8fc] px-3 py-2.5">
              <div className="text-[12px] text-muted">{k}</div>
              <div className={cn('num text-[15px] font-bold', (v as number) < 0 && 'text-[#b42318]')}>{eur(v as number, (v as number) % 1 !== 0)}</div>
            </div>
          ))}
        </div>
        {pending.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-[#fff4e0] px-4 py-2.5" data-testid="lot-calls-pending">
            <span className="min-w-0 flex-1 text-[14px]">
              <b>{pending.length} appel{pending.length > 1 ? 's' : ''} de fonds à valider</b> · {eur(pending.reduce((s, c) => s + c.amount, 0))} à demander à {a.owner?.name}
            </span>
            <Button size="sm" variant="brand" onClick={() => (send(pending.map((c) => c.id)), toast({ title: 'Appel de fonds envoyé', description: `${a.owner?.name} · règlement rapproché au prochain relevé` }))}>
              Valider et envoyer
            </Button>
          </div>
        )}
        <div className="mt-4 mb-3">
          <Seg
            value={tab === 'bail' ? 'mouvements' : tab}
            onChange={setTab}
            items={[
              { value: 'mouvements' as const, label: 'Mouvements' },
              { value: 'ecritures' as const, label: 'Grand livre' },
              { value: 'factures' as const, label: 'Factures', count: a.invoices.filter((i) => i.status !== 'payee').length },
              { value: 'appels' as const, label: 'Appels de fonds', count: pending.length },
            ]}
          />
        </div>
        {(tab === 'mouvements' || tab === 'bail') && (
          <>
            <div className="overflow-hidden rounded-xl border border-[#e6eaf2]" data-testid="lot-moves">
              {a.moves.length === 0 && <div className="px-4 py-4 text-[13px] text-muted">Aucun mouvement ce mois-ci.</div>}
              {a.moves.map((m, i) => (
                <div key={i} className="grid grid-cols-[72px_minmax(0,1fr)_auto] items-center gap-4 border-b border-[#f1f3f8] px-4 py-2.5 last:border-0">
                  <span className="text-[13px] text-muted">{fmtDayMonth(m.date)}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-[14px] font-semibold">{m.label}</span>
                    {m.detail && <span className="block truncate text-[12px] text-muted">{m.detail}</span>}
                  </span>
                  <span className={cn('num text-[14px] font-bold', m.amount > 0 ? 'text-[#0f7a4a]' : 'text-ink')}>
                    {m.amount > 0 ? '+' : '−'}
                    {eur(Math.abs(m.amount), true)}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" onClick={() => setPdf('gl')}>
                Grand livre du lot (PDF)
              </Button>
              {a.tenant && (
                <TenantStatementButton tenantId={a.tenant.id} className="lm-btn inline-flex h-8 items-center rounded-xl border border-[#dfe4ee] bg-white px-3 text-[13px] font-semibold hover:bg-frost/60">
                  Relevé de compte du locataire
                </TenantStatementButton>
              )}
            </div>
          </>
        )}
        {tab === 'ecritures' && <Entries a={a} onPdf={() => setPdf('gl')} />}
        {tab === 'factures' && <Invoices a={a} />}
        {tab === 'appels' && <Calls a={a} />}
      </section>
    )
  return (
    <div className="space-y-5" data-testid="lot-account">
      <HtmlPrintPreview html={pdf === 'releve' ? lotStatementHtml(a, agency) : pdf === 'gl' ? grandLivreLotsHtml([a], agency) : ''} name={`compte-lot-${a.lot.id}-${PERIOD}.html`} title={pdf === 'gl' ? `Grand livre · ${a.building?.name} ${a.lot.number}` : `Relevé de compte · ${a.building?.name} ${a.lot.number}`} sub={`${monthLabel(PERIOD)} · comptabilité tenue par lot`} open={!!pdf} onClose={() => setPdf(null)} />

      {/* Chiffres du mois */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Kpi label="Encaissé" value={a.collected} sub={a.unpaid ? `reste dû ${eur(a.unpaid)}` : a.called ? 'loyer soldé' : 'pas de loyer appelé'} tone={a.unpaid ? 'warn' : undefined} />
        <Kpi label="Honoraires et charges" value={-(a.fees + a.charges)} sub={`${eur(a.fees)} + ${eur(a.charges)}`} />
        <Kpi label="Reversé" value={-a.reversed} sub={a.reversed ? 'au propriétaire' : 'rien ce mois-ci'} />
        <Kpi label="Disponible" value={a.available} sub={a.toCall ? `${eur(a.toCall)} appelés` : 'solde du lot'} tone={a.available < 0 ? 'crit' : 'strong'} />
      </div>

      {/* Cascade du mois */}
      <div className="rounded-2xl border border-line bg-white p-4">
        <div className="mb-2 text-[12px] font-semibold tracking-wide text-faint uppercase">{monthLabel(PERIOD)} · de l’encaissé au disponible</div>
        {[
          ['Loyers et charges encaissés', a.collected],
          ['Honoraires de gestion', -a.fees],
          ['Charges et factures du lot', -a.charges],
          ['Reversé au propriétaire', -a.reversed],
          ...(a.callsPaid ? ([['Appels de fonds réglés', a.callsPaid]] as [string, number][]) : []),
        ].map(([k, v]) => (
          <div key={k as string} className="flex items-center justify-between py-1 text-[14px]">
            <span className="text-body">{k}</span>
            <span className={cn('num font-semibold', (v as number) > 0 ? 'text-ok' : 'text-body')}>{(v as number) > 0 ? '+ ' : (v as number) < 0 ? '− ' : ''}{eur(Math.abs(v as number), true)}</span>
          </div>
        ))}
        <div className="mt-1 flex items-center justify-between border-t border-line pt-2 text-[15px] font-bold">
          <span>Disponible pour le lot</span>
          <span className={cn('num', a.available < 0 && 'text-crit')}>{eur(a.available, true)}</span>
        </div>
      </div>

      {/* Appels de fonds à valider : l'action la plus fréquente, au premier plan */}
      {pending.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-warn-bg px-4 py-3" data-testid="lot-calls-pending">
          <Send size={16} className="text-warn" />
          <span className="min-w-0 flex-1 text-[14px]">
            <b>{pending.length} appel{pending.length > 1 ? 's' : ''} de fonds à valider</b> · {eur(pending.reduce((s, c) => s + c.amount, 0))} à demander à {a.owner?.name}
          </span>
          <Button size="sm" variant="brand" onClick={() => (send(pending.map((c) => c.id)), toast({ title: 'Appel de fonds envoyé', description: `${a.owner?.name} · règlement rapproché au prochain relevé` }))}>
            Valider et envoyer
          </Button>
        </div>
      )}

      {compact ? (
        <>
          <Moves a={a} limit={5} />
          <div className="flex flex-wrap gap-2">
            <Button variant="brand" iconRight={<ArrowRight size={15} />} onClick={() => nav(`/argent?vue=biens&lot=${a.lot.id}`)}>
              Compte détaillé du lot
            </Button>
            <Button icon={<FileText size={15} />} onClick={() => setPdf('gl')}>
              Grand livre du lot (PDF)
            </Button>
          </div>
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Seg
              value={tab}
              onChange={setTab}
              items={[
                { value: 'mouvements' as const, label: 'Mouvements' },
                { value: 'bail' as const, label: 'Bail' },
                { value: 'factures' as const, label: 'Factures', count: a.invoices.filter((i) => i.status !== 'payee').length },
                { value: 'appels' as const, label: 'Appels de fonds', count: pending.length },
                { value: 'ecritures' as const, label: 'Grand livre' },
              ]}
            />
            <div className="flex gap-2">
              <Button size="sm" onClick={() => (setTab('mouvements'), setAdding(true))} data-testid="lot-add-entry">
                + Ajouter une écriture
              </Button>
              <Button size="sm" icon={<BookOpen size={14} />} onClick={() => setPdf('gl')}>
                Grand livre du lot (PDF)
              </Button>
            </div>
          </div>
          {tab === 'mouvements' && adding && <AddEntry a={a} onClose={() => setAdding(false)} />}
          {tab === 'mouvements' && <Moves a={a} editable />}
          {tab === 'bail' && <LeaseBlock a={a} />}
          {tab === 'factures' && <Invoices a={a} />}
          {tab === 'appels' && <Calls a={a} />}
          {tab === 'ecritures' && <Entries a={a} onPdf={() => setPdf('gl')} />}
        </>
      )}
    </div>
  )
}

function Kpi({ label, value, sub, tone }: { label: string; value: number; sub: string; tone?: 'warn' | 'crit' | 'strong' }) {
  return (
    <div className={cn('rounded-2xl px-3.5 py-3', tone === 'strong' ? 'bg-navy text-white' : tone === 'crit' ? 'bg-crit-bg' : 'bg-mist')}>
      <div className={cn('text-[12px] font-semibold', tone === 'strong' ? 'text-white/60' : 'text-muted')}>{label}</div>
      <div className={cn('num mt-0.5 text-[17px] font-bold tracking-[-0.02em]', tone === 'crit' && 'text-crit')}>{eur(Math.abs(value) < 0.005 ? 0 : value)}</div>
      <div className={cn('truncate text-[12px]', tone === 'strong' ? 'text-white/55' : tone === 'warn' ? 'font-semibold text-warn' : 'text-faint')}>{sub}</div>
    </div>
  )
}

/**
 * Mouvements du lot. Une charge du lot se corrige ici (« Corriger le montant », « Annuler ») : la ligne d'origine reste,
 * barrée, et la correction s'ajoute en dessous (règles : lib/corrections.ts).
 */
function Moves({ a, limit, editable }: { a: LotAccount; limit?: number; editable?: boolean }) {
  const list = limit ? a.moves.slice(0, limit) : a.moves
  const [open, setOpen] = useState<{ id: string; mode: 'montant' | 'annuler' } | null>(null)
  return (
    <div className="divide-y divide-line rounded-2xl border border-line bg-white" data-testid="lot-moves">
      {list.length === 0 && <div className="px-4 py-4 text-[13px] text-muted">Aucun mouvement ce mois-ci.</div>}
      {list.map((m, i) => {
        const fixable = editable && m.expenseId && !m.struck && !m.correctionId
        const here = open && open.id === m.expenseId
        return (
          <div key={i}>
            <div className={cn('group flex items-center gap-3 px-4 py-2.5', here && 'bg-mist', m.struck && 'opacity-55')} data-testid={m.struck ? 'lot-move-struck' : m.correctionId ? 'lot-move-correction' : undefined}>
              <span className={cn('h-2 w-2 shrink-0 rounded-full', KIND_DOT[m.kind])} />
              <span className="w-12 shrink-0 text-[12px] text-faint">{fmtDayMonth(m.date)}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px]">{m.label}</span>
                {m.detail && <span className="block truncate text-[12px] text-muted">{m.detail}</span>}
              </span>
              {fixable && !here && (
                <span className="flex shrink-0 gap-1 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
                  <Button size="sm" variant="ghost" onClick={() => setOpen({ id: m.expenseId!, mode: 'montant' })}>
                    Corriger le montant
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setOpen({ id: m.expenseId!, mode: 'annuler' })}>
                    Annuler
                  </Button>
                </span>
              )}
              <span className={cn('num shrink-0 text-[14px] font-semibold', m.amount < 0 ? 'text-body' : 'text-ok', m.struck && 'line-through')}>{m.amount > 0 ? '+' : m.amount < 0 ? '−' : ''} {eur(Math.abs(m.amount), true)}</span>
            </div>
            {here && <FixExpense a={a} expenseId={open.id} mode={open.mode} onClose={() => setOpen(null)} />}
          </div>
        )
      })}
    </div>
  )
}

/** Corriger le montant d'une charge du lot, ou l'annuler : motif, mois où ça passe, aperçu, puis enregistrer. */
function FixExpense({ a, expenseId, mode, onClose }: { a: LotAccount; expenseId: string; mode: 'montant' | 'annuler'; onClose: () => void }) {
  const x = useStore((s) => s.expenses.find((e) => e.id === expenseId))
  const correctExpense = useStore((s) => s.correctExpense)
  const toast = useStore((s) => s.toast)
  const [value, setValue] = useState('')
  const [reason, setReason] = useState('')
  const origin = x ? (x.statementPeriod ?? x.date.slice(0, 7)) : PERIOD
  const post = usePosting([x?.ownerId], origin)
  if (!x) return null
  const next = mode === 'annuler' ? 0 : Number(value.replace(/\s/g, '').replace(',', '.'))
  const valid = mode === 'annuler' || (value.trim() !== '' && Number.isFinite(next) && next >= 0 && Math.abs(next - x.amount) > 0.004)
  const delta = Math.round((x.amount - (valid ? next : x.amount)) * 100) / 100
  const save = () => {
    const id = correctExpense(x.id, mode === 'annuler' ? { cancel: true } : { amount: next }, reason)
    if (!id) return
    toast({ title: mode === 'annuler' ? 'Charge annulée' : 'Montant corrigé', description: post.corrects ? `Passée sur le relevé ${deMonth(post.period)}` : 'Compte du lot recalculé', tone: 'success' })
    onClose()
  }
  return (
    <div className="space-y-3 bg-mist px-4 pt-1 pb-4" data-testid="fix-expense">
      {mode === 'montant' ? (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Montant actuel">
            <Input value={eur(x.amount, true)} readOnly className="text-muted" />
          </Field>
          <Field label="Nouveau montant">
            <Input value={value} onChange={(e) => setValue(e.target.value)} suffix="€" inputMode="decimal" autoFocus data-testid="fix-amount" />
          </Field>
        </div>
      ) : (
        <div className="text-[14px]">
          Annuler <b>{x.label}</b> ({eur(x.amount, true)}) : la ligne reste, barrée, et son montant revient au compte du lot.
        </div>
      )}
      <ReasonField value={reason} onChange={setReason} placeholder={mode === 'annuler' ? 'Ex. : facture saisie deux fois' : 'Ex. : facture rectifiée du fournisseur, 150 € au lieu de 180 €'} />
      <PostingNotice origin={origin} period={post.period} validated={post.validated} />
      {valid && (
        <PostingPlan
          rows={[
            { label: `Contre-passation : ${x.label}`, amount: x.amount },
            ...(mode === 'montant' ? [{ label: `${x.label} · montant corrigé`, amount: -next }] : []),
            { label: `Revient au compte du lot (${a.owner?.name})`, amount: delta, tone: 'ok' as const },
          ]}
          foot={`Aucune écriture en banque : ce qui a été payé l’a été au montant du relevé bancaire. Les lignes figurent au compte du lot et sur le relevé ${post.validated ? `${deMonth(post.period)}, avec « corrige ${monthLabel(origin)} »` : 'du mois'}.`}
        />
      )}
      <div className="flex gap-2">
        <Button size="sm" variant="brand" disabled={!valid || reasonMissing(reason)} onClick={save} data-testid="fix-save">
          {mode === 'annuler' ? 'Annuler la charge' : 'Enregistrer la correction'}
        </Button>
        <Button size="sm" variant="ghost" onClick={onClose}>
          Fermer
        </Button>
      </div>
    </div>
  )
}

/** Ajouter une écriture au compte du lot : frais du propriétaire, ou somme rendue au locataire (déduite de son avis). */
function AddEntry({ a, onClose }: { a: LotAccount; onClose: () => void }) {
  const addLotEntry = useStore((s) => s.addLotEntry)
  const toast = useStore((s) => s.toast)
  const [kind, setKind] = useState<'frais' | 'locataire'>('frais')
  const [label, setLabel] = useState('')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const cur = TODAY.slice(0, 7)
  const post = usePosting([a.owner?.id], cur)
  const v = Number(amount.replace(/\s/g, '').replace(',', '.'))
  const ok = Number.isFinite(v) && v > 0 && label.trim().length > 1 && !reasonMissing(reason) && (kind === 'frais' || !!a.tenant)
  const tn = a.tenant ? `${a.tenant.firstName} ${a.tenant.lastName}` : ''
  const save = () => {
    if (!addLotEntry({ lotId: a.lot.id, kind, label, amount: v, reason })) return
    toast({ title: 'Écriture ajoutée', description: kind === 'locataire' ? `Déduite du prochain avis ${deName(tn)}` : `Déduite du net de ${a.owner?.name}`, tone: 'success' })
    onClose()
  }
  return (
    <div className="space-y-3 rounded-2xl border border-line p-4" data-testid="lot-entry-form">
      <div className="text-[14px] font-semibold">Ajouter une écriture au compte du lot</div>
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ['frais', 'Frais à la charge du propriétaire'],
            ['locataire', 'Somme rendue au locataire'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} disabled={k === 'locataire' && !a.tenant} onClick={() => setKind(k)} className={cn('h-8 rounded-full border px-3 text-[13px] font-semibold disabled:opacity-40', kind === k ? 'border-brand bg-frost text-electric' : 'border-line')}>
            {l}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Libellé">
          <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder={kind === 'locataire' ? 'Ex. : remboursement de la serrure' : 'Ex. : frais de remise en état'} data-testid="entry-label" />
        </Field>
        <Field label="Montant">
          <Input value={amount} onChange={(e) => setAmount(e.target.value)} suffix="€" inputMode="decimal" data-testid="entry-amount" />
        </Field>
      </div>
      <ReasonField value={reason} onChange={setReason} placeholder="Ex. : facture du serrurier avancée par le locataire" />
      <PostingNotice origin={cur} period={post.period} validated={post.validated} />
      {v > 0 && (
        <PostingPlan
          rows={[
            { label: `Compte du lot ${a.building?.name ?? ''} · ${a.lot.number} (${a.owner?.name})`, amount: -v },
            ...(kind === 'locataire' ? [{ label: `Avis ${deMonth(post.period)} ${deName(tn)}`, amount: -v, tone: 'ok' as const }] : []),
          ]}
          foot={kind === 'locataire' ? `Déduite du total à régler sur l’avis ${deMonth(post.period)} ${deName(tn)}, et du net de ${a.owner?.name}.` : `Déduits du net de ${a.owner?.name} sur le relevé ${deMonth(post.period)}.`}
        />
      )}
      <div className="flex gap-2">
        <Button size="sm" variant="brand" disabled={!ok} onClick={save} data-testid="entry-save">
          Ajouter l’écriture
        </Button>
        <Button size="sm" variant="ghost" onClick={onClose}>
          Annuler
        </Button>
      </div>
    </div>
  )
}

function LeaseBlock({ a }: { a: LotAccount }) {
  if (!a.lease || !a.tenant) return <div className="rounded-2xl border border-line bg-white px-4 py-4 text-[14px] text-muted">Lot vacant : aucun bail en cours. Les charges du lot restent imputées à son compte.</div>
  const e = a.echeance
  return (
    <div className="rounded-2xl border border-line bg-white p-4 text-[14px]">
      <div className="text-[15px] font-bold">
        {a.tenant.firstName} {a.tenant.lastName}
      </div>
      <div className="text-[13px] text-muted">
        Bail {a.lease.ref} · du {fmtDate(a.lease.start)} au {fmtDate(a.lease.end)}
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {[
          ['Loyer', eur(a.lease.rent, true)],
          ['Provision sur charges', eur(a.lease.charges, true)],
          ['Appelé en ' + monthLabel(PERIOD).split(' ')[0], e ? eur(a.called, true) : '—'],
          ['Encaissé', eur(a.collected, true)],
          ['Reste dû', a.unpaid ? eur(a.unpaid, true) : 'Soldé'],
          ['Dépôt de garantie détenu', eur(a.deposit, true)],
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between rounded-xl bg-mist px-3 py-2">
            <span className="text-muted">{k}</span>
            <span className="num font-semibold">{v}</span>
          </div>
        ))}
      </div>
      <div className="mt-2 text-[12px] text-faint">Ce que doit le locataire se suit par les échéances du bail (hors écritures) ; les baux précédents restent consultables dans le grand livre du lot.</div>
    </div>
  )
}

function Invoices({ a }: { a: LotAccount }) {
  if (!a.invoices.length) return <div className="rounded-2xl border border-line bg-white px-4 py-4 text-[13px] text-muted">Aucune facture pour ce lot.</div>
  return (
    <div className="divide-y divide-line rounded-2xl border border-line bg-white">
      {a.invoices.map((i) => {
        const call = a.calls.find((c) => c.invoiceId === i.id)
        return (
          <div key={i.id} className="px-4 py-3">
            <div className="flex items-start justify-between gap-3">
              <span className="min-w-0">
                <span className="block text-[14px] font-semibold">
                  {i.category} · {i.supplier}
                </span>
                <span className="block text-[12px] text-muted">
                  {i.number} · {fmtDate(i.date)}
                  {i.file ? '' : ' · pièce manquante'}
                </span>
              </span>
              <span className="num shrink-0 text-[14px] font-bold">{eur(i.ttc, true)}</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5 text-[12px] font-semibold">
              <span className="rounded-full bg-mist px-2 py-0.5 text-body">Réglée par : {FUNDS_LABEL[i.funds]}</span>
              <span className="rounded-full bg-mist px-2 py-0.5 text-body">Supportée par : {BEARER_LABEL[i.payer]}</span>
              <Status tone={INVOICE_STATUS[i.status].tone}>{INVOICE_STATUS[i.status].label}</Status>
              {call && <Status tone={FUND_CALL_STATUS[call.status].tone}>Appel {call.ref} · {FUND_CALL_STATUS[call.status].label.toLowerCase()}</Status>}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function Calls({ a }: { a: LotAccount }) {
  if (!a.calls.length) return <div className="rounded-2xl border border-line bg-white px-4 py-4 text-[13px] text-muted">Aucun appel de fonds pour ce lot.</div>
  return (
    <div className="divide-y divide-line rounded-2xl border border-line bg-white">
      {a.calls.map((c) => (
        <div key={c.id} className="flex items-center gap-3 px-4 py-3">
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-semibold">
              {c.ref} · {c.label}
            </span>
            <span className="block text-[12px] text-muted">
              {FUND_REASON[c.reason]}
              {c.sentAt ? ` · envoyé le ${fmtDayMonth(c.sentAt)}` : ''}
              {c.paidAt ? ` · réglé le ${fmtDayMonth(c.paidAt)}` : ''}
            </span>
          </span>
          <Status tone={FUND_CALL_STATUS[c.status].tone}>{FUND_CALL_STATUS[c.status].label}</Status>
          <span className="num w-24 shrink-0 text-right text-[14px] font-bold">{eur(c.amount, true)}</span>
        </div>
      ))}
    </div>
  )
}

/**
 * Grand livre du lot : toutes les écritures du compte 467 du lot, avec leur journal et le solde progressif.
 * Un seul document par lot (le « relevé du lot » faisait doublon, revue du 26/11/2026).
 */
function Entries({ a, onPdf }: { a: LotAccount; onPdf?: () => void }) {
  const code = lotAccountCode(a.lot.id)
  const es = [...a.entries].filter((e) => e.account === code).sort((x, y) => x.date.localeCompare(y.date) || x.eventId.localeCompare(y.eventId))
  let run = 0
  const rows = es.map((e) => ((run += e.credit - e.debit), { e, solde: run }))
  const debit = es.reduce((s, e) => s + e.debit, 0)
  const credit = es.reduce((s, e) => s + e.credit, 0)
  const csv = () =>
    download(
      `grand-livre-${code}-${PERIOD}.csv`,
      '\ufeff' + ['Date;Journal;Pièce;Libellé;Débit;Crédit;Solde', ...rows.map(({ e, solde }) => [e.date, e.j, e.piece, e.label, e.debit.toFixed(2).replace('.', ','), e.credit.toFixed(2).replace('.', ','), solde.toFixed(2).replace('.', ',')].join(';'))].join('\r\n'),
    )
  return (
    <div data-testid="lot-entries">
      <div className="mb-2 text-[13px] text-muted">
        Compte <b className="text-ink">{code}</b> · {es[0]?.accountName ?? `${a.owner?.name ?? ''} · ${a.building?.name ?? ''} ${a.lot.number}`} · uniquement les mouvements d’argent réels (l’appel de loyer est un document, pas une écriture)
      </div>
      <div className="overflow-x-auto rounded-xl border border-[#e6eaf2]">
        <table className="w-full min-w-[720px] text-[13px]">
          <thead>
            <tr className="border-b border-[#e6eaf2] bg-[#f6f8fc] text-left text-[12px] font-semibold text-[#6b7487]">
              <th className="px-4 py-2.5">Date</th>
              <th className="px-3 py-2.5">Journal</th>
              <th className="px-3 py-2.5">Pièce</th>
              <th className="px-3 py-2.5">Libellé</th>
              <th className="px-3 py-2.5 text-right">Débit</th>
              <th className="px-3 py-2.5 text-right">Crédit</th>
              <th className="px-4 py-2.5 text-right">Solde</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-4 text-muted">
                  Aucune écriture sur ce lot pour la période.
                </td>
              </tr>
            )}
            {rows.map(({ e, solde }) => (
              <tr key={e.id} className="border-t border-[#f1f3f8]">
                <td className="px-4 py-2 whitespace-nowrap text-muted">{fmtDayMonth(e.date)}</td>
                <td className="px-3 py-2 whitespace-nowrap" title={JOURNALS[e.j]}>
                  {e.j}
                </td>
                <td className="px-3 py-2 whitespace-nowrap text-muted">{e.piece}</td>
                <td className="px-3 py-2 text-ink">{e.label}</td>
                <td className="num px-3 py-2 text-right">{e.debit ? eur(e.debit, true) : ''}</td>
                <td className="num px-3 py-2 text-right">{e.credit ? eur(e.credit, true) : ''}</td>
                <td className={cn('num px-4 py-2 text-right font-semibold', solde < -0.005 && 'text-[#b42318]')}>{eur(solde, true)}</td>
              </tr>
            ))}
            <tr className="border-t-2 border-ink font-bold">
              <td colSpan={4} className="px-4 py-2.5">
                Total de la période
              </td>
              <td className="num px-3 py-2.5 text-right">{eur(debit, true)}</td>
              <td className="num px-3 py-2.5 text-right">{eur(credit, true)}</td>
              <td className="num px-4 py-2.5 text-right">{eur(credit - debit, true)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-[#f6f8fc] px-4 py-3 text-[13px]">
        <span className="min-w-0 flex-1">
          Solde du compte <b>{code}</b> : <b className={a.ledgerBalance >= 0 ? 'text-[#0f7a4a]' : 'text-[#b42318]'}>{eur(Math.abs(a.ledgerBalance), true)} {a.ledgerBalance >= 0 ? 'créditeur (détenu pour le propriétaire)' : 'débiteur (reporté au mois suivant)'}</b>
        </span>
        {onPdf && (
          <Button size="sm" onClick={onPdf}>
            Grand livre du lot (PDF)
          </Button>
        )}
        <button onClick={csv} className="text-[13px] font-semibold text-brand">
          Exporter (CSV)
        </button>
      </div>
    </div>
  )
}

/** Panneau latéral : le compte du lot depuis Finances, sans quitter la liste. */
export function LotAccountSheet({ lotId, onClose }: { lotId?: string; onClose: () => void }) {
  const a = useLotAccounts().byLot(lotId)
  return (
    <Sheet open={!!a} onClose={onClose} width={720} title={a ? `${a.building?.name} · ${a.lot.number}` : ''} subtitle={a ? `${a.owner?.name}${a.tenant ? ` · bail ${a.tenant.firstName} ${a.tenant.lastName}` : ' · vacant'} · ${monthLabel(PERIOD)}` : ''}>
      {a && <LotAccountView lotId={a.lot.id} />}
    </Sheet>
  )
}

/** Le bail en une ligne : rythme, situation du locataire, dépôt gardé, mandat. */
function LeaseChips({ lotId }: { lotId: string }) {
  const lease = useStore((s) => s.leases.find((l) => l.lotId === lotId && (l.status === 'actif' || l.status === 'preavis')))
  const echeances = useStore((s) => s.echeances)
  const lot = useStore((s) => s.lots.find((l) => l.id === lotId))
  const owner = useStore((s) => s.owners.find((o) => o.id === lot?.ownerId))
  const mandate = useStore((s) => s.mandates.find((m) => m.ownerId === lot?.ownerId))
  if (!lease) return null
  const mine = echeances.filter((e) => e.leaseId === lease.id && e.due <= TODAY)
  const late = mine.filter((e) => dueOf(e) > 0).length
  const freq = lease.frequency === 'trimestrielle' ? 'trimestriel' : lease.frequency === 'annuelle' ? 'annuel' : 'mensuel'
  const chip = (t: string, tone: 'ok' | 'warn' | 'neutral') => <span className={cn('inline-flex h-7 items-center rounded-full px-2.5 text-[12px] font-semibold', tone === 'ok' ? 'bg-ok-bg text-ok' : tone === 'warn' ? 'bg-warn-bg text-warn' : 'bg-mist text-body')}>{t}</span>
  return (
    <div className="mt-3 flex flex-wrap gap-1.5" data-testid="lease-chips">
      {chip(`Bail ${lease.ref} · ${freq}`, 'neutral')}
      {late ? chip(`${late} échéance${late > 1 ? 's' : ''} en retard`, 'warn') : chip('Locataire à jour', 'ok')}
      {chip(`Dépôt gardé : ${eur(lease.deposit)}`, 'neutral')}
      {owner && chip(`Propriétaire : ${owner.name}${mandate?.rate ? ` · mandat ${String(mandate.rate).replace('.', ',')} %` : ''}`, 'neutral')}
    </div>
  )
}
