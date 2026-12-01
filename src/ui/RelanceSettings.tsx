/**
 * Paramètres › Relances et automatisations (repris à l'onboarding) : toutes les familles de relances,
 * avec leurs délais modifiables, le mode (automatique / à valider) et l'activation.
 * Loyers : règles existantes (relanceRules). Appels de fonds, dépôts, assurances : reminderRules.
 */
import { ed } from '../lib/edition'
import { motion } from 'framer-motion'
import { FAMILIES, type ReminderFamily, type ReminderRule } from '../data/reminders'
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

function Mode({ mode, onChange, fixed }: { mode: 'auto' | 'validation'; onChange?: () => void; fixed?: boolean }) {
  return (
    <button onClick={onChange} disabled={fixed} className={cn('h-[26px] w-[150px] shrink-0 rounded-full px-2.5 text-left text-[12px] font-semibold', mode === 'auto' ? 'bg-[#e4f6ec] text-[#0f7a4a]' : 'bg-[#fff4e0] text-[#9a5a00]')} title={fixed ? 'Toujours à valider' : 'Changer le mode'}>
      {mode === 'auto' ? 'Automatique' : 'À valider avant envoi'}
    </button>
  )
}

/** Délai éditable, affiché comme dans le canvas : « J+5 », « J−15 ». */
function Days({ value, onChange, label, sign = 1, disabled }: { value: number; onChange: (n: number) => void; label: string; sign?: 1 | -1; disabled?: boolean }) {
  return (
    <span className="flex w-16 shrink-0 items-center text-[14px] font-bold text-brand">
      J{sign > 0 ? '+' : '−'}
      <input type="number" min={0} max={120} value={Math.abs(value)} disabled={disabled} onChange={(e) => onChange(sign * Math.max(0, Math.min(120, Math.round(+e.target.value || 0))))} className="num w-10 rounded-md bg-transparent px-0.5 text-[14px] font-bold text-brand outline-none hover:bg-[#eef4ff] focus:bg-[#eef4ff]" aria-label={`Délai · ${label}`} />
    </span>
  )
}

function Fixed({ children }: { children: string }) {
  return <span className="w-16 shrink-0 text-[14px] font-bold text-brand">{children}</span>
}

