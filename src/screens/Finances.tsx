import { ed } from '../lib/edition'
import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, Check, CheckCircle2, ChevronDown, ChevronRight, Circle, FileText, Send } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PERIOD, TODAY } from '../data/seed'
import type { Owner } from '../data/types'
import { dueOf, paidOf, statusOf, totalOf, type OwnerStatement, monthName } from '../lib/finance'
import { capitalize, eur, fmtDate, fmtDayMonth, monthLabel, pct } from '../lib/format'
import { useMetrics } from '../lib/selectors'
import { transferOrderHtml } from '../lib/financeDocs'
import { echeanceStatusMeta, revStatusMeta } from '../lib/status'
import { HtmlPrintPreview } from '../ui/LeasePrint'
import { useStore } from '../store/store'
import { Avatar, Bar, Button, Count, Dialog, Input, Pills, Sheet, Spinner, Status, cn } from '../ui/kit'
import { Page } from '../ui/Shell'
import { RelanceSheet } from './sheets'

export default function Finances() {
  const [params, setParams] = useSearchParams()
  const vue = params.get('vue') === 'reversements' ? 'reversements' : 'loyers'
  return (
    <Page>
      <div className="mb-10">
        <Pills value={vue} onChange={(v) => setParams(v === 'loyers' ? {} : { vue: v }, { replace: true })} items={[{ value: 'loyers', label: 'Loyers' }, { value: 'reversements', label: 'Reversements' }]} />
      </div>
      <motion.div key={vue} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
        {vue === 'loyers' ? <Loyers /> : <Reversements />}
      </motion.div>
    </Page>
  )
}

