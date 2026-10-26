/**
 * Panneaux des tâches de bail ouverts depuis « À faire aujourd'hui » :
 * échéance du bail (décision), indexation (calcul vérifié puis courrier au locataire),
 * avis d'échéance (vérification des montants puis envoi via l'app), attestation d'assurance (demande via l'app).
 */
import { AlertTriangle, ArrowLeft, Check, ChevronRight, Send } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { TODAY } from '../data/seed'
import type { Lease } from '../data/types'
import { INDEX_LABEL, reviseRent } from '../domain/lease'
import { eur, fmtDate } from '../lib/format'
import { leaseTasks, nextAvis, rulesOf, type LeaseTask, type LeaseTaskKind } from '../lib/leaseTasks'
import { useStore } from '../store/store'
import { Button, Input, Sheet, Status, Textarea, cn } from './kit'

export function useLeaseTasks() {
  const leases = useStore((s) => s.leases)
  const tenants = useStore((s) => s.tenants)
  const done = useStore((s) => s.leaseTasksDone)
  const avisLeadDays = useStore((s) => s.avisLeadDays)
  const ins = useStore((s) => s.reminderRules.find((r) => r.id === 'assurance-1'))
  const insuranceLeadDays = ins?.enabled ? -ins.day : undefined
  return useMemo(() => leaseTasks({ leases, tenants, done, today: TODAY, avisLeadDays, insuranceLeadDays: insuranceLeadDays === 30 ? undefined : insuranceLeadDays }), [leases, tenants, done, avisLeadDays, insuranceLeadDays])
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

export function LeaseTaskSheet({ state, onClose, onSwitch }: { state: TaskSheetState; onClose: () => void; onSwitch: (s: TaskSheetState) => void }) {
  const tasks = useLeaseTasks()
  const title = { echeance: 'Bail à échéance', indexation: 'Indexations à appliquer', avis: 'Avis d’échéance à envoyer', assurance: 'Attestations d’assurance' }[state?.kind ?? 'avis']
  const list = tasks.filter((t) => t.kind === state?.kind && (!state?.key || t.key === state.key))
  return (
    <Sheet open={!!state} onClose={onClose} width={620} title={title} subtitle={state?.kind === 'echeance' ? 'Selon les règles du bail : préavis et délai d’alerte' : `${list.length} à traiter · affichées au moment fixé par les règles de chaque bail`}>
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

function Head({ lease }: { lease: Lease }) {
  const place = usePlace()
  const t = useStore((s) => s.tenants.find((x) => x.id === lease.tenantId))
  return (
    <div className="rounded-2xl bg-mist px-4 py-3 text-[14px]">
      <div className="font-semibold">
        {t ? `${t.firstName} ${t.lastName}`.trim() : 'Locataire'} · {place(lease.lotId)}
      </div>
      <div className="text-[13px] text-muted">
        Bail {lease.ref} · du {fmtDate(lease.start)} au {fmtDate(lease.end)} · loyer {eur(lease.rent)} + charges {eur(lease.charges)}
      </div>
    </div>
  )
}

function Echeance({ task, onClose }: { task: LeaseTask; onClose: () => void }) {
  const nav = useNavigate()
  const lease = useStore((s) => s.leases.find((l) => l.id === task.leaseId))!
  const mark = useStore((s) => s.markLeaseTask)
  const toast = useStore((s) => s.toast)
  const r = rulesOf(lease)
  const decide = (note: string, msg: string) => (mark(task.key, note), toast({ title: 'Décision enregistrée', description: msg }), onClose())
  return (
    <div className="space-y-4">
      <Head lease={lease} />
      <div className="grid grid-cols-3 gap-2 text-[13px]">
        {[
          ['Fin du bail', fmtDate(task.date, 'long')],
          [`Préavis (${r.notice} mois)`, `avant le ${fmtDate(task.deadline!, 'long')}`],
          ['Alerte depuis le', fmtDate(task.from, 'long')],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl border border-line px-3 py-2.5">
            <div className="text-[12px] text-muted">{k}</div>
            <div className="font-semibold">{v}</div>
          </div>
        ))}
      </div>
      {task.late ? (
        <div className="flex gap-2 rounded-2xl bg-crit-bg px-4 py-3 text-[14px]">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-crit" /> La date limite du préavis est passée : sans accord des parties, le bail se renouvellera par tacite reconduction.
        </div>
      ) : (
        <p className="text-[14px] text-muted">La tâche reste dans « À faire aujourd’hui » jusqu’à la fin du bail, sauf si vous enregistrez une décision.</p>
      )}
      <div className="grid gap-2">
        <Choice t="Renouveler le bail" d="Ouvre le renouvellement : seules les dates et le loyer sont à revoir" onClick={() => (mark(task.key, 'Renouvellement préparé'), nav(`/bail?lot=${lease.lotId}&from=${lease.id}`))} />
        <Choice t="Donner congé" d="Le congé part par lettre recommandée avec accusé de réception, hors LocMate" onClick={() => decide('Congé décidé', 'Congé à envoyer en recommandé avec accusé de réception')} />
        <Choice t="Laisser se reconduire" d="Reconduction tacite d’un an, aux mêmes conditions" onClick={() => decide('Reconduction tacite', 'Le bail se reconduira tacitement')} />
      </div>
    </div>
  )
}

function Choice({ t, d, onClick }: { t: string; d: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3 text-left hover:border-brand/40">
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold">{t}</span>
        <span className="block text-[13px] text-muted">{d}</span>
      </span>
      <ChevronRight size={16} className="text-faint" />
    </button>
  )
}

function Indexations({ tasks }: { tasks: LeaseTask[] }) {
  const [sel, setSel] = useState<string | null>(tasks.length === 1 ? tasks[0].key : null)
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
                Révision au {fmtDate(t.date)} · {INDEX_LABEL[rulesOf(l).index]} · loyer actuel {eur(l.rent)}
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

function IndexForm({ task, onBack, onDone }: { task: LeaseTask; onBack?: () => void; onDone: () => void }) {
  const lease = useStore((s) => s.leases.find((l) => l.id === task.leaseId))!
  const tenant = useStore((s) => s.tenants.find((t) => t.id === lease.tenantId))
  const agency = useStore((s) => s.agency)
  const apply = useStore((s) => s.applyIndexation)
  const toast = useStore((s) => s.toast)
  const r = rulesOf(lease)
  const [ref, setRef] = useState(r.refValue ? String(r.refValue) : '')
  const [next, setNext] = useState('')
  const [confirmDown, setConfirmDown] = useState(false)
  const rev = ref && next ? reviseRent({ rent: lease.rent, refIndex: +ref.replace(',', '.'), newIndex: +next.replace(',', '.'), method: 'meme_trimestre', floorPct: r.floorPct, capPct: r.capPct }) : null
  const ok = rev && rev.ok ? rev : null
  const letterAuto = ok
    ? `${greet(tenant)}\n\nConformément à la clause d’indexation de votre bail (${INDEX_LABEL[r.index]}), votre loyer est révisé au ${fmtDate(task.date, 'long')}.\nIndice de référence : ${ref.replace('.', ',')}${r.refPeriod ? ` (${r.refPeriod})` : ''} · nouvel indice : ${next.replace('.', ',')} · variation appliquée : ${pctTxt(ok.applied)}${ok.floorApplied ? ` (plancher de ${r.floorPct} % prévu au bail)` : ''}.\nLoyer mensuel : ${eur(lease.rent, true)} → ${eur(ok.newRent, true)} à compter du ${fmtDate(task.date, 'long')}. Les charges sont inchangées.\n\nVos prochains avis d’échéance tiendront compte de ce montant.\n\nBien cordialement,\n${agency.name}`
    : ''
  const [letter, setLetter] = useState<string | null>(null)
  const text = letter ?? letterAuto
  const canSend = !!ok && (!ok.needsValidation || confirmDown) && text.trim().length > 20
  return (
    <div className="space-y-4" data-testid="index-form">
      {onBack && (
        <button onClick={onBack} className="flex items-center gap-1.5 text-[14px] font-medium text-muted hover:text-ink">
          <ArrowLeft size={15} /> Toutes les indexations
        </button>
      )}
      <Head lease={lease} />
      <div className="rounded-2xl border border-line px-4 py-3 text-[13px]">
        <div className="font-semibold">Règle du bail</div>
        <div className="text-muted">
          {INDEX_LABEL[r.index]} · révision tous les {r.every} mois · au {fmtDate(task.date, 'long')}
          {r.floorPct !== undefined ? ` · plancher ${r.floorPct} %` : ' · sans plancher'}
          {r.capPct !== undefined ? ` · plafond ${r.capPct} %` : ''}
          {!lease.terms && ' · bail repris : vérifiez l’indice prévu au contrat'}
        </div>
      </div>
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
      <p className="-mt-2 text-[12px] text-muted">Valeurs publiées par l’INSEE : LocMate n’en invente aucune.</p>
      {ok && (
        <div className="rounded-2xl bg-frost px-4 py-3 text-[14px]" data-testid="index-result">
          <div className="text-[15px] font-bold text-ink">
            {eur(lease.rent, true)} → {eur(ok.newRent, true)} <span className="text-[13px] font-semibold text-brand">({pctTxt(ok.applied)})</span>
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
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold text-body">Courrier envoyé au locataire via l’app</span>
          <Textarea rows={9} value={text} onChange={(e) => setLetter(e.target.value)} aria-label="Courrier d’indexation" />
        </label>
      )}
      <Button
        variant="brand"
        size="lg"
        icon={<Send size={16} />}
        disabled={!canSend}
        onClick={() => {
          apply({ key: task.key, leaseId: lease.id, date: task.date, oldRent: lease.rent, newRent: ok!.newRent, refValue: +ref.replace(',', '.'), indexValue: +next.replace(',', '.'), letter: text })
          toast({ title: 'Indexation appliquée', description: `Nouveau loyer ${eur(ok!.newRent, true)} · courrier envoyé via l’app` })
          onDone()
        }}
        data-testid="apply-index"
      >
        Valider et envoyer au locataire
      </Button>
    </div>
  )
}

function Avis({ tasks, pending, onIndex }: { tasks: LeaseTask[]; pending: LeaseTask[]; onIndex: () => void }) {
  const leases = useStore((s) => s.leases)
  const tenants = useStore((s) => s.tenants)
  const agency = useStore((s) => s.agency)
  const send = useStore((s) => s.sendAvis)
  const toast = useStore((s) => s.toast)
  const place = usePlace()
  const rows = useMemo(
    () =>
      tasks.map((t) => {
        const l = leases.find((x) => x.id === t.leaseId)!
        const line = nextAvis(l, TODAY)!
        const ten = tenants.find((x) => x.id === l.tenantId)
        // Une indexation non appliquée qui tombe avant ou pendant la période fausserait le montant
        const blocker = pending.find((p) => p.leaseId === l.id && p.date <= line.periodEnd)
        const parts = line.parts.length > 1 || line.prorata ? `\n${line.parts.map((p) => `Du ${fmtDate(p.from)} au ${fmtDate(p.to)} (${p.days} j / ${line.periodDays} j) : loyer ${eur(p.rent, true)}, charges ${eur(p.charges, true)}${p.note ? ` · ${p.note.toLowerCase()}` : ''}`).join('\n')}` : ''
        const text = `${greet(ten)}\n\nAvis d’échéance · ${place(l.lotId)}\nPériode du ${fmtDate(line.parts[0].from, 'long')} au ${fmtDate(line.parts[line.parts.length - 1].to, 'long')}${parts}\nLoyer : ${eur(line.rent, true)}\nCharges : ${eur(line.charges, true)}\nTotal à régler le ${fmtDate(line.parts[0].from, 'long')} : ${eur(line.total, true)}\nRéférence de paiement : ${l.ref}\n\n${agency.name}`
        return { t, l, line, text, blocker }
      }),
    [tasks, leases, tenants, pending, agency.name], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const [off, setOff] = useState<string[]>([])
  const [open, setOpen] = useState<string | null>(null)
  if (!rows.length) return <Empty />
  const ready = rows.filter((r) => !r.blocker && !off.includes(r.t.key))
  const blocked = rows.filter((r) => r.blocker).length
  return (
    <div className="space-y-3">
      {blocked > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-warn-bg px-4 py-3 text-[14px]">
          <AlertTriangle size={16} className="shrink-0 text-warn" />
          <span className="min-w-0 flex-1">
            {blocked} avis attend{blocked > 1 ? 'ent' : ''} une indexation à appliquer d’abord, pour que le montant soit juste.
          </span>
          <button onClick={onIndex} className="font-semibold text-brand hover:underline">
            Appliquer les indexations
          </button>
        </div>
      )}
      <div className="divide-y divide-line rounded-2xl border border-line" data-testid="avis-list">
        {rows.map(({ t, l, line, text, blocker }) => (
          <div key={t.key} className={cn('px-4 py-3', blocker && 'opacity-60')}>
            <div className="flex items-center gap-3">
              <input type="checkbox" disabled={!!blocker} checked={!blocker && !off.includes(t.key)} onChange={(e) => setOff(e.target.checked ? off.filter((k) => k !== t.key) : [...off, t.key])} className="accent-[#1f6bff]" aria-label={`Envoyer l’avis ${l.ref}`} />
              <button onClick={() => setOpen(open === t.key ? null : t.key)} className="min-w-0 flex-1 text-left">
                <span className="block truncate text-[14px] font-semibold">{place(l.lotId)}</span>
                <span className="block text-[13px] text-muted">
                  {fmtDate(line.parts[0].from)} → {fmtDate(line.parts[line.parts.length - 1].to)}
                  {line.prorata ? ' · prorata' : ''}
                  {line.parts.some((p) => p.note) ? ' · loyer indexé' : ''}
                  {blocker ? ` · indexation du ${fmtDate(blocker.date)} à appliquer` : ''}
                </span>
              </button>
              <span className="num text-[15px] font-bold">{eur(line.total, true)}</span>
            </div>
            {open === t.key && <pre className="mt-2 rounded-xl bg-mist p-3 font-sans text-[13px] whitespace-pre-wrap text-body">{text}</pre>}
          </div>
        ))}
      </div>
      <Button
        variant="brand"
        size="lg"
        icon={<Send size={16} />}
        disabled={!ready.length}
        onClick={() => (send(ready.map((r) => ({ key: r.t.key, tenantId: r.l.tenantId, lotId: r.l.lotId, text: r.text, amount: r.line.total }))), toast({ title: `${ready.length} avis d’échéance envoyé${ready.length > 1 ? 's' : ''}`, description: 'Dans l’app de chaque locataire' }))}
        data-testid="send-avis"
      >
        Envoyer {ready.length} avis via l’app
      </Button>
    </div>
  )
}

function Assurance({ tasks }: { tasks: LeaseTask[] }) {
  const tenants = useStore((s) => s.tenants)
  const post = useStore((s) => s.postMessage)
  const mark = useStore((s) => s.markLeaseTask)
  const toast = useStore((s) => s.toast)
  const place = usePlace()
  if (!tasks.length) return <Empty />
  const ask = (ts: LeaseTask[]) => {
    for (const t of ts) {
      const ten = tenants.find((x) => x.id === t.tenantId)
      post(t.tenantId, 'locataire', { from: 'agence', type: 'info', text: `${greet(ten)}\n\nVotre attestation d’assurance habitation expire le ${fmtDate(t.date, 'long')}. Merci de nous transmettre la nouvelle attestation depuis votre espace (clause 2.5 du bail).`, date: TODAY, at: 'À l’instant', meta: { doc: 'Attestation d’assurance' } })
      mark(t.key, 'Attestation demandée via l’app')
    }
    toast({ title: `${ts.length} demande${ts.length > 1 ? 's' : ''} envoyée${ts.length > 1 ? 's' : ''}`, description: 'Via l’app du locataire' })
  }
  return (
    <div className="space-y-3">
      <div className="divide-y divide-line rounded-2xl border border-line">
        {tasks.map((t) => {
          const ten = tenants.find((x) => x.id === t.tenantId)
          return (
            <div key={t.key} className="flex items-center gap-3 px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold">
                  {ten ? `${ten.firstName} ${ten.lastName}` : ''} · {place(t.lotId)}
                </span>
                <span className="block text-[13px] text-muted">Expire le {fmtDate(t.date)}</span>
              </span>
              <Button size="sm" onClick={() => ask([t])}>
                Demander
              </Button>
            </div>
          )
        })}
      </div>
      <Button variant="brand" size="lg" icon={<Send size={16} />} onClick={() => ask(tasks)}>
        Demander les {tasks.length} attestations via l’app
      </Button>
    </div>
  )
}
