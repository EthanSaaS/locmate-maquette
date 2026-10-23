/**
 * Migration des biens de démonstration vers la fiche du bien (au chargement, sans rien supprimer).
 * - Chaque lot reçoit une fiche reconstituée depuis ses anciens champs (`migrateSheet`).
 * - Les biens repris sans secteur (import d'un autre logiciel) passent en « Secteur à compléter ».
 * - Deux biens vacants du secteur libre ont une fiche complète, pour montrer le parcours jusqu'au bail.
 */
import { migrateSheet, type BuildingInfo, type PropertySheet } from '../domain/sheet'
import type { Building, Lease, Lot } from './types'

const ACTIVE = new Set(['actif', 'preavis', 'signature'])
/** Repris de LOCKimmo sans régime : le secteur reste à compléter. */
export const WITHOUT_SECTOR = ['terrazzani-2A', 'caroline-2B', 'moneghetti-2A']

const COMPLETE: Record<string, PropertySheet> = {
  'cap-7B': {
    kind: 'appartement', ref: 'CAP-7B', lotCopro: '142', tantiemes: 84, bloc: '', escalier: '', composition: 'entrée, séjour, cuisine, deux chambres, salle de bains, WC',
    outdoor: { kinds: ['Terrasse'], surface: 18 }, orientation: 'Sud-est, vue mer', clim: true, boiler: { present: true, info: 'Chaudière gaz à condensation (2022)' }, fireplace: false, shutters: ['Volets roulants'],
    hasCave: true, cave: { numero: '7', lot: '301', etage: -1, bloc: '' }, hasParking: true, parking: { numero: '31', lot: '512', etage: -2, bloc: '' }, others: [],
    etat: 'bon', furnished: false, appliances: { present: true, list: ['Réfrigérateur', 'Lave-vaisselle', 'Four', 'Plaques de cuisson', 'Hotte'], etat: 'bon' }, sanitary: ['Baignoire', 'Lavabo', 'WC suspendu'], keys: { keys: 3, badges: 2 },
    agency: true, mandateType: 'gestion_complete', pno: { insurer: 'Assureur démo', policy: 'PNO-2026-0142', expiry: '2027-03-31' },
    finance: { annuel: 126000, mode: 'hors_charges', chargesMode: 'provisions', chargesParPeriode: 1260, chargesAnnuelles: 5040, periodicite: 'trimestre', jour: 1, paiement: 'virement', depot: 32760, depotDest: 'agence', indice: 'IRL', trimestre: 2, annee: 2026, valeur: 145.17, premiere: '2027-11-01', honoraires: 10 },
  },
  'helios-8A': {
    kind: 'appartement', ref: 'HELI-8A', lotCopro: '208', tantiemes: 112, bloc: 'A', escalier: '', composition: 'entrée, séjour, cuisine, trois chambres, deux salles de bains, WC',
    outdoor: { kinds: ['Balcon'], surface: 9 }, orientation: 'Ouest, vue ville', clim: true, fireplace: false, shutters: ['Persiennes'],
    hasCave: true, cave: { numero: '4', lot: '410', etage: -1, bloc: 'A' }, hasParking: true, parking: { numero: '4', lot: '604', etage: -2, bloc: 'A' }, others: [],
    etat: 'neuf', furnished: false, appliances: { present: true, list: ['Réfrigérateur', 'Lave-linge', 'Four'], etat: 'parfait' }, sanitary: ['Douche à l’italienne', 'Baignoire', 'Deux lavabos'], keys: { keys: 4, badges: 2 },
    agency: true, mandateType: 'gestion_complete',
    finance: { annuel: 133800, mode: 'hors_charges', chargesMode: 'provisions', chargesParPeriode: 1770, chargesAnnuelles: 7080, periodicite: 'trimestre', jour: 1, paiement: 'virement', depot: 35220, depotDest: 'agence', indice: 'IRL', trimestre: 2, annee: 2026, valeur: 145.17, premiere: '2027-11-01', honoraires: 10 },
  },
}
const BUILDING_INFO: Record<string, BuildingInfo> = {
  'b-cap': { concierge: true, elevator: true, heating: 'individuel', syndicContact: 'syndic-b@exemple.mc · +377 93 00 00 02', rules: true },
  'b-helios': { concierge: true, elevator: true, heating: 'collectif', syndicContact: 'syndic-a@exemple.mc · +377 93 00 00 01', rules: true },
}

export function withBuildingInfo(buildings: Building[]) {
  return buildings.map((b) => (BUILDING_INFO[b.id] ? { ...b, info: BUILDING_INFO[b.id] } : b))
}

export function withSheets(lots: Lot[], leases: Lease[]): Lot[] {
  return lots.map((l) => {
    const lease = leases.find((x) => x.id === l.leaseId && ACTIVE.has(x.status))
    const sheet = COMPLETE[l.id] ? { ...migrateSheet(l, lease), ...COMPLETE[l.id] } : migrateSheet(l, lease)
    return { ...l, sheet, ...(WITHOUT_SECTOR.includes(l.id) ? { regime: 'a_confirmer' as const } : {}) }
  })
}
