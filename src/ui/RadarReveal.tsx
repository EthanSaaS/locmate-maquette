/**
 * Cinématique de fin du parcours locatif (3 secondes, CSS et SVG, sans bibliothèque), posée par-dessus la carte
 * sans la modifier : un balayage radar tourne, fait apparaître le point du bien, le point s'allume, des ondes
 * concentriques se propagent, puis le bandeau « Nouvelle gestion complétée » affiche l'adresse.
 * Un clic la passe. Avec prefers-reduced-motion : seulement le bandeau et le point allumé, sans animation.
 * À la fin, le point reste allumé (RadarDot) jusqu'à ce que l'on déplace la carte ou change de bien.
 */
import { useEffect, useState } from 'react'

const DURATION = 3000
export const prefersReducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

const CSS = `
@keyframes lmr-fade { 0% { opacity: 0 } 12% { opacity: 1 } 85% { opacity: 1 } 100% { opacity: 0 } }
@keyframes lmr-spin { from { transform: rotate(0deg) } to { transform: rotate(720deg) } }
@keyframes lmr-grid { 0% { opacity: 0; transform: scale(.6) } 20% { opacity: 1; transform: scale(1) } 85% { opacity: 1 } 100% { opacity: 0 } }
@keyframes lmr-dot { 0%, 26% { opacity: 0; transform: scale(0) } 34% { opacity: 1; transform: scale(1.6) } 42% { transform: scale(1) } 100% { opacity: 1; transform: scale(1) } }
@keyframes lmr-wave { 0% { opacity: .9; transform: scale(.2) } 100% { opacity: 0; transform: scale(3.6) } }
@keyframes lmr-banner { 0%, 30% { opacity: 0; transform: translate(-50%, -14px) } 40% { opacity: 1; transform: translate(-50%, 0) } 88% { opacity: 1; transform: translate(-50%, 0) } 100% { opacity: 0; transform: translate(-50%, -8px) } }
@keyframes lmr-glow { 0%, 100% { box-shadow: 0 0 0 6px rgba(46,155,255,.25), 0 0 26px 8px rgba(46,155,255,.55) } 50% { box-shadow: 0 0 0 10px rgba(46,155,255,.12), 0 0 34px 12px rgba(46,155,255,.7) } }
.lmr-sweep { background: conic-gradient(from 0deg, rgba(46,155,255,0) 0deg, rgba(46,155,255,0) 300deg, rgba(46,155,255,.55) 356deg, rgba(160,210,255,.9) 360deg); border-radius: 9999px; }
.lmr-core { width: 16px; height: 16px; border-radius: 9999px; background: radial-gradient(circle, #fff 0%, #9fd0ff 35%, #2e9bff 70%); animation: lmr-glow 1.6s ease-in-out infinite }
`

/** Le point allumé du bien, laissé sur la carte après la cinématique. */
export function RadarDot({ x, y, pulse = true }: { x: number; y: number; pulse?: boolean }) {
  return (
    <div className="pointer-events-none absolute z-[35]" style={{ left: x, top: y, transform: 'translate(-50%, -50%)' }} data-testid="radar-dot">
      <style>{CSS}</style>
      <div className="lmr-core" style={pulse ? undefined : { animation: 'none', boxShadow: '0 0 0 6px rgba(46,155,255,.25), 0 0 26px 8px rgba(46,155,255,.55)' }} />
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
  const R = 260
  const a = (name: string, delay = 0, dur = DURATION, extra = '') => (reduced ? undefined : `${name} ${dur}ms ${extra || 'ease-out'} ${delay}ms both`)
  return (
    <div className="absolute inset-0 z-[60] cursor-pointer" onClick={() => setSkip(true)} role="status" aria-live="polite" aria-label={`Nouvelle gestion complétée · ${address}`} data-testid="radar-reveal" data-reduced={reduced ? '1' : '0'}>
      <style>{CSS}</style>
      {!reduced && (
        <>
          {/* Voile et grille du radar autour du bien */}
          <div className="absolute inset-0" style={{ background: `radial-gradient(circle at ${x}px ${y}px, rgba(7,13,34,.05) 0, rgba(7,13,34,.42) ${R * 1.6}px)`, animation: a('lmr-fade') }} />
          <svg className="pointer-events-none absolute" width={R * 2} height={R * 2} viewBox={`0 0 ${R * 2} ${R * 2}`} style={{ left: x - R, top: y - R, animation: a('lmr-grid'), transformOrigin: 'center' }} aria-hidden>
            {[0.25, 0.5, 0.75, 1].map((k) => (
              <circle key={k} cx={R} cy={R} r={R * k - 1} fill="none" stroke="rgba(160,210,255,.45)" strokeWidth={1} strokeDasharray={k === 1 ? '0' : '3 5'} />
            ))}
            <line x1={0} y1={R} x2={R * 2} y2={R} stroke="rgba(160,210,255,.3)" />
            <line x1={R} y1={0} x2={R} y2={R * 2} stroke="rgba(160,210,255,.3)" />
          </svg>
          {/* Balayage : deux tours, le point apparaît au passage */}
          <div className="pointer-events-none absolute" style={{ left: x - R, top: y - R, width: R * 2, height: R * 2, animation: a('lmr-fade') }}>
            <div className="lmr-sweep h-full w-full" style={{ animation: `lmr-spin 2400ms linear both` }} />
          </div>
          {/* Ondes concentriques une fois le point allumé */}
          {[1100, 1450, 1800].map((d) => (
            <div key={d} className="pointer-events-none absolute rounded-full border-2 border-[#7cc0ff]" style={{ left: x - 40, top: y - 40, width: 80, height: 80, animation: a('lmr-wave', d, 1300) }} />
          ))}
        </>
      )}
      {/* Le point du bien */}
      <div className="pointer-events-none absolute" style={{ left: x, top: y, transform: 'translate(-50%, -50%)' }} data-testid="radar-point">
        <div className="lmr-core" style={reduced ? { animation: 'none', boxShadow: '0 0 0 6px rgba(46,155,255,.25), 0 0 26px 8px rgba(46,155,255,.55)' } : { animation: `lmr-dot ${DURATION}ms ease-out both, lmr-glow 1.6s ease-in-out 1s infinite` }} />
      </div>
      {/* Bandeau */}
      <div className="pointer-events-none absolute top-[96px] left-1/2 flex items-center gap-3 rounded-2xl bg-navy px-5 py-3 text-white shadow-[0_20px_50px_-20px_rgba(7,13,34,.7)]" style={{ transform: 'translate(-50%, 0)', animation: reduced ? undefined : a('lmr-banner') }} data-testid="radar-banner">
        <span className="lmr-core shrink-0" style={{ width: 12, height: 12, animation: 'none', boxShadow: '0 0 12px 3px rgba(46,155,255,.7)' }} />
        <span>
          <b className="block text-[15px]">Nouvelle gestion complétée</b>
          <span className="block text-[13px] text-white/75">
            {title} · {address}
          </span>
        </span>
      </div>
      <span className="absolute right-5 bottom-5 rounded-full bg-white/85 px-3 py-1 text-[12px] font-semibold text-muted">Cliquez pour passer</span>
    </div>
  )
}
