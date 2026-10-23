/** Tests de la fiche du bien (complétude, secteur, garde-fou du bail, configuration) — npx tsx src/domain/sheet.test.ts */
import assert from 'node:assert/strict'
import type { AgencyProfile } from '../data/team'
import type { Building, Doc, Lease, Lot, Mandate, Owner } from '../data/types'
import { withSheets, WITHOUT_SECTOR } from '../data/sheetSeed'
import * as seed from '../data/seed'
import { DEFAULT_SECTOR_CONFIG, compositionText, evaluateSheet, migrateSheet, type PropertySheet, type SectorConfig, type SheetCtx } from './sheet'

let n = 0
const t = (name: string, fn: () => void) => (fn(), n++, console.log(`  ✓ ${name}`))

const building: Building = { id: 'b1', name: 'Le Test', address: '17 boulevard des Moulins', quartier: 'Monte-Carlo', built: 1990, floors: 8, perFloor: 2, regime: 'libre', syndic: 'Syndic démo', hue: 1, info: { concierge: true, elevator: true, heating: 'collectif', rules: true } }
const owner = { id: 'o1', kind: 'personne', name: 'M. Test', email: '', phone: '', address: '', nationality: '', iban: '', mandateId: 'm1', since: '', hue: 1, portal: false } as Owner
const mandate = { id: 'm1', ref: 'MG-1', ownerId: 'o1', signedAt: '2025-01-01', rate: 6 } as Mandate
const agency = { name: 'Agence', address: '1 rue', rci: 'RCI 1', manager: 'Mme A' } as AgencyProfile
/** Fiche complète d'un appartement du secteur libre, sans cave ni parking, avec agence, loué vide. */
const full: PropertySheet = {
  kind: 'appartement', ref: 'TEST-3B', lotCopro: '142', tantiemes: 120, bloc: '', escalier: '', composition: 'entrée, séjour, cuisine, deux chambres, salle de bains, WC',
  outdoor: { kinds: [] }, orientation: 'Sud', clim: true, fireplace: false, shutters: [], hasCave: false, hasParking: false, others: [],
  etat: 'bon', furnished: false, appliances: { present: false, list: [], etat: 'bon' }, sanitary: ['Baignoire'], keys: { keys: 2 },
  agency: true, mandateType: 'gestion_complete', pno: { insurer: 'X', policy: '1', expiry: '2027-01-01' },
  finance: { annuel: 36000, mode: 'hors_charges', chargesMode: 'provisions', chargesParPeriode: 900, chargesAnnuelles: 3600, periodicite: 'trimestre', jour: 1, paiement: 'virement', depot: 9900, depotDest: 'agence', indice: 'IRL', trimestre: 2, annee: 2026, valeur: 145.17, premiere: '2027-11-01', honoraires: 10 },
}
const lot = (p: Partial<Lot> = {}, s: Partial<PropertySheet> = {}): Lot => ({ id: 'l1', buildingId: 'b1', number: '3B', floor: 3, type: '3 pièces', rooms: 3, surface: 80, ownerId: 'o1', tenantId: null, leaseId: null, rent: 3000, charges: 300, status: 'vacant', annexes: [], view: 'Mer', seed: 1, regime: 'libre', ...p, sheet: { ...full, ...s } })
const docs: Doc[] = ['plan', 'photos', 'reglement', 'ancien_bail', 'edl', 'entretien', 'amsf'].map((k, i) => ({ id: `d${i}`, name: k, kind: 'Document du bien', docType: k, lotId: 'l1', date: '2026-01-01', size: '', status: 'recu' }))
const ctx = (l: Lot, p: Partial<SheetCtx> = {}): SheetCtx => ({ lot: l, building, owner, mandate, agency, lots: [l], docs, config: DEFAULT_SECTOR_CONFIG, ...p })
const ev = (l: Lot, p: Partial<SheetCtx> = {}) => evaluateSheet(ctx(l, p))
const ids = (xs: { id: string }[]) => xs.map((x) => x.id)

