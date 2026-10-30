/**
 * Relances automatiques : les règles de l'agence (Paramètres › Relances et automatisations) donnent, pour chaque
 * locataire en retard, la prochaine étape, sa date et son mode. En mode « automatique », LocMate l'envoie seul
 * avec ses PDF ; en mode « à valider », elle attend un clic. Rien n'est envoyé si le locataire ne doit plus rien.
 */
import { addDays, daysBetween } from '../data/seed'
import type { RelanceRule } from '../data/threads'
import type { Echeance } from '../data/types'
import { dueOf, paymentGap, r2 } from './finance'

export interface RelanceState {
  oldest: Echeance
  owed: number
  late: number
  level: number
  next: RelanceRule | null
  dueDate: string | null
  isDue: boolean
  /** L'étape serait due, mais le relevé couvrant sa date n'est pas encore importé : le locataire a peut-être payé. */
  waitingStatement: boolean
}

export function relanceState(echeances: Echeance[], tenantId: string, rules: RelanceRule[], today: string, coveredUntil?: string | null): RelanceState | null {
  // Un avis dont le paiement au mois a été accepté n'est pas relancé tant que les mois sont réglés à leur date
  // Un règlement hors rythme du bail (un mois payé sur un trimestre) attend la décision du gestionnaire : pas de relance avant
  const open = echeances.filter((e) => e.tenantId === tenantId && e.due <= today && dueOf(e) > 0 && e.arrangement?.kind !== 'mensuel_accepte' && !(paymentGap(e)?.kind === 'un_mois' && !e.arrangement)).sort((a, b) => a.due.localeCompare(b.due))
  if (!open.length) return null
  const oldest = open[0]
  const level = Math.max(0, ...open.map((e) => e.relanceLevel))
  const next = rules.filter((r) => r.enabled && r.level > level).sort((a, b) => a.level - b.level)[0] ?? null
  const dueDate = next ? addDays(oldest.due, next.day) : null
  const reached = !!dueDate && dueDate <= today
  const covered = !coveredUntil || (!!dueDate && dueDate <= coveredUntil)
  return { oldest, owed: r2(open.reduce((a, e) => a + dueOf(e), 0)), late: Math.max(0, daysBetween(oldest.due, today)), level, next, dueDate, isDue: reached && covered, waitingStatement: reached && !covered }
}
