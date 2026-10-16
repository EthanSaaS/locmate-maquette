/** Comptes utilisateurs de l'agence et droits d'accès par rôle. */

export type Role = 'admin' | 'gestionnaire' | 'comptable'
export type Perm = 'argent' | 'gestion' | 'messages' | 'equipe'

export const ROLES: Record<Role, { label: string; short: string; description: string; perms: Record<Perm, boolean> }> = {
  admin: {
    label: 'Associé · administrateur',
    short: 'Administrateur',
    description: 'Voit et fait tout : biens, argent, messages, équipe et abonnement.',
    perms: { argent: true, gestion: true, messages: true, equipe: true },
  },
  gestionnaire: {
    label: 'Gestionnaire',
    short: 'Gestionnaire',
    description: 'Biens, baux, interventions, relocation et échanges. N’a pas accès à l’onglet Argent.',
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
  gestion: 'Biens, baux, interventions',
  messages: 'Messages propriétaires et locataires',
  argent: 'Argent : encaissements, reversements, comptabilité',
  equipe: 'Équipe, abonnement et paramètres',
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
  bank: string
  mandantIban: string
  guarantee: string
  plan: 'essentiel' | 'agence'
}

export const PLANS = {
  essentiel: { label: 'Essentiel', price: 600, lots: 'jusqu’à 150 lots', features: ['Carte et suivi des biens', 'Baux monégasques et formalités', 'Encaissements par import de relevés', 'Relevés propriétaires', '3 utilisateurs'] },
  agence: { label: 'Agence', price: 1000, lots: 'lots illimités', features: ['Tout Essentiel', 'Espaces propriétaire et locataire en ligne', 'Application mobile agence', 'Comptabilité mandant complète', 'Utilisateurs illimités, rôles et droits'] },
} as const
