import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, ChevronDown, Download, Info, Percent } from 'lucide-react'
import { useMemo, useState } from 'react'
import { PERIOD } from '../data/seed'
import type { Lot, LotUsage, VatConfig, VatRegime } from '../data/types'
import { lotStatement } from '../lib/finance'
import { eur, fmtDate, monthLabel } from '../lib/format'
import { useStatementInput } from '../lib/selectors'
import { REGIME_LABEL, USAGE_LABEL, VAT_RULES, VAT_SOURCE, effectiveRegime, usageOf, vatLine, vatOf, vatSummary } from '../lib/vat'
import { useStore } from '../store/store'
import { Button, Dialog, Field, Input, Pills, Select, Status, Textarea, cn } from './kit'

/**
 * TVA intégrée discrètement : une ligne quand le bien est exonéré, un aperçu quand il est taxable,
 * le détail et le paramétrage seulement à la demande.
 */

export const useVatOn = () => useStore((s) => s.features.tva)

const statusLabel = (collected: number, ttc: number) => (collected >= ttc ? 'Encaissé' : collected > 0 ? 'Encaissé en partie' : 'Non encaissé')

export function csvDownload(name: string, rows: (string | number)[][]) {
  const body = rows.map((r) => r.map((c) => (typeof c === 'number' ? String(c).replace('.', ',') : `"${String(c).replace(/"/g, '""')}"`)).join(';')).join('\n')
  try {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['﻿' + body], { type: 'text/csv;charset=utf-8' }))
    a.download = name
    a.click()
  } catch {}
}

// ── Fiche du bien ─────────────────────────────────────────────────
export function VatPanel({ lot }: { lot: Lot }) {
  const on = useVatOn()
  const lots = useStore((s) => s.lots)
  const echeances = useStore((s) => s.echeances)
  const log = useStore((s) => s.vatLog).filter((v) => v.lotId === lot.id)
  const [open, setOpen] = useState(false)
  const [edit, setEdit] = useState(false)
  if (!on) return null
  const cfg = vatOf(lot)
  const e = echeances.find((x) => x.lotId === lot.id && x.period === PERIOD)
  const line = vatLine(e, cfg, lots)
  const month = monthLabel(PERIOD)
  return (
    <section className="card p-7">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-[17px] font-bold">
          TVA{!line.exempt && <span className="font-medium text-muted">· {month}</span>}
        </h2>
        {line.check ? <Status tone="warn">À vérifier</Status> : line.exempt ? <Status tone="neutral">{REGIME_LABEL[line.regime] === 'Exonéré' ? 'Exonéré' : REGIME_LABEL[line.regime]}</Status> : <Status tone="brand">{line.rate} %</Status>}
      </div>

      {line.exempt ? (
        <p className="mt-2 text-[14px] text-muted">{USAGE_LABEL[usageOf(lot)]} · {cfg.regime === 'accessoire' ? 'suit la location principale' : 'aucune TVA sur le loyer'}.</p>
      ) : (
        <div className="mt-4 space-y-2.5 text-[14.5px]">
          <Row k="Loyer HT taxable" v={eur(line.base, true)} />
          <Row k="TVA facturée" v={eur(line.vat, true)} />
          <Row k="TVA exigible estimée" v={eur(line.vatDue, true)} strong />
          <Row k="Statut" v={statusLabel(line.collected, line.ttc)} />
          <p className="pt-1 text-[12px] text-faint">Estimation {cfg.exigibilite === 'encaissement' ? 'à l’encaissement' : 'd’après les débits'}, due par le propriétaire. Non validée fiscalement.</p>
        </div>
      )}

      <button onClick={() => setOpen(!open)} className="mt-4 flex items-center gap-1.5 text-[13.5px] font-semibold text-brand">
        Fiscalité & TVA <ChevronDown size={15} className={cn('transition-transform', open && 'rotate-180')} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="mt-3 space-y-2 rounded-2xl bg-mist p-4 text-[13.5px]">
              <Row k="Usage" v={USAGE_LABEL[usageOf(lot)]} />
              <Row k="Régime" v={REGIME_LABEL[cfg.regime]} />
              {cfg.optionSince && <Row k="Option depuis le" v={fmtDate(cfg.optionSince)} />}
              {!line.exempt && <Row k="Charges" v={cfg.charges === 'suit_loyer' ? 'Soumises comme le loyer' : 'Hors TVA'} />}
              {!line.exempt && <Row k="Exigibilité" v={cfg.exigibilite === 'encaissement' ? 'À l’encaissement' : 'D’après les débits'} />}
              <Row k="Statut" v={cfg.status === 'confirme' ? `Confirmé${cfg.by ? ` par ${cfg.by}` : ''}` : cfg.status === 'a_verifier' ? 'À vérifier' : 'Proposé par LocMate'} />
              {cfg.basis && <p className="pt-1 text-[12.5px] text-muted">{cfg.basis}</p>}
              {log.slice(0, 2).map((l) => (
                <p key={l.id} className="text-[12px] text-faint">
                  {fmtDate(l.date)} · {l.label} · {l.actor}
                </p>
              ))}
              <div className="flex items-center justify-between gap-3 pt-2">
                <span className="text-[11.5px] text-faint">{VAT_SOURCE}</span>
                <Button size="sm" onClick={() => setEdit(true)}>
                  Modifier
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <VatDialog lot={lot} open={edit} onClose={() => setEdit(false)} />
    </section>
  )
}

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className="text-muted">{k}</span>
      <span className={cn('num text-right', strong ? 'font-bold text-ink' : 'font-medium text-ink')}>{v}</span>
    </div>
  )
}