console.log('Secteur et modèle de bail')
t('Secteur libre, fiche complète : 100 %, prêt pour un bail, modèle CIM 2025', () => {
  const r = ev(lot())
  assert.deepEqual(ids(r.missing), [])
  assert.equal(r.pct, 100)
  assert.equal(r.ready, true)
  assert.equal(r.gate, 'ok')
  assert.equal(r.template, 'CIM-2025')
})
t('Protégé (1.235) et libéralisé (887) : fiche prête mais « modèle non disponible » ; loi affichée selon la configuration', () => {
  for (const regime of ['protege', 'loi887'] as const) {
    const r = ev(lot({ regime }))
    assert.equal(r.ready, true)
    assert.equal(r.gate, 'no_template')
    assert.match(r.sectorDef!.law, regime === 'protege' ? /1\.235/ : /887/)
  }
})
t('Bien sans secteur (repris d’un autre logiciel) : signalé, pas de bail, aucune erreur', () => {
  const r = ev(lot({ regime: 'a_confirmer' }, {}), { building: { ...building, regime: 'a_confirmer' } })
  assert.equal(r.sector, null)
  assert.equal(r.gate, 'no_sector')
  assert.equal(r.ready, false)
  assert.ok(ids(r.leaseMissing).includes('sector'))
})
t('Le secteur pilote les champs : la référence Habitat est masquée en secteur libre, proposée en protégé', () => {
  assert.ok(!ids(ev(lot()).items).includes('habitatRef'))
  assert.ok(ids(ev(lot({ regime: 'protege' })).items).includes('habitatRef'))
})

console.log('Configuration modifiable sans code')
t('Rendre un champ obligatoire, en masquer un autre, ajouter un diagnostic : effet immédiat sur la fiche', () => {
  const cfg: SectorConfig = structuredClone(DEFAULT_SECTOR_CONFIG)
  cfg.sectors.libre.fields.pno = 'required'
  cfg.sectors.libre.fields.honoraires = 'hidden'
  cfg.diagnostics = ['Diagnostic amiante']
  const r = ev(lot({}, { pno: undefined }), { config: cfg })
  assert.ok(!ids(r.items).includes('honoraires'))
  assert.ok(ids(r.missing).includes('pno') && ids(r.missing).includes('doc:diag:Diagnostic amiante'))
  // Obligatoire mais hors bail : la fiche n'est pas complète, le bail reste possible
  assert.equal(r.ready, true)
  assert.ok(r.pct < 100)
})
t('Brancher un modèle sur le secteur protégé (configuration) : le bail devient possible', () => {
  const cfg: SectorConfig = structuredClone(DEFAULT_SECTOR_CONFIG)
  cfg.sectors.protege.template = 'CIM-2025'
  assert.equal(ev(lot({ regime: 'protege' }), { config: cfg }).gate, 'ok')
})

