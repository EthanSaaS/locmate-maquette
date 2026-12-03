/**
 * Tests du relevé de gestion — lancer avec : npx tsx src/lib/releve.test.ts
 * Le relevé porte tout ce qui s'est passé sur le bien dans le mois, avec qui paie.
 */
import assert from 'node:assert/strict'
import type { Echeance, Expense, Lot } from '../data/types'
import { expenseLabel, lotStatement, type StatementInput } from './finance'

let passed = 0
const test = (name: string, fn: () => void) => {
  fn()
  passed++
  console.log(`  ✓ ${name}`)
}
const lot = { id: 'l', ownerId: 'o1' } as Lot
const ech = { id: 'e', lotId: 'l', period: '2026-10', rent: 1000, charges: 0, payments: [{ date: '2026-10-02', amount: 1000 }] } as unknown as Echeance
const exp = (patch: Partial<Expense>): Expense => ({ id: 'x', lotId: 'l', ownerId: 'o1', label: 'Chaudière', supplier: 'S', amount: 100, date: '2026-10-05', nature: 'proprietaire', ...patch })
const input = (expenses: Expense[]): StatementInput => ({ lots: [lot], echeances: [ech], expenses, mandates: [], leases: [], reversements: [] })
const net = (expenses: Expense[], period = '2026-10') => lotStatement(input(expenses), lot, period).net

console.log('Relevé de gestion')

test('À la charge du propriétaire : déduite du net', () => assert.equal(net([exp({})]), 900))
test('À la charge du locataire, pas encore remboursée : avancée, elle réduit le net du mois', () => assert.equal(net([exp({ nature: 'recuperable' })]), 900))
test('Remboursée le mois même : effet nul', () => assert.equal(net([exp({ nature: 'recuperable', reimbursedAt: '2026-10-20' })]), 1000))
test('Remboursée le mois suivant : elle revient au propriétaire ce mois-là', () => {
  const x = [exp({ nature: 'recuperable', reimbursedAt: '2026-11-03' })]
  assert.equal(net(x, '2026-10'), 900)
  assert.equal(net(x, '2026-11'), 100)
})
test('Saisie après la validation du relevé : reprise sur le suivant, avec son libellé', () => {
  const x = exp({ date: '2026-10-18', statementPeriod: '2026-11' })
  assert.equal(net([x], '2026-10'), 1000)
  assert.equal(net([x], '2026-11'), -100)
  assert.equal(expenseLabel(x), 'Chaudière · du 18 octobre, reprise sur le relevé de novembre')
})
test('Dépense de l’agence : jamais sur le net du propriétaire', () => assert.equal(net([exp({ nature: 'agence' })]), 1000))

test('Réglée à part : sur le relevé pour information, sans effet sur le net', () => {
  assert.equal(net([exp({ offAccount: true })]), 1000)
  assert.equal(net([exp({ nature: 'recuperable', offAccount: true })]), 1000)
  assert.equal(lotStatement(input([exp({ offAccount: true })]), lot, '2026-10').aside.length, 1)
})

console.log(`\n${passed} tests réussis`)
