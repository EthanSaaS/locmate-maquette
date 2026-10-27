import { AnimatePresence, motion } from 'motion/react'
import { Bell, CalendarDays, Check, FileText, MessageCircle, Wallet, Wrench, X } from 'lucide-react'
import { TODAY, addDays } from '../data/seed'
import { usePlanEvents } from '../lib/planning'
import { useState } from 'react'
import type { Notif } from '../data/extra'
import { notifAllowed, useStore } from '../store/store'
import { Symbol, cn } from './kit'

/** Notifications d'un rôle (et d'une personne pour locataire et propriétaire). */
export function useNotifs(role: Notif['role'], to?: string) {
  const all = useStore((s) => s.notifications)
  const plan = useStore((s) => s.agency.plan)
  return all.filter((n) => n.role === role && (!n.to || !to || n.to === to) && notifAllowed(plan, n))
}

/**
 * Cloche + centre de notifications dans l'application.
 * Le panneau se place sur toute la hauteur du téléphone (premier parent positionné).
 */
export function NotifBell({ role, to, onOpen, size = 36 }: { role: Notif['role']; to?: string; onOpen: (n: Notif) => void; size?: number }) {
  const [open, setOpen] = useState(false)
  const list = useNotifs(role, to)
  const unread = list.filter((n) => !n.read).length
  const read = useStore((s) => s.readNotif)
  const readAll = useStore((s) => s.readAllNotifs)
  return (
    <>
      <button onClick={() => setOpen(true)} aria-label="Notifications" className="relative flex items-center justify-center rounded-full bg-white shadow-sm" style={{ width: size, height: size }}>
        <Bell size={size > 38 ? 17 : 15} />
        {unread > 0 && <span className="absolute -top-0.5 -right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-white bg-[#ff3b30] px-1 text-[10px] font-bold text-white">{unread}</span>}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.2 }} className="absolute inset-0 z-[55] flex flex-col bg-mist">
            <div className="flex items-center justify-between border-b border-line bg-white/90 px-5 pt-5 pb-3 backdrop-blur md:pt-14">
              <div>
                <div className="text-[19px] font-bold tracking-[-0.02em]">Notifications</div>
                <div className="text-[12px] text-muted">{unread ? `${unread} non lue${unread > 1 ? 's' : ''}` : 'Tout est lu'}</div>
              </div>
              <div className="flex items-center gap-3">
                {unread > 0 && (
                  <button onClick={() => readAll(role, to)} className="text-[12.5px] font-semibold text-brand">
                    Tout lire
                  </button>
                )}
                <button onClick={() => setOpen(false)} className="flex h-9 w-9 items-center justify-center rounded-full bg-mist">
                  <X size={17} />
                </button>
              </div>
            </div>
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-4 pb-10">
              {!list.length && <div className="py-16 text-center text-[13.5px] text-muted">Aucune notification pour l’instant.</div>}
              {list.map((n) => (
                <button key={n.id} onClick={() => (read(n.id), setOpen(false), onOpen(n))} className={cn('flex w-full items-start gap-3 rounded-[18px] p-3.5 text-left', n.read ? 'bg-white/60' : 'bg-white shadow-[var(--shadow-card)]')}>
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-frost">
                    <Symbol size={20} glow={false} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className={cn('truncate text-[13.5px]', n.read ? 'font-medium' : 'font-bold')}>{n.title}</span>
                      <span className="shrink-0 text-[11px] text-faint">{n.at}</span>
                    </span>
                    <span className="mt-0.5 block text-[12.5px] leading-snug text-muted">{n.body}</span>
                  </span>
                  {!n.read && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-brand" />}
                </button>
              ))}
              <div className="pt-3 text-center text-[11px] text-faint">Notifications de démonstration · aucun envoi push réel</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

/** Petite icône du type de notification, devant le titre. */
function NotifIcon({ n }: { n: Notif }) {
  const t = `${n.title} ${n.body}`.toLowerCase()
  const I = /devis|avis|relevé|quittance|document|pdf|facture/.test(t) ? FileText : /payé|paiement|versement|viré|loyer|règlement/.test(t) ? Wallet : /rendez-vous|programmée|intervention prévue|état des lieux|passage/.test(t) ? CalendarDays : /message/.test(t) ? MessageCircle : /validé|terminée|résolu|confirm/.test(t) ? Check : n.ticketId ? Wrench : Bell
  return <I size={14} strokeWidth={2.2} className="shrink-0" />
}

/** Widget du calendrier sur l'écran verrouillé : le prochain rendez-vous, ou la décision attendue (propriétaire). */
function LockWidget({ role, to }: { role: Notif['role']; to?: string }) {
  const me = useStore((s) => s.meId)
  const appts = useStore((s) => s.appointments)
  const tickets = useStore((s) => s.tickets)
  const lots = useStore((s) => s.lots)
  const events = usePlanEvents()
  const now = `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`
  const inMin = (d: string, h: string) => {
    if (d !== TODAY) return d === addDays(TODAY, 1) ? 'DEMAIN' : new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' }).toUpperCase()
    const m = Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5)) - (Number(now.slice(0, 2)) * 60 + Number(now.slice(3, 5)))
    return m <= 0 ? 'EN COURS' : m < 60 ? `DANS ${m} MIN` : `AUJOURD’HUI`
  }
  let w: { label: string; title: string; sub: string; more?: string } | null = null
  if (role === 'agence') {
    const list = events.filter((e) => e.start && (e.replacedBy ?? e.assigneeId ?? me) === me && (e.date > TODAY || (e.date === TODAY && (e.end ?? e.start!) > now))).sort((a, b) => a.date.localeCompare(b.date) || a.start!.localeCompare(b.start!))
    if (list[0]) w = { label: inMin(list[0].date, list[0].start!), title: `${list[0].start} · ${list[0].title}`, sub: list[0].sub, more: list.slice(1, 3).filter((e) => e.date === list[0].date).map((e) => `${e.start} ${e.title.toLowerCase()}`).join(' · ') || undefined }
  } else if (role === 'locataire') {
    const lot = lots.find((l) => l.tenantId === to)
    const a = appts.filter((x) => x.tenantId === to && x.status === 'prevu' && x.date >= TODAY).sort((x, y) => x.date.localeCompare(y.date))[0]
    const iv = tickets.find((t) => t.lotId === lot?.id && t.intervention && (t.stage === 'programme' || t.stage === 'en_cours'))
    if (iv && (!a || iv.intervention!.date <= a.date)) w = { label: inMin(iv.intervention!.date, iv.intervention!.time), title: `${iv.intervention!.time} · Passage de l’artisan`, sub: iv.title, more: 'Ouvrir l’accès ou laisser les clés à la loge' }
    else if (a) w = { label: inMin(a.date, a.start), title: `${a.start} · ${a.title}`, sub: 'Avec votre agence' }
  } else {
    const own = lots.filter((l) => l.ownerId === to).map((l) => l.id)
    const t = tickets.find((x) => own.includes(x.lotId) && x.approval?.status === 'demandee')
    const q = t?.quotes?.[t.chosen ?? 0]
    if (t) w = { label: 'À DÉCIDER', title: `Devis · ${q ? `${q.amount.toLocaleString('fr-FR')} €` : t.title}`, sub: t.title }
  }
  if (!w) return null
  return (
    <div className="rounded-[22px] px-4 py-3.5" style={{ background: 'rgba(255,255,255,0.16)' }} data-testid="lock-widget">
      <div className="flex items-center gap-1.5 text-[12px] font-bold text-white/85">
        <CalendarDays size={14} strokeWidth={2.2} /> LOCMATE · {w.label}
      </div>
      <div className="mt-1 text-[17px] leading-snug font-bold">{w.title}</div>
      <div className="text-[13.5px] text-white/80">{w.sub}</div>
      {w.more && <div className="mt-1.5 text-[13px] text-white/80">{w.more}</div>}
    </div>
  )
}

