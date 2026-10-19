import { AlertTriangle, BellRing, FileText, FileWarning, Mail, Receipt, Wallet, Wrench } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { lots, owners, tenants } from '../data/seed'
import { Symbol } from '../ui/kit'
import { H, W, appUrl, center, clickEl, cue, easeIn, easeInOut, easeOut, easeSoft, find, frames, lerp, prog, rect, track, win, winOf } from './lib'

/**
 * Film de présentation LocMate (60 s, 1920 × 1080).
 * La vraie maquette tourne dans des iframes ; le film la pilote (clics, navigation)
 * et pose par-dessus caméra, curseur, mises en lumière et textes.
 */

// ── Fil rouge ─────────────────────────────────────────────────────
const STORY_LOT = 'port-4B'
const lot = lots.find((l) => l.id === STORY_LOT)!
const tenant = tenants.find((t) => t.id === lot.tenantId)!
const owner = owners.find((o) => o.id === lot.ownerId)!

const ROUTES = {
  main: '/',
  owner: `/espace/${owner.id}`,
  tenant: `/app-locataire/${tenant.id}`,
  bail: '/bail?lot=cap-7B',
  contrat: '/biens/millo-4A',
  moteur: '/argent?vue=calculs',
  conf: '/conformite',
}

// ── Temps du film ─────────────────────────────────────────────────
type Cue = { at: number; run: (t: number) => void; done?: boolean }
const cues: Cue[] = []
const at = (time: number, run: (t: number) => void) => cues.push({ at: time, run })

// ── Curseurs (un par écran) ───────────────────────────────────────
type P = { x: number; y: number }
const cursors: Record<string, { keys: [number, P][]; presses: number[] }> = {}
const cur = (k: string) => (cursors[k] ??= { keys: [[0, { x: 900, y: 700 }]], presses: [] })
const cursorAt = (k: string, t: number): P => track(t, cur(k).keys, easeInOut)
function move(k: string, time: number, dur: number, target: () => P | null) {
  at(time, () => {
    const to = target()
    if (!to) return
    const c = cur(k)
    const from = cursorAt(k, time)
    c.keys = c.keys.filter(([kt]) => kt < time)
    c.keys.push([time, from], [time + dur, to])
  })
}
function press(k: string, time: number, el: () => HTMLElement | null, label: string) {
  at(time, () => {
    cur(k).presses.push(time)
    cue(time, 'clic', label)
    clickEl(el(), label)
  })
}
/** Déplacement puis clic sur un élément trouvé par son texte. */
function tap(k: string, time: number, text: string, opts: { dur?: number; sel?: string; dx?: number; dy?: number; label?: string } = {}) {
  const dur = opts.dur ?? 0.9
  move(k, time - dur - 0.12, dur, () => center(find(k, text, opts.sel), opts.dx, opts.dy))
  press(k, time, () => find(k, text, opts.sel), opts.label ?? text)
}

// ── Mises en lumière ──────────────────────────────────────────────
type Spot = { a: number; b: number; get: () => { x: number; y: number; w: number; h: number } | null; r?: number }
const spots: Record<string, Spot[]> = {}
const spot = (k: string, s: Spot) => (spots[k] ??= []).push(s)

// ═════════════════════════════════════════════════════════════════
// Scénario
// ═════════════════════════════════════════════════════════════════
const mainMap = () => winOf('main')?.__map

// Scène 3 · cockpit
at(12.2, () => mainMap()?.easeTo({ bearing: -18, pitch: 58, zoom: 14.35, duration: 7600, easing: (x: number) => x }))
spot('main', { a: 12.9, b: 15.6, get: () => rect(find('main', 'Compte mandant', 'div')?.closest('.bg-navy') ?? null, 4), r: 26 })
tap('main', 16.6, 'Retards', { sel: 'button', dur: 1.0, label: 'Calque Retards' })
spot('main', { a: 17.0, b: 19.6, get: () => rect(find('main', 'Sur la carte aujourd', 'div')?.parentElement ?? null), r: 26 })

// Scène 4 · où agir
tap('main', 23.2, 'Paiement partiel · reste 3 320', { sel: 'button', dur: 1.3, label: 'Alerte paiement partiel' })
spot('main', { a: 21.4, b: 23.4, get: () => rect(find('main', 'Paiement partiel · reste 3 320', 'button'), 2), r: 18 })
spot('main', { a: 26.0, b: 28.9, get: () => rect(find('main', 'Loyer d’octobre', 'div')?.closest('.rounded-2xl') ?? null, 4), r: 20 })

