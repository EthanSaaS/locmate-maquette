import { LogOut, Scale, Users, UsersRound } from 'lucide-react'
import { Command } from 'cmdk'
import { AnimatePresence, motion } from 'motion/react'
import { Smartphone, Upload, ArrowRight, BarChart3, Bell, BookOpen, Building2, Check, FileSignature, Home, KeyRound, Landmark, Menu as MenuIcon, MessageSquare, Plus, Search, Settings, User, UserPlus, Wallet, Wrench, X, Inbox, MonitorUp } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { bankQueue } from '../data/extra'
import { AGENCY, TODAY } from '../data/seed'
import { statusOf } from '../lib/finance'
import { eur } from '../lib/format'
import { notifAllowed, useCan, useMe, usePerm, useStore, useTickets } from '../store/store'
import { vacancyReminder } from '../data/obligations'
import { DoneButton } from './Motion'
import { DEMO_MODE, PLANS, PLAN_ORDER } from '../lib/access'
import { MVP, mvpThreads } from '../lib/edition'
import { DEMO_AGENCY_LOGO } from '../data/brand'
import { openPresenter, resetMvpDemo } from './Presenter'
import { useInstall } from '../domain/install'
import { ROLES } from '../data/team'
import { Avatar, Button, Mate, type MateMood, Menu, MenuItem, cn, Symbol } from './kit'

/** Virements simulés : réservé au film de présentation (?video&bank=n). En usage normal, les encaissements arrivent par import de relevé. */
function useLiveBank() {
  const receive = useStore((s) => s.receiveNext)
  const toast = useStore((s) => s.toast)
  const timers = useRef<number[]>([])
  useEffect(() => {
    // Film de présentation : nombre de virements simulés limité (?bank=n)
    const video = (window as unknown as { __VIDEO__?: boolean }).__VIDEO__
    const limit = video ? Number(new URLSearchParams(location.search).get('bank') ?? 0) : 0
    bankQueue.slice(0, limit).forEach((q) => {
      timers.current.push(
        window.setTimeout(() => {
          const tx = receive()
          if (tx) {
            const t = useStore.getState().tenants.find((x) => x.id === tx.tenantId)
            toast({ title: `Virement reçu · ${eur(tx.amount)}`, description: `${t?.firstName} ${t?.lastName} · rapproché automatiquement, quittance envoyée`, action: { label: 'Voir', to: '/argent' } })
          }
        }, q.delay),
      )
    })
    return () => timers.current.forEach(clearTimeout)
  }, [])
}

