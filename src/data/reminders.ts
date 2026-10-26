/**
 * Relances hors loyers, réglées dans Paramètres › Relances et automatisations (et à l'onboarding).
 * Les relances de loyer restent dans `relanceRules` (data/threads). Délais d'exemple, à valider au regard du droit monégasque.
 * `day` : jours après (positif) ou avant (négatif) l'événement de référence de la famille.
 */
export type ReminderFamily = 'appels' | 'depots' | 'assurance'
export interface ReminderRule {
  id: string
  family: ReminderFamily
  day: number
  label: string
  /** Destinataire du message. */
  to: 'proprietaire' | 'locataire' | 'agence'
  mode: 'auto' | 'validation'
  enabled: boolean
}

export const FAMILIES: Record<ReminderFamily, { title: string; ref: string; to: string }> = {
  appels: { title: 'Appels de fonds aux propriétaires', ref: 'après l’envoi de l’appel', to: 'Propriétaire' },
  depots: { title: 'Restitution des dépôts de garantie', ref: 'par rapport à la sortie du locataire', to: 'Agence et locataire' },
  assurance: { title: 'Attestations d’assurance', ref: 'par rapport à l’expiration', to: 'Locataire' },
}

export const reminderRules: ReminderRule[] = [
  { id: 'appels-1', family: 'appels', day: 10, label: 'Rappel de l’appel de fonds', to: 'proprietaire', mode: 'auto', enabled: true },
  { id: 'appels-2', family: 'appels', day: 20, label: 'Seconde relance', to: 'proprietaire', mode: 'validation', enabled: true },
  { id: 'depots-0', family: 'depots', day: 0, label: 'Préparer le décompte à la sortie', to: 'agence', mode: 'auto', enabled: true },
  { id: 'depots-1', family: 'depots', day: 45, label: 'Rappel : date limite dans 15 jours', to: 'agence', mode: 'auto', enabled: true },
  { id: 'depots-2', family: 'depots', day: 57, label: 'Dernier rappel : date limite dans 3 jours', to: 'agence', mode: 'auto', enabled: true },
  { id: 'depots-3', family: 'depots', day: 0, label: 'Locataire informé à l’envoi du décompte', to: 'locataire', mode: 'auto', enabled: true },
  { id: 'assurance-1', family: 'assurance', day: -30, label: 'Demande de la nouvelle attestation', to: 'locataire', mode: 'auto', enabled: true },
  { id: 'assurance-2', family: 'assurance', day: 0, label: 'Rappel le jour de l’expiration', to: 'locataire', mode: 'validation', enabled: true },
  { id: 'assurance-3', family: 'assurance', day: 15, label: 'Relance après expiration', to: 'locataire', mode: 'validation', enabled: true },
]

/** Libellé court d'un délai (« J+10 », « J-30 », « à la sortie »). */
export const dayLabel = (r: Pick<ReminderRule, 'family' | 'day'>) => (r.day === 0 ? (r.family === 'depots' ? 'À la sortie' : 'Jour J') : `J${r.day > 0 ? '+' : '−'}${Math.abs(r.day)}`)