// Scène 5 · automatiser
tap('main', 30.4, 'Relancer', { sel: 'button', dur: 1.0, label: 'Relancer' })
tap('main', 32.4, 'Envoyer', { sel: 'button', dur: 0.9, label: 'Envoyer la relance' })
at(32.5, (t) => cue(t, 'notification', 'Relance envoyée'))
at(32.6, () => {
  // Le même envoi arrive dans l'espace du locataire (iframe distincte)
  const s = winOf('tenant')?.__store?.getState() as unknown as { sendRelance: (r: object) => void } | undefined
  s?.sendRelance({ tenantId: tenant.id, level: 1, date: '2026-10-15', subject: 'Rappel amiable', amount: 3320, channel: 'E-mail', text: `Bonjour Monsieur ${tenant.lastName}, sauf erreur de notre part, 3 320 € restent à régler sur votre loyer. Merci de procéder au règlement dès que possible, ou de nous écrire ici en cas de difficulté.` })
})

// Scène 6 · propriétaire et locataire
tap('owner', 39.0, 'Finances', { sel: 'nav button, button', dur: 0.6, label: 'Propriétaire · finances' })
tap('tenant', 40.9, 'Messages', { sel: 'nav button', dur: 0.6, label: 'Locataire · messages' })
tap('tenant', 42.5, 'Compte', { sel: 'nav button', dur: 0.6, label: 'Locataire · compte' })

// Scène 7 · préparation hors champ puis montage
at(36.0, () => clickEl(find('bail', 'Continuer', 'button'), 'bail continuer 1'))
at(37.6, () => clickEl(find('bail', 'Secteur libre', 'button'), 'bail libre'))
at(38.8, () => clickEl(find('bail', 'Continuer', 'button'), 'bail continuer 2'))
at(39.0, () => clickEl(find('contrat', 'Voir le contrat', 'button'), 'voir contrat'))
at(40.2, () => clickEl(find('contrat', 'Imprimer le contrat', 'button'), 'imprimer'))
at(44.2, () => clickEl(find('bail', 'Déposer la pièce', 'button'), 'scan'))
at(44.2, (t) => cue(t + 0.8, 'scan', 'Lecture de la pièce d’identité'))
spot('moteur', { a: 49.3, b: 50.4, get: () => rect(find('moteur', 'Calcul déterministe', 'span, div'), 6), r: 99 })
tap('conf', 51.15, 'Déclaration de location et copie', { sel: 'button', dur: 0.55, label: 'Ouvrir une formalité' })

// Défilements doux dans les plans du montage
const tweens: { a: number; b: number; run: (p: number) => void }[] = []
const scroller = (k: string) => {
  const d = winOf(k)?.document
  if (!d) return null
  return Array.from(d.querySelectorAll<HTMLElement>('*')).find((e) => e.scrollHeight > e.clientHeight + 80 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)) ?? null
}
tweens.push({ a: 47.5, b: 49.3, run: (p) => (winOf('contrat')?.document.querySelector<HTMLIFrameElement>('iframe[title="Document imprimable"]')?.contentWindow?.scrollTo(0, p * 520)) })
tweens.push({ a: 49.05, b: 50.8, run: (p) => { const el = scroller('moteur'); if (el) el.scrollTop = p * 300 } })

// Transitions sonores
;[6.0, 12.0, 20.0, 37.0, 45.0, 47.4, 49.0, 50.5, 52.0, 57.0].forEach((s) => at(s, (t) => cue(t, 'transition', `Transition ${s}s`)))