// ── Loyers ────────────────────────────────────────────────────────
function Loyers() {
  const m = useMetrics()
  const echeances = useStore((s) => s.echeances)
  const tenants = useStore((s) => s.tenants)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const [relance, setRelance] = useState<string | null>(null)
  const [pay, setPay] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const month = monthLabel(PERIOD).split(' ')[0]
  const place = (lotId: string) => {
    const l = lots.find((x) => x.id === lotId)!
    return `${buildings.find((b) => b.id === l.buildingId)!.name} · ${l.number}`
  }

  const late = useMemo(() => {
    const ids = [...new Set(echeances.filter((e) => e.due <= TODAY && statusOf(e) === 'retard').map((e) => e.tenantId))]
    return ids.map((id) => {
      const es = echeances.filter((e) => e.tenantId === id && e.due <= TODAY && dueOf(e) > 0)
      return { t: tenants.find((x) => x.id === id)!, total: es.reduce((a, e) => a + dueOf(e), 0), n: es.length }
    }).sort((a, b) => b.total - a.total)
  }, [echeances, tenants])
  const partial = m.cur.filter((e) => statusOf(e) === 'partiel')
  const rows = [...m.cur].sort((a, b) => ({ retard: 0, partiel: 1, a_venir: 2, paye: 3 })[statusOf(a)] - ({ retard: 0, partiel: 1, a_venir: 2, paye: 3 })[statusOf(b)])

  return (
    <>
      <h1 className="text-[32px] leading-[1.1] font-extrabold tracking-[-0.035em]">
        {capitalize(month)} : {pct(m.collectionRate * 100, 0)} des loyers encaissés.
      </h1>
      <p className="mt-3 text-[15px] text-muted">
        <Count value={m.collected} format={(n) => eur(n)} className="font-semibold text-ink" /> reçus sur {eur(m.called)}. {late.length} locataires en retard, {partial.length} paiements partiels.
      </p>
      <Bar value={m.collectionRate * 100} className="mt-6 h-2.5" />

      {late.length > 0 && (
        <>
          <h2 className="mt-12 mb-4 text-[17px] font-bold">En retard</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {late.map(({ t, total, n }) => (
              <motion.div layout key={t.id} className="card flex flex-col p-5">
                <div className="flex items-center gap-3">
                  <Avatar name={`${t.firstName} ${t.lastName}`} hue={t.hue} size={38} />
                  <div className="min-w-0">
                    <div className="truncate text-[15px] font-semibold">
                      {t.firstName} {t.lastName}
                    </div>
                    <div className="truncate text-[13px] text-muted">{place(t.lotId!)}</div>
                  </div>
                </div>
                <div className="num mt-5 text-[24px] font-bold tracking-[-0.02em] text-crit">{eur(total)}</div>
                <div className="text-[13px] text-muted">{n > 1 ? `${n} échéances impayées` : '1 échéance impayée'}</div>
                <Button variant="brand" size="sm" className="mt-5" icon={<Send size={14} />} onClick={() => setRelance(t.id)}>
                  Relancer
                </Button>
              </motion.div>
            ))}
          </div>
        </>
      )}

      {partial.length > 0 && (
        <>
          <h2 className="mt-12 mb-4 text-[17px] font-bold">Paiements partiels</h2>
          <div className="card divide-y divide-line">
            {partial.map((e) => {
              const t = tenants.find((x) => x.id === e.tenantId)!
              return (
                <div key={e.id} className="flex flex-wrap items-center gap-4 px-6 py-4">
                  <Avatar name={`${t.firstName} ${t.lastName}`} hue={t.hue} size={34} />
                  <div className="min-w-0 flex-1">
                    <div className="text-[15px] font-semibold">
                      {t.firstName} {t.lastName}
                    </div>
                    <div className="text-[13px] text-muted">
                      {place(e.lotId)} · {eur(paidOf(e))} reçus sur {eur(totalOf(e))}
                    </div>
                  </div>
                  <span className="num text-[15px] font-bold text-warn">{eur(dueOf(e))} restants</span>
                  <Button size="sm" onClick={() => setPay(e.id)}>
                    Encaisser le solde
                  </Button>
                </div>
              )
            })}
          </div>
        </>
      )}

      <h2 className="mt-12 mb-4 text-[17px] font-bold">Tous les loyers de {month}</h2>
      <div className="card overflow-hidden">
        {rows.slice(0, all ? undefined : 8).map((e) => {
          const t = tenants.find((x) => x.id === e.tenantId)!
          const s = statusOf(e)
          return (
            <div key={e.id} className="grid grid-cols-[1fr_auto] items-center gap-4 border-b border-line px-6 py-3.5 last:border-0 md:grid-cols-[1.3fr_1.3fr_0.6fr_0.7fr]">
              <span className="truncate text-[15px] font-medium">
                {t.firstName} {t.lastName}
              </span>
              <span className="hidden truncate text-[14px] text-muted md:block">{place(e.lotId)}</span>
              <span className="num hidden text-right text-[15px] font-semibold md:block">{eur(totalOf(e))}</span>
              <span className="md:justify-self-end">
                <Status tone={echeanceStatusMeta[s].tone}>{s === 'paye' ? `Payé le ${fmtDayMonth(e.payments[e.payments.length - 1].date)}` : echeanceStatusMeta[s].label}</Status>
              </span>
            </div>
          )
        })}
        {!all && (
          <button onClick={() => setAll(true)} className="w-full py-4 text-[14px] font-semibold text-brand hover:bg-frost/40">
            Afficher les {rows.length} loyers
          </button>
        )}
      </div>

      <RelanceSheet tenantId={relance} onClose={() => setRelance(null)} />
      <PayDialog echeanceId={pay} onClose={() => setPay(null)} />
    </>
  )
}

function PayDialog({ echeanceId, onClose }: { echeanceId: string | null; onClose: () => void }) {
  const e = useStore((s) => s.echeances.find((x) => x.id === echeanceId))
  const t = useStore((s) => s.tenants.find((x) => x.id === e?.tenantId))
  const record = useStore((s) => s.recordPayment)
  const toast = useStore((s) => s.toast)
  const [amount, setAmount] = useState(0)
  useEffect(() => {
    if (e) setAmount(dueOf(e))
  }, [echeanceId])
  return (
    <Dialog open={!!e} onClose={onClose}>
      {e && t && (
        <>
          <h2 className="text-[22px] font-bold tracking-[-0.02em]">Encaisser un règlement</h2>
          <p className="mt-1.5 text-[14px] text-muted">
            {t.firstName} {t.lastName} · reste dû {eur(dueOf(e), true)}
          </p>
          <div className="mt-6">
            <Input type="number" value={amount} onChange={(ev) => setAmount(+ev.target.value)} suffix="€" autoFocus />
          </div>
          <p className="mt-3 text-[13px] text-muted">{amount >= dueOf(e) ? 'L’échéance sera soldée et la quittance envoyée automatiquement.' : `Il restera ${eur(dueOf(e) - amount, true)} à encaisser.`}</p>
          <Button
            variant="brand"
            size="lg"
            className="mt-6 w-full"
            onClick={() => {
              record(e.id, { amount, date: TODAY, mode: 'Virement' })
              toast({ title: `${eur(amount, true)} encaissés`, description: amount >= dueOf(e) ? 'Quittance envoyée au locataire' : 'Paiement partiel enregistré' })
              onClose()
            }}
          >
            Enregistrer
          </Button>
        </>
      )}
    </Dialog>
  )
}

