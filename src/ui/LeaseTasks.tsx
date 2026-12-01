/**
 * Panneaux des tâches de bail ouverts depuis « À faire aujourd'hui » :
 * échéance du bail (décision), indexation (calcul vérifié puis courrier au locataire),
 * avis d'échéance (contrôle de chaque avis, aperçu PDF, envoi du PDF via l'app), attestation d'assurance (demande via l'app).
 */
import { ed } from '../lib/edition'
import { AlertTriangle, ArrowLeft, Check, ChevronRight, Send } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { START_DAY, TODAY, addDays, daysBetween } from '../data/seed'
import type { Lease } from '../data/types'
import { FREQ_MONTHS, INDEX_LABEL, addMonths, reviseRent } from '../domain/lease'
import { eur, fmtDate, monthLabel } from '../lib/format'
import { avisHtml, docContext, type AvisDoc } from '../lib/financeDocs'
import { vatInvoiced } from '../lib/vat'
import { r2 } from '../lib/finance'
import { HtmlPrintPreview } from './LeasePrint'
import { leaseTasks, nextAvis, rulesOf, type LeaseTask, type LeaseTaskKind } from '../lib/leaseTasks'
import { autoIndices } from '../data/indices'
import { ctxOf, render as renderTemplate, tenantVars } from '../lib/templates'
import { useStore } from '../store/store'
import { Button, Input, Sheet, Status, Textarea, cn } from './kit'
import { AvisDuMoisSheet } from './AvisDuMois'
import { avisDates } from '../lib/monthCalendar'

export function useLeaseTasks() {
  const leases = useStore((s) => s.leases)
  const tenants = useStore((s) => s.tenants)
  const done = useStore((s) => s.leaseTasksDone)
  const leadSetting = useStore((s) => s.avisLeadDays)
  const cal = useStore((s) => s.monthCalendar)
  // Les avis du mois suivant sont prêts au plus tard le jour d'envoi fixé dans le calendrier de l'agence
  const { send, nextPeriod } = avisDates(cal)
  const avisLeadDays = Math.max(leadSetting, Math.round((Date.parse(nextPeriod) - Date.parse(send)) / 864e5))
  const ins = useStore((s) => s.reminderRules.find((r) => r.id === 'assurance-1'))
  const insuranceLeadDays = ins?.enabled ? -ins.day : undefined
  return useMemo(() => leaseTasks({ leases, tenants, done, today: TODAY, avisLeadDays, insuranceLeadDays: insuranceLeadDays === 30 ? undefined : insuranceLeadDays, since: TODAY > START_DAY ? addDays(START_DAY, -14) : undefined }), [leases, tenants, done, avisLeadDays, insuranceLeadDays])
}

export type TaskSheetState = { kind: LeaseTaskKind; key?: string } | null

