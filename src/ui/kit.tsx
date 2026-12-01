import mateBase from '../assets/mate-base.png'
import { clsx } from 'clsx'
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from 'motion/react'
import { X } from 'lucide-react'
import { forwardRef, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { createPortal } from 'react-dom'
import { initials } from '../lib/format'

export const cn = clsx
export type Tone = 'neutral' | 'ok' | 'warn' | 'crit' | 'brand'

// ── Marque ────────────────────────────────────────────────────────
/** LocMate, le nuage : il apparaît là où LocMate lit, calcule, prépare ou a fait quelque chose. Seuls les yeux changent. */
export type MateMood = 'neutre' | 'content' | 'clin' | 'regarde' | 'concentre' | 'surpris' | 'repos'
export function Mate({ width = 48, mood = 'neutre', className }: { width?: number; mood?: MateMood; className?: string }) {
  const L = 441, R = 604, Y = 319, C = '#0b2f80'
  const bar = (cx: number, dx = 0, dy = 0, h = 112, w = 54) => <rect key={cx} x={cx + dx - w / 2} y={Y + dy - h / 2} width={w} height={h} rx={Math.min(w, h) / 2} fill={C} />
  const arc = (cx: number) => <path key={cx} d={`M${cx - 34} 350 Q${cx} 262 ${cx + 34} 350`} fill="none" stroke={C} strokeWidth="32" strokeLinecap="round" />
  const eyes =
    mood === 'content' ? [arc(L), arc(R)]
    : mood === 'clin' ? [bar(L), arc(R)]
    : mood === 'regarde' ? [bar(L, 46), bar(R, 46)]
    : mood === 'concentre' ? [bar(L, 0, 6, 62), bar(R, 0, 6, 62)]
    : mood === 'surpris' ? [<circle key="l" cx={L} cy={Y} r="40" fill={C} />, <circle key="r" cx={R} cy={Y} r="40" fill={C} />]
    : mood === 'repos' ? [bar(L, 0, 20, 26, 70), bar(R, 0, 20, 26, 70)]
    : [bar(L), bar(R)]
  const h = Math.round((width * 620) / 1032)
  return (
    <span className={cn('relative inline-block shrink-0', className)} style={{ width, height: h }} aria-label="LocMate">
      <img src={mateBase} alt="" className="absolute inset-0 h-full w-full" draggable={false} />
      <svg viewBox="0 0 1032 620" className="absolute inset-0 h-full w-full">{eyes}</svg>
    </span>
  )
}

/**
 * Symbole LocMate en vectoriel : maison en ruban bleu dont le pied se replie
 * en loupe, avec un point au centre (logo fourni, redessiné pour rester net).
 */
/** Le symbole maison accompagne le nom « LocMate ». Passer à `false` pour essayer le nom seul. */
const SYMBOL_BESIDE_NAME = true
/** Logo : le nuage LocMate à la place de la maison. */
const CLOUD_LOGO = true

export function Symbol({ size = 28, className, glow = true, beside }: { size?: number; className?: string; glow?: boolean; beside?: boolean }) {
  // Le logo est désormais le nuage LocMate (l'ancien symbole maison reste ci-dessous, non affiché)
  if (beside && !SYMBOL_BESIDE_NAME) return null
  if (CLOUD_LOGO) return <Mate width={Math.round(size * 1.4)} className={className} />
  const id = useId().replace(/:/g, '')
  const u = (k: string) => `url(#${k}${id})`
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" className={cn('shrink-0 overflow-visible', className)} aria-label="LocMate">
      <defs>
        <linearGradient id={`a${id}`} gradientUnits="userSpaceOnUse" x1="4" y1="18.5" x2="28" y2="50.5">
          <stop offset="0" stopColor="#2f8dff" />
          <stop offset="0.24" stopColor="#1b6dff" />
          <stop offset="0.26" stopColor="#0f4ade" />
          <stop offset="1" stopColor="#05229a" />
        </linearGradient>
        <linearGradient id={`b${id}`} gradientUnits="userSpaceOnUse" x1="36" y1="10" x2="56" y2="52">
          <stop offset="0" stopColor="#6fcbff" />
          <stop offset="0.5" stopColor="#3aa6ff" />
          <stop offset="1" stopColor="#1c86ff" />
        </linearGradient>
        <linearGradient id={`c${id}`} gradientUnits="userSpaceOnUse" x1="18" y1="45" x2="49" y2="57">
          <stop offset="0" stopColor="#1b63f5" />
          <stop offset="0.55" stopColor="#3a9dff" />
          <stop offset="1" stopColor="#5ec2ff" />
        </linearGradient>
        <linearGradient id={`d${id}`} gradientUnits="userSpaceOnUse" x1="26" y1="27" x2="38" y2="41">
          <stop offset="0" stopColor="#2a8cff" />
          <stop offset="1" stopColor="#136cf5" />
        </linearGradient>
        <radialGradient id={`h${id}`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#2f6dff" stopOpacity="0.45" />
          <stop offset="1" stopColor="#2f6dff" stopOpacity="0" />
        </radialGradient>
      </defs>
      {glow && <ellipse cx="32" cy="61.5" rx="25" ry="3" fill={u('h')} />}
      <path d="M33 50.5 L14 50.5 Q9.5 50.5 9.5 46 L9.5 26.2 Q9.5 24 11.3 22.8 L30 10.6 Q32 9.3 34 10.6 L38 13.2" stroke={u('a')} strokeWidth="11" strokeLinejoin="round" />
      <path d="M36.5 12.2 L52.7 22.8 Q54.5 24 54.5 26.2 L54.5 48.5" stroke={u('b')} strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M16.5 44.6 Q16.8 44 17.6 44 L37.6 44 Q39.6 44 41.3 45.1 L47.6 50.9 A5 5 0 0 1 43 59.7 L34.6 57 Q33.4 56.6 32.4 55.9 L17.8 46.2 Q16.3 45.5 16.5 44.6 Z" fill={u('c')} />
      <circle cx="32" cy="34" r="7" fill={u('d')} />
    </svg>
  )
}

/** Wordmark : « Loc » plein, « Mate » en dégradé bleu — comme le logo. */
export function Wordmark({ dark, className }: { dark?: boolean; className?: string }) {
  return (
    <span className={cn('font-extrabold tracking-[-0.03em]', className)}>
      <span className={dark ? 'text-white' : 'text-navy'}>Loc</span>
      <span className={dark ? 'bg-gradient-to-r from-[#5b9bff] to-[#9fd0ff] bg-clip-text text-transparent' : 'wordmark-mate'}>Mate</span>
    </span>
  )
}

/** Conservé pour compatibilité : le symbole seul, sans cadre. */
export function SymbolTile({ size = 30 }: { size?: number }) {
  return <Symbol size={size} />
}

// ── Bouton ────────────────────────────────────────────────────────
type Variant = 'brand' | 'white' | 'secondary' | 'ghost' | 'dark' | 'danger'
interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: 'sm' | 'md' | 'lg'
  icon?: ReactNode
  iconRight?: ReactNode
  loading?: boolean
}
export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button({ variant = 'secondary', size = 'md', icon, iconRight, loading, className, children, disabled, ...rest }, ref) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        'lm-btn inline-flex shrink-0 items-center justify-center gap-2 rounded-xl font-semibold whitespace-nowrap transition-all duration-150 select-none active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40',
        { sm: 'h-8 px-3 text-[13px]', md: 'h-10 px-4.5 text-[14px]', lg: 'h-12 px-5.5 text-[15px]' }[size],
        {
          brand: 'lm-brand text-white',
          white: 'bg-white text-navy shadow-[0_8px_24px_-10px_rgba(0,0,0,0.4)] hover:bg-frost',
          secondary: 'border border-[#dfe4ee] bg-white text-ink hover:border-[#bcd0f7] hover:bg-frost/60',
          ghost: 'lm-ghost text-brand hover:bg-frost',
          dark: 'bg-navy text-white hover:bg-navy-2',
          danger: 'border border-crit/20 bg-crit-bg text-crit hover:border-crit/40',
        }[variant],
        className,
      )}
      {...rest}
    >
      {loading ? <Spinner /> : icon}
      {children}
      {iconRight}
    </button>
  )
})

