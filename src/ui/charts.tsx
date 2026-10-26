import { motion } from 'motion/react'
import { useId, useState } from 'react'
import { cn } from './kit'

/** Courbe lissée avec dégradé, deux séries optionnelles. */
export function Area({ data, labels, compare, height = 200, format }: { data: number[]; labels: string[]; compare?: number[]; height?: number; format: (n: number) => string }) {
  const id = useId().replace(/:/g, '')
  const W = 640
  const H = height
  const pad = { t: 16, b: 26, l: 0, r: 0 }
  const all = [...data, ...(compare ?? [])]
  const max = Math.max(...all) * 1.06
  const min = Math.min(...all) * 0.9
  const x = (i: number) => pad.l + (i / (data.length - 1)) * (W - pad.l - pad.r)
  const y = (v: number) => pad.t + (1 - (v - min) / (max - min)) * (H - pad.t - pad.b)
  const path = (arr: number[]) => {
    let d = `M${x(0)},${y(arr[0])}`
    for (let i = 1; i < arr.length; i++) {
      const cx = (x(i - 1) + x(i)) / 2
      d += ` C${cx},${y(arr[i - 1])} ${cx},${y(arr[i])} ${x(i)},${y(arr[i])}`
    }
    return d
  }
  const [hi, setHi] = useState<number | null>(null)
  const h = hi ?? data.length - 1
  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full overflow-visible"
        onMouseMove={(e) => {
          const r = (e.currentTarget as SVGElement).getBoundingClientRect()
          setHi(Math.max(0, Math.min(data.length - 1, Math.round(((e.clientX - r.left) / r.width) * (data.length - 1)))))
        }}
        onMouseLeave={() => setHi(null)}
      >
        <defs>
          <linearGradient id={`a${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1f6bff" stopOpacity="0.22" />
            <stop offset="1" stopColor="#1f6bff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`l${id}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#0a4fe0" />
            <stop offset="1" stopColor="#2e9bff" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((g) => (
          <line key={g} x1="0" x2={W} y1={pad.t + g * (H - pad.t - pad.b)} y2={pad.t + g * (H - pad.t - pad.b)} stroke="#e7ebf4" strokeDasharray="3 5" />
        ))}
        {compare && <path d={path(compare)} fill="none" stroke="#c9d3e6" strokeWidth="2" strokeDasharray="4 4" />}
        <motion.path d={`${path(data)} L${x(data.length - 1)},${H - pad.b} L${x(0)},${H - pad.b} Z`} fill={`url(#a${id})`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.3 }} />
        <motion.path d={path(data)} fill="none" stroke={`url(#l${id})`} strokeWidth="2.6" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.3, ease: [0.2, 0.8, 0.2, 1] }} />
        <line x1={x(h)} x2={x(h)} y1={pad.t} y2={H - pad.b} stroke="#1f6bff" strokeOpacity="0.18" />
        <circle cx={x(h)} cy={y(data[h])} r="5" fill="#fff" stroke="#1f6bff" strokeWidth="2.5" />
        {labels.map((l, i) => (
          <text key={i} x={x(i)} y={H - 6} textAnchor={i === 0 ? 'start' : i === labels.length - 1 ? 'end' : 'middle'} fontSize="11" fill={i === h ? '#0b1530' : '#9aa3ba'} fontWeight={i === h ? 600 : 400}>
            {l}
          </text>
        ))}
      </svg>
      <div className="pointer-events-none absolute top-0 rounded-xl bg-navy px-3 py-2 text-[12px] text-white shadow-lg" style={{ left: `clamp(0px, calc(${(x(h) / W) * 100}% - 60px), calc(100% - 140px))` }}>
        <div className="text-white/60">{labels[h]}</div>
        <div className="num font-semibold">{format(data[h])}</div>
      </div>
    </div>
  )
}

/** Barres verticales arrondies, la dernière mise en valeur. */
export function Bars({ data, height = 180, format }: { data: { label: string; value: number }[]; height?: number; format: (n: number) => string }) {
  const max = Math.max(...data.map((d) => d.value)) * 1.08
  const [hi, setHi] = useState<number | null>(null)
  return (
    <div>
      <div className="flex items-end gap-2" style={{ height }}>
        {data.map((d, i) => {
          const last = i === data.length - 1
          const on = hi === i || (hi === null && last)
          return (
            <div key={i} className="relative flex h-full flex-1 flex-col justify-end" onMouseEnter={() => setHi(i)} onMouseLeave={() => setHi(null)}>
              {on && <div className="num absolute -top-1 left-1/2 -translate-x-1/2 -translate-y-full rounded-lg bg-navy px-2 py-1 text-[12px] font-semibold whitespace-nowrap text-white">{format(d.value)}</div>}
              <motion.div className={cn('w-full rounded-t-[8px] rounded-b-[3px]', last ? 'bg-gradient-to-t from-electric to-sky' : on ? 'bg-[#a9c4ff]' : 'bg-frost')} initial={{ height: 0 }} animate={{ height: `${(d.value / max) * 100}%` }} transition={{ duration: 0.8, delay: i * 0.04, ease: [0.2, 0.8, 0.2, 1] }} />
            </div>
          )
        })}
      </div>
      <div className="mt-2 flex gap-2">
        {data.map((d, i) => (
          <div key={i} className={cn('flex-1 text-center text-[12px]', i === data.length - 1 ? 'font-semibold text-ink' : 'text-faint')}>
            {d.label}
          </div>
        ))}
      </div>
    </div>
  )
}

export function Ring({ value, size = 120, stroke = 10, children }: { value: number; size?: number; stroke?: number; children?: React.ReactNode }) {
  const id = useId().replace(/:/g, '')
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={`r${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#0a4fe0" />
            <stop offset="1" stopColor="#2e9bff" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#eef4ff" strokeWidth={stroke} />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`url(#r${id})`} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - value) }} transition={{ duration: 1.2, ease: [0.2, 0.8, 0.2, 1] }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  )
}

export function Spark({ data, width = 90, height = 28 }: { data: number[]; width?: number; height?: number }) {
  const max = Math.max(...data)
  const min = Math.min(...data)
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * width},${height - 3 - ((v - min) / (max - min || 1)) * (height - 6)}`).join(' ')
  return (
    <svg width={width} height={height}>
      <motion.polyline points={pts} fill="none" stroke="#1f6bff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1 }} />
    </svg>
  )
}