function usePlace() {
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  return (lotId: string) => {
    const l = lots.find((x) => x.id === lotId)
    return l ? `${buildings.find((b) => b.id === l.buildingId)?.name ?? ''} · ${l.number}` : ''
  }
}
const greet = (t?: { civility: string; lastName: string; firstName: string }) => (t ? `${t.civility === 'Mme' ? 'Madame' : 'Monsieur'} ${t.lastName || t.firstName},` : 'Madame, Monsieur,')
const pctTxt = (x: number) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(2).replace('.', ',')} %`

/** Avis d'échéance et révisions de loyer : un seul panneau (proposition C, ui/AvisDuMois) ; les autres tâches gardent le leur. */
export function LeaseTaskSheet(p: { state: TaskSheetState; onClose: () => void; onSwitch: (s: TaskSheetState) => void }) {
  const c = p.state?.kind === 'indexation' || p.state?.kind === 'avis'
  return (
    <>
      <AvisDuMoisSheet state={c ? p.state : null} onClose={p.onClose} />
      <LeaseTaskSheetV1 {...p} state={c ? null : p.state} />
    </>
  )
}

function LeaseTaskSheetV1({ state, onClose, onSwitch }: { state: TaskSheetState; onClose: () => void; onSwitch: (s: TaskSheetState) => void }) {
  const tasks = useLeaseTasks()
  const title = { echeance: 'Bail à échéance', indexation: 'Indexation à appliquer', avis: 'Avis d’échéance à envoyer', assurance: 'Attestations d’assurance' }[state?.kind ?? 'avis']
  const avisLead = useStore((s) => s.avisLeadDays)
  const insLead = -(useStore((s) => s.reminderRules.find((r) => r.id === 'assurance-1'))?.day ?? -30)
  const list = tasks.filter((t) => t.kind === state?.kind && (!state?.key || t.key === state.key))
  return (
    <Sheet open={!!state} onClose={onClose} width={620} title={title} subtitle={state?.kind === 'echeance' ? 'Affiché dès l’alerte de préavis, jusqu’à la fin du bail' : state?.kind === 'indexation' ? `${list.length} à traiter · affichées un mois avant la date anniversaire` : state?.kind === 'avis' ? `${list.length} avis · envoyés ${avisLead} jours avant chaque période` : state?.kind === 'assurance' ? `${list.length} à demander · attestation annuelle du locataire, signalée ${insLead} jours avant l’expiration` : `${list.length} à traiter`}>
      <div data-testid={`lease-task-${state?.kind}`}>
        {state?.kind === 'echeance' && list[0] && <Echeance task={list[0]} onClose={onClose} />}
        {state?.kind === 'echeance' && !list[0] && <Empty />}
        {state?.kind === 'indexation' && <Indexations tasks={list} />}
        {state?.kind === 'avis' && <Avis tasks={list} pending={tasks.filter((t) => t.kind === 'indexation')} onIndex={() => onSwitch({ kind: 'indexation' })} />}
        {state?.kind === 'assurance' && <Assurance tasks={list} />}
      </div>
    </Sheet>
  )
}

function Empty() {
  return (
    <div className="flex items-center gap-2 rounded-2xl bg-ok-bg px-4 py-3 text-[14px] font-medium text-ok">
      <Check size={16} strokeWidth={3} /> Tout est traité.
    </div>
  )
}

function Head({ lease, sub }: { lease: Lease; sub?: string }) {
  const place = usePlace()
  const t = useStore((s) => s.tenants.find((x) => x.id === lease.tenantId))
  return (
    <div className="rounded-2xl bg-[#f6f8fc] px-4 py-3">
      <div className="text-[15px] font-bold">
        {t ? `${t.firstName} ${t.lastName}`.trim() : 'Locataire'} · {place(lease.lotId)}
      </div>
      <div className="text-[12.5px] text-muted">{sub ?? `Bail ${lease.ref} · loyer ${eur(lease.rent)} + ${eur(lease.charges)} de charges`}</div>
    </div>
  )
}

function Echeance({ task, onClose }: { task: LeaseTask; onClose: () => void }) {
  const nav = useNavigate()
  const lease = useStore((s) => s.leases.find((l) => l.id === task.leaseId))!
  const mark = useStore((s) => s.markLeaseTask)
  const toast = useStore((s) => s.toast)
  const r = rulesOf(lease)
  const [pick, setPick] = useState<'renew' | 'conge' | 'tacite'>('renew')
  const lateBy = Math.round((+new Date(TODAY) - +new Date(task.deadline!)) / 864e5)
  const record = () => {
    if (pick === 'renew') return mark(task.key, 'Renouvellement préparé'), nav(`/bail?lot=${lease.lotId}&from=${lease.id}`)
    if (pick === 'conge') return mark(task.key, 'Congé décidé'), toast({ title: 'Décision enregistrée', description: 'Congé à envoyer en recommandé avec accusé de réception' }), onClose()
    mark(task.key, 'Reconduction tacite')
    toast({ title: 'Décision enregistrée', description: 'Le bail se reconduira tacitement' })
    onClose()
  }
  const choices = [
    ['renew', 'Renouveler le bail', 'Ouvre le renouvellement, déjà prérempli à partir du contrat.'],
    ['conge', 'Donner congé', 'La lettre recommandée est à envoyer hors de LocMate ; la date est notée.'],
    ['tacite', 'Laisser se reconduire', 'Le bail se renouvelle tacitement aux mêmes conditions.'],
  ] as const
  return (
    <div className="space-y-4">
      <Head lease={lease} sub={`Bail ${lease.ref} · fin le ${fmtDate(task.date)} · préavis de ${r.notice} mois`} />
      <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
        <Status tone={task.late ? 'crit' : 'warn'}>Décision avant le {fmtDate(task.deadline!)}</Status>
        {task.late ? `date limite du préavis dépassée de ${lateBy} jours : sans accord, le bail se reconduit tacitement` : `alerte depuis le ${fmtDate(task.from)}`}
      </div>
      <div className="text-[13px] font-semibold">Que faire de ce bail ?</div>
      <div className="grid gap-2" role="radiogroup">
        {choices.map(([k, t, d]) => (
          <button key={k} role="radio" aria-checked={pick === k} onClick={() => setPick(k)} className={cn('rounded-xl border px-4 py-3 text-left transition', pick === k ? 'border-brand bg-[#f3f7ff] shadow-[0_0_0_3px_rgba(31,107,255,0.12)]' : 'border-[#dfe4ee] bg-white hover:border-[#c3d6fb]')}>
            <span className="block text-[15px] font-semibold">{t}</span>
            <span className="block text-[12.5px] text-muted">{d}</span>
          </button>
        ))}
      </div>
      <Button variant="brand" onClick={record} data-testid="record-decision">
        Enregistrer la décision
      </Button>
    </div>
  )
}

function Indexations({ tasks }: { tasks: LeaseTask[] }) {
  const [sel, setSel] = useState<string | null>(tasks[0]?.key ?? null)
  const leases = useStore((s) => s.leases)
  const place = usePlace()
  const task = tasks.find((t) => t.key === sel)
  if (!tasks.length) return <Empty />
  if (task) return <IndexForm key={task.key} task={task} onBack={tasks.length > 1 ? () => setSel(null) : undefined} onDone={() => setSel(null)} />
  return (
    <div className="divide-y divide-line rounded-2xl border border-line" data-testid="index-list">
      {tasks.map((t) => {
        const l = leases.find((x) => x.id === t.leaseId)!
        return (
          <button key={t.key} onClick={() => setSel(t.key)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-mist/50">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold">{place(t.lotId)}</span>
              <span className="block text-[13px] text-muted">
                Révision au {fmtDate(t.date)} · {INDEX_LABEL[rulesOf(l).index]} · {(() => {
                  const c = computeIndexation(l, t.date)
                  return c?.ok ? <b className="text-ink">{eur(l.rent)} → {eur(c.newRent)} ({pctTxt(c.applied)})</b> : `loyer actuel ${eur(l.rent)} · indices à saisir`
                })()}
              </span>
            </span>
            {t.late ? <Status tone="crit">À appliquer</Status> : <Status tone="warn">Dans {Math.max(0, Math.round((+new Date(t.date) - +new Date(TODAY)) / 864e5))} j</Status>}
            <ChevronRight size={16} className="text-faint" />
          </button>
        )
      })}
    </div>
  )
}

/** Calcul automatique d'une indexation (indices récupérés), pour la liste et le formulaire. */
function computeIndexation(l: Lease, date: string) {
  const r = rulesOf(l)
  // Indice connu à la date de révision (ou aujourd'hui si la révision est à venir)
  const auto = autoIndices(r.index, r.refPeriod, r.every, date < TODAY ? date : TODAY)
  const refIndex = r.refValue ?? auto?.ref.value
  if (!refIndex || !auto) return null
  return reviseRent({ rent: l.rent, refIndex, newIndex: auto.next.value, method: 'meme_trimestre', floorPct: r.floorPct, capPct: r.capPct })
}

function IndexForm({ task, onBack, onDone }: { task: LeaseTask; onBack?: () => void; onDone: () => void }) {
  const lease = useStore((s) => s.leases.find((l) => l.id === task.leaseId))!
  const tenant = useStore((s) => s.tenants.find((t) => t.id === lease.tenantId))
  const agency = useStore((s) => s.agency)
  const apply = useStore((s) => s.applyIndexation)
  const toast = useStore((s) => s.toast)
  const r = rulesOf(lease)
  // Calcul automatique : les indices sont récupérés par LocMate, l'agence vérifie et valide
  const auto = autoIndices(r.index, r.refPeriod, r.every, task.date < TODAY ? task.date : TODAY)
  const [ref, setRef] = useState(r.refValue ? String(r.refValue) : auto ? String(auto.ref.value) : '')
  const [next, setNext] = useState(auto ? String(auto.next.value) : '')
  const [edit, setEdit] = useState(!auto)
  const [confirmDown, setConfirmDown] = useState(false)
  const rev = ref && next ? reviseRent({ rent: lease.rent, refIndex: +ref.replace(',', '.'), newIndex: +next.replace(',', '.'), method: 'meme_trimestre', floorPct: r.floorPct, capPct: r.capPct }) : null
  const ok = rev && rev.ok ? rev : null
  // Le dépôt de garantie est indexé comme le loyer : même variation, complément à appeler (ou trop-perçu)
  const oldDeposit = lease.deposit
  const newDeposit = ok && lease.rent ? r2((oldDeposit * ok.newRent) / lease.rent) : oldDeposit
  const depositDiff = r2(newDeposit - oldDeposit)
  const letterAuto = ok
    ? `${greet(tenant)}\n\nConformément à la clause d’indexation de votre bail (${INDEX_LABEL[r.index]}), votre loyer est révisé au ${fmtDate(task.date, 'long')}.\nIndice de référence : ${ref.replace('.', ',')}${r.refPeriod ? ` (${r.refPeriod})` : ''} · nouvel indice : ${next.replace('.', ',')} · variation appliquée : ${pctTxt(ok.applied)}${ok.floorApplied ? ` (plancher de ${r.floorPct} % prévu au bail)` : ''}.\nLoyer mensuel : ${eur(lease.rent, true)} → ${eur(ok.newRent, true)} à compter du ${fmtDate(task.date, 'long')}. Les charges sont inchangées.\n${oldDeposit ? `Dépôt de garantie indexé de la même façon : ${eur(oldDeposit, true)} → ${eur(newDeposit, true)}${depositDiff > 0 ? `, soit un complément de ${eur(depositDiff, true)} appelé avec votre prochain avis d’échéance` : depositDiff < 0 ? `, soit ${eur(-depositDiff, true)} qui vous seront remboursés` : ''}.\n` : ''}\nVos prochains avis d’échéance tiendront compte de ce montant.\n\nBien cordialement,\n${agency.name}`
    : ''
  const [letter, setLetter] = useState<string | null>(null)
  const text = letter ?? letterAuto
  const canSend = !!ok && (!ok.needsValidation || confirmDown) && text.trim().length > 20
  return (
    <div className="space-y-4" data-testid="index-form">
      {onBack && (
        <button onClick={onBack} className="text-[13px] font-semibold text-brand">
          ← Toutes les indexations
        </button>
      )}
      <Head lease={lease} sub={`Bail ${lease.ref} · loyer ${eur(lease.rent)} + ${eur(lease.charges)} de charges · révision au ${fmtDate(task.date)}`} />
      {auto && (
        <div className="rounded-2xl border border-line px-4 py-3 text-[13.5px]" data-testid="index-auto">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <b>Calcul automatique</b>
            <button onClick={() => setEdit(!edit)} className="text-[12.5px] font-semibold text-brand">
              {edit ? 'Masquer les indices' : 'Corriger un indice'}
            </button>
          </div>
          <div className="num mt-1 text-body">
            {INDEX_LABEL[r.index]} : indice de référence {r.refValue ? `${String(r.refValue).replace('.', ',')} (inscrit au bail)` : `${auto.ref.period} = ${String(auto.ref.value).replace('.', ',')}`} · nouvel indice {auto.next.period} = {String(auto.next.value).replace('.', ',')}, publié le {fmtDate(auto.next.published)}
          </div>
          <div className="text-[12px] text-muted">
            {auto.fromBail ? 'Trimestre de référence inscrit au bail.' : 'Bail repris sans trimestre de référence : dernier indice publié à la date de révision, trimestre à confirmer sur le bail.'} Valeurs de démonstration ; dans le MVP, récupérées automatiquement à leur publication officielle.
          </div>
        </div>
      )}
      {edit && (
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold text-body">Indice de référence{r.refPeriod ? ` (${r.refPeriod})` : ''}</span>
          <Input value={ref} onChange={(e) => (setRef(e.target.value), setLetter(null))} placeholder="Ex. 145,17" aria-label="Indice de référence" />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold text-body">Nouvel indice (même trimestre)</span>
          <Input value={next} onChange={(e) => (setNext(e.target.value), setLetter(null))} placeholder="Publié par l’INSEE" aria-label="Nouvel indice" />
        </label>
      </div>
      )}
      {edit && <p className="-mt-2 text-[12px] text-muted">
        Valeurs publiées par l’INSEE : LocMate n’en invente aucune. {INDEX_LABEL[r.index]} · tous les {r.every} mois{r.floorPct !== undefined ? ` · plancher ${r.floorPct} %` : ''}
        {r.capPct !== undefined ? ` · plafond ${r.capPct} %` : ''}
        {!lease.terms && ' · bail repris : vérifiez l’indice prévu au contrat'}
      </p>}
      {ok && (
        <div className="rounded-2xl bg-[linear-gradient(120deg,#eef4ff,#e3ecff)] px-4 py-3 text-[14px]" data-testid="index-result">
          <div className="text-[20px] font-extrabold tracking-[-0.02em] text-ink">
            {eur(lease.rent, true)} → {eur(ok.newRent, true)} <span className="text-[13px] font-bold text-brand">{pctTxt(ok.applied)}</span>
          </div>
          <ul className="mt-1 space-y-0.5 text-[13px] text-body">
            {ok.explain.map((x) => (
              <li key={x}>· {x}</li>
            ))}
          </ul>
          {ok.needsValidation && (
            <label className="mt-2 flex items-start gap-2 text-[13px] font-medium text-warn">
              <input type="checkbox" checked={confirmDown} onChange={(e) => setConfirmDown(e.target.checked)} className="mt-0.5 accent-[#1f6bff]" /> L’indice baisse et le bail ne prévoit pas de plancher : je confirme la baisse du loyer.
            </label>
          )}
        </div>
      )}
      {ok && (
        <div data-testid="index-next-avis">
          <div className="mb-1.5 text-[13px] font-semibold">Prochains avis d’échéance, à partir du {fmtDate(task.date)}</div>
          <table className="w-full border-y border-line text-[13.5px]">
            <tbody>
              <tr className="border-b border-line">
                <td className="py-2">Ancien loyer</td>
                <td className="num py-2 text-right">{eur(lease.rent, true)}</td>
              </tr>
              <tr className="border-b border-line">
                <td className="py-2">
                  Indexation {INDEX_LABEL[r.index]} {pctTxt(ok.applied)}
                  {ok.floorApplied ? ' (plancher du bail)' : ok.capApplied ? ' (plafond du bail)' : ''}
                </td>
                <td className="num py-2 text-right">{ok.newRent - lease.rent >= 0 ? '+' : '−'} {eur(Math.abs(ok.newRent - lease.rent), true)}</td>
              </tr>
              <tr className="border-b border-line font-semibold">
                <td className="py-2">Nouveau loyer</td>
                <td className="num py-2 text-right">{eur(ok.newRent, true)}</td>
              </tr>
              <tr className="border-b border-line">
                <td className="py-2 text-muted">Provisions sur charges (inchangées)</td>
                <td className="num py-2 text-right text-muted">{eur(lease.charges, true)}</td>
              </tr>
              <tr className="font-bold">
                <td className="py-2">Total mensuel appelé</td>
                <td className="num py-2 text-right">{eur(ok.newRent + lease.charges, true)}</td>
              </tr>
              {oldDeposit > 0 && (
                <>
                  <tr className="border-t border-line" data-testid="index-deposit">
                    <td className="py-2">Dépôt de garantie indexé {pctTxt(ok.applied)}</td>
                    <td className="num py-2 text-right">
                      {eur(oldDeposit, true)} → {eur(newDeposit, true)}
                    </td>
                  </tr>
                  <tr className="font-semibold">
                    <td className="py-2">{depositDiff >= 0 ? 'Complément de dépôt à appeler (une fois, avec le prochain avis)' : 'Trop-perçu de dépôt à rembourser au locataire'}</td>
                    <td className="num py-2 text-right">{eur(Math.abs(depositDiff), true)}</td>
                  </tr>
                </>
              )}
            </tbody>
          </table>
          <div className="mt-1 text-[12px] text-muted">Le premier avis après la révision reprend ce détail (ancien loyer, indices, nouveau loyer) ; les suivants appellent le nouveau loyer.</div>
        </div>
      )}
      {ok && (
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold text-body">{ed('Courrier envoyé au locataire via l’app', 'Courrier envoyé au locataire par e-mail')}</span>
          <Textarea rows={9} value={text} onChange={(e) => setLetter(e.target.value)} aria-label="Courrier d’indexation" />
        </label>
      )}
      <Button
        variant="brand"
        size="lg"
        disabled={!canSend}
        onClick={() => {
          apply({ key: task.key, leaseId: lease.id, date: task.date, oldRent: lease.rent, newRent: ok!.newRent, refValue: +ref.replace(',', '.'), indexValue: +next.replace(',', '.'), letter: text, oldDeposit, newDeposit })
          toast({ title: 'Indexation appliquée', description: `Nouveau loyer ${eur(ok!.newRent, true)}${depositDiff ? ` · dépôt ${eur(newDeposit, true)}` : ''} · ${ed('courrier envoyé via l’app', 'courrier envoyé par e-mail')}` })
          onDone()
        }}
        data-testid="apply-index"
      >
        Vérifié · valider le nouveau loyer et envoyer au locataire
      </Button>
    </div>
  )
}

type AvisCheck = 'ok' | 'verifier' | 'bloque'
const CHECK_META: Record<AvisCheck, { label: string; tone: 'ok' | 'warn' | 'crit' }> = { ok: { label: 'Conforme', tone: 'ok' }, verifier: { label: 'À vérifier', tone: 'warn' }, bloque: { label: 'Bloqué', tone: 'crit' } }

/**
 * Avis d'échéance : chaque avis est contrôlé (montant du bail, prorata, indexation, contact du locataire),
 * prévisualisé en PDF, puis envoyé en PDF dans l'application du locataire.
 * Premier avis après une indexation : l'ancien loyer, les indices et le nouveau loyer y figurent.
 */
function Avis({ tasks, pending, onIndex }: { tasks: LeaseTask[]; pending: LeaseTask[]; onIndex: () => void }) {
  const leases = useStore((s) => s.leases)
  const tenants = useStore((s) => s.tenants)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const agency = useStore((s) => s.agency)
  const send = useStore((s) => s.sendAvis)
  const toast = useStore((s) => s.toast)
  const avisTpl = useStore((s) => s.messageTemplates.find((t) => t.id === 'avis')!.text)
  const ctx = ctxOf(useStore.getState())
  const state = { echeances: useStore((s) => s.echeances), owners: useStore((s) => s.owners), lots, buildings, done: useStore((s) => s.leaseTasksDone) }
  const place = usePlace()
  const rows = useMemo(
    () =>
      tasks.map((t) => {
        const l = leases.find((x) => x.id === t.leaseId)!
        const line = nextAvis(l, TODAY)!
        const ten = tenants.find((x) => x.id === l.tenantId)
        const lot = lots.find((x) => x.id === l.lotId)
        const b = buildings.find((x) => x.id === lot?.buildingId)
        const r = rulesOf(l)
        const months = FREQ_MONTHS[r.frequency]
        // Une indexation non appliquée qui tombe avant ou pendant la période fausserait le montant
        const blocker = pending.find((p) => p.leaseId === l.id && p.date <= line.periodEnd)
        const li = l.lastIndexation
        const revision = li && li.date <= line.periodEnd && li.date >= addMonths(line.periodStart, -months) ? { ...li, index: INDEX_LABEL[r.index], refPeriod: r.refPeriod || undefined } : undefined
        const vat = lot?.vat ? vatInvoiced(line.rent, line.charges, lot.vat, lots) : 0
        // Complément de dépôt de garantie après indexation : appelé une fois, avec l'avis suivant
        const depositCall = l.depositTopUp?.status === 'a_appeler' ? l.depositTopUp.amount : 0
        const total = r2(line.total + vat + depositCall)
        const issues: string[] = []
        if (depositCall > 0) issues.push(`Complément de dépôt de garantie inclus : ${eur(depositCall, true)} (indexation)`)
        if (blocker) issues.push(`Indexation du ${fmtDate(blocker.date)} à appliquer avant l’envoi`)
        if (line.prorata) issues.push(`Prorata : période de ${line.parts.reduce((a, p) => a + p.days, 0)} jours sur ${line.periodDays}`)
        if (!line.prorata && line.parts.length === 1) {
          const expRent = r2((revision ? revision.newRent : l.rent) * months)
          if (Math.abs(line.rent - expRent) > 0.01) issues.push(`Loyer de ${eur(line.rent, true)} au lieu de ${eur(expRent, true)} prévus au bail`)
          if (Math.abs(line.charges - l.charges * months) > 0.01) issues.push(`Charges de ${eur(line.charges, true)} au lieu de ${eur(l.charges * months, true)} prévues au bail`)
        }
        if (!ten?.email) issues.push(ed('Pas d’e-mail du locataire : l’avis sera disponible dans son application seulement', 'Pas d’e-mail du locataire : l’avis est à envoyer par courrier'))
        const check: AvisCheck = blocker ? 'bloque' : issues.length ? 'verifier' : 'ok'
        const file = `Avis d’échéance ${monthLabel(line.periodStart.slice(0, 7))} · ${place(l.lotId)}.pdf`
        const doc: AvisDoc = { ref: l.ref, tenant: ten, where: place(l.lotId), address: b?.address ?? '', periodFrom: line.parts[0].from, periodTo: line.parts[line.parts.length - 1].to, due: line.parts[0].from, parts: line.parts, periodDays: line.periodDays, prorata: line.prorata, rent: line.rent, charges: line.charges, vat, vatRate: vat ? lot?.vat?.rate : undefined, total, iban: agency.mandantIban, revision, ...(depositCall > 0 && l.depositTopUp ? { deposit: { amount: depositCall, oldDeposit: l.depositTopUp.oldDeposit, newDeposit: l.depositTopUp.newDeposit } } : {}), ...docContext(state, l, line.parts[0].from), ...(line.prorata ? { nextFull: { from: addDays(line.parts[line.parts.length - 1].to, 1), rent: r2(l.rent * months), charges: r2(l.charges * months) } } : {}) }
        // Texte : modèle « Avis d’échéance » de l'agence, variables remplies pour ce locataire ; la révision éventuelle est ajoutée
        const vars = { ...tenantVars(ctx, l.tenantId, { amount: total }), echeances: `la période du ${fmtDate(doc.periodFrom, 'long')} au ${fmtDate(doc.periodTo, 'long')}` }
        const text = `${renderTemplate(avisTpl, vars)}${revision ? `\n\nVotre loyer est révisé à compter du ${fmtDate(revision.date, 'long')} : ${eur(revision.oldRent, true)} → ${eur(revision.newRent, true)} (détail dans l’avis).` : ''}${depositCall > 0 ? `\n\nCet avis comprend aussi le complément de votre dépôt de garantie, indexé comme le loyer : ${eur(depositCall, true)}.` : ''}`
        return { t, l, line, ten, doc, text, file, total, issues, check, revision }
      }),
    [tasks, leases, tenants, lots, buildings, pending, agency, avisTpl, state.echeances, state.owners, state.done], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const [off, setOff] = useState<string[]>([])
  const [verified, setVerified] = useState<string[]>([])
  const [filter, setFilter] = useState<'tous' | AvisCheck>('tous')
  const [open, setOpen] = useState<string | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  if (!rows.length) return <Empty />
  const isOk = (r: (typeof rows)[number]) => r.check === 'ok' || verified.includes(r.t.key)
  const selected = (r: (typeof rows)[number]) => r.check !== 'bloque' && isOk(r) && !off.includes(r.t.key)
  const ready = rows.filter(selected)
  const n = (c: AvisCheck) => rows.filter((r) => r.check === c && !(c === 'verifier' && verified.includes(r.t.key))).length
  const shown = rows.filter((r) => filter === 'tous' || (filter === 'verifier' ? r.check === 'verifier' && !verified.includes(r.t.key) : r.check === filter))
  const pv = rows.find((r) => r.t.key === preview)
  const first = rows[0]?.line.parts[0].from
  return (
    <div className="space-y-3" data-testid="avis-panel">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[15px] font-semibold">Période du {first ? fmtDate(first, 'long') : '—'}</span>
        <button onClick={() => setOff(off.length ? [] : rows.map((r) => r.t.key))} className="text-[13px] font-semibold text-brand">
          {off.length ? 'Tout sélectionner' : 'Tout désélectionner'}
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5" data-testid="avis-filters">
        {(
          [
            ['tous', `Tous · ${rows.length}`],
            ['ok', `Conformes · ${n('ok') + verified.length}`],
            ['verifier', `À vérifier · ${n('verifier')}`],
            ['bloque', `Bloqués · ${n('bloque')}`],
          ] as const
        ).map(([k, l]) => (
          <button key={k} onClick={() => setFilter(k)} className={cn('h-8 rounded-full border px-3 text-[12.5px] font-semibold', filter === k ? 'border-navy bg-navy text-white' : 'border-[#dfe4ee] bg-white')}>
            {l}
          </button>
        ))}
      </div>
      {n('bloque') > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#fde8e8] px-4 py-2.5 text-[13px]">
          <span className="min-w-0 flex-1">
            <b className="text-[#b42318]">{n('bloque')} avis bloqué{n('bloque') > 1 ? 's' : ''}</b> : l’indexation doit être appliquée d’abord, pour que le montant soit juste.
          </span>
          <button onClick={onIndex} className="font-semibold text-brand">
            Appliquer les indexations
          </button>
        </div>
      )}
      <div className="divide-y divide-[#eef1f6]" data-testid="avis-list">
        {shown.map((r) => {
          const ok = isOk(r)
          const st = r.check === 'verifier' && ok ? ({ label: 'Vérifié', tone: 'ok' } as const) : CHECK_META[r.check]
          return (
            <div key={r.t.key} className="py-2.5" data-testid="avis-row">
              <div className="flex items-center gap-3">
                <input type="checkbox" disabled={!ok || r.check === 'bloque'} checked={selected(r)} onChange={(e) => setOff(e.target.checked ? off.filter((k) => k !== r.t.key) : [...off, r.t.key])} className="h-4 w-4 accent-[#1f6bff]" aria-label={`Envoyer l’avis ${r.l.ref}`} />
                <button onClick={() => setOpen(open === r.t.key ? null : r.t.key)} className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-[14px] font-semibold">
                    {r.ten ? `${r.ten.firstName} ${r.ten.lastName} · ` : ''}
                    {place(r.l.lotId)}
                  </span>
                  <span className={cn('block truncate text-[12.5px]', r.check === 'bloque' ? 'text-[#b42318]' : 'text-muted')}>
                    {r.issues[0] ?? `loyer ${eur(r.line.rent)} + charges ${eur(r.line.charges)}${r.doc.vat ? ` + TVA ${eur(r.doc.vat)}` : ''}`}
                    {r.revision && !r.issues.length ? ` · loyer indexé ${eur(r.revision.oldRent)} → ${eur(r.revision.newRent)}` : ''}
                  </span>
                </button>
                <Status tone={st.tone}>{st.label}</Status>
                <span className="num w-20 text-right text-[15px] font-bold">{eur(r.total)}</span>
              </div>
              {open === r.t.key && (
                <div className="mt-2 ml-7 space-y-2 rounded-xl bg-[#f6f8fc] p-3 text-[13px]" data-testid="avis-detail">
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                    <span className="text-muted">Période</span>
                    <span className="text-right font-semibold">
                      {fmtDate(r.doc.periodFrom)} → {fmtDate(r.doc.periodTo)}
                    </span>
                    <span className="text-muted">Loyer · charges</span>
                    <span className="num text-right font-semibold">
                      {eur(r.line.rent, true)} · {eur(r.line.charges, true)}
                    </span>
                    {r.doc.vat > 0 && (
                      <>
                        <span className="text-muted">TVA</span>
                        <span className="num text-right font-semibold">{eur(r.doc.vat, true)}</span>
                      </>
                    )}
                    <span className="text-muted">À régler le</span>
                    <span className="text-right font-semibold">{fmtDate(r.doc.due)}</span>
                    {r.revision && (
                      <>
                        <span className="text-muted">Révision du loyer</span>
                        <span className="num text-right font-semibold">
                          {eur(r.revision.oldRent, true)} → {eur(r.revision.newRent, true)} · indice {String(r.revision.refValue).replace('.', ',')} → {String(r.revision.indexValue).replace('.', ',')}
                        </span>
                      </>
                    )}
                  </div>
                  {r.issues.map((i) => (
                    <div key={i} className="flex gap-1.5 text-[#9a5a00]">
                      <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {i}
                    </div>
                  ))}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button size="sm" onClick={() => setPreview(r.t.key)} data-testid="avis-preview">
                      Aperçu du PDF
                    </Button>
                    {r.check === 'verifier' && !ok && (
                      <Button size="sm" variant="brand" onClick={() => setVerified([...verified, r.t.key])} data-testid="avis-verified">
                        J’ai vérifié, c’est correct
                      </Button>
                    )}
                    {r.check === 'bloque' && (
                      <Button size="sm" variant="brand" onClick={onIndex}>
                        Appliquer l’indexation
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
      <p className="text-[12px] text-[#6b7487]">Chaque avis part en PDF dans l’application du locataire et est rangé dans ses documents. Montants au jour près (prorata, indexation en cours de période).</p>
      <div className="flex flex-wrap gap-2">
        <Button size="lg" onClick={() => setPreview(ready[0]?.t.key ?? rows[0].t.key)}>
          Aperçu d’un avis
        </Button>
        <Button
          variant="brand"
          size="lg"
          disabled={!ready.length}
          onClick={() => (send(ready.map((r) => ({ key: r.t.key, tenantId: r.l.tenantId, lotId: r.l.lotId, text: r.text, amount: r.total, file: r.file }))), toast({ title: `${ready.length} avis d’échéance envoyé${ready.length > 1 ? 's' : ''}`, description: 'En PDF dans l’application de chaque locataire' }))}
          data-testid="send-avis"
        >
          Envoyer {ready.length} avis en PDF
        </Button>
      </div>
      <HtmlPrintPreview
        html={pv ? avisHtml(pv.doc, agency) : ''}
        name={pv?.file.replace(/\.pdf$/, '.html') ?? 'avis.html'}
        title="Avis d’échéance"
        sub={pv ? `${pv.doc.where} · ${eur(pv.total, true)}` : ''}
        open={!!pv}
        onClose={() => setPreview(null)}
        extra={
          pv && pv.check === 'verifier' && !verified.includes(pv.t.key) ? (
            <Button size="sm" variant="brand" onClick={() => (setVerified([...verified, pv.t.key]), setPreview(null))}>
              J’ai vérifié, c’est correct
            </Button>
          ) : undefined
        }
      />
    </div>
  )
}

function Assurance({ tasks }: { tasks: LeaseTask[] }) {
  const tenants = useStore((s) => s.tenants)
  const post = useStore((s) => s.postMessage)
  const fill = useStore((s) => s.fillTemplate)
  const mark = useStore((s) => s.markLeaseTask)
  const toast = useStore((s) => s.toast)
  const rules = useStore((s) => s.reminderRules)
  const place = usePlace()
  const [shown, setShown] = useState(false)
  if (!tasks.length) return <Empty />
  const textOf = (t: LeaseTask) => `${fill('assurance', tenantVars(ctxOf(useStore.getState()), t.tenantId))}\n\nÉchéance de l’attestation actuelle : ${fmtDate(t.date, 'long')}.`
  const ask = (ts: LeaseTask[]) => {
    for (const t of ts) {
      post(t.tenantId, 'locataire', { from: 'agence', type: 'info', text: textOf(t), date: TODAY, at: 'À l’instant', meta: { doc: 'Attestation d’assurance' } })
      mark(t.key, ed('Attestation demandée via l’app', 'Attestation demandée par e-mail'))
    }
    toast({ title: `${ts.length} demande${ts.length > 1 ? 's' : ''} envoyée${ts.length > 1 ? 's' : ''}`, description: ed('Via l’app du locataire', 'Par e-mail, au nom de l’agence') })
  }
  // Ce qui suit la demande, selon Paramètres › Relances (attestations d'assurance)
  const after = rules
    .filter((r) => r.family === 'assurance' && r.enabled && r.day >= 0)
    .sort((a, b) => a.day - b.day)
    .map((r) => `${r.day === 0 ? 'un rappel le jour de l’expiration' : `une relance ${r.day} jours après`}${r.mode === 'auto' ? ' (envoyé seul)' : ' (à valider)'}`)
  const when = (t: LeaseTask) => {
    const n = daysBetween(TODAY, t.date)
    return n < 0 ? { txt: `Expirée depuis le ${fmtDate(t.date)}`, late: true } : n === 0 ? { txt: 'Expire aujourd’hui', late: true } : { txt: `Expire le ${fmtDate(t.date)} · dans ${n} jour${n > 1 ? 's' : ''}`, late: false }
  }
  const first = tasks[0]
  const ten0 = tenants.find((x) => x.id === first.tenantId)
  return (
    <div className="space-y-4" data-testid="assurance-sheet">
      <div className="divide-y divide-line rounded-2xl border border-line">
        {tasks.map((t) => {
          const ten = tenants.find((x) => x.id === t.tenantId)
          const w = when(t)
          return (
            <div key={t.key} className="flex items-center gap-3 px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold">
                  {ten ? `${ten.firstName} ${ten.lastName}` : ''} · {place(t.lotId)}
                </span>
                <span className={cn('block text-[13px]', w.late ? 'font-semibold text-crit' : 'text-muted')}>{w.txt}</span>
              </span>
              <Button size="sm" onClick={() => ask([t])}>
                Demander
              </Button>
            </div>
          )
        })}
      </div>
      <div className="rounded-2xl border border-line">
        <button onClick={() => setShown(!shown)} className="flex w-full items-center gap-2 px-4 py-3 text-left">
          <span className="flex-1">
            <span className="block text-[13.5px] font-semibold">{ed('Le message envoyé', 'L’e-mail envoyé')}</span>
            <span className="block text-[12.5px] text-muted">Votre modèle « Attestation d’assurance », rempli pour chaque locataire</span>
          </span>
          <ChevronRight size={16} className={cn('text-faint transition-transform', shown && 'rotate-90')} />
        </button>
        {shown && (
          <div className="border-t border-line px-4 py-3">
            {ten0 && <div className="mb-2 text-[12.5px] text-muted">À {ten0.firstName} {ten0.lastName} · Objet : Votre attestation d’assurance habitation</div>}
            <p className="text-[13.5px] leading-relaxed whitespace-pre-line text-body">{textOf(first)}</p>
          </div>
        )}
      </div>
      <div>
        <Button variant="brand" size="lg" icon={<Send size={16} />} onClick={() => ask(tasks)}>
          Demander les {tasks.length} attestations {ed('via l’app', 'par e-mail')}
        </Button>
        {after.length > 0 && <p className="mt-2 text-[12.5px] text-muted">Sans nouvelle attestation : {after.join(', puis ')}. Réglable dans Paramètres › Relances.</p>}
      </div>
    </div>
  )
}