export function Spinner({ className }: { className?: string }) {
  return (
    <svg className={cn('h-4 w-4 animate-spin', className)} viewBox="0 0 16 16" fill="none">
      <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeOpacity="0.2" strokeWidth="2" />
      <path d="M14.5 8A6.5 6.5 0 0 0 8 1.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

// ── Statut ────────────────────────────────────────────────────────
const tones: Record<Tone, string> = { neutral: 'st-neutral', ok: 'st-ok', warn: 'st-warn', crit: 'st-crit', brand: 'st-brand' }
const dots: Record<Tone, string> = { neutral: 'bg-faint', ok: 'bg-ok', warn: 'bg-warn', crit: 'bg-crit', brand: 'bg-brand' }
export function Status({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn('lm-status inline-flex h-[26px] shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-semibold whitespace-nowrap', tones[tone], className)}>
      <span className={cn('lm-dot h-1.5 w-1.5 rounded-full', dots[tone])} />
      {children}
    </span>
  )
}

export function Avatar({ name, size = 36, hue = 220, square }: { name: string; size?: number; hue?: number; square?: boolean }) {
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center font-semibold', square ? 'rounded-xl' : 'rounded-full')}
      style={{ width: size, height: size, fontSize: size * 0.36, background: `hsl(${hue} 70% 96%)`, color: `hsl(${hue} 45% 32%)`, boxShadow: `inset 0 0 0 1px hsl(${hue} 60% 90%)` }}
    >
      {initials(name)}
    </span>
  )
}

