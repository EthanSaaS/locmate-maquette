/**
 * Tests du calendrier du mois — lancer avec : npx tsx src/lib/monthCalendar.test.ts
 * Fenêtres de dates : l'étape n'est en retard qu'après sa dernière date.
 */
import assert from 'node:assert/strict'
import { DEFAULT_CALENDAR, calState, fullCalendar } from '../data/calendar'

let passed = 0
const test = (name: string, fn: () => void) => {
  fn()
  passed++
  console.log(`  ✓ ${name}`)
}

console.log('Calendrier du mois')

test('Fenêtre des reversements du 1er au 8 : à venir, en cours, puis en retard seulement après le 8', () => {
  assert.equal(calState(false, '2026-10-08', '2026-09-30', '2026-10-01'), 'a_venir')
  assert.equal(calState(false, '2026-10-08', '2026-10-01', '2026-10-01'), 'aujourdhui')
  assert.equal(calState(false, '2026-10-08', '2026-10-08', '2026-10-01'), 'aujourdhui')
  assert.equal(calState(false, '2026-10-08', '2026-10-09', '2026-10-01'), 'retard')
})

test('Étape faite : jamais en retard, même après la fin de la fenêtre', () => {
  assert.equal(calState(true, '2026-10-08', '2026-10-20', '2026-10-01'), 'fait')
})

test('Date unique (rapprochement) : le jour J puis en retard', () => {
  assert.equal(calState(false, '2026-10-31', '2026-10-30'), 'a_venir')
  assert.equal(calState(false, '2026-10-31', '2026-10-31'), 'aujourdhui')
  assert.equal(calState(false, '2026-10-31', '2026-11-01'), 'retard')
})

test('Un calendrier enregistré avant les fenêtres reçoit des valeurs par défaut cohérentes', () => {
  const old = { avisDay: 25, reversementDay: 10, tiersDay: 0, bankDay: 5 }
  const c = fullCalendar(old)
  assert.equal(c.avisTo, 25)
  assert.equal(c.reversementFrom, 1)
  assert.equal(c.reversementDay, 10)
})

test('Une fin de fenêtre ne peut pas précéder son début', () => {
  const c = fullCalendar({ ...DEFAULT_CALENDAR, avisDay: 22, avisTo: 18, reversementFrom: 12, reversementDay: 8 })
  assert.equal(c.avisTo, 22)
  assert.equal(c.reversementFrom, 8)
})

console.log(`\n${passed} tests réussis`)
