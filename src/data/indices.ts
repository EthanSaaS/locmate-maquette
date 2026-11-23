/**
 * Indices de révision des loyers, par trimestre, avec leur date de publication.
 * ⚠️ Valeurs de DÉMONSTRATION : dans le MVP, elles sont récupérées automatiquement
 * depuis la publication officielle (INSEE pour l'IRL et l'ICC) et jamais saisies à la main.
 */
import type { IndexKind } from '../domain/lease'

export interface IndexPoint {
  period: string // « T3 2025 »
  value: number
  published: string // AAAA-MM-JJ
}

const q = (y: number, t: number, value: number, published: string): IndexPoint => ({ period: `T${t} ${y}`, value, published })

export const INDEX_SERIES: Partial<Record<IndexKind, IndexPoint[]>> = {
  IRL: [q(2024, 1, 143.46, '2024-04-12'), q(2024, 2, 145.17, '2024-07-12'), q(2024, 3, 144.51, '2024-10-15'), q(2024, 4, 144.64, '2025-01-15'), q(2025, 1, 145.47, '2025-04-15'), q(2025, 2, 146.68, '2025-07-15'), q(2025, 3, 146.21, '2025-10-15'), q(2025, 4, 146.34, '2026-01-15'), q(2026, 1, 147.1, '2026-04-15'), q(2026, 2, 148.02, '2026-07-15'), q(2026, 3, 148.25, '2026-10-14')],
  ICC: [q(2024, 1, 2121, '2024-06-20'), q(2024, 2, 2141, '2024-09-20'), q(2024, 3, 2150, '2024-12-20'), q(2024, 4, 2163, '2025-03-20'), q(2025, 1, 2171, '2025-06-20'), q(2025, 2, 2182, '2025-09-19'), q(2025, 3, 2190, '2025-12-19'), q(2025, 4, 2204, '2026-03-20'), q(2026, 1, 2211, '2026-06-19'), q(2026, 2, 2225, '2026-09-18')],
}

const parse = (p: string) => {
  const m = /T(\d)\s+(\d{4})/.exec(p)
  return m ? { t: +m[1], y: +m[2] } : null
}

/**
 * Indices pour une révision, trouvés automatiquement :
 * - trimestre de référence inscrit au bail → même trimestre un an plus tard (méthode « même trimestre ») ;
 * - bail repris sans trimestre : dernier indice publié à la date de calcul, comparé au même trimestre de l'année précédente
 *   (le trimestre est alors signalé « à confirmer sur le bail »).
 */
export function autoIndices(kind: IndexKind, refPeriod: string, every: number, asOf: string) {
  const s = INDEX_SERIES[kind]
  if (!s) return null
  const years = Math.max(1, Math.round(every / 12))
  const ref0 = parse(refPeriod)
  let next: IndexPoint | undefined
  let ref: IndexPoint | undefined
  if (ref0) {
    ref = s.find((x) => x.period === refPeriod)
    next = s.find((x) => x.period === `T${ref0.t} ${ref0.y + years}`)
  } else {
    next = [...s].filter((x) => x.published <= asOf).at(-1)
    const n = next && parse(next.period)
    ref = n ? s.find((x) => x.period === `T${n.t} ${n.y - years}`) : undefined
  }
  if (!ref || !next || next.published > asOf) return null
  return { ref, next, fromBail: !!ref0 }
}
