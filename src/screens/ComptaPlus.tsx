import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronRight, CircleAlert, FileText, Lock, Scale, Send, Sparkles, UploadCloud } from 'lucide-react'
import { useMemo, useState } from 'react'
import { PERIOD, TODAY } from '../data/seed'
import { dueOf, ownerStatement, paidOf, r2 } from '../lib/finance'
import { eur, fmtDate, pct } from '../lib/format'
import { useMetrics, useStatementInput } from '../lib/selectors'
import { useStore } from '../store/store'
import { Avatar, Button, Pills, Sheet, Spinner, Status, cn } from '../ui/kit'
import { useBalances } from './Compta'
import { useLotAccounts } from '../lib/lotAccounts'
import { LotAccountSheet } from '../ui/LotAccount'

// ── Comptes et grand livre ────────────────────────────────────────
export function Comptes() {
  const m = useMetrics()
  const leases = useStore((s) => s.leases)
  const tenants = useStore((s) => s.tenants)
  const echeances = useStore((s) => s.echeances)
  const [kind, setKind] = useState('lots')
  const [open, setOpen] = useState<string | null>(null)
  const [lotOpen, setLotOpen] = useState<string>()
  const accts = useLotAccounts().all
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const debtors = useMemo(
    () =>
      tenants
        .filter((t) => t.lotId)
        .map((t) => ({ t, bal: r2(echeances.filter((e) => e.tenantId === t.id && e.due <= TODAY).reduce((a, e) => a + dueOf(e), 0)) }))
        .filter((x) => x.bal > 0)
        .sort((a, b) => b.bal - a.bal),
    [tenants, echeances],
  )
  const deposits = leases.filter((l) => l.status === 'actif' || l.status === 'preavis')
  const invoices = useStore((s) => s.invoices)
  const suppliers = useMemo(() => {
    const map = new Map<string, number>()
    invoices.filter((i) => i.funds === 'mandant' && i.status !== 'payee').forEach((i) => map.set(i.supplier, (map.get(i.supplier) ?? 0) + i.ttc - i.paid))
    return [...map.entries()].filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1])
  }, [invoices])
  const totals = {
    lots: accts.reduce((a, x) => a + x.available, 0),
    locataires: debtors.reduce((a, d) => a + d.bal, 0),
    depots: deposits.reduce((a, l) => a + l.deposit, 0),
    fournisseurs: suppliers.reduce((a, s) => a + s[1], 0),
  }
  const owner = m.statements.find((s) => s.owner.id === open)
  return (
    <>
      <div className="mb-5 grid gap-3 sm:grid-cols-4">
        {(
          [
            ['lots', 'Comptes de lots', 'disponible', totals.lots],
            ['locataires', 'Locataires', 'débiteurs', totals.locataires],
            ['depots', 'Dépôts de garantie', 'détenus', totals.depots],
            ['fournisseurs', 'Fournisseurs', 'à régler', totals.fournisseurs],
          ] as const
        ).map(([k, l, s, v]) => (
          <button key={k} onClick={() => setKind(k)} className={cn('rounded-2xl border p-4 text-left transition', kind === k ? 'border-navy bg-navy text-white' : 'border-line bg-white hover:border-line-strong')}>
            <div className={cn('text-[13px]', kind === k ? 'text-white/60' : 'text-muted')}>
              {l} · {s}
            </div>
            <div className="num mt-1 text-[17px] font-bold tracking-[-0.02em]">{eur(v)}</div>
          </button>
        ))}
      </div>
      <div className="card overflow-hidden">
        {kind === 'lots' &&
          accts.map((a) => (
            <button key={a.lot.id} onClick={() => setLotOpen(a.lot.id)} className="group flex w-full items-center gap-3 border-b border-line px-6 py-3 text-left last:border-0 hover:bg-mist" data-testid="lot-account-row">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">
                  {a.building?.name} · {a.lot.number}
                </span>
                <span className="block truncate font-mono text-[12px] text-faint">
                  467{a.lot.id.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 9)} · {a.owner?.name}
                  {a.lease ? ` · bail ${a.lease.ref}` : ' · vacant'}
                </span>
              </span>
              <span className={cn('num text-[15px] font-bold', a.available < 0 && 'text-crit')}>{eur(a.available, true)}</span>
              <ChevronRight size={16} className="text-faint group-hover:text-brand" />
            </button>
          ))}
        {kind === 'proprietaires' &&
          m.statements.map(({ owner, st, rev }) => (
            <button key={owner.id} onClick={() => setOpen(owner.id)} className="group flex w-full items-center gap-3 border-b border-line px-6 py-3.5 text-left last:border-0 hover:bg-mist">
              <Avatar name={owner.name} hue={owner.hue} size={34} square={owner.kind === 'societe'} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">{owner.name}</span>
                <span className="block font-mono text-[12px] text-faint">467 {owner.id.toUpperCase()}</span>
              </span>
              <span className="num text-[15px] font-bold">{rev.status === 'vire' || rev.status === 'en_cours' ? eur(0, true) : eur(st.net, true)}</span>
              <span className="w-24 text-right text-[13px] text-muted">{rev.status === 'vire' || rev.status === 'en_cours' ? 'soldé' : 'à reverser'}</span>
              <ChevronRight size={16} className="text-faint group-hover:text-brand" />
            </button>
          ))}
        {kind === 'locataires' &&
          debtors.map(({ t, bal }) => {
            const lot = lots.find((l) => l.id === t.lotId)
            const lease = leases.find((l) => l.id === lot?.leaseId)
            return (
            <div key={t.id} className="flex items-center gap-3 border-b border-line px-6 py-3.5 last:border-0">
              <Avatar name={`${t.firstName} ${t.lastName}`} hue={t.hue} size={34} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">
                  {t.firstName} {t.lastName}
                </span>
                <span className="block font-mono text-[12px] text-faint">
                  411 {t.lastName.toUpperCase()} · {buildings.find((b) => b.id === lot?.buildingId)?.name} {lot?.number}
                  {lease ? ` · bail ${lease.ref}` : ''}
                </span>
              </span>
              <span className="num text-[15px] font-bold text-crit">{eur(bal, true)}</span>
            </div>
            )
          })}
        {kind === 'depots' &&
          deposits.slice(0, 40).map((l) => {
            const t = tenants.find((x) => x.id === l.tenantId)!
            return (
              <div key={l.id} className="flex items-center gap-3 border-b border-line px-6 py-3 last:border-0">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold">
                    {t.firstName} {t.lastName}
                  </span>
                  <span className="block text-[12px] text-faint">
                    Bail {l.ref} · depuis le {fmtDate(l.start)}
                  </span>
                </span>
                <span className="num text-[15px] font-semibold">{eur(l.deposit)}</span>
              </div>
            )
          })}
        {kind === 'fournisseurs' &&
          suppliers.map(([s, v]) => (
            <div key={s} className="flex items-center gap-3 border-b border-line px-6 py-3.5 last:border-0">
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold">{s}</span>
                <span className="block font-mono text-[12px] text-faint">401 {s.split(' ')[0].toUpperCase()}</span>
              </span>
              <span className="num text-[15px] font-bold">{eur(v, true)}</span>
            </div>
          ))}
      </div>
      <LotAccountSheet lotId={lotOpen} onClose={() => setLotOpen(undefined)} />
      <Sheet open={!!owner} onClose={() => setOpen(null)} width={620} title={owner?.owner.name} subtitle="Grand livre · compte 467 · octobre 2026">
        {owner && <Ledger ownerId={owner.owner.id} />}
      </Sheet>
    </>
  )
}

