/**
 * Envoyer une relance sans quitter l'écran : le message est prérempli à partir du modèle de l'agence
 * (variables remplies pour ce locataire), modifiable librement, avec la lettre et les avis joints en PDF.
 */
import { Copy, FileText, RotateCcw, Send } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { TODAY } from '../data/seed'
import { eur } from '../lib/format'
import { relanceAttachments } from '../lib/relanceDocs'
import { relanceState } from '../lib/relances'
import { statementCoverage } from '../lib/statements'
import { ctxOf, relanceTemplateId, tenantVars } from '../lib/templates'
import { useStore } from '../store/store'
import { copyText } from '../screens/Messages'
import { Button, Sheet, Status } from './kit'
import { RelanceAttachments } from './RelanceAttachments'

export function RelanceComposer({ tenantId, onClose }: { tenantId: string | null; onClose: () => void }) {
  if (!tenantId) return <Sheet open={false} onClose={onClose}>{null}</Sheet>
  return <Composer key={tenantId} tenantId={tenantId} onClose={onClose} />
}

function Composer({ tenantId, onClose }: { tenantId: string; onClose: () => void }) {
  const s = useStore()
  const nav = useNavigate()
  const cov = statementCoverage(s.bankStatements, s.statementFrequency)
  const st = relanceState(s.echeances, tenantId, s.relanceRules, TODAY, cov.coveredUntil)
  const rule = st?.next ?? [...s.relanceRules].sort((a, b) => b.level - a.level)[0]
  const t = s.tenants.find((x) => x.id === tenantId)
  const owed = st?.owed ?? 0
  const model = s.fillTemplate(relanceTemplateId(rule.level), tenantVars(ctxOf(s), tenantId, { amount: owed }))
  const [text, setText] = useState(model)
  const courrier = rule.channel === 'courrier'
  const send = () => {
    s.sendRelance({ tenantId, level: rule.level, date: TODAY, subject: rule.label, amount: owed, channel: courrier ? 'Courrier' : 'E-mail', text })
    s.toast({ title: courrier ? `${rule.label} marquée comme envoyée` : `${rule.label} envoyée dans l’application`, description: `${t?.firstName} ${t?.lastName} · ${text === model ? 'message du modèle' : 'message personnalisé'} · PDF joints` })
    onClose()
  }
  return (
    <Sheet
      open
      onClose={onClose}
      width={640}
      title={`${rule.label} · ${t?.firstName} ${t?.lastName}`}
      subtitle={`${eur(owed, true)} dus · ${courrier ? 'courrier recommandé avec AR, envoyé hors de LocMate' : 'message et PDF dans l’application du locataire'}`}
      footer={
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="brand" icon={courrier ? <FileText size={15} /> : <Send size={15} />} onClick={send} disabled={!text.trim()} data-testid="composer-send">
            {courrier ? 'Marquer comme envoyée par courrier' : 'Envoyer dans l’application'}
          </Button>
          <Button icon={<Copy size={14} />} onClick={() => copyText(text, s.toast)}>
            Copier
          </Button>
        </div>
      }
    >
      <div className="space-y-4" data-testid="relance-composer">
        <div className="flex flex-wrap items-center gap-2">
          <Status tone={rule.level >= 3 ? 'crit' : 'warn'}>{rule.label}</Status>
          {text !== model && <Status tone="brand">Message personnalisé</Status>}
        </div>
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="relance-text" className="text-[13px] font-semibold">
              Message
            </label>
            <span className="flex gap-3">
              {text !== model && (
                <button onClick={() => setText(model)} className="flex items-center gap-1 text-[12.5px] font-semibold text-brand">
                  <RotateCcw size={12} /> Rétablir le modèle
                </button>
              )}
              <button onClick={() => (onClose(), nav('/parametres?section=relances'))} className="text-[12.5px] font-semibold text-muted hover:text-brand">
                Modifier le modèle pour tous →
              </button>
            </span>
          </div>
          <textarea id="relance-text" value={text} onChange={(e) => setText(e.target.value)} rows={9} className="w-full rounded-2xl border border-line bg-white px-4 py-3 text-[14px] leading-relaxed outline-none focus:border-brand" data-testid="composer-text" />
          <p className="mt-1 text-[12px] text-faint">Prérempli avec le modèle de l’agence et les informations du locataire. Vos modifications ne valent que pour cet envoi ; la lettre PDF reprend ce texte.</p>
        </div>
        <div>
          <div className="text-[13px] font-semibold">{courrier ? 'À imprimer et envoyer en recommandé avec AR' : 'Joints en PDF'}</div>
          <RelanceAttachments items={relanceAttachments({ echeances: s.echeances }, tenantId, rule.label, TODAY)} r={{ tenantId, level: rule.level, subject: rule.label, text, date: TODAY }} />
        </div>
      </div>
    </Sheet>
  )
}
