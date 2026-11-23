/** Tests : répartition des factures d'immeuble, dépôt de garantie, relevé du locataire, fin d'année — npx tsx src/lib/compta.test.ts */
import assert from 'node:assert/strict'
import type { Echeance, Lot } from '../data/types'
import { allocate, weightOf } from './allocation'
import { depositDeadline, proposeDeductions, refundOf, totalDeductions, type DepositSettlement } from './deposits'
import { tenantAccountRows } from './tenantAccount'
import { ownerQuarter, ownerYear, quarterOf, yearEnd } from './annual'
import { allocateOldestFirst, lotStatement } from './finance'
import type { Lease, Mandate } from '../data/types'

let n = 0
const t = (name: string, fn: () => void) => (fn(), n++, console.log(`  ✓ ${name}`))
const lot = (id: string, surface: number, tantiemes?: number): Lot => ({ id, buildingId: 'b', number: id, floor: 1, type: '3 pièces', rooms: 3, surface, ownerId: `o-${id}`, tenantId: null, leaseId: null, rent: 0, charges: 0, status: 'vacant', annexes: [], view: 'Mer', seed: 1, sheet: tantiemes ? { tantiemes } : {} })

console.log('Répartition d’une facture d’immeuble')
t('Tantièmes : au prorata, au centime, la somme est exacte', () => {
  const p = allocate(1000, [lot('a', 50, 100), lot('b', 80, 200), lot('c', 60, 300)], 'tantiemes')
  assert.deepEqual(p.map((x) => x.amount), [166.67, 333.33, 500])
  assert.equal(Math.round(p.reduce((a, x) => a + x.amount, 0) * 100), 100000)
  assert.ok(p.every((x) => !x.estimated))
})
t('Tantièmes manquants : estimés d’après la surface et signalés ; parts égales ; surface', () => {
  assert.deepEqual(weightOf(lot('a', 64), 'tantiemes'), { weight: 64, estimated: true })
  assert.deepEqual(allocate(100, [lot('a', 10), lot('b', 10), lot('c', 10)], 'egal').map((x) => x.amount), [33.33, 33.33, 33.34])
  assert.deepEqual(allocate(90, [lot('a', 30), lot('b', 60)], 'surface').map((x) => x.amount), [30, 60])
})

console.log('Dépôt de garantie')
t('Retenues proposées : loyers dus, puis chaque dégradation de l’état des lieux à chiffrer', () => {
  const d = proposeDeductions({ unpaid: 420, anomalies: [{ room: 'Séjour', item: 'Parquet' }] })
  assert.deepEqual(d.map((x) => [x.source, x.amount]), [['loyers', 420], ['edl', 0]])
  assert.equal(proposeDeductions({ unpaid: 0, anomalies: [] }).length, 0)
})
t('À restituer = dépôt − retenues ; négatif = reste dû par le locataire', () => {
  const s = { held: 4000, deductions: [{ id: '1', label: '', amount: 420, source: 'loyers' as const }, { id: '2', label: '', amount: 380, source: 'edl' as const }] }
  assert.equal(totalDeductions(s), 800)
  assert.equal(refundOf(s), 3200)
  assert.equal(refundOf({ held: 500, deductions: [{ id: '1', label: '', amount: 800, source: 'edl' }] }), -300)
})
t('Délai : deux mois après la remise des clés (bail CIM 2025), indicatif pour les autres', () => {
  assert.equal(depositDeadline('2026-09-30', 'libre', true).deadline, '2026-11-30')
  assert.match(depositDeadline('2026-09-30', 'protege', false).basis, /à confirmer/)
})

console.log('Relevé de compte du locataire')
t('Appels, règlements, solde courant ; paiement déclaré signalé ; retenue sur dépôt imputée', () => {
  const e = (period: string, paid: number[], confirmed = true): Echeance => ({ id: period, leaseId: 'l', lotId: 'x', tenantId: 't', period, due: `${period}-01`, rent: 1000, charges: 100, payments: paid.map((a, i) => ({ date: `${period}-0${i + 3}`, amount: a, mode: 'Virement' as const, confirmed })), relanceLevel: 0 })
  const rows = tenantAccountRows([e('2026-09', [1100]), e('2026-10', [600], false)], undefined, '2026-10-23')
  assert.deepEqual(rows.map((r) => r.balance), [1100, 0, 1100, 500])
  assert.match(rows[3].note ?? '', /déclaré/)
  const settled: DepositSettlement = { id: 'd', leaseId: 'l', lotId: 'x', tenantId: 't', ownerId: 'o', held: 3000, departure: '2026-10-31', deadline: '2026-12-31', deadlineBasis: '', deductions: [{ id: 'loyers', label: '', amount: 500, source: 'loyers' }], status: 'envoye', sentAt: '2026-11-05', history: [] }
  assert.equal(tenantAccountRows([e('2026-09', [1100]), e('2026-10', [600], false)], settled).at(-1)!.balance, 0)
  assert.equal(tenantAccountRows([e('2026-11', [])], undefined, '2026-10-23').length, 0)
})

