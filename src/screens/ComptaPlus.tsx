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

// ── Comptes et grand livre ────────────────────────────────────────
export function Comptes() {
  const m = useMetrics()
  const leases = useStore((s) => s.leases)
  const tenants = useStore((s) => s.tenants)
  const echeances = useStore((s) => s.echeances)
  const expenses = useStore((s) => s.expenses)
  const [kind, setKind] = useState('proprietaires')
  const [open, setOpen] = useState<string | null>(null)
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
  const suppliers = useMemo(() => {
    const map = new Map<string, number>()
    expenses.forEach((x) => map.set(x.supplier, (map.get(x.supplier) ?? 0) + x.amount))
    return [...map.entries()].sort((a, b) => b[1] - a[1])
  }, [expenses])
  const totals = {
    proprietaires: m.statements.reduce((a, s) => a + (s.rev.status === 'vire' || s.rev.status === 'en_cours' ? 0 : s.st.net), 0),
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
            ['proprietaires', 'Propriétaires', 'créditeurs', totals.proprietaires],
            ['locataires', 'Locataires', 'débiteurs', totals.locataires],
            ['depots', 'Dépôts de garantie', 'détenus', totals.depots],
            ['fournisseurs', 'Fournisseurs', 'à régler', totals.fournisseurs],
          ] as const
        ).map(([k, l, s, v]) => (
          <button key={k} onClick={() => setKind(k)} className={cn('rounded-[18px] border p-4 text-left transition', kind === k ? 'border-navy bg-navy text-white' : 'border-line bg-white hover:border-line-strong')}>
            <div className={cn('text-[12.5px]', kind === k ? 'text-white/60' : 'text-muted')}>
              {l} · {s}
            </div>
            <div className="num mt-1 text-[19px] font-bold tracking-[-0.02em]">{eur(v)}</div>
          </button>
        ))}
      </div>
      <div className="card overflow-hidden">
        {kind === 'proprietaires' &&
          m.statements.map(({ owner, st, rev }) => (
            <button key={owner.id} onClick={() => setOpen(owner.id)} className="group flex w-full items-center gap-3 border-b border-line px-6 py-3.5 text-left last:border-0 hover:bg-mist">
              <Avatar name={owner.name} hue={owner.hue} size={34} square={owner.kind === 'societe'} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14.5px] font-semibold">{owner.name}</span>
                <span className="block font-mono text-[11.5px] text-faint">467 {owner.id.toUpperCase()}</span>
              </span>
              <span className="num text-[15px] font-bold">{rev.status === 'vire' || rev.status === 'en_cours' ? eur(0, true) : eur(st.net, true)}</span>
              <span className="w-24 text-right text-[12.5px] text-muted">{rev.status === 'vire' || rev.status === 'en_cours' ? 'soldé' : 'à reverser'}</span>
              <ChevronRight size={16} className="text-faint group-hover:text-brand" />
            </button>
          ))}
        {kind === 'locataires' &&
          debtors.map(({ t, bal }) => (
            <div key={t.id} className="flex items-center gap-3 border-b border-line px-6 py-3.5 last:border-0">
              <Avatar name={`${t.firstName} ${t.lastName}`} hue={t.hue} size={34} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14.5px] font-semibold">
                  {t.firstName} {t.lastName}
                </span>
                <span className="block font-mono text-[11.5px] text-faint">411 {t.lastName.toUpperCase()}</span>
              </span>
              <span className="num text-[15px] font-bold text-crit">{eur(bal, true)}</span>
            </div>
          ))}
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
                <span className="num text-[14.5px] font-semibold">{eur(l.deposit)}</span>
              </div>
            )
          })}
        {kind === 'fournisseurs' &&
          suppliers.map(([s, v]) => (
            <div key={s} className="flex items-center gap-3 border-b border-line px-6 py-3.5 last:border-0">
              <span className="min-w-0 flex-1">
                <span className="block text-[14.5px] font-semibold">{s}</span>
                <span className="block font-mono text-[11.5px] text-faint">401 {s.split(' ')[0].toUpperCase()}</span>
              </span>
              <span className="num text-[15px] font-bold">{eur(v, true)}</span>
            </div>
          ))}
      </div>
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
        <div className="grid grid-cols-[70px_1fr_90px_90px_100px] gap-2 bg-mist px-4 py-2.5 text-[11.5px] font-semibold text-faint">
          <span>Date</span>
          <span>Libellé</span>
          <span className="text-right">Débit</span>
          <span className="text-right">Crédit</span>
          <span className="text-right">Solde</span>
        </div>
        {rows.map((r, i) => {
          run = r2(run + r.credit - r.debit)
          return (
            <div key={i} className="grid grid-cols-[70px_1fr_90px_90px_100px] gap-2 border-t border-line px-4 py-2.5 text-[12.5px]">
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

// ── Rapprochement bancaire ────────────────────────────────────────
export function Rapprochement() {
  const b = useBalances()
  const toast = useStore((s) => s.toast)
  const [fees, setFees] = useState(false)
  const [cheque, setCheque] = useState(false)
  const bankFees = 24.6
  const pendingCheque = 850
  const bookBalance = r2(b.total - (fees ? bankFees : 0))
  const bankBalance = r2(b.total - bankFees - (cheque ? 0 : pendingCheque) + (cheque ? 0 : 0))
  const ecart = r2(bookBalance - bankBalance - (cheque ? 0 : pendingCheque) * -1 * 0)
  const items = [
    { k: 'fees', label: 'Frais bancaires d’octobre', sub: 'Présents sur le relevé, absents de la comptabilité', amount: -bankFees, done: fees, action: 'Comptabiliser', on: () => (setFees(true), toast({ title: 'Frais bancaires comptabilisés', description: '24,60 € · compte 627' })) },
    { k: 'cheque', label: 'Chèque de M. Rossi, remis le 14 octobre', sub: 'En comptabilité, pas encore crédité par la banque', amount: pendingCheque, done: cheque, action: 'Marquer en attente', on: () => (setCheque(true), toast({ title: 'Chèque suivi en attente d’encaissement' })) },
  ]
  const remaining = items.filter((i) => !i.done)
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
      <div className="card p-7">
        <div className="flex items-center justify-between">
          <h2 className="text-[17px] font-bold">État de rapprochement · 15 octobre</h2>
          {remaining.length ? <Status tone="warn">{remaining.length} écart{remaining.length > 1 ? 's' : ''} à traiter</Status> : <Status tone="ok">Rapproché</Status>}
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-mist p-4">
            <div className="text-[12.5px] text-muted">Solde du relevé bancaire</div>
            <div className="num mt-1 text-[22px] font-bold">{eur(r2(b.total - bankFees - pendingCheque), true)}</div>
          </div>
          <div className="rounded-2xl bg-mist p-4">
            <div className="text-[12.5px] text-muted">Solde comptable</div>
            <div className="num mt-1 text-[22px] font-bold">{eur(bookBalance, true)}</div>
          </div>
        </div>
        <div className="mt-6 space-y-2.5">
          {items.map((i) => (
            <motion.div layout key={i.k} className={cn('flex flex-wrap items-center gap-4 rounded-[18px] border px-5 py-4', i.done ? 'border-ok/25 bg-ok-bg/50' : 'border-line')}>
              <span className="min-w-0 flex-1">
                <span className="block text-[14.5px] font-semibold">{i.label}</span>
                <span className="block text-[12.5px] text-muted">{i.sub}</span>
              </span>
              <span className="num text-[15px] font-bold">{i.amount > 0 ? '+' : '−'}{eur(Math.abs(i.amount), true)}</span>
              {i.done ? <Check size={18} className="text-ok" strokeWidth={3} /> : <Button size="sm" onClick={i.on}>{i.action}</Button>}
            </motion.div>
          ))}
        </div>
        <div className={cn('mt-6 flex items-center gap-3 rounded-2xl px-5 py-4 text-[14.5px] font-semibold', remaining.length ? 'bg-warn-bg text-warn' : 'bg-ok-bg text-ok')}>
          <Scale size={18} />
          {remaining.length ? 'Écart expliqué par les éléments ci-dessus' : 'Soldes concordants · écart 0,00 €'}
        </div>
        {ecart && bankBalance && null}
      </div>
      <div className="space-y-5">
        <div className="card p-6">
          <div className="text-[13.5px] text-muted">Opérations rapprochées en octobre</div>
          <div className="num mt-1 text-[30px] font-bold tracking-[-0.03em]">128</div>
          <div className="text-[13px] text-muted">dont 124 automatiquement (97 %)</div>
        </div>
        <div className="card p-6 text-[13px] leading-relaxed text-muted">Le relevé est importé (CAMT.053, MT940 ou CSV). Chaque ligne est associée à une écriture ; les écarts restants sont listés ici jusqu’à leur justification.</div>
      </div>
    </div>
  )
}

// ── Factures fournisseurs ─────────────────────────────────────────
export function Factures() {
  const expenses = useStore((s) => s.expenses)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const toast = useStore((s) => s.toast)
  const [paid, setPaid] = useState<string[]>(['x1'])
  const [scan, setScan] = useState<'idle' | 'read' | 'done'>('idle')
  const [extra, setExtra] = useState<{ id: string; label: string; supplier: string; amount: number; lotId: string; date: string }[]>([])
  const list = [...extra, ...expenses]
  const place = (id: string) => {
    const l = lots.find((x) => x.id === id)
    return l ? `${buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}` : ''
  }
  const unpaid = list.filter((x) => !paid.includes(x.id))
  const read = () => {
    setScan('read')
    setTimeout(() => {
      setExtra([{ id: 'fx1', label: 'Remplacement thermostat', supplier: 'Électricité Démo', amount: 285, lotId: 'cap-2A', date: TODAY }])
      setScan('done')
      toast({ title: 'Facture lue et imputée', description: 'Électricité Démo · 285 € · Le Cap Fleuri 2A' })
    }, 1600)
  }
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <button onClick={read} disabled={scan === 'read'} className="flex flex-1 items-center gap-3 rounded-[20px] border-2 border-dashed border-ice bg-white px-5 py-4 text-left hover:border-brand">
          {scan === 'read' ? <Spinner className="text-brand" /> : <UploadCloud size={20} className="text-brand" />}
          <span>
            <span className="block text-[14.5px] font-semibold">{scan === 'read' ? 'Lecture de la facture…' : 'Importer une facture fournisseur'}</span>
            <span className="block text-[12.5px] text-muted">PDF ou photo · fournisseur, montant et bien reconnus, à vérifier</span>
          </span>
        </button>
        {unpaid.length > 0 && (
          <Button variant="brand" size="lg" icon={<Send size={16} />} onClick={() => (setPaid(list.map((x) => x.id)), toast({ title: `${unpaid.length} factures ajoutées au virement`, description: `${eur(unpaid.reduce((a, x) => a + x.amount, 0))} · fichier SEPA généré · simulation` }))}>
            Régler {unpaid.length} factures
          </Button>
        )}
      </div>
      <div className="card overflow-hidden">
        <AnimatePresence initial={false}>
          {list.map((x) => (
            <motion.div layout key={x.id} initial={{ opacity: 0, backgroundColor: 'rgba(31,107,255,0.1)' }} animate={{ opacity: 1, backgroundColor: 'rgba(255,255,255,0)' }} className="flex flex-wrap items-center gap-4 border-b border-line px-6 py-3.5 last:border-0">
              <span className="flex h-9 w-8 items-center justify-center rounded-lg bg-frost text-[9px] font-bold text-brand">PDF</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14.5px] font-semibold">{x.label}</span>
                <span className="block truncate text-[12.5px] text-muted">
                  {x.supplier} · {place(x.lotId)} · {fmtDate(x.date)}
                </span>
              </span>
              <span className="hidden text-[12.5px] text-muted md:block">Imputée au propriétaire</span>
              <span className="num w-24 text-right text-[15px] font-bold">{eur(x.amount, true)}</span>
              <Status tone={paid.includes(x.id) ? 'ok' : 'warn'}>{paid.includes(x.id) ? 'Réglée' : 'À régler'}</Status>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </>
  )
}

// ── Régularisation annuelle des charges ───────────────────────────
export function Regularisation() {
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const tenants = useStore((s) => s.tenants)
  const post = useStore((s) => s.postMessage)
  const toast = useStore((s) => s.toast)
  const [b, setB] = useState('b-helios')
  const [sent, setSent] = useState<string[]>([])
  const rows = lots
    .filter((l) => l.buildingId === b && l.tenantId)
    .map((l) => {
      const prov = l.charges * 12
      const real = Math.round(prov * (0.86 + ((l.seed % 30) / 100)))
      return { l, t: tenants.find((x) => x.id === l.tenantId)!, prov, real, diff: real - prov }
    })
  const building = buildings.find((x) => x.id === b)!
  const total = rows.reduce((a, r) => a + r.diff, 0)
  return (
    <>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[13px] font-semibold text-body">Exercice 2025 · charges récupérables</div>
          <select value={b} onChange={(e) => (setB(e.target.value), setSent([]))} className="mt-2 h-11 rounded-2xl border border-line-strong bg-white px-4 text-[14.5px] font-semibold outline-none">
            {buildings.filter((x) => lots.some((l) => l.buildingId === x.id && l.tenantId)).map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </div>
        <Button
          variant="brand"
          icon={<Send size={16} />}
          disabled={sent.length === rows.length}
          onClick={() => {
            rows.forEach((r) => post(r.t.id, 'locataire', { from: 'agence', type: 'document', text: 'Décompte de charges 2025', date: TODAY, at: 'À l’instant', meta: { doc: `Décompte de charges 2025 · ${r.diff > 0 ? `${eur(r.diff)} à régler` : `${eur(-r.diff)} remboursés`}` } }))
            setSent(rows.map((r) => r.l.id))
            toast({ title: `${rows.length} décomptes envoyés dans l’application`, description: 'Les soldes sont ajoutés à la prochaine échéance' })
          }}
        >
          Envoyer les décomptes
        </Button>
      </div>
      <div className="card overflow-hidden">
        <div className="grid grid-cols-[1.4fr_1fr_1fr_1fr] gap-4 border-b border-line px-6 py-3 text-[12.5px] font-semibold text-faint">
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
      <p className="mt-4 text-[12.5px] text-faint">
        Charges réelles réparties d’après les tantièmes transmis par le syndic ({building.syndic}). Solde de l’immeuble : {total > 0 ? '+' : ''}
        {eur(total)}. Montants d’exemple.
      </p>
    </>
  )
}

// ── Révision annuelle des loyers ──────────────────────────────────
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
        <div className="text-[14.5px] text-body">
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
                <span className="block truncate text-[14.5px] font-semibold">
                  {t.firstName} {t.lastName}
                </span>
                <span className="block truncate text-[12.5px] text-muted">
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
      <p className="mt-4 text-[12.5px] text-faint">Seuls les baux du secteur libre avec clause de révision sont concernés. L’indice et la formule de révision sont paramétrés par bail et à valider.</p>
    </>
  )
}

// ── Clôture du mois ───────────────────────────────────────────────
export function Cloture() {
  const m = useMetrics()
  const closed = useStore((s) => s.closedPeriods.includes(PERIOD))
  const close = useStore((s) => s.closePeriod)
  const toast = useStore((s) => s.toast)
  const steps = [
    { label: 'Relevé bancaire importé et rapproché', ok: true },
    { label: 'Factures fournisseurs saisies', ok: true },
    { label: `Honoraires calculés · ${eur(m.commissions)}`, ok: true },
    { label: `Reversements émis (${m.statements.filter((s) => s.rev.status === 'vire' || s.rev.status === 'en_cours').length}/${m.statements.length})`, ok: m.readyVirements === 0 },
    { label: 'Relevés de gestion envoyés aux propriétaires', ok: m.readyVirements === 0 },
  ]
  const ready = steps.every((s) => s.ok)
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
      <div className="card p-7">
        <h2 className="text-[17px] font-bold">Clôture d’octobre 2026</h2>
        <div className="mt-5 space-y-3">
          {steps.map((s) => (
            <div key={s.label} className="flex items-center gap-3 text-[14.5px]">
              <span className={cn('flex h-6 w-6 items-center justify-center rounded-full', s.ok ? 'bg-ok-bg text-ok' : 'bg-warn-bg text-warn')}>{s.ok ? <Check size={13} strokeWidth={3} /> : <CircleAlert size={13} />}</span>
              <span className={s.ok ? 'text-body' : 'font-semibold text-ink'}>{s.label}</span>
            </div>
          ))}
        </div>
        <div className="mt-7">
          {closed ? (
            <div className="flex items-center gap-2 rounded-2xl bg-ok-bg px-5 py-4 text-[14.5px] font-semibold text-ok">
              <Lock size={17} /> Octobre est clôturé · les écritures sont verrouillées
            </div>
          ) : (
            <Button variant="brand" size="lg" icon={<Lock size={16} />} disabled={!ready} onClick={() => (close(PERIOD), toast({ title: 'Octobre clôturé', description: 'Écritures verrouillées, export comptable prêt' }))}>
              Clôturer le mois
            </Button>
          )}
          {!ready && !closed && <p className="mt-3 text-[13px] text-warn">Émettez d’abord les reversements prêts (vue Reversements).</p>}
        </div>
      </div>
      <div className="card p-6 text-[13px] leading-relaxed text-muted">
        <div className="mb-2 flex items-center gap-2 text-[14px] font-semibold text-ink">
          <Sparkles size={15} className="text-brand" /> Pourquoi clôturer
        </div>
        Une période clôturée ne peut plus être modifiée : les soldes de vos propriétaires et de la garantie financière restent justifiables à tout moment, comme l’exige la tenue d’une comptabilité mandant.
      </div>
    </div>
  )
}

export const _x = { paidOf, pct, FileText }