/** Écran verrouillé simulé : l'heure, le widget du calendrier, puis les bannières LocMate juste en dessous. */
export function LockScreen({ role, to, onUnlock }: { role: Notif['role']; to?: string; onUnlock: (n?: Notif) => void }) {
  const list = useNotifs(role, to).filter((n) => !n.read).slice(0, 4)
  const read = useStore((s) => s.readNotif)
  const d = new Date()
  const time = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, y: -40 }} transition={{ duration: 0.3 }} className="absolute inset-0 z-[80] flex flex-col overflow-hidden bg-[radial-gradient(120%_80%_at_20%_0%,#3d7bff_0%,#0a2a8a_45%,#050d2b_100%)] px-4 text-white" data-testid="lock-screen">
      <div className="mt-12 text-center md:mt-14">
        <div className="text-[15px] font-semibold text-white/80 first-letter:uppercase">{new Date(TODAY + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
        <div className="text-[76px] leading-none font-bold tracking-[-0.04em]">{time}</div>
      </div>
      <div className="mt-6">
        <LockWidget role={role} to={to} />
      </div>
      <div className="mt-2.5 space-y-2">
        <AnimatePresence>
          {list.map((n, i) => (
            <motion.button
              key={n.id}
              layout
              initial={{ opacity: 0, y: -20, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ delay: i * 0.08, type: 'spring', stiffness: 380, damping: 30 }}
              onClick={() => (read(n.id), onUnlock(n))}
              className="flex w-full items-start gap-3 rounded-[22px] p-3.5 text-left backdrop-blur-xl"
              style={{ background: 'rgba(255,255,255,0.16)' }}
              data-testid="lock-notif"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] bg-white">
                <Symbol size={26} glow={false} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2 text-[12px] text-white/70">
                  <span className="font-semibold tracking-wide uppercase">LocMate</span>
                  <span>{n.at === 'À l’instant' ? 'maintenant' : n.at}</span>
                </span>
                <span className="flex items-center gap-1.5 text-[14px] font-semibold">
                  <NotifIcon n={n} />
                  {n.title}
                </span>
                <span className="block text-[13px] leading-snug text-white/85">{n.body}</span>
              </span>
            </motion.button>
          ))}
        </AnimatePresence>
        {!list.length && <div className="pt-4 text-center text-[13px] text-white/60">Aucune nouvelle notification</div>}
      </div>
      <button onClick={() => onUnlock()} className="mt-auto mb-6 flex flex-col items-center gap-2 pb-2 text-[12.5px] text-white/70">
        Toucher pour déverrouiller
        <span className="h-[5px] w-[134px] rounded-full bg-white/80" />
      </button>
    </motion.div>
  )
}
