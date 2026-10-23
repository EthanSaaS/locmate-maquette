import type { Tone } from '../ui/kit'
import type { EcheanceStatus, LeaseStatus, LotStatus, Regime, Reversement } from '../data/types'

export const lotStatusMeta: Record<LotStatus, { label: string; tone: Tone }> = {
  loue: { label: 'Loué', tone: 'ok' },
  vacant: { label: 'Disponible', tone: 'brand' },
  preavis: { label: 'Départ annoncé', tone: 'warn' },
  travaux: { label: 'Travaux', tone: 'neutral' },
  signature: { label: 'En signature', tone: 'brand' },
  preparation: { label: 'En préparation', tone: 'warn' },
  hors_gestion: { label: 'Hors gestion', tone: 'neutral' },
  brouillon: { label: 'Brouillon', tone: 'neutral' },
  vente: { label: 'À la vente', tone: 'neutral' },
}

export const echeanceStatusMeta: Record<EcheanceStatus, { label: string; tone: Tone }> = {
  paye: { label: 'Payé', tone: 'ok' },
  partiel: { label: 'Partiel', tone: 'warn' },
  retard: { label: 'En retard', tone: 'crit' },
  a_venir: { label: 'À venir', tone: 'neutral' },
}

export const leaseStatusMeta: Record<LeaseStatus, { label: string; tone: Tone }> = {
  actif: { label: 'Actif', tone: 'ok' },
  preavis: { label: 'Préavis', tone: 'warn' },
  signature: { label: 'Signature en cours', tone: 'brand' },
  brouillon: { label: 'À valider', tone: 'warn' },
  termine: { label: 'Terminé', tone: 'neutral' },
  a_controler: { label: 'À contrôler', tone: 'warn' },
  pret_a_signer: { label: 'Prêt à signer', tone: 'brand' },
  annule: { label: 'Annulé', tone: 'neutral' },
}

export const regimeMeta: Record<Regime, { label: string; short: string }> = {
  libre: { label: 'Secteur libre', short: 'Libre' },
  protege: { label: 'Secteur protégé · loi n° 1.235', short: 'Protégé' },
  loi887: { label: 'Secteur libéralisé · loi n° 887', short: 'Libéralisé' },
  autre: { label: 'Secteur à compléter', short: 'À compléter' },
  a_confirmer: { label: 'Secteur à compléter', short: 'À compléter' },
}

export const revStatusMeta: Record<Reversement['status'], { label: string; tone: Tone }> = {
  a_verifier: { label: 'À préparer', tone: 'warn' },
  pret: { label: 'Approuvé', tone: 'brand' },
  en_cours: { label: 'Transmis à la banque', tone: 'brand' },
  vire: { label: 'Confirmé par relevé', tone: 'ok' },
  bloque: { label: 'Bloqué', tone: 'crit' },
  rejete: { label: 'Rejeté', tone: 'crit' },
  annule: { label: 'Annulé', tone: 'neutral' },
}

export const relanceLevels = [
  { level: 1, label: 'Rappel amiable', channel: 'E-mail' as const },
  { level: 2, label: 'Relance formelle', channel: 'E-mail' as const },
  { level: 3, label: 'Mise en demeure', channel: 'Courrier' as const },
]
