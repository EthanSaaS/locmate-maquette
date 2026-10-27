/**
 * Rendez-vous saisis par l'agence (visites, états des lieux, rendez-vous propriétaires…).
 * Le reste du planning (interventions, tâches, échéances de bail, dates limites) est calculé
 * à partir des données existantes : rien n'est saisi deux fois.
 */
export type AppointmentType = 'visite' | 'edl' | 'rdv' | 'autre'
export interface Appointment {
  id: string
  type: AppointmentType
  title: string
  date: string
  start: string
  end: string
  assigneeId: string
  lotId?: string
  /** Personne rencontrée (prospect, propriétaire, entreprise…), en texte libre. */
  withName?: string
  /** Locataire concerné : le rendez-vous apparaît dans son application. */
  tenantId?: string
  notes?: string
  checklist: { label: string; done: boolean }[]
  status: 'prevu' | 'fait' | 'annule'
  /** Le locataire a confirmé sa présence depuis son application. */
  tenantConfirmed?: boolean
  log: { date: string; label: string }[]
}

export const APPOINTMENT_TYPE: Record<AppointmentType, string> = { visite: 'Visite d’un bien', edl: 'État des lieux', rdv: 'Rendez-vous', autre: 'Autre' }

/** Liste « à faire sur place » proposée selon le type (modifiable dans la fiche du rendez-vous). */
export const DEFAULT_CHECKLIST: Record<AppointmentType, string[]> = {
  edl: ['Confirmer l’heure avec le locataire', 'Imprimer l’état des lieux d’entrée', 'Relever les compteurs', 'Récupérer clés et badges', 'Faire signer'],
  visite: ['Vérifier l’accès au logement', 'Préparer la fiche du bien', 'Noter les retours du visiteur'],
  rdv: ['Préparer les documents', 'Envoyer un compte rendu'],
  autre: [],
}

export const DEFAULT_DURATION: Record<AppointmentType, number> = { edl: 75, visite: 45, rdv: 60, autre: 60 }

const ck = (t: AppointmentType, done = 0) => DEFAULT_CHECKLIST[t].map((label, i) => ({ label, done: i < done }))

export const initialAppointments: Appointment[] = [
  { id: 'ap1', type: 'edl', title: 'État des lieux de sortie', date: '2026-10-15', start: '10:00', end: '11:15', assigneeId: 'u1', lotId: 'cap-4A', tenantId: 't7', withName: 'Sebastian Greco', notes: 'Départ annoncé. Le locataire signale une rayure sur le parquet du séjour. Récupérer les clés et les badges, relever eau et électricité.', checklist: ck('edl', 2), status: 'prevu', tenantConfirmed: true, log: [{ date: '2026-10-13', label: 'Rendez-vous créé par Hugo Fabre' }, { date: '2026-10-13', label: 'Le locataire a confirmé dans son application' }] },
  { id: 'ap2', type: 'rdv', title: 'Rendez-vous propriétaire · bilan annuel', date: '2026-10-14', start: '10:00', end: '11:00', assigneeId: 'u4', withName: 'SCI Belvédère 17', notes: '', checklist: ck('rdv'), status: 'fait', log: [{ date: '2026-10-08', label: 'Rendez-vous créé' }] },
  { id: 'ap3', type: 'visite', title: 'Visite du lot 1A', date: '2026-10-16', start: '11:30', end: '12:15', assigneeId: 'u2', withName: 'Prospect · Palais Mirabel', notes: 'Hérite de l’appartement, ne connaît pas la gestion locative.', checklist: ck('visite'), status: 'prevu', log: [{ date: '2026-10-11', label: 'Rendez-vous créé depuis Growth' }] },
  { id: 'ap5', type: 'visite', title: 'Visite du lot 1A', date: '2026-10-15', start: '11:30', end: '12:15', assigneeId: 'u2', lotId: 'mirabel-1A', withName: 'Prospect · Palais Mirabel', notes: 'Deuxième visite, avec le conjoint.', checklist: ck('visite'), status: 'prevu', log: [{ date: '2026-10-12', label: 'Rendez-vous créé' }] },
  { id: 'ap6', type: 'edl', title: 'État des lieux d’entrée', date: '2026-10-15', start: '14:30', end: '15:45', assigneeId: 'u2', lotId: 'port-7A', withName: 'Nouveau locataire', notes: '', checklist: ck('edl'), status: 'prevu', log: [{ date: '2026-10-10', label: 'Rendez-vous créé' }] },
  { id: 'ap7', type: 'rdv', title: 'Appel SCI Belvédère 17 · bilan annuel', date: '2026-10-15', start: '17:00', end: '17:45', assigneeId: 'u1', withName: 'SCI Belvédère 17', notes: '', checklist: ck('rdv'), status: 'prevu', log: [{ date: '2026-10-13', label: 'Rendez-vous créé' }] },
  { id: 'ap8', type: 'rdv', title: 'Rendez-vous propriétaire · nouveau mandat', date: '2026-10-15', start: '15:00', end: '16:00', assigneeId: 'u4', withName: 'Prospect · Les Terrasses', notes: '', checklist: ck('rdv'), status: 'prevu', log: [{ date: '2026-10-13', label: 'Rendez-vous créé' }] },
  { id: 'ap4', type: 'rdv', title: 'Rendez-vous SCI Les Oliviers', date: '2026-10-21', start: '10:00', end: '11:00', assigneeId: 'u1', withName: 'SCI Les Oliviers · gérant', notes: 'Négocie le taux (souhaite 6 %).', checklist: ck('rdv'), status: 'prevu', log: [{ date: '2026-10-12', label: 'Rendez-vous créé' }] },
]
