import { AlertTriangle, BookOpen, Check, CheckCircle2, Circle, Clock, ExternalLink, Paperclip, ShieldCheck } from 'lucide-react'
import { useMemo, useState } from 'react'
import { RULES, TEXTS, checklist, lotRegime, type CheckItem, type LegalRule } from '../data/legal'
import { TODAY } from '../data/seed'
import type { Lease, Lot, Regime } from '../data/types'
import { fmtDate, relDays } from '../lib/format'
import { regimeMeta } from '../lib/status'
import { useStore } from '../store/store'
import { Button, Dialog, Field, Input, Status, Textarea, cn, type Tone } from './kit'

export const regimeTone: Record<Regime, Tone> = { libre: 'brand', protege: 'warn', loi887: 'neutral' }

const REGIMES: { v: Regime; title: string; desc: string; src: string }[] = [
  { v: 'libre', title: 'Secteur libre', desc: 'Locaux non soumis aux lois n° 1.235 et n° 887. Aucune formalité administrative codée.', src: '' },
  { v: 'protege', title: 'Loi n° 1.235 · secteur protégé', desc: 'Locaux construits ou achevés avant le 1er septembre 1947, loués aux personnes protégées selon l’ordre de priorité.', src: 'l1235' },
  { v: 'loi887', title: 'Loi n° 887', desc: 'Locaux des 1re et 2e catégories (ordonnance-loi n° 669). Locataires éligibles, bail de 6 ans.', src: 'l887' },
]

/** Lien vers la source officielle consultée. */
export function SourceChip({ rule }: { rule: LegalRule }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {rule.sources.map((s) => (
        <a key={s.text + s.article} href={TEXTS[s.text].url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 rounded-full bg-mist px-2 py-0.5 text-[11.5px] font-semibold text-body hover:bg-frost hover:text-electric">
          <BookOpen size={11} />
          {TEXTS[s.text].title.replace(/ du .*/, '')} · {s.article}
        </a>
      ))}
    </span>
  )
}

