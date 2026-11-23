/**
 * Finances › sélecteur de mois : consulter un mois passé, ou voir la prévision du mois suivant.
 * Le mois en cours reste l'écran habituel. Rien n'est figé : un élément d'un mois passé qui n'était pas réglé
 * reste ouvert et se traite dans le mois où il arrive (« loyer de septembre reçu en octobre »).
 * Consultation seulement : aucune écriture n'est passée depuis cette vue.
 */
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo } from 'react'
import { PERIOD, TODAY, addMonths } from '../data/seed'
import { coverOf, dueOf, lotStatement, monthName, paidOf, r2, receiptMonth, receiptsOf, totalOf } from '../lib/finance'
import { eur, fmtDayMonth } from '../lib/format'
import { useStatementInput } from '../lib/selectors'
import { useStore } from '../store/store'
import { Status, cn } from '../ui/kit'

/** Mois consultables : l'historique de la démonstration (mai → octobre) et le mois suivant en prévision. */
export const MONTHS = ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']
export const NEXT = addMonths(`${PERIOD}-01`, 1).slice(0, 7)
const cap = (x: string) => x.replace(/^./, (c) => c.toUpperCase())

export function MonthPicker({ value, onChange }: { value: string; onChange: (p: string) => void }) {
  const i = MONTHS.indexOf(value)
  const kind = value === PERIOD ? 'Mois en cours' : value > PERIOD ? 'Prévision' : 'Consultation'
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
      <span className={cn('text-[12px] font-semibold', value === PERIOD ? 'text-ok' : value > PERIOD ? 'text-electric' : 'text-muted')}>{kind}</span>
      {value !== PERIOD && (
        <button onClick={() => onChange(PERIOD)} className="text-[12.5px] font-semibold text-brand">
          Revenir à {monthName(PERIOD).split(' ')[0]}
        </button>
      )}
    </div>
  )
}

/** Mois en cours : ce qui vient des mois précédents et reste ouvert (loyers non réglés, loyers arrivés en retard). */
export function CarriedOver({ onOpen }: { onOpen: (p: string) => void }) {
  const echeances = useStore((s) => s.echeances)
  const tenants = useStore((s) => s.tenants)
  const items = useMemo(() => {
    const open = echeances.filter((e) => e.period < PERIOD && (e.months ?? 1) === 1 && dueOf(e) > 0.01 && e.due >= '2026-09-01')
    const late = echeances.filter((e) => e.period < PERIOD && e.payments.some((p) => receiptMonth(e, p) === PERIOD))
    return { open, late }
  }, [echeances])
  if (!items.open.length && !items.late.length) return null
  const name = (id: string) => {
    const t = tenants.find((x) => x.id === id)
    return t ? `${t.firstName} ${t.lastName}` : ''
  }
  const prev = addMonths(`${PERIOD}-01`, -1).slice(0, 7)
  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 border-y border-line py-2.5 text-[13px]" data-testid="carried-over">
      <span className="font-semibold">Venant des mois précédents</span>
      {items.late.map((e) => (
        <span key={e.id} className="text-body">
          Loyer {monthName(e.period).split(' ')[0]} reçu en {monthName(PERIOD).split(' ')[0]} · {name(e.tenantId)} <span className="num text-muted">{eur(paidOf(e))}</span>
        </span>
      ))}
      {items.open.map((e) => (
        <span key={e.id} className="text-crit">
          Loyer {monthName(e.period).split(' ')[0]} toujours ouvert · {name(e.tenantId)} <span className="num">{eur(dueOf(e))}</span>
        </span>
      ))}
      <button onClick={() => onOpen(prev)} className="ml-auto font-semibold text-brand">
        Voir {monthName(prev).split(' ')[0]} →
      </button>
    </div>
  )
}

export function MonthView({ period }: { period: string }) {
  return period > PERIOD ? <Forecast period={period} /> : <PastMonth period={period} />
}

function useNames() {
  const s = useStore()
  return {
    tenant: (id?: string | null) => {
      const t = s.tenants.find((x) => x.id === id)
      return t ? `${t.firstName} ${t.lastName}` : ''
    },
    lot: (id?: string | null) => {
      const l = s.lots.find((x) => x.id === id)
      return l ? `${s.buildings.find((b) => b.id === l.buildingId)?.name ?? ''} · ${l.number}` : ''
    },
    owner: (id?: string) => s.owners.find((o) => o.id === id)?.name ?? '',
  }
}

function Kpis({ items }: { items: [string, string, string?][] }) {
  return (
    <div className="grid grid-cols-2 border-y border-line md:grid-cols-4">
      {items.map(([k, v, sub], i) => (
        <div key={k} className={cn('px-5 py-4', i > 0 && 'md:border-l md:border-line')}>
          <div className="text-[12.5px] text-muted">{k}</div>
          <div className="num mt-1 text-[22px] font-bold tracking-[-0.02em]">{v}</div>
          {sub && <div className="text-[12px] text-muted">{sub}</div>}
        </div>
      ))}
    </div>
  )
}