function Notifications() {
  const feed = useStore((s) => s.bankFeed)
  const canMoney = usePerm('argent')
  const allThreads = useStore((s) => s.threads)
  const threads = useMemo(() => mvpThreads(allThreads), [allThreads])
  const tickets = useTickets()
  const notifs = useStore((s) => s.notifications)
  const canIncidents = useCan('incident_management')
  const canThreads = useCan('messaging')
  const plan = useStore((s) => s.agency.plan)
  const readNotif = useStore((s) => s.readNotif)
  const readAll = useStore((s) => s.readAllNotifs)
  const [tab, setTab] = useState<'non' | 'toutes'>('toutes')
  const [cleared, setCleared] = useState<string[]>([])
  const nav = useNavigate()
  const obligations = useStore((s) => s.obligations)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const complete = useStore((s) => s.completeObligation)
  // Déclarations de vacance à faire : présentes tant qu'elles ne sont pas marquées « Fait »
  const reminders = obligations.filter((o) => o.kind === 'declaration_vacance' && o.status === 'a_faire').map((o) => {
    const l = lots.find((x) => x.id === o.lotId)
    return { o, r: vacancyReminder(o, TODAY), place: `${buildings.find((b) => b.id === l?.buildingId)?.name ?? ''} ${l?.number ?? ''}`.trim() }
  })
  const all = [
    ...(canMoney ? feed : []).map((tx) => ({ k: tx.id, t: `Loyer rapproché · ${eur(tx.amount)}`, d: 'Lu dans le relevé bancaire importé', time: tx.time, to: '/argent', read: false, mood: 'content' as MateMood })),
    ...notifs.filter((n) => n.role === 'agence' && (!n.ticketId || canIncidents) && notifAllowed(plan, n)).map((n) => ({ k: n.id, t: n.title, d: n.body, time: n.at, to: n.link ?? '/', read: n.read, mood: (n.ticketId ? 'surpris' : 'clin') as MateMood })),
    ...(canIncidents ? tickets : []).filter((t) => t.urgency === 'urgent' && t.stage === 'nouveau' && !notifs.some((n) => n.ticketId === t.id)).map((t) => ({ k: t.id, t: 'Incident urgent signalé', d: t.title, time: 'Ce matin', to: `/interventions?id=${t.id}`, read: false, mood: 'surpris' as MateMood })),
    ...(canThreads ? threads : []).filter((t) => t.unread).slice(0, 3).map((t) => ({ k: t.id, t: 'Nouveau message', d: t.messages[t.messages.length - 1].text, time: t.messages[t.messages.length - 1].at, to: `/messages?t=${t.personId}`, read: false, mood: 'regarde' as MateMood })),
  ].map((n) => ({ ...n, read: !!n.read || cleared.includes(n.k) }))
  const items = all.filter((n) => !n.read)
  const shown = tab === 'non' ? items : all
  const markAll = () => (readAll('agence'), setCleared(all.map((n) => n.k)))
  return (
    <Menu
      width={360}
      trigger={(toggle) => (
        <button onClick={toggle} className="glass relative flex h-11 w-11 items-center justify-center rounded-full text-body">
          <Bell size={17} />
          {items.length + reminders.length > 0 && <span className="absolute top-2 right-2.5 h-2 w-2 rounded-full border-2 border-white bg-[#ff6b5b]" />}
        </button>
      )}
    >
      {(close) => (
        <div>
          <div className="-mx-1.5 -mt-1.5 flex items-center justify-between gap-2 border-b border-[#eef1f6] px-4 pt-3 pb-2.5">
            <span className="flex items-center gap-2.5 text-[15px] font-bold"><Mate width={42} mood={items.length + reminders.length > 0 ? 'clin' : 'repos'} />Notifications</span>
            {items.length > 0 && (
              <button onClick={markAll} className="text-[12px] font-semibold text-brand" data-testid="notifs-read-all">
                Tout marquer comme lu
              </button>
            )}
          </div>
          <div className="flex gap-1 px-2.5 py-2 text-[12px] font-semibold">
            {(
              [
                ['toutes', 'Toutes'],
                ['non', `Non lues${items.length ? ` · ${items.length}` : ''}`],
              ] as const
            ).map(([v, l]) => (
              <button key={v} onClick={() => setTab(v)} className={cn('h-7 rounded-full px-3', tab === v ? 'bg-navy text-white' : 'text-muted hover:text-ink')}>
                {l}
              </button>
            ))}
          </div>
          {reminders.map(({ o, r, place }) => (
            <div key={o.id} className={cn('mx-1 mb-1 flex items-start gap-3 rounded-xl px-3 py-2.5', r.late ? 'bg-crit-bg/60' : 'bg-warn-bg/60')} data-testid="vacancy-reminder">
              <button onClick={() => (close(), nav(`/biens/${o.lotId}`))} className="flex min-w-0 flex-1 items-start gap-3 text-left">
                <Scale size={15} className={cn('mt-0.5 shrink-0', r.late ? 'text-crit' : 'text-warn')} />
                <span className="min-w-0">
                  <span className="block text-[14px] font-semibold">{r.title}</span>
                  <span className="block text-[13px] text-muted">
                    {place} · {r.detail}
                  </span>
                </span>
              </button>
              <DoneButton onDone={() => complete(o.id, { date: TODAY })} />
            </div>
          ))}
          {shown.length === 0 && <div className="flex flex-col items-center gap-2 px-3 py-6 text-center text-[13px] text-muted"><Mate width={72} mood="repos" />{tab === 'non' ? 'Tout est lu.' : 'Aucune notification.'}</div>}
          {shown.slice(0, 8).map((n) => (
            <button key={n.k} onClick={() => (close(), readNotif(n.k), nav(n.to))} className={cn('-mx-1.5 flex w-[calc(100%+12px)] items-start gap-3 border-t border-[#f1f3f8] px-4 py-2.5 text-left hover:bg-frost', !n.read && 'bg-[#f5f8ff]')} data-testid="notif-item">
              <span className="relative mt-0.5 shrink-0">
                <Mate width={40} mood={n.mood} />
                {!n.read && <span className="absolute -top-0.5 -right-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-brand" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-semibold">{n.t}</span>
                <span className="block truncate text-[12.5px] text-muted">{n.d}</span>
                <span className="block text-[12px] text-[#6b7487]">{n.time}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </Menu>
  )
}

const MODES = [
  { to: '/', label: 'Carte', match: (p: string) => p === '/' || ['/biens', '/immeubles', '/interventions'].some((x) => p.startsWith(x)) },
  { to: '/planning', label: 'Planning', match: (p: string) => p.startsWith('/planning') },
  { to: '/argent', label: 'Finances', match: (p: string) => p.startsWith('/argent') || p.startsWith('/proprietaires') },
  { to: '/messages', label: 'Messages', match: (p: string) => p.startsWith('/messages') },
  { to: '/growth', label: 'Growth', match: (p: string) => p.startsWith('/growth') },
  { to: '/equipe', label: 'Équipe', match: (p: string) => p.startsWith('/equipe') },
]

export function Shell() {
  const loc = useLocation()
  const nav = useNavigate()
  const setCmd = useStore((s) => s.setCmdOpen)
  const reset = useStore((s) => s.resetDemo)
  const toast = useStore((s) => s.toast)
  const allThreads = useStore((s) => s.threads)
  const unread = useMemo(() => mvpThreads(allThreads).filter((t) => t.unread > 0).length, [allThreads])
  const me = useMe()
  const team = useStore((s) => s.team)
  const switchUser = useStore((s) => s.switchUser)
  const logout = useStore((s) => s.logout)
  const agency = useStore((s) => s.agency)
  const canMoney = usePerm('argent')
  const canManage = usePerm('equipe')
  const canMsg = usePerm('messages')
  const canGrowthNav = useCan('growth_crm')
  const canTeamNav = useCan('team_management')
  const modes = MODES.filter((m) => (!MVP || ['/', '/argent', '/messages'].includes(m.to)) && (m.to !== '/argent' || canMoney) && (m.to !== '/messages' || canMsg) && (m.to !== '/growth' || canGrowthNav) && (m.to !== '/equipe' || canTeamNav))
  const plan = useStore((s) => s.agency.plan)
  const setPlan = useStore((s) => s.setPlan)
  const canLease = useCan('lease_generation')
  const canIncidents = useCan('incident_management')
  const canMobile = useCan('mobile_agency')
  const canPortals = useCan('tenant_portal')
  const canGrowth = useCan('growth_crm')
  const canTeam = useCan('team_management')
  useLiveBank()
  useEffect(() => {
    document.getElementById('panel')?.scrollTo({ top: 0 })
  }, [loc.pathname])
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || e.metaKey || e.ctrlKey) return
      if (e.key === '1') nav('/')
      if (e.key === '2' && useStore.getState().team.find((m) => m.id === useStore.getState().meId)?.role !== 'gestionnaire') nav('/argent')
      if (e.key === '3') nav('/messages')
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])
  return (
    <div className="relative h-full overflow-hidden bg-[#f7f9fc]">
      <header className="pointer-events-none absolute inset-x-0 top-0 z-40 flex h-[76px] items-center gap-3 px-4 md:px-6">
        <div className="min-w-0 flex-1 max-md:hidden" />
        <div className="no-scrollbar flex min-w-0 flex-1 justify-start overflow-x-auto md:pointer-events-none md:absolute md:inset-x-0 md:top-0 md:h-[76px] md:items-center md:justify-center md:overflow-visible">
          <div className="glass pointer-events-auto flex h-11 shrink-0 items-center gap-1 rounded-full p-1" data-testid="header-pill">
            <button onClick={() => nav('/')} className="flex h-9 items-center gap-2 rounded-full pr-3 pl-1.5" aria-label="LocMate · Carte">
              <Symbol size={26} beside />
              <span className="hidden text-[17px] font-extrabold tracking-[-0.03em] text-navy sm:inline">
                LocMate<span className="text-brand">.</span>
              </span>
              {MVP && agency.logo && agency.logo !== DEMO_AGENCY_LOGO && (
                <>
                  <span className="mx-1 hidden h-5 w-px bg-line sm:block" />
                  <img src={agency.logo} alt={agency.name} className="hidden h-6 max-w-[120px] object-contain sm:block" data-testid="agency-logo" />
                </>
              )}
            </button>
            {modes.map((m) => {
              const on = m.match(loc.pathname)
              return (
                <button key={m.to} onClick={() => nav(m.to)} className={cn('relative h-9 rounded-full px-4 text-[14px] font-semibold transition-colors md:px-5', on ? 'text-white' : 'text-body hover:text-ink')}>
                  {on && <motion.span layoutId="mode" className="absolute inset-0 rounded-full bg-[#0a1430]" transition={{ type: 'spring', stiffness: 480, damping: 36 }} />}
                  <span className="relative flex items-center gap-1.5">
                    {m.label}
                    {MVP && m.label === 'Messages' && <span className={cn('rounded-full px-1.5 py-px text-[10.5px] font-bold whitespace-nowrap', on ? 'bg-white/15 text-white' : 'bg-mist text-muted')} data-testid="nav-later">À venir</span>}
                    {!MVP && m.label === 'Messages' && unread > 0 && <span className={cn('num flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10.5px] font-bold', on ? 'bg-white text-electric' : 'bg-brand text-white')}>{unread}</span>}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
        <div className="pointer-events-auto flex items-center gap-2">
          <button onClick={() => setCmd(true)} className="glass hidden h-11 items-center gap-2.5 rounded-full px-4 text-[14px] text-muted 2xl:flex">
            <Search size={15} />
            <span className="w-28 text-left">Rechercher</span>
            <kbd className="rounded-md bg-mist px-1.5 py-0.5 text-[12px] font-semibold text-faint">⌘K</kbd>
          </button>
          <button onClick={() => setCmd(true)} className="glass flex h-11 w-11 items-center justify-center rounded-full text-muted 2xl:hidden">
            <Search size={16} />
          </button>
          <Notifications />
          <Menu
            width={240}
            trigger={(toggle) => (
              <Button variant="brand" size="md" className="h-11" icon={<Plus size={17} strokeWidth={2.4} />} onClick={toggle}>
                <span className="hidden md:inline">Nouveau</span>
              </Button>
            )}
          >
            {(close) => (
              <>
                <MenuItem icon={<Building2 size={16} />} hint="Bail ou saisie" onClick={() => (close(), nav('/nouveau-bien'))}>Bien</MenuItem>
                {canLease && <MenuItem icon={<FileSignature size={16} />} hint="Candidat → entrée" onClick={() => (close(), nav('/parcours-locatif'))}>Parcours locatif</MenuItem>}
                {!MVP && canIncidents && <MenuItem icon={<Wrench size={16} />} onClick={() => (close(), nav('/interventions?nouveau=1'))}>Intervention</MenuItem>}
                {!MVP && canGrowth && <MenuItem icon={<UserPlus size={16} />} hint="Growth" onClick={() => (close(), nav('/growth?nouveau=1'))}>Prospect propriétaire</MenuItem>}
                {!MVP && <MenuItem icon={<Wallet size={16} />} onClick={() => (close(), nav('/argent?vue=impayes'))}>Encaissement</MenuItem>}
              </>
            )}
          </Menu>
          <Menu
            width={280}
            trigger={(toggle) => (
              <button onClick={toggle} className="glass hidden h-11 w-11 items-center justify-center rounded-full sm:flex">
                <Avatar name={me.name} size={34} hue={me.hue} />
              </button>
            )}
          >
            {(close) => (
              <>
                <div className="px-3 pt-2 pb-2">
                  <div className="text-[14px] font-semibold">{me.name}</div>
                  <div className="text-[13px] text-muted">
                    {ROLES[me.role].short} · {agency.name}
                  </div>
                </div>
                {DEMO_MODE && !MVP && me.role === 'admin' && (
                  <div className="mx-1 mb-1 rounded-xl bg-frost/70 p-1.5">
                    <div className="px-2 pt-1 pb-1 text-[12px] font-semibold text-faint">Offre de l’agence · mode démonstration</div>
                    <div className="flex gap-1">
                      {PLAN_ORDER.map((p) => (
                        <button key={p} onClick={() => (setPlan(p), toast({ title: `Offre ${PLANS[p].label}`, description: 'Démonstration · les données sont conservées' }))} className={cn('flex-1 rounded-lg px-2 py-1.5 text-[12px] font-semibold', plan === p ? 'bg-navy text-white' : 'bg-white text-body hover:bg-mist')}>
                          {PLANS[p].label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div className="mx-1 mb-1 rounded-xl bg-mist p-1.5">
                  <div className="px-2 pt-1 pb-1 text-[12px] font-semibold text-faint">Changer de compte (démo)</div>
                  {team.map((m) => (
                    <button key={m.id} onClick={() => (close(), switchUser(m.id), toast({ title: `Connecté en tant que ${m.name}`, description: ROLES[m.role].description }), m.role === 'gestionnaire' && loc.pathname.startsWith('/argent') && nav('/'))} className={cn('flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-white', m.id === me.id && 'bg-white')}>
                      <Avatar name={m.name} size={24} hue={m.hue} />
                      <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{m.name}</span>
                      <span className="text-[12px] text-muted">{ROLES[m.role].short}</span>
                    </button>
                  ))}
                </div>
                {MVP && <MenuItem icon={<MonitorUp size={16} />} hint="P" onClick={() => (close(), openPresenter())}>Fenêtre présentateur</MenuItem>}
                {MVP && <MenuItem icon={<BookOpen size={16} />} hint="Onboarding" onClick={() => (close(), useInstall.getState().reset(), nav('/installation'))}>Installation de l’agence</MenuItem>}
                <MenuItem icon={<Building2 size={16} />} onClick={() => (close(), nav('/biens'))}>Liste des biens</MenuItem>
                <MenuItem icon={<FileSignature size={16} />} hint="Mandat, engagement, baux" onClick={() => (close(), nav('/banque-de-modeles'))}>Banque de modèles</MenuItem>
                {!MVP && canIncidents && <MenuItem icon={<Wrench size={16} />} onClick={() => (close(), nav('/interventions'))}>Incidents</MenuItem>}
                {canMoney && <MenuItem icon={<KeyRound size={16} />} onClick={() => (close(), nav('/proprietaires'))}>Propriétaires</MenuItem>}
                <MenuItem icon={<UsersRound size={16} />} onClick={() => (close(), nav('/locataires'))}>Locataires</MenuItem>
                {!MVP && canMoney && <MenuItem icon={<BarChart3 size={16} />} onClick={() => (close(), nav('/rapports'))}>Rapports</MenuItem>}
                {!MVP && <div className="my-1 h-px bg-line" />}
                {!MVP && canMobile && <MenuItem icon={<Smartphone size={16} />} hint="Agence" onClick={() => (close(), nav('/mobile'))}>Application mobile</MenuItem>}
                {!MVP && canMobile && <MenuItem icon={<Smartphone size={16} />} hint="3 rôles" onClick={() => (close(), nav('/demo-mobile'))}>Démo des notifications</MenuItem>}
                {!MVP && canPortals && <MenuItem icon={<Smartphone size={16} />} onClick={() => (close(), nav('/app-locataire'))}>Portail locataire</MenuItem>}
                {!MVP && canPortals && <MenuItem icon={<Smartphone size={16} />} onClick={() => (close(), nav('/espace/o1'))}>Portail propriétaire</MenuItem>}
                {!MVP && <MenuItem icon={<Upload size={16} />} onClick={() => (close(), nav('/import'))}>Importer mes données</MenuItem>}
                <div className="my-1 h-px bg-line" />
                {canManage && <MenuItem icon={<Users size={16} />} onClick={() => (close(), nav('/parametres?section=equipe'))}>Équipe et accès</MenuItem>}
                <MenuItem icon={<Settings size={16} />} onClick={() => (close(), nav('/parametres'))}>Paramètres</MenuItem>
                <MenuItem icon={<Home size={16} />} onClick={() => (close(), MVP ? resetMvpDemo() : reset(), toast({ title: 'Démo réinitialisée' }), nav('/'))}>Réinitialiser la démo</MenuItem>
                <MenuItem icon={<LogOut size={16} />} onClick={() => (close(), logout())}>Se déconnecter</MenuItem>
              </>
            )}
          </Menu>
        </div>
      </header>
      <main id="panel" className="h-full overflow-y-auto">
        <motion.div key={loc.pathname} className="h-full" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}>
          <Outlet />
        </motion.div>
      </main>
    </div>
  )
}

/** Sous-navigation des vues opérationnelles, rattachées à la carte. */
export function ActivityTabs() {
  const loc = useLocation()
  const nav = useNavigate()
  const tickets = useStore((s) => s.tickets.filter((t) => t.stage !== 'termine').length)
  const canIncidents = useCan('incident_management')
  const items = [
    ...(canIncidents ? [['/interventions', 'Incidents', tickets] as const] : []),
  ] as const
  return (
    <div className="mb-8 flex flex-wrap items-center gap-2">
      <button onClick={() => nav('/')} className="mr-2 text-[14px] font-medium text-muted hover:text-ink">← Carte</button>
      {items.map(([to, l, n]) => {
        const on = loc.pathname.startsWith(to)
        return (
          <button key={to} onClick={() => nav(to)} className={cn('inline-flex h-9 items-center gap-2 rounded-full border px-4 text-[14px] font-semibold transition-colors', on ? 'border-navy bg-navy text-white' : 'border-line bg-white text-body hover:border-line-strong')}>
            {l}
            <span className={cn('num text-[12px]', on ? 'opacity-70' : 'text-faint')}>{n}</span>
          </button>
        )
      })}
    </div>
  )
}

/** En-tête de page, aligné sous la barre flottante. */
export function PageHead({ eyebrow, title, subtitle, right }: { eyebrow?: ReactNode; title: ReactNode; subtitle?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
      <div className="max-w-[720px]">
        {eyebrow && <div className="mb-3 flex items-center gap-2 text-[13px] font-semibold text-brand">{eyebrow}</div>}
        <h1 className="text-[46px] leading-[1.02] font-extrabold tracking-[-0.04em] text-ink">{title}</h1>
        {subtitle && <p className="mt-4 text-[17px] leading-relaxed">{subtitle}</p>}
      </div>
      {right}
    </div>
  )
}

export function Page({ children, width = 1120 }: { children: ReactNode; width?: number }) {
  return (
    <div className="mx-auto w-full px-5 pt-[104px] pb-20 md:px-10" style={{ maxWidth: width + 80 }}>
      {children}
    </div>
  )
}

// ── Recherche globale ─────────────────────────────────────────────
export function Palette() {
  const open = useStore((s) => s.cmdOpen)
  const setOpen = useStore((s) => s.setCmdOpen)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const owners = useStore((s) => s.owners)
  const tenants = useStore((s) => s.tenants)
  const openTenant = useStore((s) => s.openTenant)
  const nav = useNavigate()
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen(!useStore.getState().cmdOpen)
      }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])
  const go = (fn: () => void) => {
    setOpen(false)
    setTimeout(fn, 10)
  }
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[90] flex items-start justify-center px-4 pt-[14vh]">
          <motion.div className="absolute inset-0 bg-navy/30 backdrop-blur-[4px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
          <motion.div initial={{ opacity: 0, y: -8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }} transition={{ type: 'spring', stiffness: 500, damping: 38 }} className="relative w-full max-w-[620px]">
            <Command loop className="overflow-hidden rounded-2xl bg-white shadow-[var(--shadow-float)]" onKeyDown={(e) => e.key === 'Escape' && setOpen(false)} filter={(v, s, k) => (norm(s).split(/\s+/).every((w) => norm(v + ' ' + (k ?? []).join(' ')).includes(w)) ? 1 : 0)}>
              <div className="flex items-center gap-3 border-b border-line px-5">
                <Search size={18} className="text-muted" />
                <Command.Input autoFocus placeholder="Un bien, un locataire, un propriétaire…" className="h-16 flex-1 bg-transparent text-[15px] outline-none placeholder:text-faint" />
                <button onClick={() => setOpen(false)} className="text-muted">
                  <X size={18} />
                </button>
              </div>
              <Command.List className="max-h-[400px] overflow-y-auto p-2">
                <Command.Empty className="py-12 text-center text-[14px] text-muted">Aucun résultat</Command.Empty>
                <Command.Group heading="Actions">
                  <Item icon={<FileSignature size={16} />} value="Parcours locatif" keywords={['bail', 'créer un bail', 'location', 'candidat']} onSelect={() => go(() => nav('/parcours-locatif'))} />
                  {!MVP && <Item icon={<Smartphone size={16} />} value="Ouvrir l’espace locataire" keywords={['signalement', 'panne']} onSelect={() => go(() => nav('/app-locataire'))} />}
                  {!MVP && <Item icon={<Upload size={16} />} value="Importer mes données (LOCKimmo, Excel…)" keywords={['migration', 'import']} onSelect={() => go(() => nav('/import'))} />}
                  <Item icon={<Wallet size={16} />} value="Revenus de l’agence" keywords={['commissions', 'honoraires']} onSelect={() => go(() => nav('/argent?vue=agence'))} />
                  <Item icon={<Inbox size={16} />} value="Messages" onSelect={() => go(() => nav('/messages'))} />
                  <Item icon={<Wallet size={16} />} value="Préparer les reversements" onSelect={() => go(() => nav('/argent?vue=reversements'))} />
                </Command.Group>
                <Command.Group heading="Biens">
                  {lots.map((l) => {
                    const b = buildings.find((x) => x.id === l.buildingId)!
                    const t = tenants.find((x) => x.id === l.tenantId)
                    return <Item key={l.id} icon={<Building2 size={16} />} value={`${b.name} · ${l.number}`} keywords={[b.quartier, t?.lastName ?? '']} sub={`${b.quartier} · ${eur(l.rent)}`} onSelect={() => go(() => nav(`/biens/${l.id}`))} />
                  })}
                </Command.Group>
                <Command.Group heading="Locataires">
                  {tenants
                    .filter((t) => t.lotId)
                    .map((t) => (
                      <Item key={t.id} icon={<User size={16} />} value={`${t.firstName} ${t.lastName}`} onSelect={() => go(() => openTenant(t.id))} />
                    ))}
                </Command.Group>
                <Command.Group heading="Propriétaires">
                  {owners.map((o) => (
                    <Item key={o.id} icon={<KeyRound size={16} />} value={o.name} onSelect={() => go(() => nav(`/proprietaires/${o.id}`))} />
                  ))}
                </Command.Group>
              </Command.List>
            </Command>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
function Item({ icon, value, sub, keywords, onSelect }: { icon: ReactNode; value: string; sub?: string; keywords?: string[]; onSelect: () => void }) {
  return (
    <Command.Item value={value} keywords={keywords} onSelect={onSelect} className="group flex h-12 cursor-pointer items-center gap-3 rounded-xl px-3 text-[15px] font-medium text-ink">
      <span className="text-muted">{icon}</span>
      <span className="flex-1 truncate">
        {value}
        {sub && <span className="ml-2 text-[13px] font-normal text-faint">{sub}</span>}
      </span>
      <ArrowRight size={15} className="text-brand opacity-0 group-data-[selected=true]:opacity-100" />
    </Command.Item>
  )
}

// ── Notifications ─────────────────────────────────────────────────
export function Toaster() {
  const toasts = useStore((s) => s.toasts)
  const dismiss = useStore((s) => s.dismissToast)
  const nav = useNavigate()
  return (
    <div className="pointer-events-none fixed right-4 bottom-24 left-4 z-[100] flex flex-col items-center gap-2 md:top-[84px] md:right-6 md:bottom-auto md:left-auto md:w-[400px] md:items-end">
      <AnimatePresence>
        {toasts.map((t, i) => (
          // Sur téléphone, seul le plus récent s'affiche (les autres masqueraient l'écran)
          <motion.div key={t.id} layout initial={{ opacity: 0, y: 14, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, x: 30, scale: 0.97 }} transition={{ type: 'spring', stiffness: 460, damping: 34 }} className={cn(i < toasts.length - 1 ? 'hidden md:flex' : 'flex', 'pointer-events-auto w-full items-center gap-3 rounded-2xl bg-navy px-4 py-3.5 text-white shadow-[var(--shadow-float)]')}>
            <Mate width={50} mood="content" />
            <div className="min-w-0 flex-1">
              <div className="text-[14px] font-semibold">{t.title}</div>
              {t.description && <div className="mt-0.5 text-[13px] text-white/60">{t.description}</div>}
            </div>
            {t.action && (
              <button onClick={() => (nav(t.action!.to), dismiss(t.id))} className="text-[13px] font-semibold text-sky">
                {t.action.label}
              </button>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