function Row({ when, title, sub, channel, children }: { when: React.ReactNode; title: string; sub: string; channel: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-[#f1f3f8] py-2.5">
      {when}
      <div className="min-w-0 flex-1">
        <div className="text-[14px] font-semibold">{title}</div>
        <div className="text-[12px] text-muted">{sub}</div>
      </div>
      <span className="hidden w-40 shrink-0 text-[13px] text-body md:block">{channel}</span>
      {children}
    </div>
  )
}

function Card({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <section className="card px-5 pt-5 pb-2">
      <h3 className="text-[17px] font-bold">{title}</h3>
      <p className="mb-2 text-[12.5px] text-muted">{sub}</p>
      {children}
    </section>
  )
}

const CHANNEL = { proprietaire: ed('Espace propriétaire', 'E-mail'), locataire: ed('Application', 'E-mail'), agence: 'Tâche agence' }
const SUB: Record<string, string> = {
  'appels-1': ed('Message dans son espace, avec la référence à indiquer', 'E-mail avec la référence à indiquer'),
  'appels-2': 'Appel du gestionnaire proposé dans « À faire »',
  'depots-0': 'Ajouté à « À faire aujourd’hui »',
  'depots-1': 'Si le décompte n’est pas envoyé ou le dépôt pas restitué',
  'depots-2': 'Signalée en rouge sur la carte et dans Finances',
  'depots-3': ed('Décompte dans son application, puis avis de restitution', 'Décompte par e-mail, puis avis de restitution'),
  'assurance-1': ed('Le locataire dépose le document dans l’application', 'Le locataire envoie le document par e-mail'),
  'assurance-2': ed('Rappel dans l’application le jour de l’expiration', 'Rappel par e-mail le jour de l’expiration'),
  'assurance-3': 'Relance après expiration, signalée au gestionnaire',
}
const RENT_SUB = [ed('Message dans l’application du locataire', 'E-mail au locataire'), 'Lettre avec le montant dû et le relevé de compte', 'Courrier recommandé à imprimer']
const DEADLINE = 60

export function RelanceSettings({ compact }: { compact?: boolean }) {
  const rent = useStore((s) => s.relanceRules)
  const toggleRule = useStore((s) => s.toggleRule)
  const rules = useStore((s) => s.reminderRules)
  const setRule = useStore((s) => s.setReminderRule)
  const avisLead = useStore((s) => s.avisLeadDays)
  const setAvisLead = useStore((s) => s.setAvisLeadDays)
  const family = (f: ReminderFamily) => rules.filter((r) => r.family === f)
  const when = (r: ReminderRule) => {
    if (r.id === 'depots-0') return <Fixed>Départ</Fixed>
    if (r.id === 'depots-3') return <Fixed>Envoi</Fixed>
    // Rappels des dépôts : affichés par rapport à la date limite (2 mois après la sortie)
    if (r.family === 'depots') return <Days value={DEADLINE - r.day} sign={-1} label={r.label} onChange={(n) => setRule(r.id, { day: DEADLINE + n })} />
    if (r.day === 0) return <Fixed>J+0</Fixed>
    return <Days value={r.day} sign={r.day < 0 ? -1 : 1} label={r.label} onChange={(day) => setRule(r.id, { day })} />
  }
  const famSub: Record<ReminderFamily, string> = {
    appels: 'Après l’envoi d’un appel de fonds, tant que le versement n’est pas reçu.',
    depots: 'À partir du départ du locataire, jusqu’à la restitution.',
    assurance: 'Avant et après la date d’expiration de l’attestation du locataire.',
  }
  return (
    <div className="space-y-4" data-testid="relance-settings">
      <Card title="Loyers impayés" sub="À partir de la date d’échéance, tant que le loyer n’est pas réglé.">
        {rent.map((r, i) => (
          <Row key={r.level} when={<Days value={r.day} label={r.label} onChange={(day) => toggleRule(r.level, { day })} />} title={r.label} sub={RENT_SUB[i] ?? ''} channel={r.channel === 'app' ? ed(r.level === 1 ? 'Application' : 'Application et e-mail', 'E-mail') : 'Courrier'}>
            {r.channel === 'app' ? <Mode mode={r.mode} onChange={() => toggleRule(r.level, { mode: r.mode === 'auto' ? 'validation' : 'auto' })} /> : <Mode mode="validation" fixed />}
            <Toggle on={r.enabled} label={r.label} onChange={() => toggleRule(r.level, { enabled: !r.enabled })} />
          </Row>
        ))}
      </Card>
      {(Object.keys(FAMILIES) as ReminderFamily[]).map((f) => (
        <Card key={f} title={FAMILIES[f].title} sub={famSub[f]}>
          {family(f).map((r) => (
            <Row key={r.id} when={when(r)} title={r.label} sub={SUB[r.id] ?? ''} channel={CHANNEL[r.to]}>
              <Mode mode={r.mode} onChange={() => setRule(r.id, { mode: r.mode === 'auto' ? 'validation' : 'auto' })} />
              <Toggle on={r.enabled} label={r.label} onChange={() => setRule(r.id, { enabled: !r.enabled })} />
            </Row>
          ))}
        </Card>
      ))}
      {!compact && (
        <Card title="Avis d’échéance" sub="Préparés avant chaque période, vérifiés puis envoyés au locataire.">
          <Row when={<Days value={-avisLead} sign={-1} label="Avis d’échéance" onChange={(n) => setAvisLead(-n)} />} title="Préparer les avis d’échéance" sub="Affichés dans « À faire aujourd’hui »" channel={ed('Application', 'E-mail')}>
            <Mode mode="validation" fixed />
            <span className="w-12 shrink-0" />
          </Row>
        </Card>
      )}
      <p className="text-[12px] text-[#6b7487]">Aucun e-mail ni SMS n’est envoyé sans service d’envoi configuré (simulation). Délais d’exemple, à valider au regard du droit monégasque ; la restitution du dépôt est attendue au plus tard 2 mois après la sortie.</p>
    </div>
  )
}
