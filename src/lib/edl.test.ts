/** Tests de l'état des lieux et des obligations de fin de location — npx tsx src/lib/edl.test.ts */
import assert from 'node:assert/strict'
import { anomalies, initialEdls, progress, roomsFor, suggestVerdict, tidy } from '../data/edl'
import { declarationDue, obligationsOnDeparture } from '../data/obligations'

let n = 0
const t = (name: string, fn: () => void) => (fn(), n++, console.log(`  ✓ ${name}`))
console.log('État des lieux')
t('Un élément non contrôlé n’est jamais compté comme contrôlé ni en bon état', () => {
  const rooms = roomsFor({ rooms: 2, annexes: [] })
  rooms[0].items[0].state = 'bon'
  const p = progress({ rooms })
  assert.equal(p.done, 1)
  assert.equal(p.missing, p.total - 1)
  assert.equal(rooms[0].items[1].state, undefined)
})
t('Pièces proposées depuis le logement (chambres, annexes)', () => {
  const names = roomsFor({ rooms: 3, annexes: ['Cave n° 4', 'Parking n° 2'], details: { bedrooms: 2, bathrooms: 1 } }).map((r) => r.name)
  assert.deepEqual(names, ['Entrée', 'Séjour', 'Cuisine', 'Chambre 1', 'Chambre 2', 'Salle de bains', 'WC', 'Cave', 'Parking'])
})
t('Sortie : vieillissement = usure normale, « abîmé » = dégradation, mieux = remis en état', () => {
  assert.equal(suggestVerdict('neuf', 'bon'), 'usure_normale')
  assert.equal(suggestVerdict('bon', 'usage'), 'usure_normale')
  assert.equal(suggestVerdict('bon', 'degrade'), 'degradation')
  assert.equal(suggestVerdict('usage', 'hs'), 'degradation')
  assert.equal(suggestVerdict('usage', 'bon'), 'remis_en_etat')
  assert.equal(suggestVerdict('bon', 'bon'), 'inchange')
  assert.equal(suggestVerdict(undefined, 'bon'), undefined)
})
t('L’entrée de démonstration est signée et sans anomalie', () => {
  const [e] = initialEdls()
  assert.equal(e.status, 'signe')
  assert.equal(anomalies(e).length, 0)
  assert.equal(progress(e).missing, 0)
})
t('Mise au propre d’une observation dictée', () => assert.equal(tidy('qq rayures  sdb'), 'Quelques rayures salle de bains.'))
console.log('Fin de location (délais à confirmer juridiquement)')
t('Loi n° 887 : déclaration sous 8 jours', () => assert.equal(declarationDue('loi887', '2026-11-30'), '2026-12-08'))
t('Loi n° 1.235 : déclaration sous 1 mois', () => assert.equal(declarationDue('protege', '2026-11-30'), '2026-12-30'))
t('Secteur libre : aucune obligation créée', () => assert.equal(obligationsOnDeparture('x', 'libre', '2026-11-30', () => 'id').length, 0))
t('Secteur protégé : déclaration + insertion au Journal de Monaco', () => {
  let i = 0
  const o = obligationsOnDeparture('x', 'protege', '2026-11-30', () => `o${i++}`)
  assert.deepEqual(o.map((x) => x.kind), ['declaration_vacance', 'insertion_jdm'])
  assert.equal(o[1].due, undefined)
})
console.log(`\n${n} tests réussis`)