// ── Changement d'onglet sans saut de page ─────────────────────────
/**
 * Quand on change d'onglet, l'ancien contenu disparaît et la page raccourcit un instant : le navigateur remontait alors en haut.
 * On fige la hauteur le temps de la transition (la position reste où elle est), puis, si la barre d'onglets est basse
 * dans l'écran, on la remonte en douceur juste sous l'en-tête pour montrer le nouvel onglet.
 */
function scrollerOf(el: HTMLElement): HTMLElement {
  for (let n = el.parentElement; n; n = n.parentElement) {
    const o = getComputedStyle(n).overflowY
    if ((o === 'auto' || o === 'scroll') && n.scrollHeight > n.clientHeight) return n
  }
  return (document.scrollingElement as HTMLElement) ?? document.documentElement
}
export function keepTabInView(bar: HTMLElement | null) {
  if (!bar) return
  const sc = scrollerOf(bar)
  const inner = (sc === document.scrollingElement ? document.body : sc.firstElementChild) as HTMLElement | null
  if (inner) inner.style.minHeight = `${sc.scrollHeight}px`
  const before = sc.scrollTop
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      sc.scrollTop = before
      const viewTop = sc === document.scrollingElement ? 0 : sc.getBoundingClientRect().top
      const offset = bar.getBoundingClientRect().top - viewTop
      if (offset > sc.clientHeight * 0.45) sc.scrollTo({ top: Math.max(0, sc.scrollTop + offset - 92), behavior: 'smooth' })
      // Contenu plus court que l'écran : on garde juste assez de hauteur pour ne pas faire sauter la page (réinitialisé au changement de page)
      setTimeout(() => inner && (inner.style.minHeight = `${sc.scrollTop + sc.clientHeight}px`), 700)
    }),
  )
}

// ── Pilules de filtre (style KYC Flow) ────────────────────────────
export function Pills<T extends string>({ value, onChange, items, dark }: { value: T; onChange: (v: T) => void; items: { value: T; label: ReactNode; count?: number }[]; dark?: boolean }) {
  const pill = useId()
  const bar = useRef<HTMLDivElement>(null)
  return (
    <div ref={bar} className="flex flex-wrap gap-2">
      {items.map((it) => {
        const on = it.value === value
        return (
          <button
            key={it.value}
            onClick={() => it.value !== value && (keepTabInView(bar.current), onChange(it.value))}
            className={cn(
              'relative inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-[14px] font-semibold transition-colors duration-200',
              on ? (dark ? 'border-white text-navy' : 'border-navy text-white') : dark ? 'border-white/15 text-white/70 hover:text-white' : 'border-[#dfe4ee] bg-white text-ink hover:border-line-strong',
            )}
          >
            {on && <motion.span layoutId={pill} className={cn('absolute -inset-px rounded-full', dark ? 'bg-white' : 'bg-navy')} transition={{ type: 'spring', stiffness: 520, damping: 40 }} />}
            <span className="relative">{it.label}</span>
            {it.count !== undefined && <span className={cn('num relative ml-0.5 text-[13px]', on ? 'opacity-70' : 'text-[#6b7487]')}>{it.count}</span>}
          </button>
        )
      })}
    </div>
  )
}

