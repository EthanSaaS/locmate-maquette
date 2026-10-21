/** Tests des offres, de la tarification et des droits — npx tsx src/lib/access.test.ts */
import assert from 'node:assert/strict'
import { check, perLot, planHas, priceFor } from './access'

let n = 0
const t = (name: string, fn: () => void) => (fn(), n++, console.log(`  ✓ ${name}`))
const r2 = (x: number) => Math.round(x * 100) / 100
console.log('Offres et tarification')
t('50 lots inclus : prix de base', () => (assert.equal(priceFor('centraliser', 50), 149), assert.equal(priceFor('automatiser', 50), 279), assert.equal(priceFor('connecter', 50), 479)))
t('Moins de 50 lots : jamais en dessous du prix de base', () => assert.equal(priceFor('automatiser', 12), 279))
t('80 lots : 209 €, 384 €, 629 €', () => (assert.equal(priceFor('centraliser', 80), 209), assert.equal(priceFor('automatiser', 80), 384), assert.equal(priceFor('connecter', 80), 629)))
t('Coût par lot à 80 lots : 2,61 €, 4,80 €, 7,86 €', () => (assert.equal(r2(perLot('centraliser', 80)), 2.61), assert.equal(r2(perLot('automatiser', 80)), 4.8), assert.equal(r2(perLot('connecter', 80)), 7.86)))
t('300 lots : 649 €, 1 154 €, 1 729 €', () => (assert.equal(priceFor('centraliser', 300), 649), assert.equal(priceFor('automatiser', 300), 1154), assert.equal(priceFor('connecter', 300), 1729)))
console.log('Droits par offre')
t('Centraliser : comptabilité et rapprochement, pas de bail ni de portail', () => (assert.equal(check('centraliser', 'admin', 'bank_reconciliation'), null), assert.deepEqual(check('centraliser', 'admin', 'lease_generation'), { reason: 'plan', needed: 'automatiser' }), assert.equal(planHas('centraliser', 'tenant_portal'), false)))
t('Automatiser : incidents et messagerie, pas de portail artisan ni de validation propriétaire', () => (assert.equal(planHas('automatiser', 'incident_management'), true), assert.equal(planHas('automatiser', 'artisan_portal'), false), assert.equal(planHas('automatiser', 'quote_approval'), false)))
t('Connecter : artisans, assureurs, comptable, équipe', () => ['artisan_portal', 'quote_approval', 'insurance_claims', 'accountant_portal', 'team_management', 'coordination_dashboard'].forEach((k) => assert.equal(planHas('connecter', k as 'artisan_portal'), true)))
t('CRM Growth : hors de toutes les offres', () => (assert.deepEqual(check('connecter', 'admin', 'growth_crm'), { reason: 'unavailable' }), assert.equal(planHas('connecter', 'growth_crm'), false)))
t('Droit d’offre et droit d’utilisateur restent distincts', () => (assert.deepEqual(check('connecter', 'gestionnaire', 'accounting'), { reason: 'role' }), assert.equal(planHas('connecter', 'accounting'), true)))
console.log(`\n${n} tests réussis`)
