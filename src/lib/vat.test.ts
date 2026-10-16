/**
 * Tests du moteur TVA — lancer avec : npx tsx src/lib/vat.test.ts
 * Chaque cas correspond à une exigence du cahier des charges TVA.
 */
import assert from 'node:assert/strict'
import type { Echeance, Lot, VatConfig } from '../data/types'
import { creditLine, effectiveRegime, isTaxable, suggestVat, vatInvoiced, vatLine, vatSummary } from './vat'
import { lotStatement, ownerStatement, totalOf, type StatementInput } from './finance'

let passed = 0
const test = (name: string, fn: () => void) => {
  fn()
  passed++
  console.log(`  ✓ ${name}`)
}

const lot = (id: string, patch: Partial<Lot>): Lot => ({ id, buildingId: 'b', number: id, floor: 1, type: '3 pièces', rooms: 3, surface: 60, ownerId: 'o1', tenantId: 't', leaseId: 'l', rent: 0, charges: 0, status: 'loue', annexes: [], view: 'Ville', seed: 1, ...patch })
const ech = (lotId: string, rent: number, charges: number, vat: number | undefined, paid: number[]): Echeance => ({ id: `e-${lotId}`, leaseId: 'l', lotId, tenantId: 't', period: '2026-10', due: '2026-10-01', rent, charges, vat, payments: paid.map((amount) => ({ date: '2026-10-02', amount, mode: 'Virement' as const })), relanceLevel: 0 })
const cfg = (patch: Partial<VatConfig>): VatConfig => ({ regime: 'exonere', rate: 20, charges: 'suit_loyer', exigibilite: 'encaissement', status: 'confirme', ...patch })

console.log('Moteur TVA')

test('Habitation : exonérée par défaut, aucune TVA (et pas un taux de 0 %)', () => {
  const c = suggestVat(lot('h', {}))
  assert.equal(c.regime, 'exonere')
  const l = vatLine(ech('h', 3000, 200, undefined, [3200]), c)
  assert.equal(l.exempt, true)
  assert.equal(l.vat, 0)
  assert.equal(l.rate, 0)
})

test('Bureau sans option : exonéré', () => {
  const c = suggestVat(lot('b', { type: 'Bureau' }))
  assert.equal(c.regime, 'exonere')
  assert.equal(isTaxable(c), false)
})

test('Bureau avec option : 20 % sur loyer et charges', () => {
  const c = cfg({ regime: 'option', optionSince: '2024-01-01' })
  assert.equal(vatInvoiced(9500, 600, c), 2020)
})

test('Parking indépendant : taxable par défaut', () => {
  const c = suggestVat(lot('p', { type: 'Parking' }))
  assert.equal(c.regime, 'taxable')
  assert.equal(vatInvoiced(350, 0, c), 70)
})

test('Parking accessoire d’un logement : suit le régime exonéré', () => {
  const main = lot('h', {})
  const c = suggestVat(lot('p', { type: 'Parking' }), main)
  assert.equal(c.regime, 'accessoire')
  assert.equal(effectiveRegime({ ...c, mainLotId: 'h' }, [main]), 'exonere')
})

test('Parking accessoire sans lot principal connu : à vérifier, jamais improvisé', () => {
  assert.equal(effectiveRegime(cfg({ regime: 'accessoire' }), []), 'a_verifier')
})

test('Charges hors TVA : seule la base loyer est taxée', () => {
  assert.equal(vatInvoiced(1000, 100, cfg({ regime: 'taxable', charges: 'hors_tva' })), 200)
})

test('Encaissement total : TVA exigible = TVA facturée', () => {
  const l = vatLine(ech('b', 9500, 600, 2020, [12120]), cfg({ regime: 'option' }))
  assert.equal(l.vatDue, 2020)
  assert.equal(l.remaining, 0)
})

test('Encaissement partiel : TVA exigible au prorata, pas toute la TVA facturée', () => {
  const l = vatLine(ech('b', 9500, 600, 2020, [6000]), cfg({ regime: 'option' }))
  assert.equal(l.vat, 2020)
  assert.equal(l.vatDue, 1000)
  assert.equal(l.remaining, 6120)
})

test('Impayé : rien d’exigible à l’encaissement, tout d’après les débits', () => {
  const e = ech('p', 350, 0, 70, [])
  assert.equal(vatLine(e, cfg({ regime: 'taxable' })).vatDue, 0)
  assert.equal(vatLine(e, cfg({ regime: 'taxable', exigibilite: 'debits' })).vatDue, 70)
})

test('Avoir : ventilé comme l’échéance, montants négatifs', () => {
  assert.deepEqual(creditLine(100, cfg({ regime: 'taxable' })), { ht: -100, vat: -20, ttc: -120 })
  assert.deepEqual(creditLine(100, cfg({})), { ht: -100, vat: -0, ttc: -100 })
})

test('Changement de régime en cours de bail : les échéances passées gardent leur TVA figée', () => {
  const past = ech('b', 9500, 600, 2020, [12120])
  const l = vatLine(past, cfg({ regime: 'exonere' }))
  assert.equal(l.vat, 2020)
})

test('Plusieurs propriétaires aux régimes différents : synthèses séparées', () => {
  const a = lot('a', { ownerId: 'o1', type: 'Bureau', vat: cfg({ regime: 'option' }) })
  const b = lot('b', { ownerId: 'o2' })
  const es = [ech('a', 1000, 0, 200, [1200]), ech('b', 2000, 0, undefined, [2000])]
  const sa = vatSummary([a], es, '2026-10')
  const sb = vatSummary([b], es, '2026-10')
  assert.equal(sa.invoiced, 200)
  assert.equal(sb.invoiced, 0)
  assert.equal(sb.exemptRent, 2000)
})

test('TVA des loyers (propriétaire) et TVA des honoraires (agence) restent séparées', () => {
  const l = lot('b', { type: 'Bureau', vat: cfg({ regime: 'option' }) })
  const e = ech('b', 10000, 0, 2000, [12000])
  const input: StatementInput = { lots: [l], echeances: [e], expenses: [], mandates: [{ id: 'm', ownerId: 'o1', ref: 'M', rate: 6, base: 'hc_encaisse', vat: 20, fees: [], start: '2024-01-01', reversementDay: 10 } as never], leases: [], reversements: [] }
  const st = lotStatement(input, l, '2026-10')
  assert.equal(totalOf(e), 12000)
  assert.equal(st.rentPart, 10000)
  assert.equal(st.vatPart, 2000)
  assert.equal(st.base, 10000, 'honoraires calculés hors TVA du loyer')
  assert.equal(st.commission, 600)
  assert.equal(st.commissionVAT, 100)
  assert.equal(st.net, 11400, 'la TVA encaissée revient au propriétaire')
  const os = ownerStatement(input, 'o1', '2026-10')
  assert.equal(os.vatCollected, 2000)
})

console.log(`\n${passed} tests réussis`)
