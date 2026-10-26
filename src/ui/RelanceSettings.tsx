/**
 * Paramètres › Relances et automatisations (repris à l'onboarding) : toutes les familles de relances,
 * avec leurs délais modifiables, le mode (automatique / à valider) et l'activation.
 * Loyers : règles existantes (relanceRules). Appels de fonds, dépôts, assurances : reminderRules.
 */
import { motion } from 'framer-motion'
import { FAMILIES, dayLabel, type ReminderFamily, type ReminderRule } from '../data/reminders'
import { useStore } from '../store/store'
import { cn } from './kit'

const TO = { proprietaire: 'Propriétaire', locataire: 'Locataire', agence: 'Agence (rappel interne)' }

function Toggle({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }) {
  return (
    <button onClick={onChange} role="switch" aria-checked={on} aria-label={label} className={cn('relative h-7 w-12 shrink-0 rounded-full transition-colors', on ? 'bg-brand' : 'bg-line-strong')}>
      <motion.span className="absolute top-1 left-1 h-5 w-5 rounded-full bg-white shadow" animate={{ x: on ? 20 : 0 }} transition={{ type: 'spring', stiffness: 600, damping: 35 }} />
    </button>
  )
}

function Mode({ mode, onChange }: { mode: 'auto' | 'validation'; onChange: () => void }) {
  return (
    <button onClick={onChange} className={cn('h-8 w-[104px] shrink-0 rounded-full text-[12px] font-semibold', mode === 'auto' ? 'bg-frost text-electric' : 'bg-mist text-muted')}>
      {mode === 'auto' ? 'Automatique' : 'À valider'}
    </button>
  )
}

/** Délai en jours : « J+ » (après) ou « J− » (avant) l'événement. */
function Days({ value, onChange, label, sign = 1, disabled }: { value: number; onChange: (n: number) => void; label: string; sign?: 1 | -1; disabled?: boolean }) {
  return (
    <span className="flex shrink-0 items-center gap-1 text-[13px] font-semibold text-muted">
      J{sign > 0 ? '+' : '−'}
      <input type="number" min={0} max={120} value={Math.abs(value)} disabled={disabled} onChange={(e) => onChange(sign * Math.max(0, Math.min(120, Math.round(+e.target.value || 0))))} className="num h-8 w-16 rounded-xl border border-line-strong bg-white px-2 text-right text-[14px] text-ink outline-none focus:border-brand" aria-label={`Délai · ${label}`} />
    </span>
  )
}

function Row({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3 px-5 py-3.5">
      <div className="min-w-0 flex-1">
        <div className="text-[15px] font-semibold">{title}</div>
        <div className="text-[13px] text-muted">{sub}</div>
      </div>
      {children}
    </div>
  )
}

export function RelanceSettings({ compact }: { compact?: boolean }) {
  const rent = useStore((s) => s.relanceRules)
  const toggleRule = useStore((s) => s.toggleRule)
  const rules = useStore((s) => s.reminderRules)
  const setRule = useStore((s) => s.setReminderRule)
  const avisLead = useStore((s) => s.avisLeadDays)
  const setAvisLead = useStore((s) => s.setAvisLeadDays)
  const family = (f: ReminderFamily) => rules.filter((r) => r.family === f)
  const sub = (r: ReminderRule) => `${TO[r.to]} · ${dayLabel(r)} ${r.day === 0 ? '' : FAMILIES[r.family].ref}`.trim()
  return (
    <div className="space-y-6" data-testid="relance-settings">
      <section>
        <h3 className="mb-2 text-[15px] font-bold">Loyers impayés</h3>
        <div className="card divide-y divide-line">
          {rent.map((r) => (
            <Row key={r.level} title={r.label} sub={`Locataire · ${r.channel === 'app' ? 'message dans l’application' : 'courrier, envoyé hors de LocMate'} · jours après l’échéance`}>
              <Days value={r.day} label={r.label} onChange={(day) => toggleRule(r.level, { day })} />
              {r.channel === 'app' ? <Mode mode={r.mode} onChange={() => toggleRule(r.level, { mode: r.mode === 'auto' ? 'validation' : 'auto' })} /> : <span className="flex h-8 w-[104px] shrink-0 items-center justify-center rounded-full bg-mist text-[12px] font-semibold text-muted">À valider</span>}
              <Toggle on={r.enabled} label={r.label} onChange={() => toggleRule(r.level, { enabled: !r.enabled })} />
            </Row>
          ))}
        </div>
      </section>
      {!compact && (
        <section>
          <h3 className="mb-2 text-[15px] font-bold">Avis d’échéance</h3>
          <div className="card">
            <Row title="Préparer les avis d’échéance" sub="Locataire · à vérifier puis envoyer, jours avant chaque période">
              <Days value={-avisLead} sign={-1} label="Avis d’échéance" onChange={(n) => setAvisLead(-n)} />
              <span className="hidden w-[164px] shrink-0 sm:block" />
            </Row>
          </div>
        </section>
      )}
      {(Object.keys(FAMILIES) as ReminderFamily[]).map((f) => (
        <section key={f}>
          <h3 className="mb-2 text-[15px] font-bold">{FAMILIES[f].title}</h3>
          <div className="card divide-y divide-line">
            {family(f).map((r) => (
              <Row key={r.id} title={r.label} sub={sub(r)}>
                {r.id === 'depots-0' || r.id === 'depots-3' ? <span className="shrink-0 text-[13px] font-semibold text-muted">{r.id === 'depots-0' ? 'À la sortie' : 'À l’envoi'}</span> : <Days value={r.day} sign={r.day < 0 ? -1 : 1} label={r.label} onChange={(day) => setRule(r.id, { day })} />}
                <Mode mode={r.mode} onChange={() => setRule(r.id, { mode: r.mode === 'auto' ? 'validation' : 'auto' })} />
                <Toggle on={r.enabled} label={r.label} onChange={() => setRule(r.id, { enabled: !r.enabled })} />
              </Row>
            ))}
          </div>
          {f === 'depots' && <p className="mt-2 text-[12px] text-faint">Délais comptés depuis la sortie du locataire ; la date limite de restitution est de 2 mois (à valider au regard du droit monégasque).</p>}
        </section>
      ))}
      <p className="text-[12px] text-faint">« Automatique » : le message part seul dans l’application à la date prévue. « À valider » : il est préparé et vous attend dans « À faire aujourd’hui ». Aucun e-mail ni SMS n’est envoyé sans service d’envoi configuré (simulation). Délais d’exemple, à valider juridiquement.</p>
    </div>
  )
}
