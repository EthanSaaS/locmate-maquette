import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState } from 'react'
import type { Building, Quartier } from '../data/types'
import { cn } from './kit'

/**
 * Plan stylisé et fidèle de la Principauté (viewBox 1600 × 900) :
 * côte, Fontvieille, Rocher, port Hercule, Portier, Larvotto, frontière,
 * grands axes, jardins et tissu urbain. Aucune tuile cartographique.
 *
 * Trois niveaux : vue d'ensemble (regroupement par quartier) → quartier
 * (un repère par immeuble) → immeuble. Lisible quel que soit le nombre de biens.
 */

export interface Marker {
  value: string
  tone: 'brand' | 'ok' | 'warn' | 'crit' | 'neutral'
  pulse?: boolean
}
const toneColor = { brand: '#1f6bff', ok: '#12a067', warn: '#f59e0b', crit: '#ef4444', neutral: '#94a3b8' }

// Zones des quartiers : centre et étendue où se placent les immeubles
export const ZONES: Record<Quartier, { x: number; y: number; rx: number; ry: number }> = {
  Fontvieille: { x: 338, y: 722, rx: 80, ry: 32 },
  'Monaco-Ville': { x: 600, y: 700, rx: 60, ry: 14 },
  'Jardin Exotique': { x: 300, y: 560, rx: 95, ry: 40 },
  Moneghetti: { x: 520, y: 510, rx: 85, ry: 42 },
  'La Condamine': { x: 780, y: 535, rx: 95, ry: 30 },
  'Monte-Carlo': { x: 990, y: 455, rx: 130, ry: 55 },
  Larvotto: { x: 1265, y: 405, rx: 105, ry: 22 },
  'Saint-Roman': { x: 1390, y: 300, rx: 85, ry: 38 },
}

