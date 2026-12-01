import { ed } from '../lib/edition'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronRight, CircleAlert, FileText, Lock, Scale, Send, Sparkles, UploadCloud } from 'lucide-react'
import { useMemo, useState } from 'react'
import { PERIOD, TODAY } from '../data/seed'
import { dueOf, ownerStatement, paidOf, r2 } from '../lib/finance'
import { fmtDayMonth, eur, fmtDate, pct } from '../lib/format'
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
                  Suivi locataire (échéances, hors écritures) · {buildings.find((b) => b.id === lot?.buildingId)?.name} {lot?.number}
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
      <p className="mt-4 text-[12px] text-faint">Écritures générées à partir des encaissements, honoraires, factures et reversements. Journaux BQ et OD en gestion · plan des comptes revu avec le cabinet le 26/11/2026.</p>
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
  const [sent, setSent] = useState<Record<string, string>>({})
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
    .map((x) => ({ ...x, prov: x.rows.reduce((a, r) => a + r.prov, 0), real: x.rows.reduce((a, r) => a + r.real, 0), done: sent[x.building.id] }))
  const short = (name: string) => name.replace(/^(Résidence|Le|La|Les|Palais|Villa|L’)\s+/i, '')
  const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${eur(Math.abs(n))}`
  const sendBuilding = (bid: string) => {
    rowsOf(bid).forEach((r) => post(r.t.id, 'locataire', { from: 'agence', type: 'document', text: 'Décompte de charges 2025', date: TODAY, at: 'À l’instant', meta: { doc: `Décompte de charges 2025 · ${r.diff > 0 ? `${eur(r.diff)} à régler` : `${eur(-r.diff)} remboursés`}` } }))
    setSent((x) => ({ ...x, [bid]: TODAY }))
  }
  const Kpis = ({ items }: { items: [string, string, string, string?][] }) => (
    <div className="mt-5 grid gap-3 sm:grid-cols-3">
      {items.map(([k, v, d, tone]) => (
        <div key={k} className="card p-5">
          <div className="text-[13px] text-muted">{k}</div>
          <div className={cn('num mt-1 text-[22px] font-extrabold tracking-[-0.025em]', tone)}>{v}</div>
          <div className="text-[12.5px] text-muted">{d}</div>
        </div>
      ))}
    </div>
  )
  const picker = (
    <select value={b ?? ''} onChange={(e) => setB(e.target.value || null)} className="h-10 rounded-xl border border-[#dfe4ee] bg-white px-4 text-[14px] font-semibold outline-none" aria-label="Immeuble">
      <option value="">Tous les immeubles</option>
      {all.map((x) => (
        <option key={x.building.id} value={x.building.id}>
          {x.building.name}
        </option>
      ))}
    </select>
  )

  if (!b) {
    const tot = all.reduce((a, x) => ({ prov: a.prov + x.prov, real: a.real + x.real, n: a.n + x.rows.length }), { prov: 0, real: 0, n: 0 })
    const ready = all.filter((x) => !x.done)
    const bal = tot.prov - tot.real
    return (
      <div data-testid="regul-overview">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-[17px] font-bold">Exercice 2025 · tous les immeubles</h2>
            <p className="text-[13px] text-muted">Choisissez un immeuble pour voir le détail par locataire et envoyer les décomptes.</p>
          </div>
          <Button variant="brand" disabled={!ready.length} onClick={() => (ready.forEach((x) => sendBuilding(x.building.id)), toast({ title: `Décomptes envoyés pour ${ready.length} immeubles`, description: 'Dans l’application de chaque locataire · soldes ajoutés à la prochaine échéance' }))}>
            Envoyer les décomptes prêts · {ready.length} immeubles
          </Button>
        </div>
        <Kpis
          items={[
            ['Provisions versées', eur(tot.prov), `par ${tot.n} locataires en 2025`],
            ['Charges réelles', eur(tot.real), 'selon les décomptes des syndics'],
            ['Solde global', signed(bal), bal >= 0 ? 'à rembourser aux locataires' : 'à réclamer aux locataires'],
          ]}
        />
        <div className="card mt-5 overflow-hidden">
          <div className="hidden grid-cols-[minmax(0,1.8fr)_110px_130px_120px_180px] gap-4 border-b border-[#eef1f6] px-6 py-3 text-[12px] font-semibold text-[#6b7487] md:grid">
            <span>Immeuble</span>
            <span className="text-right">Provisions</span>
            <span className="text-right">Charges réelles</span>
            <span className="text-right">Solde</span>
            <span className="text-right">Étape</span>
          </div>
          {all.map((x) => {
            const d = x.prov - x.real
            return (
              <button key={x.building.id} onClick={() => setB(x.building.id)} className="grid w-full grid-cols-[1fr_auto] items-center gap-4 border-b border-[#f1f3f8] px-6 py-3.5 text-left text-[14px] last:border-0 hover:bg-mist/50 md:grid-cols-[minmax(0,1.8fr)_110px_130px_120px_180px]" data-testid="regul-building">
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-semibold">{x.building.name}</span>
                  <span className="block text-[13px] text-muted">
                    {x.rows.length} locataire{x.rows.length > 1 ? 's' : ''} · {x.building.quartier}
                  </span>
                </span>
                <span className="num hidden text-right md:block">{eur(x.prov)}</span>
                <span className="num hidden text-right md:block">{eur(x.real)}</span>
                <span className={cn('num hidden text-right font-bold md:block', d < 0 ? 'text-[#b42318]' : 'text-[#0f7a4a]')}>{signed(d)}</span>
                <span className="text-right">{x.done ? <Status tone="ok">Envoyé le {fmtDayMonth(x.done)}</Status> : <Status tone="brand">Prêt à envoyer</Status>}</span>
              </button>
            )
          })}
        </div>
      </div>
    )
  }
  const rows = rowsOf(b)
  const building = buildings.find((x) => x.id === b)!
  const prov = rows.reduce((a, r) => a + r.prov, 0)
  const real = rows.reduce((a, r) => a + r.real, 0)
  const bal = prov - real
  return (
    <div data-testid="regul-detail">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-[17px] font-bold">Exercice 2025 · charges récupérables</h2>
          <p className="text-[13px] text-muted">{building.name} · charges réelles réparties d’après les tantièmes transmis par le syndic.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {picker}
          <Button variant="brand" disabled={!!sent[b]} onClick={() => (sendBuilding(b), toast({ title: `${rows.length} décomptes envoyés dans l’application`, description: 'Les soldes sont ajoutés à la prochaine échéance' }))}>
            {sent[b] ? 'Décomptes envoyés' : 'Envoyer les décomptes'}
          </Button>
        </div>
      </div>
      <Kpis
        items={[
          ['Provisions versées', eur(prov), `par ${rows.length} locataires en 2025`],
          ['Charges réelles', eur(real), 'selon le décompte du syndic'],
          ['Solde de l’immeuble', signed(bal), bal >= 0 ? 'à rembourser aux locataires' : 'à réclamer aux locataires', bal < 0 ? 'text-[#b42318]' : 'text-[#0f7a4a]'],
        ]}
      />
      <div className="card mt-5 overflow-hidden">
        <div className="hidden grid-cols-[minmax(0,1.8fr)_150px_150px_170px] gap-4 border-b border-[#eef1f6] px-6 py-3 text-[12px] font-semibold text-[#6b7487] md:grid">
          <span>Locataire</span>
          <span className="text-right">Provisions versées</span>
          <span className="text-right">Charges réelles</span>
          <span className="text-right">Solde</span>
        </div>
        {rows.map((r) => (
          <div key={r.l.id} className="grid grid-cols-[1fr_auto] items-center gap-4 border-b border-[#f1f3f8] px-6 py-3.5 text-[14px] last:border-0 md:grid-cols-[minmax(0,1.8fr)_150px_150px_170px]">
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-semibold">
                {r.t.firstName} {r.t.lastName}
              </span>
              <span className="block text-[13px] text-muted">
                {short(building.name)} · {r.l.number}
                {r.l.sheet?.tantiemes ? ` · ${r.l.sheet.tantiemes} tantièmes` : ''}
              </span>
            </span>
            <span className="num hidden text-right md:block">{eur(r.prov)}</span>
            <span className="num hidden text-right md:block">{eur(r.real)}</span>
            <span className={cn('num text-right font-bold', r.diff > 0 ? 'text-[#b42318]' : 'text-[#0f7a4a]')}>
              {r.diff > 0 ? `+${eur(r.diff)} à payer` : `−${eur(-r.diff)} à rembourser`}
              {sent[b] && <Check size={14} className="ml-1.5 inline text-ok" />}
            </span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[12px] text-[#6b7487]">Les soldes sont ajoutés à la prochaine échéance de chaque locataire, avec le décompte {ed('dans son application', 'joint à l’avis d’échéance')}. Montants d’exemple.</p>
    </div>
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