// ── Reversements ──────────────────────────────────────────────────
export function Reversements({ tabs, onReleves }: { tabs?: ReactNode; onReleves?: () => void }) {
  const m = useMetrics()
  const approve = useStore((s) => s.approveReversements)
  const orders = useStore((s) => s.transferOrders)
  const pendingOrder = orders.find((o) => o.status === 'genere')
  const toast = useStore((s) => s.toast)
  const [open, setOpen] = useState<string | null>(null)
  const [batch, setBatch] = useState(false)
  const [off, setOff] = useState<string[]>([])
  // Approuvés, pas encore dans un ordre de virements : l'ordre se génère d'abord, la transmission à la banque vient ensuite
  const ready = m.statements.filter((s) => s.rev.status === 'pret' && !s.rev.orderId)
  const total = ready.reduce((a, s) => a + s.st.net, 0)
  const row = m.statements.find((s) => s.owner.id === open)
  const order = { a_verifier: 0, bloque: 1, rejete: 2, pret: 3, en_cours: 4, vire: 5, annule: 6 }
  const list = [...m.statements].sort((a, b) => order[a.rev.status] - order[b.rev.status] || b.st.net - a.st.net)
  // Seuls les propriétaires dont le loyer a été encaissé par l'agence (net positif) se valident ; les autres attendent le loyer
  const toCheck = m.statements.filter((s) => s.rev.status === 'a_verifier' && s.st.net > 0.004)
  const picked = toCheck.filter((x) => !off.includes(x.owner.id))
  const pickedTotal = picked.reduce((a, x) => a + x.st.net, 0)
  const step = (st: string) => ({ a_verifier: 0, bloque: 0, rejete: 0, pret: 1, en_cours: 2, vire: 3, annule: -1 })[st] ?? 0
  const STEP_LABEL: Record<string, string> = { a_verifier: 'Calculé', pret: 'Approuvé · à mettre en ordre', en_cours: 'Transmis à la banque', vire: 'Confirmé par relevé', bloque: 'Bloqué · à vérifier', rejete: 'Rejeté', annule: 'Annulé' }
  const mask = (iban: string) => `${iban.slice(0, 4)} •••• ${iban.replace(/\s/g, '').slice(-4)}`
  const grid = 'md:grid-cols-[28px_minmax(0,1.8fr)_60px_110px_110px_110px_minmax(0,1.3fr)]'

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        {tabs}
        <div className="flex flex-wrap gap-2">
          {onReleves && <Button onClick={onReleves}>Aperçu des relevés</Button>}
          {pendingOrder && (
            <Button variant="brand" onClick={() => setBatch(true)} data-testid="order-pending">
              Ordre {pendingOrder.number} · à transmettre à la banque
            </Button>
          )}
          {!pendingOrder && toCheck.length > 0 && ready.length > 0 && <Button onClick={() => setBatch(true)}>Générer l’ordre de virements · {ready.length}</Button>}
          {toCheck.length > 0 ? (
            <Button variant="brand" disabled={!picked.length} onClick={() => (approve(picked.map((x) => x.owner.id)), setOff([]), toast({ title: `${picked.length} reversements approuvés`, description: 'Prêts à être saisis dans votre banque' }))} data-testid="approve-all">
              Valider les {picked.length} reversements · {eur(pickedTotal)}
            </Button>
          ) : (
            !pendingOrder &&
            ready.length > 0 && (
              <Button variant="brand" onClick={() => setBatch(true)}>
                Générer l’ordre de virements · {eur(total)}
              </Button>
            )
          )}
        </div>
      </div>

      <div className="card overflow-hidden" data-testid="reversements">
        <div className={cn('hidden gap-4 border-b border-[#eef1f6] px-6 py-3 text-[12px] font-semibold text-[#6b7487] md:grid', grid)}>
          <span />
          <span>Propriétaire</span>
          <span className="text-right">Biens</span>
          <span className="text-right">Encaissé</span>
          <span className="text-right">Honoraires</span>
          <span className="text-right">À reverser</span>
          <span>Étape</span>
        </div>
        {list.map(({ owner, st, rev }) => {
          const can = rev.status === 'a_verifier' && st.net > 0.004
          const on = can && !off.includes(owner.id)
          const k = step(rev.status)
          const bad = rev.status === 'bloque' || rev.status === 'rejete'
          return (
            <div key={owner.id} onClick={() => setOpen(owner.id)} className={cn('grid cursor-pointer grid-cols-[28px_1fr_auto] items-center gap-4 border-b border-[#f1f3f8] px-6 py-3.5 last:border-0 hover:bg-frost/40', grid)}>
              <span onClick={(e) => e.stopPropagation()}>
                {can ? <input type="checkbox" checked={on} onChange={() => setOff(on ? [...off, owner.id] : off.filter((x) => x !== owner.id))} className="h-4 w-4 accent-[#1f6bff]" aria-label={`Valider ${owner.name}`} /> : <span className="block h-4 w-4 rounded border border-[#dfe4ee] bg-[#f6f8fc]" />}
              </span>
              <span className="flex min-w-0 items-center gap-3">
                <Avatar name={owner.name} hue={owner.hue} size={36} square={owner.kind === 'societe'} />
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-semibold">{owner.name}</span>
                  <span className="block truncate text-[12.5px] text-muted">{mask(owner.iban)}</span>
                  {st.lines.flatMap((l) => l.late).map((x) => (
                    <span key={`${x.period}-${x.date}`} className="num block truncate text-[12.5px] font-semibold text-[#9a5a00]">
                      dont loyer de {monthName(x.period).split(' ')[0]} reçu le {fmtDayMonth(x.date)} · {eur(x.amount)}
                    </span>
                  ))}
                </span>
              </span>
              <span className="num hidden text-right text-[14px] md:block">{st.lines.length}</span>
              <span className="num hidden text-right text-[14px] md:block">{eur(st.collected)}</span>
              <span className="num hidden text-right text-[14px] text-muted md:block">{eur(st.commission)}</span>
              <span className="num text-right text-[15px] font-bold">{eur(st.net)}</span>
              <span className="hidden items-center gap-2.5 md:flex" aria-label={`Étape ${k + 1} sur 4`}>
                <span className="flex gap-1">
                  {[0, 1, 2, 3].map((i) => (
                    <span key={i} className={cn('h-2 w-2 rounded-full', bad ? (i === 0 ? 'bg-[#b42318]' : 'bg-[#e6eaf2]') : i <= k ? (k === 3 ? 'bg-[#0f7a4a]' : 'bg-brand') : 'bg-[#e6eaf2]')} />
                  ))}
                </span>
                <span className="min-w-0">
                  <span className={cn('block truncate text-[13px]', bad ? 'text-[#b42318]' : 'text-body')}>{rev.status === 'a_verifier' && st.net <= 0.004 ? 'Loyer non encaissé' : rev.status === 'pret' && rev.orderId ? 'Ordre généré · à transmettre' : STEP_LABEL[rev.status]}</span>
                  {rev.feeInvoiceAt && <span className="block truncate text-[12px] text-muted">{rev.orderId ? `Ordre ${rev.orderId} · ` : ''}facture d’honoraires créée le {fmtDayMonth(rev.feeInvoiceAt)}</span>}
                </span>
              </span>
            </div>
          )
        })}
      </div>
      <TransferOrders />
      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-[12px] text-[#6b7487]">
        <span>Étapes : calculé · approuvé · transmis à la banque · confirmé par relevé</span>
        <span>Chaque propriétaire est reversé quand ses loyers sont reçus ; sa facture d’honoraires se crée à ce moment-là. Les relevés de gestion se font au début du mois suivant.</span>
        <span>LocMate n’exécute aucun virement.</span>
      </div>

      <OwnerSheet
        owner={row?.owner}
        st={row?.st}
        status={row?.rev.status}
        onClose={() => setOpen(null)}
        onValidate={() => {
          if (!row) return
          approve([row.owner.id])
          toast({ title: 'Reversement approuvé', description: 'Prêt à être saisi dans votre banque' })
        }}
      />
      <BatchDialog open={batch} onClose={() => setBatch(false)} rows={ready.map((x) => ({ id: x.owner.id, name: x.owner.name, iban: x.owner.iban, amount: x.st.net }))} total={total} period={PERIOD} />
    </>
  )
}

