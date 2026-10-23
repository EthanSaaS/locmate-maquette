/**
 * Répartition d'une facture commune à l'immeuble entre les lots gérés : tantièmes, surface ou parts égales.
 * Les tantièmes viennent de la fiche du bien ; s'ils manquent, ils sont estimés d'après la surface (signalé, à compléter).
 */
import type { Lot } from '../data/types'

export type SplitMethod = 'tantiemes' | 'surface' | 'egal'
export const SPLIT_LABEL: Record<SplitMethod, string> = { tantiemes: 'Tantièmes', surface: 'Surface', egal: 'Parts égales' }
export interface SplitPart {
  lotId: string
  ownerId: string
  weight: number
  amount: number
  /** Dépense créée sur le compte du lot. */
  expenseId?: string
}
export interface InvoiceSplit {
  buildingId: string
  method: SplitMethod
  parts: SplitPart[]
}

export function weightOf(lot: Lot, method: SplitMethod): { weight: number; estimated: boolean } {
  if (method === 'egal') return { weight: 1, estimated: false }
  if (method === 'surface') return { weight: Math.max(lot.surface, 1), estimated: !lot.surface }
  const t = lot.sheet?.tantiemes
  return t && t > 0 ? { weight: t, estimated: false } : { weight: Math.max(Math.round(lot.surface), 1), estimated: true }
}

/** Montants au centime ; le dernier lot absorbe l'arrondi pour que la somme soit exacte. */
export function allocate(total: number, lots: Lot[], method: SplitMethod): (SplitPart & { estimated: boolean })[] {
  const ws = lots.map((l) => ({ l, ...weightOf(l, method) }))
  const sum = ws.reduce((a, x) => a + x.weight, 0)
  let rest = Math.round(total * 100)
  return ws.map((x, i) => {
    const cents = i === ws.length - 1 ? rest : Math.round((total * 100 * x.weight) / sum)
    rest -= cents
    return { lotId: x.l.id, ownerId: x.l.ownerId, weight: x.weight, amount: cents / 100, estimated: x.estimated }
  })
}
