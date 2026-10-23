import { AnimatePresence, motion } from 'motion/react'
import { CheckCircle2, ChevronDown, Cpu, Download, FileText, History, Plus, RotateCcw, ShieldCheck, XCircle } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { PERIOD, TODAY } from '../data/seed'
import { baseLabels, dueOf, fingerprint, ownerStatement, paidOf, r2, type LotStatement } from '../lib/finance'
import { eur, fmtDate, monthLabel, pct } from '../lib/format'
import { useStatementInput } from '../lib/selectors'
import { useStore } from '../store/store'
import { revStatusMeta } from '../lib/status'
import { Pills } from '../ui/kit'
import { Button, Dialog, Field, Input, Select, Status, Textarea, cn } from '../ui/kit'
import { OwnerYearButton } from '../ui/AccountDocs'

const PERIODS = ['2026-10', '2026-09', '2026-08', '2026-07', '2026-06', '2026-05']

/**
 * Moteur de calcul : chaque montant du relevé propriétaire est reconstitué
 * à partir de ses entrées (échéances, règlements, mandat, factures, corrections).
 * Déterministe : mêmes entrées → même résultat → même empreinte.
 */
export function Moteur() {
  const owners = useStore((s) => s.owners)
  const buildings = useStore((s) => s.buildings)
  const tenants = useStore((s) => s.tenants)
  const corrections = useStore((s) => s.corrections)
  const openings = useStore((s) => s.openingBalances)
  const closed = useStore((s) => s.closedPeriods)
  const checkOpening = useStore((s) => s.checkOpening)
  const toast = useStore((s) => s.toast)
  const input = useStatementInput()
  const [ownerId, setOwnerId] = useState('o1')
  const [period, setPeriod] = useState(PERIOD)
  const [newCorr, setNewCorr] = useState(false)
  const [reverse, setReverse] = useState<string | null>(null)
  const owner = owners.find((o) => o.id === ownerId)!
  const mandate = input.mandates.find((m) => m.ownerId === ownerId)!
  const st = useMemo(() => ownerStatement(input, ownerId, period), [input, ownerId, period])
  const lines = st.lines.filter((l) => l.echeance || l.expenses.length)
  const opening = openings.find((o) => o.account === 'proprietaire' && o.personId === ownerId)
  const ownerCorr = corrections.filter((c) => c.ownerId === ownerId).sort((a, b) => a.id.localeCompare(b.id, 'fr', { numeric: true }))
  const recup = input.expenses.filter((x) => x.ownerId === ownerId && x.nature === 'recuperable' && x.date.startsWith(period))
  const place = (lotId: string) => {
    const l = input.lots.find((x) => x.id === lotId)!
    return `${buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}`
  }
  const fp = fingerprint([
    ownerId,
    period,
    mandate.rate,
    mandate.base,
    mandate.cap ?? 0,
    ...lines.flatMap((l) => [l.lot.id, l.called, l.collected, l.commission, l.net]),
    st.previousBalance,
    ...st.adjustments.map((a) => a.amount),
  ])
  const sumNets = r2(st.lines.reduce((a, l) => a + l.net, 0))
  const paymentsTotal = r2(lines.reduce((a, l) => a + (l.echeance ? paidOf(l.echeance) : 0), 0))
  const capOk = lines.every((l) => !mandate.cap || l.commission <= mandate.cap + 1e-9)
  const checks: { ok: boolean; label: string; detail: string; action?: ReactNode }[] = [
    { ok: r2(sumNets + st.previousBalance + st.adjustmentsTotal) === st.net, label: 'Le net se reconstitue', detail: `${eur(sumNets, true)} (lots) + ${eur(st.previousBalance, true)} (report) + ${eur(st.adjustmentsTotal, true)} (régularisations) = ${eur(st.net, true)}` },
    { ok: paymentsTotal === st.collected, label: 'Encaissements = règlements rapprochés', detail: `${eur(st.collected, true)} au relevé · ${eur(paymentsTotal, true)} en banque` },
    { ok: capOk, label: 'Plafond du mandat respecté', detail: mandate.cap ? `Aucune commission au-dessus de ${eur(mandate.cap)} par lot et par mois` : 'Pas de plafond prévu au mandat' },
    { ok: true, label: 'Charges hors reversement', detail: `${eur(st.chargesKept, true)} de provisions conservées sur le compte de charges` },
    { ok: true, label: 'Dépôts de garantie exclus', detail: `${eur(st.depositsHeld)} détenus, jamais reversés` },
    opening
      ? {
          ok: opening.checked,
          label: 'Solde d’ouverture contrôlé',
          detail: `${eur(opening.amount, true)} repris au ${fmtDate(opening.date)} · ${opening.source}`,
          action: !opening.checked && (
            <Button size="sm" onClick={() => (checkOpening(opening.id), toast({ title: 'Solde d’ouverture contrôlé', description: opening.source, tone: 'success' }))}>
              Marquer contrôlé
            </Button>
          ),
        }
      : { ok: true, label: 'Solde d’ouverture', detail: 'Aucun solde repris pour ce propriétaire' },
  ]

  const reversements = useStore((s) => s.reversements)
  const notify = useStore((s) => s.notify)
  const [q, setQ] = useState('')
  const [tab, setTab] = useState<'releve' | 'biens' | 'controles' | 'corrections' | 'mandat'>('releve')
  const [migration, setMigration] = useState(false)
  const list = useMemo(
    () =>
      owners
        .map((o) => ({ o, net: ownerStatement(input, o.id, period).net, rev: reversements.find((r) => r.ownerId === o.id) }))
        .filter((x) => !q || x.o.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')))
        .sort((a, b) => b.net - a.net),
    [owners, input, period, reversements, q],
  )
  const okCount = checks.filter((c) => c.ok).length
  const rev = reversements.find((r) => r.ownerId === ownerId)
  // Cascade : de l'encaissé au net, chaque marche expliquée
  const flow = [
    { label: 'Encaissé', v: st.collected, tone: 'in' as const },
    { label: 'Honoraires', v: -st.commission, tone: 'out' as const },
    ...(st.fees ? [{ label: 'Frais du mandat', v: -st.fees, tone: 'out' as const }] : []),
    ...(st.expenses ? [{ label: 'Dépenses', v: -st.expenses, tone: 'out' as const }] : []),
    { label: 'Charges conservées', v: -st.chargesKept, tone: 'out' as const },
    ...(st.previousBalance || st.adjustmentsTotal ? [{ label: 'Report et corrections', v: r2(st.previousBalance + st.adjustmentsTotal), tone: 'adj' as const }] : []),
  ]
  const flowMax = Math.max(st.collected, Math.abs(st.net), 1)

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-[300px_1fr]">
        {/* Liste des propriétaires */}
        <aside className="card flex max-h-[860px] flex-col overflow-hidden">
          <div className="space-y-2 border-b border-line p-3">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un propriétaire" className="h-10 w-full rounded-xl border border-line bg-white px-3 text-[13.5px] outline-none focus:border-brand" />
            <Select value={period} onChange={(e) => setPeriod(e.target.value)} className="!h-10 !text-[13.5px]">
              {PERIODS.map((p) => (
                <option key={p} value={p}>
                  {monthLabel(p)}
                </option>
              ))}
            </Select>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {list.map(({ o, net, rev: r }) => (
              <button key={o.id} onClick={() => setOwnerId(o.id)} className={cn('flex w-full items-center gap-3 border-b border-line px-4 py-3 text-left last:border-0', o.id === ownerId ? 'bg-frost/60' : 'hover:bg-mist/60')}>
                <span className="min-w-0 flex-1">
                  <span className={cn('block truncate text-[13.5px]', o.id === ownerId ? 'font-bold' : 'font-semibold')}>{o.name}</span>
                  <span className="block text-[11.5px] text-muted">{r ? revStatusMeta[r.status].label : '—'}</span>
                </span>
                <span className={cn('num text-[13.5px] font-bold', net < 0 && 'text-crit')}>{eur(net)}</span>
              </button>
            ))}
          </div>
        </aside>

        {/* Relevé du propriétaire */}
        <section className="space-y-4">
          <div className="card overflow-hidden">
            <div className="flex flex-wrap items-start justify-between gap-3 px-6 pt-5">
              <div>
                <div className="text-[19px] font-bold tracking-[-0.02em]">{owner.name}</div>
                <div className="text-[12.5px] text-muted">
                  {monthLabel(period)} · mandat {mandate.ref} · {lines.length} bien{lines.length > 1 ? 's' : ''}
                  {closed.includes(period) ? ' · période clôturée' : ''}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" icon={<Download size={14} />} onClick={() => toast({ title: 'Relevé exporté', description: 'PDF et CSV avec le détail des calculs · simulation' })}>
                  PDF
                </Button>
                <OwnerYearButton ownerId={ownerId} />
                <Button size="sm" variant="brand" onClick={() => (notify({ role: 'proprietaire', to: ownerId, title: `Votre relevé de ${monthLabel(period)} est disponible`, body: `Net à reverser : ${eur(st.net, true)}`, tab: 'finances' }), toast({ title: 'Relevé envoyé', description: `${owner.name} · dans son espace propriétaire` }))}>
                  Envoyer au propriétaire
                </Button>
              </div>
            </div>
            <div className="grid gap-5 px-6 py-5 md:grid-cols-[1fr_1.3fr]">
              <div className="rounded-[20px] bg-navy p-5 text-white">
                <div className="text-[12.5px] text-white/60">Net à reverser</div>
                <div className="num mt-1 text-[32px] leading-none font-bold tracking-[-0.03em]">{eur(st.net, true)}</div>
                <div className="mt-2 text-[12px] text-white/60">{rev ? revStatusMeta[rev.status].label : ''} · versement le {mandate.reversementDay} du mois</div>
                <div className="mt-3 flex items-center gap-2 text-[11.5px] text-white/70">
                  {okCount === checks.length ? <CheckCircle2 size={13} className="text-[#7ee2b8]" /> : <XCircle size={13} className="text-[#ffb4a8]" />}
                  {okCount}/{checks.length} contrôles automatiques OK
                </div>
              </div>
              <div className="space-y-1.5">
                {flow.map((f) => (
                  <div key={f.label} className="grid grid-cols-[110px_1fr_92px] items-center gap-2 text-[12.5px]">
                    <span className="text-muted">{f.label}</span>
                    <span className="h-2 overflow-hidden rounded-full bg-mist">
                      <span className={cn('block h-full rounded-full', f.tone === 'in' ? 'bg-ok' : f.tone === 'adj' ? 'bg-warn' : 'bg-line-strong')} style={{ width: `${Math.min(100, (Math.abs(f.v) / flowMax) * 100)}%` }} />
                    </span>
                    <span className={cn('num text-right font-semibold', f.tone === 'in' && 'text-ok')}>
                      {f.v < 0 ? '− ' : f.tone === 'adj' && f.v > 0 ? '+ ' : ''}
                      {eur(Math.abs(f.v), true)}
                    </span>
                  </div>
                ))}
                <div className="grid grid-cols-[110px_1fr_92px] items-center gap-2 border-t border-line pt-1.5 text-[13px] font-bold">
                  <span>Net</span>
                  <span />
                  <span className="num text-right">{eur(st.net, true)}</span>
                </div>
              </div>
            </div>
            <div className="border-t border-line px-6 py-3">
              <Pills
                value={tab}
                onChange={setTab}
                items={[
                  { value: 'releve', label: 'Relevé détaillé' },
                  { value: 'biens', label: 'Par bien', count: lines.length },
                  { value: 'controles', label: 'Contrôles', count: checks.length - okCount || undefined },
                  { value: 'corrections', label: 'Corrections', count: ownerCorr.length || undefined },
                  { value: 'mandat', label: 'Mandat' },
                ]}
              />
            </div>
            {tab === 'releve' && (
              <>
                <div className="divide-y divide-line border-t border-line">
                  <Step n={1} label="Loyers et charges appelés" amount={st.called} formula={`${lines.filter((l) => l.echeance).length} échéance(s) émise(s) sur la période`} source="Avis d’échéance" />
                  <Step n={2} label="Encaissé" amount={st.collected} formula={`Somme des règlements imputés · reste dû ${eur(st.unpaid, true)}`} source="Relevés bancaires importés + paiements déclarés" />
                  <Step n={3} label={st.vatCollected > 0 ? 'dont part loyer HT' : 'dont part loyer'} amount={st.rentCollected} formula={`Imputation au prorata loyer / charges${st.vatCollected > 0 ? ' / TVA' : ''} · ${eur(st.chargesKept, true)} de charges conservées`} source="Règle d’imputation (paramètre agence)" muted />
                  {st.vatCollected > 0 && <Step n={3} label="dont TVA encaissée pour le propriétaire" amount={st.vatCollected} formula="TVA des loyers taxables, au prorata des sommes encaissées · reversée au propriétaire, qui la déclare" source="Moteur TVA · régime du bien" muted />}
                  <Step n={4} label={`Honoraires de gestion · ${pct(mandate.rate, 2)} TTC`} amount={-st.commission} formula={`Assiette : ${baseLabels[mandate.base].toLowerCase()} · dont TVA ${mandate.vat} % : ${eur(r2(st.commission - st.commissionHT), true)}${mandate.cap ? ` · plafond ${eur(mandate.cap)}/lot` : ''}`} source={`Mandat ${mandate.ref}`} />
                  {st.fees > 0 && <Step n={5} label="Frais prévus au mandat" amount={-st.fees} formula={mandate.fees.map((f) => `${f.label} (${f.unit === 'pct' ? `${f.amount} %` : `${f.amount} €`})`).join(' · ')} source={`Mandat ${mandate.ref}`} />}
                  {st.expenses > 0 && <Step n={6} label="Dépenses propriétaire" amount={-st.expenses} formula={lines.flatMap((l) => l.expenses.map((x) => `${x.label} · ${x.supplier}`)).join(' · ')} source="Factures fournisseurs" />}
                  {st.previousBalance !== 0 && <Step n={7} label="Report du relevé précédent" amount={st.previousBalance} formula={opening ? `Origine : solde d’ouverture du ${fmtDate(opening.date)}` : 'Solde du mois précédent'} source={opening?.source ?? 'Relevé précédent'} />}
                  {st.adjustments.map((a, i) => (
                    <Step key={i} n={8} label={a.label} amount={a.amount} formula={a.correctionId ? `Écriture corrective ${a.correctionId}` : 'Régularisation prévue au reversement'} source={a.correctionId ? 'Journal des corrections' : 'Reversement'} />
                  ))}
                </div>
                <div className="flex items-center justify-between bg-navy px-6 py-4 text-white">
                  <span className="text-[14.5px] font-semibold">Net à reverser</span>
                  <span className="num text-[22px] font-bold tracking-[-0.03em]">{eur(st.net, true)}</span>
                </div>
                <div className="px-6 py-3 text-[12px] text-faint">Touchez une ligne pour voir sa formule et sa source.</div>
              </>
            )}
            {tab === 'biens' && (
              <div className="border-t border-line">
                <LotTable lines={lines} place={place} />
                <div className="space-y-2 border-t border-line px-6 py-4 text-[13.5px]">
                  <div className="text-[13px] font-semibold">Locataires et charges refacturables</div>
                  {lines
                    .filter((l) => l.lot.tenantId)
                    .map((l) => {
                      const t = tenants.find((x) => x.id === l.lot.tenantId)
                      const bal = r2(input.echeances.filter((e) => e.tenantId === l.lot.tenantId && e.due <= TODAY).reduce((a, e) => a + dueOf(e), 0))
                      return <Kv key={l.lot.id} k={`${t?.firstName} ${t?.lastName} · ${l.lot.number}`} v={bal > 0 ? `doit ${eur(bal, true)}` : 'à jour'} tone={bal > 0 ? 'crit' : undefined} />
                    })}
                  {recup.map((x) => (
                    <Kv key={x.id} k={`${x.label} (récupérable)`} v={eur(x.amount, true)} />
                  ))}
                  {recup.length === 0 && <div className="text-[12.5px] text-faint">Aucune charge refacturable sur la période.</div>}
                </div>
              </div>
            )}
            {tab === 'controles' && (
              <div className="border-t border-line px-6 py-4">
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-frost px-3 py-1.5 text-[12px] font-semibold text-electric">
                    <Cpu size={13} /> Calcul déterministe · aucune IA
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-mist px-3 py-1.5 font-mono text-[12px] text-body" title="Mêmes entrées → même empreinte">
                    Empreinte {fp}
                  </span>
                </div>
                <div className="space-y-3">
                  {checks.map((c) => (
                    <div key={c.label} className="flex items-start gap-2.5">
                      {c.ok ? <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-ok" /> : <XCircle size={17} className="mt-0.5 shrink-0 text-crit" />}
                      <div className="min-w-0 flex-1">
                        <div className="text-[13.5px] font-semibold">{c.label}</div>
                        <div className="text-[12.5px] leading-relaxed text-muted">{c.detail}</div>
                      </div>
                      {c.action}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {tab === 'corrections' && (
              <div className="border-t border-line px-6 py-4">
                <div className="flex items-center justify-between">
                  <p className="text-[12.5px] text-muted">Rien n’est modifié ni supprimé : une correction s’ajoute, et s’annule par une contre-écriture.</p>
                  <Button size="sm" icon={<Plus size={14} />} onClick={() => setNewCorr(true)}>
                    Corriger un montant
                  </Button>
                </div>
                <div className="mt-3 space-y-2">
                  {ownerCorr.length === 0 && <div className="rounded-xl bg-mist p-3 text-[13px] text-muted">Aucune correction pour ce propriétaire.</div>}
                  {ownerCorr.map((c) => {
                    const reversed = ownerCorr.some((x) => x.reversesId === c.id)
                    return (
                      <div key={c.id} className={cn('rounded-xl border border-line p-3', reversed && 'opacity-55')}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13.5px] font-semibold">
                            <span className="mr-1.5 font-mono text-[11px] text-faint">{c.id}</span>
                            {c.label}
                          </span>
                          <span className={cn('num text-[13.5px] font-bold', c.amount < 0 ? 'text-crit' : 'text-ok')}>
                            {c.amount > 0 ? '+' : ''}
                            {eur(c.amount, true)}
                          </span>
                        </div>
                        <div className="mt-1 text-[12px] leading-relaxed text-muted">
                          {c.reason} · {c.author}, {fmtDate(c.date)}
                          {c.reversesId && ` · annule ${c.reversesId}`}
                          {reversed && ' · annulée'}
                        </div>
                        {!reversed && c.kind === 'correction' && (
                          <button onClick={() => setReverse(c.id)} className="mt-1.5 flex items-center gap-1 text-[12px] font-semibold text-brand">
                            <RotateCcw size={11} /> Contre-passer
                          </button>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
            {tab === 'mandat' && (
              <div className="space-y-2 border-t border-line px-6 py-4 text-[13.5px]">
                <Kv k="Taux" v={`${pct(mandate.rate, 2)} TTC (TVA ${mandate.vat} %)`} />
                <Kv k="Assiette" v={baseLabels[mandate.base]} />
                <Kv k="Plafond" v={mandate.cap ? `${eur(mandate.cap)} / lot / mois` : '—'} />
                <Kv k="Frais" v={mandate.fees.length ? mandate.fees.map((f) => f.label).join(', ') : '—'} />
                <Kv k="Reversement" v={`le ${mandate.reversementDay} du mois`} />
                {mandate.exceptions.length > 0 && <Kv k="Exceptions" v={mandate.exceptions.join(' · ')} />}
              </div>
            )}
          </div>
        </section>
      </div>

      <button onClick={() => setMigration(!migration)} className="flex items-center gap-1.5 text-[13px] font-semibold text-brand">
        <History size={14} /> {migration ? 'Masquer' : 'Afficher'} la reprise de données (soldes d’ouverture de la migration)
      </button>
      {migration && <Openings />}
      <CorrectionDialog open={newCorr} onClose={() => setNewCorr(false)} ownerId={ownerId} period={closed.includes(period) ? nextPeriod(period) : period} lots={st.lines.map((l) => ({ id: l.lot.id, label: place(l.lot.id) }))} />
      <ReverseDialog id={reverse} onClose={() => setReverse(null)} />
    </div>
  )
}

const nextPeriod = (p: string) => {
  const [y, m] = p.split('-').map(Number)
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
}

function Step({ n, label, amount, formula, source, muted }: { n: number; label: string; amount: number; formula: string; source: string; muted?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <button onClick={() => setOpen(!open)} className="block w-full px-6 py-3.5 text-left hover:bg-mist/70">
      <div className="flex items-center gap-3">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-frost text-[11px] font-bold text-brand">{n}</span>
        <span className={cn('min-w-0 flex-1 text-[14px]', muted ? 'text-muted' : 'font-semibold text-ink')}>{label}</span>
        <span className={cn('num text-[14.5px] font-bold', muted ? 'text-muted' : amount < 0 ? 'text-ink' : 'text-ink')}>
          {amount < 0 ? '− ' : ''}
          {eur(Math.abs(amount), true)}
        </span>
        <ChevronDown size={15} className={cn('text-faint transition-transform', open && 'rotate-180')} />
      </div>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="mt-2 ml-9 rounded-xl bg-mist px-3 py-2 text-[12.5px] leading-relaxed text-body">
              {formula}
              <div className="mt-1 flex items-center gap-1 text-[11.5px] font-semibold text-muted">
                <FileText size={11} /> Source : {source}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </button>
  )
}

function LotTable({ lines, place }: { lines: LotStatement[]; place: (id: string) => string }) {
  return (
    <div className="overflow-x-auto border-t border-line">
      <table className="w-full text-[12.5px]">
        <thead>
          <tr className="text-left text-faint">
            {['Lot', 'Encaissé', 'Assiette', 'Honor.', 'Déduct.', 'Net'].map((h) => (
              <th key={h} className={cn('px-3 py-2.5 font-semibold', h !== 'Lot' && 'text-right')}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.lot.id} className="border-t border-line">
              <td className="px-3 py-2.5 font-medium">
                {place(l.lot.id)}
                {l.collected < l.called && <span className="block text-[11px] font-normal text-crit">appelé {eur(l.called)}</span>}
              </td>
              <td className={cn('num px-3 py-2.5 text-right', l.collected < l.called && 'font-semibold text-crit')}>{eur(l.collected)}</td>
              <td className="num px-3 py-2.5 text-right">{eur(l.base)}</td>
              <td className="num px-3 py-2.5 text-right">
                {eur(l.commission, true)}
                {l.capped && <span className="ml-1 text-[10px] font-bold text-warn">PLAF.</span>}
              </td>
              <td className="num px-3 py-2.5 text-right">{eur(l.fees.reduce((a, f) => a + f.amount, 0) + l.expenses.reduce((a, x) => a + x.amount, 0), true)}</td>
              <td className="num px-3 py-2.5 text-right font-bold">{eur(l.net, true)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Kv({ k, v, tone }: { k: string; v: string; tone?: 'crit' }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className="text-muted">{k}</span>
      <span className={cn('num text-right font-medium', tone === 'crit' ? 'text-crit' : 'text-ink')}>{v}</span>
    </div>
  )
}

function Openings() {
  const openings = useStore((s) => s.openingBalances)
  const owners = useStore((s) => s.owners)
  const tenants = useStore((s) => s.tenants)
  const name = (o: (typeof openings)[number]) => (o.account === 'proprietaire' ? owners.find((x) => x.id === o.personId)?.name : (() => { const t = tenants.find((x) => x.id === o.personId); return t ? `${t.firstName} ${t.lastName}` : o.personId })())
  const acc = { proprietaire: '467 · Propriétaire', locataire: '411 · Locataire', depot: '165 · Dépôt de garantie' }
  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-4">
        <div>
          <div className="text-[15px] font-bold">Soldes d’ouverture repris à la migration</div>
          <div className="text-[12.5px] text-muted">Au 30 avril 2026 · chaque solde renvoie à la ligne du fichier importé</div>
        </div>
        <Status tone={openings.every((o) => o.checked) ? 'ok' : 'warn'}>
          {openings.filter((o) => o.checked).length}/{openings.length} contrôlés
        </Status>
      </div>
      {openings.map((o) => (
        <div key={o.id} className="flex items-center gap-4 border-b border-line px-6 py-3 last:border-0">
          <span className="w-44 shrink-0 font-mono text-[11.5px] text-faint">{acc[o.account]}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[14px] font-semibold">{name(o)}</span>
            <span className="block truncate text-[12px] text-muted">{o.source}</span>
          </span>
          <span className="num text-[14px] font-bold">{eur(o.amount, true)}</span>
          {o.checked ? <Status tone="ok">Contrôlé</Status> : <Status tone="warn">Écart à justifier</Status>}
        </div>
      ))}
    </section>
  )
}

function CorrectionDialog({ open, onClose, ownerId, period, lots }: { open: boolean; onClose: () => void; ownerId: string; period: string; lots: { id: string; label: string }[] }) {
  const addCorrection = useStore((s) => s.addCorrection)
  const toast = useStore((s) => s.toast)
  const [label, setLabel] = useState('')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [lotId, setLotId] = useState('')
  const valid = label.trim() && amount && +amount !== 0 && reason.trim().length >= 10
  return (
    <Dialog open={open} onClose={onClose} width={520}>
      <div className="text-[13px] font-semibold text-brand">Écriture corrective · {monthLabel(period)}</div>
      <h2 className="mt-1 text-[22px] font-bold tracking-[-0.02em]">Corriger un montant</h2>
      <p className="mt-2 text-[13.5px] text-muted">La correction s’ajoute au relevé avec son motif et son auteur. Elle ne remplace rien.</p>
      <div className="mt-5 grid gap-4">
        <Field label="Libellé">
          <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Ex. Honoraires calculés sur le mauvais loyer" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Montant" hint="+ crédite le propriétaire, − le débite">
            <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} suffix="€" />
          </Field>
          <Field label="Lot concerné">
            <Select value={lotId} onChange={(e) => setLotId(e.target.value)}>
              <option value="">Tous / aucun</option>
              {lots.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Motif et justificatif" hint="Obligatoire · 10 caractères minimum">
          <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex. Mandat modifié au 1er octobre (avenant n° 2)" />
        </Field>
      </div>
      <div className="mt-6 flex justify-end gap-2">
        <Button onClick={onClose}>Annuler</Button>
        <Button
          variant="brand"
          disabled={!valid}
          onClick={() => {
            addCorrection({ period, ownerId, lotId: lotId || undefined, label: label.trim(), amount: +amount, reason: reason.trim(), kind: 'correction' })
            toast({ title: 'Correction enregistrée', description: 'Relevé recalculé · empreinte mise à jour', tone: 'success' })
            setLabel('')
            setAmount('')
            setReason('')
            onClose()
          }}
        >
          Enregistrer la correction
        </Button>
      </div>
    </Dialog>
  )
}

function ReverseDialog({ id, onClose }: { id: string | null; onClose: () => void }) {
  const c = useStore((s) => s.corrections.find((x) => x.id === id))
  const reverseCorrection = useStore((s) => s.reverseCorrection)
  const toast = useStore((s) => s.toast)
  const [reason, setReason] = useState('')
  return (
    <Dialog open={!!c} onClose={onClose} width={460}>
      {c && (
        <>
          <h2 className="text-[22px] font-bold tracking-[-0.02em]">Contre-passer {c.id}</h2>
          <p className="mt-2 text-[13.5px] text-muted">
            Une écriture de {eur(-c.amount, true)} annule « {c.label} ». L’original reste visible dans l’historique.
          </p>
          <Field label="Motif" className="mt-5">
            <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          <div className="mt-6 flex justify-end gap-2">
            <Button onClick={onClose}>Annuler</Button>
            <Button variant="brand" disabled={reason.trim().length < 5} onClick={() => (reverseCorrection(c.id, reason.trim()), toast({ title: 'Contre-passation enregistrée', tone: 'success' }), setReason(''), onClose())}>
              Contre-passer
            </Button>
          </div>
        </>
      )}
    </Dialog>
  )
}
