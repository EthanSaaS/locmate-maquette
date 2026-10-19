/** Tests de l'attribution des responsabilités — npx tsx src/lib/team.test.ts */
import assert from 'node:assert/strict'
import { responsibleFor, type TeamState } from './team'

const s: TeamState = {
  lots: [{ id: 'a1', buildingId: 'A' }, { id: 'a2', buildingId: 'A' }, { id: 'c1', buildingId: 'C' }],
  buildingManager: { A: 'hugo' },
  buildingBackup: { C: 'camille' },
  lotManager: { a2: 'lea' },
  absences: [{ id: 'x', memberId: 'hugo', from: '2026-10-26', to: '2026-10-30', replacementId: 'camille' }],
}
let n = 0
const t = (name: string, fn: () => void) => (fn(), n++, console.log(`  ✓ ${name}`))
console.log('Attribution des responsabilités')
t('Incident attribué au gestionnaire de l’immeuble', () => assert.equal(responsibleFor(s, 'a1', '2026-10-15').memberId, 'hugo'))
t('Logement attribué en propre : priorité sur l’immeuble', () => assert.equal(responsibleFor(s, 'a2', '2026-10-15').memberId, 'lea'))
t('Pendant une absence : orienté vers le remplaçant, portefeuille inchangé', () => assert.deepEqual(responsibleFor(s, 'a1', '2026-10-27'), { memberId: 'camille', replacing: 'hugo' }))
t('Après le retour : la règle temporaire cesse', () => assert.equal(responsibleFor(s, 'a1', '2026-10-31').memberId, 'hugo'))
t('Immeuble sans principal : le remplaçant désigné prend la demande', () => assert.equal(responsibleFor(s, 'c1', '2026-10-15').memberId, 'camille'))
console.log(`\n${n} tests réussis`)
