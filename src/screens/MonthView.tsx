/**
 * Finances › sélecteur de mois : le mois en cours, ou un mois passé consulté avec la même interface.
 * Rien n'est figé : un élément d'un mois passé qui n'était pas réglé reste ouvert et se traite
 * dans le mois où il arrive (« loyer de septembre reçu en octobre »). Pas de mois futur.
 */
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { CURRENT_PERIOD, PERIOD, TODAY, addMonths } from '../data/seed'
import { dueOf, monthName, paidOf, receiptMonth } from '../lib/finance'
import { eur, fmtDayMonth } from '../lib/format'
import { useStore } from '../store/store'
import { TenantAccountSheet } from '../ui/TenantAccount'
import { cn } from '../ui/kit'

/** Mois consultables : l'historique de la démonstration (mai → mois en cours). */
export const MONTHS = ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', CURRENT_PERIOD]
const cap = (x: string) => x.replace(/^./, (c) => c.toUpperCase())
const short = (p: string) => monthName(p).split(' ')[0]
/** « d’août », « de septembre » */
const ofMonth = (p: string) => (/^[aeiouyàâéèêh]/i.test(short(p)) ? `d’${short(p)}` : `de ${short(p)}`)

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

type CarriedRow = { key: string; tenantId: string; period: string; date: string; text: string; amount: number }

/**
 * Loyers d'un mois précédent identifiés sur le relevé : une ligne de résumé, le détail se déplie.
 * Reste lisible même s'il y en a beaucoup ; chaque nom ouvre le compte du locataire.
 */
function CarriedTable({ title, rows, right, onTenant }: { title: ReactNode; rows: CarriedRow[]; right?: ReactNode; onTenant: (id: string) => void }) {
  const [open, setOpen] = useState(false)
  const name = useTenantName()
  const sum = rows.reduce((a, r) => a + r.amount, 0)
  return (
    <div className="mb-4 border-y border-line text-[13px]" data-testid="carried-over">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 py-2.5">
        {title}
        {rows.length > 0 && (
          <span className="num text-body">
            <b>{rows.length}</b> virement{rows.length > 1 ? 's' : ''} · {eur(sum)}
          </span>
        )}
        <span className="ml-auto flex items-center gap-4">
          {rows.length > 0 && (
            <button onClick={() => setOpen(!open)} className="font-semibold text-brand" aria-expanded={open}>
              {open ? 'Masquer le détail' : 'Voir le détail'}
            </button>
          )}
          {right}
        </span>
      </div>
      {open && (
        <table className="mb-2 w-full border-t border-line" data-testid="carried-detail">
          <thead>
            <tr className="text-left text-[11.5px] font-semibold text-faint">
              <th className="py-2 pr-3 font-semibold">Relevé du</th>
              <th className="py-2 pr-3 font-semibold">Locataire</th>
              <th className="py-2 pr-3 font-semibold">Loyer de</th>
              <th className="py-2 pr-3 font-semibold">Traitement</th>
              <th className="py-2 text-right font-semibold">Montant</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-t border-line">
                <td className="num py-2 pr-3 text-muted">{fmtDayMonth(r.date)}</td>
                <td className="py-2 pr-3">
                  <button onClick={() => onTenant(r.tenantId)} className="font-semibold hover:text-brand">
                    {name(r.tenantId)}
                  </button>
                </td>
                <td className="py-2 pr-3">{cap(monthName(r.period))}</td>
                <td className="py-2 pr-3 text-body">{r.text}</td>
                <td className="num py-2 text-right font-semibold">{eur(r.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

/** Mois en cours : virements du relevé qui correspondent à un loyer d'un mois précédent (rapprochés, comptabilisés et reversés ce mois-ci). */
export function CarriedOver({ onOpen }: { onOpen: (p: string) => void }) {
  const echeances = useStore((s) => s.echeances)
  const bankLines = useStore((s) => s.bankLines)
  const [tenant, setTenant] = useState<string | null>(null)
  const rows = useMemo(() => {
    // Seulement ce que le relevé bancaire importé a identifié
    const onStatement = (id?: string) => !!id && bankLines.some((l) => l.id === id && l.status === 'identifie')
    const out: CarriedRow[] = []
    echeances
      .filter((e) => e.period < CURRENT_PERIOD)
      .forEach((e) =>
        e.payments
          .filter((p) => receiptMonth(e, p) === CURRENT_PERIOD && onStatement(p.bankLineId))
          .forEach((p, k) => out.push({ key: `${e.id}-${k}`, tenantId: e.tenantId, period: e.period, date: p.date, text: `Rapproché avec le loyer ${ofMonth(e.period)} · comptabilisé et reversé en ${short(CURRENT_PERIOD)}`, amount: p.amount })),
      )
    return out.sort((a, b) => a.date.localeCompare(b.date))
  }, [echeances, bankLines])
  if (!rows.length) return null
  const prev = addMonths(`${CURRENT_PERIOD}-01`, -1).slice(0, 7)
  return (
    <>
      <CarriedTable title={<span className="font-semibold">Reçus ce mois-ci pour un mois précédent</span>} rows={rows} onTenant={setTenant} right={<button onClick={() => onOpen(prev)} className="font-semibold text-brand">Voir {short(prev)} →</button>} />
      <TenantAccountSheet tenantId={tenant} onClose={() => setTenant(null)} />
    </>
  )
}

/** Mois passé consulté : même interface ; on rappelle les loyers de ce mois arrivés plus tard, et où ils ont été comptés. */
export function PastMonthNotice({ onBack }: { onBack: () => void }) {
  const closures = useStore((s) => s.closures)
  const c = useCarried(PERIOD)
  const [tenant, setTenant] = useState<string | null>(null)
  const closure = closures.find((x) => x.period === PERIOD)
  const rows: CarriedRow[] = c.lateAfter.flatMap((e) =>
    e.payments
      .filter((p) => receiptMonth(e, p) > PERIOD)
      .map((p, k) => ({ key: `${e.id}-${k}`, tenantId: e.tenantId, period: e.period, date: p.date, text: `Arrivé sur le relevé ${ofMonth(p.date.slice(0, 7))} · comptabilisé et reversé en ${short(p.date.slice(0, 7))}`, amount: p.amount })),
  )
  return (
    <>
      <CarriedTable
        title={
          <span>
            <b>Vous consultez {monthName(PERIOD)}</b> <span className="text-muted">· {closure ? `rapprochement validé le ${fmtDayMonth(closure.at)}` : 'rapprochement validé (reprise)'}{rows.length ? ` · loyers ${ofMonth(PERIOD)} arrivés plus tard` : ''}</span>
          </span>
        }
        rows={rows}
        onTenant={setTenant}
        right={<button onClick={onBack} className="font-semibold text-brand">Revenir à {short(CURRENT_PERIOD)} →</button>}
      />
      <TenantAccountSheet tenantId={tenant} onClose={() => setTenant(null)} />
    </>
  )
}
