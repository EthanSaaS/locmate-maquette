import { motion } from 'motion/react'
import { BellRing, Check, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PERIOD, TODAY, addDays, addMonths } from '../data/seed'
import type { Echeance, Payment } from '../data/types'
import { daysLate, dueOf, lotStatement, paidOf, r2, totalOf } from '../lib/finance'
import { eur, fmtDate, fmtDayMonth, monthLabel } from '../lib/format'
import { useMetrics, useStatementInput } from '../lib/selectors'
import { refundOf } from '../lib/deposits'
import { useDepositsToSettle } from '../ui/Deposit'
import { Spark } from '../ui/charts'
import { useBalances } from './Compta'
import { useControls } from './ComptaHub'
import { useStore } from '../store/store'
import { Avatar, Button, Dialog, Input, Status, cn } from '../ui/kit'

/**
 * Accueil des Finances : qui est en retard et où en est sa relance, la trésorerie du compte mandant
 * à 30 jours, le mois en un coup d'œil (comparé au mois précédent), l'avancement de la clôture,
 * les prochaines échéances et les honoraires. Tout est calculé à partir des données existantes.
 */
export function Essentiel() {
  const nav = useNavigate()
  const input = useStatementInput()
  const m = useMetrics()
  const bal = useBalances()
  const controls = useControls()
  const deposits = useDepositsToSettle()
  const echeances = useStore((s) => s.echeances)
  const tenants = useStore((s) => s.tenants)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const invoices = useStore((s) => s.invoices)
  const relances = useStore((s) => s.relances)
  const rules = useStore((s) => s.relanceRules)
  const lastStatement = useStore((s) => s.lastStatement)
  const [pay, setPay] = useState<Echeance | null>(null)
  const place = (lotId: string) => {
    const l = lots.find((x) => x.id === lotId)
    return l ? `${buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}` : ''
  }
  const tName = (id: string) => {
    const t = tenants.find((x) => x.id === id)
    return t ? `${t.firstName} ${t.lastName}` : ''
  }
  const month = monthLabel(PERIOD).split(' ')[0]
  const prevPeriod = addMonths(`${PERIOD}-01`, -1).slice(0, 7)
  const prevMonth = monthLabel(prevPeriod).split(' ')[0]
  const horizon = addDays(TODAY, 30)

  const cur = echeances.filter((e) => e.period === PERIOD)
  const late = echeances.filter((e) => e.due <= TODAY && dueOf(e) > 0).sort((a, b) => daysLate(b) - daysLate(a))
  const upcoming = echeances.filter((e) => e.due > TODAY && e.due <= addDays(TODAY, 21) && dueOf(e) > 0).sort((a, b) => a.due.localeCompare(b.due))
  const upcomingTotal = upcoming.reduce((a, e) => a + dueOf(e), 0)
  const collected = cur.reduce((a, e) => a + paidOf(e), 0)
  const called = cur.reduce((a, e) => a + totalOf(e), 0)
  const stillDue = cur.reduce((a, e) => a + dueOf(e), 0)
  const declared = cur.reduce((a, e) => a + e.payments.filter((p) => p.confirmed === false).reduce((x, p) => x + p.amount, 0), 0)
  const rate = called ? collected / called : 0
  // Même date le mois précédent : part des loyers déjà encaissée
  const prev = echeances.filter((e) => e.period === prevPeriod)
  const prevCalled = prev.reduce((a, e) => a + totalOf(e), 0)
  const sameDay = addMonths(TODAY, -1)
  const prevRate = prevCalled ? prev.reduce((a, e) => a + e.payments.filter((p) => p.date <= sameDay).reduce((x, p) => x + p.amount, 0), 0) / prevCalled : null

  // Trésorerie du compte mandant à 30 jours (indicatif)
  const rentsIn = r2(echeances.filter((e) => e.due > TODAY && e.due <= horizon).reduce((a, e) => a + dueOf(e), 0))
  const billsOut = r2(invoices.filter((i) => (i.status === 'a_payer' || i.status === 'partiel') && i.funds === 'mandant' && (!i.due || i.due <= horizon)).reduce((a, i) => a + (i.ttc - i.paid), 0))
  const depositsOut = r2(deposits.filter((d) => (d.settlement?.deadline ?? addDays(d.lease.end, 60)) <= horizon).reduce((a, d) => a + (d.settlement ? refundOf(d.settlement) : d.lease.deposit), 0))
  const forecast = r2(bal.total + rentsIn - m.toReverse - billsOut - depositsOut)

  // Honoraires : 6 derniers mois
  const feesTrend = useMemo(() => {
    const occupied = lots.filter((l) => l.tenantId)
    return [-5, -4, -3, -2, -1, 0].map((k) => {
      const per = addMonths(`${PERIOD}-01`, k).slice(0, 7)
      return r2(occupied.reduce((a, l) => a + lotStatement(input, l, per).commission, 0))
    })
  }, [lots, input])
  const fees = feesTrend[5]
  const feesPrev = feesTrend[4]

  // Une ligne par locataire : total dû, retard de l'échéance la plus ancienne, où en est la relance
  const lateTenants = [...new Set(late.map((e) => e.tenantId))]
    .map((id) => {
      const es = late.filter((e) => e.tenantId === id).sort((a, b) => a.due.localeCompare(b.due))
      const days = daysLate(es[0])
      const sent = relances.filter((r) => r.tenantId === id).sort((a, b) => b.level - a.level || b.date.localeCompare(a.date))[0]
      const next = rules.filter((r) => r.enabled && r.level > (sent?.level ?? 0) && days >= r.day).sort((a, b) => b.level - a.level)[0]
      return { id, oldest: es[0], total: es.reduce((a, e) => a + dueOf(e), 0), days, sent, next }
    })
    .sort((a, b) => b.days - a.days)
  const ruleLabel = (level: number) => rules.find((r) => r.level === level)?.label ?? `Relance ${level}`

  const done = controls.checks.filter((c) => c.status === 'valide').length
  const open = controls.checks.filter((c) => c.status !== 'valide')

  return (
    <div className="space-y-6" data-testid="finance-accueil">
      <div className="mt-1 grid items-start gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <section>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-[17px] font-bold">Locataires en retard</h2>
              <button onClick={() => nav('/argent?vue=loyers&sous=impayes')} className="text-[13px] font-semibold text-brand">
                Relances
              </button>
            </div>
            <p className="mt-1 mb-3 text-[13px] text-muted">D’après le relevé du {fmtDayMonth(lastStatement.date)} Un paiement reçu entre deux relevés ? Enregistrez-le.</p>
            <div className="card divide-y divide-[#f1f3f8] overflow-hidden">
              {lateTenants.length === 0 && <div className="py-8 text-center text-[14px] text-muted">Aucun retard. Tout est encaissé.</div>}
              {lateTenants.slice(0, 5).map((r) => {
                const t = tenants.find((x) => x.id === r.id)
                return (
                  <div key={r.id} className="flex items-center gap-3.5 px-5 py-3.5" data-testid="accueil-late">
                    <Avatar name={tName(r.id)} hue={t?.hue} size={40} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[15px] font-semibold">{tName(r.id)}</div>
                      <div className="truncate text-[13px] text-muted">
                        {place(r.oldest.lotId)} · {r.days} j de retard
                      </div>
                      <div className="mt-0.5 truncate text-[12px]" data-testid="late-relance">
                        {r.next ? (
                          <button onClick={() => nav('/argent?vue=loyers&sous=impayes')} className="font-semibold text-warn">
                            {r.next.label} à envoyer
                          </button>
                        ) : r.sent ? (
                          <span className="text-faint">
                            {ruleLabel(r.sent.level)} envoyé{r.sent.level === 3 ? 'e' : ''} le {fmtDayMonth(r.sent.date)}
                          </span>
                        ) : (
                          <span className="text-faint">Pas encore de relance</span>
                        )}
                      </div>
                    </div>
                    <span className="num shrink-0 text-right text-[15px] font-bold">{eur(r.total)}</span>
                    <Button size="sm" onClick={() => setPay(r.oldest)} className="shrink-0">
                      Règlement reçu
                    </Button>
                  </div>
                )
              })}
            </div>
          </section>

          <section data-testid="treasury-30">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-[17px] font-bold">Trésorerie à 30 jours</h2>
              <span className="text-[13px] text-muted">compte mandant · jusqu’au {fmtDayMonth(horizon)}</span>
            </div>
            <div className="card mt-3 p-5">
              {[
                { label: `Solde au relevé du ${fmtDayMonth(lastStatement.date)}`, value: bal.total, strong: true },
                { label: 'Loyers et charges attendus', sub: 'échéances à venir', value: rentsIn, sign: 1, go: '/argent?vue=loyers&sous=echeances' },
                { label: 'Reversements aux propriétaires', sub: `${m.readyVirements} virements prêts`, value: m.toReverse, sign: -1, go: '/argent?vue=proprietaires&sous=reversements' },
                { label: 'Factures fournisseurs à payer', sub: 'payées sur le compte mandant', value: billsOut, sign: -1, go: '/argent?vue=operations' },
                { label: 'Dépôts de garantie à restituer', sub: 'date limite dans les 30 jours', value: depositsOut, sign: -1, go: '/argent?vue=loyers&sous=depots' },
              ].filter((x) => x.strong || x.value > 0).map((x) => (
                <button key={x.label} disabled={!x.go} onClick={() => x.go && nav(x.go)} className={cn('flex w-full items-baseline justify-between gap-3 py-2 text-left text-[14px]', x.go && 'hover:text-electric')}>
                  <span className={cn('min-w-0', x.strong && 'font-semibold')}>
                    {x.label}
                    {x.sub && <span className="ml-1.5 text-[12.5px] text-faint">{x.sub}</span>}
                  </span>
                  <span className={cn('num shrink-0', x.strong ? 'font-bold' : x.sign === 1 ? 'font-semibold text-ok' : 'font-semibold text-body')}>
                    {x.sign === 1 ? '+ ' : x.sign === -1 ? '− ' : ''}
                    {eur(x.value)}
                  </span>
                </button>
              ))}
              <div className="mt-2 flex items-baseline justify-between gap-3 border-t border-line pt-3">
                <span className="text-[14px] font-bold">Solde prévu le {fmtDayMonth(horizon)}</span>
                <span className={cn('num text-[20px] font-extrabold tracking-[-0.02em]', forecast < 0 && 'text-crit')} data-testid="treasury-forecast">
                  {eur(forecast)}
                </span>
              </div>
              <div className="mt-1 text-[12px] text-faint">Prévision indicative, hors impayés et dépenses non encore saisies.</div>
            </div>
          </section>
        </div>

        <section className="min-w-0">
          <h2 className="text-[17px] font-bold">{month[0].toUpperCase() + month.slice(1)} en un coup d’œil</h2>
          <div className="mt-4 flex flex-col gap-3">
            <div className="card p-5" data-testid="month-glance">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[13px] text-muted">Loyers encaissés</span>
                <span className="num text-[13px] font-bold">{Math.round(rate * 100)} %</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
                <motion.div initial={{ width: 0 }} animate={{ width: `${rate * 100}%` }} className="h-full rounded-full bg-brand" />
              </div>
              {prevRate !== null && (
                <div className="mt-1.5 text-[12px] text-faint">
                  {prevMonth} : {Math.round(prevRate * 100)} % à la même date
                  {rate - prevRate <= -0.05 && <span className="ml-1 font-semibold text-warn">· en retard sur le mois dernier</span>}
                </div>
              )}
              <div className="mt-3 text-[13px] text-muted">Reste à encaisser</div>
              <div className="num text-[26px] font-extrabold tracking-[-0.03em]">{eur(stillDue)}</div>
              <div className="text-[12px] text-faint">
                {cur.filter((e) => dueOf(e) > 0).length} échéances ouvertes{declared ? ` · ${eur(declared)} déclarés, en attente de relevé` : ''}
              </div>
            </div>

            <div className="card p-5" data-testid="close-progress">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[15px] font-semibold">Clôture d’{month}</span>
                <span className="num text-[13px] text-muted">
                  {done} / {controls.checks.length}
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
                <div className="h-full rounded-full bg-ok" style={{ width: `${(done / controls.checks.length) * 100}%` }} />
              </div>
              <div className="mt-2 space-y-1">
                {open.length === 0 && <div className="flex items-center gap-2 text-[13px] text-ok"><Check size={14} /> Tous les contrôles sont validés</div>}
                {open.slice(0, 3).map((c) => (
                  <div key={c.key} className="flex items-start gap-2 text-[13px]">
                    <span className={cn('mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full', c.status === 'bloquant' ? 'bg-crit' : 'bg-warn')} />
                    <span className="min-w-0">
                      <span className="text-ink">{c.label}</span>
                      <span className="block truncate text-[12px] text-faint">{c.detail}</span>
                    </span>
                  </div>
                ))}
                {open.length > 3 && <div className="pl-3.5 text-[12px] text-faint">et {open.length - 3} autre{open.length - 3 > 1 ? 's' : ''}</div>}
              </div>
              <button onClick={() => nav('/argent?vue=mois&sous=controles')} className="mt-3 text-[13px] font-semibold text-brand">
                Ouvrir la fin de mois
              </button>
            </div>

            <div className="card p-5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[15px] font-semibold">Prochaines échéances</span>
                <span className="num text-[13px] text-muted">21 jours · {eur(upcomingTotal)}</span>
              </div>
              <div className="mt-1 divide-y divide-line">
                {upcoming.length === 0 && <div className="py-4 text-[13px] text-muted">Aucune échéance dans les trois prochaines semaines.</div>}
                {upcoming.slice(0, 4).map((e) => (
                  <button key={e.id} onClick={() => setPay(e)} title="Enregistrer un règlement" className="flex w-full items-center gap-3 py-2.5 text-left text-[14px] hover:bg-mist/40">
                    <span className="w-14 shrink-0 font-bold text-electric">{fmtDayMonth(e.due)}</span>
                    <span className="min-w-0 flex-1 truncate">
                      {tName(e.tenantId)} <span className="text-muted">· {place(e.lotId)}</span>
                    </span>
                    <span className="num font-bold">{eur(dueOf(e))}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="card flex items-end justify-between gap-4 p-5" data-testid="fees-trend">
              <div>
                <div className="text-[13px] text-muted">Honoraires de gestion · {month}</div>
                <div className="num mt-1 text-[26px] font-extrabold tracking-[-0.03em]">{eur(fees)}</div>
                <div className="mt-0.5 text-[12px] text-faint">
                  {month} en cours, sur les loyers encaissés{feesPrev ? ` · ${prevMonth} : ${eur(feesPrev)}` : ''}
                </div>
              </div>
              <div className="shrink-0 text-right">
                <Spark data={feesTrend} width={110} height={34} />
                <div className="mt-0.5 text-[11px] text-faint">6 derniers mois</div>
              </div>
            </div>
          </div>
        </section>
      </div>

      <PaymentDialog e={pay} label={pay ? `${tName(pay.tenantId)} · ${place(pay.lotId)}` : ''} onClose={() => setPay(null)} />
    </div>
  )
}

/** Enregistrement d'un règlement : montant restant prérempli, mode et date. */
export function PaymentDialog({ e, label, onClose }: { e: Echeance | null; label: string; onClose: () => void }) {
  const record = useStore((s) => s.recordPayment)
  const toast = useStore((s) => s.toast)
  const [amount, setAmount] = useState(0)
  const [mode, setMode] = useState<Payment['mode']>('Virement')
  const [date, setDate] = useState(TODAY)
  const remaining = e ? dueOf(e) : 0
  const [k, setK] = useState('')
  if (e && k !== e.id) {
    setK(e.id)
    setAmount(remaining)
    setDate(TODAY)
  }
  const save = () => {
    if (!e) return
    record(e.id, { amount, date, mode })
    toast({ title: 'Paiement déclaré', description: `${amount >= remaining ? 'Plus aucune relance' : `Reste ${eur(remaining - amount)}`} · sera confirmé au prochain relevé importé`, tone: 'success' })
    onClose()
  }
  return (
    <Dialog open={!!e} onClose={onClose} width={440}>
      {e && (
        <div className="p-6">
          <div className="text-[17px] font-bold">Déclarer un paiement reçu</div>
          <div className="mt-0.5 text-[12px] text-faint">Le paiement reste « déclaré » jusqu’à sa confirmation par un relevé bancaire importé.</div>
          <div className="mt-1 text-[14px] text-muted">
            {label} · échéance du {fmtDate(e.due)} · reste {eur(remaining)}
          </div>
          <div className="mt-5 space-y-3">
            <Input type="number" value={amount || ''} onChange={(x) => setAmount(+x.target.value)} suffix="€" />
            <div className="grid grid-cols-4 gap-2">
              {(['Virement', 'Chèque', 'Espèces', 'Prélèvement'] as const).map((m) => (
                <button key={m} onClick={() => setMode(m)} className={cn('h-10 rounded-xl border px-1 text-[12px] font-semibold', mode === m ? 'border-brand bg-frost text-electric' : 'border-line')}>
                  {m}
                </button>
              ))}
            </div>
            <Input type="date" value={date} onChange={(x) => setDate(x.target.value)} />
          </div>
          {amount > remaining && <div className="mt-2 text-[13px] text-warn">Le montant dépasse le reste dû : le trop-perçu sera à affecter.</div>}
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>
              Annuler
            </Button>
            <Button variant="brand" disabled={amount <= 0} onClick={save}>
              Enregistrer
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  )
}