function Ledger({ ownerId }: { ownerId: string }) {
  const input = useStatementInput()
  const buildings = useStore((s) => s.buildings)
  const rev = useStore((s) => s.reversements.find((r) => r.ownerId === ownerId))
  const st = ownerStatement(input, ownerId, PERIOD)
  const rows: { date: string; label: string; debit: number; credit: number }[] = [{ date: '2026-10-01', label: 'Solde au 1er octobre', debit: st.previousBalance < 0 ? -st.previousBalance : 0, credit: st.previousBalance > 0 ? st.previousBalance : 0 }]
  st.lines.forEach((l) => {
    const b = buildings.find((x) => x.id === l.lot.buildingId)!
    if (l.rentPart) rows.push({ date: l.echeance?.payments[0]?.date ?? PERIOD + '-05', label: `Loyer encaissé · ${b.name} ${l.lot.number}`, debit: 0, credit: l.rentPart })
    if (l.commission) rows.push({ date: '2026-10-15', label: `Honoraires de gestion · ${b.name} ${l.lot.number}`, debit: l.commission, credit: 0 })
    l.fees.forEach((f) => rows.push({ date: '2026-10-15', label: `${f.label} · ${l.lot.number}`, debit: f.amount, credit: 0 }))
    l.expenses.forEach((x) => rows.push({ date: x.date, label: `${x.label} · ${x.supplier}`, debit: x.amount, credit: 0 }))
  })
  st.adjustments.forEach((a) => rows.push({ date: '2026-10-15', label: a.label, debit: a.amount < 0 ? -a.amount : 0, credit: a.amount > 0 ? a.amount : 0 }))
  if (rev?.status === 'vire' || rev?.status === 'en_cours') rows.push({ date: '2026-10-20', label: 'Reversement au propriétaire', debit: st.net, credit: 0 })
  rows.sort((a, b) => a.date.localeCompare(b.date))
  let run = 0
  return (
    <div>
      <div className="overflow-hidden rounded-2xl border border-line">
        <div className="grid grid-cols-[70px_1fr_90px_90px_100px] gap-2 bg-mist px-4 py-2.5 text-[12px] font-semibold text-faint">
          <span>Date</span>
          <span>Libellé</span>
          <span className="text-right">Débit</span>
          <span className="text-right">Crédit</span>
          <span className="text-right">Solde</span>
        </div>
        {rows.map((r, i) => {
          run = r2(run + r.credit - r.debit)
          return (
            <div key={i} className="grid grid-cols-[70px_1fr_90px_90px_100px] gap-2 border-t border-line px-4 py-2.5 text-[13px]">
              <span className="num text-muted">{fmtDate(r.date, 'numeric').slice(0, 5)}</span>
              <span className="truncate">{r.label}</span>
              <span className="num text-right">{r.debit ? eur(r.debit, true) : ''}</span>
              <span className="num text-right">{r.credit ? eur(r.credit, true) : ''}</span>
              <span className="num text-right font-semibold">{eur(run, true)}</span>
            </div>
          )
        })}
      </div>
      <p className="mt-4 text-[12px] text-faint">Écritures générées à partir des encaissements, honoraires, factures et reversements. Plan de comptes d’exemple.</p>
    </div>
  )
}