const th = 'px-4 py-2.5 text-left text-[12px] font-semibold text-faint'
const td = 'px-4 py-2.5 text-[13.5px]'

/** Mois passé : ce qui a été appelé, ce qui est arrivé ce mois-là, et ce qui est resté ouvert. */
function PastMonth({ period }: { period: string }) {
  const input = useStatementInput()
  const closures = useStore((s) => s.closures)
  const n = useNames()
  const month = monthName(period).split(' ')[0]
  const d = useMemo(() => {
    const ech = input.echeances.filter((e) => e.period === period).sort((a, b) => dueOf(b) - dueOf(a) || a.lotId.localeCompare(b.lotId))
    const sts = input.lots.map((l) => lotStatement(input, l, period))
    const arrivedLate = input.lots.flatMap((l) => receiptsOf(input.echeances, l.id, period).filter((x) => x.late))
    return {
      ech,
      called: r2(ech.reduce((a, e) => a + totalOf(e), 0)),
      collected: r2(sts.reduce((a, s) => a + s.collected, 0)),
      fees: r2(sts.reduce((a, s) => a + s.commission, 0)),
      net: r2(sts.reduce((a, s) => a + s.net, 0)),
      arrivedLate,
    }
  }, [input, period])
  const closure = closures.find((c) => c.period === period)
  const status = (e: (typeof d.ech)[number]) => {
    const paidIn = e.payments.filter((p) => receiptMonth(e, p) === period).reduce((a, p) => a + p.amount, 0)
    const later = e.payments.filter((p) => receiptMonth(e, p) > period)
    if (dueOf(e) > 0.01 && e.due <= TODAY) return { tone: 'crit' as const, label: `Toujours ouvert · se traitera le mois où il arrive`, sub: `${eur(dueOf(e))} restant dû` }
    if (later.length) return { tone: 'warn' as const, label: `Reçu en retard le ${fmtDayMonth(later[0].date)}`, sub: `compté et reversé en ${monthName(later[0].date.slice(0, 7)).split(' ')[0]}` }
    if (paidIn >= totalOf(e) - 0.01) return { tone: 'ok' as const, label: 'Réglé dans le mois', sub: '' }
    return { tone: 'ok' as const, label: 'Réglé', sub: '' }
  }
  return (
    <div className="space-y-6" data-testid="month-view">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-[22px] font-bold">{cap(monthName(period))} · consultation</h2>
        <span className="text-[13px] text-muted">{closure ? `Rapprochement validé le ${fmtDayMonth(closure.at)}` : period === '2026-09' ? 'Rapprochement validé le 5 octobre (reprise)' : 'Rapprochement validé (reprise des données)'} · les comptes restent ouverts</span>
      </div>
      <Kpis
        items={[
          ['Loyers appelés', eur(d.called), `${d.ech.length} avis`],
          [`Encaissé en ${month}`, eur(d.collected), 'arrivé sur le relevé ce mois-là'],
          ['Honoraires de gestion', eur(d.fees), 'virés à l’agence avec leur facture'],
          ['Revenant aux propriétaires', eur(d.net), 'après honoraires et charges'],
        ]}
      />
      {d.arrivedLate.length > 0 && (
        <section>
          <h3 className="mb-2 text-[15px] font-bold">Arrivés en {month} pour un mois précédent</h3>
          <table className="w-full border-y border-line">
            <tbody>
              {d.arrivedLate.map(({ e, p }) => (
                <tr key={`${e.id}-${p.date}`} className="border-b border-line last:border-0">
                  <td className={td}>{fmtDayMonth(p.date)}</td>
                  <td className={td}>Loyer {monthName(e.period)} reçu en {month} · {n.tenant(e.tenantId)}</td>
                  <td className={cn(td, 'text-muted')}>{n.lot(e.lotId)}</td>
                  <td className={cn(td, 'num text-right font-semibold')}>{eur(p.amount, true)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <section>
        <h3 className="mb-2 text-[15px] font-bold">Loyers de {month}</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-y border-line">
            <thead>
              <tr className="border-b border-line">
                <th className={th}>Locataire</th>
                <th className={th}>Bien</th>
                <th className={cn(th, 'text-right')}>Appelé</th>
                <th className={cn(th, 'text-right')}>Réglé</th>
                <th className={th}>Situation</th>
              </tr>
            </thead>
            <tbody>
              {d.ech.map((e) => {
                const st = status(e)
                return (
                  <tr key={e.id} className={cn('border-b border-line last:border-0', st.tone === 'crit' && 'bg-crit-bg/40')}>
                    <td className={td}>{n.tenant(e.tenantId)}</td>
                    <td className={cn(td, 'text-muted')}>
                      {n.lot(e.lotId)}
                      {(e.months ?? 1) > 1 ? ` · avis ${coverOf(e)}` : ''}
                    </td>
                    <td className={cn(td, 'num text-right')}>{eur(totalOf(e), true)}</td>
                    <td className={cn(td, 'num text-right')}>{eur(paidOf(e), true)}</td>
                    <td className={td}>
                      <Status tone={st.tone}>{st.label}</Status>
                      {st.sub && <span className="ml-2 text-[12px] text-muted">{st.sub}</span>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

/** Mois suivant : prévision. Rien n'est comptabilisé avant l'émission des avis. */
function Forecast({ period }: { period: string }) {
  const s = useStore()
  const input = useStatementInput()
  const n = useNames()
  const month = monthName(period).split(' ')[0]
  const d = useMemo(() => {
    const active = s.leases.filter((l) => l.status === 'actif' || l.status === 'preavis')
    const monthly = active.filter((l) => (l.frequency ?? 'mensuelle') === 'mensuelle')
    const quarterly = active.filter((l) => l.frequency === 'trimestrielle')
    const advance = s.bankLines.filter((l) => l.status === 'identifie' && l.match?.kind === 'avance' && l.match.period === period)
    const open = s.echeances.filter((e) => e.period <= PERIOD && dueOf(e) > 0.01 && e.due <= TODAY)
    const owners = s.mandates.map((m) => ({ m, net: r2(input.lots.filter((l) => l.ownerId === m.ownerId).reduce((a, l) => a + Math.max(0, lotStatement(input, l, PERIOD).net), 0)) })).filter((x) => x.net > 0)
    return {
      monthly,
      quarterly,
      expected: r2(monthly.reduce((a, l) => a + l.rent + l.charges, 0)),
      advance,
      advanceTotal: r2(advance.reduce((a, l) => a + l.amount, 0)),
      open,
      openTotal: r2(open.reduce((a, e) => a + dueOf(e), 0)),
      owners,
    }
  }, [s.leases, s.bankLines, s.echeances, s.mandates, input, period])
  return (
    <div className="space-y-6" data-testid="month-view">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-[22px] font-bold">{cap(monthName(period))} · prévision</h2>
        <span className="text-[13px] text-muted">Rien n’est comptabilisé avant l’émission des avis et l’arrivée du relevé</span>
      </div>
      <Kpis
        items={[
          ['Avis à émettre', String(d.monthly.length), `loyers mensuels · ${eur(d.expected)} attendus`],
          ['Déjà reçu d’avance', eur(d.advanceTotal), `${d.advance.length} paiement${d.advance.length > 1 ? 's' : ''} · au 467 du lot`],
          [`Restera ouvert d’${monthName(PERIOD).split(' ')[0]}`, eur(d.openTotal), `${d.open.length} avis non réglés à ce jour`],
          ['Reversements prévus', String(d.owners.length), 'propriétaires, selon le jour de leur mandat'],
        ]}
      />
      <section>
        <h3 className="mb-2 text-[15px] font-bold">Déjà reçu pour {month}</h3>
        <table className="w-full border-y border-line">
          <tbody>
            {d.advance.length === 0 && (
              <tr>
                <td className={cn(td, 'text-muted')}>Aucun paiement d’avance pour {month}.</td>
              </tr>
            )}
            {d.advance.map((l) => (
              <tr key={l.id} className="border-b border-line last:border-0">
                <td className={td}>{fmtDayMonth(l.date)}</td>
                <td className={td}>Loyer {monthName(period)} payé d’avance · {n.tenant(l.match?.tenantId)}</td>
                <td className={cn(td, 'text-muted')}>{n.lot(s.lots.find((x) => x.tenantId === l.match?.tenantId)?.id)}</td>
                <td className={cn(td, 'num text-right font-semibold')}>{eur(l.amount, true)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-[12px] text-muted">Le paiement reste au compte du lot ; il sera affecté au loyer de {month} à l’échéance.</p>
      </section>
      <section>
        <h3 className="mb-2 text-[15px] font-bold">Arriveront ouverts en {month}</h3>
        <table className="w-full border-y border-line">
          <tbody>
            {d.open.map((e) => (
              <tr key={e.id} className="border-b border-line last:border-0">
                <td className={td}>Loyer {(e.months ?? 1) > 1 ? `avis ${coverOf(e)}` : monthName(e.period)} · {n.tenant(e.tenantId)}</td>
                <td className={cn(td, 'text-muted')}>{n.lot(e.lotId)}</td>
                <td className={cn(td, 'num text-right font-semibold text-crit')}>{eur(dueOf(e), true)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-[12px] text-muted">S’ils arrivent en {month}, ils seront lettrés sur l’échéance la plus ancienne, avec le libellé « reçu en {month} », et reversés en {month}.</p>
      </section>
      {d.quarterly.length > 0 && <p className="text-[13px] text-muted">{d.quarterly.length} {d.quarterly.length > 1 ? 'baux trimestriels' : 'bail trimestriel'} : couvert{d.quarterly.length > 1 ? 's' : ''} par l’avis d’octobre, pas d’avis en {month}.</p>}
    </div>
  )
}
