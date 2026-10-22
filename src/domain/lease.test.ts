/** Tests du moteur de bail — npx tsx src/domain/lease.test.ts */
import assert from 'node:assert/strict'
import { checkProperty, type PropertyDraft } from './property'
import { daysIncl, depositTarget, depositTopUp, generateSchedule, noticeDates, periodBounds, registrationAid, reviseRent, scheduleAlerts, suggestedTerms } from './lease'

let n = 0
const t = (name: string, fn: () => void) => (fn(), n++, console.log(`  ✓ ${name}`))
const r2 = (x: number) => Math.round(x * 100) / 100

console.log('Échéancier au jour près')
t('Bail trimestriel au 15 octobre : premier avis proratisé du 15/10 au 31/12', () => {
  const s = generateSchedule({ start: '2026-10-15', end: '2029-10-14', rent: 3000, charges: 300, frequency: 'trimestrielle', count: 3 })
  assert.equal(s[0].periodStart, '2026-10-01')
  assert.equal(s[0].parts[0].from, '2026-10-15')
  assert.equal(s[0].parts[0].to, '2026-12-31')
  assert.equal(s[0].parts[0].days, 78)
  assert.equal(s[0].periodDays, 92)
  assert.equal(s[0].rent, r2((9000 * 78) / 92))
  assert.equal(s[0].prorata, true)
  assert.equal(s[1].periodStart, '2027-01-01')
  assert.equal(s[1].rent, 9000)
  assert.equal(s[1].prorata, false)
})
t('Révision au 15 : ancien montant jusqu’au 14 inclus, nouveau dès le 15', () => {
  const s = generateSchedule({ start: '2026-10-01', end: '2027-09-30', rent: 3100, charges: 0, frequency: 'mensuelle', rentChanges: [{ from: '2026-10-15', rent: 3200 }], count: 2 })
  assert.equal(s[0].parts.length, 2)
  assert.deepEqual([s[0].parts[0].to, s[0].parts[1].from], ['2026-10-14', '2026-10-15'])
  assert.equal(s[0].rent, r2((3100 * 14) / 31 + (3200 * 17) / 31))
  assert.equal(s[1].rent, 3200)
})
t('Première année payée annuellement, puis passage au trimestre sans nouveau bail', () => {
  const s = generateSchedule({ start: '2026-01-01', end: '2028-12-31', rent: 2000, charges: 0, frequency: 'annuelle', frequencyChanges: [{ from: '2027-01-01', frequency: 'trimestrielle' }], count: 3 })
  assert.equal(s[0].frequency, 'annuelle')
  assert.equal(s[0].rent, 24000)
  assert.equal(s[1].frequency, 'trimestrielle')
  assert.equal(s[1].periodStart, '2027-01-01')
  assert.equal(s[1].rent, 6000)
})
t('Changement de fréquence en cours d’année : période coupée au jour près', () => {
  const s = generateSchedule({ start: '2026-01-01', end: '2027-12-31', rent: 1200, charges: 0, frequency: 'annuelle', frequencyChanges: [{ from: '2026-07-01', frequency: 'trimestrielle' }], count: 2 })
  assert.equal(s[0].parts[0].to, '2026-06-30')
  assert.equal(s[0].rent, r2((14400 * daysIncl('2026-01-01', '2026-06-30')) / 365))
  assert.equal(s[1].periodStart, '2026-07-01')
})
t('Périodes civiles : trimestre, semestre', () => {
  assert.deepEqual(periodBounds('2026-11-20', 'trimestrielle'), { start: '2026-10-01', end: '2026-12-31' })
  assert.deepEqual(periodBounds('2026-03-02', 'semestrielle'), { start: '2026-01-01', end: '2026-06-30' })
})

console.log('Indexation')
t('ICC avec plancher de 3 % : variation de 1,5 % → 3 % appliqués', () => {
  const r = reviseRent({ rent: 3000, refIndex: 2000, newIndex: 2030, method: 'meme_trimestre', floorPct: 3 })
  assert.ok(r.ok)
  if (r.ok) (assert.equal(r.floorApplied, true), assert.equal(r.newRent, 3090))
})
t('Le moteur suit la valeur du bail : plancher passé à 2 % → 2 %', () => {
  const r = reviseRent({ rent: 3000, refIndex: 2000, newIndex: 2030, method: 'meme_trimestre', floorPct: 2 })
  if (r.ok) assert.equal(r.newRent, 3060)
})
t('Variation supérieure au plancher : la variation de l’indice s’applique', () => {
  const r = reviseRent({ rent: 3000, refIndex: 2000, newIndex: 2080, method: 'meme_trimestre', floorPct: 3 })
  if (r.ok) (assert.equal(r.floorApplied, false), assert.equal(r.newRent, 3120))
})
t('Indice en baisse sans plancher : résultat calculé, validation humaine demandée', () => {
  const r = reviseRent({ rent: 3000, refIndex: 2000, newIndex: 1980, method: 'meme_trimestre' })
  if (r.ok) (assert.equal(r.needsValidation, true), assert.equal(r.newRent, 2970))
})
t('Moyenne annuelle : moyenne des quatre trimestres de chaque année', () => {
  const r = reviseRent({ rent: 1000, refValues: [100, 100, 100, 100], newValues: [102, 102, 104, 104], method: 'moyenne_annuelle' })
  if (r.ok) assert.equal(r.newRent, 1030)
})
t('Ancien bail BT01 ou indice personnalisé : même formule, sans plancher', () => {
  const r = reviseRent({ rent: 1500, refIndex: 118.4, newIndex: 121.3, method: 'meme_trimestre' })
  if (r.ok) assert.equal(r.newRent, Math.round(1500 * (121.3 / 118.4) * 100) / 100)
})
t('Indices non saisis : aucun calcul inventé', () => assert.equal(reviseRent({ rent: 1000, method: 'meme_trimestre' }).ok, false))
t('Bien 1.235 : pas d’ICC du secteur libre par défaut', () => {
  assert.equal(suggestedTerms('protege', 'habitation', '2026-11-01').indexKind, 'HABITAT')
  assert.equal(suggestedTerms('protege', 'habitation', '2026-11-01').floorPct, undefined)
  assert.equal(suggestedTerms('libre', 'bureau_commercial', '2026-11-01').indexKind, 'aucune')
})