export function ToValidate({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full bg-[#fff4e0] px-2 py-0.5 text-[11px] font-bold text-[#b54708]', className)}>
      <AlertTriangle size={11} /> À valider juridiquement
    </span>
  )
}

/** Carte « Régime » d'un lot : suggestion → confirmation par le gestionnaire. */
export function RegimeCard({ lot, compact }: { lot: Lot; compact?: boolean }) {
  const b = useStore((s) => s.buildings.find((x) => x.id === lot.buildingId))
  const [open, setOpen] = useState(false)
  const regime = lotRegime(lot, b?.regime)
  const check = lot.regimeCheck
  const confirmed = check?.status === 'confirme'
  return (
    <section className={cn(compact ? 'rounded-2xl border border-line bg-white p-4' : 'card p-7')}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[12.5px] font-medium text-muted">Régime juridique</div>
          <div className={cn('mt-1 font-bold tracking-[-0.01em]', compact ? 'text-[15px]' : 'text-[18px]')}>{regimeMeta[regime].label}</div>
        </div>
        {confirmed ? (
          <Status tone="ok">
            <ShieldCheck size={12} /> Confirmé
          </Status>
        ) : (
          <Status tone="warn">À confirmer</Status>
        )}
      </div>
      <div className="mt-2 text-[13px] leading-relaxed text-muted">
        {check?.basis}
        {confirmed && check?.by && (
          <>
            {' '}
            · par {check.by} le {fmtDate(check.at!)}
          </>
        )}
      </div>
      <Button size="sm" variant={confirmed ? 'secondary' : 'brand'} className="mt-4" onClick={() => setOpen(true)}>
        {confirmed ? 'Modifier le régime' : 'Vérifier et confirmer'}
      </Button>
      <RegimeDialog open={open} onClose={() => setOpen(false)} lot={lot} current={regime} />
    </section>
  )
}

export function RegimeDialog({ open, onClose, lot, current }: { open: boolean; onClose: () => void; lot: Lot; current: Regime }) {
  const b = useStore((s) => s.buildings.find((x) => x.id === lot.buildingId))!
  const confirmRegime = useStore((s) => s.confirmRegime)
  const toast = useStore((s) => s.toast)
  const [v, setV] = useState<Regime>(current)
  const [basis, setBasis] = useState(lot.regimeCheck?.basis ?? '')
  const [ok, setOk] = useState(false)
  return (
    <Dialog open={open} onClose={onClose} width={560}>
      <div className="text-[13px] font-semibold text-brand">
        {b.name} · {lot.number}
      </div>
      <h2 className="mt-1 text-[24px] font-bold tracking-[-0.02em]">Quel régime s’applique à ce lot ?</h2>
      <p className="mt-2 text-[14px] text-muted">
        LocMate propose un régime d’après l’immeuble (achevé en {b.built}). La décision vous appartient et elle est tracée.
      </p>
      <div className="mt-5 space-y-2.5">
        {REGIMES.map((r) => (
          <button key={r.v} onClick={() => setV(r.v)} className={cn('w-full rounded-[18px] border p-4 text-left transition', v === r.v ? 'border-brand shadow-[0_0_0_4px_rgba(31,107,255,0.12)]' : 'border-line hover:border-[#c3d6fb]')}>
            <div className="flex items-center gap-2">
              <span className="text-[15px] font-bold">{r.title}</span>
              {b.regime === r.v && <Status tone="brand">Suggéré</Status>}
            </div>
            <div className="mt-1 text-[13px] text-muted">{r.desc}</div>
            {r.src && (
              <a href={TEXTS[r.src as 'l1235'].url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="mt-2 inline-flex items-center gap-1 text-[12px] font-semibold text-brand">
                Texte consolidé sur Legimonaco <ExternalLink size={11} />
              </a>
            )}
          </button>
        ))}
      </div>
      <Field label="Justification" className="mt-5">
        <Textarea rows={2} value={basis} onChange={(e) => setBasis(e.target.value)} placeholder="Ex. immeuble achevé en 1931, lot déclaré à la Direction de l’Habitat" />
      </Field>
      <label className="mt-4 flex items-start gap-2.5 text-[13.5px] text-body">
        <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#1f6bff]" />
        J’ai vérifié la situation du lot. Le choix est enregistré à mon nom dans le journal.
      </label>
      <div className="mt-6 flex justify-end gap-2">
        <Button onClick={onClose}>Annuler</Button>
        <Button
          variant="brand"
          disabled={!ok || !basis.trim()}
          onClick={() => {
            confirmRegime(lot.id, v, basis.trim())
            toast({ title: `Régime confirmé : ${regimeMeta[v].short}`, description: 'Décision tracée dans le journal de conformité', tone: 'success' })
            onClose()
          }}
        >
          Confirmer le régime
        </Button>
      </div>
    </Dialog>
  )
}

export const statusMeta: Record<CheckItem['status'], { label: string; tone: Tone }> = {
  fait: { label: 'Fait', tone: 'ok' },
  a_faire: { label: 'À faire', tone: 'brand' },
  retard: { label: 'Délai dépassé', tone: 'crit' },
  auto_ok: { label: 'Conforme', tone: 'ok' },
  auto_ko: { label: 'À vérifier', tone: 'warn' },
}

export function useChecklist(lot: Lot | undefined, lease: Lease | undefined) {
  const b = useStore((s) => s.buildings.find((x) => x.id === lot?.buildingId))
  const params = useStore((s) => s.ruleParams)
  const states = useStore((s) => s.compliance)
  return useMemo(() => (lot ? checklist(lotRegime(lot, b?.regime), { lot, lease }, params, states) : []), [lot, lease, b, params, states])
}

/** Dossier de conformité : formalités, délais et pièces, chaque action est tracée. */
export function ComplianceList({ items, refLabel }: { items: CheckItem[]; refLabel: string }) {
  const [doing, setDoing] = useState<CheckItem | null>(null)
  if (!items.length)
    return <div className="rounded-2xl bg-mist p-5 text-[13.5px] text-muted">Aucune formalité administrative codée pour ce régime. Les obligations découlent du bail.</div>
  return (
    <>
      <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
        {items.map((it) => {
          const m = statusMeta[it.status]
          return (
            <div key={it.key} className="flex items-start gap-3 bg-white px-4 py-3.5">
              <span className="mt-0.5">
                {it.status === 'fait' || it.status === 'auto_ok' ? <CheckCircle2 size={18} className="text-ok" /> : it.status === 'retard' ? <AlertTriangle size={18} className="text-crit" /> : it.status === 'auto_ko' ? <AlertTriangle size={18} className="text-warn" /> : <Circle size={18} className="text-faint" />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[14px] font-semibold text-ink">{it.label}</span>
                  <Status tone={m.tone}>{m.label}</Status>
                </div>
                <div className="mt-1 text-[12.5px] leading-relaxed text-muted">
                  {it.auto ? it.auto.detail : it.rule.summary}
                  {it.due && it.status !== 'fait' && (
                    <span className={cn('ml-1 font-semibold', it.status === 'retard' ? 'text-crit' : 'text-body')}>
                      · <Clock size={11} className="mb-0.5 inline" /> {ruleDelayText(it)} : {fmtDate(it.due)} ({relDays(it.due)})
                    </span>
                  )}
                  {it.state.done && (
                    <span className="ml-1">
                      · fait le {fmtDate(it.state.at!)} par {it.state.by}
                      {it.state.proof && (
                        <>
                          {' '}
                          · <Paperclip size={11} className="mb-0.5 inline" /> {it.state.proof}
                        </>
                      )}
                    </span>
                  )}
                </div>
                <div className="mt-2">
                  <SourceChip rule={it.rule} />
                </div>
              </div>
              {!it.state.done && !(it.auto && !it.due) && (
                <Button size="sm" onClick={() => setDoing(it)}>
                  Tracer
                </Button>
              )}
            </div>
          )
        })}
      </div>
      <TraceDialog item={doing} refLabel={refLabel} onClose={() => setDoing(null)} />
    </>
  )
}

const ruleDelayText = (it: CheckItem) => (it.rule.delay?.direction === 'avant' ? 'au plus tard' : 'échéance')

function TraceDialog({ item, refLabel, onClose }: { item: CheckItem | null; refLabel: string; onClose: () => void }) {
  const setCompliance = useStore((s) => s.setCompliance)
  const toast = useStore((s) => s.toast)
  const [date, setDate] = useState(TODAY)
  const [proof, setProof] = useState('')
  return (
    <Dialog open={!!item} onClose={onClose} width={500}>
      {item && (
        <>
          <div className="text-[13px] font-semibold text-brand">{refLabel}</div>
          <h2 className="mt-1 text-[22px] font-bold tracking-[-0.02em]">{item.label}</h2>
          <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{item.rule.summary}</p>
          <div className="mt-5 grid gap-4">
            <Field label="Date de réalisation">
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field label={`Pièce justificative${item.rule.proof ? ` · ${item.rule.proof}` : ''}`} hint="Démo : le nom du fichier suffit, aucun envoi réel.">
              <Input value={proof} onChange={(e) => setProof(e.target.value)} placeholder="Ex. accuse-reception-DH.pdf" />
            </Field>
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <Button onClick={onClose}>Annuler</Button>
            <Button
              variant="brand"
              icon={<Check size={15} />}
              disabled={!proof.trim()}
              onClick={() => {
                setCompliance(item.key, { done: true, at: date, by: 'Camille Rinaldi', proof: proof.trim() }, `${item.label} · tracé`, refLabel)
                toast({ title: 'Formalité tracée', description: `${item.label} · ${refLabel}`, tone: 'success' })
                setProof('')
                onClose()
              }}
            >
              Enregistrer
            </Button>
          </div>
        </>
      )}
    </Dialog>
  )
}

export const _rules = RULES
