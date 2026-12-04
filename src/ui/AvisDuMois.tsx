/**
 * Avis d'échéance du mois (proposition C du canvas « Révisions de loyer et avis d'échéance ») :
 * une seule ligne dans À faire, un seul panneau en deux temps.
 * 1. Vérifier les révisions de loyer calculées par LocMate (voir l'avis, modifier les indices, valider).
 * 2. Télécharger les avis : un PDF par avis, au nom du locataire et du lot, ou tous d'un coup dans un dossier .zip.
 * Rien ne part depuis LocMate : l'agence transmet chaque avis à son locataire.
 */
import { Check, ChevronRight, Download, Eye, Loader2, Pencil } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { TODAY, addDays } from '../data/seed'
import type { Lease } from '../data/types'
import { FREQ_MONTHS, INDEX_LABEL, addMonths, reviseRent } from '../domain/lease'
import { eur, fmtDate, monthLabel } from '../lib/format'
import { avisHtml, docContext, type AvisDoc } from '../lib/financeDocs'
import { tenantCredits } from '../lib/corrections'
import { vatInvoiced } from '../lib/vat'
import { r2 } from '../lib/finance'
import { DownloadDeclined, downloadPdf, downloadPdfZip } from '../lib/avisPdf'
import { HtmlPrintPreview } from './LeasePrint'
import { nextAvis, rulesOf, type LeaseTask } from '../lib/leaseTasks'
import { autoIndices } from '../data/indices'
import { useStore } from '../store/store'
import { avisDates } from '../lib/monthCalendar'
import { Button, Input, Sheet } from './kit'
import { useLeaseTasks, type TaskSheetState } from './LeaseTasks'