// ── Caméra des écrans ─────────────────────────────────────────────
type Cam = { s: number; cx: number; cy: number; ox: number; oy: number; o: number; blur: number }
const BASE = { s: 0.9, cx: 720, cy: 450, ox: 960, oy: 600, o: 1, blur: 0 }
const mainCam = (t: number): Cam =>
  track(t, [
    [6.6, { ...BASE, s: 0.64, oy: 640, o: 0, blur: 14 }],
    [8.2, BASE],
    [12.0, BASE],
    [19.6, { ...BASE, s: 1.0, cx: 760, cy: 470, oy: 590 }],
    [20.4, { ...BASE, s: 1.0, cx: 760, cy: 470, oy: 590 }],
    [22.2, { ...BASE, s: 1.5, cx: 204, cy: 470, ox: 380, oy: 620 }],
    [23.5, { ...BASE, s: 1.5, cx: 204, cy: 470, ox: 380, oy: 620 }],
    [25.4, { ...BASE, s: 1.32, cx: 1196, cy: 470, ox: 1500, oy: 640 }],
    [29.2, { ...BASE, s: 1.36, cx: 1196, cy: 450, ox: 1490, oy: 640 }],
    [30.4, { ...BASE, s: 1.5, cx: 1190, cy: 400, ox: 1480, oy: 640 }],
    [32.8, { ...BASE, s: 1.5, cx: 1190, cy: 400, ox: 1480, oy: 640 }],
    [33.8, { ...BASE, s: 1.3, cx: 1130, cy: 400, ox: 1460, oy: 660 }],
    [36.8, { ...BASE, s: 1.3, cx: 1130, cy: 410, ox: 1460, oy: 660 }],
    [38.0, { ...BASE, s: 0.5, oy: 610, o: 0.55, blur: 1.5 }],
    [44.6, { ...BASE, s: 0.48, oy: 610, o: 0.5, blur: 1.5 }],
    [45.2, { ...BASE, s: 0.6, oy: 610, o: 0, blur: 6 }],
    [52.0, { ...BASE, s: 1.05, o: 0, blur: 10 }],
    [53.0, { ...BASE, s: 1.1, o: 0.16, blur: 10 }],
    [56.6, { ...BASE, s: 1.18, o: 0.12, blur: 12 }],
    [57.4, { ...BASE, s: 1.2, o: 0, blur: 14 }],
  ])

const SHOTS: { k: string; a: number; b: number }[] = [
  { k: 'bail', a: 45.0, b: 47.6 },
  { k: 'contrat', a: 47.4, b: 49.2 },
  { k: 'moteur', a: 49.0, b: 50.7 },
  { k: 'conf', a: 50.5, b: 52.3 },
]
const shotCam = (k: string) => (t: number): Cam => {
  const s = SHOTS.find((x) => x.k === k)!
  const enter = prog(t, s.a, s.a + 0.5, easeSoft)
  const exit = prog(t, s.b - 0.45, s.b, easeIn)
  const last = k === 'conf'
  return {
    ...BASE,
    s: lerp(0.86, 0.93, prog(t, s.a, s.b, (x) => x)),
    ox: 960 + (1 - enter) * 160 - exit * (last ? 0 : 160),
    o: t < s.a || t > s.b ? 0 : enter * (1 - exit),
    blur: (1 - enter) * 10 + exit * 10,
  }
}

const PHONE = { w: 390, h: 844 }
const phoneCam = (side: -1 | 1) => (t: number): Cam => {
  const p = prog(t, 37.2 + (side > 0 ? 0.25 : 0), 38.6 + (side > 0 ? 0.25 : 0), easeSoft)
  const out = prog(t, 44.6, 45.3, easeIn)
  const lit = side < 0 ? win(t, 38.0, 40.6, 0.3, 0.3) : win(t, 40.6, 42.6, 0.3, 0.3)
  return { s: 0.84 + lit * 0.03, cx: PHONE.w / 2 + 11, cy: PHONE.h / 2 + 11, ox: 960 + side * lerp(80, 560, p), oy: 585 + (1 - p) * 40 + out * 30, o: p * (1 - out), blur: (1 - p) * 8 }
}