// ── Régularisation annuelle des charges ───────────────────────────
export function Regularisation() {
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const tenants = useStore((s) => s.tenants)
  const post = useStore((s) => s.postMessage)
  const toast = useStore((s) => s.toast)
  // Vue d'ensemble de tous les immeubles d'abord, puis le détail d'un immeuble
  const [b, setB] = useState<string | null>(null)
  const [sent, setSent] = useState<string[]>([])
  const rowsOf = (bid: string) =>
    lots
      .filter((l) => l.buildingId === bid && l.tenantId)
      .map((l) => {
        const prov = l.charges * 12
        const real = Math.round(prov * (0.86 + ((l.seed % 30) / 100)))
        return { l, t: tenants.find((x) => x.id === l.tenantId)!, prov, real, diff: real - prov }
      })
  const all = buildings
    .map((x) => ({ building: x, rows: rowsOf(x.id) }))
    .filter((x) => x.rows.length)
    .map((x) => ({ ...x, prov: x.rows.reduce((a, r) => a + r.prov, 0), real: x.rows.reduce((a, r) => a + r.real, 0), diff: x.rows.reduce((a, r) => a + r.diff, 0), done: x.rows.every((r) => sent.includes(r.l.id)) }))
  const sentCount = all.filter((x) => x.done).length
  if (!b) {
    const tot = all.reduce((a, x) => ({ prov: a.prov + x.prov, real: a.real + x.real, diff: a.diff + x.diff }), { prov: 0, real: 0, diff: 0 })
    return (
      <div data-testid="regul-overview">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-[13px] font-semibold text-body">Exercice 2025 · charges récupérables</div>
            <div className="mt-1 text-[17px] font-bold">Tous les immeubles</div>
            <div className="text-[13px] text-muted">
              {sentCount} sur {all.length} immeubles envoyés · solde global {tot.diff > 0 ? '+' : ''}
              {eur(tot.diff)}
            </div>
          </div>
        </div>
        <div className="card overflow-hidden">
          <div className="grid grid-cols-[1.6fr_1fr_1fr_1fr_150px] gap-4 border-b border-line px-6 py-3 text-[12px] font-semibold text-faint">
            <span>Immeuble</span>
            <span className="text-right">Provisions</span>
            <span className="text-right">Charges réelles</span>
            <span className="text-right">Solde</span>
            <span />
          </div>
          {all.map((x) => (
            <button key={x.building.id} onClick={() => setB(x.building.id)} className="grid w-full grid-cols-[1.6fr_1fr_1fr_1fr_150px] items-center gap-4 border-b border-line px-6 py-3.5 text-left text-[14px] last:border-0 hover:bg-mist/50" data-testid="regul-building">
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-semibold">{x.building.name}</span>
                <span className="block text-[13px] text-muted">
                  {x.rows.length} locataire{x.rows.length > 1 ? 's' : ''} · syndic {x.building.syndic}
                </span>
              </span>
              <span className="num text-right">{eur(x.prov)}</span>
              <span className="num text-right">{eur(x.real)}</span>
              <span className={cn('num text-right font-bold', x.diff > 0 ? 'text-crit' : 'text-ok')}>
                {x.diff > 0 ? '+' : ''}
                {eur(x.diff)}
              </span>
              <span className="flex justify-end">
                <Status tone={x.done ? 'ok' : 'warn'}>{x.done ? 'Décomptes envoyés' : 'À envoyer'}</Status>
              </span>
            </button>
          ))}
          <div className="grid grid-cols-[1.6fr_1fr_1fr_1fr_150px] gap-4 bg-mist/60 px-6 py-3 text-[14px] font-bold">
            <span>Total</span>
            <span className="num text-right">{eur(tot.prov)}</span>
            <span className="num text-right">{eur(tot.real)}</span>
            <span className="num text-right">{eur(tot.diff)}</span>
            <span />
          </div>
        </div>
        <p className="mt-4 text-[13px] text-faint">Ouvrez un immeuble pour vérifier le détail par locataire, puis envoyer ses décomptes. Montants d’exemple.</p>
      </div>
    )
  }
  const rows = rowsOf(b)
  const building = buildings.find((x) => x.id === b)!
  const total = rows.reduce((a, r) => a + r.diff, 0)
  return (
    <>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <button onClick={() => setB(null)} className="text-[13px] font-semibold text-brand" data-testid="regul-back">
            ← Tous les immeubles
          </button>
          <div className="mt-1 text-[13px] font-semibold text-body">Exercice 2025 · charges récupérables</div>
          <select value={b} onChange={(e) => setB(e.target.value)} className="mt-2 h-10 rounded-xl border border-line-strong bg-white px-4 text-[15px] font-semibold outline-none" aria-label="Immeuble">
            {all.map((x) => (
              <option key={x.building.id} value={x.building.id}>
                {x.building.name}
              </option>
            ))}
          </select>
        </div>
        <Button
          variant="brand"
          icon={<Send size={16} />}
          disabled={rows.every((r) => sent.includes(r.l.id))}
          onClick={() => {
            rows.forEach((r) => post(r.t.id, 'locataire', { from: 'agence', type: 'document', text: 'Décompte de charges 2025', date: TODAY, at: 'À l’instant', meta: { doc: `Décompte de charges 2025 · ${r.diff > 0 ? `${eur(r.diff)} à régler` : `${eur(-r.diff)} remboursés`}` } }))
            setSent((x) => [...x, ...rows.map((r) => r.l.id)])
            toast({ title: `${rows.length} décomptes envoyés dans l’application`, description: 'Les soldes sont ajoutés à la prochaine échéance' })
          }}
        >
          Envoyer les décomptes
        </Button>
      </div>
      <div className="card overflow-hidden">
        <div className="grid grid-cols-[1.4fr_1fr_1fr_1fr] gap-4 border-b border-line px-6 py-3 text-[12px] font-semibold text-faint">
          <span>Locataire</span>
          <span className="text-right">Provisions versées</span>
          <span className="text-right">Charges réelles</span>
          <span className="text-right">Solde</span>
        </div>
        {rows.map((r) => (
          <div key={r.l.id} className="grid grid-cols-[1.4fr_1fr_1fr_1fr] items-center gap-4 border-b border-line px-6 py-3.5 text-[14px] last:border-0">
            <span>
              <span className="block font-semibold">
                {r.t.firstName} {r.t.lastName}
              </span>
              <span className="block text-[12px] text-muted">Lot {r.l.number}</span>
            </span>
            <span className="num text-right">{eur(r.prov)}</span>
            <span className="num text-right">{eur(r.real)}</span>
            <span className={cn('num text-right font-bold', r.diff > 0 ? 'text-crit' : 'text-ok')}>
              {r.diff > 0 ? `+${eur(r.diff)} à régler` : `${eur(-r.diff)} à rembourser`}
              {sent.includes(r.l.id) && <Check size={14} className="ml-1.5 inline text-ok" />}
            </span>
          </div>
        ))}
      </div>
      <p className="mt-4 text-[13px] text-faint">
        Charges réelles réparties d’après les tantièmes transmis par le syndic ({building.syndic}). Solde de l’immeuble : {total > 0 ? '+' : ''}
        {eur(total)}. Montants d’exemple.
      </p>
    </>
  )
}

