/** Tests : corriger une opération passée (règles du 03/12/2026) — npx tsx src/lib/corrections.test.ts */
import assert from 'node:assert/strict'
import type { Correction, Echeance, Expense, Lot, Mandate } from '../data/types'
import { correctionErrors, correctionLine, correctionRows, excessOf, isValidated, postingPeriod, reassignLegs, reassignPayments, reasonMissing, tenantCredits } from './corrections'
import { dueOf, lotStatement, ownerStatement } from './finance'

let n = 0
const t = (name: string, fn: () => void) => (fn(), n++, console.log(`  ✓ ${name}`))
const lot = (id: string, ownerId: string, tenantId: string): Lot => ({ id, buildingId: 'b', number: id, floor: 1, type: '3 pièces', rooms: 3, surface: 60, ownerId, tenantId, leaseId: `bail-${id}`, rent: 1000, charges: 100, status: 'loue', annexes: [], view: 'Mer', seed: 1, sheet: {} })
const ech = (id: string, lotId: string, tenantId: string, period: string, paid: number[]): Echeance => ({ id, leaseId: `bail-${lotId}`, lotId, tenantId, period, due: `${period}-01`, rent: 1000, charges: 100, relanceLevel: 0, payments: paid.map((amount) => ({ date: `${period}-04`, amount, mode: 'Virement', confirmed: true, bankLineId: 'L1' })) })
const mandate = (ownerId: string): Mandate => ({ ownerId, rate: 5, base: 'loyer_encaisse' }) as unknown as Mandate

console.log('Mois validé ou non')
t('Un mois est validé par la clôture du rapprochement, ou par le relevé du propriétaire', () => {
  const v = { closedPeriods: ['2026-09'], statementsGenerated: { 'o1-2026-10': '2026-10-12' } }
  assert.equal(isValidated(v, 'o2', '2026-09'), true)
  assert.equal(isValidated(v, 'o1', '2026-10'), true)
  assert.equal(isValidated(v, 'o2', '2026-10'), false)
})
t('Non validé : la correction reste dans son mois ; validé : mois en cours, ou suivant si le mois en cours est validé', () => {
  assert.deepEqual(postingPeriod('2026-10', false, '2026-10'), { period: '2026-10' })
  assert.deepEqual(postingPeriod('2026-09', true, '2026-10'), { period: '2026-10', corrects: '2026-09' })
  assert.deepEqual(postingPeriod('2026-10', true, '2026-10'), { period: '2026-11', corrects: '2026-10' })
  assert.equal(correctionLine('2026-10', 'loyer réaffecté'), 'Correction d’octobre · loyer réaffecté')
  assert.equal(correctionLine('2026-09', 'x'), 'Correction de septembre · x')
})

console.log('Motif et banque')
t('Sans motif, rien ne s’enregistre', () => {
  assert.equal(reasonMissing(''), true)
  assert.equal(reasonMissing('  ok  '), true)
  assert.equal(reasonMissing('Virement de Mme Girard'), false)
  assert.deepEqual(correctionErrors({ reason: '' }), ['Motif obligatoire'])
})
t('La banque ne se corrige pas, et une réaffectation ne change pas le montant', () => {
  const bank = { account: '512100', accountName: 'Banque', amount: 1100, label: 'x' }
  const a = { account: '467', accountName: '', lotId: 'A', amount: 1100, label: 'x' }
  assert.ok(correctionErrors({ reason: 'motif valable', legs: { before: [a], after: [bank] } }).some((e) => e.includes('banque')))
  assert.ok(correctionErrors({ reason: 'motif valable', legs: { before: [a], after: [{ ...a, amount: 900 }] } }).some((e) => e.includes('déséquilibrée')))
})