// Côte principale (mer au sud-est) et frontière avec la France
const COAST: [number, number][] = [
  [-900, 560], [-400, 590], [0, 610], [90, 618], [180, 628], [225, 640], [232, 668], [238, 760], [300, 778], [430, 772], [448, 730], [452, 690], [470, 700], [500, 722], [560, 742], [630, 745], [682, 728], [708, 700], [712, 668], [700, 640], [690, 625], [700, 604], [740, 590], [800, 584], [856, 588], [890, 580], [930, 566], [960, 560], [985, 548], [1010, 552], [1040, 530], [1075, 538], [1110, 548], [1122, 562], [1160, 566], [1190, 538], [1188, 500], [1200, 462], [1250, 442], [1300, 428], [1360, 400], [1420, 372], [1480, 346], [1540, 322], [1600, 300], [2000, 160], [2600, 0],
]
const BORDER: [number, number][] = [
  [-900, 470], [-400, 475], [0, 480], [140, 455], [230, 470], [300, 440], [390, 420], [470, 430], [560, 405], [650, 410], [740, 390], [820, 372], [900, 365], [990, 332], [1080, 312], [1170, 282], [1260, 246], [1360, 222], [1460, 200], [1560, 172], [1600, 162], [2000, 60], [2600, -100],
]
// Limites de la Principauté (de Cap-d’Ail à Roquebrune)
const MB = BORDER.filter((p) => p[0] >= 0 && p[0] <= 1600)
const MC = COAST.filter((p) => p[0] >= 0 && p[0] <= 1600)
const line = (pts: [number, number][]) => pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${p[1]}`).join(' ')
const interp = (pts: [number, number][], x: number) => {
  for (let i = 1; i < pts.length; i++)
    if (x <= pts[i][0]) {
      const [x0, y0] = pts[i - 1]
      const [x1, y1] = pts[i]
      return y0 + ((x - x0) / (x1 - x0 || 1)) * (y1 - y0)
    }
  return pts[pts.length - 1][1]
}

function rng(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Positionne les immeubles dans leur quartier sans chevauchement (déterministe). */
export function usePositions(buildings: Building[]) {
  return useMemo(() => {
    const pos: Record<string, { x: number; y: number }> = {}
    const byQ = new Map<Quartier, Building[]>()
    buildings.forEach((b) => byQ.set(b.quartier, [...(byQ.get(b.quartier) ?? []), b]))
    byQ.forEach((list, q) => {
      const z = ZONES[q]
      const r = rng(z.x * 7 + Math.round(z.y))
      const placed: { x: number; y: number }[] = []
      list.forEach((b) => {
        let best = { x: z.x, y: z.y }
        for (let tries = 0; tries < 400; tries++) {
          const a = r() * Math.PI * 2
          const d = Math.sqrt(r())
          const c = { x: z.x + Math.cos(a) * z.rx * d, y: z.y + Math.sin(a) * z.ry * d }
          if (placed.every((p) => Math.hypot(p.x - c.x, (p.y - c.y) * 1.4) > 34)) {
            best = c
            break
          }
        }
        placed.push(best)
        pos[b.id] = best
      })
    })
    return pos
  }, [buildings])
}

export function MonacoMap({
  buildings,
  lotCount,
  quartier,
  selected,
  onQuartier,
  onSelect,
  marker,
  quartierStat,
}: {
  buildings: Building[]
  lotCount: (b: Building) => number
  quartier: Quartier | null
  selected: string | null
  onQuartier: (q: Quartier | null) => void
  onSelect: (id: string | null) => void
  marker: (b: Building) => Marker | null
  quartierStat: (q: Quartier) => Marker | null
}) {
  const pos = usePositions(buildings)
  const [hover, setHover] = useState<string | null>(null)
  const sel = selected ? pos[selected] : null
  const z = quartier ? ZONES[quartier] : null
  // Cadrage animé selon le niveau
  // (cadrages calculés pour laisser la place aux panneaux latéraux)
  let vb = { x: -410, y: -80, w: 1970, h: 1220 }
  if (z) vb = { x: z.x - 780 * 0.6, y: z.y - 250, w: 780, h: 488 }
  if (sel) vb = { x: sel.x - 640 * 0.47, y: sel.y - 210, w: 640, h: 400 }

  const fabric = useMemo(() => {
    const r = rng(1947)
    const out: { x: number; y: number; w: number; h: number; o: number; a: number }[] = []
    for (let x = 20; x < 1590; x += 17) {
      for (let y = 170; y < 780; y += 15) {
        const jx = x + (r() - 0.5) * 8
        const jy = y + (r() - 0.5) * 6
        const top = interp(BORDER, jx) + 14
        const bottom = interp(COAST, jx) - 8
        const inPort = jx > 700 && jx < 885 && jy > 585
        const onFont = jx > 245 && jx < 440 && jy > 672 && jy < 765 && !(jx > 296 && jx < 376 && jy > 696 && jy < 752)
        const onRock = jx > 500 && jx < 690 && jy > 690 && jy < 720
        if (((jy > top && jy < bottom && !inPort) || onFont || onRock) && r() > 0.32) out.push({ x: jx, y: jy, w: 7 + r() * 7, h: 5 + r() * 5, o: 0.5 + r() * 0.5, a: jx < 700 ? -8 : -20 })
      }
    }
    return out
  }, [])

  const quartiers = useMemo(() => [...new Set(buildings.map((b) => b.quartier))] as Quartier[], [buildings])

  return (
    <motion.svg
      viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
      animate={{ viewBox: `${vb.x} ${vb.y} ${vb.w} ${vb.h}` }}
      transition={{ type: 'spring', stiffness: 55, damping: 17 }}
      preserveAspectRatio="xMidYMid meet"
      className="absolute inset-0 h-full w-full select-none"
      onClick={() => (selected ? onSelect(null) : quartier ? onQuartier(null) : null)}
    >
      <defs>
        <linearGradient id="sea" x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0" stopColor="#4aa8ff" />
          <stop offset="0.5" stopColor="#1f6bff" />
          <stop offset="1" stopColor="#0a3fd0" />
        </linearGradient>
        <linearGradient id="landg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#f2f6ff" />
        </linearGradient>
        <linearGradient id="relief" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c9d8f4" stopOpacity="0.75" />
          <stop offset="0.45" stopColor="#e4ecfa" stopOpacity="0.25" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="pin" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5b9bff" />
          <stop offset="1" stopColor="#0a3fd0" />
        </linearGradient>
        <filter id="coastShadow" x="-10%" y="-10%" width="120%" height="130%">
          <feDropShadow dx="0" dy="10" stdDeviation="14" floodColor="#0a3fd0" floodOpacity="0.28" />
        </filter>
        <filter id="pinShadow" x="-50%" y="-50%" width="200%" height="200%">
          <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#0a3fd0" floodOpacity="0.35" />
        </filter>
      </defs>

      {/* Mer et houle */}
      <rect x="-800" y="-400" width="3200" height="1800" fill="url(#sea)" />
      {Array.from({ length: 12 }).map((_, i) => (
        <motion.path key={i} d={`M-200 ${640 + i * 26} C 300 ${610 + i * 26} 800 ${700 + i * 22} 1800 ${520 + i * 30}`} stroke="#fff" strokeOpacity="0.08" strokeWidth="1.2" fill="none" animate={{ x: [0, 40, 0] }} transition={{ duration: 10 + i, repeat: Infinity, ease: 'easeInOut' }} />
      ))}

      {/* Haut-fonds : eau plus claire le long de la côte */}
      {[56, 40, 26, 14].map((w, i) => (
        <path key={w} d={line(COAST)} fill="none" stroke="#a9dcff" strokeWidth={w} strokeOpacity={0.12 + i * 0.06} strokeLinejoin="round" />
      ))}

      {/* France (au-delà de la frontière) puis la Principauté */}
      <path d={`${line(COAST)} L2600 -600 L-900 -600 Z`} fill="#e7edf8" />
      <path d={`${line(MB)} ${MC.slice().reverse().map((p) => `L${p[0]} ${p[1]}`).join(' ')} Z`} fill="url(#landg)" />
      <path d={`${line(MB)} ${MC.slice().reverse().map((p) => `L${p[0]} ${p[1]}`).join(' ')} Z`} fill="url(#relief)" />
      <path d={`M0 610 ${MB.map((p) => `L${p[0]} ${p[1]}`).join(' ')} L1600 300`} fill="none" stroke="#9db7e8" strokeWidth="1.4" strokeDasharray="6 6" />
      <text x="140" y="410" fontSize="13" fontWeight="700" letterSpacing="5" fill="#b4c3de">
        FRANCE · CAP-D’AIL
      </text>
      <text x="960" y="270" fontSize="13" fontWeight="700" letterSpacing="5" fill="#b4c3de">
        FRANCE · BEAUSOLEIL
      </text>

      {/* Jardins */}
      {[
        [255, 545, 46, 18],
        [405, 748, 22, 10],
        [664, 712, 20, 8],
        [960, 535, 22, 10],
        [1172, 478, 18, 8],
        [560, 470, 18, 9],
      ].map(([x, y, rx, ry], i) => (
        <ellipse key={i} cx={x} cy={y} rx={rx} ry={ry} fill="#cdeedd" opacity="0.8" />
      ))}

      {/* Tissu urbain */}
      <g fill="#dfe7f6">
        {fabric.map((f, i) => (
          <rect key={i} x={f.x} y={f.y} width={f.w} height={f.h} rx="1.5" opacity={f.o} transform={`rotate(${f.a} ${f.x + f.w / 2} ${f.y + f.h / 2})`} />
        ))}
      </g>

      {/* Ports : Fontvieille et Hercule (bassins et digues) */}
      <path d="M300 700 L372 700 L378 748 L306 752 Z" fill="#7fb8ff" opacity="0.75" />
      <path d="M702 604 L860 590 L890 622 L870 664 L760 690 L712 660 Z" fill="#5fa4ff" opacity="0.9" />
      <path d="M890 584 L896 630 L830 684" stroke="#ffffff" strokeWidth="6" fill="none" strokeLinecap="round" />
      <path d="M705 662 L770 692" stroke="#ffffff" strokeWidth="5" fill="none" strokeLinecap="round" />
      {/* Plages du Larvotto */}
      <path d="M1160 494 C 1200 466 1250 448 1300 436" stroke="#ffe7c7" strokeWidth="5" fill="none" strokeLinecap="round" />

      {/* Grands axes : routes blanches liserées, avec leur nom */}
      <defs>
        <path id="rd1" d="M120 600 C 220 570 300 545 390 525 C 470 505 520 480 600 465" />
        <path id="rd2" d="M380 590 C 480 580 600 572 700 566 C 760 562 820 556 880 548" />
        <path id="rd3" d="M720 520 C 820 495 900 470 1000 440 C 1080 415 1150 395 1240 370 C 1320 345 1420 310 1560 270" />
        <path id="rd4" d="M980 540 C 1060 515 1150 490 1240 455 C 1340 420 1460 370 1590 318" />
      </defs>
      <g fill="none" strokeLinecap="round">
        {['rd1', 'rd2', 'rd3', 'rd4'].map((r) => (
          <use key={r + 'b'} href={`#${r}`} stroke="#c3d3ef" strokeWidth={r === 'rd3' ? 7.5 : 6.5} />
        ))}
        {['rd1', 'rd2', 'rd3', 'rd4'].map((r) => (
          <use key={r} href={`#${r}`} stroke="#ffffff" strokeWidth={r === 'rd3' ? 5.5 : 4.5} />
        ))}
        <path d="M705 598 L 870 586" stroke="#ffffff" strokeWidth="3.5" />
      </g>
      <g fontSize="6.5" fontWeight="600" fill="#8aa0c8" letterSpacing="0.6" opacity={quartier ? 1 : 0}>
        <text dy="-4.5"><textPath href="#rd3" startOffset="22%">Boulevard des Moulins</textPath></text>
        <text dy="-4"><textPath href="#rd4" startOffset="35%">Avenue Princesse Grace</textPath></text>
        <text dy="-4"><textPath href="#rd2" startOffset="58%">Boulevard Albert-Ier</textPath></text>
        <text dy="-4"><textPath href="#rd1" startOffset="35%">Boulevard Rainier-III</textPath></text>
      </g>

      {/* Relief : collines du Mont Agel, en courbes douces */}
      <g fill="none" stroke="#c6d6f3" strokeLinecap="round">
        {[0, 1, 2, 3].map((i) => (
          <path key={i} d={`M-100 ${430 - i * 34} C 200 ${390 - i * 30} 420 ${400 - i * 34} 700 ${360 - i * 32} C 980 ${320 - i * 30} 1200 ${270 - i * 30} 1700 ${170 - i * 30}`} strokeWidth="1.2" opacity={0.8 - i * 0.15} />
        ))}
      </g>

      {/* Bateaux dans les ports */}
      {[
        [728, 618, 0], [752, 630, 1], [780, 612, 0], [806, 640, 1], [835, 622, 0], [770, 655, 1], [812, 668, 0], [740, 648, 1],
        [318, 714, 0], [338, 728, 1], [356, 712, 0], [330, 740, 1],
      ].map(([x, y, k], i) => (
        <motion.g key={i} animate={{ y: [0, -1.2, 0] }} transition={{ duration: 3 + (i % 4), repeat: Infinity, ease: 'easeInOut' }}>
          <path d={`M${x - 7} ${y} L${x + 7} ${y} L${x + 4} ${y + 3} L${x - 4} ${y + 3} Z`} fill="#ffffff" />
          {k === 1 && <path d={`M${x} ${y - 9} L${x} ${y} L${x + 5} ${y - 1} Z`} fill="#ffffff" opacity="0.9" />}
        </motion.g>
      ))}

      {/* Repères emblématiques */}
      {(
        [
          ['Casino', 1010, 520],
          ['Palais princier', 560, 708],
          ['Port Hercule', 790, 650],
          ['Stade Louis-II', 300, 690],
          ['Jardin Exotique', 255, 538],
          ['Mareterra', 1150, 548],
          ['Grimaldi Forum', 1100, 530],
        ] as const
      ).map(([t, x, y]) => (
        <g key={t} opacity={quartier ? 0.55 : 0.9}>
          <circle cx={x} cy={y} r="3" fill="#ffffff" stroke="#8ea7d4" strokeWidth="1.2" />
          <text x={x + 7} y={y + 3.5} fontSize="9" fontWeight="600" fill="#7d93bd" fontStyle="italic">
            {t}
          </text>
        </g>
      ))}

      {/* Noms des quartiers */}
      {(Object.keys(ZONES) as Quartier[]).map((q) => (
        <text key={q} x={ZONES[q].x} y={ZONES[q].y + ZONES[q].ry + (quartier ? 18 : 30)} textAnchor="middle" fontSize={quartier ? 8 : 11} fontWeight="700" letterSpacing="2.6" fill="#8ea7d4" opacity={quartier && quartier !== q ? 0.35 : 0.9}>
          {q.toUpperCase()}
        </text>
      ))}
      <text x="1050" y="770" fontSize="16" fontWeight="600" letterSpacing="9" fill="#fff" opacity="0.45">
        MER MÉDITERRANÉE
      </text>

      {/* Vue d'ensemble : un repère par quartier */}
      <AnimatePresence>
        {!quartier &&
          quartiers.map((q, i) => {
            const zq = ZONES[q]
            const n = buildings.filter((b) => b.quartier === q).reduce((a, b) => a + lotCount(b), 0)
            const st = quartierStat(q)
            return (
              <motion.g key={q} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ delay: 0.15 + i * 0.06 }} style={{ cursor: 'pointer' }} onClick={(e) => (e.stopPropagation(), onQuartier(q))}>
                {buildings
                  .filter((b) => b.quartier === q)
                  .map((b) => (
                    <circle key={b.id} cx={pos[b.id].x} cy={pos[b.id].y} r="3.4" fill="#1f6bff" opacity="0.5" />
                  ))}
                {st?.pulse && <motion.circle cx={zq.x} cy={zq.y} r="24" fill="none" stroke={toneColor[st.tone]} strokeWidth="2" initial={{ scale: 0.7, opacity: 0.8 }} animate={{ scale: 1.7, opacity: 0 }} transition={{ duration: 2.2, repeat: Infinity }} />}
                <foreignObject x={zq.x - 150} y={zq.y - 30} width="300" height="60" style={{ overflow: 'visible' }}>
                  <div className="flex justify-center">
                     <div className="flex items-center gap-3 rounded-full bg-white/95 py-2 pr-3 pl-2 whitespace-nowrap shadow-[0_12px_30px_-10px_rgba(10,63,208,0.55)] ring-1 ring-white transition-transform hover:scale-105">
                      <span className="flex h-10 min-w-10 items-center justify-center rounded-full bg-gradient-to-br from-[#5b9bff] to-[#0a3fd0] px-2.5 text-[16px] font-bold text-white">{n}</span>
                      <span className="text-[16px] font-bold text-[#0b1530]">{q}</span>
                      {st && (
                        <span className="rounded-full px-2.5 py-0.5 text-[14px] font-bold" style={{ background: `${toneColor[st.tone]}1a`, color: toneColor[st.tone] }}>
                          {st.value}
                        </span>
                      )}
                    </div>
                  </div>
                </foreignObject>
              </motion.g>
            )
          })}
      </AnimatePresence>

      {/* Quartier : un repère par immeuble */}
      {quartier &&
        buildings
          .filter((b) => b.quartier === quartier)
          .map((b, i) => {
            const p = pos[b.id]
            const mk = marker(b)
            const n = lotCount(b)
            const active = selected === b.id
            const show = active || hover === b.id
            const w = b.name.length * 4.9 + 16
            return (
              <motion.g key={b.id} initial={{ opacity: 0 }} animate={{ opacity: selected && !active ? 0.45 : 1 }} transition={{ delay: i * 0.04 }} style={{ cursor: 'pointer' }} onMouseEnter={() => setHover(b.id)} onMouseLeave={() => setHover(null)} onClick={(e) => (e.stopPropagation(), onSelect(b.id))}>
                {mk?.pulse && <motion.ellipse cx={p.x} cy={p.y} rx="16" ry="6" fill="none" stroke={toneColor[mk.tone]} strokeWidth="1.6" initial={{ scale: 0.8, opacity: 0.9 }} animate={{ scale: 2, opacity: 0 }} transition={{ duration: 2, repeat: Infinity }} />}
                <ellipse cx={p.x} cy={p.y + 1} rx="14" ry="4.5" fill="#0a3fd0" opacity="0.18" />
                {(() => {
                  const h = Math.min(46, 16 + n * 5)
                  const w = 18
                  const d = 9
                  return (
                    <motion.g whileHover={{ y: -3 }}>
                      <polygon points={`${p.x - w / 2},${p.y} ${p.x - w / 2},${p.y - h} ${p.x},${p.y - h + d / 2} ${p.x},${p.y + d / 2}`} fill={active ? '#0b1530' : 'url(#pin)'} />
                      <polygon points={`${p.x},${p.y + d / 2} ${p.x},${p.y - h + d / 2} ${p.x + w / 2},${p.y - h} ${p.x + w / 2},${p.y}`} fill={active ? '#1b2a55' : '#b9d2ff'} />
                      <polygon points={`${p.x - w / 2},${p.y - h} ${p.x},${p.y - h - d / 2} ${p.x + w / 2},${p.y - h} ${p.x},${p.y - h + d / 2}`} fill="#ffffff" />
                      <line x1={p.x} y1={p.y + d / 2} x2={p.x} y2={p.y - h + d / 2} stroke="#fff" strokeOpacity="0.8" strokeWidth="0.8" />
                      <circle cx={p.x + 11} cy={p.y - h - 4} r="7.5" fill="#ffffff" stroke={mk ? toneColor[mk.tone] : '#1f6bff'} strokeWidth="1.6" filter="url(#pinShadow)" />
                      <text x={p.x + 11} y={p.y - h - 1} textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#0b1530">
                        {n}
                      </text>
                    </motion.g>
                  )
                })()}
                {show && (
                  <g>
                    <rect x={p.x - w / 2} y={p.y + 9} width={w} height="15" rx="7.5" fill={active ? '#0b1530' : '#ffffff'} opacity="0.96" />
                    <text x={p.x} y={p.y + 19.5} textAnchor="middle" fontSize="8.2" fontWeight="700" fill={active ? '#fff' : '#0b1530'}>
                      {b.name}
                    </text>
                  </g>
                )}
              </motion.g>
            )
          })}
    </motion.svg>
  )
}

export function Crumbs({ quartier, building, onRoot, onQuartier }: { quartier: Quartier | null; building?: string; onRoot: () => void; onQuartier: () => void }) {
  return (
    <div className="glass-panel flex h-10 items-center gap-1.5 rounded-full px-4 text-[13.5px] font-semibold">
      <button onClick={onRoot} className={cn(quartier ? 'text-muted hover:text-ink' : 'text-ink')}>
        Monaco
      </button>
      {quartier && (
        <>
          <span className="text-faint">›</span>
          <button onClick={onQuartier} className={cn(building ? 'text-muted hover:text-ink' : 'text-ink')}>
            {quartier}
          </button>
        </>
      )}
      {building && (
        <>
          <span className="text-faint">›</span>
          <span className="text-ink">{building}</span>
        </>
      )}
    </div>
  )
}
