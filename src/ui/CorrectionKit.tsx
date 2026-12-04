/**
 * Briques communes à toute correction d'une opération passée (règles : lib/corrections.ts).
 * Mêmes trois éléments partout (Opérations, compte du lot, loyers) : le motif obligatoire, le mois où la correction passe,
 * et l'aperçu « Ce qui sera passé » avant d'enregistrer.
 */
import { MIN_REASON, correctsMention, deMonth, isValidated, postingPeriod } from '../lib/corrections'
import { monthName } from '../lib/finance'
import { eur } from '../lib/format'
import { TODAY } from '../data/seed'
import { useStore } from '../store/store'
import { Field, Textarea, cn } from './kit'

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Motif obligatoire : le bouton d'enregistrement reste grisé sans lui. */
export function ReasonField({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <Field label="Motif de la correction (obligatoire)" hint={value.trim().length < MIN_REASON ? `${MIN_REASON} caractères au moins · enregistré avec votre nom et la date` : 'Enregistré avec votre nom et la date, dans l’historique de l’opération'}>
      <Textarea rows={2} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder ?? 'Ex. : virement de Mme Girard rattaché par erreur à M. Faure'} data-testid="correction-reason" />
    </Field>
  )
}

/** Où passe la correction : le mois d'origine s'il n'est pas validé, sinon le mois en cours (« corrige <mois> »). */
export function usePosting(ownerIds: (string | undefined)[], origin: string) {
  const closedPeriods = useStore((s) => s.closedPeriods)
  const statementsGenerated = useStore((s) => s.statementsGenerated)
  const validated = ownerIds.some((o) => isValidated({ closedPeriods, statementsGenerated }, o, origin))
  return { validated, ...postingPeriod(origin, validated, TODAY.slice(0, 7)) }
}

/** Bandeau du mois validé : le mois ne change plus, la correction passe au relevé suivant. */
export function PostingNotice({ origin, period, validated }: { origin: string; period: string; validated: boolean }) {
  if (!validated) return <p className="text-[12.5px] text-muted">{cap(monthName(origin))} n’est pas encore validé : la correction s’applique à ce mois-là.</p>
  return (
    <div className="rounded-xl bg-warn-bg px-3.5 py-2.5 text-[13px]" data-testid="correction-validated">
      <b>{cap(monthName(origin))} est validé :</b> il ne change plus. La correction passe sur {monthName(period)}, avec la mention « {correctsMention(origin)} », et apparaît sur le relevé et l’avis {deMonth(period)}.
    </div>
  )
}

/** Aperçu avant d'enregistrer : chaque compte touché et le montant. */
export function PostingPlan({ rows, foot }: { rows: { label: string; amount: number; tone?: 'ok' }[]; foot?: string }) {
  return (
    <div className="rounded-2xl bg-mist px-4 py-3" data-testid="correction-plan">
      <div className="text-[11.5px] font-semibold tracking-[0.08em] text-muted uppercase">Ce qui sera passé</div>
      <div className="mt-1.5 space-y-1">
        {rows.map((r, i) => (
          <div key={i} className="flex items-baseline justify-between gap-3 text-[13.5px]">
            <span className="text-body">{r.label}</span>
            <span className={cn('num shrink-0 font-semibold', r.tone === 'ok' && 'text-ok')}>{r.amount > 0 ? '+ ' : r.amount < 0 ? '− ' : ''}{eur(Math.abs(r.amount), true)}</span>
          </div>
        ))}
      </div>
      {foot && <div className="mt-2 border-t border-line pt-2 text-[12.5px] text-muted">{foot}</div>}
    </div>
  )
}