/** Second niveau de navigation : sélecteur discret, sous les onglets principaux. */
export function Seg<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { value: T; label: ReactNode; count?: number }[] }) {
  const pill = useId()
  const bar = useRef<HTMLDivElement>(null)
  return (
    <div ref={bar} className="inline-flex max-w-full flex-wrap gap-1 rounded-full bg-[#eef1f6] p-1">
      {items.map((it) => {
        const on = it.value === value
        return (
          <button key={it.value} onClick={() => it.value !== value && (keepTabInView(bar.current), onChange(it.value))} className={cn('relative inline-flex h-[30px] items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition-colors', on ? 'text-ink' : 'text-muted hover:text-ink')}>
            {on && <motion.span layoutId={pill} className="absolute inset-0 rounded-full bg-white shadow-[0_1px_2px_rgba(11,21,48,0.08)]" transition={{ type: 'spring', stiffness: 520, damping: 40 }} />}
            <span className="relative">{it.label}</span>
            {!!it.count && <span className="num relative rounded-full bg-[#fde8e8] px-1.5 text-[11px] font-bold text-[#b42318]">{it.count}</span>}
          </button>
        )
      })}
    </div>
  )
}

// ── Formulaires ───────────────────────────────────────────────────
const inputCls = 'lm-input h-10 w-full rounded-xl border border-[#dfe4ee] bg-white px-3.5 text-[14px] text-ink outline-none transition placeholder:text-faint hover:border-[#bcd0f7] focus:border-brand focus:ring-4 focus:ring-brand/12'
export function Field({ label, hint, children, className }: { label: ReactNode; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cn('block', className)}>
      <span className="mb-2 block text-[13px] font-semibold text-body">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-[12.5px] text-muted">{hint}</span>}
    </label>
  )
}
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { suffix?: string }>(function Input({ className, suffix, ...rest }, ref) {
  return (
    <div className="relative">
      <input ref={ref} className={cn(inputCls, suffix && 'pr-12', className)} {...rest} />
      {suffix && <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-[14px] font-medium text-muted">{suffix}</span>}
    </div>
  )
})
export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select className={cn(inputCls, 'appearance-none pr-10', className)} {...rest}>
        {children}
      </select>
      <svg className="pointer-events-none absolute top-1/2 right-4 h-3.5 w-3.5 -translate-y-1/2 text-muted" viewBox="0 0 12 12" fill="none">
        <path d="M3 4.5 6 7.5 9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  )
}
export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(inputCls, 'h-auto py-3 leading-relaxed', className)} {...rest} />
}

// ── Nombres animés ────────────────────────────────────────────────
export function Count({ value, format, className }: { value: number; format: (n: number) => string; className?: string }) {
  // À l'arrivée, le chiffre défile depuis 60 % de sa valeur (court, lisible) ; ensuite il suit les changements
  const mv = useMotionValue(value * 0.6)
  const text = useTransform(mv, (v) => format(v))
  useEffect(() => {
    const c = animate(mv, value, { duration: 1.1, ease: [0.16, 1, 0.3, 1] })
    return c.stop
  }, [value])
  return <motion.span className={cn('num', className)}>{text}</motion.span>
}

export function Bar({ value, className, tone = 'brand' }: { value: number; className?: string; tone?: 'brand' | 'ok' }) {
  return (
    <div className={cn('h-1.5 overflow-hidden rounded-full bg-line', className)}>
      <motion.div className={cn('h-full rounded-full', tone === 'ok' ? 'bg-ok' : 'bg-gradient-to-r from-electric to-sky')} initial={{ width: 0 }} animate={{ width: `${Math.min(100, value)}%` }} transition={{ duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }} />
    </div>
  )
}