const REGIMES_BY_USAGE: Record<LotUsage, VatRegime[]> = {
  habitation: ['exonere', 'a_verifier'],
  meuble: ['exonere', 'a_verifier'],
  professionnel: ['exonere', 'option', 'a_verifier'],
  parking: ['taxable', 'accessoire', 'a_verifier'],
  parahotelier: ['parahotelier', 'a_verifier'],
  autre: ['exonere', 'taxable', 'a_verifier'],
}

export function VatDialog({ lot, open, onClose }: { lot: Lot; open: boolean; onClose: () => void }) {
  const lots = useStore((s) => s.lots)
  const setVat = useStore((s) => s.setVat)
  const toast = useStore((s) => s.toast)
  const cur = vatOf(lot)
  const [usage, setUsage] = useState<LotUsage>(usageOf(lot))
  const [regime, setRegime] = useState<VatRegime>(cur.regime)
  const [since, setSince] = useState(cur.optionSince ?? '2026-11-01')
  const [charges, setCharges] = useState(cur.charges)
  const [exig, setExig] = useState(cur.exigibilite)
  const [mainLotId, setMain] = useState(cur.mainLotId ?? '')
  const [reason, setReason] = useState('')
  const siblings = lots.filter((l) => l.buildingId === lot.buildingId && l.id !== lot.id && l.type !== 'Parking')
  const allowed = REGIMES_BY_USAGE[usage]
  const ok = reason.trim().length >= 10 && allowed.includes(regime) && (regime !== 'accessoire' || !!mainLotId)
  const save = () => {
    const cfg: VatConfig = { regime, rate: 20, charges, exigibilite: exig, status: regime === 'a_verifier' ? 'a_verifier' : 'confirme', basis: reason.trim(), optionSince: regime === 'option' ? since : undefined, mainLotId: regime === 'accessoire' ? mainLotId : undefined }
    setVat(lot.id, cfg, reason.trim(), `Régime TVA : ${REGIME_LABEL[regime]}${regime === 'option' ? ` dès le ${fmtDate(since)}` : ''}`)
    useStore.setState((s) => ({ lots: s.lots.map((l) => (l.id === lot.id ? { ...l, usage } : l)) }))
    toast({ title: 'Régime TVA enregistré', description: 'Appliqué aux prochaines échéances · les échéances passées ne changent pas' })
    onClose()
  }
  return (
    <Dialog open={open} onClose={onClose} width={520}>
      <h2 className="text-[22px] font-bold tracking-[-0.02em]">Fiscalité & TVA</h2>
      <p className="mt-1.5 text-[14px] text-muted">LocMate propose un régime selon l’usage du local. Vous le modifiez avec une justification, gardée dans l’historique.</p>
      <div className="mt-5 space-y-4">
        <Field label="Usage du local">
          <Select value={usage} onChange={(e) => (setUsage(e.target.value as LotUsage), setRegime(VAT_RULES[e.target.value as LotUsage].regime))}>
            {(Object.keys(USAGE_LABEL) as LotUsage[]).map((u) => (
              <option key={u} value={u}>
                {USAGE_LABEL[u]}
              </option>
            ))}
          </Select>
        </Field>
        <div className="text-[12.5px] text-muted">{VAT_RULES[usage].note}</div>
        <Pills value={regime} onChange={setRegime} items={allowed.map((r) => ({ value: r, label: REGIME_LABEL[r] }))} />
        {regime === 'option' && (
          <Field label="Date d’effet de l’option">
            <Input type="date" value={since} onChange={(e) => setSince(e.target.value)} />
          </Field>
        )}
        {regime === 'accessoire' && (
          <Field label="Location principale">
            <Select value={mainLotId} onChange={(e) => setMain(e.target.value)}>
              <option value="">Choisir le logement</option>
              {siblings.map((l) => (
                <option key={l.id} value={l.id}>
                  Lot {l.number} · {l.type}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {(regime === 'option' || regime === 'taxable') && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Charges">
              <Select value={charges} onChange={(e) => setCharges(e.target.value as VatConfig['charges'])}>
                <option value="suit_loyer">Soumises comme le loyer</option>
                <option value="hors_tva">Hors TVA</option>
              </Select>
            </Field>
            <Field label="Exigibilité">
              <Select value={exig} onChange={(e) => setExig(e.target.value as VatConfig['exigibilite'])}>
                <option value="encaissement">À l’encaissement</option>
                <option value="debits">D’après les débits</option>
              </Select>
            </Field>
          </div>
        )}
        <Field label="Justification">
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} placeholder="Ex. lettre d’option du bailleur du 3 octobre 2026" />
        </Field>
      </div>
      <div className="mt-4 flex gap-2 rounded-2xl bg-warn-bg/60 px-4 py-3 text-[12.5px] text-body">
        <Info size={14} className="mt-0.5 shrink-0 text-warn" /> S’applique aux prochaines échéances. Les échéances déjà émises conservent leur TVA. Règle à confirmer par un fiscaliste.
      </div>
      <Button variant="brand" className="mt-5 w-full" disabled={!ok} onClick={save}>
        Enregistrer
      </Button>
    </Dialog>
  )
}

// ── Vue globale (Finances → TVA) ────────────────────────────────────
const PERIODS = ['2026-10', '2026-09', '2026-08', '2026-07', '2026-06', '2026-05']

export function VatOverview() {
  const lots = useStore((s) => s.lots)
  const owners = useStore((s) => s.owners)
  const buildings = useStore((s) => s.buildings)
  const echeances = useStore((s) => s.echeances)
  const input = useStatementInput()
  const [period, setPeriod] = useState(PERIOD)
  const [ownerId, setOwner] = useState('')
  const [bId, setB] = useState('')
  const [pay, setPay] = useState<'tous' | 'encaisse' | 'partiel' | 'impaye'>('tous')

  const scope = useMemo(
    () =>
      lots.filter((l) => {
        if (ownerId && l.ownerId !== ownerId) return false
        if (bId && l.buildingId !== bId) return false
        if (pay === 'tous') return true
        const e = echeances.find((x) => x.lotId === l.id && x.period === period)
        if (!e) return false
        const ln = vatLine(e, vatOf(l), lots)
        return pay === 'encaisse' ? ln.collected >= ln.ttc : pay === 'partiel' ? ln.collected > 0 && ln.collected < ln.ttc : ln.collected === 0
      }),
    [lots, ownerId, bId, pay, period, echeances],
  )
  const sum = vatSummary(scope, echeances, period, lots)
  const fees = scope.reduce(
    (a, l) => {
      const st = lotStatement(input, l, period)
      return { ht: a.ht + st.commissionHT, vat: a.vat + st.commissionVAT }
    },
    { ht: 0, vat: 0 },
  )
  const taxableRows = sum.rows.filter((r) => !r.line.exempt)
  const issues = [
    ...lots.filter((l) => vatOf(l).status === 'a_verifier' || effectiveRegime(vatOf(l), lots) === 'a_verifier').map((l) => ({ lot: l, text: 'Régime à vérifier avant tout calcul' })),
    ...taxableRows.filter((r) => !owners.find((o) => o.id === r.lot.ownerId)?.vatNumber).map((r) => ({ lot: r.lot, text: 'Propriétaire sans numéro de TVA renseigné' })),
  ]
  const place = (l: Lot) => `${buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}`
  const ownerName = (id: string) => owners.find((o) => o.id === id)?.name ?? ''

  const exportCsv = () =>
    csvDownload(`locmate-tva-${period}.csv`, [
      ['Période', 'Propriétaire', 'N° TVA propriétaire', 'Bien', 'Usage', 'Régime', 'Taux', 'Loyer HT', 'Charges', 'Base taxable', 'TVA facturée', 'Encaissé TTC', 'TVA exigible estimée', 'Reste à encaisser'],
      ...sum.rows.map(({ lot, line }) => [period, ownerName(lot.ownerId), owners.find((o) => o.id === lot.ownerId)?.vatNumber ?? '', place(lot), USAGE_LABEL[usageOf(lot)], REGIME_LABEL[line.regime], line.rate, line.rentHT, line.charges, line.base, line.vat, line.collected, line.vatDue, line.remaining]),
    ])

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={period} onChange={(e) => setPeriod(e.target.value)} className="!h-10 !w-[160px] !text-[13.5px]">
          {PERIODS.map((p) => (
            <option key={p} value={p}>
              {monthLabel(p)}
            </option>
          ))}
        </Select>
        <Select value={ownerId} onChange={(e) => setOwner(e.target.value)} className="!h-10 !w-[220px] !text-[13.5px]">
          <option value="">Tous les propriétaires</option>
          {owners.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </Select>
        <Select value={bId} onChange={(e) => setB(e.target.value)} className="!h-10 !w-[200px] !text-[13.5px]">
          <option value="">Tous les immeubles</option>
          {buildings.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </Select>
        <Select value={pay} onChange={(e) => setPay(e.target.value as typeof pay)} className="!h-10 !w-[180px] !text-[13.5px]">
          <option value="tous">Tous les statuts</option>
          <option value="encaisse">Encaissés</option>
          <option value="partiel">Encaissés en partie</option>
          <option value="impaye">Non encaissés</option>
        </Select>
        <Button size="sm" className="ml-auto" icon={<Download size={14} />} onClick={exportCsv}>
          Export comptable
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
        <div className="card p-6">
          <div className="text-[13px] font-semibold text-muted">Pour le compte des propriétaires · loyers</div>
          <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4">
            <Kpi k="TVA facturée" v={eur(sum.invoiced)} />
            <Kpi k="TVA exigible estimée" v={eur(sum.due)} strong />
            <Kpi k="Loyers et charges taxables HT" v={eur(sum.taxableHT)} />
            <Kpi k="Loyers exonérés" v={eur(sum.exemptRent)} />
          </div>
        </div>
        <div className="card p-6">
          <div className="text-[13px] font-semibold text-muted">Agence · vos honoraires</div>
          <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4">
            <Kpi k="Honoraires HT" v={eur(fees.ht)} />
            <Kpi k="TVA collectée" v={eur(fees.vat)} strong />
          </div>
        </div>
      </div>
      <p className="flex items-start gap-2 text-[12.5px] text-muted">
        <Percent size={13} className="mt-0.5 shrink-0" /> Deux redevables distincts : la TVA des loyers est due par chaque propriétaire, celle des honoraires par l’agence. Montants estimés, à confirmer par le comptable.
      </p>

      {issues.length > 0 && (
        <div className="rounded-2xl bg-warn-bg/70 p-4">
          <div className="flex items-center gap-2 text-[13.5px] font-bold text-warn">
            <AlertTriangle size={15} /> {issues.length} point{issues.length > 1 ? 's' : ''} à vérifier
          </div>
          {issues.slice(0, 4).map((i, k) => (
            <div key={k} className="mt-1.5 text-[13px] text-body">
              {place(i.lot)} · {i.text}
            </div>
          ))}
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="grid grid-cols-[1.6fr_1fr_1fr_1fr_1fr] border-b border-line bg-mist/60 px-5 py-3 text-[12.5px] font-semibold text-muted">
          <span>Biens taxables</span>
          <span className="text-right">Base HT</span>
          <span className="text-right">TVA facturée</span>
          <span className="text-right">Exigible estimée</span>
          <span className="text-right">Statut</span>
        </div>
        {taxableRows.length === 0 && <div className="px-5 py-4 text-[13.5px] text-muted">Aucun bien taxable dans cette sélection : tous les loyers sont exonérés.</div>}
        {taxableRows.map(({ lot, line }) => (
          <div key={lot.id} className="grid grid-cols-[1.6fr_1fr_1fr_1fr_1fr] items-center border-b border-line px-5 py-3 text-[13.5px] last:border-0">
            <span className="min-w-0">
              <span className="block truncate font-semibold">{place(lot)}</span>
              <span className="block truncate text-[12px] text-muted">
                {ownerName(lot.ownerId)} · {REGIME_LABEL[line.regime]} {line.rate} %
              </span>
            </span>
            <span className="num text-right">{eur(line.base, true)}</span>
            <span className="num text-right">{eur(line.vat, true)}</span>
            <span className="num text-right font-semibold">{eur(line.vatDue, true)}</span>
            <span className="text-right text-[12.5px] text-muted">{statusLabel(line.collected, line.ttc)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function Kpi({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div>
      <div className="text-[12.5px] text-muted">{k}</div>
      <div className={cn('num mt-0.5 text-[20px] tracking-[-0.02em]', strong ? 'font-bold text-ink' : 'font-semibold text-body')}>{v}</div>
    </div>
  )
}

// ── Récapitulatif par propriétaire ────────────────────────────────
export function OwnerVatSummary({ ownerId, compact }: { ownerId: string; compact?: boolean }) {
  const on = useVatOn()
  const lots = useStore((s) => s.lots)
  const owners = useStore((s) => s.owners)
  const buildings = useStore((s) => s.buildings)
  const echeances = useStore((s) => s.echeances)
  if (!on) return null
  const owner = owners.find((o) => o.id === ownerId)!
  const mine = lots.filter((l) => l.ownerId === ownerId)
  const sum = vatSummary(mine, echeances, PERIOD, lots)
  const anyTaxable = sum.rows.some((r) => !r.line.exempt)
  const exportCsv = () =>
    csvDownload(`tva-${owner.name.replace(/\s+/g, '-').toLowerCase()}-${PERIOD}.csv`, [
      ['Propriétaire', owner.name, 'N° TVA', owner.vatNumber ?? 'non renseigné'],
      [],
      ['Bien', 'Régime', 'Taux', 'Loyer HT', 'Base taxable', 'TVA facturée', 'TVA exigible estimée'],
      ...sum.rows.map(({ lot, line }) => [`${buildings.find((b) => b.id === lot.buildingId)?.name} · ${lot.number}`, REGIME_LABEL[line.regime], line.rate, line.rentHT, line.base, line.vat, line.vatDue]),
      [],
      ['Total', '', '', '', sum.taxableHT, sum.invoiced, sum.due],
    ])
  if (!anyTaxable)
    return <div className={cn('text-[13.5px] text-muted', !compact && 'card p-5')}>TVA : tous les loyers de {compact ? 'vos biens' : 'ce propriétaire'} sont exonérés.</div>
  return (
    <div className={cn(!compact && 'card p-6')}>
      <div className="flex items-center justify-between gap-3">
        <div className="text-[15px] font-bold">TVA · {monthLabel(PERIOD)}</div>
        <Button size="sm" icon={<Download size={14} />} onClick={exportCsv}>
          Export
        </Button>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3">
        <Kpi k="Loyers et charges taxables HT" v={eur(sum.taxableHT)} />
        <Kpi k="Loyers exonérés" v={eur(sum.exemptRent)} />
        <Kpi k="TVA facturée" v={eur(sum.invoiced)} />
        <Kpi k="TVA exigible estimée" v={eur(sum.due)} strong />
      </div>
      <p className="mt-3 text-[12px] text-faint">Estimation à transmettre au comptable{owner.vatNumber ? ` · n° TVA ${owner.vatNumber}` : ' · n° TVA non renseigné'}.</p>
    </div>
  )
}
