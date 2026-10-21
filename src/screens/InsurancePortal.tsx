import { motion } from 'motion/react'
import { ArrowLeft, Camera, Check, FileText, Lock, Plus, ShieldCheck, Trash2, Upload, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { CLAIM_STATUS, insurers, type Quote } from '../data/extra'
import { TODAY, addDays } from '../data/seed'
import { nextDays } from '../lib/incidentFlow'
import { eur, fmtDate, fmtDayMonth } from '../lib/format'
import { useStore } from '../store/store'
import { planHas } from '../lib/access'
import { Composer, SlotGrid, Thread } from '../ui/IncidentKit'
import { Symbol, Wordmark, cn } from '../ui/kit'

/**
 * Portail assureur : le dossier sinistre transmis par l'agence, sans compte.
 * L'assureur ouvre le sinistre, missionne un expert, transmet son estimation, rend sa décision
 * (franchise, refus motivé) et indique l'indemnisation. Tout revient dans l'incident LocMate.
 * Documents simulés dans la maquette.
 */
type Panel = null | 'numero' | 'expert' | 'estimation' | 'decision' | 'indemnite' | 'document'
const r2 = (n: number) => Math.round(n * 100) / 100

export default function InsurancePortal({ token }: { token: string }) {
  const s = useStore()
  const nav = useNavigate()
  const t = s.tickets.find((x) => x.insurance?.token === token)
  const [panel, setPanel] = useState<Panel>(null)
  const enabled = planHas(s.agency.plan, 'insurance_claims')
  useEffect(() => {
    if (enabled && t?.insurance && !t.insurance.openedAt) s.updateClaim(t.id, { openedAt: TODAY }, 'Dossier consulté par l’assureur', 'agence')
  }, [token]) // eslint-disable-line react-hooks/exhaustive-deps
  const back = s.loggedIn && (
    <button onClick={() => nav(t ? `/interventions?id=${t.id}` : '/interventions')} className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-navy px-4 py-2 text-[12.5px] font-semibold text-white shadow-xl">
      <ArrowLeft size={13} /> Démo : revenir dans LocMate (vue agence)
    </button>
  )
  if (!enabled || !t?.insurance)
    return (
      <Wrap agency={s.agency.name} back={back}>
        <div className="mt-16 rounded-[24px] bg-white p-6 text-center shadow-[var(--shadow-card)]">
          <Lock size={26} className="mx-auto text-faint" />
          <div className="mt-3 text-[18px] font-bold">Dossier introuvable</div>
          <p className="mt-1 text-[14px] text-muted">Ce lien n’est plus actif. Contactez l’agence.</p>
        </div>
      </Wrap>
    )
  const c = t.insurance
  const ins = insurers.find((i) => i.id === c.insurerId)!
  const lot = s.lots.find((l) => l.id === t.lotId)!
  const b = s.buildings.find((x) => x.id === lot.buildingId)!
  const tenant = s.tenants.find((x) => x.id === lot.tenantId)
  const owner = s.owners.find((o) => o.id === lot.ownerId)
  const insured = c.holder === 'locataire' ? (tenant ? `${tenant.civility} ${tenant.firstName} ${tenant.lastName}` : 'Locataire') : c.holder === 'proprietaire' ? owner?.name : `Copropriété ${b.name}`
  const steps = [
    { label: 'Reçu', done: true },
    { label: 'Instruction', done: ['ouvert', 'expertise', 'accepte', 'refuse', 'indemnise'].includes(c.status) },
    { label: 'Décision', done: !!c.decision },
    { label: 'Indemnisation', done: c.status === 'indemnise' },
  ]
  const up = (patch: Parameters<typeof s.updateClaim>[1], log: string, toast: string) => (s.updateClaim(t.id, patch, log, 'assurance'), s.toast({ title: toast, description: 'L’agence est prévenue dans LocMate' }), setPanel(null))
  const actions: { k: Panel; label: string; done?: string; show: boolean }[] = [
    { k: 'numero', label: 'Enregistrer le numéro de sinistre', done: c.claimNumber ? `N° ${c.claimNumber}` : undefined, show: true },
    { k: 'expert', label: 'Missionner un expert', done: c.expert ? `${c.expert.name} · ${fmtDayMonth(c.expert.date)} ${c.expert.time.replace(':', ' h ')}` : undefined, show: !c.decision },
    { k: 'estimation', label: 'Transmettre une estimation ou un devis', done: c.estimate ? `${eur(c.estimate.amount, true)} · ${fmtDayMonth(c.estimate.date)}` : undefined, show: true },
    { k: 'decision', label: 'Décision de prise en charge', done: c.decision ? (c.decision.accepted ? `Acceptée${c.decision.franchise ? ` · franchise ${eur(c.decision.franchise)}` : ''}` : 'Refusée') : undefined, show: true },
    { k: 'indemnite', label: 'Indemnisation', done: c.indemnity ? `${eur(c.indemnity.amount, true)} · ${c.indemnity.payee === 'artisan' ? 'versée à l’artisan' : c.indemnity.payee === 'proprietaire' ? 'versée au propriétaire' : 'versée à l’assuré'}` : undefined, show: !!c.decision?.accepted },
    { k: 'document', label: 'Déposer un document (rapport, accord…)', show: true },
  ]
  return (
    <Wrap agency={s.agency.name} back={back}>
      <div className="overflow-hidden rounded-[26px] bg-white shadow-[var(--shadow-card)]">
        <div className="bg-[#2b1a5e] px-6 pt-5 pb-6 text-white">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-white/60">
            <span>Déclaration de sinistre · dossier LocMate {t.id.toUpperCase()}</span>
            <span>Transmise le {fmtDate(c.createdAt)} par {s.agency.name}</span>
          </div>
          <div className="mt-2 text-[24px] leading-tight font-bold tracking-[-0.02em]">{t.title}</div>
          <div className="mt-1 text-[13px] text-white/70">
            Pour {ins.name} · {ins.service}
          </div>
          <div className="mt-5 grid grid-cols-4 gap-1">
            {steps.map((x, i) => (
              <div key={x.label}>
                <span className={cn('block h-1 rounded-full', x.done ? 'bg-[#b9a6ff]' : i === steps.findIndex((y) => !y.done) ? 'bg-white' : 'bg-white/20')} />
                <span className={cn('mt-1.5 block text-[12px] font-semibold', x.done ? 'text-white' : 'text-white/55')}>{x.label}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 px-6 py-3">
          <span className={cn('rounded-full px-3 py-1 text-[12.5px] font-semibold', CLAIM_STATUS[c.status].tone === 'ok' ? 'bg-ok-bg text-ok' : CLAIM_STATUS[c.status].tone === 'crit' ? 'bg-crit-bg text-crit' : CLAIM_STATUS[c.status].tone === 'warn' ? 'bg-warn-bg text-warn' : 'bg-[#f3efff] text-[#7c3aed]')}>{CLAIM_STATUS[c.status].label}</span>
          {c.claimNumber && <span className="text-[12.5px] text-muted">N° de sinistre {c.claimNumber}</span>}
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.1fr_1fr]">
        <div className="space-y-4">
          <Card title="Le sinistre">
            <Kv k="Assuré" v={`${insured}${c.policy ? ` · contrat ${c.policy}` : ''}`} />
            <Kv k="Nature" v={`${t.category} · signalé le ${fmtDate(t.reported)}`} />
            <Kv k="Lieu" v={`${b.name}, ${b.address}, 98000 Monaco · appartement ${lot.number}`} />
            <p className="mt-2 rounded-xl bg-mist p-3 text-[13.5px] leading-relaxed text-body">{t.description}</p>
            {!!t.photos && (
              <div className="mt-2 flex items-center gap-2">
                {Array.from({ length: Math.min(t.photos, 4) }).map((_, i) => (
                  <span key={i} className="flex h-14 w-14 items-center justify-center rounded-xl bg-mist text-faint">
                    <Camera size={16} />
                  </span>
                ))}
              </div>
            )}
          </Card>
          <Card title="Devis et réparations">
            {(t.quotes ?? []).filter((q) => q.status !== 'refuse').length === 0 && <div className="text-[13px] text-muted">Aucun devis d’artisan pour l’instant.</div>}
            {(t.quotes ?? [])
              .filter((q) => q.status !== 'refuse')
              .map((q, i) => (
                <div key={i} className="flex items-center justify-between border-b border-line py-2 text-[13.5px] last:border-0">
                  <span>
                    {q.supplier}
                    <span className="block text-[11.5px] text-muted">{q.file}</span>
                  </span>
                  <span className="num font-semibold">{eur(q.amount, true)}</span>
                </div>
              ))}
            {t.intervention && <div className="mt-2 text-[12.5px] text-muted">Intervention de l’artisan : {fmtDate(t.intervention.date, 'long')} à {t.intervention.time.replace(':', ' h ')}</div>}
          </Card>
          <Card title="Documents du dossier">
            {c.docs.map((d, i) => (
              <div key={i} className="flex items-center gap-3 border-b border-line py-2 text-[13px] last:border-0">
                <FileText size={15} className={d.from === 'assurance' ? 'text-[#7c3aed]' : 'text-brand'} />
                <span className="min-w-0 flex-1 truncate">{d.name}</span>
                <span className="text-[11.5px] text-faint">
                  {d.from === 'assurance' ? 'Assureur' : 'Agence'} · {fmtDayMonth(d.date)}
                </span>
              </div>
            ))}
          </Card>
        </div>

        <div className="space-y-4">
          <Card title="Vos actions">
            <div className="space-y-2">
              {actions
                .filter((a) => a.show)
                .map((a) => (
                  <div key={a.k} className={cn('rounded-2xl border', panel === a.k ? 'border-[#7c3aed]' : 'border-line')}>
                    <button onClick={() => setPanel(panel === a.k ? null : a.k)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                      <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full', a.done ? 'bg-ok-bg text-ok' : 'bg-[#f3efff] text-[#7c3aed]')}>{a.done ? <Check size={13} strokeWidth={3} /> : <Plus size={13} />}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14px] font-semibold">{a.label}</span>
                        {a.done && <span className="block text-[12px] text-muted">{a.done}</span>}
                      </span>
                    </button>
                    {panel === a.k && (
                      <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="border-t border-line p-4">
                        {a.k === 'numero' && <NumberForm initial={c.claimNumber} onSave={(n) => up({ claimNumber: n, status: c.status === 'declare' ? 'ouvert' : c.status }, `Sinistre ouvert par l’assureur : n° ${n}`, 'Numéro enregistré')} />}
                        {a.k === 'expert' && <ExpertForm t={t} onSave={(e) => up({ expert: e, status: 'expertise' }, `Expertise prévue : ${e.name}, ${fmtDate(e.date, 'long')} à ${e.time.replace(':', ' h ')}`, 'Expert missionné')} />}
                        {a.k === 'estimation' && <EstimateForm onSave={(e) => up({ estimate: e, docs: [...c.docs, { name: e.file ?? 'estimation_assureur.pdf', kind: 'devis', date: TODAY, from: 'assurance' }] }, `Estimation de l’assureur : ${eur(e.amount, true)}`, 'Estimation transmise')} />}
                        {a.k === 'decision' && <DecisionForm onSave={(d) => up({ decision: { ...d, date: TODAY }, status: d.accepted ? 'accepte' : 'refuse', docs: [...c.docs, { name: d.accepted ? 'lettre_accord_prise_en_charge.pdf' : 'lettre_refus_motive.pdf', kind: 'accord', date: TODAY, from: 'assurance' }] }, d.accepted ? `Prise en charge acceptée par l’assureur${d.franchise ? ` · franchise ${eur(d.franchise)}` : ''}` : `Prise en charge refusée : ${d.reason}`, 'Décision transmise')} />}
                        {a.k === 'indemnite' && <IndemnityForm suggested={c.estimate?.amount ?? (t.quotes?.[t.chosen ?? 0]?.amount ?? 0) - (c.decision?.franchise ?? 0)} onSave={(i) => up({ indemnity: { ...i, date: TODAY }, status: 'indemnise' }, `Indemnisation : ${eur(i.amount, true)} ${i.payee === 'artisan' ? 'versée directement à l’artisan' : i.payee === 'proprietaire' ? 'versée au propriétaire' : 'versée à l’assuré'}`, 'Indemnisation enregistrée')} />}
                        {a.k === 'document' && <DocForm onSave={(d) => up({ docs: [...c.docs, { ...d, date: TODAY, from: 'assurance' }] }, `Document déposé par l’assureur : ${d.name}`, 'Document déposé')} />}
                      </motion.div>
                    )}
                  </div>
                ))}
            </div>
          </Card>
          <Card title="Échanges avec l’agence">
            <Thread t={t} viewer="assurance" names={{ agence: s.agency.name, assurance: ins.name }} />
            <div className="mt-3">
              <Composer t={t} from="assurance" targets={['agence']} />
            </div>
          </Card>
          <div className="flex items-start gap-2 pb-16 text-[11.5px] leading-relaxed text-faint">
            <ShieldCheck size={14} className="mt-0.5 shrink-0" /> Lien sécurisé transmis par l’agence, sans compte. Seules les informations utiles au sinistre sont partagées. Documents simulés dans cette démonstration.
          </div>
        </div>
      </div>
    </Wrap>
  )
}

function Wrap({ children, back, agency }: { children: ReactNode; back?: ReactNode; agency: string }) {
  return (
    <div className="min-h-full bg-[#f2f0fa]">
      <div className="mx-auto max-w-[1040px] px-4 py-5 md:px-6">
        <div className="mb-4 flex items-center justify-between">
          <span className="flex items-center gap-2 text-[14px] font-bold">
            <ShieldCheck size={18} className="text-[#7c3aed]" /> Espace assureur · {agency}
          </span>
          <span className="flex items-center gap-1.5 text-[11.5px] text-muted">
            via <Symbol size={18} glow={false} /> <Wordmark className="text-[13px]" />
          </span>
        </div>
        {children}
      </div>
      {back}
    </div>
  )
}
function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-[22px] bg-white p-5 shadow-[var(--shadow-card)]">
      <div className="mb-3 text-[11.5px] font-semibold tracking-[0.08em] text-muted uppercase">{title}</div>
      {children}
    </div>
  )
}
const Kv = ({ k, v }: { k: string; v: string }) => (
  <div className="flex gap-3 py-1 text-[13.5px]">
    <span className="w-16 shrink-0 text-muted">{k}</span>
    <span className="font-medium">{v}</span>
  </div>
)
const inp = 'h-11 w-full rounded-xl border border-line-strong bg-white px-3 text-[14.5px] outline-none focus:border-[#7c3aed]'
const Btn = ({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) => (
  <button disabled={disabled} onClick={onClick} className="h-11 w-full rounded-xl bg-[#7c3aed] text-[14px] font-semibold text-white disabled:opacity-40">
    {children}
  </button>
)

function NumberForm({ initial, onSave }: { initial?: string; onSave: (n: string) => void }) {
  const [n, setN] = useState(initial ?? '')
  return (
    <div className="space-y-2">
      <input value={n} onChange={(e) => setN(e.target.value)} placeholder="Ex. SIN-2026-048213" className={inp} />
      <Btn disabled={n.trim().length < 4} onClick={() => onSave(n.trim())}>
        Enregistrer
      </Btn>
    </div>
  )
}
function ExpertForm({ t, onSave }: { t: Parameters<typeof SlotGrid>[0]['t']; onSave: (e: { name: string; date: string; time: string }) => void }) {
  const [name, setName] = useState('')
  return (
    <div className="space-y-3">
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom de l’expert ou du cabinet" className={inp} />
      <div className="text-[12.5px] text-muted">Rendez-vous d’expertise, parmi les disponibilités de l’occupant :</div>
      <SlotGrid days={nextDays(addDays(TODAY, -1), 6)} t={t} allowAny={!t.tenantSlots?.length} pickLabel="Fixer l’expertise" onPick={(date, time) => name.trim().length > 2 && onSave({ name: name.trim(), date, time })} />
      {name.trim().length <= 2 && <div className="text-[12px] text-warn">Indiquez d’abord le nom de l’expert.</div>}
    </div>
  )
}
function EstimateForm({ onSave }: { onSave: (e: { amount: number; lines?: Quote['lines']; file?: string; date: string }) => void }) {
  const [lines, setLines] = useState<NonNullable<Quote['lines']>>([{ label: '', qty: 1, unit: 0, vat: 20 }])
  const [file, setFile] = useState('')
  const ttc = r2(lines.reduce((a, l) => a + l.qty * l.unit * (1 + l.vat / 100), 0))
  return (
    <div className="space-y-2">
      {lines.map((l, i) => (
        <div key={i} className="grid grid-cols-[1fr_70px_90px_32px] gap-2">
          <input value={l.label} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} placeholder="Poste (ex. recherche de fuite)" className={inp} />
          <input type="number" value={l.qty} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, qty: +e.target.value } : x)))} className={inp} />
          <input type="number" value={l.unit || ''} placeholder="PU HT" onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, unit: +e.target.value } : x)))} className={inp} />
          <button onClick={() => lines.length > 1 && setLines(lines.filter((_, j) => j !== i))} className="text-faint">
            <Trash2 size={15} />
          </button>
        </div>
      ))}
      <div className="flex justify-between">
        <button onClick={() => setLines([...lines, { label: '', qty: 1, unit: 0, vat: 20 }])} className="text-[13px] font-semibold text-[#7c3aed]">
          + Ajouter un poste
        </button>
        <button onClick={() => setLines([{ label: 'Recherche de fuite', qty: 1, unit: 220, vat: 20 }, { label: 'Réfection plafond salle de bains', qty: 1, unit: 640, vat: 20 }, { label: 'Peinture', qty: 1, unit: 310, vat: 20 }])} className="text-[12px] text-muted underline">
          Exemple
        </button>
      </div>
      <button onClick={() => setFile(file ? '' : 'rapport_estimation.pdf')} className={cn('flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-dashed text-[13px] font-semibold', file ? 'border-[#7c3aed] text-[#7c3aed]' : 'border-line-strong text-muted')}>
        <Upload size={14} /> {file || 'Joindre le PDF (démo)'}
      </button>
      <Btn disabled={!ttc} onClick={() => onSave({ amount: ttc, lines: lines.filter((l) => l.label && l.unit), file: file || undefined, date: TODAY })}>
        Transmettre · {eur(ttc, true)} TTC
      </Btn>
    </div>
  )
}
function DecisionForm({ onSave }: { onSave: (d: { accepted: boolean; franchise?: number; reason?: string }) => void }) {
  const [acc, setAcc] = useState<boolean | null>(null)
  const [franchise, setFranchise] = useState(150)
  const [reason, setReason] = useState('')
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <button onClick={() => setAcc(true)} className={cn('flex h-11 items-center justify-center gap-1.5 rounded-xl border text-[13.5px] font-semibold', acc === true ? 'border-ok bg-ok-bg text-ok' : 'border-line')}>
          <Check size={14} /> Accepter
        </button>
        <button onClick={() => setAcc(false)} className={cn('flex h-11 items-center justify-center gap-1.5 rounded-xl border text-[13.5px] font-semibold', acc === false ? 'border-crit bg-crit-bg text-crit' : 'border-line')}>
          <X size={14} /> Refuser
        </button>
      </div>
      {acc === true && (
        <label className="block text-[12.5px] font-semibold">
          Franchise applicable (€)
          <input type="number" value={franchise} onChange={(e) => setFranchise(+e.target.value)} className={cn(inp, 'mt-1')} />
        </label>
      )}
      {acc === false && <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Motif du refus (obligatoire)" className={inp} />}
      <Btn disabled={acc === null || (acc === false && reason.trim().length < 5)} onClick={() => onSave(acc ? { accepted: true, franchise } : { accepted: false, reason: reason.trim() })}>
        Transmettre la décision
      </Btn>
    </div>
  )
}
function IndemnityForm({ suggested, onSave }: { suggested: number; onSave: (i: { amount: number; payee: 'locataire' | 'proprietaire' | 'artisan' }) => void }) {
  const [amount, setAmount] = useState(Math.max(0, r2(suggested)))
  const [payee, setPayee] = useState<'locataire' | 'proprietaire' | 'artisan'>('artisan')
  return (
    <div className="space-y-3">
      <input type="number" value={amount || ''} onChange={(e) => setAmount(+e.target.value)} className={inp} />
      <div className="grid grid-cols-3 gap-2">
        {(
          [
            ['artisan', 'Artisan direct'],
            ['locataire', 'Assuré'],
            ['proprietaire', 'Propriétaire'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} onClick={() => setPayee(k)} className={cn('h-10 rounded-xl border text-[12.5px] font-semibold', payee === k ? 'border-[#7c3aed] bg-[#f3efff] text-[#7c3aed]' : 'border-line')}>
            {l}
          </button>
        ))}
      </div>
      <Btn disabled={!amount} onClick={() => onSave({ amount, payee })}>
        Enregistrer l’indemnisation
      </Btn>
    </div>
  )
}
function DocForm({ onSave }: { onSave: (d: { name: string; kind: 'rapport' | 'accord' | 'autre' }) => void }) {
  const [kind, setKind] = useState<'rapport' | 'accord' | 'autre'>('rapport')
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-2">
        {(
          [
            ['rapport', 'Rapport d’expertise'],
            ['accord', 'Lettre d’accord'],
            ['autre', 'Autre'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} onClick={() => setKind(k)} className={cn('h-10 rounded-xl border text-[12px] font-semibold', kind === k ? 'border-[#7c3aed] bg-[#f3efff] text-[#7c3aed]' : 'border-line')}>
            {l}
          </button>
        ))}
      </div>
      <Btn onClick={() => onSave({ name: `${kind === 'rapport' ? 'rapport_expertise' : kind === 'accord' ? 'lettre_accord' : 'document'}_${Date.now() % 1000}.pdf`, kind })}>
        Déposer le document (démo)
      </Btn>
    </div>
  )
}