console.log('Réaffecter un loyer (mauvais locataire, lot, propriétaire ou mois)')
t('Écriture : contre-passation au débit du lot d’origine, la bonne au crédit du bon lot, équilibrée, sans banque', () => {
  const legs = reassignLegs(1100, { account: '467', accountName: '', lotId: 'A', ownerId: 'o1', label: 'Loyer octobre · Girard' }, { account: '467', accountName: '', lotId: 'B', ownerId: 'o2', label: 'Loyer octobre · Faure' })
  const rows = correctionRows(legs, 'corrige octobre 2026')
  assert.deepEqual(rows.map((r) => [r.lotId, r.debit, r.credit]), [['A', 1100, 0], ['B', 0, 1100]])
  assert.equal(rows.reduce((a, r) => a + r.debit - r.credit, 0), 0)
  assert.ok(rows[0].label.startsWith('Contre-passation · Loyer octobre · Girard'))
  assert.ok(rows[1].label.endsWith('corrige octobre 2026'))
  assert.deepEqual(correctionErrors({ reason: 'virement de Faure', legs }), [])
})
t('Mois validé : − sur l’avis d’origine, + sur le bon avis ; les locataires et les relevés suivants suivent', () => {
  const lots = [lot('A', 'o1', 'tA'), lot('B', 'o2', 'tB')]
  const a = ech('eA', 'A', 'tA', '2026-10', [1100])
  const b = ech('eB', 'B', 'tB', '2026-10', [])
  const p = reassignPayments({ amount: 1100, date: '2026-10-15', bankLineId: 'L1', correctionId: 'c9', statementPeriod: '2026-11' })
  const after = [{ ...a, payments: [...a.payments, p.reverse] }, { ...b, payments: [...b.payments, p.apply] }]
  // Le locataire d'origine doit de nouveau son loyer ; l'autre est à jour
  assert.equal(dueOf(after[0]), 1100)
  assert.equal(dueOf(after[1]), 0)
  const input = (ech: Echeance[]) => ({ lots, echeances: ech, expenses: [], mandates: [mandate('o1'), mandate('o2')], leases: [], reversements: [], corrections: [] })
  // Octobre (validé) ne change pas : A garde son loyer, B n'a rien
  assert.equal(lotStatement(input(after), lots[0], '2026-10').collected, 1100)
  assert.equal(lotStatement(input(after), lots[1], '2026-10').collected, 0)
  // La correction passe sur novembre : − 1 100 pour A, + 1 100 pour B (et les honoraires suivent le loyer)
  assert.equal(lotStatement(input(after), lots[0], '2026-11').collected, -1100)
  assert.equal(lotStatement(input(after), lots[1], '2026-11').collected, 1100)
})

console.log('Corriger, annuler ou ajouter une charge du lot')
t('Montant corrigé 180 → 150 : la contre-passation et la bonne ligne rendent 30 € au propriétaire, sur le relevé suivant', () => {
  const lots = [lot('A', 'o1', 'tA')]
  const x: Expense = { id: 'x1', lotId: 'A', ownerId: 'o1', label: 'Entretien chaudière', supplier: 'Chauffagiste', amount: 180, date: '2026-10-12', nature: 'proprietaire', correctedBy: 'c1' }
  const fix = (id: string, amount: number): Expense => ({ ...x, id, amount, date: '2026-10-15', statementPeriod: '2026-11', correctionId: 'c1', correctedBy: undefined })
  const input = { lots, echeances: [], expenses: [x, fix('x2', -180), fix('x3', 150)], mandates: [mandate('o1')], leases: [], reversements: [], corrections: [] }
  assert.equal(lotStatement(input, lots[0], '2026-10').net, -180)
  assert.equal(lotStatement(input, lots[0], '2026-11').net, 30)
})
t('Correction d’une opération : elle n’ajoute pas de ligne « Corrections » en plus (pas de double compte)', () => {
  const lots = [lot('A', 'o1', 'tA')]
  const c = { id: 'c1', date: '2026-10-15', period: '2026-11', ownerId: 'o1', lotId: 'A', label: 'x', amount: 30, reason: 'facture rectifiée', author: 'Camille', kind: 'correction', nature: 'montant' } as Correction
  const input = { lots, echeances: [], expenses: [], mandates: [mandate('o1')], leases: [], reversements: [], corrections: [c] }
  assert.equal(ownerStatement(input, 'o1', '2026-11').adjustmentsTotal, 0)
})

console.log('Trop-perçu')
t('Par défaut, reporté sur l’avis suivant du locataire ; pas s’il est remboursé', () => {
  const e = ech('e1', 'A', 'tA', '2026-10', [1300])
  assert.equal(excessOf(e), 200)
  assert.deepEqual(tenantCredits([e], [], 'tA', '2026-11').map((x) => x.amount), [200])
  assert.deepEqual(tenantCredits([e], [], 'tA', '2026-10'), [])
  assert.deepEqual(tenantCredits([{ ...e, excessRefund: { amount: 200, at: '2026-10-15', by: 'x', reason: 'à sa demande' } }], [], 'tA', '2026-11'), [])
})
t('Somme rendue au locataire par une écriture du lot : déduite de son avis du mois de la correction', () => {
  const c = { id: 'c2', date: '2026-10-15', period: '2026-11', ownerId: 'o1', lotId: 'A', label: 'Régularisation des charges', amount: -240, reason: 'décompte 2025', author: 'x', kind: 'correction', nature: 'ajout', tenantId: 'tA', tenantAmount: 240 } as Correction
  assert.deepEqual(tenantCredits([], [c], 'tA', '2026-11'), [{ label: 'Régularisation des charges', amount: 240 }])
})

console.log(`\n${n} tests passés`)
