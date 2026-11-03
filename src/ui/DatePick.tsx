/**
 * Choix d'une date dans un calendrier (pas de saisie libre) : un bouton affiche la date, un clic ouvre le mois.
 * Semaine du lundi au dimanche ; flèches pour changer de mois ; une date avant `min` n'est pas proposée.
 */
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { cn } from './kit'

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
const long = (v: string) => {
  const d = new Date(v + 'T12:00:00')
  return `${d.getDate()} ${MOIS[d.getMonth()]} ${d.getFullYear()}`
}

export function DatePick({ value, onChange, label, min, testid }: { value: string; onChange: (v: string) => void; label: string; min?: string; testid?: string }) {
  const [open, setOpen] = useState(false)
  const start = value || min || new Date().toISOString().slice(0, 10)
  const [ym, setYm] = useState({ y: +start.slice(0, 4), m: +start.slice(5, 7) - 1 })
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])
  const first = new Date(ym.y, ym.m, 1)
  const lead = (first.getDay() + 6) % 7
  const days = new Date(ym.y, ym.m + 1, 0).getDate()
  const shift = (n: number) => setYm(({ y, m }) => ({ y: y + Math.floor((m + n) / 12), m: (((m + n) % 12) + 12) % 12 }))
  return (
    <div ref={box} className="relative" data-testid={testid}>
      <span className="mb-1.5 block text-[13px] font-medium text-muted">{label}</span>
      <button type="button" onClick={() => setOpen(!open)} aria-haspopup="dialog" aria-expanded={open} aria-label={label} className={cn('flex h-12 w-full items-center gap-3 rounded-xl border bg-white px-4 text-left text-[15px] transition', open ? 'border-brand shadow-[0_0_0_3px_rgba(31,107,255,0.12)]' : 'border-line-strong hover:border-brand/40')}>
        <CalendarDays size={17} className="shrink-0 text-brand" />
        <span className={value ? 'font-semibold text-ink' : 'text-faint'}>{value ? long(value) : 'Choisir une date'}</span>
      </button>
      {open && (
        <div role="dialog" aria-label={label} className="absolute top-full left-0 z-40 mt-2 w-[300px] rounded-2xl border border-line bg-white p-3 shadow-[0_20px_50px_-20px_rgba(11,21,48,0.45)]">
          <div className="mb-2 flex items-center justify-between">
            <button type="button" onClick={() => shift(-1)} className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-mist" aria-label="Mois précédent">
              <ChevronLeft size={16} />
            </button>
            <b className="text-[14px] capitalize">
              {MOIS[ym.m]} {ym.y}
            </b>
            <button type="button" onClick={() => shift(1)} className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-mist" aria-label="Mois suivant">
              <ChevronRight size={16} />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-faint">
            {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => (
              <span key={i}>{d}</span>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {Array.from({ length: lead }).map((_, i) => (
              <span key={`e${i}`} />
            ))}
            {Array.from({ length: days }).map((_, i) => {
              const v = iso(ym.y, ym.m, i + 1)
              const off = !!min && v < min
              return (
                <button key={v} type="button" disabled={off} onClick={() => (onChange(v), setOpen(false))} data-date={v} className={cn('h-9 rounded-lg text-[13px] font-semibold transition disabled:opacity-30', v === value ? 'bg-brand text-white' : 'text-ink hover:bg-frost')}>
                  {i + 1}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