// ── Indexation annuelle des loyers (révision des loyers, distincte de la révision comptable) ──────────────────────────────────
export function Revisions() {
  const leases = useStore((s) => s.leases)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const tenants = useStore((s) => s.tenants)
  const update = useStore((s) => s.updateLease)
  const post = useStore((s) => s.postMessage)
  const toast = useStore((s) => s.toast)
  const [done, setDone] = useState<string[]>([])
  const index = 2.1
  const due = leases.filter((l) => l.status === 'actif' && l.indexation === 'annuelle' && ['11', '12'].includes(l.start.slice(5, 7))).slice(0, 12)
  const apply = (ids: string[]) => {
    ids.forEach((id) => {
      const l = leases.find((x) => x.id === id)!
      const rent = Math.round((l.rent * (1 + index / 100)) / 10) * 10
      update(id, { rent })
      post(l.tenantId, 'locataire', { from: 'agence', text: `Bonjour, conformément à votre bail, votre loyer est révisé à ${eur(rent)} à compter du ${l.start.slice(5, 7) === '11' ? '1er novembre' : '1er décembre'} (indice de référence : +${String(index).replace('.', ',')} %).`, date: TODAY, at: 'À l’instant' })
    })
    setDone((d) => [...d, ...ids])
    toast({ title: `${ids.length} loyers révisés`, description: 'Locataires informés dans l’application, avis d’échéance mis à jour' })
  }
  const pendingIds = due.filter((l) => !done.includes(l.id)).map((l) => l.id)
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div className="text-[15px] text-body">
          <b className="font-semibold text-ink">{due.length} baux</b> arrivent à leur date anniversaire en novembre et décembre. Indice de référence d’exemple : <b className="font-semibold text-ink">+{String(index).replace('.', ',')} %</b>.
        </div>
        {pendingIds.length > 0 && (
          <Button variant="brand" icon={<Check size={16} />} onClick={() => apply(pendingIds)}>
            Appliquer les {pendingIds.length} révisions
          </Button>
        )}
      </div>
      <div className="card overflow-hidden">
        {due.map((l) => {
          const lot = lots.find((x) => x.id === l.lotId)!
          const t = tenants.find((x) => x.id === l.tenantId)!
          const isDone = done.includes(l.id)
          const base = isDone ? Math.round(l.rent / (1 + index / 100) / 10) * 10 : l.rent
          const next = isDone ? l.rent : Math.round((l.rent * (1 + index / 100)) / 10) * 10
          return (
            <div key={l.id} className="flex flex-wrap items-center gap-4 border-b border-line px-6 py-3.5 last:border-0">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">
                  {t.firstName} {t.lastName}
                </span>
                <span className="block truncate text-[13px] text-muted">
                  {buildings.find((b) => b.id === lot.buildingId)?.name} · {lot.number} · anniversaire le {fmtDate(l.start).replace(/ \d{4}$/, '')}
                </span>
              </span>
              <span className="num text-[14px] text-muted">{eur(base)}</span>
              <span className="text-faint">→</span>
              <span className="num w-24 text-[15px] font-bold">{eur(next)}</span>
              {isDone ? <Status tone="ok">Appliquée</Status> : <Button size="sm" onClick={() => apply([l.id])}>Appliquer</Button>}
            </div>
          )
        })}
      </div>
      <p className="mt-4 text-[13px] text-faint">Seuls les baux du secteur libre avec clause de révision sont concernés. L’indice et la formule de révision sont paramétrés par bail et à valider.</p>
    </>
  )
}

export const _x = { paidOf, pct, FileText }
