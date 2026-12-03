/**
 * Fin d'année : récapitulatif annuel de chaque propriétaire (base de ses déclarations, à faire valider par son conseil)
 * et à-nouveaux de la clôture annuelle (soldes repris sur l'exercice suivant). Mêmes sources que le reste des Finances.
 */
import type { BankLine, SupplierInvoice } from '../data/accounting'
import type { Lease, Lot, Tenant } from '../data/types'
import { refundOf, type DepositSettlement } from './deposits'
import { eur } from './format'
import { coveredName, dueOf, lotStatement, monthName, r2, receiptsOf, shiftPeriod, type StatementInput, expenseLabel } from './finance'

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

/** Trimestre du relevé trimestriel : il est établi à la fin du trimestre, donc le dernier trimestre terminé à la date `current`
 *  (le trimestre de `period` s'il est terminé, sinon le précédent). */
export function closedQuarter(period: string, current: string) {
  const q = quarterOf(period)
  return q.months[2] < current ? q : quarterOf(shiftPeriod(q.months[0], -1))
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
        expenses += s.expenses.reduce((a, x) => a + x.amount, 0) - s.advancesNet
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

/** Détail d'un bien sur une période (trimestre, année) : une ligne par mois, mêmes calculs que le relevé mensuel. */
export interface PeriodMonth { period: string; collected: number; chargesKept: number; fees: number; expenses: number; net: number; /** Loyer payé pour plusieurs mois (trimestre) : période couverte, ou mois du paiement qui couvre celui-ci */ note?: string }
export interface PeriodLot { months: PeriodMonth[]; works: { date: string; label: string; supplier: string; amount: number }[]; collected: number; chargesKept: number; fees: number; expenses: number; net: number; unpaid: number }
export function ownerPeriodDetail(input: StatementInput, ownerId: string, periods: string[]) {
  const out = new Map<string, PeriodLot>()
  for (const lot of input.lots.filter((l) => l.ownerId === ownerId)) {
    const months = periods.map((p) => {
      const s = lotStatement(input, lot, p)
      const multi = input.echeances.filter((e) => e.lotId === lot.id && (e.months ?? 1) > 1)
      const starts = multi.find((e) => e.period === p)
      const inside = multi.find((e) => e.period < p && shiftPeriod(e.period, (e.months ?? 1) - 1) >= p)
      const de = (w: string) => (/^[aeiouyéèh]/i.test(w) ? `d’${w}` : `de ${w}`)
      const note = starts ? `loyer et charges ${de(coveredName(starts.period, starts.months))}` : inside ? `couvert par le paiement ${de(monthName(inside.period).split(' ')[0])}` : undefined
      return { period: p, note, collected: s.collected, chargesKept: s.chargesPart, fees: r2(s.commission + s.fees.reduce((a, f) => a + f.amount, 0)), expenses: r2(s.expenses.reduce((a, x) => a + x.amount, 0) - s.advancesNet), net: s.net, works: [...s.expenses, ...s.advances] }
    })
    const sum = (k: keyof PeriodMonth) => r2(months.reduce((a, m) => a + (m[k] as number), 0))
    const unpaid = r2(input.echeances.filter((e) => e.lotId === lot.id && periods.includes(e.period)).reduce((a, e) => a + Math.max(0, dueOf(e)), 0))
    out.set(lot.id, {
      months: months.map(({ works, ...m }) => m),
      works: months.flatMap((m) => m.works.map((x) => ({ date: x.date, label: x.label, supplier: x.supplier, amount: x.amount }))),
      collected: sum('collected'), chargesKept: sum('chargesKept'), fees: sum('fees'), expenses: sum('expenses'), net: sum('net'), unpaid,
    })
  }
  return out
}

/** Relevé d'un mois donné (mois passé compris) : mouvements du mois lus comme le propriétaire les lit, mêmes calculs que le relevé mensuel. */
export interface MonthRow { date: string; label: string; src: string; amount: number | null }
export interface MonthLot { collected: number; chargesKept: number; fees: number; expenses: number; net: number; unpaid: number; rows: MonthRow[] }
export function ownerMonthDetail(input: StatementInput, ownerId: string, period: string, tenants: Tenant[]) {
  const de = (w: string) => (/^[aeiouyéèh]/i.test(w) ? `d’${w}` : `de ${w}`)
  const out = new Map<string, MonthLot>()
  const mandate = input.mandates.find((m) => m.ownerId === ownerId)
  const month = monthName(period).split(' ')[0]
  for (const lot of input.lots.filter((l) => l.ownerId === ownerId)) {
    const s = lotStatement(input, lot, period)
    const t = tenants.find((x) => x.id === lot.tenantId)
    const who = t ? `${t.civility} ${t.firstName} ${t.lastName}` : 'votre locataire'
    const rows: MonthRow[] = []
    const receipts = receiptsOf(input.echeances, lot.id, period)
    receipts.forEach(({ e, p, late }) => rows.push({ date: p.date, label: `Loyer et charges ${de(coveredName(e.period, e.months))}${late ? ' · reçus en retard' : ''}`, src: `reçus de ${who}`, amount: p.amount }))
    if (s.chargesPart > 0.005) rows.push({ date: receipts.at(-1)?.p.date ?? `${period}-01`, label: 'Provisions sur charges conservées', src: 'pour régler les charges de copropriété', amount: -s.chargesPart })
    const fees = r2(s.commission + s.fees.reduce((a, f) => a + f.amount, 0))
    if (fees > 0.005) rows.push({ date: `${period}-15`, label: 'Honoraires de gestion', src: `${String(s.rate).replace('.', ',')} % ${mandate?.base === 'cc_encaisse' ? 'des sommes encaissées' : 'du loyer encaissé, hors charges'} · facture de l’agence`, amount: -fees })
    s.expenses.forEach((x) => rows.push({ date: x.date, label: expenseLabel(x), src: `${x.supplier} · à votre charge`, amount: -x.amount }))
    s.advances.forEach((x) => rows.push({ date: x.date, label: `${expenseLabel(x)} · à la charge du locataire`, src: x.reimbursedAt ? `${x.supplier} · avancée, remboursée` : `${x.supplier} · avancée, à rembourser par le locataire`, amount: -x.amount }))
    s.aside.forEach((x) => rows.push({ date: x.date, label: `${expenseLabel(x)} · ${eur(x.amount, true)} réglés à part`, src: `${x.nature === 'recuperable' ? 'à la charge du locataire' : 'à votre charge'} · sans effet sur votre net`, amount: null }))
    s.reimbursed.forEach((x) => rows.push({ date: x.reimbursedAt!, label: `${x.label} · remboursé par le locataire`, src: 'à la charge du locataire', amount: x.amount }))
    const cover = input.echeances.find((x) => x.lotId === lot.id && (x.months ?? 1) > 1 && x.period < period && shiftPeriod(x.period, (x.months ?? 1) - 1) >= period)
    if (cover && !receipts.length) rows.push({ date: '', label: `Loyer ${de(month)} déjà réglé`, src: `compris dans le paiement ${de(coveredName(cover.period, cover.months))}`, amount: null })
    const e = input.echeances.find((x) => x.lotId === lot.id && x.period === period)
    const unpaid = e ? r2(Math.max(0, dueOf(e))) : 0
    if (unpaid > 0.005) rows.push(s.collected > 0.005 ? { date: '', label: `Reste dû sur le loyer ${de(month)}`, src: `${eur(unpaid, true)} · reversé dès réception`, amount: null } : { date: '', label: `Loyer et charges ${de(month)} · pas encore reçus`, src: `${eur(unpaid, true)} attendus · reversés dès réception`, amount: null })
    out.set(lot.id, { collected: s.collected, chargesKept: s.chargesPart, fees, expenses: r2(s.expenses.reduce((a, x) => a + x.amount, 0) - s.advancesNet), net: s.net, unpaid, rows })
  }
  return out
}
