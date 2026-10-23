/** Tests des tâches de bail (« À faire aujourd'hui ») — npx tsx src/lib/leaseTasks.test.ts */
import assert from 'node:assert/strict'
import type { Lease, Tenant } from '../data/types'
import { leaseTasks, nextAvis } from './leaseTasks'

let n = 0
const t = (name: string, fn: () => void) => (fn(), n++, console.log(`  ✓ ${name}`))
const lease = (p: Partial<Lease> = {}): Lease => ({ id: 'l1', ref: 'BL-1', lotId: 'lot1', tenantId: 't1', ownerId: 'o1', regime: 'libre', start: '2026-02-01', end: '2027-01-31', months: 12, rent: 3000, charges: 300, deposit: 9900, paymentDay: 1, indexation: 'annuelle', status: 'actif', ...p })
const tenant: Tenant = { id: 't1', civility: 'Mme', firstName: 'A', lastName: 'B', email: '', phone: '', birthDate: '', birthPlace: '', nationality: '', profession: '', employer: '', insuranceExpiry: '2027-06-01', lotId: 'lot1', hue: 1 }
const run = (today: string, l: Lease[] = [lease()], done = {}) => leaseTasks({ leases: l, tenants: [tenant], done, today, avisLeadDays: 20 })

console.log('Échéance du bail')
t('Préavis de 3 mois + alerte 1 mois : affichée dès le 30/09 (M-4) et jusqu’à la fin du bail', () => {
  assert.ok(!run('2026-09-29').some((x) => x.kind === 'echeance'))
  const e = run('2026-10-15').find((x) => x.kind === 'echeance')!
  assert.equal(e.deadline, '2026-10-31')
  assert.equal(e.late, false)
  assert.equal(run('2026-12-20').find((x) => x.kind === 'echeance')!.late, true)
  assert.ok(run('2027-01-31').some((x) => x.kind === 'echeance'))
  assert.ok(!run('2027-02-01').some((x) => x.kind === 'echeance'))
})
t('Décision enregistrée : la tâche disparaît ; bail en préavis : pas de tâche d’échéance', () => {
  assert.ok(!run('2026-10-15', [lease()], { 'echeance:l1:2027-01-31': { at: '', by: '' } }).some((x) => x.kind === 'echeance'))
  assert.ok(!run('2026-10-15', [lease({ status: 'preavis' })]).length)
})

console.log('Indexation')
t('Un mois avant la date anniversaire, puis en retard tant qu’elle n’est pas appliquée', () => {
  const l = lease({ start: '2025-11-01', end: '2027-10-31' })
  assert.ok(!run('2026-09-30', [l]).some((x) => x.kind === 'indexation'))
  const i = run('2026-10-01', [l]).find((x) => x.kind === 'indexation')!
  assert.equal(i.date, '2026-11-01')
  assert.equal(run('2026-11-05', [l]).find((x) => x.kind === 'indexation')!.late, true)
})
t('Indexation appliquée (historique du bail) : plus de tâche, et l’avis suivant prend le nouveau loyer au jour près', () => {
  const terms = { indexation: { kind: 'IRL', method: 'meme_trimestre', refPeriod: 'T2 2025', refValue: 140, firstRevision: '2026-11-15', frequencyMonths: 12, history: [{ date: '2026-11-15', status: 'appliquee', oldRent: 3000, newRent: 3100 }] }, noticeTenantMonths: 3, noticeOwnerMonths: 3, alertLeadMonths: 1, frequency: 'mensuelle' } as unknown as Lease['terms']
  const l = lease({ start: '2025-11-15', end: '2027-11-14', rent: 3100, terms })
  assert.ok(!run('2026-10-20', [l]).some((x) => x.kind === 'indexation'))
  const av = nextAvis(l, '2026-10-20')!
  assert.equal(av.parts.length, 2)
  assert.equal(av.rent, Math.round(((3000 * 14) / 30 + (3100 * 16) / 30) * 100) / 100)
})

console.log('Avis d’échéance')
t('Affiché 20 jours avant la période, jusqu’à l’envoi', () => {
  assert.ok(!run('2026-10-11').some((x) => x.kind === 'avis'))
  const a = run('2026-10-12').find((x) => x.kind === 'avis')!
  assert.equal(a.date, '2026-11-01')
  assert.ok(!run('2026-10-12', [lease()], { 'avis:l1:2026-11-01': { at: '', by: '' } }).some((x) => x.kind === 'avis'))
})

console.log('Assurance')
t('Un mois avant l’expiration de l’attestation', () => {
  assert.ok(!run('2027-04-30').some((x) => x.kind === 'assurance'))
  assert.ok(run('2027-05-01', [lease({ end: '2028-01-31' })]).some((x) => x.kind === 'assurance'))
})

console.log(`\n${n} tests réussis`)
