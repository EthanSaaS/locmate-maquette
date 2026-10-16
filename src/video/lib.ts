/** Outils du film : courbes, pistes d'images clés, accès aux iframes de la maquette. */

export const W = 1920
export const H = 1080
export const FPS = 30
export const DURATION = 60

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const lerp = (a: number, b: number, p: number) => a + (b - a) * p
export const easeInOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2)
export const easeOut = (p: number) => 1 - Math.pow(1 - p, 3)
export const easeIn = (p: number) => p * p * p
/** Ressort doux, sans rebond visible. */
export const easeSoft = (p: number) => 1 - Math.pow(1 - p, 4)

/** Progression 0→1 entre deux instants, avec courbe. */
export const prog = (t: number, a: number, b: number, ease = easeInOut) => ease(clamp((t - a) / (b - a)))

/** Fenêtre d'apparition : 0 → 1 (entrée) puis 1 → 0 (sortie). */
export const win = (t: number, a: number, b: number, fadeIn = 0.45, fadeOut = 0.4) => Math.min(prog(t, a, a + fadeIn, easeOut), 1 - prog(t, b - fadeOut, b, easeIn))

type Num = Record<string, number>
/** Piste multi-valeurs : [instant, valeurs] ; interpolation lissée entre clés. */
export function track<T extends Num>(t: number, keys: [number, T][], ease = easeInOut): T {
  if (t <= keys[0][0]) return keys[0][1]
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, a] = keys[i]
    const [t1, b] = keys[i + 1]
    if (t <= t1) {
      const p = ease(clamp((t - t0) / (t1 - t0 || 1)))
      const out = {} as Num
      for (const k in b) out[k] = lerp(a[k] ?? b[k], b[k], p)
      return out as T
    }
  }
  return keys[keys.length - 1][1]
}

// ── Iframes de la maquette ───────────────────────────────────────
export type AppWin = Window & {
  __store?: { getState: () => Record<string, unknown> & { [k: string]: (...a: never[]) => unknown } }
  __map?: { loaded: () => boolean; isMoving: () => boolean; areTilesLoaded: () => boolean; easeTo: (o: object) => void; getBearing: () => number }
  __nav?: (to: string) => void
}
export const frames: Record<string, HTMLIFrameElement | null> = {}
export const winOf = (k: string) => (frames[k]?.contentWindow ?? null) as AppWin | null
export const appUrl = (route: string, bank = 0) => `./index.html?video=1&bank=${bank}&route=${encodeURIComponent(route)}`

/** Élément visible le plus précis dont le texte contient `text`. */
const norm = (s: string) => s.replace(/[\s\u00a0\u202f]+/g, ' ')
export function find(k: string, text: string, sel = 'button, a, [role="button"], h1, h2, span, div, p') {
  const w = winOf(k)
  if (!w) return null
  const doc = w.document
  const needle = norm(text)
  let best: HTMLElement | null = null
  for (const el of Array.from(doc.querySelectorAll<HTMLElement>(sel))) {
    const txt = norm(el.innerText ?? el.textContent ?? '')
    if (!txt.includes(needle)) continue
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) continue
    if (!best || (best.contains(el) && el !== best)) best = el
    else if (!el.contains(best) && txt.length < (best.innerText ?? '').length) best = el
  }
  return best
}
/** Centre d'un élément dans le repère de son iframe. */
export function center(el: Element | null, dx = 0, dy = 0) {
  if (!el) return null
  const r = el.getBoundingClientRect()
  return { x: r.left + r.width / 2 + dx, y: r.top + r.height / 2 + dy }
}
export function rect(el: Element | null, pad = 0) {
  if (!el) return null
  const r = el.getBoundingClientRect()
  return { x: r.left - pad, y: r.top - pad, w: r.width + pad * 2, h: r.height + pad * 2 }
}
export function clickEl(el: HTMLElement | null, what = '') {
  const w = window as unknown as { __log?: string[] }
  ;(w.__log ??= []).push(`${el ? 'ok' : 'MISSING'} ${what}`)
  if (!el) return false
  const btn = (el.closest('button, a, [role="button"]') as HTMLElement | null) ?? el
  btn.click()
  return true
}
/** Repère sonore pour le montage (clics, notifications, transitions). */
export function cue(t: number, kind: string, label: string) {
  const w = window as unknown as { __cues?: { t: number; kind: string; label: string }[] }
  ;(w.__cues ??= []).push({ t: Math.round(t * 1000) / 1000, kind, label })
}
