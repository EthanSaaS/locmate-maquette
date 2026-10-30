import { ArrowRight, BookOpen, FileText, Send } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BEARER_LABEL, FUNDS_LABEL, FUND_CALL_STATUS, FUND_REASON, INVOICE_STATUS } from '../data/accounting'
import { PERIOD, TODAY } from '../data/seed'
import { dueOf } from '../lib/finance'
import { eur, fmtDate, fmtDayMonth, monthLabel } from '../lib/format'
import { grandLivreLotsHtml, lotStatementHtml } from '../lib/financeDocs'
import { JOURNALS } from '../lib/ledger'
import { download } from '../lib/exports'
import { useLotAccounts, type LotAccount } from '../lib/lotAccounts'
import { useStore } from '../store/store'
import { TenantStatementButton } from './AccountDocs'
import { HtmlPrintPreview } from './LeasePrint'
import { Button, Seg, Sheet, Status, cn } from './kit'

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
              { value: 'ecritures' as const, label: 'Écritures' },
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
              <Button size="sm" onClick={() => setPdf('releve')}>
                Relevé du lot (PDF)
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
            <Button icon={<FileText size={15} />} onClick={() => setPdf('releve')}>
              Relevé du lot (PDF)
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
                { value: 'ecritures' as const, label: 'Écritures' },
              ]}
            />
            <div className="flex gap-2">
              <Button size="sm" icon={<FileText size={14} />} onClick={() => setPdf('releve')}>
                Relevé
              </Button>
              <Button size="sm" icon={<BookOpen size={14} />} onClick={() => setPdf('gl')}>
                Grand livre
              </Button>
            </div>
          </div>
          {tab === 'mouvements' && <Moves a={a} />}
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

function Moves({ a, limit }: { a: LotAccount; limit?: number }) {
  const list = limit ? a.moves.slice(0, limit) : a.moves
  return (
    <div className="divide-y divide-line rounded-2xl border border-line bg-white" data-testid="lot-moves">
      {list.length === 0 && <div className="px-4 py-4 text-[13px] text-muted">Aucun mouvement ce mois-ci.</div>}
      {list.map((m, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-2.5">
          <span className={cn('h-2 w-2 shrink-0 rounded-full', KIND_DOT[m.kind])} />
          <span className="w-12 shrink-0 text-[12px] text-faint">{fmtDayMonth(m.date)}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[14px]">{m.label}</span>
            {m.detail && <span className="block truncate text-[12px] text-muted">{m.detail}</span>}
          </span>
          <span className={cn('num shrink-0 text-[14px] font-semibold', m.amount < 0 ? 'text-body' : 'text-ok')}>{m.amount > 0 ? '+' : '−'} {eur(Math.abs(m.amount), true)}</span>
        </div>
      ))}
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
      <div className="mt-2 text-[12px] text-faint">Chaque bail a son propre sous-compte locataire ; les baux précédents restent consultables dans le grand livre du lot.</div>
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

function Entries({ a, onPdf }: { a: LotAccount; onPdf?: () => void }) {
  const [j, setJ] = useState<'tous' | 'VT' | 'BQ' | 'AC' | 'HO'>('tous')
  const all = [...a.entries].sort((x, y) => x.date.localeCompare(y.date) || x.eventId.localeCompare(y.eventId) || y.debit - x.debit)
  const es = all.filter((e) => j === 'tous' || e.j === j)
  const debit = es.reduce((s, e) => s + e.debit, 0)
  const credit = es.reduce((s, e) => s + e.credit, 0)
  const code = `467${a.lot.id.replace(/[^a-z0-9]/gi, '').toUpperCase()}`
  const csv = () =>
    download(
      `ecritures-${a.lot.id}-${PERIOD}.csv`,
      '\ufeff' + ['Date;Journal;Pièce;Libellé;Compte;Intitulé;Débit;Crédit', ...es.map((e) => [e.date, e.j, e.piece, e.label, e.account, e.accountName, e.debit.toFixed(2).replace('.', ','), e.credit.toFixed(2).replace('.', ',')].join(';'))].join('\r\n'),
    )
  return (
    <div data-testid="lot-entries">
      <div className="mb-3 flex flex-wrap gap-2">
        {(
          [
            ['tous', 'Tous les journaux'],
            ['VT', 'Ventes · VT'],
            ['BQ', 'Banque · BQ'],
            ['AC', 'Achats · AC'],
            ['HO', 'Honoraires · HO'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} onClick={() => setJ(k)} className={cn('h-8 rounded-full border px-3 text-[13px] font-semibold', j === k ? 'border-navy bg-navy text-white' : 'border-[#dfe4ee] bg-white text-ink hover:border-line-strong')}>
            {l}
          </button>
        ))}
      </div>
      <div className="overflow-x-auto rounded-xl border border-[#e6eaf2]">
        <table className="w-full min-w-[720px] text-[13px]">
          <thead>
            <tr className="border-b border-[#e6eaf2] bg-[#f6f8fc] text-left text-[12px] font-semibold text-[#6b7487]">
              <th className="px-4 py-2.5">Date</th>
              <th className="px-3 py-2.5">Journal</th>
              <th className="px-3 py-2.5">Pièce</th>
              <th className="px-3 py-2.5">Libellé</th>
              <th className="px-3 py-2.5">Compte</th>
              <th className="px-3 py-2.5 text-right">Débit</th>
              <th className="px-4 py-2.5 text-right">Crédit</th>
            </tr>
          </thead>
          <tbody>
            {es.map((e, i) => {
              const first = i === 0 || es[i - 1].eventId !== e.eventId
              return (
                <tr key={e.id} className={cn(first && i > 0 && 'border-t border-[#eef1f6]')}>
                  <td className="px-4 py-2 whitespace-nowrap text-muted">{first ? fmtDayMonth(e.date) : ''}</td>
                  <td className="px-3 py-2 whitespace-nowrap" title={JOURNALS[e.j]}>
                    {first ? e.j : ''}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-muted">{first ? e.piece : ''}</td>
                  <td className={cn('px-3 py-2', first ? 'text-ink' : 'text-muted')}>{e.label}</td>
                  <td className="px-3 py-2">
                    <span className="block font-semibold">{e.account}</span>
                    <span className="block text-[12px] text-muted">{e.accountName}</span>
                  </td>
                  <td className="num px-3 py-2 text-right">{e.debit ? eur(e.debit, true) : ''}</td>
                  <td className="num px-4 py-2 text-right">{e.credit ? eur(e.credit, true) : ''}</td>
                </tr>
              )
            })}
            <tr className="border-t-2 border-ink font-bold">
              <td colSpan={3} />
              <td className="px-3 py-2.5">Total de la période</td>
              <td className="px-3 py-2.5">{Math.abs(debit - credit) < 0.01 ? 'équilibré' : 'écart'}</td>
              <td className="num px-3 py-2.5 text-right">{eur(debit, true)}</td>
              <td className="num px-4 py-2.5 text-right">{eur(credit, true)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-[#f6f8fc] px-4 py-3 text-[13px]">
        <span className="min-w-0 flex-1">
          Solde du compte <b>{code}</b> du lot : <b className={a.ledgerBalance >= 0 ? 'text-[#0f7a4a]' : 'text-[#b42318]'}>{eur(Math.abs(a.ledgerBalance), true)} {a.ledgerBalance >= 0 ? 'créditeur' : 'débiteur'}</b> · créances appelées comprises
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
