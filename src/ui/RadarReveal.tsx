/**
 * Cinématique de fin du parcours locatif (3 secondes, CSS seul, sans bibliothèque), posée par-dessus la carte
 * sans la modifier. Version épurée : un balayage léger fait un tour et révèle le point du bien, le point s'allume,
 * deux ondes douces s'en échappent, et le bandeau « Nouvelle gestion complétée » affiche l'adresse.
 * Seuls l'opacité et les transformations sont animées (fluide, accéléré par le processeur graphique).
 * Un clic la passe. Avec prefers-reduced-motion : seulement le bandeau et le point allumé, sans animation.
 * À la fin, le point reste allumé (RadarDot) jusqu'à ce que l'on déplace la carte ou change de bien.
 */
import { useEffect, useState } from 'react'

const DURATION = 3000
export const prefersReducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

const EASE = 'cubic-bezier(.22,1,.36,1)'
const CSS = `
@keyframes lmr-sweep { 0% { opacity: 0; transform: rotate(-90deg) } 15% { opacity: 1 } 70% { opacity: 1 } 100% { opacity: 0; transform: rotate(270deg) } }
@keyframes lmr-dot { 0%, 30% { opacity: 0; transform: scale(.4) } 48% { opacity: 1; transform: scale(1) } 100% { opacity: 1; transform: scale(1) } }
@keyframes lmr-wave { 0% { opacity: 0; transform: scale(.3) } 15% { opacity: .55 } 100% { opacity: 0; transform: scale(1) } }
@keyframes lmr-banner { 0%, 38% { opacity: 0; transform: translate(-50%, 8px) } 52% { opacity: 1; transform: translate(-50%, 0) } 90% { opacity: 1; transform: translate(-50%, 0) } 100% { opacity: 0; transform: translate(-50%, 0) } }
@keyframes lmr-veil { 0% { opacity: 0 } 15% { opacity: 1 } 85% { opacity: 1 } 100% { opacity: 0 } }
.lmr-core { width: 14px; height: 14px; border-radius: 9999px; background: #2e9bff; box-shadow: 0 0 0 4px rgba(255,255,255,.9), 0 0 0 9px rgba(46,155,255,.18), 0 6px 18px rgba(31,107,255,.45) }
`

/** Le point allumé du bien, laissé sur la carte après la cinématique. */
export function RadarDot({ x, y }: { x: number; y: number; pulse?: boolean }) {
  return (
    <div className="pointer-events-none absolute z-[35]" style={{ left: x, top: y, transform: 'translate(-50%, -50%)' }} data-testid="radar-dot">
      <style>{CSS}</style>
      <div className="lmr-core" />
    </div>
  )
}

export function RadarReveal({ x, y, title, address, onDone }: { x: number; y: number; title: string; address: string; onDone: () => void }) {
  const reduced = prefersReducedMotion()
  const [skip, setSkip] = useState(false)
  useEffect(() => {
    const t = setTimeout(onDone, DURATION)
    return () => clearTimeout(t)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (skip) onDone()
  }, [skip]) // eslint-disable-line react-hooks/exhaustive-deps
  const R = 170
  const anim = (name: string, delay = 0, dur = DURATION, ease = EASE) => (reduced ? 'none' : `${name} ${dur}ms ${ease} ${delay}ms both`)
  return (
    <div className="absolute inset-0 z-[60] cursor-pointer" onClick={() => setSkip(true)} role="status" aria-live="polite" aria-label={`Nouvelle gestion complétée · ${address}`} data-testid="radar-reveal" data-reduced={reduced ? '1' : '0'}>
      <style>{CSS}</style>
      {!reduced && (
        <>
          {/* Halo très léger autour du bien, pour concentrer le regard */}
          <div className="pointer-events-none absolute rounded-full" style={{ left: x - R, top: y - R, width: R * 2, height: R * 2, background: 'radial-gradient(circle, rgba(46,155,255,.14) 0%, rgba(46,155,255,0) 70%)', animation: anim('lmr-veil'), willChange: 'opacity' }} />
          {/* Balayage : un seul tour, révèle le point au passage */}
          <div className="lmr-sweep pointer-events-none absolute rounded-full" style={{ left: x - R, top: y - R, width: R * 2, height: R * 2, background: 'conic-gradient(from 0deg, rgba(46,155,255,0) 0deg, rgba(46,155,255,0) 290deg, rgba(46,155,255,.28) 360deg)', WebkitMaskImage: 'radial-gradient(circle, #000 0%, #000 62%, transparent 72%)', maskImage: 'radial-gradient(circle, #000 0%, #000 62%, transparent 72%)', animation: anim('lmr-sweep', 0, 1500, 'cubic-bezier(.45,0,.25,1)'), willChange: 'transform, opacity' }} />
          {/* Deux ondes douces une fois le point allumé */}
          {[1250, 1700].map((d) => (
            <div key={d} className="pointer-events-none absolute rounded-full border border-[#2e9bff]" style={{ left: x - 70, top: y - 70, width: 140, height: 140, animation: anim('lmr-wave', d, 1250), willChange: 'transform, opacity' }} />
          ))}
        </>
      )}
      {/* Le point du bien */}
      <div className="pointer-events-none absolute" style={{ left: x, top: y, transform: 'translate(-50%, -50%)' }} data-testid="radar-point">
        <div className="lmr-core" style={{ animation: anim('lmr-dot'), willChange: 'transform, opacity' }} />
      </div>
      {/* Bandeau */}
      <div className="pointer-events-none absolute top-[96px] left-1/2 flex items-center gap-3 rounded-2xl bg-white/95 px-5 py-3 shadow-[0_16px_40px_-18px_rgba(11,21,48,.45)] ring-1 ring-line" style={{ transform: 'translate(-50%, 0)', animation: anim('lmr-banner'), willChange: 'transform, opacity' }} data-testid="radar-banner">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#2e9bff] shadow-[0_0_0_4px_rgba(46,155,255,.18)]" />
        <span>
          <b className="block text-[15px] text-ink">Nouvelle gestion complétée</b>
          <span className="block text-[13px] text-muted">
            {title} · {address}
          </span>
        </span>
      </div>
    </div>
  )
}