/** Les ordres de virements déjà envoyés à la banque : un par envoi, plusieurs possibles sur plusieurs jours. */
function TransferOrders() {
  const orders = useStore((s) => s.transferOrders)
  const transmitOrder = useStore((s) => s.transmitTransferOrder)
  const cancelOrder = useStore((s) => s.cancelTransferOrder)
  const toast = useStore((s) => s.toast)
  const agency = useStore((s) => s.agency)
  const [open, setOpen] = useState<string | null>(null)
  const cur = orders.find((o) => o.id === open)
  if (!orders.length) return null
  return (
    <div className="mt-5" data-testid="transfer-orders">
      <h3 className="text-[14px] font-bold">Ordres de virements</h3>
      <div className="card mt-2 divide-y divide-line overflow-hidden text-[13.5px]">
        {[...orders].reverse().map((o) => (
          <div key={o.id} className="flex items-center gap-4 px-5 py-3">
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{o.number}</span>
              <span className="block text-[12.5px] text-muted">
                le {fmtDayMonth(o.date)} · {o.rows.length} virement{o.rows.length > 1 ? 's' : ''} · {o.status === 'genere' ? <span className="font-semibold text-[#9a5a00]">à transmettre à la banque</span> : `transmis le ${fmtDayMonth(o.transmittedAt ?? o.date)}`}
              </span>
            </span>
            <span className="num font-semibold">{eur(o.total, true)}</span>
            <Button size="sm" icon={<FileText size={14} />} onClick={() => setOpen(o.id)}>
              PDF
            </Button>
            {o.status === 'genere' && (
              <>
                <Button size="sm" variant="brand" onClick={() => (transmitOrder(o.id), toast({ title: `${o.rows.length} virements transmis à la banque`, description: `Ordre ${o.number} · confirmés par le prochain relevé importé` }))}>
                  Transmis à la banque
                </Button>
                <Button size="sm" variant="ghost" onClick={() => cancelOrder(o.id)}>
                  Annuler
                </Button>
              </>
            )}
          </div>
        ))}
      </div>
      {cur && <HtmlPrintPreview html={transferOrderHtml(cur.rows, agency, { number: cur.number, date: cur.date, period: cur.period })} name={`ordre-virements-${cur.number}.html`} title={`Ordre de virements ${cur.number}`} sub={`${cur.rows.length} virement${cur.rows.length > 1 ? 's' : ''} · ${eur(cur.total, true)}`} open onClose={() => setOpen(null)} />}
    </div>
  )
}

