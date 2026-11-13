/**
 * Fin d'année : récapitulatif annuel de chaque propriétaire (base de ses déclarations, à faire valider par son conseil)
 * et à-nouveaux de la clôture annuelle (soldes repris sur l'exercice suivant). Mêmes sources que le reste des Finances.
 */
import type { BankLine, SupplierInvoice } from '../data/accounting'
import type { Lease, Lot, Tenant } from '../data/types'
import { refundOf, type DepositSettlement } from './deposits'
import { dueOf, lotStatement, r2, type StatementInput } from './finance'

export interface OwnerYearLot {
  lot: Lot
  months: string[]
  rents: number
  chargesCollected: number
  fees: number
  expenses: number
  net: number
  deposit: number
  repairsFromDeposit: number
}
export function ownerYear(input: StatementInput, ownerId: string, year: string, settlements: DepositSettlement[]) {
  const periods = [...new Set(input.echeances.map((e) => e.period).filter((p) => p.startsWith(year)))].sort()
  return { ...ownerPeriods(input, ownerId, periods, (d) => !!d && d.startsWith(year), settlements), year }
}

/** Trimestre civil d'un mois « AAAA-MM » : { key: '2026-T3', months: ['2026-07','2026-08','2026-09'] }. */
export function quarterOf(period: string) {
  const [y, m] = period.split('-').map(Number)
  const q = Math.floor((m - 1) / 3) + 1
  const months = [0, 1, 2].map((i) => `${y}-${String((q - 1) * 3 + 1 + i).padStart(2, '0')}`)
  return { key: `${y}-T${q}`, year: String(y), q, months, label: `${q === 1 ? '1er' : `${q}e`} trimestre ${y}` }
}

/** Relevé de gestion trimestriel : mêmes calculs que le récapitulatif annuel, sur les mois du trimestre déjà échus. */
export function ownerQuarter(input: StatementInput, ownerId: string, period: string, settlements: DepositSettlement[], current: string) {
  const qt = quarterOf(period)
  const known = new Set(input.echeances.map((e) => e.period))
  const periods = qt.months.filter((p) => p <= current && known.has(p))
  return { ...ownerPeriods(input, ownerId, periods, (d) => !!d && qt.months.some((p) => d.startsWith(p)), settlements), quarter: qt, complete: periods.length === 3 && qt.months[2] < current }
}

function ownerPeriods(input: StatementInput, ownerId: string, periods: string[], inPeriod: (d: string | undefined) => boolean, settlements: DepositSettlement[]) {
  const lots: OwnerYearLot[] = input.lots
    .filter((l) => l.ownerId === ownerId)
    .map((lot) => {
      let rents = 0, chargesCollected = 0, fees = 0, expenses = 0, net = 0
      for (const p of periods) {
        const s = lotStatement(input, lot, p)
        rents += s.rentPart + s.vatPart
        chargesCollected += s.chargesPart
        fees += s.commission + s.fees.reduce((a, f) => a + f.amount, 0)
        expenses += s.expenses.reduce((a, x) => a + x.amount, 0)
        net += s.net
      }
      const lease = input.leases.find((x) => x.id === lot.leaseId && (x.status === 'actif' || x.status === 'preavis'))
      const repairsFromDeposit = settlements.filter((x) => x.lotId === lot.id && x.status !== 'brouillon' && inPeriod(x.sentAt)).reduce((a, x) => a + x.deductions.filter((d) => d.source === 'edl').reduce((b, d) => b + d.amount, 0), 0)
      return { lot, months: periods, rents: r2(rents), chargesCollected: r2(chargesCollected), fees: r2(fees), expenses: r2(expenses), net: r2(net), deposit: lease?.deposit ?? 0, repairsFromDeposit: r2(repairsFromDeposit) }
    })
  const sum = (k: keyof Pick<OwnerYearLot, 'rents' | 'chargesCollected' | 'fees' | 'expenses' | 'net' | 'deposit' | 'repairsFromDeposit'>) => r2(lots.reduce((a, l) => a + l[k], 0))
  return { periods, lots, totals: { rents: sum('rents'), chargesCollected: sum('chargesCollected'), fees: sum('fees'), expenses: sum('expenses'), net: sum('net'), deposit: sum('deposit'), repairsFromDeposit: sum('repairsFromDeposit') } }
}

/** À-nouveaux : ce qui est repris au 1er janvier de l'exercice suivant. */
export function yearEnd(p: { lots: { lot: Lot; available: number }[]; leases: Lease[]; settlements: DepositSettlement[]; tenants: Tenant[]; input: StatementInput; invoices: SupplierInvoice[]; lines: BankLine[] }) {
  const deposits = p.leases.filter((l) => l.status === 'actif' || l.status === 'preavis').reduce((a, l) => a + l.deposit, 0) + p.settlements.filter((s) => s.status !== 'restitue').reduce((a, s) => a + Math.max(0, refundOf(s)), 0)
  const byTenant = new Map<string, number>()
  p.input.echeances.forEach((e) => dueOf(e) > 0.009 && byTenant.set(e.tenantId, (byTenant.get(e.tenantId) ?? 0) + dueOf(e)))
  const tenants = [...byTenant.entries()].map(([id, amount]) => ({ id, name: ((t) => (t ? `${t.firstName} ${t.lastName}` : id))(p.tenants.find((t) => t.id === id)), amount: r2(amount) })).sort((a, b) => b.amount - a.amount)
  const suppliers = p.invoices.filter((i) => i.status === 'a_payer' || i.status === 'partiel').map((i) => ({ name: i.supplier, number: i.number, amount: r2(i.ttc - i.paid) }))
  const suspense = r2(p.lines.filter((l) => l.status !== 'identifie').reduce((a, l) => a + l.amount, 0))
  const lots = p.lots.filter((x) => Math.abs(x.available) > 0.009)
  return { lots, lotsTotal: r2(lots.reduce((a, x) => a + x.available, 0)), deposits: r2(deposits), tenants, tenantsTotal: r2(tenants.reduce((a, t) => a + t.amount, 0)), suppliers, suppliersTotal: r2(suppliers.reduce((a, s) => a + s.amount, 0)), suspense }
}