export function Note({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('text-[12.5px] leading-relaxed text-faint', className)}>{children}</p>
}

// ── Superpositions ────────────────────────────────────────────────
// Échap ferme seulement la fenêtre du dessus (un aperçu ouvert par-dessus une fenêtre ne ferme pas les deux)
const escStack: object[] = []
export function useEsc(open: boolean, close: () => void) {
  const ref = useRef(close)
  ref.current = close
  useEffect(() => {
    if (!open) return
    const me = {}
    escStack.push(me)
    const h = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || escStack.at(-1) !== me) return
      e.stopImmediatePropagation()
      ref.current()
    }
    window.addEventListener('keydown', h)
    return () => {
      window.removeEventListener('keydown', h)
      const i = escStack.indexOf(me)
      if (i >= 0) escStack.splice(i, 1)
    }
  }, [open])
}

export function Sheet({ open, onClose, children, width = 560, title, subtitle, footer }: { open: boolean; onClose: () => void; children: ReactNode; width?: number; title?: ReactNode; subtitle?: ReactNode; footer?: ReactNode }) {
  useEsc(open, onClose)
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60]">
          <motion.div className="absolute inset-0 bg-navy/25 backdrop-blur-[3px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.aside
            className="absolute top-3 right-3 bottom-3 flex max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-[28px] bg-white shadow-[var(--shadow-float)]"
            style={{ width }}
            initial={{ x: 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 30, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 36 }}
          >
            <header className="flex items-start justify-between gap-4 px-8 pt-7 pb-5">
              <div className="min-w-0">
                {title && <h2 className="text-[24px] font-extrabold tracking-[-0.02em]">{title}</h2>}
                {subtitle && <p className="mt-1 text-[14px] text-muted">{subtitle}</p>}
              </div>
              <button onClick={onClose} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-frost hover:text-ink">
                <X size={18} />
              </button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto px-8 pb-8">{children}</div>
            {footer && <footer className="flex items-center justify-end gap-3 border-t border-line px-8 py-5">{footer}</footer>}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

export function Dialog({ open, onClose, children, width = 480 }: { open: boolean; onClose: () => void; children: ReactNode; width?: number }) {
  useEsc(open, onClose)
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
          <motion.div className="absolute inset-0 bg-navy/30 backdrop-blur-[3px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div className="relative w-full overflow-hidden rounded-[28px] bg-white p-8 shadow-[var(--shadow-float)]" style={{ maxWidth: width }} initial={{ opacity: 0, y: 10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }} transition={{ type: 'spring', stiffness: 420, damping: 34 }}>
            <button onClick={onClose} className="absolute top-5 right-5 flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-frost hover:text-ink">
              <X size={18} />
            </button>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

export function Menu({ trigger, children, align = 'right', width = 240, up }: { trigger: (toggle: () => void) => ReactNode; children: (close: () => void) => ReactNode; align?: 'left' | 'right'; width?: number; up?: boolean }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open])
  return (
    <div ref={ref} className="relative">
      {trigger(() => setOpen((v) => !v))}
      <AnimatePresence>
        {open && (
          <motion.div className={cn('absolute z-50 rounded-2xl', up ? 'bottom-full mb-2' : 'top-full mt-2', 'border border-line bg-white p-1.5 shadow-[var(--shadow-float)]', align === 'right' ? 'right-0' : 'left-0')} style={{ width }} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.14 }}>
            {children(() => setOpen(false))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
export function MenuItem({ icon, children, onClick, hint }: { icon?: ReactNode; children: ReactNode; onClick?: () => void; hint?: string }) {
  return (
    <button onClick={onClick} className="flex h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-[14px] font-medium text-ink hover:bg-frost">
      {icon && <span className="text-muted">{icon}</span>}
      <span className="flex-1">{children}</span>
      {hint && <span className="text-[12px] text-faint">{hint}</span>}
    </button>
  )
}
