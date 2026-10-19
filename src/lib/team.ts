/**
 * Responsabilités opérationnelles (qui s'occupe de quoi). À ne pas confondre avec les droits d'accès,
 * qui restent définis par le rôle et l'offre.
 * Règle simple et déterministe : logement attribué en propre → sinon gestionnaire de l'immeuble ;
 * pendant une absence déclarée, le remplaçant reçoit les nouvelles demandes.
 */
export interface Absence {
  id: string
  memberId: string
  from: string
  to: string
  replacementId: string
}
export interface TeamState {
  lots: { id: string; buildingId: string }[]
  buildingManager: Record<string, string>
  buildingBackup: Record<string, string>
  lotManager: Record<string, string>
  absences: Absence[]
}

export const principalOf = (s: TeamState, lotId: string) => {
  const lot = s.lots.find((l) => l.id === lotId)
  return s.lotManager[lotId] ?? (lot ? s.buildingManager[lot.buildingId] : undefined) ?? ''
}
export const absenceOf = (s: TeamState, memberId: string, date: string) => s.absences.find((a) => a.memberId === memberId && a.from <= date && date <= a.to)

/** Personne qui doit traiter une nouvelle demande sur ce logement à cette date. */
export function responsibleFor(s: TeamState, lotId: string, date: string): { memberId: string; replacing?: string } {
  const p = principalOf(s, lotId)
  const abs = p ? absenceOf(s, p, date) : undefined
  if (abs) return { memberId: abs.replacementId, replacing: p }
  if (!p) {
    const lot = s.lots.find((l) => l.id === lotId)
    const backup = lot ? s.buildingBackup[lot.buildingId] : undefined
    return { memberId: backup ?? '' }
  }
  return { memberId: p }
}
