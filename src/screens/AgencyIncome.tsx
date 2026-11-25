import { motion } from 'motion/react'
import { ArrowRight, Check, ChevronRight, Clock, Download, FileText } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { feesHistory } from '../data/extra'
import { AGENCY, PERIOD } from '../data/seed'
import { baseLabels, r2 } from '../lib/finance'
import { eur, fmtDate, fmtDayMonth, monthLabel, pct } from '../lib/format'
import { useMetrics } from '../lib/selectors'
import { useVatReturn } from '../lib/vatReturn'
import { useStore } from '../store/store'
import { Bars } from '../ui/charts'
import { Avatar, Button, Dialog, Pills, Sheet, Status, Symbol, cn } from '../ui/kit'
import { useAgencyRevenue } from './Agence'
import { exportAgencyVat } from './VatCenter'
import { feesRecapHtml } from '../lib/financeDocs'
import { useLotAccounts } from '../lib/lotAccounts'
import { HtmlPrintPreview } from '../ui/LeasePrint'

/**
 * Revenus de l'agence : ce que l'agence gagne, ce qu'il lui reste, et ce qu'elle doit faire ce mois-ci.
 * Une lecture de dirigeant (honoraires de gestion + location + forfaits + travaux), avec le détail
 * par mandat, par bail et par collaborateur toujours à portée de clic.
 */
type Tab = 'gestion' | 'location' | 'travaux' | 'equipe' | 'bareme' | 'historique'