console.log('Dépôt de garantie')
t('Cible = 3 mois × (loyer + charges) ; complément = cible − détenu', () => {
  const rule = { months: 3, base: 'loyer_charges' as const, holder: 'agence' as const, readjust: true }
  const before = depositTarget(rule, 3000, 300)
  const after = depositTarget(rule, 3090, 300)
  assert.equal(before, 9900)
  assert.equal(depositTopUp(after, before), 270)
})

console.log('Préavis, alertes, enregistrement')
t('Préavis de 3 mois : alerte de décision quatre mois avant l’échéance', () => {
  const d = noticeDates('2029-10-31', 3, 1)
  assert.equal(d.deadline, '2029-07-31')
  assert.equal(d.alert, '2029-06-30')
})
t('Alertes calculées : indexation, préavis, fin, assurance, changement de fréquence', () => {
  const a = scheduleAlerts({ start: '2026-11-01', end: '2029-10-31', regime: 'libre', terms: { indexation: { kind: 'ICC', method: 'meme_trimestre', refPeriod: 'T2 2026', firstRevision: '2027-11-01', frequencyMonths: 12, history: [], floorPct: 3 }, noticeTenantMonths: 3, noticeOwnerMonths: 3, alertLeadMonths: 1, renewal: 'tacite', insuranceExpiry: '2027-11-01', frequencyChanges: [{ from: '2027-11-01', frequency: 'trimestrielle' }], frequency: 'annuelle' } })
  const kinds = new Set(a.map((x) => x.kind))
  for (const k of ['indexation', 'preavis_decision', 'fin_bail', 'assurance', 'frequence']) assert.ok(kinds.has(k as never), k)
  assert.equal(a.find((x) => x.kind === 'preavis_decision')!.date, '2029-06-30')
})
t('Aide à l’enregistrement : base annuelle loyer + charges × taux paramétré ; taux non confirmé → pas de calcul', () => {
  assert.equal(registrationAid(3000, 300, 1), 396)
  assert.equal(registrationAid(3000, 300, null), null)
})

console.log('Bien')
const draft = (p: Partial<PropertyDraft> = {}): PropertyDraft => ({ kind: 'appartement', dependencies: [], address: '17 boulevard des Moulins', quartier: 'Monte-Carlo', buildingName: 'Le Test', built: 1990, floors: 8, block: '', floor: 3, door: '3B', internalRef: '', initialStatus: 'vacant', ownerId: 'o1', mandateType: 'gestion_complete', depositHolder: 'agence', validation: [], surface: 80, rooms: 3, bedrooms: 2, bathrooms: 1, furnished: false, annexes: [], technical: {}, regime: 'libre', docs: [], accountId: 'ba-mandant', chargesMode: 'provisions_regularisation', reportFrequency: 'mensuel', rent: 0, charges: 0, ...p })
t('Champs bloquants : adresse hors Monaco, porte, propriétaire en gestion', () => {
  assert.deepEqual(checkProperty(draft({ quartier: null }), []).blocking, ['Adresse à Monaco (quartier non reconnu)'])
  assert.ok(checkProperty(draft({ ownerId: '' }), []).blocking.some((x) => x.startsWith('Propriétaire')))
  assert.equal(checkProperty(draft({ ownerId: '', initialStatus: 'hors_gestion' }), []).blocking.length, 0)
})
t('Référence interne unique si renseignée ; régime à confirmer = à compléter, pas bloquant', () => {
  assert.ok(checkProperty(draft({ internalRef: 'MA-12' }), ['ma-12']).blocking.includes('Référence interne déjà utilisée'))
  const c = checkProperty(draft({ regime: 'a_confirmer' }), [])
  assert.equal(c.blocking.length, 0)
  assert.ok(c.toComplete.some((x) => x.startsWith('Régime')))
})

console.log(`\n${n} tests réussis`)
