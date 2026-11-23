/**
 * Finances › sélecteur de mois : le mois en cours, ou un mois passé consulté avec la même interface.
 * Rien n'est figé : un élément d'un mois passé qui n'était pas réglé reste ouvert et se traite
 * dans le mois où il arrive (« loyer de septembre reçu en octobre »). Pas de mois futur.
 */
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo } from 'react'
import { CURRENT_PERIOD, PERIOD, TODAY, addMonths } from '../data/seed'
import { dueOf, monthName, paidOf, receiptMonth } from '../lib/finance'
import { eur, fmtDayMonth } from '../lib/format'
import { useStore } from '../store/store'
import { cn } from '../ui/kit'

/** Mois consultables : l'historique de la démonstration (mai → mois en cours). */
export const MONTHS = ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', CURRENT_PERIOD]
const cap = (x: string) => x.replace(/^./, (c) => c.toUpperCase())
const short = (p: string) => monthName(p).split(' ')[0]

export function MonthPicker({ value, onChange }: { value: string; onChange: (p: string) => void }) {
  const i = MONTHS.indexOf(value)
  return (
    <div className="flex items-center gap-2" data-testid="month-picker">
      <div className="flex h-10 items-center rounded-full border border-line bg-white">
        <button disabled={i <= 0} onClick={() => onChange(MONTHS[i - 1])} className="flex h-10 w-9 items-center justify-center rounded-l-full text-body hover:text-brand disabled:opacity-30" aria-label="Mois précédent">
          <ChevronLeft size={16} />
        </button>
        <span className="num min-w-[128px] text-center text-[13.5px] font-semibold">{cap(monthName(value))}</span>
        <button disabled={i >= MONTHS.length - 1} onClick={() => onChange(MONTHS[i + 1])} className="flex h-10 w-9 items-center justify-center rounded-r-full text-body hover:text-brand disabled:opacity-30" aria-label="Mois suivant">
          <ChevronRight size={16} />
        </button>
      </div>
      <span className={cn('text-[12px] font-semibold', value === CURRENT_PERIOD ? 'text-ok' : 'text-muted')}>{value === CURRENT_PERIOD ? 'Mois en cours' : 'Consultation'}</span>
    </div>
  )
}

/** Éléments d'un mois donné restés ouverts ou arrivés plus tard. */
function useCarried(period: string) {
  const echeances = useStore((s) => s.echeances)
  return useMemo(() => {
    const own = echeances.filter((e) => e.period === period && (e.months ?? 1) === 1)
    return {
      open: own.filter((e) => dueOf(e) > 0.01 && e.due <= TODAY),
      lateAfter: own.filter((e) => e.payments.some((p) => receiptMonth(e, p) > period)),
    }
  }, [echeances, period])
}

function useTenantName() {
  const tenants = useStore((s) => s.tenants)
  return (id: string) => {
    const t = tenants.find((x) => x.id === id)
    return t ? `${t.firstName} ${t.lastName}` : ''
  }
}

/** Mois en cours : ce qui vient des mois précédents et reste à prendre en compte. */
export function CarriedOver({ onOpen }: { onOpen: (p: string) => void }) {
  const echeances = useStore((s) => s.echeances)
  const bankLines = useStore((s) => s.bankLines)
  const name = useTenantName()
  const items = useMemo(() => {
    const open = echeances.filter((e) => e.period < CURRENT_PERIOD && (e.months ?? 1) === 1 && dueOf(e) > 0.01 && e.due >= '2026-09-01')
    // Un loyer payé en retard n'apparaît qu'une fois identifié par le relevé bancaire importé
    const onStatement = (id?: string) => !!id && bankLines.some((l) => l.id === id && l.status === 'identifie')
    const late = echeances.filter((e) => e.period < CURRENT_PERIOD && e.payments.some((p) => receiptMonth(e, p) === CURRENT_PERIOD && onStatement(p.bankLineId)))
    return { open, late }
  }, [echeances, bankLines])
  if (!items.open.length && !items.late.length) return null
  const prev = addMonths(`${CURRENT_PERIOD}-01`, -1).slice(0, 7)
  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 border-y border-line py-2.5 text-[13px]" data-testid="carried-over">
      <span className="font-semibold">Venant des mois précédents</span>
      {items.late.map((e) => (
        <span key={e.id} className="text-body">
          Loyer {short(e.period)} reçu en {short(CURRENT_PERIOD)} · {name(e.tenantId)} <span className="num text-muted">{eur(paidOf(e))}</span>
        </span>
      ))}
      {items.open.map((e) => (
        <span key={e.id} className="text-crit">
          Loyer {short(e.period)} toujours ouvert · {name(e.tenantId)} <span className="num">{eur(dueOf(e))}</span>
        </span>
      ))}
      <button onClick={() => onOpen(prev)} className="ml-auto font-semibold text-brand">
        Voir {short(prev)} →
      </button>
    </div>
  )
}

/** Mois passé consulté : même interface, avec ce qu'il reste à prendre en compte depuis ce mois. */
export function PastMonthNotice({ onBack }: { onBack: () => void }) {
  const closures = useStore((s) => s.closures)
  const c = useCarried(PERIOD)
  const name = useTenantName()
  const closure = closures.find((x) => x.period === PERIOD)
  return (
    <div className="mb-4 border-y border-line py-3 text-[13px]" data-testid="past-month">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="font-semibold">Vous consultez {monthName(PERIOD)}</span>
        <span className="text-muted">{closure ? `Rapprochement validé le ${fmtDayMonth(closure.at)}` : 'Rapprochement validé (reprise)'} · les comptes restent ouverts</span>
        <button onClick={onBack} className="ml-auto font-semibold text-brand">
          Revenir à {short(CURRENT_PERIOD)} →
        </button>
      </div>
      {(c.open.length > 0 || c.lateAfter.length > 0) && (
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
          <span className="font-semibold text-warn">À prendre en compte</span>
          {c.open.map((e) => (
            <span key={e.id} className="text-crit">
              Loyer de {name(e.tenantId)} toujours ouvert · <span className="num">{eur(dueOf(e))}</span> · se traitera le mois où il arrive
            </span>
          ))}
          {c.lateAfter.map((e) => {
            const p = e.payments.find((x) => receiptMonth(e, x) > PERIOD)!
            return (
              <span key={e.id} className="text-body">
                Loyer de {name(e.tenantId)} reçu le {fmtDayMonth(p.date)} · compté et reversé en {short(p.date.slice(0, 7))}
              </span>
            )
          })}
        </div>
      )}
    </div>
  )
}