console.log('Fin d’année')
t('Récapitulatif annuel : loyers, honoraires, charges et net par bien, dépôt détenu à part', () => {
  const l = { ...lot('a', 60), ownerId: 'o1', leaseId: 'L' }
  const ech = (period: string): Echeance => ({ id: period, leaseId: 'L', lotId: 'a', tenantId: 't', period, due: `${period}-01`, rent: 1000, charges: 100, payments: [{ date: `${period}-02`, amount: 1100, mode: 'Virement' }], relanceLevel: 0 })
  const input = { lots: [l], echeances: [ech('2026-09'), ech('2026-10'), ech('2025-12')], expenses: [{ id: 'x', lotId: 'a', ownerId: 'o1', label: 'Plomberie', supplier: 'P', amount: 240, date: '2026-10-05', nature: 'proprietaire' as const }], mandates: [{ id: 'm', ref: 'M', ownerId: 'o1', signedAt: '', rate: 6, base: 'hc_encaisse', fees: [], exceptions: [], reversementDay: 10, vat: 20 } as Mandate], leases: [{ id: 'L', lotId: 'a', status: 'actif', deposit: 3000 } as Lease], reversements: [] }
  const y = ownerYear(input, 'o1', '2026', [])
  assert.deepEqual(y.periods, ['2026-09', '2026-10'])
  assert.deepEqual([y.totals.rents, y.totals.chargesCollected, y.totals.fees, y.totals.expenses, y.totals.net, y.totals.deposit], [2000, 200, 120, 240, 1640, 3000])
})
t('Relevé trimestriel : mois du trimestre seulement, provisoire tant que le trimestre n’est pas fini', () => {
  const l = { ...lot('a', 60), ownerId: 'o1', leaseId: 'L' }
  const ech = (period: string): Echeance => ({ id: period, leaseId: 'L', lotId: 'a', tenantId: 't', period, due: `${period}-01`, rent: 1000, charges: 100, payments: [{ date: `${period}-02`, amount: 1100, mode: 'Virement' }], relanceLevel: 0 })
  const input = { lots: [l], echeances: ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10'].map(ech), expenses: [], mandates: [{ id: 'm', ref: 'M', ownerId: 'o1', signedAt: '', rate: 6, base: 'hc_encaisse', fees: [], exceptions: [], reversementDay: 10, vat: 20 } as Mandate], leases: [{ id: 'L', lotId: 'a', status: 'actif', deposit: 3000 } as Lease], reversements: [] }
  assert.deepEqual(quarterOf('2026-08').months, ['2026-07', '2026-08', '2026-09'])
  assert.equal(quarterOf('2026-01').label, '1er trimestre 2026')
  const q3 = ownerQuarter(input, 'o1', '2026-08', [], '2026-10')
  assert.deepEqual(q3.periods, ['2026-07', '2026-08', '2026-09'])
  assert.deepEqual([q3.totals.rents, q3.totals.fees, q3.totals.net, q3.complete], [3000, 180, 2820, true])
  const q4 = ownerQuarter(input, 'o1', '2026-10', [], '2026-10')
  assert.deepEqual([q4.periods, q4.complete], [['2026-10'], false])
})
t('À-nouveaux : soldes des lots, dépôts détenus, locataires débiteurs, fournisseurs, compte d’attente', () => {
  const y = yearEnd({ lots: [{ lot: lot('a', 50), available: 1200 }, { lot: lot('b', 50), available: 0 }], leases: [{ status: 'actif', deposit: 3000 } as Lease], settlements: [], tenants: [], input: { lots: [], echeances: [{ id: 'e', leaseId: 'l', lotId: 'a', tenantId: 't', period: '2026-10', due: '2026-10-01', rent: 900, charges: 100, payments: [{ date: '2026-10-02', amount: 400, mode: 'Virement' }], relanceLevel: 0 }], expenses: [], mandates: [], leases: [], reversements: [] }, invoices: [{ status: 'a_payer', ttc: 300, paid: 0, supplier: 'S', number: 'F1' } as never], lines: [{ status: 'non_identifie', amount: 50 } as never] })
  assert.deepEqual([y.lots.length, y.lotsTotal, y.deposits, y.tenantsTotal, y.suppliersTotal, y.suspense], [1, 1200, 3000, 600, 300, 50])
})


console.log('Règles validées par le cabinet')
t('Loyer payé en retard : compté et reversé le mois de son arrivée ; jamais deux fois le même', () => {
  const l = { ...lot('a', 60), ownerId: 'o1', leaseId: 'L' }
  const e = (period: string, date?: string): Echeance => ({ id: period, leaseId: 'L', lotId: 'a', tenantId: 't', period, due: `${period}-01`, rent: 1000, charges: 100, payments: date ? [{ date, amount: 1100, mode: 'Virement' }] : [], relanceLevel: 0 })
  const input = { lots: [l], echeances: [e('2026-09', '2026-10-04'), e('2026-10', '2026-10-02')], expenses: [], mandates: [{ id: 'm', ref: 'M', ownerId: 'o1', signedAt: '', rate: 6, base: 'hc_encaisse', fees: [{ label: 'Frais', amount: 15, unit: 'mois_lot' }], cap: 10, exceptions: [], reversementDay: 10, vat: 20 } as Mandate], leases: [], reversements: [] }
  const oct = lotStatement(input, l, '2026-10')
  const sep = lotStatement(input, l, '2026-09')
  assert.deepEqual([oct.collected, oct.rentPart, oct.late.length, sep.collected], [2200, 2000, 1, 0])
  // Ni plafond ni frais fixes, même si un ancien mandat en portait
  assert.deepEqual([oct.commission, oct.fees.length, oct.capped], [120, 0, false])
})
t('Loyer payé d’avance : reste au compte du lot jusqu’au mois de son échéance', () => {
  const l = { ...lot('a', 60), ownerId: 'o1', leaseId: 'L' }
  const ech: Echeance = { id: 'n', leaseId: 'L', lotId: 'a', tenantId: 't', period: '2026-11', due: '2026-11-01', rent: 1000, charges: 100, payments: [{ date: '2026-10-28', amount: 1100, mode: 'Virement' }], relanceLevel: 0 }
  const input = { lots: [l], echeances: [ech], expenses: [], mandates: [], leases: [], reversements: [] }
  assert.deepEqual([lotStatement(input, l, '2026-10').collected, lotStatement(input, l, '2026-11').collected], [0, 1100])
})
t('Paiement partiel : au prorata du TTC', () => {
  const l = { ...lot('a', 60), ownerId: 'o1', leaseId: 'L' }
  const ech: Echeance = { id: 'p', leaseId: 'L', lotId: 'a', tenantId: 't', period: '2026-10', due: '2026-10-01', rent: 1000, charges: 100, vat: 220, payments: [{ date: '2026-10-03', amount: 660, mode: 'Virement' }], relanceLevel: 0 }
  const st = lotStatement({ lots: [l], echeances: [ech], expenses: [], mandates: [], leases: [], reversements: [] }, l, '2026-10')
  assert.deepEqual([st.rentPart, st.chargesPart, st.vatPart], [500, 50, 110])
})
t('Paiement de loyer : solde d’abord le mois le plus ancien, puis les suivants ; excédent sur le dernier', () => {
  const e = (period: string, paid = 0): Echeance => ({ id: period, leaseId: 'L', lotId: 'a', tenantId: 't', period, due: `${period}-01`, rent: 1000, charges: 100, payments: paid ? [{ date: `${period}-02`, amount: paid, mode: 'Virement' }] : [], relanceLevel: 0 })
  const ech = [e('2026-10'), e('2026-08'), e('2026-09', 300)]
  assert.deepEqual(allocateOldestFirst(ech, 't', 1100), [{ echeanceId: '2026-08', amount: 1100 }])
  assert.deepEqual(allocateOldestFirst(ech, 't', 2000), [{ echeanceId: '2026-08', amount: 1100 }, { echeanceId: '2026-09', amount: 800 }, { echeanceId: '2026-10', amount: 100 }])
  assert.deepEqual(allocateOldestFirst(ech, 't', 3200).at(-1), { echeanceId: '2026-10', amount: 1300 })
})
console.log(`\n${n} tests réussis`)