console.log('Cas de la fiche')
t('Avec et sans cave, avec et sans parking : « Aucune » suffit ; une cave déclarée doit avoir numéro et lot', () => {
  assert.equal(ev(lot({}, { hasCave: false, hasParking: false })).ready, true)
  const r = ev(lot({}, { hasCave: true, cave: { numero: '7', lot: '', etage: -1, bloc: '' } }))
  assert.equal(r.ready, false)
  assert.equal(r.leaseMissing[0].msg, 'Cave : numéro et lot à préciser')
  assert.equal(ev(lot({}, { hasCave: true, cave: { numero: '7', lot: '301', etage: -1, bloc: '' }, hasParking: true, parking: { numero: '31', lot: '512', etage: -2, bloc: '' } })).ready, true)
  assert.ok(ids(ev(lot({}, { hasCave: undefined })).missing).includes('cave'))
  assert.equal(ev(lot({}, { hasCave: undefined })).ready, true)
})
t('Avec et sans agence : sans agence, rien n’est demandé ; avec une fiche agence incomplète, le bail attend', () => {
  assert.equal(ev(lot({}, { agency: false }), { agency: { ...agency, rci: '' } }).ready, true)
  const r = ev(lot({}, { agency: true }), { agency: { ...agency, manager: '' } })
  assert.equal(r.ready, false)
  assert.ok(ids(r.leaseMissing).includes('agency'))
})
t('Loué vide ou meublé : les deux réponses comptent ; sans réponse, le bail attend', () => {
  assert.equal(ev(lot({}, { furnished: true })).ready, true)
  assert.equal(ev(lot({}, { furnished: false })).ready, true)
  assert.ok(ids(ev(lot({}, { furnished: undefined })).leaseMissing).includes('furnished'))
})
t('Chauffage collectif ou individuel : la chaudière n’est demandée qu’en chauffage individuel', () => {
  assert.ok(!ids(ev(lot()).items).includes('boiler'))
  const r = ev(lot(), { building: { ...building, info: { ...building.info, heating: 'individuel' } } })
  assert.ok(ids(r.missing).includes('boiler'))
  assert.equal(r.ready, true)
})
t('Charges comprises : les champs de charges disparaissent ; indexation prévue sans indice de base : bloquant', () => {
  assert.ok(!ids(ev(lot({}, { finance: { ...full.finance, mode: 'charges_comprises' } })).items).includes('charges'))
  const r = ev(lot({}, { finance: { ...full.finance, valeur: undefined } }))
  assert.ok(ids(r.leaseMissing).includes('indexation'))
  assert.equal(ev(lot({}, { finance: { ...full.finance, indice: 'aucune', valeur: undefined } })).ready, true)
})
t('Fiche incomplète : pourcentage et liste exacte de ce qui manque', () => {
  const r = ev(lot({}, { lotCopro: undefined, composition: undefined, orientation: undefined }))
  assert.deepEqual(ids(r.missing), ['lotCopro', 'composition', 'orientation'])
  assert.deepEqual(ids(r.leaseMissing), ['lotCopro', 'composition'])
  assert.equal(r.pct, Math.round(((r.items.length - 3) / r.items.length) * 100))
})
t('Cohérence : n° d’appartement et lot de copropriété uniques dans l’immeuble, montants positifs, pas de « loué » sans bail', () => {
  const a = lot()
  const b = lot({ id: 'l2' })
  const r = ev(b, { lots: [a, b] })
  assert.ok(r.leaseMissing.some((i) => i.id === 'number' && i.status === 'error'))
  assert.ok(r.leaseMissing.some((i) => i.id === 'lotCopro' && i.status === 'error'))
  assert.ok(r.leaseMissing.some((i) => i.id === 'ref' && i.status === 'error'))
  const c = lot({ id: 'l2', number: '4A' }, { lotCopro: '143', ref: 'TEST-4A' })
  assert.equal(ev(c, { lots: [a, c] }).ready, true)
  assert.ok(ids(ev(lot({ surface: -5 })).leaseMissing).includes('surface'))
  assert.ok(ids(ev(lot({}, { finance: { ...full.finance, annuel: 0 } })).leaseMissing).includes('loyer'))
  // Signalé dans la fiche, sans empêcher de reprendre le bail (c'est ce qui le résout)
  assert.ok(ev(lot({ status: 'loue' })).missing.some((i) => i.id === 'status' && i.status === 'error'))
  assert.equal(ev(lot({ status: 'loue' })).ready, true)
  assert.ok(!ids(ev(lot({ status: 'loue' }), { lease: { id: 'x' } as Lease }).missing).includes('status'))
  assert.equal(ev(lot({}, { lotCopro: '14?2' })).leaseMissing[0].msg, 'Format attendu : chiffres et lettres (ex. 142 ou 142-B)')
})
t('Local ou parking du secteur libre : pas de modèle CIM habitation proposé (ancien parcours conservé)', () => {
  assert.equal(ev(lot({}, { kind: 'local' })).gate, 'not_habitation')
})

console.log('Migration des biens existants')
t('Fiche reconstituée depuis les anciens champs, sans les modifier', () => {
  const old: Lot = { ...lot(), sheet: undefined, annexes: ['Cave n° 12', 'Parking n° 4'], details: { lotCopro: '88', composition: 'séjour, cuisine', furnished: true, block: 'B' } }
  const before = JSON.stringify(old)
  const lease = { id: 'L', rent: 2000, charges: 150, deposit: 6000, paymentDay: 5, indexation: 'annuelle', status: 'actif' } as Lease
  const s = migrateSheet(old, lease)
  assert.equal(JSON.stringify(old), before)
  assert.deepEqual([s.lotCopro, s.composition, s.furnished, s.bloc, s.hasCave, s.cave?.numero, s.hasParking, s.parking?.numero], ['88', 'séjour, cuisine', true, 'B', true, '12', true, '4'])
  assert.deepEqual([s.finance?.annuel, s.finance?.chargesAnnuelles, s.finance?.depot, s.finance?.jour], [24000, 1800, 6000, 5])
})
t('Portefeuille de démonstration : chaque bien a une fiche ; trois biens repris sans secteur sont « à compléter »', () => {
  const lots = withSheets(structuredClone(seed.lots), seed.leases)
  assert.ok(lots.every((l) => l.sheet))
  assert.deepEqual(lots.filter((l) => l.regime === 'a_confirmer').map((l) => l.id).sort(), [...WITHOUT_SECTOR].sort())
})

console.log('Composition')
t('Pièce par pièce → texte du bail', () => {
  assert.equal(compositionText([{ label: 'Entrée', n: 1 }, { label: 'Séjour', n: 1 }, { label: 'Cuisine', n: 1 }, { label: 'Chambre', n: 2 }, { label: 'Salle de bains', n: 2 }, { label: 'WC', n: 1 }]), 'entrée, séjour, cuisine, deux chambres, deux salles de bains, WC')
})

console.log(`\n${n} tests réussis`)
