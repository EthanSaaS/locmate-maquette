/**
 * Dépôts de garantie : le décompte de restitution (fin de bail) et le registre des dépôts détenus.
 * Les retenues sont proposées (loyers dus, dégradations de l'état des lieux de sortie) puis chiffrées et validées par l'agent.
 * LocMate n'exécute aucun virement : la restitution est saisie par l'agence dans sa banque, puis confirmée par le relevé.
 */
import { Check, FileText, Plus, Send, Trash2, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { TODAY } from '../data/seed'
import { anomalies } from '../data/edl'
import { depositDeadline, proposeDeductions, refundOf, totalDeductions, SOURCE_LABEL, STATUS_LABEL, type DepositDeduction, type DepositSettlement } from '../lib/deposits'
import { depositSettlementHtml } from '../lib/financeDocs'
import { dueOf } from '../lib/finance'
import { eur, fmtDate } from '../lib/format'
import { useMe, useStore } from '../store/store'
import { Button, Dialog, Input, Status, cn } from './kit'
import { HtmlPrintPreview } from './LeasePrint'

/** Baux terminés dont le dépôt n'est pas encore restitué (avec ou sans décompte). */
export function useDepositsToSettle() {
  const leases = useStore((s) => s.leases)
  const settlements = useStore((s) => s.depositSettlements)
  return useMemo(
    () =>
      leases
        .filter((l) => l.status === 'termine' && l.deposit > 0)
        .map((l) => ({ lease: l, settlement: settlements.find((d) => d.leaseId === l.id) }))
        .filter((x) => x.settlement?.status !== 'restitue')
        .sort((a, b) => (a.settlement?.deadline ?? a.lease.end).localeCompare(b.settlement?.deadline ?? b.lease.end)),
    [leases, settlements],
  )
}

export function DepositDialog({ leaseId, open, onClose }: { leaseId: string | null; open: boolean; onClose: () => void }) {
  return <Dialog open={open && !!leaseId} onClose={onClose} width={600}>{leaseId && <DepositBody key={leaseId} leaseId={leaseId} onClose={onClose} />}</Dialog>
}

function DepositBody({ leaseId, onClose }: { leaseId: string; onClose: () => void }) {
  const s = useStore()
  const me = useMe()
  const lease = s.leases.find((l) => l.id === leaseId)!
  const tenant = s.tenants.find((t) => t.id === lease.tenantId)
  const lot = s.lots.find((l) => l.id === lease.lotId)
  const b = s.buildings.find((x) => x.id === lot?.buildingId)
  const where = `${b?.name ?? ''} · ${lot?.number ?? ''}`
  const existing = s.depositSettlements.find((d) => d.leaseId === leaseId)
  const exit = s.edls.filter((e) => e.lotId === lease.lotId && e.kind === 'sortie' && e.status === 'signe' && e.tenantId === lease.tenantId).at(-1)
  const initial = (): DepositSettlement => {
    if (existing) return existing
    const unpaid = s.echeances.filter((e) => e.tenantId === lease.tenantId && e.lotId === lease.lotId && e.due <= TODAY).reduce((a, e) => a + Math.max(0, dueOf(e)), 0)
    const dl = depositDeadline(lease.end, lease.regime, !!lease.contract)
    return {
      id: `dg-${lease.id}`,
      leaseId: lease.id,
      lotId: lease.lotId,
      tenantId: lease.tenantId,
      ownerId: lease.ownerId || lot?.ownerId || '',
      held: lease.deposit,
      departure: lease.end,
      deadline: dl.deadline,
      deadlineBasis: dl.basis,
      deductions: proposeDeductions({ unpaid, anomalies: exit ? anomalies(exit).map((a) => ({ room: a.room.name, item: a.item.label })) : [] }),
      status: 'brouillon',
      history: [{ date: TODAY, by: me.name, label: 'Décompte préparé' }],
    }
  }
  const [d, setD] = useState<DepositSettlement>(initial)
  const [print, setPrint] = useState(false)
  const locked = d.status !== 'brouillon'
  const refund = refundOf(d)
  const late = d.status !== 'restitue' && d.deadline < TODAY
  const setDed = (id: string, patch: Partial<DepositDeduction>) => setD((x) => ({ ...x, deductions: x.deductions.map((y) => (y.id === id ? { ...y, ...patch } : y)) }))
  const unpriced = d.deductions.filter((x) => x.source === 'edl' && !x.amount).length
  const save = () => (s.saveDepositSettlement(d), s.toast({ title: 'Décompte enregistré', description: 'Brouillon · rien n’est envoyé' }))
  const send = () => {
    s.saveDepositSettlement({ ...d, deductions: d.deductions.filter((x) => x.amount > 0 || x.source !== 'edl') })
    s.sendDepositSettlement(d.id)
    s.toast({ title: 'Décompte envoyé', description: 'Au locataire dans son application et au propriétaire' })
    onClose()
  }
  return (
    <div data-testid="deposit-dialog">
      <HtmlPrintPreview html={print ? depositSettlementHtml(d, tenant, where, s.agency) : ''} name={`depot-${lease.id}.html`} title="Décompte du dépôt de garantie" sub={where} open={print} onClose={() => setPrint(false)} />
      <div className="flex items-center gap-2 text-[13px] font-semibold text-brand">
        <Wallet size={15} /> Dépôt de garantie
      </div>
      <h2 className="mt-1 text-[22px] font-bold tracking-[-0.02em]">{tenant ? `${tenant.firstName} ${tenant.lastName}` : 'Ancien locataire'}</h2>
      <p className="mt-0.5 text-[13.5px] text-muted">
        {where} · départ le {fmtDate(d.departure)}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-[12.5px]">
        <Status tone={late ? 'crit' : STATUS_LABEL[d.status].tone}>{late ? 'Délai de restitution dépassé' : STATUS_LABEL[d.status].label}</Status>
        <span className="text-muted">
          À restituer au plus tard le <b className="text-ink">{fmtDate(d.deadline)}</b> · {d.deadlineBasis}
        </span>
      </div>

      <div className="mt-5 overflow-hidden rounded-2xl border border-line">
        <div className="flex items-center justify-between bg-mist px-4 py-3 text-[14px] font-semibold">
          <span>Dépôt versé à l’entrée</span>
          <span className="num">{eur(d.held, true)}</span>
        </div>
        {d.deductions.length === 0 && <div className="px-4 py-3 text-[13px] text-muted">Aucune retenue : {exit ? 'l’état des lieux de sortie ne relève pas de dégradation' : 'pas d’état des lieux de sortie signé dans LocMate'}, aucun loyer dû.</div>}
        {d.deductions.map((x) => (
          <div key={x.id} className="flex items-center gap-2 border-t border-line px-4 py-2.5" data-testid="deposit-deduction">
            <span className="min-w-0 flex-1">
              {locked || x.source !== 'autre' ? <span className="block truncate text-[13.5px] font-medium">{x.label}</span> : <Input value={x.label} onChange={(e) => setDed(x.id, { label: e.target.value })} className="h-9 text-[13px]" aria-label="Libellé de la retenue" />}
              <span className="block text-[11.5px] text-muted">{SOURCE_LABEL[x.source]}</span>
            </span>
            <div className="w-[130px]">
              <Input type="number" value={x.amount || ''} disabled={locked} onChange={(e) => setDed(x.id, { amount: +e.target.value })} placeholder={x.source === 'edl' ? 'À chiffrer' : '0'} suffix="€" aria-label={`Montant ${x.label}`} className="h-9 text-[13.5px]" />
            </div>
            {!locked && (
              <button onClick={() => setD((y) => ({ ...y, deductions: y.deductions.filter((z) => z.id !== x.id) }))} className="text-faint hover:text-crit" aria-label="Retirer la retenue">
                <Trash2 size={14} />
              </button>
            )}
          </div>
        ))}
        {!locked && (
          <div className="flex flex-wrap gap-1.5 border-t border-line px-4 py-2.5">
            {(['charges', 'autre'] as const).map((k) => (
              <button key={k} onClick={() => setD((y) => ({ ...y, deductions: [...y.deductions, { id: `${k}${Date.now()}`, label: k === 'charges' ? 'Régularisation des charges' : 'Autre retenue', amount: 0, source: k }] }))} className="flex h-8 items-center gap-1 rounded-full border border-line px-3 text-[12.5px] font-semibold text-body hover:border-brand">
                <Plus size={12} /> {k === 'charges' ? 'Régularisation des charges' : 'Autre retenue'}
              </button>
            ))}
          </div>
        )}
        <div className="flex items-center justify-between border-t border-line px-4 py-2.5 text-[13px] text-muted">
          <span>Total des retenues</span>
          <span className="num">− {eur(totalDeductions(d), true)}</span>
        </div>
        <div className={cn('flex items-center justify-between px-4 py-3 text-[15px] font-bold', refund >= 0 ? 'bg-ok-bg/60' : 'bg-crit-bg')} data-testid="deposit-refund">
          <span>{refund >= 0 ? 'À restituer au locataire' : 'Reste dû par le locataire'}</span>
          <span className="num">{eur(Math.abs(refund), true)}</span>
        </div>
      </div>
      {unpriced > 0 && !locked && <p className="mt-2 text-[12.5px] text-warn">{unpriced} dégradation{unpriced > 1 ? 's' : ''} de l’état des lieux de sortie à chiffrer (devis ou facture), ou à retirer si rien n’est retenu.</p>}
      <p className="mt-2 text-[11.5px] text-faint">Les retenues pour dégradations comparent l’état des lieux de sortie à celui d’entrée. Règles de retenue et délai à valider juridiquement.</p>

      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button variant="ghost" icon={<FileText size={15} />} onClick={() => (d.status === 'brouillon' && s.saveDepositSettlement(d), setPrint(true))}>
          Aperçu du décompte
        </Button>
        {d.status === 'brouillon' && (
          <>
            <Button onClick={save}>Enregistrer</Button>
            <Button variant="brand" icon={<Send size={15} />} disabled={unpriced > 0} onClick={send}>
              Envoyer au locataire
            </Button>
          </>
        )}
        {d.status === 'envoye' && refund > 0 && (
          <Button variant="brand" icon={<Check size={15} />} onClick={() => (s.markDepositRefunded(d.id, TODAY), s.toast({ title: 'Restitution enregistrée', description: 'Virement saisi dans votre banque · confirmé au prochain relevé' }), onClose())}>
            J’ai fait le virement de restitution
          </Button>
        )}
      </div>
      {d.status === 'envoye' && refund > 0 && <p className="mt-2 text-right text-[11.5px] text-faint">LocMate n’exécute aucun virement : faites-le depuis votre banque, puis confirmez ici.</p>}
    </div>
  )
}

/** Finances › Loyers › Dépôts de garantie : à restituer, puis registre des dépôts détenus. */
export function DepositsView() {
  const leases = useStore((s) => s.leases)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const tenants = useStore((s) => s.tenants)
  const settled = useStore((s) => s.depositSettlements.filter((d) => d.status === 'restitue').length)
  const todo = useDepositsToSettle()
  const [open, setOpen] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const place = (lotId: string) => {
    const l = lots.find((x) => x.id === lotId)
    return l ? `${buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}` : ''
  }
  const tName = (id: string) => ((t) => (t ? `${t.firstName} ${t.lastName}` : ''))(tenants.find((t) => t.id === id))
  const held = leases.filter((l) => (l.status === 'actif' || l.status === 'preavis') && l.deposit > 0).sort((a, b) => b.deposit - a.deposit)
  const heldTotal = held.reduce((a, l) => a + l.deposit, 0) + todo.reduce((a, x) => a + x.lease.deposit, 0)
  return (
    <div className="space-y-5" data-testid="deposits-view">
      <div className="grid gap-3 sm:grid-cols-3">
        <Kpi label="Dépôts détenus" value={eur(heldTotal)} sub={`${held.length + todo.length} dépôts · compris dans le compte mandant`} />
        <Kpi label="À restituer" value={eur(todo.reduce((a, x) => a + (x.settlement ? Math.max(0, refundOf(x.settlement)) : x.lease.deposit), 0))} sub={`${todo.length} fin${todo.length > 1 ? 's' : ''} de bail`} alert={todo.some((x) => (x.settlement?.deadline ?? '9') < TODAY)} />
        <Kpi label="Restitués" value={String(settled)} sub="depuis le début de l’année" />
      </div>
      <section className="card p-6">
        <h2 className="text-[17px] font-bold">À restituer</h2>
        <p className="text-[13px] text-muted">Après chaque départ : retenues vérifiées, décompte envoyé au locataire, puis restitution.</p>
        <div className="mt-3 divide-y divide-line">
          {todo.length === 0 && <div className="py-6 text-center text-[14px] text-muted">Aucun dépôt à restituer.</div>}
          {todo.map(({ lease, settlement }) => {
            const deadline = settlement?.deadline ?? depositDeadline(lease.end, lease.regime, !!lease.contract).deadline
            const late = deadline < TODAY
            return (
              <button key={lease.id} onClick={() => setOpen(lease.id)} className="flex w-full flex-wrap items-center gap-3 py-3 text-left hover:bg-mist/50" data-testid="deposit-row">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14.5px] font-semibold">{tName(lease.tenantId)}</span>
                  <span className="block truncate text-[12.5px] text-muted">
                    {place(lease.lotId)} · départ le {fmtDate(lease.end)} · avant le {fmtDate(deadline)}
                  </span>
                </span>
                <Status tone={late ? 'crit' : settlement ? STATUS_LABEL[settlement.status].tone : 'warn'}>{late ? 'Délai dépassé' : settlement ? STATUS_LABEL[settlement.status].label : 'Décompte à préparer'}</Status>
                <span className="num w-28 text-right text-[15px] font-bold">{eur(settlement ? Math.max(0, refundOf(settlement)) : lease.deposit)}</span>
              </button>
            )
          })}
        </div>
      </section>
      <section className="card p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-bold">Registre des dépôts détenus</h2>
            <p className="text-[13px] text-muted">Un dépôt par bail en cours, conservé pour le compte du locataire : il n’entre jamais dans les reversements.</p>
          </div>
        </div>
        <div className="mt-3 divide-y divide-line text-[13.5px]">
          {(all ? held : held.slice(0, 8)).map((l) => (
            <div key={l.id} className="flex items-center gap-3 py-2">
              <span className="min-w-0 flex-1 truncate">
                {place(l.lotId)} <span className="text-muted">· {tName(l.tenantId)} · depuis le {fmtDate(l.start)}</span>
              </span>
              <span className="num font-semibold">{eur(l.deposit)}</span>
            </div>
          ))}
        </div>
        {held.length > 8 && (
          <button onClick={() => setAll(!all)} className="mt-2 text-[13px] font-semibold text-brand">
            {all ? 'Réduire' : `Voir les ${held.length} dépôts`}
          </button>
        )}
      </section>
      <DepositDialog leaseId={open} open={!!open} onClose={() => setOpen(null)} />
    </div>
  )
}

function Kpi({ label, value, sub, alert }: { label: string; value: string; sub: string; alert?: boolean }) {
  return (
    <div className="card p-5">
      <div className="text-[13px] text-muted">{label}</div>
      <div className={cn('num mt-1 text-[22px] font-bold tracking-[-0.025em]', alert && 'text-crit')}>{value}</div>
      <div className="mt-0.5 text-[12.5px] text-muted">{sub}</div>
    </div>
  )
}
