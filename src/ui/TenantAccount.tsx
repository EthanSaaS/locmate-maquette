/**
 * Compte d'un locataire, ouvert depuis la recherche des Finances : ce qui a été appelé, payé, ce qui reste,
 * le rythme du bail, le dépôt gardé et les relances. Même source que Loyers et la comptabilité.
 */
import { FileText, Send } from 'lucide-react'
import { useState } from 'react'
import { docContext, quittanceHtml } from '../lib/financeDocs'
import { HtmlPrintPreview } from './LeasePrint'
import { useNavigate } from 'react-router-dom'
import { TODAY } from '../data/seed'
import { coverOf, dueOf, monthName, monthsOf, paidOf, paymentGap, rhythmOf, totalOf } from '../lib/finance'
import { eur, fmtDayMonth } from '../lib/format'
import { relanceLevels } from '../lib/status'
import { tenantAccountRows } from '../lib/tenantAccount'
import type { Echeance } from '../data/types'
import { useStore } from '../store/store'
import { TenantStatementButton } from './AccountDocs'
import { Button, Sheet, Status, cn } from './kit'

export function TenantAccountSheet({ tenantId, onClose }: { tenantId: string | null; onClose: () => void }) {
  const s = useStore()
  const nav = useNavigate()
  const [receipt, setReceipt] = useState<string | null>(null)
  if (!tenantId) return <Sheet open={false} onClose={onClose}>{null}</Sheet>
  const t = s.tenants.find((x) => x.id === tenantId)
  if (!t) return null
  const lease = s.leases.find((l) => l.tenantId === t.id && (l.status === 'actif' || l.status === 'preavis'))
  const lot = s.lots.find((l) => l.id === t.lotId)
  const ech = s.echeances.filter((e) => e.tenantId === t.id).sort((a, b) => a.period.localeCompare(b.period))
  const rows = tenantAccountRows(ech, undefined, TODAY)
  const balance = rows.length ? rows[rows.length - 1].balance : 0
  const open = ech.filter((e) => dueOf(e) > 0 && e.due <= TODAY)
  const relances = s.relances.filter((r) => r.tenantId === t.id)
  const last = ech[ech.length - 1]
  const gap = last && paymentGap(last)
  const remind = () => {
    const e = open[0]
    if (!e) return
    s.sendRelance({ tenantId: t.id, level: Math.min(3, e.relanceLevel + 1), date: TODAY, subject: relanceLevels[Math.min(2, e.relanceLevel)].label, amount: dueOf(e), channel: 'E-mail' })
    s.toast({ title: 'Relance envoyée', description: `${t.firstName} ${t.lastName} · ${eur(dueOf(e))}` })
  }
  return (
    <Sheet open onClose={onClose} width={760} title={`Compte locataire · ${t.firstName} ${t.lastName}`} subtitle={lot ? `${s.buildings.find((b) => b.id === lot.buildingId)?.name} · ${lot.number}` : 'Ancien locataire'}>
      <div className="space-y-5" data-testid="tenant-account">
        <div className="grid gap-2 sm:grid-cols-4">
          {[
            ['Solde', balance > 0.01 ? eur(balance) : balance < -0.01 ? `avance ${eur(-balance)}` : 'à jour', open.length ? `${open.length} avis ouvert${open.length > 1 ? 's' : ''}` : 'aucun retard', balance > 0.01 ? 'text-crit' : 'text-ok'],
            ['Dépôt de garantie', lease ? eur(lease.deposit) : '—', 'gardé sur le compte mandant', ''],
            ['Rythme du bail', last ? rhythmOf(last) : '—', last && monthsOf(last) > 1 ? coverOf(last) : 'payable d’avance', ''],
            ['Relances', relances.length ? String(relances.length) : 'Aucune', relances.length ? `dernière le ${fmtDayMonth(relances[relances.length - 1].date)}` : open.length ? 'rappel à envoyer' : '—', relances.length ? 'text-warn' : ''],
          ].map(([k, v, sub, c]) => (
            <div key={k} className="rounded-2xl bg-mist px-4 py-3">
              <div className="text-[12.5px] text-muted">{k}</div>
              <div className={cn('num text-[18px] font-bold', c)}>{v}</div>
              <div className="truncate text-[12px] text-muted">{sub}</div>
            </div>
          ))}
        </div>
        {gap?.kind === 'un_mois' && (
          <div className="rounded-2xl bg-warn-bg px-4 py-3 text-[13.5px]">
            Règlement différent du bail : {gap.monthsPaid} mois réglé sur {monthsOf(last)} pour l’avis {coverOf(last)}. {last.arrangement ? (last.arrangement.kind === 'mensuel_accepte' ? 'Paiement au mois accepté.' : 'Trimestre maintenu, solde à relancer.') : 'À décider dans Loyers du mois.'}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {open.length > 0 && (
            <Button size="sm" variant="brand" icon={<Send size={14} />} onClick={remind}>
              Relancer · {eur(open.reduce((a, e) => a + dueOf(e), 0))}
            </Button>
          )}
          <TenantStatementButton tenantId={t.id} />
          {lot && (
            <Button size="sm" onClick={() => (onClose(), nav(`/biens/${lot.id}?tab=paiements`))}>
              Compte du bien
            </Button>
          )}
          {open.length === 0 && <Status tone="ok">Locataire à jour</Status>}
        </div>
        <Receipts ech={ech} onOpen={setReceipt} />
        <div className="overflow-hidden rounded-2xl border border-line">
          <div className="grid grid-cols-[84px_minmax(0,1fr)_100px_100px_110px] gap-3 bg-mist px-4 py-2.5 text-[11.5px] font-semibold tracking-[0.04em] text-faint uppercase">
            <span>Date</span>
            <span>Mouvement</span>
            <span className="text-right">Appelé</span>
            <span className="text-right">Payé</span>
            <span className="text-right">Solde dû</span>
          </div>
          {rows.slice(-10).map((r, k) => (
            <div key={k} className="grid grid-cols-[84px_minmax(0,1fr)_100px_100px_110px] gap-3 border-t border-line px-4 py-2.5 text-[13px]">
              <span className="text-muted">{fmtDayMonth(r.date)}</span>
              <span className="min-w-0">
                <b className="block truncate">{r.label}</b>
                {r.note && <span className="block truncate text-[12px] text-muted">{r.note}</span>}
              </span>
              <span className="num text-right">{r.debit ? eur(r.debit) : ''}</span>
              <span className="num text-right">{r.credit ? eur(r.credit) : ''}</span>
              <span className={cn('num text-right font-semibold', r.balance > 0.01 && 'text-crit')}>{eur(r.balance)}</span>
            </div>
          ))}
        </div>
        {open.length > 0 && (
          <div data-testid="tenant-open-months">
            <div className="mb-1.5 text-[13px] font-semibold">Loyers restant dus · {open.length}</div>
            <div className="divide-y divide-line border-y border-line">
              {open.map((e) => (
                <div key={e.id} className="flex items-center justify-between gap-3 py-2 text-[13px]">
                  <span>
                    Loyer {/^[aeiouyàâéèêh]/i.test(monthName(e.period)) ? 'd’' : 'de '}{monthName(e.period)}
                    {(e.months ?? 1) > 1 ? ` (avis ${coverOf(e)})` : ''} <span className="text-muted">· échéance du {fmtDayMonth(e.due)}{e.payments.length ? ` · déjà réglé ${eur(e.payments.reduce((a, p) => a + p.amount, 0))}` : ''}</span>
                  </span>
                  <span className="num font-semibold text-crit">{eur(dueOf(e))}</span>
                </div>
              ))}
            </div>
            <div className="mt-1.5 text-[12px] text-muted">Le prochain virement identifié sur le relevé soldera d’abord le loyer le plus ancien.</div>
          </div>
        )}
      </div>
      {(() => {
        const e = ech.find((x) => x.id === receipt)
        const owner = s.owners.find((o) => o.id === lot?.ownerId)
        const where = lot ? `${s.buildings.find((b) => b.id === lot.buildingId)?.name} · ${lot.number}` : ''
        return <HtmlPrintPreview html={e ? quittanceHtml({ tenant: t, ownerName: owner?.name ?? '', where, period: e.period, rent: e.rent, charges: e.charges, vat: e.vat, payments: e.payments, ...quittanceCtx(s, e) }, s.agency) : ''} name={`quittance-${t.lastName.toLowerCase()}-${e?.period ?? ''}.html`} title="Quittance de loyer" sub={e ? `${t.firstName} ${t.lastName} · ${monthName(e.period)}` : ''} open={!!e} onClose={() => setReceipt(null)} />
      })()}
    </Sheet>
  )
}

/** Quittances : une par échéance réglée en totalité, à ouvrir, imprimer ou enregistrer en PDF. */
function Receipts({ ech, onOpen }: { ech: Echeance[]; onOpen: (id: string) => void }) {
  const paid = ech.filter((e) => paidOf(e) >= totalOf(e) - 0.01).sort((a, b) => b.period.localeCompare(a.period))
  if (!paid.length) return null
  return (
    <div data-testid="tenant-receipts">
      <div className="mb-1.5 text-[13px] font-semibold">Quittances · {paid.length}</div>
      <div className="flex flex-wrap gap-1.5">
        {paid.slice(0, 8).map((e) => (
          <button key={e.id} onClick={() => onOpen(e.id)} className="flex h-8 items-center gap-1.5 rounded-full border border-line bg-white px-3 text-[12.5px] font-semibold hover:border-brand">
            <FileText size={13} className="text-brand" /> {monthName(e.period)}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Logement et bail sur la quittance ; le nombre de mois vient de l'échéance (loyer payé au trimestre). */
export function quittanceCtx(s: ReturnType<typeof useStore.getState>, e: Echeance) {
  const l = s.leases.find((x) => x.id === e.leaseId)
  if (!l) return {}
  const c = docContext({ echeances: s.echeances, owners: s.owners, lots: s.lots, buildings: s.buildings }, l)
  return { lease: { ...c.lease, months: e.months ?? 1 }, lot: c.lot }
}
