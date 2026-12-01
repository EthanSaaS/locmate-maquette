import { ed } from '../lib/edition'
import type { PlanId } from '../lib/access'
/** Comptes utilisateurs de l'agence et droits d'accès par rôle. */

export type Role = 'admin' | 'gestionnaire' | 'comptable'
export type Perm = 'argent' | 'gestion' | 'messages' | 'equipe'

export const ROLES: Record<Role, { label: string; short: string; description: string; perms: Record<Perm, boolean> }> = {
  admin: {
    label: 'Associé · administrateur',
    short: 'Administrateur',
    description: ed('Voit et fait tout : biens, finances, messages, équipe et abonnement.', 'Voit et fait tout : biens, finances, messages et équipe.'),
    perms: { argent: true, gestion: true, messages: true, equipe: true },
  },
  gestionnaire: {
    label: 'Gestionnaire',
    short: 'Gestionnaire',
    description: ed('Biens, baux, interventions et échanges. N’a pas accès à l’onglet Finances.', 'Biens, baux et échanges. N’a pas accès à l’onglet Finances.'),
    perms: { argent: false, gestion: true, messages: true, equipe: false },
  },
  comptable: {
    label: 'Comptable',
    short: 'Comptable',
    description: 'Encaissements, relevés, reversements et comptabilité. Consulte les biens sans les modifier.',
    perms: { argent: true, gestion: false, messages: false, equipe: false },
  },
}

export const PERM_LABELS: Record<Perm, string> = {
  gestion: ed('Biens, baux, interventions', 'Biens et baux'),
  messages: 'Messages propriétaires et locataires',
  argent: 'Finances : encaissements, reversements, comptabilité',
  equipe: ed('Équipe, abonnement et paramètres', 'Équipe et paramètres'),
}

export interface Member {
  id: string
  name: string
  email: string
  role: Role
  hue: number
  status: 'actif' | 'invite'
}

export const initialTeam: Member[] = [
  { id: 'u1', name: 'Camille Rinaldi', email: 'camille.rinaldi@maison-albane.mc', role: 'admin', hue: 188, status: 'actif' },
  { id: 'u4', name: 'Marc-Olivier Blanchi', email: 'mo.blanchi@maison-albane.mc', role: 'admin', hue: 250, status: 'actif' },
  { id: 'u2', name: 'Hugo Fabre', email: 'hugo.fabre@maison-albane.mc', role: 'gestionnaire', hue: 28, status: 'actif' },
  { id: 'u3', name: 'Léa Moreau', email: 'lea.moreau@maison-albane.mc', role: 'comptable', hue: 300, status: 'actif' },
]

export interface AgencyProfile {
  name: string
  legal: string
  form: string
  address: string
  phone: string
  email: string
  carte: string
  rci: string
  /** Gérant en exercice, cité dans les baux (« elle même représentée par son gérant en exercice »). */
  manager?: string
  bank: string
  mandantIban: string
  guarantee: string
  plan: PlanId
  /** Taille de portefeuille déclarée à la souscription (sert au calcul du tarif). */
  lots?: number
  /** Logo de l'agence (fichier importé, format LOGO_SPEC) : en haut à gauche de tous les PDF, au-dessus du titre des baux. */
  logo?: string
  /** Logo de la Chambre Immobilière Monégasque, importé par l'agence membre : affiché sur les baux à côté du sien. */
  chamberLogo?: string
}