export function AgencyIncome() {
  const r = useAgencyRevenue()
  const vat = useVatReturn()
  const s = useStore()
  const m = useMetrics()
  const [tab, setTab] = useState<Tab>('gestion')
  const [invoice, setInvoice] = useState(false)
  const transfers = s.feeTransfers.filter((f) => f.period === PERIOD)
  const pending = transfers.find((f) => f.status === 'transmis')
  const confirmed = transfers.filter((f) => f.status === 'confirme')
  const remaining = r2(r.gestionTTC - transfers.reduce((a, f) => a + f.amount, 0))
  const vatTotal = r2(vat.agency.collected)
  const sources = [
    { k: 'gestion' as Tab, label: 'Gestion locative', sub: `${m.statements.length} mandats · taux de chaque mandat`, v: r.gestionHT, c: 'bg-gradient-to-r from-electric to-brand' },
    // Tout ce que l'agence facture autour d'un bail : honoraires de location, rédaction, états des lieux, timbres…
    { k: 'location' as Tab, label: 'Location et frais de bail', sub: `${r.newLeases.length} ${r.newLeases.length > 1 ? 'baux' : 'bail'} · honoraires, rédaction, états des lieux, timbres`, v: r2(r.locationHT + r.forfaitsHT), c: 'bg-sky' },
    { k: 'travaux' as Tab, label: 'Suivi de travaux', sub: `${r.works.length} chantier${r.works.length > 1 ? 's' : ''} · ${r.scale.worksRate} % au-delà de ${eur(r.scale.worksThreshold)}`, v: r.worksHT, c: 'bg-[#f5a524]' },
  ]
  const max = Math.max(r.totalHT, 1)
  const [feesOpen, setFeesOpen] = useState(false)
  const [pdf, setPdf] = useState(false)
  const lotAccts = useLotAccounts().all
  const transfer = () => (s.transmitFees(PERIOD, remaining), s.toast({ title: 'Transfert noté', description: `${eur(remaining, true)} · facture HON-2026-10 · confirmé au prochain relevé importé` }))
  const feesDone = !pending && remaining <= 0.01
  const steps: { done: boolean; title: string; sub: string; action?: ReactNode }[] = [
    {
      // Le document du mois : même PDF que « Récapitulatif des honoraires de gestion » des documents comptables
      done: false,
      title: 'Honoraires de gestion du mois',
      sub: `Facture HON-2026-10 · ${eur(r.gestionTTC, true)} TTC · HT, TVA et TTC par lot`,
      action: (
        <Button size="sm" icon={<FileText size={14} />} onClick={() => setPdf(true)} data-testid="fees-pdf">
          PDF
        </Button>
      ),
    },
    {
      // Montant du virement = total de la facture d'honoraires de gestion (détail par propriétaire dans le volet)
      done: feesDone,
      title: 'Virer les honoraires de gestion',
      sub: pending
        ? `${eur(pending.amount, true)} saisis le ${fmtDayMonth(pending.at)} · confirmation au prochain relevé`
        : feesDone
          ? `Confirmé par le relevé du ${fmtDayMonth(confirmed[confirmed.length - 1]?.confirmedAt ?? PERIOD)}`
          : `Facture HON-2026-10 · ${eur(remaining, true)} TTC · ${m.statements.filter((x) => x.st.commission + x.st.fees > 0.004).length} propriétaires`,
      action: (
        <span className="flex items-center gap-3">
          <button onClick={() => setFeesOpen(true)} className="text-[13px] font-semibold text-brand" data-testid="fees-detail">
            Détail
          </button>
          {!pending && !feesDone && (
            <Button size="sm" variant="brand" onClick={transfer} data-testid="fees-transfer">
              J’ai fait le virement
            </Button>
          )}
        </span>
      ),
    },
    { done: false, title: 'Factures de location et frais de bail', sub: `${r.newLeases.length * 2} factures (locataires et bailleurs) · ${eur(r.locationHT + r.forfaitsHT, true)} HT`, action: <Button size="sm" onClick={() => s.toast({ title: 'Factures préparées', description: `${r.newLeases.length * 2} factures de location et frais de bail · simulation` })}>Préparer</Button> },
  ]
  return (
    <div className="space-y-5">
      <div className="grid items-start gap-5 lg:grid-cols-[1.15fr_1fr]">
        <div className="luminous rounded-[28px] border border-white p-6 shadow-[0_20px_50px_-30px_rgba(10,79,224,0.35)]">
          <div className="text-[13px] text-muted">Ce que l’agence a gagné · {monthLabel(PERIOD)}</div>
          <div className="num mt-2 text-[36px] leading-none font-extrabold tracking-[-0.04em]">{eur(r.totalHT, true)}</div>
          <div className="mt-2 text-[13px] text-muted">
            HT · {eur(r.totalHT + vatTotal, true)} TTC, dont <b className="text-ink">{eur(vatTotal, true)} de TVA</b> qui ne vous appartient pas
          </div>
          <div className="mt-5 space-y-3">
            <Bar label="Revenus HT" v={r.totalHT} max={max} tone="brand" />
            <Bar label="Commissions des collaborateurs" v={-r.commissions} max={max} tone="neutral" />
            {r.agencyCostsHT > 0 && <Bar label="Interventions payées par l’agence (HT)" v={-r.agencyCostsHT} max={max} tone="neutral" />}
            <Bar label="Ce qu’il reste à l’agence" v={r.margin} max={max} tone="ok" strong />
          </div>
          <div className="mt-4 text-[12px] text-[#6b7487]">Avant charges de structure (loyer, salaires fixes…), non suivies dans LocMate.</div>
          {/* TVA de l'agence (uniquement sur ses honoraires) : validée et déclarée ici */}
          <VatQuick />
        </div>

        <div className="card p-6">
          <div className="text-[17px] font-bold">À faire ce mois-ci</div>
          <div className="mt-2 divide-y divide-[#f1f3f8]">
            {steps.map((x) => (
              <div key={x.title} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <div className={cn('text-[14px] font-semibold', x.done && 'text-[#0f7a4a]')}>
                    {x.title}
                    {x.done ? ' · fait' : ''}
                  </div>
                  <div className="text-[12.5px] text-muted">{x.sub}</div>
                </div>
                {x.action}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {sources.map((p) => (
          <button key={p.label} onClick={() => setTab(p.k)} className={cn('card p-5 text-left transition hover:shadow-[var(--shadow-lift)]', tab === p.k && 'ring-1 ring-brand')}>
            <div className="flex items-center gap-2 text-[13px] text-muted">
              <span className={cn('h-2 w-2 rounded-full', p.c)} /> {p.label}
            </div>
            <div className="num mt-1 text-[22px] font-extrabold tracking-[-0.025em]">{eur(p.v, true)}</div>
            <div className="truncate text-[12.5px] text-muted">{p.sub}</div>
          </button>
        ))}
      </div>

      <GestionFeesSheet open={feesOpen} onClose={() => setFeesOpen(false)} remaining={remaining} pending={!!pending} done={feesDone} onTransfer={() => (transfer(), setFeesOpen(false))} />

      <div>
        <Pills
          value={tab}
          onChange={setTab}
          items={[
            { value: 'gestion', label: 'Gestion locative' },
            { value: 'location', label: 'Location et frais de bail', count: r.newLeases.length || undefined },
            { value: 'travaux', label: 'Suivi de travaux' },
            { value: 'equipe', label: 'Collaborateurs' },
            { value: 'bareme', label: 'Barème' },
            { value: 'historique', label: '12 mois' },
          ]}
        />
        <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-4">
          {tab === 'gestion' && <GestionTab />}
          {tab === 'location' && <Leases r={r} />}
          {tab === 'travaux' && <Works r={r} />}
          {tab === 'equipe' && <Team r={r} />}
          {tab === 'bareme' && <Scale />}
          {tab === 'historique' && (
            <div className="card p-6">
              <div className="text-[15px] font-bold">Honoraires de gestion · 12 derniers mois (TTC)</div>
              <div className="mt-5">
                <Bars data={[...feesHistory.map((f) => ({ label: f.m, value: f.v })), { label: 'oct.', value: r.gestionTTC }]} height={160} format={(n) => eur(n)} />
              </div>
            </div>
          )}
        </motion.div>
      </div>

      <InvoiceDialog open={invoice} onClose={() => setInvoice(false)} />
      <HtmlPrintPreview html={pdf ? feesRecapHtml(lotAccts, s.agency) : ''} name={`honoraires-${PERIOD}.html`} title={`Honoraires de gestion · ${monthLabel(PERIOD)}`} sub="Facture HON-2026-10 · HT, TVA et TTC par lot" open={pdf} onClose={() => setPdf(false)} />
    </div>
  )
}

function Bar({ label, v, max, tone, strong }: { label: string; v: number; max: number; tone: 'brand' | 'neutral' | 'ok'; strong?: boolean }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className={cn('text-[14px]', strong ? 'font-bold text-ink' : 'text-body')}>{label}</span>
        <span className={cn('num text-[14px]', strong ? 'text-[17px] font-extrabold text-[#0f7a4a]' : 'font-semibold')}>
          {v < 0 ? '−' : ''}
          {eur(Math.abs(v), true)}
        </span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/70">
        <motion.div className={cn('h-full rounded-full', tone === 'brand' ? 'bg-brand' : tone === 'ok' ? 'bg-[#0f7a4a]' : 'bg-[#a3acbd]')} initial={{ width: 0 }} animate={{ width: `${(Math.abs(v) / max) * 100}%` }} transition={{ duration: 0.7 }} />
      </div>
    </div>
  )
}

/**
 * Volet « Honoraires de gestion » : une ligne par propriétaire = le détail de la facture HON du mois.
 * Son total est exactement le montant du virement compte de gestion → compte de l'agence.
 * Un loyer d'un mois précédent reçu ce mois-ci (identifié par le relevé) est mentionné sous le propriétaire.
 */
function GestionFeesSheet({ open, onClose, onTransfer, remaining, pending, done }: { open: boolean; onClose: () => void; onTransfer: () => void; remaining: number; pending: boolean; done: boolean }) {
  const m = useMetrics()
  const r = useAgencyRevenue()
  const mandates = useStore((s) => s.mandates)
  const bankLines = useStore((s) => s.bankLines)
  const echeances = useStore((s) => s.echeances)
  const rows = useMemo(
    () =>
      m.statements
        .filter((x) => x.st.commission + x.st.fees > 0.004)
        .map((x) => {
          const md = mandates.find((d) => d.ownerId === x.owner.id)!
          const late = x.st.lines
            .flatMap((l) => l.late.map((y) => ({ ...y, lotId: l.lot.id })))
            .filter((y) => echeances.some((e) => e.lotId === y.lotId && e.period === y.period && e.payments.some((p) => p.date === y.date && p.bankLineId && bankLines.some((b) => b.id === p.bankLineId && b.status === 'identifie'))))
          return { ...x, md, ttc: r2(x.st.commission + x.st.fees), late }
        })
        .sort((a, b) => b.ttc - a.ttc),
    [m.statements, mandates, bankLines, echeances],
  )
  const short = (p: string) => monthLabel(p).split(' ')[0].toLowerCase()
  return (
    <Sheet
      open={open}
      onClose={onClose}
      width={640}
      title={`Honoraires de gestion · ${monthLabel(PERIOD)}`}
      subtitle={`Facture HON-2026-10 · ${eur(r.gestionTTC, true)} TTC (${eur(r.gestionHT, true)} HT + ${eur(r2(r.gestionTTC - r.gestionHT), true)} TVA)`}
      footer={
        <div className="flex items-center justify-end gap-3">
          {done ? (
            <Status tone="ok">Virement confirmé par le relevé</Status>
          ) : pending ? (
            <Status tone="brand">Virement saisi · confirmation au prochain relevé</Status>
          ) : (
            <Button variant="brand" onClick={onTransfer}>
              J’ai fait le virement · {eur(remaining, true)}
            </Button>
          )}
        </div>
      }
    >
      <div className="-mx-6 text-[13.5px]" data-testid="gestion-fees">
        <div className="grid grid-cols-[1.8fr_1fr_0.5fr_0.9fr] gap-4 border-b border-line px-6 py-2 text-[12px] font-semibold text-muted">
          <span>Propriétaire · mandat</span>
          <span className="text-right">Loyers encaissés</span>
          <span className="text-right">Taux</span>
          <span className="text-right">TTC</span>
        </div>
        {rows.map((x) => (
          <div key={x.owner.id} className="grid grid-cols-[1.8fr_1fr_0.5fr_0.9fr] items-center gap-4 border-b border-line px-6 py-2.5">
            <span className="min-w-0">
              <span className="block truncate font-semibold">{x.owner.name}</span>
              <span className="block truncate text-[12px] text-muted">
                {x.md.ref} · {baseLabels[x.md.base].toLowerCase()}
              </span>
              {x.late.map((y) => (
                <span key={y.date + y.period} className="block text-[12px] font-semibold text-[#9a5a00]" data-testid="fees-late">
                  dont loyer {/^[aeiouyàâéèêh]/i.test(short(y.period)) ? `d’${short(y.period)}` : `de ${short(y.period)}`} reçu le {fmtDayMonth(y.date)}
                </span>
              ))}
            </span>
            <span className="num text-right text-muted">{eur(x.md.base === 'cc_encaisse' ? x.st.collected : x.st.rentCollected)}</span>
            <span className="num text-right">{pct(x.md.rate, x.md.rate % 1 ? 1 : 0)}</span>
            <span className="num text-right font-semibold">{eur(x.ttc, true)}</span>
          </div>
        ))}
        <div className="grid grid-cols-[1.8fr_1fr_0.5fr_0.9fr] items-center gap-4 bg-mist/60 px-6 py-3 font-bold">
          <span>Total de la facture = montant du virement</span>
          <span />
          <span />
          <span className="num text-right">{eur(r.gestionTTC, true)}</span>
        </div>
      </div>
    </Sheet>
  )
}

/** TVA de l'agence dans l'encadré « Ce que l'agence a gagné » : collectée − déductible = nette, valider, déclarer, exporter. */
function VatQuick() {
  const v = useVatReturn()
  const s = useStore()
  const [open, setOpen] = useState(false)
  const status = v.current && !v.changed ? (v.current.status === 'declaree' ? `Déclarée le ${fmtDayMonth(v.current.declaredAt!)}` : `Validée le ${fmtDayMonth(v.current.validatedAt)}`) : v.changed ? 'Montant modifié depuis la validation' : 'À valider'
  return (
    <div className="mt-5 border-t border-white/80 pt-4" data-testid="vat-quick">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[14px] font-bold">TVA de l’agence à déclarer · {eur(v.agency.net, true)}</div>
          <div className="num text-[12.5px] text-muted">
            Collectée {eur(v.agency.collected, true)} − déductible {eur(v.agency.deductible, true)} ·{' '}
            <span className={cn('font-semibold', v.current && !v.changed ? 'text-ok' : 'text-warn')}>{status}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => setOpen(!open)} className="text-[13px] font-semibold text-brand">
            {open ? 'Masquer' : 'Détail'}
          </button>
          <Button size="sm" onClick={() => exportAgencyVat(v)}>
            Export
          </Button>
          {(!v.current || v.changed) && (
            <Button size="sm" variant="brand" onClick={() => (s.validateVat({ period: PERIOD, collected: v.agency.collected, deductible: v.agency.deductible, net: v.agency.net }), s.toast({ title: 'TVA de l’agence validée', description: 'Écriture de liquidation passée · contrôle TVA du rapprochement validé' }))} data-testid="vat-validate">
              Valider
            </Button>
          )}
          {v.current && !v.changed && v.current.status === 'validee' && (
            <Button size="sm" variant="brand" onClick={() => (s.declareVat(PERIOD), s.toast({ title: 'Marquée comme déclarée', description: 'Déclaration et paiement faits auprès de l’administration, hors LocMate' }))}>
              Marquer comme déclarée
            </Button>
          )}
        </div>
      </div>
      {open && (
        <div className="mt-3 text-[13px]">
          {v.agency.collectedSources.map((x) => (
            <div key={x.label} className="flex justify-between border-b border-white/80 py-1.5">
              <span>{x.label}</span>
              <span className="num">{eur(x.vat, true)}</span>
            </div>
          ))}
          {v.agency.deductibleInvoices.map((i) => (
            <div key={i.id} className="flex justify-between border-b border-white/80 py-1.5 text-muted">
              <span>
                Déductible · {i.supplier} {i.number}
              </span>
              <span className="num">− {eur(i.vat, true)}</span>
            </div>
          ))}
          {!v.agency.deductibleInvoices.length && <div className="py-1.5 text-muted">Aucune facture payée par l’agence ce mois-ci : pas de TVA déductible.</div>}
        </div>
      )}
    </div>
  )
}

/**
 * Onglet « Gestion locative » : une ligne par propriétaire (mandat, taux, honoraires TTC),
 * dépliable pour voir le détail par lot. Mêmes montants que la facture HON du mois.
 */
function GestionTab() {
  const m = useMetrics()
  const mandates = useStore((s) => s.mandates)
  const buildings = useStore((s) => s.buildings)
  const bankLines = useStore((s) => s.bankLines)
  const echeances = useStore((s) => s.echeances)
  const [open, setOpen] = useState<string | null>(null)
  const short = (p: string) => monthLabel(p).split(' ')[0].toLowerCase()
  const onStatement = (lotId: string, period: string, date: string) => echeances.some((e) => e.lotId === lotId && e.period === period && e.payments.some((p) => p.date === date && p.bankLineId && bankLines.some((b) => b.id === p.bankLineId && b.status === 'identifie')))
  const rows = useMemo(() => m.statements.filter((x) => x.st.commission + x.st.fees > 0.004).map((x) => ({ ...x, md: mandates.find((d) => d.ownerId === x.owner.id)!, ttc: r2(x.st.commission + x.st.fees) })).sort((a, b) => b.ttc - a.ttc), [m.statements, mandates])
  const cols = 'grid grid-cols-[24px_minmax(0,1.8fr)_1fr_0.5fr_0.9fr] items-center gap-4'
  return (
    <div className="card overflow-hidden" data-testid="gestion-tab">
      <div className={cn(cols, 'border-b border-line px-6 py-3 text-[12px] font-semibold text-[#6b7487]')}>
        <span />
        <span>Propriétaire · mandat</span>
        <span className="text-right">Loyers encaissés</span>
        <span className="text-right">Taux</span>
        <span className="text-right">Honoraires TTC</span>
      </div>
      {rows.map(({ owner, st, md, ttc }) => {
        const on = open === owner.id
        const lateN = st.lines.reduce((a, l) => a + l.late.filter((y) => onStatement(l.lot.id, y.period, y.date)).length, 0)
        return (
          <div key={owner.id} className="border-b border-line last:border-0">
            <button onClick={() => setOpen(on ? null : owner.id)} className={cn(cols, 'w-full px-6 py-3 text-left hover:bg-mist/60')} aria-expanded={on}>
              <ChevronRight size={15} className={cn('text-muted transition', on && 'rotate-90')} />
              <span className="min-w-0">
                <span className="block truncate text-[14.5px] font-semibold">{owner.name}</span>
                <span className="block truncate text-[12px] text-muted">
                  {md.ref} · {st.lines.filter((l) => l.commission > 0.004).length} lot{st.lines.filter((l) => l.commission > 0.004).length > 1 ? 's' : ''}
                  {lateN ? <span className="font-semibold text-[#9a5a00]"> · dont {lateN} loyer{lateN > 1 ? 's' : ''} reçu{lateN > 1 ? 's' : ''} en retard</span> : null}
                </span>
              </span>
              <span className="num text-right text-[14px] text-muted">{eur(md.base === 'cc_encaisse' ? st.collected : st.rentCollected)}</span>
              <span className="num text-right text-[14px]">{pct(md.rate, md.rate % 1 ? 1 : 0)}</span>
              <span className="num text-right text-[14px] font-semibold">{eur(ttc, true)}</span>
            </button>
            {on && (
              <div className="bg-[#fbfcfe] pb-2 text-[13px]" data-testid="gestion-lots">
                <div className="px-6 pt-1 pb-2 pl-[64px] text-[12px] text-muted">{baseLabels[md.base]} · TVA {md.vat} %</div>
                {st.lines
                  .filter((l) => l.commission > 0.004)
                  .map((l) => (
                    <div key={l.lot.id} className={cn(cols, 'px-6 py-1.5')}>
                      <span />
                      <span className="min-w-0 pl-4">
                        <span className="block truncate">
                          {buildings.find((b) => b.id === l.lot.buildingId)?.name} · lot {l.lot.number}
                        </span>
                        {l.late
                          .filter((y) => onStatement(l.lot.id, y.period, y.date))
                          .map((y) => (
                            <span key={y.date + y.period} className="block text-[12px] font-semibold text-[#9a5a00]">
                              dont loyer {/^[aeiouyàâéèêh]/i.test(short(y.period)) ? `d’${short(y.period)}` : `de ${short(y.period)}`} reçu le {fmtDayMonth(y.date)} ({eur(y.amount)})
                            </span>
                          ))}
                      </span>
                      <span className="num text-right text-muted">{eur(md.base === 'cc_encaisse' ? r2(l.rentPart + l.chargesPart) : l.rentPart)}</span>
                      <span />
                      <span className="num text-right">{eur(l.commission, true)}</span>
                    </div>
                  ))}
              </div>
            )}
          </div>
        )
      })}
      <div className="border-t border-line px-6 py-3 text-[12px] text-faint">Taux de chaque mandat sur les loyers encaissés ce mois-ci, y compris un loyer d’un mois précédent reçu ce mois-ci. Total = facture HON du mois.</div>
    </div>
  )
}

type Rev = ReturnType<typeof useAgencyRevenue>
function Leases({ r }: { r: Rev }) {
  return (
    <div className="card overflow-hidden">
      <div className="hidden grid-cols-[1.5fr_1fr_0.8fr_0.8fr_0.8fr] gap-4 border-b border-line px-6 py-3 text-[13px] font-semibold text-faint md:grid">
        <span>Bien · locataire</span>
        <span className="text-right">Honoraires HT</span>
        <span className="text-right">Part locataire</span>
        <span className="text-right">Part bailleur</span>
        <span className="text-right">Frais de bail</span>
      </div>
      {r.newLeases.length === 0 && <div className="px-6 py-5 text-[14px] text-muted">Aucun nouveau bail ce mois-ci.</div>}
      {r.newLeases.map((x) => (
        <div key={x.l.id} className="grid grid-cols-[1fr_auto] items-center gap-4 border-b border-line px-6 py-3 last:border-0 md:grid-cols-[1.5fr_1fr_0.8fr_0.8fr_0.8fr]">
          <span>
            <span className="block text-[14px] font-semibold">{x.place}</span>
            <span className="block text-[12px] text-muted">
              {x.tenant} · {eur(x.l.rent)} / mois · entrée le {fmtDate(x.l.start)}
            </span>
          </span>
          <span className="num text-right text-[15px] font-bold">{eur(x.fee)}</span>
          <span className="num hidden text-right text-[14px] text-muted md:block">{eur(x.tenantPart)}</span>
          <span className="num hidden text-right text-[14px] text-muted md:block">{eur(x.ownerPart)}</span>
          <span className="num hidden text-right text-[14px] text-muted md:block">{eur(x.forfait)}</span>
        </div>
      ))}
    </div>
  )
}
function Works({ r }: { r: Rev }) {
  return (
    <div className="card p-6">
      {r.works.length === 0 && <div className="text-[14px] text-muted">Aucun chantier au-dessus du seuil de {eur(r.scale.worksThreshold)}.</div>}
      {r.works.map((w) => (
        <div key={w.t.id} className="flex items-center justify-between gap-4 border-b border-line py-3 text-[14px] last:border-0">
          <span>
            <span className="block font-semibold">{w.t.title}</span>
            <span className="block text-[13px] text-muted">
              {w.place} · travaux {eur(w.amount)} × {r.scale.worksRate} %
            </span>
          </span>
          <span className="num font-bold">{eur(w.fee)}</span>
        </div>
      ))}
    </div>
  )
}
function Team({ r }: { r: Rev }) {
  return (
    <div className="card p-6">
      {r.team.map((p) => (
        <div key={p.name} className="flex items-center gap-3 border-b border-line py-3 last:border-0">
          <Avatar name={p.name} hue={p.hue} size={38} />
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-semibold">{p.name}</span>
            <span className="block text-[13px] text-muted">
              {p.role} · {p.rate} % {p.label} ({eur(p.base)} HT)
            </span>
          </span>
          <span className="num text-[15px] font-bold">{eur(p.amount, true)}</span>
        </div>
      ))}
      <div className="mt-3">
        <Status tone="neutral">Calcul indicatif, à intégrer à la paie</Status>
      </div>
    </div>
  )
}
function Scale() {
  const sc = useStore((s) => s.agencyScale)
  const set = useStore((s) => s.setAgencyScale)
  const rows: [keyof typeof sc, string, string][] = [
    ['locationRate', 'Honoraires de location', '% du loyer annuel HT'],
    ['tenantShare', 'Part payée par le locataire', '%'],
    ['forfait', 'Rédaction du bail et état des lieux', '€ HT / bail'],
    ['worksRate', 'Suivi de travaux', '% HT du montant'],
    ['worksThreshold', 'Seuil de facturation des travaux', '€'],
    ['negotiatorRate', 'Commission du négociateur', '% des honoraires de location'],
    ['technicalRate', 'Commission du gestionnaire technique', '% du suivi de travaux'],
  ]
  return (
    <div className="card p-6">
      <div className="space-y-3">
        {rows.map(([k, l, suf]) => (
          <div key={k} className="flex items-center justify-between gap-3">
            <span className="text-[14px] text-body">{l}</span>
            <span className="flex items-center gap-2">
              <input type="number" value={sc[k]} onChange={(e) => set({ [k]: +e.target.value })} className="num h-9 w-24 rounded-xl border border-line-strong bg-white px-2.5 text-right text-[14px] font-semibold outline-none focus:border-brand" />
              <span className="w-44 text-[12px] text-muted">{suf}</span>
            </span>
          </div>
        ))}
      </div>
      <p className="mt-4 text-[12px] text-faint">Barème d’exemple, appliqué partout (revenus, TVA, commissions). Les honoraires de gestion suivent le taux de chaque mandat. À adapter à la politique de l’agence et à la réglementation.</p>
    </div>
  )
}

function InvoiceDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const m = useMetrics()
  const r = useAgencyRevenue()
  const toast = useStore((s) => s.toast)
  const rows = [...m.statements].sort((a, b) => b.st.commission - a.st.commission)
  const ht = r.gestionHT
  const ttc = r.gestionTTC
  return (
    <Dialog open={open} onClose={onClose} width={640}>
      <div className="-m-8 bg-mist p-8">
        <div className="rounded-2xl bg-white p-9 text-[13px] text-body shadow-[0_20px_60px_-30px_rgba(10,79,224,0.4)] ring-1 ring-line">
          <div className="-mx-9 -mt-9 mb-8 h-1 rounded-t-[18px] bg-gradient-to-r from-electric to-sky" />
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2.5">
              <Symbol size={30} />
              <div className="text-[12px] leading-tight">
                <div className="font-semibold text-ink">{AGENCY.legal}</div>
                {AGENCY.address}
              </div>
            </div>
            <div className="text-right text-[12px] text-muted">
              Facture HON-2026-10
              <br />
              Émise le {fmtDate('2026-10-20', 'long')}
            </div>
          </div>
          <h2 className="mt-8 text-[22px] font-bold tracking-[-0.02em] text-ink">Honoraires de gestion · {monthLabel(PERIOD)}</h2>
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
              <span className="num">{eur(r2(rows.slice(6).reduce((a, x) => a + x.st.commission + x.st.fees, 0) / 1.2), true)}</span>
            </div>
          </div>
          <div className="mt-4 ml-auto w-64 space-y-1.5">
            <div className="flex justify-between">
              <span className="text-muted">Total HT</span>
              <span className="num">{eur(ht, true)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">TVA 20 %</span>
              <span className="num">{eur(r2(ttc - ht), true)}</span>
            </div>
            <div className="flex justify-between border-t border-ink pt-2 text-[15px] font-bold text-ink">
              <span>Total TTC</span>
              <span className="num">{eur(ttc, true)}</span>
            </div>
          </div>
          <p className="mt-8 text-center text-[10.5px] text-faint">Document de démonstration · données fictives · taux de TVA à valider</p>
        </div>
        <div className="mt-5 flex justify-end gap-3">
          <Button onClick={() => toast({ title: 'Facture téléchargée', description: 'HON-2026-10.pdf · simulation' })} icon={<Download size={16} />}>
            PDF
          </Button>
          <Button variant="brand" onClick={onClose} icon={<ArrowRight size={16} />}>
            Fermer
          </Button>
        </div>
      </div>
    </Dialog>
  )
}
