/**
 * Dépôt de garantie, de l'encaissement à la restitution : retenues proposées (loyers dus, dégradations de l'état des lieux
 * de sortie, régularisation des charges), décompte envoyé au locataire, restitution déclarée puis confirmée par le relevé.
 * Délai de restitution : celui du bail (deux mois au plus dans le modèle CIM 2025) ; pour les autres régimes, à confirmer.
 */
import { addMonths } from '../domain/lease'

export interface DepositDeduction {
  id: string
  label: string
  amount: number
  source: 'loyers' | 'edl' | 'charges' | 'autre'
}
export interface DepositSettlement {
  id: string
  leaseId: string
  lotId: string
  tenantId: string
  ownerId: string
  /** Montant détenu (dépôt versé à l'entrée). */
  held: number
  departure: string
  deadline: string
  /** Délai repris du bail (CIM 2025) ou à confirmer. */
  deadlineBasis: string
  deductions: DepositDeduction[]
  status: 'brouillon' | 'envoye' | 'restitue'
  sentAt?: string
  refundedAt?: string
  history: { date: string; by: string; label: string }[]
}
export const SOURCE_LABEL: Record<DepositDeduction['source'], string> = { loyers: 'Loyers et charges dus', edl: 'Dégradation constatée à la sortie', charges: 'Régularisation des charges', autre: 'Autre retenue' }
export const STATUS_LABEL: Record<DepositSettlement['status'], { label: string; tone: 'warn' | 'brand' | 'ok' }> = {
  brouillon: { label: 'Décompte à envoyer', tone: 'warn' },
  envoye: { label: 'Décompte envoyé · à restituer', tone: 'brand' },
  restitue: { label: 'Restitué', tone: 'ok' },
}

const r2 = (n: number) => Math.round(n * 100) / 100
export const totalDeductions = (s: Pick<DepositSettlement, 'deductions'>) => r2(s.deductions.reduce((a, d) => a + (d.amount || 0), 0))
/** À restituer (positif) ou reste dû par le locataire (négatif). */
export const refundOf = (s: Pick<DepositSettlement, 'held' | 'deductions'>) => r2(s.held - totalDeductions(s))
export const loyersDeducted = (s: Pick<DepositSettlement, 'deductions'>) => r2(s.deductions.filter((d) => d.source === 'loyers').reduce((a, d) => a + (d.amount || 0), 0))

export function depositDeadline(departure: string, regime: string, hasCimContract: boolean) {
  return regime === 'libre' && hasCimContract
    ? { deadline: addMonths(departure, 2), basis: 'Deux mois au plus après la remise des clés (bail CIM 2025)' }
    : { deadline: addMonths(departure, 2), basis: 'Délai indicatif de deux mois : à confirmer selon le bail et le régime' }
}

/** Retenues proposées : à vérifier et chiffrer par l'agent, jamais appliquées sans lui. */
export function proposeDeductions(p: { unpaid: number; anomalies: { room: string; item: string }[] }): DepositDeduction[] {
  const out: DepositDeduction[] = []
  if (p.unpaid > 0.009) out.push({ id: 'loyers', label: 'Loyers et charges restant dus', amount: r2(p.unpaid), source: 'loyers' })
  p.anomalies.forEach((a, i) => out.push({ id: `edl${i}`, label: `${a.room} · ${a.item}`, amount: 0, source: 'edl' }))
  return out
}
