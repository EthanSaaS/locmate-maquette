import { motion } from 'motion/react'
import { BellRing, Check, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PERIOD, TODAY, addDays } from '../data/seed'
import type { Echeance, Payment } from '../data/types'
import { daysLate, dueOf, lotStatement, paidOf, statusOf, totalOf } from '../lib/finance'
import { eur, fmtDate, fmtDayMonth, monthLabel } from '../lib/format'
import { useStatementInput } from '../lib/selectors'
import { useStore } from '../store/store'
import { Avatar, Button, Dialog, Input, Status, cn } from '../ui/kit'

/**
 * L'essentiel de l'argent sur une page : ce qui est encaissé, ce qui reste dû,
 * qui est en retard, ce qui arrive, ce qui revient aux propriétaires et aux honoraires.
 * Un règlement s'enregistre en deux gestes ; une relance n'est jamais proposée si rien n'est dû.
 */
export function Essentiel() {
  const nav = useNavigate()
  const input = useStatementInput()
  const echeances = useStore((s) => s.echeances)
  const tenants = useStore((s) => s.tenants)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const owners = useStore((s) => s.owners)
  const [pay, setPay] = useState<Echeance | null>(null)
  const [q, setQ] = useState('')
  const place = (lotId: string) => {
    const l = lots.find((x) => x.id === lotId)
    return l ? `${buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}` : ''
  }
  const tName = (id: string) => {
    const t = tenants.find((x) => x.id === id)
    return t ? `${t.firstName} ${t.lastName}` : ''
  }

  const cur = echeances.filter((e) => e.period === PERIOD)
  const late = echeances.filter((e) => e.due <= TODAY && dueOf(e) > 0).sort((a, b) => daysLate(b) - daysLate(a))
  const upcoming = echeances.filter((e) => e.due > TODAY && e.due <= addDays(TODAY, 21) && dueOf(e) > 0).sort((a, b) => a.due.localeCompare(b.due))
  const collected = cur.reduce((a, e) => a + paidOf(e), 0)
  const called = cur.reduce((a, e) => a + totalOf(e), 0)
  const stillDue = cur.reduce((a, e) => a + dueOf(e), 0)
  const declared = cur.reduce((a, e) => a + e.payments.filter((p) => p.confirmed === false).reduce((x, p) => x + p.amount, 0), 0)
  const lastStatement = useStore((s) => s.lastStatement)

  const perLot = useMemo(
    () =>
      lots
        .filter((l) => l.tenantId)
        .map((l) => ({ l, st: lotStatement(input, l, PERIOD), owner: owners.find((o) => o.id === l.ownerId) }))
        .filter((x) => x.st.called > 0),
    [lots, input, owners],
  )
  const norm = (x: string) => x.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  const rows = perLot.filter((x) => !q || norm(`${place(x.l.id)} ${x.owner?.name} ${tName(x.l.tenantId!)}`).includes(norm(q)))
  const fees = perLot.reduce((a, x) => a + x.st.commission, 0)

  const upcomingTotal = upcoming.reduce((a, e) => a + dueOf(e), 0)
  // Une ligne par locataire : total dû, retard de l'échéance la plus ancienne ; le règlement s'impute sur la plus ancienne
  const lateTenants = [...new Set(late.map((e) => e.tenantId))].map((id) => {
    const es = late.filter((e) => e.tenantId === id).sort((a, b) => a.due.localeCompare(b.due))
    return { id, oldest: es[0], total: es.reduce((a, e) => a + dueOf(e), 0), days: daysLate(es[0]), partial: es.some((e) => statusOf(e) === 'partiel') }
  }).sort((a, b) => b.days - a.days)
  return (
    <div className="space-y-6" data-testid="finance-accueil">
      {/* Deux colonnes : qui est en retard (à gauche), le mois en un coup d'œil (à droite) */}
      <div className="mt-1 grid items-start gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section className="min-w-0">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-[17px] font-bold">Locataires en retard</h2>
            <button onClick={() => nav('/argent?vue=impayes')} className="text-[13px] font-semibold text-brand">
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

        <section className="min-w-0">
          <h2 className="text-[17px] font-bold">Ce mois-ci</h2>
          <div className="mt-4 flex flex-col gap-3">
            <div className="card p-5">
              <div className="text-[13px] text-muted">Reste à encaisser</div>
              <div className="num mt-1 text-[28px] font-extrabold tracking-[-0.03em]">{eur(stillDue)}</div>
              <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-line">
                <motion.div initial={{ width: 0 }} animate={{ width: `${(called ? collected / called : 0) * 100}%` }} className="h-full rounded-full bg-brand" />
              </div>
              <div className="mt-1.5 text-[12px] text-faint">
                {cur.filter((e) => dueOf(e) > 0).length} échéances ouvertes{declared ? ` · ${eur(declared)} déclarés, en attente de relevé` : ''}
              </div>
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
            <div className="card p-5">
              <div className="text-[13px] text-muted">Honoraires de gestion · {monthLabel(PERIOD).split(' ')[0]}</div>
              <div className="num mt-1 text-[28px] font-extrabold tracking-[-0.03em]">{eur(fees)}</div>
              <div className="mt-0.5 text-[12px] text-faint">calculés sur les loyers encaissés</div>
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
