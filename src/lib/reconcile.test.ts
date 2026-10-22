/**
 * Tests du rapprochement bancaire — lancer avec : npx tsx src/lib/reconcile.test.ts
 * Principe : identifier ce qui est sûr, proposer ce qui est probable, ne jamais forcer le reste.
 */
import assert from 'node:assert/strict'
import type { Echeance, Owner, Reversement, Tenant } from '../data/types'
import type { SupplierInvoice } from '../data/accounting'
import { fingerprint } from '../data/accounting'
import { propose, type ReconcileState } from './reconcile'

let passed = 0
const test = (name: string, fn: () => void) => {
  fn()
  passed++
  console.log(`  ✓ ${name}`)
}
const tenant = (id: string, lastName: string): Tenant => ({ id, lastName, firstName: 'A', civility: 'Mme', email: '', phone: '', lotId: `lot-${id}`, hue: 1, insuranceExpiry: '2027-01-01', birthDate: '', birthPlace: '', nationality: '', profession: '', employer: '' }) as Tenant
const ech = (id: string, tenantId: string, total: number, paid: { amount: number; confirmed?: boolean }[] = []): Echeance => ({ id, leaseId: 'l', lotId: `lot-${tenantId}`, tenantId, period: '2026-10', due: '2026-10-01', rent: total, charges: 0, payments: paid.map((p) => ({ date: '2026-10-05', mode: 'Virement' as const, ...p })), relanceLevel: 0 })
const base = (patch: Partial<ReconcileState> = {}): ReconcileState => ({
  echeances: [ech('e1', 't1', 3500), ech('e2', 't2', 2800), ech('e3', 't3', 2800)],
  tenants: [tenant('t1', 'Lindqvist'), tenant('t2', 'Faure'), tenant('t3', 'Faure')],
  owners: [{ id: 'o1', name: 'SCI Les Oliviers' } as Owner],
  invoices: [{ id: 'f1', supplier: 'Plomberie Démo SARL', number: 'F-1', ttc: 240, paid: 0, status: 'a_payer', funds: 'mandant' } as SupplierInvoice],
  reversements: [{ ownerId: 'o1', period: '2026-10', status: 'en_cours', amountSent: 5120.5, previousBalance: 0, adjustments: [] } as Reversement],
  rules: [],
  ...patch,
})
const line = (label: string, amount: number) => ({ label, amount, date: '2026-10-15' })

console.log('Rapprochement bancaire')

test('Loyer : nom du payeur + montant attendu → identifié', () => {
  const p = propose(line('VIR SEPA LINDQVIST A. LOYER OCT', 3500), base())
  assert.equal(p.status, 'identifie')
  assert.equal(p.match?.echeanceId, 'e1')
})

test('Homonymes avec le même montant → à vérifier, jamais forcé', () => {
  const p = propose(line('VIR FAURE LOYER', 2800), base())
  assert.equal(p.status, 'a_verifier')
  assert.equal(p.match, undefined)
})

test('Payeur reconnu mais paiement partiel → à vérifier', () => {
  const p = propose(line('VIR LINDQVIST ACOMPTE', 1500), base())
  assert.equal(p.status, 'a_verifier')
  assert.equal(p.suggestion?.note, 'paiement partiel')
})

test('Mouvement sans correspondance → non identifié', () => {
  assert.equal(propose(line('VIR SEPA MONACO EVENTS SAM', 1250), base()).status, 'non_identifie')
})

test('Paiement déclaré à la main : le relevé le confirme, sans double comptage', () => {
  const s = base({ echeances: [ech('e1', 't1', 3500, [{ amount: 3500, confirmed: false }])] })
  const p = propose(line('VIR SEPA LINDQVIST A.', 3500), s)
  assert.equal(p.status, 'identifie')
  assert.equal(p.match?.note, 'confirme-declare')
})

test('Règlement fournisseur : fournisseur + montant de la facture → identifié', () => {
  const p = propose(line('VIR SEPA PLOMBERIE DEMO SARL F-1', -240), base())
  assert.equal(p.status, 'identifie')
  assert.equal(p.match?.invoiceId, 'f1')
})

test('Reversement transmis : débit du bon montant au bon bénéficiaire → confirmé', () => {
  const p = propose(line('VIR SEPA SCI LES OLIVIERS REVERSEMENT', -5120.5), base())
  assert.equal(p.status, 'identifie')
  assert.equal(p.match?.kind, 'reversement')
})

test('Frais bancaires : proposés, à confirmer', () => {
  assert.equal(propose(line('COMMISSION VIREMENTS SEPA', -18.5), base()).status, 'a_verifier')
})

test('Relevé scanné (OCR) : rien n’est identifié automatiquement', () => {
  const p = propose(line('VIR SEPA LINDQVIST A. LOYER OCT', 3500), base(), { ocr: true })
  assert.equal(p.status, 'a_verifier')
})

test('Règle mémorisée par l’agence → appliquée aux imports suivants', () => {
  const s = base({ rules: [{ id: 'r', pattern: 'MONACO EVENTS', match: { kind: 'depot' }, label: 'x', createdAt: '', by: '', uses: 0 }] })
  assert.equal(propose(line('VIR SEPA MONACO EVENTS SAM', 1250), s).status, 'identifie')
})

test('Doublons : même date, montant et libellé → même empreinte', () => {
  assert.equal(fingerprint('2026-10-13', -24.6, 'FRAIS TENUE DE COMPTE OCT'), fingerprint('2026-10-13', -24.6, 'Frais tenue de compte oct.'))
})

const call = (status: 'envoye' | 'a_valider') => ({ id: 'af1', ref: 'AF-2026-10-001', ownerId: 'o1', lotId: 'lot-x', amount: 512, reason: 'avance_agence' as const, label: 'Plomberie', status, createdAt: '2026-10-01' })
test('Appel de fonds : versement du propriétaire avec la référence → réglé automatiquement', () => {
  const p = propose(line('VIR SEPA SCI LES OLIVIERS AF-2026-10-001', 512), base({ fundCalls: [call('envoye')] }))
  assert.equal(p.status, 'identifie')
  assert.equal(p.match?.kind, 'appel_fonds')
  assert.equal(p.match?.fundCallId, 'af1')
})
test('Appel de fonds : nom du propriétaire et montant, sans référence → réglé', () => {
  assert.equal(propose(line('VIR SEPA OLIVIERS', 512), base({ fundCalls: [call('envoye')] })).match?.kind, 'appel_fonds')
})
test('Appel de fonds pas encore envoyé : jamais rapproché', () => {
  assert.notEqual(propose(line('VIR SEPA SCI LES OLIVIERS AF-2026-10-001', 512), base({ fundCalls: [call('a_valider')] })).match?.kind, 'appel_fonds')
})

console.log(`\n${passed} tests réussis`)