// ═════════════════════════════════════════════════════════════════
export default function Film() {
  const [t, setT] = useState(-1)
  const origin = useRef<number | null>(null)
  const render = new URLSearchParams(location.search).has('render')

  useEffect(() => {
    let id = 0
    const loop = () => {
      const now = performance.now()
      if (origin.current === null) {
        if (allReady()) {
          origin.current = now
          ;(window as unknown as { __filmReady: boolean }).__filmReady = true
        }
      }
      const time = origin.current === null ? -1 : (now - origin.current) / 1000
      for (const c of cues) if (!c.done && time >= c.at) ((c.done = true), c.run(time))
      for (const tw of tweens) if (time >= tw.a && time <= tw.b + 0.1) tw.run(easeInOut(Math.min(1, (time - tw.a) / (tw.b - tw.a))))
      flushSync(() => setT(time))
      id = requestAnimationFrame(loop)
    }
    id = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(id)
  }, [])

  const tt = Math.max(0, t)
  return (
    <div className="relative overflow-hidden bg-[#f6f8fd] font-sans text-ink" style={{ width: W, height: H }}>
      <Backdrop t={tt} />
      <Chaos t={tt} />
      <Device k="main" route={ROUTES.main} bank={1} cam={mainCam(tt)} t={tt} />
      <Links t={tt} />
      <Phone k="owner" route={ROUTES.owner} cam={phoneCam(-1)(tt)} t={tt} label="Propriétaire" name={owner.name} />
      <Phone k="tenant" route={ROUTES.tenant} cam={phoneCam(1)(tt)} t={tt} label="Locataire" name={`${tenant.firstName} ${tenant.lastName}`} />
      {SHOTS.map((s) => (
        <Device key={s.k} k={s.k} route={ROUTES[s.k as keyof typeof ROUTES]} cam={shotCam(s.k)(tt)} t={tt} />
      ))}
      <Pipeline t={tt} />
      <Captions t={tt} />
      <Outro t={tt} />
      {t < 0 && !render && <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#f6f8fd] text-[22px] font-semibold text-muted">Préparation du film…</div>}
      {!render && t >= 0 && <div className="absolute right-4 bottom-3 z-50 rounded-full bg-black/50 px-3 py-1 font-mono text-[13px] text-white">{tt.toFixed(1)} s</div>}
    </div>
  )
}

function allReady() {
  const m = winOf('main')?.__map
  if (!m || !m.loaded() || m.isMoving()) return false
  return Object.keys(ROUTES).every((k) => {
    const w = winOf(k)
    return !!w?.__store && !!w.document.querySelector('#root')?.children.length
  })
}

// ── Fond ──────────────────────────────────────────────────────────
function Backdrop({ t }: { t: number }) {
  const d = Math.sin(t * 0.25) * 40
  return (
    <div className="absolute inset-0">
      <div className="absolute rounded-full bg-[#cfe0ff] blur-[120px]" style={{ width: 900, height: 700, left: -200 + d, top: -260 }} />
      <div className="absolute rounded-full bg-[#dff0ff] blur-[120px]" style={{ width: 800, height: 700, right: -200 - d, top: 300 }} />
      <div className="absolute rounded-full bg-[#ffe6d6] opacity-60 blur-[140px]" style={{ width: 600, height: 500, left: 700 - d, bottom: -360 }} />
    </div>
  )
}

// ── Scène 1 · le chaos ────────────────────────────────────────────
const CHAOS: { icon: ReactNode; tone: string; title: string; sub: string; x: number; y: number; at: number; r: number }[] = [
  { icon: <Wallet size={18} />, tone: 'bg-frost text-brand', title: 'Virement de 5 100 € à vérifier', sub: 'Le Port Lumière · 4B', x: 250, y: 170, at: 0.3, r: -3 },
  { icon: <AlertTriangle size={18} />, tone: 'bg-crit-bg text-crit', title: 'Loyer impayé · 2 700 €', sub: 'Deux mois de retard', x: 1390, y: 150, at: 0.6, r: 2.5 },
  { icon: <Mail size={18} />, tone: 'bg-frost text-brand', title: '« Où en est mon relevé ? »', sub: `E-mail de ${owner.name}`, x: 1500, y: 470, at: 0.95, r: 3 },
  { icon: <Wrench size={18} />, tone: 'bg-warn-bg text-warn', title: 'Fuite d’eau signalée', sub: 'Appel du locataire · 7 h 42', x: 120, y: 520, at: 1.25, r: -2 },
  { icon: <FileText size={18} />, tone: 'bg-mist text-body', title: 'Quittances de septembre', sub: '38 à envoyer', x: 330, y: 820, at: 1.55, r: 2 },
  { icon: <BellRing size={18} />, tone: 'bg-warn-bg text-warn', title: 'Relance J+10 à envoyer', sub: '3 locataires', x: 1330, y: 800, at: 1.8, r: -2.5 },
  { icon: <FileWarning size={18} />, tone: 'bg-crit-bg text-crit', title: 'Attestation d’assurance expirée', sub: 'Depuis 12 jours', x: 820, y: 90, at: 2.05, r: 1.5 },
  { icon: <Receipt size={18} />, tone: 'bg-mist text-body', title: 'Devis plombier · 480 €', sub: 'En attente de réponse', x: 830, y: 905, at: 2.3, r: -1.5 },
]
function Chaos({ t }: { t: number }) {
  if (t > 7.6) return null
  const stress = prog(t, 1, 5.5, (x) => x)
  return (
    <div className="absolute inset-0">
      {CHAOS.map((c, i) => {
        const pin = prog(t, c.at, c.at + 0.55, easeSoft)
        const conv = prog(t, 6.0 + i * 0.05, 7.1 + i * 0.05, easeIn)
        const jx = Math.sin(t * (2.2 + i * 0.37) + i) * (2 + stress * 5)
        const jy = Math.cos(t * (1.9 + i * 0.29) + i * 2) * (2 + stress * 4)
        const fromX = c.x + (c.x < 960 ? -120 : 120)
        const x = lerp(lerp(fromX, c.x, pin) + jx, 960 - 170, conv)
        const y = lerp(c.y + jy, 640, conv)
        return (
          <div
            key={i}
            className="absolute flex w-[340px] items-center gap-3 rounded-2xl bg-white px-4 py-3.5 shadow-[0_18px_44px_-18px_rgba(10,40,120,0.35)] ring-1 ring-[#e7ebf4]"
            style={{ left: x, top: y, opacity: pin * (1 - conv * 0.9), transform: `rotate(${c.r * (1 + stress)}deg) scale(${lerp(0.94, 1, pin) * lerp(1, 0.35, conv)})`, filter: `blur(${(1 - pin) * 6 + conv * 4}px)` }}
          >
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${c.tone}`}>{c.icon}</span>
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-semibold text-ink">{c.title}</span>
              <span className="block truncate text-[13px] text-muted">{c.sub}</span>
            </span>
            {i % 3 === 0 && <span className="absolute -top-2 -right-2 h-4 w-4 rounded-full border-2 border-white bg-[#ef4444]" style={{ opacity: prog(t, c.at + 1.2, c.at + 1.5) }} />}
          </div>
        )
      })}
    </div>
  )
}

// ── Écran de la maquette (iframe pilotée) ─────────────────────────
function Device({ k, route, cam, t, w = 1440, h = 900, bank = 0 }: { k: string; route: string; cam: Cam; t: number; w?: number; h?: number; bank?: number }) {
  return (
    <div
      className="absolute top-0 left-0 overflow-hidden rounded-[22px] bg-[#f6f8fd] shadow-[0_50px_120px_-40px_rgba(10,63,208,0.45),0_0_0_1px_rgba(11,21,48,0.06)]"
      style={{ width: w, height: h, transformOrigin: '0 0', transform: `translate(${cam.ox - cam.cx * cam.s}px, ${cam.oy - cam.cy * cam.s}px) scale(${cam.s})`, opacity: Math.max(cam.o, 0.002), filter: cam.blur > 0.05 ? `blur(${cam.blur}px)` : undefined, }}
    >
      <iframe ref={(el) => void (frames[k] = el)} src={appUrl(route, bank)} title={k} className="pointer-events-none absolute inset-0 border-0" style={{ width: w, height: h }} />
      <Spots k={k} t={t} />
      <Cursor k={k} t={t} />
    </div>
  )
}

function Spots({ k, t }: { k: string; t: number }) {
  return (
    <>
      {(spots[k] ?? []).map((s, i) => {
        const o = win(t, s.a, s.b, 0.5, 0.5)
        if (o <= 0) return null
        const r = s.get()
        if (!r) return null
        return (
          <div key={i} className="pointer-events-none absolute" style={{ left: r.x, top: r.y, width: r.w, height: r.h, borderRadius: s.r ?? 16, opacity: o, boxShadow: '0 0 0 3000px rgba(11,21,48,0.26), 0 0 0 2px rgba(31,107,255,0.9), 0 0 40px 6px rgba(31,107,255,0.35)' }} />
        )
      })}
    </>
  )
}

function Cursor({ k, t }: { k: string; t: number }) {
  const c = cursors[k]
  if (!c || c.keys.length < 2) return null
  const first = c.keys[1][0]
  const last = c.keys[c.keys.length - 1][0]
  const o = win(t, first - 0.3, last + 1.2, 0.3, 0.5)
  if (o <= 0) return null
  const p = cursorAt(k, t)
  const pr = c.presses.reduce((m, pt) => Math.max(m, 1 - Math.abs(t - pt) / 0.18), 0)
  const ring = c.presses.map((pt) => (t >= pt && t < pt + 0.6 ? (t - pt) / 0.6 : -1)).find((x) => x >= 0)
  return (
    <div className="pointer-events-none absolute z-50" style={{ left: p.x, top: p.y, opacity: o }}>
      {ring !== undefined && <span className="absolute rounded-full border-2 border-brand" style={{ width: 60, height: 60, left: -30, top: -30, transform: `scale(${0.3 + ring})`, opacity: 1 - ring }} />}
      <svg width="30" height="30" viewBox="0 0 24 24" style={{ transform: `translate(-4px,-3px) scale(${1 - pr * 0.18})`, transformOrigin: '4px 3px', filter: 'drop-shadow(0 4px 8px rgba(0,0,0,0.25))' }}>
        <path d="M4 3 L19 12.5 L12.2 13.9 L15.6 20.6 L13 21.8 L9.6 15 L4.6 19.5 Z" fill="#0b1530" stroke="#fff" strokeWidth="1.4" strokeLinejoin="round" />
      </svg>
    </div>
  )
}

// ── Scène 6 · téléphones ──────────────────────────────────────────
function Phone({ k, route, cam, t, label, name }: { k: string; route: string; cam: Cam; t: number; label: string; name: string }) {
  return (
    <div className="absolute top-0 left-0" style={{ transformOrigin: '0 0', transform: `translate(${cam.ox - cam.cx * cam.s}px, ${cam.oy - cam.cy * cam.s}px) scale(${cam.s})`, opacity: cam.o, filter: cam.blur > 0.05 ? `blur(${cam.blur}px)` : undefined, visibility: cam.o < 0.001 ? 'hidden' : 'visible' }}>
      <div className="relative overflow-hidden rounded-[58px] border-[11px] border-white bg-[#f6f8fd] shadow-[0_50px_110px_-30px_rgba(10,63,208,0.5),0_0_0_1px_rgba(11,21,48,0.08)]" style={{ width: PHONE.w + 22, height: PHONE.h + 22 }}>
        <iframe ref={(el) => void (frames[k] = el)} src={appUrl(route)} title={k} className="pointer-events-none absolute inset-0 border-0" style={{ width: PHONE.w, height: PHONE.h }} />
        <div className="absolute top-2.5 left-1/2 h-[30px] w-[110px] -translate-x-1/2 rounded-full bg-[#0b1530]" />
        <Taps k={k} t={t} />
      </div>
      <div className="mt-6 text-center">
        <div className="text-[15px] font-semibold tracking-[0.12em] text-brand uppercase">{label}</div>
        <div className="mt-1 text-[20px] font-bold text-ink">{name}</div>
      </div>
    </div>
  )
}
function Taps({ k, t }: { k: string; t: number }) {
  const c = cursors[k]
  if (!c) return null
  return (
    <>
      {c.presses.map((pt, i) => {
        const p = (t - pt + 0.15) / 0.75
        if (p < 0 || p > 1) return null
        const pos = cursorAt(k, pt)
        return <span key={i} className="pointer-events-none absolute rounded-full bg-brand/25" style={{ left: pos.x + 11 - 28, top: pos.y + 11 - 28, width: 56, height: 56, transform: `scale(${0.4 + p})`, opacity: 1 - p }} />
      })}
    </>
  )
}

function Links({ t }: { t: number }) {
  const o = win(t, 42.4, 45.0, 0.6, 0.4)
  if (o <= 0) return null
  const dash = -t * 60
  const pts = [
    { x: 960, y: 610, label: 'Agence' },
    { x: 400, y: 600 },
    { x: 1520, y: 600 },
  ]
  return (
    <div className="pointer-events-none absolute inset-0" style={{ opacity: o }}>
      <svg width={W} height={H} className="absolute inset-0">
        {[1, 2].map((i) => (
          <path key={i} d={`M ${pts[0].x} ${pts[0].y} C ${(pts[0].x + pts[i].x) / 2} ${pts[0].y - 90}, ${(pts[0].x + pts[i].x) / 2} ${pts[i].y - 90}, ${pts[i].x} ${pts[i].y}`} fill="none" stroke="#1f6bff" strokeWidth="2.5" strokeDasharray="2 12" strokeLinecap="round" strokeDashoffset={dash} opacity={0.7} />
        ))}
      </svg>
      <div className="absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-full bg-white px-4 py-2 text-[16px] font-bold text-ink shadow-[0_14px_30px_-12px_rgba(10,63,208,0.5)]" style={{ left: 960, top: 610 }}>
        <Symbol size={22} glow={false} /> Agence
      </div>
    </div>
  )
}

// ── Scène 5 · Alerte → Action → Message → Suivi ───────────────────
function Pipeline({ t }: { t: number }) {
  const o = win(t, 29.8, 37.0, 0.5, 0.5)
  if (o <= 0) return null
  const steps: [string, number][] = [
    ['Alerte', 29.9],
    ['Action', 30.45],
    ['Message', 32.45],
    ['Suivi', 33.2],
  ]
  return (
    <div className="absolute bottom-[54px] left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-full bg-white/85 p-2 shadow-[0_24px_60px_-24px_rgba(10,63,208,0.55)] ring-1 ring-white backdrop-blur-xl" style={{ opacity: o, transform: `translate(-50%, ${(1 - o) * 20}px)` }}>
      {steps.map(([s, a], i) => {
        const on = prog(t, a, a + 0.35, easeOut)
        return (
          <div key={s} className="flex items-center gap-3">
            {i > 0 && (
              <span className="relative h-[3px] w-14 overflow-hidden rounded-full bg-[#dbe6fb]">
                <span className="absolute inset-y-0 left-0 rounded-full bg-brand" style={{ width: `${on * 100}%` }} />
              </span>
            )}
            <span className="flex items-center gap-2 rounded-full px-5 py-2.5 text-[18px] font-bold" style={{ background: `rgba(31,107,255,${on})`, color: on > 0.5 ? '#fff' : '#6b7591', transform: `scale(${1 + Math.sin(on * Math.PI) * 0.08})` }}>
              {s}
            </span>
          </div>
        )
      })}
    </div>
  )
}

// ── Textes ────────────────────────────────────────────────────────
type Line = { a: number; b: number; text: string; accent?: string[]; y: number; size: number; weight?: number; color?: string; max?: number }
const LINES: Line[] = [
  { a: 2.9, b: 5.95, text: 'Gérer des locations ne devrait pas vouloir dire gérer du chaos.', accent: ['chaos.'], y: 540, size: 68, max: 1250 },
  { a: 6.15, b: 7.9, text: 'Et si tout était réuni au même endroit ?', accent: ['même', 'endroit'], y: 110, size: 54 },
  { a: 8.0, b: 11.85, text: 'Une seule plateforme pour piloter votre gestion locative.', accent: ['piloter'], y: 110, size: 54 },
  { a: 12.25, b: 15.9, text: 'Tout votre portefeuille. Une seule vue.', accent: ['Une', 'seule', 'vue.'], y: 110, size: 54 },
  { a: 16.1, b: 19.8, text: 'Biens. Loyers. Documents. Actions.', accent: ['Actions.'], y: 110, size: 54 },
  { a: 20.2, b: 23.5, text: 'Plus besoin de chercher ce qui nécessite votre attention.', accent: ['attention.'], y: 110, size: 52 },
  { a: 25.3, b: 29.0, text: 'LocMate vous montre où agir.', accent: ['où', 'agir.'], y: 110, size: 56 },
  { a: 33.6, b: 36.9, text: 'Moins d’administratif. Plus de pilotage.', accent: ['Plus', 'de', 'pilotage.'], y: 110, size: 56 },
  { a: 38.0, b: 40.5, text: 'Le propriétaire sait ce qu’il se passe.', accent: ['propriétaire'], y: 108, size: 52 },
  { a: 40.65, b: 42.45, text: 'Le locataire aussi.', accent: ['locataire'], y: 108, size: 52 },
  { a: 42.6, b: 44.9, text: 'Sans multiplier les appels et les e-mails.', accent: [], y: 108, size: 52 },
  { a: 45.2, b: 48.5, text: 'Une gestion locative centralisée.', accent: ['centralisée.'], y: 100, size: 52 },
  { a: 48.6, b: 51.95, text: 'Plus simple. Plus fluide. Plus proactive.', accent: ['Plus', 'proactive.'], y: 100, size: 52 },
  { a: 52.4, b: 56.75, text: 'La gestion locative, sans la charge mentale qui va avec.', accent: ['sans', 'la', 'charge', 'mentale'], y: 500, size: 74, max: 1300 },
  { a: 54.5, b: 56.75, text: 'Centraliser. Automatiser. Piloter.', y: 690, size: 30, weight: 600, color: '#6b7591' },
]

function Captions({ t }: { t: number }) {
  const veil = Math.max(win(t, 8.0, 37.0, 0.6, 0.6), win(t, 37.8, 52.0, 0.4, 0.4)) * 0.95
  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[230px] bg-gradient-to-b from-[#f6f8fd] via-[#f6f8fd]/85 to-transparent" style={{ opacity: veil }} />
      {LINES.map((l, i) => (
        <Caption key={i} t={t} l={l} />
      ))}
    </>
  )
}
function Caption({ t, l }: { t: number; l: Line }) {
  if (t < l.a - 0.05 || t > l.b + 0.05) return null
  const words = l.text.split(' ')
  const out = prog(t, l.b - 0.4, l.b, easeIn)
  return (
    <div className="pointer-events-none absolute left-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-wrap justify-center text-center leading-[1.12] tracking-[-0.035em]" style={{ top: l.y, width: l.max ?? 1600, fontSize: l.size, fontWeight: l.weight ?? 800, color: l.color ?? '#0b1530', opacity: 1 - out, filter: out > 0 ? `blur(${out * 8}px)` : undefined, columnGap: '0.26em' }}>
      {words.map((w, i) => {
        const p = prog(t, l.a + i * 0.075, l.a + i * 0.075 + 0.5, easeSoft)
        const acc = l.accent?.includes(w)
        return (
          <span key={i} className={acc ? 'wordmark-mate' : undefined} style={{ display: 'inline-block', opacity: p, transform: `translateY(${(1 - p) * 22}px)`, filter: p < 1 ? `blur(${(1 - p) * 10}px)` : undefined }}>
            {w}
          </span>
        )
      })}
    </div>
  )
}

// ── Scène 9 · logo ────────────────────────────────────────────────
function Outro({ t }: { t: number }) {
  if (t < 56.6) return null
  const bg = prog(t, 56.6, 57.3)
  const d1 = prog(t, 57.0, 57.9, easeInOut)
  const d2 = prog(t, 57.35, 58.2, easeInOut)
  const tail = prog(t, 57.9, 58.4, easeSoft)
  const dot = prog(t, 58.15, 58.6, easeSoft)
  const fill = prog(t, 57.8, 58.4)
  const word = prog(t, 58.2, 58.9, easeSoft)
  const tag = prog(t, 58.75, 59.4, easeSoft)
  const lift = prog(t, 58.1, 58.9, easeInOut)
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center" style={{ background: `rgba(246,248,253,${bg})` }}>
      <div className="absolute rounded-full bg-[#cfe0ff] blur-[140px]" style={{ width: 900, height: 600, opacity: bg * 0.8 }} />
      <div className="relative flex flex-col items-center" style={{ transform: `translateY(${-lift * 20}px)` }}>
        <div className="flex items-center gap-7">
          <svg width="150" height="150" viewBox="0 0 64 64" fill="none" className="overflow-visible">
            <defs>
              <linearGradient id="oa" gradientUnits="userSpaceOnUse" x1="4" y1="18.5" x2="28" y2="50.5"><stop offset="0" stopColor="#2f8dff" /><stop offset="0.24" stopColor="#1b6dff" /><stop offset="0.26" stopColor="#0f4ade" /><stop offset="1" stopColor="#05229a" /></linearGradient>
              <linearGradient id="ob" gradientUnits="userSpaceOnUse" x1="36" y1="10" x2="56" y2="52"><stop offset="0" stopColor="#6fcbff" /><stop offset="0.5" stopColor="#3aa6ff" /><stop offset="1" stopColor="#1c86ff" /></linearGradient>
              <linearGradient id="oc" gradientUnits="userSpaceOnUse" x1="18" y1="45" x2="49" y2="57"><stop offset="0" stopColor="#1b63f5" /><stop offset="0.55" stopColor="#3a9dff" /><stop offset="1" stopColor="#5ec2ff" /></linearGradient>
            </defs>
            <path d="M33 50.5 L14 50.5 Q9.5 50.5 9.5 46 L9.5 26.2 Q9.5 24 11.3 22.8 L30 10.6 Q32 9.3 34 10.6 L38 13.2" stroke="url(#oa)" strokeWidth="11" strokeLinejoin="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - d1} />
            <path d="M36.5 12.2 L52.7 22.8 Q54.5 24 54.5 26.2 L54.5 48.5" stroke="url(#ob)" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - d2} opacity={d2 > 0 ? 1 : 0} />
            <path d="M16.5 44.6 Q16.8 44 17.6 44 L37.6 44 Q39.6 44 41.3 45.1 L47.6 50.9 A5 5 0 0 1 43 59.7 L34.6 57 Q33.4 56.6 32.4 55.9 L17.8 46.2 Q16.3 45.5 16.5 44.6 Z" fill="url(#oc)" style={{ opacity: tail * fill, transform: `translate(${(1 - tail) * -6}px, ${(1 - tail) * -4}px)` }} />
            <circle cx="32" cy="34" r="7" fill="#1f7bff" style={{ transformOrigin: '32px 34px', transform: `scale(${dot})` }} />
          </svg>
          <div className="text-[118px] font-extrabold tracking-[-0.045em]" style={{ opacity: word, transform: `translateX(${(1 - word) * -24}px)`, filter: word < 1 ? `blur(${(1 - word) * 10}px)` : undefined }}>
            <span className="text-navy">Loc</span>
            <span className="wordmark-mate">Mate</span>
          </div>
        </div>
        <div className="mt-8 text-[34px] font-semibold tracking-[-0.02em] text-body" style={{ opacity: tag, transform: `translateY(${(1 - tag) * 14}px)` }}>
          Le nouveau cockpit de la gestion locative.
        </div>
      </div>
    </div>
  )
}


