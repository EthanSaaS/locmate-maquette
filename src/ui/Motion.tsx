import { animate, motion, useMotionValue, useTransform, AnimatePresence } from 'motion/react'
import { Check } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { cn } from './kit'

/**
 * Retour d'action sur place : le bouton devient une coche, puis l'action s'applique.
 * Pas de message en haut de l'écran pour un geste dont l'effet se voit déjà.
 */
export function DoneButton({ onDone, label = 'Fait', className, delay = 550, testId }: { onDone: () => void; label?: string; className?: string; delay?: number; testId?: string }) {
  const [done, setDone] = useState(false)
  return (
    <motion.button
      layout
      data-testid={testId}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation()
        if (done) return
        setDone(true)
        setTimeout(onDone, delay)
      }}
      className={cn('inline-flex h-8 min-w-[52px] shrink-0 items-center justify-center rounded-full px-3 text-[12px] font-semibold shadow-sm transition-colors', done ? 'bg-ok text-white' : 'bg-white text-ink hover:bg-frost', className)}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {done ? (
          <motion.span key="ok" initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 520, damping: 20 }} className="flex">
            <Check size={15} strokeWidth={3} />
          </motion.span>
        ) : (
          <motion.span key="label" exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.12 }}>
            {label}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  )
}

/**
 * Ligne de liste à faire glisser vers la gauche pour la marquer comme faite (téléphone).
 * Le toucher simple garde son effet (ouvrir) ; un glissement ne déclenche jamais l'ouverture.
 */
export function SwipeRow({ children, onSwipe, label = 'Fait', testId, tone = 'bg-ok', onLater, laterLabel = 'Plus tard' }: { children: ReactNode; onSwipe: () => void; label?: string; testId?: string; tone?: string; onLater?: () => void; laterLabel?: string }) {
  const x = useMotionValue(0)
  const reveal = useTransform(x, [-110, -24, 0], [1, 0.35, 0])
  const revealLater = useTransform(x, [0, 24, 110], [0, 0.35, 1])
  const scale = useTransform(x, [-110, -40], [1, 0.6])
  const moved = useRef(false)
  const [out, setOut] = useState<null | 'done' | 'later'>(null)
  return (
    <motion.div initial={false} animate={out ? { height: 0, opacity: 0, marginTop: 0 } : { height: 'auto', opacity: 1 }} transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }} onAnimationComplete={() => (out === 'done' ? onSwipe() : out === 'later' && onLater?.())} className="relative overflow-hidden rounded-[20px]" data-testid={testId}>
      <motion.div style={{ opacity: reveal }} className={`absolute inset-0 flex items-center justify-end gap-1.5 rounded-[20px] ${tone} pr-5 text-[13px] font-semibold text-white`}>
        <motion.span style={{ scale }} className="flex items-center gap-1.5">
          <Check size={16} strokeWidth={3} /> {label}
        </motion.span>
      </motion.div>
      {onLater && (
        <motion.div style={{ opacity: revealLater }} className="absolute inset-0 flex items-center justify-start rounded-[20px] bg-[#5b6478] pl-5 text-[13px] font-semibold text-white">
          {laterLabel}
        </motion.div>
      )}
      <motion.div
        drag="x"
        dragDirectionLock
        dragConstraints={{ left: -160, right: onLater ? 160 : 0 }}
        dragElastic={{ left: 0.15, right: onLater ? 0.15 : 0 }}
        style={{ x }}
        onDragStart={() => (moved.current = true)}
        onDragEnd={(_, i) => {
          setTimeout(() => (moved.current = false), 50)
          if (i.offset.x < -90 || i.velocity.x < -650) animate(x, -480, { duration: 0.18 }).then(() => setOut('done'))
          else if (onLater && (i.offset.x > 90 || i.velocity.x > 650)) animate(x, 480, { duration: 0.18 }).then(() => setOut('later'))
          else animate(x, 0, { type: 'spring', stiffness: 500, damping: 34 })
        }}
        onClickCapture={(e) => {
          if (moved.current) (e.stopPropagation(), e.preventDefault())
        }}
        className="relative touch-pan-y"
      >
        {children}
      </motion.div>
    </motion.div>
  )
}
