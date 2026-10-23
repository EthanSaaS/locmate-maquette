/**
 * Démo : un ancien bail terminé fin septembre (Palais Mirabel 2C, loi n° 1.235), dont le dépôt de garantie reste à restituer.
 * Le départ de Cap Fleuri 4A (état des lieux de sortie signé, avec dégradations) illustre le cas avec retenues.
 */
import type { Lease, Tenant } from './types'

export const OLD_TENANT: Tenant = { id: 't-ferri', civility: 'M.', firstName: 'Paolo', lastName: 'Ferri', email: 'paolo.ferri@exemple.com', phone: '+377 6 00 00 00 41', birthDate: '1979-03-14', birthPlace: 'Gênes', nationality: 'Italienne', profession: 'Architecte', employer: 'Studio démo', insuranceExpiry: '2026-12-31', lotId: null, hue: 28, address: '12 rue de Millo, 98000 Monaco' }
export const OLD_LEASE: Lease = { id: 'l-ferri', ref: 'BP-2020-0412', lotId: 'mirabel-2C', tenantId: 't-ferri', ownerId: '', regime: 'protege', start: '2020-10-01', end: '2026-09-30', months: 72, rent: 2000, charges: 180, deposit: 4000, paymentDay: 1, indexation: 'aucune', status: 'termine' }