function OwnerSheet({ owner, st, status, onClose, onValidate }: { owner?: Owner; st?: OwnerStatement; status?: string; onClose: () => void; onValidate: () => void }) {
  const buildings = useStore((s) => s.buildings)
  const mandate = useStore((s) => s.mandates.find((m) => m.ownerId === owner?.id))
  const [openLot, setOpenLot] = useState<string | null>(null)
  const prev = useStore((s) => s.reversements.find((r) => r.ownerId === owner?.id))
  const lots = useStore((s) => s.lots)
  const lotLabel = (id: string) => {
    const l = lots.find((x) => x.id === id)
    return l ? `${buildings.find((b) => b.id === l.buildingId)?.name ?? ''} · ${l.number}` : ''
  }
  return (
    <Sheet open={!!owner} onClose={onClose} width={560} title={owner?.name} subtitle={mandate ? `Mandat ${mandate.ref} · honoraires ${pct(mandate.rate, mandate.rate % 1 ? 1 : 0)} TTC` : ''}>
      {owner && st && mandate && (
        <div className="space-y-7">
          <div className="luminous rounded-2xl border border-line p-6">
            <div className="text-[14px] font-medium text-muted">À verser le {mandate.reversementDay} octobre</div>
            <div className="num mt-1 text-[38px] font-bold tracking-[-0.035em] text-ink">{eur(st.net, true)}</div>
            <div className="mt-1 font-mono text-[12px] text-faint">{owner.iban}</div>
          </div>
          {status === 'a_verifier' && (
            <div className="rounded-2xl bg-warn-bg p-4 text-[14px]" data-testid="previous-balance">
              <div className="flex items-start gap-3 text-warn">
                <AlertTriangle size={17} className="mt-0.5 shrink-0" />
                <div className="flex-1 font-semibold">
                  {st.previousBalance < 0 ? `Solde débiteur de ${eur(-st.previousBalance, true)} reporté de septembre : il est déduit de ce reversement.` : `Solde créditeur de ${eur(st.previousBalance, true)} reporté de septembre : il est ajouté à ce reversement.`}
                </div>
              </div>
              {(prev?.previousDetail ?? []).map((d) => (
                <div key={d.label} className="mt-3 ml-7 border-l-2 border-[#e8a33a] pl-3 text-body">
                  <div className="flex items-baseline justify-between gap-3">
                    <b className="min-w-0">{d.label}</b>
                    <span className={cn('num shrink-0 font-semibold', d.amount < 0 ? 'text-crit' : 'text-ok')}>{d.amount < 0 ? '−' : '+'} {eur(Math.abs(d.amount), true)}</span>
                  </div>
                  <div className="text-[13px] text-muted">
                    {fmtDayMonth(d.date)}
                    {d.lotId ? ` · ${lotLabel(d.lotId)}` : ''} · {d.why}
                  </div>
                </div>
              ))}
              {!prev?.previousDetail?.length && <div className="mt-2 ml-7 text-[13px] text-muted">Détail non disponible : ouvrez le relevé de gestion de septembre.</div>}
              <div className="mt-3 ml-7 flex flex-wrap items-center gap-3">
                <Button size="sm" variant="brand" onClick={onValidate}>
                  Approuver avec ce report · {eur(st.net, true)}
                </Button>
                <span className="text-[12.5px] text-muted">Rien n’est viré par LocMate : vous saisissez ensuite le virement dans votre banque.</span>
              </div>
            </div>
          )}
          {status === 'bloque' && <div className="rounded-2xl bg-crit-bg p-4 text-[14px] text-crit">IBAN modifié récemment : confirmation du propriétaire requise avant tout virement.</div>}

          <div className="space-y-3 text-[15px]">
            <L k="Loyers encaissés" v={eur(st.rentCollected, true)} />
            {st.lines.flatMap((l) => l.late.map((x) => ({ l, x }))).map(({ l, x }) => (
              <div key={`${l.lot.id}-${x.date}`} className="rounded-xl border-l-4 border-[#e8a33a] bg-[#fffaf0] px-3 py-2 text-[13px]">
                <b className="text-[#9a5a00]">Dont loyer de {monthName(x.period)} reçu en retard le {fmtDayMonth(x.date)}</b> · {eur(x.amount, true)} TTC
                <div className="text-muted">Lu sur le relevé, lettré sur l’échéance de {monthName(x.period).split(' ')[0]}, reversé avec ce mois-ci.</div>
              </div>
            ))}
            <L k="Honoraires de gestion" v={`− ${eur(st.commission, true)}`} />
            {st.fees + st.expenses > 0 && <L k={ed('Frais et interventions', 'Frais et travaux')} v={`− ${eur(st.fees + st.expenses, true)}`} />}
            {st.previousBalance !== 0 && <L k={`Solde reporté de septembre${prev?.previousDetail?.length === 1 ? ` · ${prev.previousDetail[0].label.split(' · ')[0]}` : ''}`} v={eur(st.previousBalance, true)} />}
            {st.adjustments.map((a) => (
              <L key={a.label} k={a.label} v={eur(a.amount, true)} />
            ))}
            <div className="flex justify-between border-t border-line pt-3 font-bold">
              <span>Net à verser</span>
              <span className="num text-brand">{eur(st.net, true)}</span>
            </div>
          </div>

          <div>
            <div className="mb-3 text-[13px] font-semibold text-body">Détail par bien</div>
            <div className="card divide-y divide-line">
              {st.lines.map((l) => {
                const b = buildings.find((x) => x.id === l.lot.buildingId)!
                const on = openLot === l.lot.id
                return (
                  <div key={l.lot.id}>
                    <button onClick={() => setOpenLot(on ? null : l.lot.id)} className="flex w-full items-center gap-3 px-5 py-3.5 text-left">
                      <span className="flex-1 text-[15px] font-medium">
                        {b.name} · {l.lot.number}
                      </span>
                      <span className="num text-[15px] font-semibold">{eur(l.net, true)}</span>
                      <ChevronDown size={16} className={cn('text-faint transition-transform', on && 'rotate-180')} />
                    </button>
                    <AnimatePresence>
                      {on && (
                        <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
                          <div className="space-y-1.5 bg-mist px-5 py-4 text-[13px]">
                            {l.called === 0 ? (
                              <div className="text-muted">Pas de loyer ce mois-ci.</div>
                            ) : (
                              <>
                                <L k={`Encaissé (part loyer)`} v={eur(l.rentPart, true)} small />
                                <L k={`${eur(l.base, true)} × ${pct(l.rate, 2)}`} v={`− ${eur(l.commission, true)}`} small />
                                {l.fees.map((f) => (
                                  <L key={f.label} k={f.label} v={`− ${eur(f.amount, true)}`} small />
                                ))}
                                {l.expenses.map((x) => (
                                  <L key={x.id} k={`${x.label} · ${x.supplier}`} v={`− ${eur(x.amount, true)}`} small />
                                ))}
                                {l.collected < l.called && <div className="pt-1 text-warn">Loyer pas encore entièrement payé : seul l’encaissé est reversé.</div>}
                              </>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )
              })}
            </div>
          </div>
          <p className="text-[13px] text-faint">Charges ({eur(st.chargesKept)}) et dépôts de garantie ({eur(st.depositsHeld)}) restent sur leurs comptes propres et ne sont pas reversés. Règles de calcul d’exemple, à valider par un expert-comptable.</p>
        </div>
      )}
    </Sheet>
  )
}

function L({ k, v, small }: { k: string; v: string; small?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className={small ? 'text-muted' : 'text-body'}>{k}</span>
      <span className={cn('num shrink-0', small ? 'text-ink' : 'font-semibold text-ink')}>{v}</span>
    </div>
  )
}

function BatchDialog({ open, onClose, rows, total, period }: { open: boolean; onClose: () => void; rows: { id: string; name: string; iban: string; amount: number }[]; total: number; period: string }) {
  const toast = useStore((s) => s.toast)
  const agency = useStore((s) => s.agency)
  const orders = useStore((s) => s.transferOrders)
  const generate = useStore((s) => s.generateTransferOrder)
  const transmitOrder = useStore((s) => s.transmitTransferOrder)
  const cancelOrder = useStore((s) => s.cancelTransferOrder)
  const pending = orders.find((o) => o.status === 'genere')
  const [doneId, setDoneId] = useState<string | null>(null)
  const [pdf, setPdf] = useState(false)
  useEffect(() => {
    if (open) setDoneId(null)
  }, [open])
  const finished = doneId ? orders.find((o) => o.id === doneId) : undefined
  const shown = finished ?? pending
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(rows.map((r) => `${r.name};${r.iban};${r.amount.toFixed(2).replace('.', ',')};Reversement octobre 2026`).join('\n'))
      toast({ title: 'Liste copiée', description: 'Bénéficiaire, IBAN, montant, libellé' })
    } catch {
      toast({ title: 'Copie impossible ici', tone: 'warning' })
    }
  }
  const pdfBtn = shown && (
    <Button size="sm" variant="brand" icon={<FileText size={14} />} onClick={() => setPdf(true)} data-testid="order-pdf">
      Ordre de virements {shown.number} · PDF
    </Button>
  )
  return (
    <Dialog open={open} onClose={onClose} width={560}>
      {finished ? (
        <>
          <h2 className="text-[22px] font-bold tracking-[-0.02em]">Virements transmis à la banque</h2>
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-5 space-y-3 text-[14px] text-body">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={18} className="text-brand" /> {finished.rows.length} reversements au statut « Transmis à la banque » · ordre {finished.number}
            </div>
            <div className="flex items-center gap-2">
              <Circle size={18} className="text-faint" /> Confirmation automatique quand les débits apparaîtront sur votre prochain relevé importé
            </div>
          </motion.div>
          <div className="mt-6 flex justify-end">
            <Button onClick={onClose}>Fermer</Button>
          </div>
        </>
      ) : pending ? (
        <>
          <h2 className="text-[22px] font-bold tracking-[-0.02em]">Ordre de virements {pending.number}</h2>
          <p className="mt-1.5 text-[14px] text-muted">Document généré. Faites-le signer par un responsable et remettez-le à la banque, puis cliquez sur « Transmis à la banque ». Cela ne concerne que les {pending.rows.length} virements de cet ordre.</p>
          <div className="luminous mt-5 rounded-2xl border border-line p-5">
            <div className="text-[13px] text-muted">Montant de l’ordre</div>
            <div className="num mt-1 text-[28px] font-bold tracking-[-0.03em]">{eur(pending.total, true)}</div>
          </div>
          <div className="mt-4 max-h-[200px] overflow-y-auto rounded-2xl border border-line">
            {pending.rows.map((r) => (
              <div key={r.ownerId} className="flex items-center gap-3 border-b border-line px-4 py-2.5 text-[13px] last:border-0">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{r.name}</span>
                  <span className="block font-mono text-[12px] text-faint">{r.iban}</span>
                </span>
                <span className="num font-semibold">{eur(r.amount, true)}</span>
              </div>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              {pdfBtn}
              <Button size="sm" variant="ghost" onClick={() => cancelOrder(pending.id)}>
                Annuler l’ordre
              </Button>
            </div>
            <Button variant="brand" icon={<Check size={16} />} onClick={() => (transmitOrder(pending.id), setDoneId(pending.id))} data-testid="order-transmit">
              Transmis à la banque
            </Button>
          </div>
        </>
      ) : (
        <>
          <h2 className="text-[22px] font-bold tracking-[-0.02em]">Générer l’ordre de virements</h2>
          <p className="mt-1.5 text-[14px] text-muted">{rows.length} reversements approuvés, pas encore dans un ordre. LocMate n’exécute aucun virement : l’ordre est le document à signer et à remettre à votre banque (compte mandant).</p>
          <div className="luminous mt-5 rounded-2xl border border-line p-5">
            <div className="text-[13px] text-muted">Montant total</div>
            <div className="num mt-1 text-[28px] font-bold tracking-[-0.03em]">{eur(total, true)}</div>
          </div>
          <div className="mt-4 max-h-[220px] overflow-y-auto rounded-2xl border border-line">
            {rows.map((r) => (
              <div key={r.id} className="flex items-center gap-3 border-b border-line px-4 py-2.5 text-[13px] last:border-0">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{r.name}</span>
                  <span className="block font-mono text-[12px] text-faint">{r.iban}</span>
                </span>
                <span className="num font-semibold">{eur(r.amount, true)}</span>
              </div>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={copy}>
              Copier la liste
            </Button>
            <Button variant="brand" icon={<FileText size={16} />} disabled={!rows.length} onClick={() => generate(rows.map((r) => r.id))} data-testid="order-generate">
              Générer l’ordre de virements
            </Button>
          </div>
          <p className="mt-3 text-[12px] text-faint">Fichier SEPA à déposer en banque : évolution prévue, non disponible dans cette version.</p>
        </>
      )}
      {shown && <HtmlPrintPreview html={pdf ? transferOrderHtml(shown.rows, agency, { number: shown.number, date: shown.date, period }) : ''} name={`ordre-virements-${shown.number}.html`} title={`Ordre de virements ${shown.number}`} sub={`${shown.rows.length} virement${shown.rows.length > 1 ? 's' : ''} · ${eur(shown.total, true)}`} open={pdf} onClose={() => setPdf(false)} />}
    </Dialog>
  )
}