const num = (x: number | string) => String(x).replace('.', ',')
const pctTxt = (x: number) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(2).replace('.', ',')} %`
const day = (iso: string) => fmtDate(iso, 'long').replace(/^1 /, '1er ')
const dayNoYear = (iso: string) => day(iso).replace(/ \d{4}$/, '')
const deMois = (iso: string) => {
  const m = monthLabel(iso.slice(0, 7)).replace(/ \d{4}$/, '')
  return /^[aoéèu]/i.test(m) ? `d’${m}` : `de ${m}`
}

interface Calc { ref: number; next: number; refPeriod: string; nextPeriod: string; published?: string; newRent: number; applied: number; floor?: boolean; oldDeposit: number; newDeposit: number }
function calcFor(l: Lease, date: string, over?: { ref: number; next: number }): Calc | null {
  const r = rulesOf(l)
  const auto = autoIndices(r.index, r.refPeriod, r.every, date < TODAY ? date : TODAY)
  const ref = over?.ref ?? r.refValue ?? auto?.ref.value
  const next = over?.next ?? auto?.next.value
  if (!ref || !next) return null
  const rev = reviseRent({ rent: l.rent, refIndex: ref, newIndex: next, method: 'meme_trimestre', floorPct: r.floorPct, capPct: r.capPct })
  if (!rev.ok) return null
  // Le dépôt de garantie suit la révision : même variation que le loyer
  const newDeposit = l.deposit && l.rent ? r2((l.deposit * rev.newRent) / l.rent) : l.deposit
  return { ref, next, refPeriod: auto?.ref.period ?? r.refPeriod ?? '', nextPeriod: auto?.next.period ?? '', published: auto?.next.published, newRent: rev.newRent, applied: rev.applied, floor: rev.floorApplied, oldDeposit: l.deposit, newDeposit }
}
/** Le bail tel qu'il sera une fois la révision validée (aperçu de l'avis avant validation). */
function withRevision(l: Lease, date: string, c: Calc): Lease {
  const terms = l.terms ? { ...l.terms, indexation: { ...l.terms.indexation, refValue: c.next, history: [...l.terms.indexation.history, { date, status: 'appliquee' as const, oldRent: l.rent, newRent: c.newRent, indexValue: c.next, by: '' }] } } : undefined
  const topUp = c.newDeposit - c.oldDeposit > 0.005 ? { date, oldDeposit: c.oldDeposit, newDeposit: c.newDeposit, amount: r2(c.newDeposit - c.oldDeposit), status: 'a_appeler' as const } : l.depositTopUp
  return { ...l, rent: c.newRent, deposit: c.newDeposit, depositTopUp: topUp, terms, lastIndexation: { date, oldRent: l.rent, newRent: c.newRent, refValue: c.ref, indexValue: c.next } }
}

type Rev = { key: string; t?: LeaseTask; l: Lease; who: string; where: string; index: string; calc: Calc | null; date: string; late: boolean; done?: { newRent: number; applied: number } }
type Av = { t: LeaseTask; l: Lease; who: string; where: string; doc: AvisDoc; total: number; file: string; waiting: boolean; rent: number; charges: number }

function useModel(over: Record<string, { ref: string; next: string }>) {
  const tasks = useLeaseTasks()
  const leases = useStore((s) => s.leases)
  const tenants = useStore((s) => s.tenants)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const agency = useStore((s) => s.agency)
  const echeances = useStore((s) => s.echeances)
  const expenses = useStore((s) => s.expenses)
  const corrections = useStore((s) => s.corrections)
  const owners = useStore((s) => s.owners)
  const done = useStore((s) => s.leaseTasksDone)
  const validated = useStore((s) => s.revisionsValidated)
  return useMemo(() => {
    const place = (lotId: string) => {
      const l = lots.find((x) => x.id === lotId)
      return l ? `${buildings.find((b) => b.id === l.buildingId)?.name ?? ''} · ${l.number}` : ''
    }
    const who = (l: Lease) => {
      const t = tenants.find((x) => x.id === l.tenantId)
      return t ? `${t.firstName} ${t.lastName}`.trim() : 'Locataire'
    }
    const pending: Rev[] = tasks
      .filter((t) => t.kind === 'indexation')
      .map((t) => {
        const l = leases.find((x) => x.id === t.leaseId)!
        const o = over[t.key]
        const ov = o && +o.ref.replace(',', '.') > 0 && +o.next.replace(',', '.') > 0 ? { ref: +o.ref.replace(',', '.'), next: +o.next.replace(',', '.') } : undefined
        return { key: t.key, t, l, who: who(l), where: place(l.lotId), index: INDEX_LABEL[rulesOf(l).index], calc: calcFor(l, t.date, ov), date: t.date, late: !!t.late }
      })
    const avisTasks = tasks.filter((t) => t.kind === 'avis')
    const avis: Av[] = avisTasks.map((t) => {
      const l0 = leases.find((x) => x.id === t.leaseId)!
      const line0 = nextAvis(l0, TODAY)!
      const rev = pending.find((r) => r.l.id === l0.id && r.date <= line0.periodEnd)
      // Avant validation, l'aperçu montre déjà l'avis avec la révision calculée
      const l = rev?.calc ? withRevision(l0, rev.date, rev.calc) : l0
      const line = nextAvis(l, TODAY)!
      const ten = tenants.find((x) => x.id === l.tenantId)
      const lot = lots.find((x) => x.id === l.lotId)
      const b = buildings.find((x) => x.id === lot?.buildingId)
      const r = rulesOf(l)
      const months = FREQ_MONTHS[r.frequency]
      const li = l.lastIndexation
      const revision = li && li.date <= line.periodEnd && li.date >= addMonths(line.periodStart, -months) ? { ...li, index: INDEX_LABEL[r.index], refPeriod: r.refPeriod || undefined } : undefined
      const vat = lot?.vat ? vatInvoiced(line.rent, line.charges, lot.vat, lots) : 0
      // Complément de dépôt de garantie après la révision : appelé une fois, avec cet avis
      const depositCall = l.depositTopUp?.status === 'a_appeler' ? l.depositTopUp.amount : 0
      // Sommes à la charge du locataire pas encore remboursées : sur son avis, les mêmes que sur le relevé du propriétaire
      const extras = expenses.filter((x) => x.lotId === l.lotId && x.nature === 'recuperable' && !x.reimbursedAt && !x.offAccount).map((x) => ({ label: x.label, date: x.date, amount: x.amount }))
      // Trop-perçu et sommes rendues au locataire : reportés par défaut sur cet avis, déduits du total (lib/corrections.ts)
      const credits = l.tenantId ? tenantCredits(echeances, corrections, l.tenantId, line.parts[0].from.slice(0, 7)) : []
      const total = r2(line.total + vat + depositCall + extras.reduce((a, x) => a + x.amount, 0) - credits.reduce((a, x) => a + x.amount, 0))
      const doc: AvisDoc = { ...(extras.length ? { extras } : {}), ...(credits.length ? { credits } : {}), ref: l.ref, tenant: ten, where: place(l.lotId), address: b?.address ?? '', periodFrom: line.parts[0].from, periodTo: line.parts[line.parts.length - 1].to, due: line.parts[0].from, parts: line.parts, periodDays: line.periodDays, prorata: line.prorata, rent: line.rent, charges: line.charges, vat, vatRate: vat ? lot?.vat?.rate : undefined, total, iban: agency.mandantIban, revision, ...(depositCall > 0 && l.depositTopUp ? { deposit: { amount: depositCall, oldDeposit: l.depositTopUp.oldDeposit, newDeposit: l.depositTopUp.newDeposit } } : {}), ...docContext({ echeances, owners, lots, buildings, done }, l, line.parts[0].from), ...(line.prorata ? { nextFull: { from: addDays(line.parts[line.parts.length - 1].to, 1), rent: r2(l.rent * months), charges: r2(l.charges * months) } } : {}) }
      return { t, l, who: who(l), where: place(l.lotId), doc, total, file: `${who(l)} · ${place(l.lotId).replace(' · ', ' ')}.pdf`, waiting: !!rev, rent: line.rent, charges: line.charges }
    })
    // Révisions déjà validées : repliées, annulables tant que l'avis n'est pas téléchargé
    const avisLeases = new Set(avisTasks.map((t) => t.leaseId))
    const doneRevs: Rev[] = Object.entries(validated)
      .filter(([, v]) => v.at === TODAY || avisLeases.has(v.leaseId))
      .map(([key, v]) => {
        const l = leases.find((x) => x.id === v.leaseId)!
        return { key, l, who: who(l), where: place(l.lotId), index: INDEX_LABEL[rulesOf(l).index], calc: null, date: v.date, late: v.date < TODAY, done: { newRent: v.newRent, applied: v.applied } }
      })
    const revs = [...pending, ...doneRevs].sort((a, b) => a.date.localeCompare(b.date))
    return { revs, nPending: pending.length, avis, agency }
  }, [tasks, leases, tenants, lots, buildings, agency, echeances, expenses, corrections, owners, done, validated, over])
}

export function AvisDuMoisSheet({ state, onClose }: { state: TaskSheetState; onClose: () => void }) {
  const [over, setOver] = useState<Record<string, { ref: string; next: string }>>({})
  const [edit, setEdit] = useState<string | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [busy, setBusy] = useState<{ key: string; done: number; total: number } | null>(null)
  const { revs, nPending, avis, agency } = useModel(over)
  const toast = useStore((s) => s.toast)
  const validateRevision = useStore((s) => s.validateRevision)
  const cancelRevision = useStore((s) => s.cancelRevision)
  const downloaded = useStore((s) => s.avisDownloaded)
  const markDownloaded = useStore((s) => s.markAvisDownloaded)
  const finishAvis = useStore((s) => s.finishAvis)
  const { send } = avisDates(useStore((s) => s.monthCalendar))
  // Ouvert depuis l'alerte des révisions (la semaine avant les avis) : les révisions seules
  const onlyRevs = state?.kind === 'indexation'
  const showAvis = !onlyRevs && avis.length > 0
  const first = avis[0]?.doc.periodFrom ?? revs[0]?.date ?? TODAY
  const ready = avis.filter((a) => !a.waiting)
  const waiting = avis.filter((a) => a.waiting)
  const toCheck = revs.filter((r) => !r.done)
  const isDl = (a: Av) => !!downloaded[a.t.key]
  const allDl = avis.length > 0 && !waiting.length && avis.every(isDl)
  const folder = `Avis ${deMois(first)} ${first.slice(0, 4)}`
  const avisOfLease = (leaseId: string) => avis.find((a) => a.l.id === leaseId)
  const pv = avis.find((a) => a.t.key === preview)

  // Fermer le panneau une fois tous les avis téléchargés : la tâche du mois est terminée
  const close = () => {
    if (showAvis && allDl) {
      finishAvis(avis.map((a) => ({ key: a.t.key, lotId: a.l.lotId })))
      toast({ title: `Avis ${deMois(first)} terminés`, description: `${avis.length} avis téléchargés · à transmettre à chaque locataire` })
    }
    setPreview(null)
    setEdit(null)
    onClose()
  }
  const downloadOne = async (a: Av) => {
    if (busy) return
    setBusy({ key: a.t.key, done: 0, total: 1 })
    try {
      await downloadPdf(avisHtml(a.doc, agency), a.file)
      markDownloaded([a.t.key])
      toast({ title: '1 avis téléchargé', description: a.file })
    } catch (e) {
      if (!(e instanceof DownloadDeclined)) toast({ title: 'Téléchargement impossible', description: 'Le PDF n’a pas pu être préparé' })
    }
    setBusy(null)
  }
  const downloadAll = async () => {
    if (busy || !ready.length) return
    if (ready.length === 1) return downloadOne(ready[0])
    setBusy({ key: 'all', done: 0, total: ready.length })
    try {
      await downloadPdfZip(
        ready.map((a) => ({ name: a.file, html: avisHtml(a.doc, agency) })),
        `${folder}.zip`,
        (done, total) => setBusy({ key: 'all', done, total }),
      )
      markDownloaded(ready.map((a) => a.t.key))
      toast({ title: `${ready.length} avis téléchargés`, description: `Dossier « ${folder}.zip » · un PDF par avis, au nom du locataire et du lot` })
    } catch (e) {
      if (!(e instanceof DownloadDeclined)) toast({ title: 'Téléchargement impossible', description: 'Les PDF n’ont pas pu être préparés' })
    }
    setBusy(null)
  }
  const validate = (r: Rev) => {
    const c = r.calc
    if (!c || !r.t) return
    validateRevision({ key: r.key, leaseId: r.l.id, date: r.date, oldRent: r.l.rent, newRent: c.newRent, applied: c.applied, refValue: c.ref, indexValue: c.next, byHand: !!over[r.key], oldDeposit: c.oldDeposit, newDeposit: c.newDeposit })
    setEdit(null)
  }

  // ── Une révision : le calcul de LocMate, à vérifier puis valider (ou modifier) ──
  const revCard = (r: Rev) => {
    const a = avisOfLease(r.l.id)
    if (r.done)
      return (
        <div key={r.key} className="flex items-center gap-3 rounded-2xl border border-line px-4 py-3" data-testid="rev-done">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ok-bg text-ok">
            <Check size={15} strokeWidth={3} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[14px] font-semibold">
              {r.who} · {r.where}
            </span>
            <span className="num block text-[12.5px] text-muted">
              {eur(r.done.newRent, true)} à partir du {dayNoYear(r.date)} · {pctTxt(r.done.applied)}
            </span>
          </span>
          {a && (
            <Button size="sm" icon={<Eye size={14} />} onClick={() => setPreview(a.t.key)}>
              Avis
            </Button>
          )}
          {!(a && isDl(a)) && (
            <button onClick={() => cancelRevision(r.key)} className="text-[12.5px] font-semibold text-muted hover:text-ink" data-testid="rev-cancel">
              Annuler
            </button>
          )}
        </div>
      )
    const c = r.calc
    const o = over[r.key] ?? { ref: c ? num(c.ref) : '', next: c ? num(c.next) : '' }
    return (
      <div key={r.key} className="rounded-2xl border border-line px-5 py-4" data-testid="rev-card">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate text-[15px] font-bold">
              {r.who} · {r.where}
            </div>
            <div className="text-[12.5px] text-muted">
              Révision au {day(r.date)} · bail {r.l.ref}
            </div>
          </div>
          {!r.late && <span className="shrink-0 text-[12.5px] font-semibold text-muted">dans {Math.max(0, Math.round((+new Date(r.date) - +new Date(TODAY)) / 864e5))} jours</span>}
        </div>
        {c ? (
          <>
            <div className="mt-3 flex items-end gap-5">
              <div>
                <div className="text-[11.5px] font-semibold text-muted">Loyer actuel</div>
                <div className="num text-[17px] font-semibold text-body">{eur(r.l.rent, true)}</div>
              </div>
              <ChevronRight size={18} className="mb-1.5 text-faint" />
              <div>
                <div className="text-[11.5px] font-semibold text-muted">Nouveau loyer</div>
                <div className="num text-[24px] leading-[1.1] font-extrabold tracking-[-0.02em] text-ink">{eur(c.newRent, true)}</div>
              </div>
              <div className="num mb-0.5 ml-auto text-right text-[13px] font-bold text-brand">
                {pctTxt(c.applied)}
                <span className="block text-[12px] font-medium text-muted">+ {eur(c.newRent - r.l.rent, true)} par mois</span>
              </div>
            </div>
            <div className="num mt-3 border-t border-line pt-2.5 text-[12.5px] text-muted">
              {r.index.split(' (')[0]} · {c.refPeriod} : <b className="text-body">{num(c.ref)}</b> → {c.nextPeriod} : <b className="text-body">{num(c.next)}</b>
              {over[r.key] ? ' · indices modifiés par vous' : c.published ? ` · lu par LocMate le ${fmtDate(c.published)}` : ''}
              {c.floor ? ' · plancher du bail appliqué' : ''}
              {c.newDeposit - c.oldDeposit > 0.005 ? ` · dépôt de garantie ${eur(c.oldDeposit, true)} → ${eur(c.newDeposit, true)}` : ''}
            </div>
          </>
        ) : (
          <div className="mt-3 text-[13px] text-muted">L’indice n’est pas encore publié : LocMate le lira dès sa parution.</div>
        )}
        {edit === r.key && (
          <div className="mt-3 grid grid-cols-2 gap-3" data-testid="rev-edit">
            <label className="block">
              <span className="mb-1.5 block text-[12.5px] font-semibold text-body">Indice de référence</span>
              <Input value={o.ref} onChange={(e) => setOver({ ...over, [r.key]: { ...o, ref: e.target.value } })} aria-label="Indice de référence" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[12.5px] font-semibold text-body">Nouvel indice</span>
              <Input value={o.next} onChange={(e) => setOver({ ...over, [r.key]: { ...o, next: e.target.value } })} aria-label="Nouvel indice" />
            </label>
          </div>
        )}
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <Button size="sm" variant="brand" disabled={!c} icon={<Check size={14} strokeWidth={3} />} onClick={() => validate(r)} data-testid="rev-validate">
            Valider
          </Button>
          <Button size="sm" icon={<Pencil size={13} />} onClick={() => setEdit(edit === r.key ? null : r.key)}>
            {edit === r.key ? 'Fermer' : 'Modifier'}
          </Button>
          {a && c && (
            <Button size="sm" variant="ghost" icon={<Eye size={14} />} onClick={() => setPreview(a.t.key)} data-testid="rev-preview">
              Voir l’avis {deMois(a.doc.periodFrom)}
            </Button>
          )}
        </div>
      </div>
    )
  }

  // ── Un avis : aperçu et téléchargement de son PDF ──
  const avisRow = (a: Av) => (
    <div key={a.t.key} className="flex items-center gap-3 py-2.5" data-testid="avis-row">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-semibold">
          {a.who} · {a.where}
        </span>
        <span className="num block truncate text-[12.5px] text-muted">
          {a.doc.revision ? `loyer révisé ${eur(a.doc.revision.oldRent)} → ${eur(a.doc.revision.newRent, true)}` : `loyer ${eur(a.rent)} + charges ${eur(a.charges)}`}
          {a.doc.deposit ? ` · complément de dépôt ${eur(a.doc.deposit.amount, true)}` : ''}
          {isDl(a) ? ' · téléchargé' : ''}
        </span>
      </span>
      <span className="num w-24 text-right text-[15px] font-bold">{eur(a.total, a.total % 1 !== 0)}</span>
      <button onClick={() => setPreview(a.t.key)} aria-label={`Aperçu de l’avis de ${a.who}`} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-frost hover:text-brand">
        <Eye size={16} />
      </button>
      <button onClick={() => downloadOne(a)} disabled={!!busy} aria-label={`Télécharger le PDF de ${a.who}`} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-frost hover:text-brand disabled:opacity-60" data-testid="avis-dl">
        {busy?.key === a.t.key ? <Loader2 size={16} className="animate-spin" /> : isDl(a) ? <Check size={16} className="text-ok" /> : <Download size={16} />}
      </button>
    </div>
  )
  const sectionHead = (n: ReactNode, title: string, sub: string, right?: ReactNode) => (
    <div className="flex items-center gap-3">
      {n !== null && <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-navy text-[13px] font-bold text-white">{n}</span>}
      <div className="min-w-0 flex-1">
        <div className="text-[16px] font-bold">{title}</div>
        <div className="text-[12.5px] text-muted">{sub}</div>
      </div>
      {right}
    </div>
  )
  const late = revs.filter((r) => r.late)
  const soon = revs.filter((r) => !r.late)
  const left = (xs: Rev[]) => xs.filter((r) => !r.done).length
  const groupHead = (label: string, xs: Rev[]) => (
    <div className="pt-1 text-[11.5px] font-bold tracking-[0.06em] text-faint uppercase">
      {label} · {left(xs) ? `${left(xs)} à vérifier` : 'tout est validé'}
    </div>
  )
  const canAll = toCheck.filter((r) => r.calc && r.t)
  const allBtn = canAll.length ? (
    <Button size="sm" onClick={() => canAll.forEach(validate)} data-testid="rev-all">
      Tout valider · {canAll.length}
    </Button>
  ) : undefined
  const dlLabel = busy?.key === 'all' ? `Préparation des PDF · ${busy.done}/${busy.total}` : ready.length === 1 ? 'Télécharger l’avis' : allDl ? `Télécharger à nouveau les ${ready.length} avis` : `Télécharger les ${ready.length} avis`
  const dlAll = (
    <Button variant={allDl ? 'secondary' : 'brand'} size="lg" icon={busy?.key === 'all' ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} disabled={!ready.length || !!busy} onClick={downloadAll} data-testid="dl-all">
      {dlLabel}
    </Button>
  )

  return (
    <Sheet
      open={!!state}
      onClose={close}
      width={640}
      title={showAvis ? `Avis d’échéance ${deMois(first)}` : 'Révisions de loyer à vérifier'}
      subtitle={showAvis ? `${avis.length} avis préparés par LocMate · période du ${day(first)}` : `${nPending} à vérifier${TODAY < send ? ` · avant les avis d’échéance du ${dayNoYear(send)}` : ''}`}
      footer={
        showAvis ? (
          <>
            <span className="mr-auto text-[12.5px] text-muted">
              Un PDF par avis, au nom du locataire et du lot{waiting.length ? ` · ${waiting.length} en attente` : ''}
            </span>
            {dlAll}
          </>
        ) : undefined
      }
    >
      <div className="space-y-7" data-testid={onlyRevs ? 'lease-task-indexation' : 'lease-task-avis'}>
        {onlyRevs && nPending > 0 && TODAY < send && (
          <p className="rounded-2xl bg-[#f6f8fc] px-4 py-3 text-[13px] text-body" data-testid="rev-week">
            Validez maintenant, ou le {dayNoYear(send)} avec les avis d’échéance : les révisions restantes seront alors en tête du panneau des avis.
          </p>
        )}
        {revs.length > 0 && (
          <section className="space-y-3" data-testid="c-revs">
            {sectionHead(onlyRevs ? (toCheck.length ? null : <Check size={14} strokeWidth={3} />) : toCheck.length ? 1 : <Check size={14} strokeWidth={3} />, toCheck.length ? `Vérifiez ${toCheck.length} révision${toCheck.length > 1 ? 's' : ''} de loyer` : 'Révisions de loyer validées', 'LocMate a lu les indices et calculé chaque nouveau loyer.', allBtn)}
            <div className="space-y-3">
              {late.length > 0 && groupHead('Date de révision déjà passée', late)}
              {late.map(revCard)}
              {soon.length > 0 && groupHead('Révision dans le mois qui vient', soon)}
              {soon.map(revCard)}
            </div>
          </section>
        )}
        {showAvis && (
          <section data-testid="c-ready">
            {sectionHead(
              revs.length ? 2 : null,
              allDl ? `Les ${avis.length} avis sont téléchargés` : `Téléchargez les ${ready.length} avis prêts`,
              allDl ? 'À transmettre à chaque locataire. Fermez ce panneau : les avis du mois sont terminés.' : waiting.length ? `${waiting.length} autres s’ajoutent dès que leur révision est validée.` : 'Tous les avis du mois sont prêts.',
            )}
            <div className="mt-2 divide-y divide-[#eef1f6]">{ready.map(avisRow)}</div>
          </section>
        )}
        {!showAvis && !revs.length && <div className="py-10 text-center text-[14px] text-muted">Rien à préparer pour le moment.</div>}
      </div>
      <HtmlPrintPreview
        html={pv ? avisHtml(pv.doc, agency) : ''}
        name={pv?.file ?? 'avis.pdf'}
        title={pv ? `Avis d’échéance ${deMois(pv.doc.periodFrom)}` : ''}
        sub={pv ? `${pv.who} · ${pv.where} · ${eur(pv.total, true)}${pv.waiting ? ' · révision à valider' : ''}` : ''}
        open={!!pv}
        onClose={() => setPreview(null)}
        extra={
          pv && !pv.waiting ? (
            <Button variant="secondary" icon={busy?.key === pv.t.key ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} disabled={!!busy} onClick={() => downloadOne(pv)}>
              <span className="hidden sm:inline">Télécharger le PDF</span>
            </Button>
          ) : (
            <span className="text-[13px] font-semibold text-warn">Validez la révision pour télécharger cet avis</span>
          )
        }
      />
    </Sheet>
  )
}
