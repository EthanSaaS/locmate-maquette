import { AnimatePresence, motion } from 'motion/react'
import { CalendarDays, Search, TrendingUp, Plus, ArrowLeft, Bell, Building2, Camera, Check, ChevronRight, FileText, Home, Landmark, Map as MapIcon, MessageCircle, Phone, Receipt, Scale, Send, Sparkles, Upload, User, Users, Wallet, Wrench, X } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { NotifBell } from '../ui/PhoneNotifs'
import { IncidentsTab, MobileTicket, NewIncident } from './MobileIncidents'
import { PaymentDialog } from './Essentiel'
import type { Echeance } from '../data/types'
import { chosenQuote, interventionText, nextAction } from '../lib/incidents'
import type { Notif } from '../data/extra'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { PERIOD, TODAY, addDays, daysBetween } from '../data/seed'
import { ROLES } from '../data/team'
import type { Building, Lot, Quartier } from '../data/types'
import { dueOf, paidOf, statusOf, totalOf } from '../lib/finance'
import { eur, fmtDate, fmtDayMonth, pct, todayLong } from '../lib/format'
import { useMetrics } from '../lib/selectors'
import { lotStatusMeta, regimeMeta } from '../lib/status'
import { useCan, useMe, usePerm, useStore } from '../store/store'
import { stageOf, potentialFees } from '../data/growth'
import { Avatar, Button, Count, Spinner, Status, Symbol, Wordmark, cn, type Tone } from '../ui/kit'
import { DoneButton, SwipeRow } from '../ui/Motion'
import { vacancyReminder } from '../data/obligations'
import { Map3D, type Marker } from '../ui/Map3D'
import { useBalances } from './Compta'
import { relanceText } from './Messages'
import { TICKET_STAGE, stageText } from '../data/extra'
import { MobilePlanningView, MobileEventView, MobilePlanningTab, TodayCard } from '../ui/MobilePlanning'
import { usePlanEvents } from '../lib/planning'
import { AppointmentDialog } from '../ui/PlanningKit'
import type { PlanEvent } from '../lib/planning'

/**
 * Application mobile de l'agence : l'essentiel du bureau dans la poche.
 * Carte (la même qu'à l'ordinateur), messages, finances, factures et relevés.
 */
type Tab = 'accueil' | 'planning' | 'carte' | 'incidents' | 'visites' | 'growth' | 'messages' | 'argent' | 'plus'
type Overlay = { kind: 'ticket'; id: string; tab?: 'artisan'; constat?: boolean } | { kind: 'newTicket'; lotId?: string } | { kind: 'visits' } | { kind: 'account' } | { kind: 'lot'; id: string } | { kind: 'thread'; personId: string } | { kind: 'scan' } | { kind: 'releve' } | { kind: 'planning' } | { kind: 'event'; ev: PlanEvent } | { kind: 'newAppt' } | null

export default function AgencyMobile() {
  const nav = useNavigate()
  const team = useStore((s) => s.team)
  const me = useMe()
  const switchUser = useStore((s) => s.switchUser)
  return (
    <div className="luminous relative min-h-full overflow-hidden">
      <div className="relative mx-auto flex min-h-full max-w-[1160px] items-center justify-center gap-20 md:px-10 md:py-10">
        <div className="hidden max-w-[400px] lg:block">
          <button onClick={() => nav('/')} className="mb-12 flex items-center gap-1.5 text-[14px] font-medium text-muted hover:text-ink">
            <ArrowLeft size={16} /> Retour à la version ordinateur
          </button>
          <div className="flex items-center gap-2.5">
            <Symbol size={40} />
            <Wordmark className="text-[24px]" />
          </div>
          <h1 className="mt-8 text-[44px] leading-[1.05] font-bold tracking-[-0.035em]">L’agence dans la poche.</h1>
          <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-[12.5px] font-semibold text-electric shadow-sm">Version mobile de démonstration · iOS et Android à venir</div>
          <p className="mt-4 text-[17px] leading-relaxed text-muted">La même carte qu’au bureau, les échanges avec propriétaires et locataires, les impayés à relancer, et l’import d’une facture ou d’un relevé bancaire en quelques gestes.</p>
          <div className="mt-10">
            <div className="mb-2 text-[12.5px] text-faint">Voir l’application avec le compte de</div>
            <div className="flex flex-wrap gap-2">
              {team.map((m) => (
                  <button key={m.id} onClick={() => switchUser(m.id)} className={cn('rounded-full border px-3.5 py-1.5 text-[13px] font-semibold', m.id === me.id ? 'border-navy bg-navy text-white' : 'border-line bg-white text-body')}>
                    {m.name.split(' ')[0]} · {ROLES[m.role].short}
                  </button>
                ))}
            </div>
            <p className="mt-3 text-[13px] text-muted">{ROLES[me.role].description}</p>
          </div>
        </div>

        <div className="relative w-full md:w-[390px]">
          <div className="pointer-events-none absolute -inset-10 hidden rounded-full bg-sky/20 blur-3xl md:block" />
          <div className="relative overflow-hidden bg-mist md:h-[844px] md:rounded-[56px] md:border-[10px] md:border-white md:shadow-[0_40px_100px_-30px_rgba(10,79,224,0.45),0_0_0_1px_rgba(11,21,48,0.06)]">
            <div className="absolute top-3 left-1/2 z-50 hidden h-[28px] w-[104px] -translate-x-1/2 rounded-full bg-navy md:block" />
            <AgencyPhone key={me.id} />
          </div>
        </div>
      </div>
    </div>
  )
}

export function AgencyPhone({ go }: { go?: { tab?: string; ticketId?: string; lotId?: string; k: number } }) {
  const canMoney = usePerm('argent')
  const canMsg = usePerm('messages')
  const canGrowth = useCan('growth_crm')
  const canIncidents = useCan('incident_management')
  const canVisit = useCan('visit')
  const [tab, setTab] = useState<Tab>('accueil')
  const [ov, setOv] = useState<Overlay>(null)
  const [newAppt, setNewAppt] = useState(false)
  // Arrivée depuis une mission terrain : /mobile?ticket=…&constat=1 ou /mobile?signaler=1
  const [sp] = useSearchParams()
  useEffect(() => {
    if (go) return
    const tk = sp.get('ticket')
    if (tk) (setTab('incidents'), setOv({ kind: 'ticket', id: tk, constat: sp.get('constat') === '1' }))
    else if (sp.get('signaler')) (setTab('incidents'), setOv({ kind: 'newTicket' }))
    else if (sp.get('onglet')) setTab(sp.get('onglet') as Tab)
  }, [sp.toString()]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!go) return
    if (go.ticketId) setOv({ kind: 'ticket', id: go.ticketId })
    else if (go.lotId) (setTab('carte'), setOv({ kind: 'lot', id: go.lotId }))
    else if (go.tab) (setTab(go.tab as Tab), setOv(null))
  }, [go?.k]) // eslint-disable-line react-hooks/exhaustive-deps
  const unread = useStore((s) => s.threads.filter((t) => t.unread > 0).length)
  const tabs = (
    [
      ['accueil', 'Aujourd’hui', Home, true],
      ['planning', 'Planning', CalendarDays, true],
      ['incidents', 'Incidents', Wrench, canIncidents],
      ['messages', 'Messages', MessageCircle, canMsg],
      ['argent', 'Finances', Wallet, canMoney],
      ['plus', 'Compte', User, !canIncidents || !canMsg],
    ] as const
  ).filter((x) => x[3])
  return (
    <div className="relative flex h-full min-h-[100dvh] flex-col md:min-h-0">
      <div className={cn('min-h-0 flex-1', tab === 'carte' ? 'relative' : 'overflow-y-auto px-5 pb-28')}>
        {tab === 'accueil' && <HomeTab open={setOv} goTab={setTab} />}
        {tab === 'planning' && <MobilePlanningTab onOpen={(ev) => setOv({ kind: 'event', ev })} onNew={() => setNewAppt(true)} />}
        {tab === 'carte' && <MapTab open={setOv} />}
        {tab === 'growth' && <GrowthTab />}
        {tab === 'incidents' && <IncidentsTab onOpen={(id, t) => setOv({ kind: 'ticket', id, tab: t })} onNew={() => setOv({ kind: 'newTicket' })} />}
        {tab === 'visites' && (
          <>
            <TopBar title="Visites" sub="Créer un bien depuis le terrain" />
            <VisitsTab open={setOv} />
          </>
        )}
        {tab === 'messages' && <MessagesTab open={setOv} />}
        {tab === 'argent' && <MoneyTab open={setOv} />}
        {tab === 'plus' && <AccountTab />}
      </div>
      <nav className="absolute inset-x-0 bottom-0 z-30 flex justify-around border-t border-line bg-white/92 px-3 pt-2.5 pb-7 backdrop-blur-xl md:rounded-b-[46px]">
        {tabs.map(([k, l, Icon]) => (
          <button key={k} onClick={() => (setTab(k), setOv(null))} className={cn('relative flex flex-col items-center gap-1 font-semibold', tabs.length > 5 ? 'w-14 text-[10px]' : 'w-16 text-[11px]', tab === k ? 'text-brand' : 'text-faint')}>
            <Icon size={21} strokeWidth={1.9} />
            {l}
            {k === 'messages' && unread > 0 && <span className="absolute -top-1 right-3 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-bold text-white">{unread}</span>}
          </button>
        ))}
      </nav>
      <AnimatePresence>
        {ov && (
          <motion.div key={ov.kind} initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', stiffness: 380, damping: 38 }} className="absolute inset-0 z-40 flex flex-col bg-mist">
            {ov.kind === 'ticket' && <MobileTicket key={ov.id + (ov.tab ?? '') + (ov.constat ? 'c' : '')} id={ov.id} initialTab={ov.tab} constat={ov.constat} onBack={() => setOv(null)} />}
            {ov.kind === 'newTicket' && <NewIncident lotId={ov.lotId} onBack={() => setOv(null)} onCreated={(id) => setOv({ kind: 'ticket', id })} />}
            {ov.kind === 'visits' && (
              <>
                <Back onBack={() => setOv(null)} title="Visites" sub="Créer un bien depuis le terrain" />
                <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-10">
                  <VisitsTab open={setOv} />
                </div>
              </>
            )}
            {ov.kind === 'account' && (
              <>
                <Back onBack={() => setOv(null)} title="Compte" />
                <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-10">
                  <AccountTab />
                </div>
              </>
            )}
            {ov.kind === 'lot' && <LotView id={ov.id} onBack={() => setOv(null)} open={setOv} />}
            {ov.kind === 'thread' && <ThreadView personId={ov.personId} onBack={() => setOv(null)} />}
            {ov.kind === 'scan' && <ScanInvoice onBack={() => setOv(null)} />}
            {ov.kind === 'releve' && <ImportStatement onBack={() => setOv(null)} />}
            {(ov.kind === 'planning' || ov.kind === 'newAppt') && <MobilePlanningView onBack={() => setOv(null)} onOpen={(ev) => setOv({ kind: 'event', ev })} onNew={() => setOv({ kind: 'newAppt' })} />}
            {ov.kind === 'event' && <MobileEventView key={ov.ev.id} ev={ov.ev} onBack={() => setOv(tab === 'planning' ? null : { kind: 'planning' })} />}
          </motion.div>
        )}
      </AnimatePresence>
      <AppointmentDialog preset={newAppt || ov?.kind === 'newAppt' ? { date: TODAY } : null} onClose={() => (newAppt ? setNewAppt(false) : setOv({ kind: 'planning' }))} />
    </div>
  )
}

// ── En-têtes ──────────────────────────────────────────────────────
function TopBar({ title, sub, right }: { title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-3 pt-5 pb-4 md:pt-14">
      <div className="min-w-0">
        {sub && <div className="text-[13px] text-muted">{sub}</div>}
        <div className="truncate text-[26px] leading-tight font-bold tracking-[-0.03em]">{title}</div>
      </div>
      {right}
    </div>
  )
}
function Back({ onBack, title, sub }: { onBack: () => void; title: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex shrink-0 items-center gap-3 border-b border-line bg-white/90 px-4 pt-5 pb-3 backdrop-blur md:pt-14">
      <button onClick={onBack} className="flex h-9 w-9 items-center justify-center rounded-full bg-mist">
        <ArrowLeft size={18} />
      </button>
      <div className="min-w-0">
        <div className="truncate text-[16px] font-bold">{title}</div>
        {sub && <div className="truncate text-[12px] text-muted">{sub}</div>}
      </div>
    </div>
  )
}
const toneBg: Record<Tone, string> = { crit: 'bg-crit-bg text-crit', warn: 'bg-warn-bg text-warn', brand: 'bg-frost text-brand', ok: 'bg-ok-bg text-ok', neutral: 'bg-mist text-muted' }

// ── Accueil ───────────────────────────────────────────────────────
function useAlerts() {
  const tickets = useStore((s) => s.tickets)
  const echeances = useStore((s) => s.echeances)
  const relances = useStore((s) => s.relances)
  const threads = useStore((s) => s.threads)
  const tenants = useStore((s) => s.tenants)
  const owners = useStore((s) => s.owners)
  return useMemo(() => {
    const out: { id: string; tone: Tone; icon: ReactNode; title: string; lotId?: string; personId?: string }[] = []
    tickets.filter((t) => t.urgency === 'urgent' && t.stage === 'nouveau').forEach((t) => out.push({ id: t.id, tone: 'crit', icon: <Wrench size={15} />, title: t.title, lotId: t.lotId }))
    echeances
      .filter((e) => e.period === PERIOD && (statusOf(e) === 'partiel' || statusOf(e) === 'retard') && !relances.some((r) => r.tenantId === e.tenantId && r.date === TODAY))
      .sort((a, b) => dueOf(b) - dueOf(a))
      .slice(0, 3)
      .forEach((e) => out.push({ id: e.id, tone: 'warn', icon: <Wallet size={15} />, title: `${statusOf(e) === 'partiel' ? 'Paiement partiel' : 'Loyer impayé'} · reste ${eur(dueOf(e))}`, lotId: e.lotId }))
    threads
      .filter((t) => t.unread > 0)
      .slice(0, 2)
      .forEach((t) => {
        const p = t.kind === 'locataire' ? tenants.find((x) => x.id === t.personId) : null
        const o = t.kind === 'proprietaire' ? owners.find((x) => x.id === t.personId) : null
        out.push({ id: t.id, tone: 'brand', icon: <MessageCircle size={15} />, title: `Message de ${p ? `${p.firstName} ${p.lastName}` : o?.name}`, personId: t.personId })
      })
    return out
  }, [tickets, echeances, relances, threads])
}

type Todo = { key: string; dot: string; title: string; sub: string; action: string; run: () => void; open: () => void; testId?: string }

/** Accueil « Aujourd'hui » : la journée en une phrase, le compte mandant, les raccourcis, le planning, puis une seule liste « À faire ». */
function HomeTab({ open, goTab }: { open: (o: Overlay) => void; goTab: (t: Tab) => void }) {
  const me = useMe()
  const m = useMetrics()
  const bal = useBalances()
  const canMoney = usePerm('argent')
  const canMsg = usePerm('messages')
  const last = useStore((s) => s.lastStatement)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const tenants = useStore((s) => s.tenants)
  const owners = useStore((s) => s.owners)
  const tickets = useStore((s) => s.tickets)
  const echeances = useStore((s) => s.echeances)
  const relances = useStore((s) => s.relances)
  const threads = useStore((s) => s.threads)
  const tasks = useStore((s) => s.tasks)
  const toggleTask = useStore((s) => s.toggleTask)
  const sendRelance = useStore((s) => s.sendRelance)
  const setTicketStage = useStore((s) => s.setTicketStage)
  const obligations = useStore((s) => s.obligations)
  const completeObligation = useStore((s) => s.completeObligation)
  const toast = useStore((s) => s.toast)
  const canVisit = useCan('visit')
  const canIncidents = useCan('incident_management')
  const nav = useNavigate()
  const [later, setLater] = useState<string[]>([])
  const [all, setAll] = useState(false)
  const timedToday = usePlanEvents().filter((e) => e.date === TODAY && e.start && (e.replacedBy ?? e.assigneeId ?? me.id) === me.id).length
  const place = (id?: string) => {
    const l = lots.find((x) => x.id === id)
    return l ? `${buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}` : ''
  }
  const todos: Todo[] = []
  if (canIncidents)
    tickets
      .filter((t) => t.stage !== 'termine' && nextAction(t)?.who === 'Agence')
      .sort((a, b) => Number(b.urgency === 'urgent') - Number(a.urgency === 'urgent'))
      .forEach((t) => {
        const quotes = (t.quotes ?? []).filter((q) => q.status !== 'refuse').length
        const isNew = t.stage === 'nouveau'
        todos.push({
          key: `t-${t.id}`,
          dot: t.urgency === 'urgent' ? 'bg-crit' : 'bg-brand',
          title: t.title,
          sub: `${place(t.lotId)} · ${isNew ? 'nouveau' : quotes > 1 ? `${quotes} devis reçus` : (nextAction(t)?.label ?? '').toLowerCase()}`,
          action: isNew ? 'Prendre' : quotes > 1 ? 'Comparer' : 'Ouvrir',
          run: isNew ? () => (setTicketStage(t.id, 'qualifier', undefined, `Pris en charge depuis le téléphone par ${me.name}`), toast({ title: 'Pris en charge', description: 'Le locataire est prévenu' })) : () => open({ kind: 'ticket', id: t.id }),
          open: () => open({ kind: 'ticket', id: t.id }),
          testId: 'm-todo-ticket',
        })
      })
  if (canMoney) {
    const lateIds = [...new Set(echeances.filter((e) => e.due <= TODAY && dueOf(e) > 0).map((e) => e.tenantId))]
    lateIds
      .map((id) => ({ id, owed: echeances.filter((e) => e.tenantId === id && e.due <= TODAY).reduce((a, e) => a + dueOf(e), 0), e: echeances.find((e) => e.tenantId === id && e.due <= TODAY && dueOf(e) > 0)! }))
      .filter((x) => !relances.some((r) => r.tenantId === x.id && r.date === TODAY))
      .sort((a, b) => b.owed - a.owed)
      .slice(0, 3)
      .forEach(({ id, owed, e }) => {
        const t = tenants.find((x) => x.id === id)
        if (!t) return
        todos.push({
          key: `r-${id}`,
          dot: 'bg-warn',
          title: `${t.firstName} ${t.lastName} · ${eur(owed)} dus`,
          sub: `${place(e.lotId)} · ${daysBetween(e.due, TODAY)} j de retard`,
          action: 'Relancer',
          run: () => (sendRelance({ tenantId: id, level: 1, date: TODAY, subject: 'Rappel amiable', amount: owed, channel: 'E-mail', text: relanceText(1, t.civility, t.lastName, owed) }), toast({ title: 'Rappel amiable envoyé', description: 'Avec la lettre et l’avis d’échéance en PDF' })),
          open: () => open({ kind: 'lot', id: e.lotId }),
          testId: 'm-todo-relance',
        })
      })
  }
  obligations
    .filter((o) => o.kind === 'declaration_vacance' && o.status === 'a_faire')
    .forEach((o) => {
      const r = vacancyReminder(o, TODAY)
      todos.push({ key: `o-${o.id}`, dot: r.late ? 'bg-crit' : 'bg-warn', title: r.title, sub: `${place(o.lotId)} · ${r.detail}`, action: 'Fait', run: () => completeObligation(o.id, { date: TODAY }), open: () => open({ kind: 'lot', id: o.lotId }) })
    })
  tasks
    .filter((t) => !t.done && t.assigneeId === me.id)
    .forEach((t) => todos.push({ key: `k-${t.id}`, dot: t.due < TODAY ? 'bg-crit' : 'bg-[#5b6478]', title: t.title, sub: `${t.due < TODAY ? 'En retard · ' : ''}${fmtDate(t.due)}`, action: 'Fait', run: () => toggleTask(t.id), open: () => toggleTask(t.id) }))
  if (canMsg)
    threads
      .filter((t) => t.unread > 0)
      .slice(0, 2)
      .forEach((t) => {
        const p = t.kind === 'locataire' ? tenants.find((x) => x.id === t.personId) : null
        const o = t.kind === 'proprietaire' ? owners.find((x) => x.id === t.personId) : null
        todos.push({ key: `m-${t.id}`, dot: 'bg-brand', title: `Message de ${p ? `${p.firstName} ${p.lastName}` : o?.name}`, sub: t.messages[t.messages.length - 1]?.text ?? '', action: 'Répondre', run: () => open({ kind: 'thread', personId: t.personId }), open: () => open({ kind: 'thread', personId: t.personId }) })
      })
  const visible = todos.filter((t) => !later.includes(t.key))
  const shown = all ? visible : visible.slice(0, 4)
  const quick = (
    [
      [<Camera key="c" size={19} />, 'Facture', () => open({ kind: 'scan' }), canMoney],
      [<Wrench key="i" size={19} />, 'Incident', () => open({ kind: 'newTicket' }), canIncidents],
      [<Plus key="v" size={19} />, 'Visite', () => nav('/visite/nouvelle'), canVisit],
      [<Upload key="u" size={19} />, 'Relevé', () => open({ kind: 'releve' }), canMoney && !(canIncidents && canVisit)],
    ] as const
  ).filter((x) => x[3])
  return (
    <div data-testid="m-home">
      <TopBar
        sub={todayLong()}
        title={`Bonjour ${me.name.split(' ')[0]}.`}
        right={
          <span className="flex items-center gap-2">
            <NotifBell role="agence" size={40} onOpen={(n: Notif) => (n.ticketId ? open({ kind: 'ticket', id: n.ticketId, tab: n.link?.includes('tab=artisan') ? 'artisan' : undefined }) : n.link?.startsWith('/biens/') ? open({ kind: 'lot', id: n.link.slice(7) }) : n.tab && goTab(n.tab as Tab))} />
            <button onClick={() => open({ kind: 'account' })} aria-label="Compte">
              <Avatar name={me.name} hue={me.hue} size={40} />
            </button>
          </span>
        }
      />
      <p className="-mt-2 mb-4 text-[13.5px] text-muted" data-testid="m-day-summary">
        {timedToday} rendez-vous et {visible.length} chose{visible.length > 1 ? 's' : ''} à faire aujourd’hui.
      </p>
      {canMoney && (
        <button onClick={() => goTab('argent')} className="block w-full rounded-[24px] bg-navy px-5 py-4 text-left text-white">
          <span className="flex items-baseline justify-between text-[12.5px]">
            <span className="text-white/60">Compte mandant · relevé du {fmtDayMonth(last.date)}</span>
            <span className="num font-semibold">{pct(m.collectionRate * 100, 0)} encaissés</span>
          </span>
          <Count value={bal.total} format={(n) => eur(n)} className="mt-1 block text-[28px] font-bold tracking-[-0.03em]" />
          <span className="mt-2.5 block h-[5px] overflow-hidden rounded-full bg-white/15">
            <span className="block h-full rounded-full bg-[#5b9bff]" style={{ width: `${m.collectionRate * 100}%` }} />
          </span>
        </button>
      )}
      <div className="mt-2.5 flex gap-2 [&>*]:flex-1">
        {quick.map(([icon, l, go]) => (
          <button key={l} onClick={go} className="flex flex-col items-center gap-1.5 rounded-[16px] bg-white py-3 text-[12.5px] font-semibold shadow-[var(--shadow-card)]">
            <span className="text-brand">{icon}</span>
            {l}
          </button>
        ))}
      </div>
      <TodayCard onOpen={(ev) => open({ kind: 'event', ev })} onAll={() => goTab('planning')} />
      <div className="mt-6 mb-2 flex items-baseline justify-between">
        <span className="text-[16px] font-bold">À faire</span>
        <span className="text-[12.5px] text-faint">{visible.length ? 'Glissez ← pour agir, → pour plus tard' : ''}</span>
      </div>
      {visible.length === 0 && <div className="rounded-[20px] bg-white px-4 py-6 text-center text-[13.5px] text-muted shadow-[var(--shadow-card)]">Rien à faire pour l’instant.</div>}
      <div className="space-y-2" data-testid="m-todo">
        {shown.map((t) => (
          <SwipeRow key={t.key} label={t.action} tone="bg-brand" testId={t.testId} onSwipe={t.run} onLater={() => (setLater((x) => [...x, t.key]), toast({ title: 'Reporté à plus tard', description: t.title }))}>
            <div className="flex w-full items-center gap-3 rounded-[20px] bg-white px-4 py-3 shadow-[var(--shadow-card)]">
              <span className={cn('h-2 w-2 shrink-0 rounded-full', t.dot)} />
              <button onClick={t.open} className="min-w-0 flex-1 text-left">
                <span className="block truncate text-[14px] font-semibold">{t.title}</span>
                <span className="block truncate text-[12.5px] text-muted">{t.sub}</span>
              </button>
              <button onClick={t.run} className="h-8 shrink-0 rounded-full bg-frost px-3 text-[12.5px] font-bold text-electric" data-testid="m-todo-action">
                {t.action}
              </button>
            </div>
          </SwipeRow>
        ))}
      </div>
      {visible.length > 4 && (
        <button onClick={() => setAll(!all)} className="mt-2 w-full py-2 text-[13px] font-semibold text-brand">
          {all ? 'Réduire' : `Tout voir · ${visible.length}`}
        </button>
      )}
    </div>
  )
}

// ── Carte ─────────────────────────────────────────────────────────
type Layer = 'occupation' | 'loyers' | 'interventions' | 'relocation'
const cellColor: Record<string, string> = {
  ok: 'bg-[#d6f5e6] text-[#067647]',
  brand: 'bg-gradient-to-br from-[#2a74ff] to-[#0a4fe0] text-white',
  warn: 'bg-[#ffe9c2] text-[#b54708]',
  crit: 'bg-[#ffd9d4] text-[#c0352b]',
  neutral: 'bg-[#e8eef9] text-muted',
  faint: 'bg-[#f1f4fa] text-faint',
}

function MapTab({ open }: { open: (o: Overlay) => void }) {
  const buildings = useStore((s) => s.buildings)
  const lots = useStore((s) => s.lots)
  const echeances = useStore((s) => s.echeances)
  const tickets = useStore((s) => s.tickets)
  const [layer, setLayer] = useState<Layer>('occupation')
  const [quartier, setQuartier] = useState<Quartier | null>(null)
  const [bId, setBId] = useState<string | null>(null)
  const commonCount = useStore((s) => s.commonItems.filter((c) => c.buildingId === bId).length)
  const cur = (id: string) => echeances.find((e) => e.lotId === id && e.period === PERIOD)
  const ticketOf = (id: string) => tickets.find((t) => t.lotId === id && t.stage !== 'termine')

  const lotTone = (l: Lot): string => {
    if (layer === 'occupation') return { loue: 'ok', vacant: 'brand', preavis: 'warn', travaux: 'neutral', signature: 'brand', preparation: 'warn', hors_gestion: 'neutral', brouillon: 'neutral', vente: 'neutral' }[l.status]
    if (layer === 'loyers') {
      const e = cur(l.id)
      if (!e) return 'faint'
      const s = statusOf(e)
      return s === 'paye' ? 'ok' : s === 'partiel' ? 'warn' : s === 'retard' ? 'crit' : 'neutral'
    }
    if (layer === 'interventions') {
      const t = ticketOf(l.id)
      return t ? (t.urgency === 'urgent' ? 'crit' : 'warn') : 'faint'
    }
    return l.status === 'vacant' || l.status === 'preavis' ? 'brand' : 'faint'
  }
  const marker = (b: Building): Marker | null => {
    const bl = lots.filter((l) => l.buildingId === b.id)
    const tones = bl.map(lotTone)
    if (layer === 'occupation') return { value: '', tone: tones.every((t) => t === 'ok') ? 'ok' : 'brand' }
    if (tones.includes('crit')) return { value: '', tone: 'crit', pulse: true }
    if (tones.includes('warn')) return { value: '', tone: 'warn' }
    if (layer === 'relocation' && tones.includes('brand')) return { value: '', tone: 'brand' }
    return layer === 'loyers' ? { value: '', tone: 'ok' } : null
  }
  const quartierStat = (q: Quartier): Marker | null => {
    const ql = lots.filter((l) => buildings.find((b) => b.id === l.buildingId)?.quartier === q)
    const n = ql.filter((l) => ['crit', 'warn'].includes(lotTone(l))).length
    return n ? { value: String(n), tone: 'warn' } : null
  }
  const lotCount = (b: Building) => lots.filter((l) => l.buildingId === b.id).length
  const building = buildings.find((b) => b.id === bId)
  const qBuildings = quartier ? buildings.filter((b) => b.quartier === quartier) : []
  const SHEET = building ? 390 : quartier ? 330 : 170

  return (
    <div className="absolute inset-0">
      <Map3D buildings={buildings} lotCount={lotCount} quartier={quartier} selected={bId} onQuartier={(q) => (setQuartier(q), setBId(null))} onSelect={(id) => (setBId(id), setQuartier(buildings.find((b) => b.id === id)?.quartier ?? null))} marker={marker} quartierStat={quartierStat} compact padBottom={SHEET} />
      <div className="absolute inset-x-4 top-5 z-10 flex items-center gap-2 md:top-14">
        {quartier ? (
          <button onClick={() => (bId ? setBId(null) : setQuartier(null))} className="glass-panel flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold">
            <ArrowLeft size={15} /> {bId ? quartier : 'Monaco'}
          </button>
        ) : (
          <div className="glass-panel flex h-10 items-center gap-2 rounded-full px-4 text-[13px] font-semibold">
            <MapIcon size={14} className="text-brand" /> {buildings.length} immeubles · {lots.length} lots
          </div>
        )}
      </div>

      <motion.div animate={{ height: SHEET }} transition={{ type: 'spring', stiffness: 300, damping: 34 }} className="absolute inset-x-0 bottom-0 z-20 flex flex-col rounded-t-[28px] bg-white/95 pb-24 shadow-[0_-20px_50px_-20px_rgba(10,40,120,0.35)] backdrop-blur-xl">
        <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-line-strong" />
        <div className="no-scrollbar flex shrink-0 gap-1.5 overflow-x-auto px-4 pt-3">
          {(
            [
              ['occupation', 'Tout'],
              ['loyers', 'Retards'],
              ['interventions', 'Incidents'],
              ['relocation', 'À louer'],
            ] as const
          ).map(([k, l]) => (
            <button key={k} onClick={() => setLayer(k)} className={cn('h-8 shrink-0 rounded-full px-3.5 text-[12.5px] font-semibold', layer === k ? 'bg-navy text-white' : 'bg-mist text-body')}>
              {l}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-3">
          {building ? (
            <>
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-[12px] font-semibold text-brand">{building.quartier}</div>
                  <div className="text-[19px] font-bold tracking-[-0.02em]">{building.name}</div>
                  <div className="text-[12px] text-muted">{building.address}</div>
                </div>
                <button onClick={() => setBId(null)} className="flex h-8 w-8 items-center justify-center rounded-full bg-mist">
                  <X size={15} />
                </button>
              </div>
              <div className="mt-3 space-y-1.5">
                {[...new Set(lots.filter((l) => l.buildingId === building.id).map((l) => l.floor))]
                  .sort((a, b) => b - a)
                  .map((f) => (
                    <div key={f} className="flex items-center gap-1.5">
                      <span className="num w-8 shrink-0 text-right text-[10.5px] font-semibold text-faint">{f > 0 ? `${f}e` : f === 0 ? 'RDC' : '−1'}</span>
                      <div className="grid flex-1 grid-cols-3 gap-1.5">
                        {lots
                          .filter((l) => l.buildingId === building.id && l.floor === f)
                          .map((l) => (
                            <button key={l.id} onClick={() => open({ kind: 'lot', id: l.id })} className={cn('flex h-11 flex-col items-start justify-center rounded-xl px-2.5 text-left', cellColor[lotTone(l)])}>
                              <span className="text-[12.5px] font-bold">{l.number}</span>
                              <span className="text-[10px] opacity-75">{l.type === 'Parking' || l.type === 'Bureau' ? l.type : `${l.surface} m²`}</span>
                            </button>
                          ))}
                      </div>
                    </div>
                  ))}
                {commonCount > 0 && (
                  <div className="ml-9 flex items-center gap-2 rounded-xl bg-mist px-3 py-2 text-[12px] text-body">
                    <Building2 size={13} className="text-brand" /> Parties communes · {commonCount} élément{commonCount > 1 ? 's' : ''}
                  </div>
                )}
              </div>
            </>
          ) : quartier ? (
            <>
              <div className="text-[19px] font-bold tracking-[-0.02em]">{quartier}</div>
              <div className="mt-2 space-y-1">
                {qBuildings.map((b) => {
                  const mk = marker(b)
                  return (
                    <button key={b.id} onClick={() => setBId(b.id)} className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left hover:bg-mist">
                      <span className="num flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#5b9bff] to-[#0a3fd0] text-[12px] font-bold text-white">{lotCount(b)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-semibold">{b.name}</span>
                        <span className="block truncate text-[12px] text-muted">{b.address}</span>
                      </span>
                      {mk && mk.tone !== 'ok' && mk.tone !== 'brand' && <span className={cn('h-2.5 w-2.5 rounded-full', mk.tone === 'crit' ? 'bg-crit' : 'bg-[#f59e0b]')} />}
                    </button>
                  )
                })}
              </div>
            </>
          ) : (
            <div className="text-[13px] text-muted">Touchez un quartier, puis un immeuble, pour voir ses appartements.</div>
          )}
        </div>
      </motion.div>
    </div>
  )
}

// ── Fiche d'un lot ────────────────────────────────────────────────
function LotView({ id, onBack, open }: { id: string; onBack: () => void; open: (o: Overlay) => void }) {
  const lot = useStore((s) => s.lots.find((l) => l.id === id))!
  const b = useStore((s) => s.buildings.find((x) => x.id === lot.buildingId))!
  const tenant = useStore((s) => s.tenants.find((t) => t.id === lot.tenantId))
  const owner = useStore((s) => s.owners.find((o) => o.id === lot.ownerId))!
  const lease = useStore((s) => s.leases.find((l) => l.id === lot.leaseId))
  const ticket = useStore((s) => s.tickets.find((t) => t.lotId === lot.id && t.stage !== 'termine'))
  const canIncidentsLot = useCan('incident_management')
  const echeances = useStore((s) => s.echeances)
  const relances = useStore((s) => s.relances)
  const sendRelance = useStore((s) => s.sendRelance)
  const toast = useStore((s) => s.toast)
  const canMsg = usePerm('messages')
  const canMoney = usePerm('argent')
  const e = echeances.find((x) => x.lotId === lot.id && x.period === PERIOD)
  const s = e ? statusOf(e) : null
  const owed = tenant ? echeances.filter((x) => x.tenantId === tenant.id && x.due <= TODAY).reduce((a, x) => a + dueOf(x), 0) : 0
  const sent = tenant && relances.some((r) => r.tenantId === tenant.id && r.date === TODAY)
  const relance = () => {
    if (!tenant) return
    const text = relanceText(1, tenant.civility, tenant.lastName, owed)
    sendRelance({ tenantId: tenant.id, level: 1, date: TODAY, subject: 'Rappel amiable', amount: owed, channel: 'E-mail', text })
    toast({ title: 'Relance envoyée', description: `${tenant.firstName} ${tenant.lastName} · espace en ligne` })
  }
  return (
    <>
      <Back onBack={onBack} title={`${b.name} · ${lot.number}`} sub={`${lot.type} · ${lot.surface} m² · ${lot.floor}e étage`} />
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pt-4 pb-10">
        <div className="flex flex-wrap items-center gap-2">
          <Status tone={lotStatusMeta[lot.status].tone}>{lotStatusMeta[lot.status].label}</Status>
          <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11.5px] font-semibold text-body">
            <Scale size={11} className="text-brand" /> {regimeMeta[lot.regime ?? b.regime].short}
          </span>
        </div>

        {tenant && (
          <div className="grid grid-cols-3 gap-2">
            <a href={`tel:${tenant.phone}`} className="flex flex-col items-center gap-1 rounded-2xl bg-white py-3 text-[12px] font-semibold shadow-[var(--shadow-card)]">
              <Phone size={18} className="text-brand" /> Appeler
            </a>
            {canMsg && (
              <button onClick={() => open({ kind: 'thread', personId: tenant.id })} className="flex flex-col items-center gap-1 rounded-2xl bg-white py-3 text-[12px] font-semibold shadow-[var(--shadow-card)]">
                <MessageCircle size={18} className="text-brand" /> Message
              </button>
            )}
            {owed > 0 && (
              <button onClick={relance} disabled={!!sent} className={cn('flex flex-col items-center gap-1 rounded-2xl py-3 text-[12px] font-semibold shadow-[var(--shadow-card)]', sent ? 'bg-ok-bg text-ok' : 'bg-white')}>
                {sent ? <Check size={18} /> : <Send size={18} className="text-brand" />} {sent ? 'Relancé' : 'Relancer'}
              </button>
            )}
          </div>
        )}

        {owed > 0 && <div className="rounded-2xl bg-crit-bg px-4 py-3 text-[14px] font-bold text-crit">{eur(owed)} dus par le locataire</div>}
        {ticket && (
          <button onClick={() => open({ kind: 'ticket', id: ticket.id })} className="flex w-full items-center gap-3 rounded-2xl bg-warn-bg px-4 py-3 text-left">
            <Wrench size={16} className="text-warn" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-bold text-warn">{ticket.title}</span>
              <span className="block text-[12px] text-body">{stageText(ticket, 'agency')}</span>
            </span>
            <ChevronRight size={16} className="text-warn" />
          </button>
        )}
        {canIncidentsLot && (
          <button onClick={() => open({ kind: 'newTicket', lotId: lot.id })} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-white py-3 text-[13.5px] font-semibold shadow-[var(--shadow-card)]">
            <Wrench size={15} className="text-brand" /> Signaler un incident
          </button>
        )}

        {e && (
          <div className="rounded-2xl bg-white p-4 shadow-[var(--shadow-card)]">
            <div className="flex items-center justify-between">
              <span className="text-[13px] text-muted">Loyer d’octobre</span>
              <Status tone={s === 'paye' ? 'ok' : s === 'partiel' ? 'warn' : s === 'retard' ? 'crit' : 'neutral'}>{s === 'paye' ? 'Payé' : s === 'partiel' ? 'Partiel' : s === 'retard' ? 'En retard' : 'À venir'}</Status>
            </div>
            <div className="num mt-1 text-[22px] font-bold">{eur(totalOf(e))}</div>
            {paidOf(e) > 0 && paidOf(e) < totalOf(e) && <div className="text-[12.5px] text-muted">{eur(paidOf(e))} reçus · reste {eur(dueOf(e))}</div>}
          </div>
        )}

        {tenant && (
          <Row icon={<Avatar name={`${tenant.firstName} ${tenant.lastName}`} hue={tenant.hue} size={38} />} k="Locataire" v={`${tenant.firstName} ${tenant.lastName}`} />
        )}
        <Row icon={<Avatar name={owner.name} hue={owner.hue} size={38} square={owner.kind === 'societe'} />} k="Propriétaire" v={owner.name} onClick={canMsg ? () => open({ kind: 'thread', personId: owner.id }) : undefined} />
        {lease && <Row icon={<span className="flex h-[38px] w-[38px] items-center justify-center rounded-full bg-frost text-brand"><FileText size={16} /></span>} k={`Bail ${lease.ref}`} v={`${fmtDate(lease.start)} → ${fmtDate(lease.end)}`} />}
        {canMoney && lease && <div className="px-1 text-[12px] text-muted">Dépôt de garantie {eur(lease.deposit)} · loyer {eur(lease.rent)} + {eur(lease.charges)} de charges</div>}
      </div>
    </>
  )
}
function Row({ icon, k, v, onClick }: { icon: ReactNode; k: string; v: string; onClick?: () => void }) {
  return (
    <button onClick={onClick} disabled={!onClick} className="flex w-full items-center gap-3 rounded-2xl bg-white p-3 text-left shadow-[var(--shadow-card)]">
      {icon}
      <span className="min-w-0 flex-1">
        <span className="block text-[11.5px] text-faint">{k}</span>
        <span className="block truncate text-[14px] font-semibold">{v}</span>
      </span>
      {onClick && <MessageCircle size={16} className="text-brand" />}
    </button>
  )
}

// ── Messages ──────────────────────────────────────────────────────
function MessagesTab({ open }: { open: (o: Overlay) => void }) {
  const threads = useStore((s) => s.threads)
  const tenants = useStore((s) => s.tenants)
  const owners = useStore((s) => s.owners)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const [f, setF] = useState<'nonlus' | 'tous' | 'locataire' | 'proprietaire'>(threads.some((t) => t.unread > 0) ? 'nonlus' : 'tous')
  const [q, setQ] = useState('')
  const who = (personId: string, kind: string) => {
    if (kind === 'locataire') {
      const p = tenants.find((x) => x.id === personId)!
      return { name: `${p.firstName} ${p.lastName}`, hue: p.hue, square: false }
    }
    const o = owners.find((x) => x.id === personId)!
    return { name: o.name, hue: o.hue, square: o.kind === 'societe' }
  }
  const where = (t: (typeof threads)[number]) => {
    if (t.kind !== 'locataire') return 'Propriétaire'
    const l = lots.find((x) => x.id === t.lotId)
    return `Locataire${l ? ` · ${buildings.find((b) => b.id === l.buildingId)?.name} ${l.number}` : ''}`
  }
  const norm = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const unread = threads.filter((t) => t.unread > 0).length
  const list = threads.filter((t) => (f === 'tous' || (f === 'nonlus' ? t.unread > 0 : t.kind === f)) && (!q || norm(`${who(t.personId, t.kind).name} ${where(t)}`).includes(norm(q))))
  return (
    <div data-testid="m-messages">
      <TopBar title="Messages" />
      <label className="mb-3 flex h-11 items-center gap-2 rounded-[14px] bg-white px-3.5 shadow-[var(--shadow-card)]">
        <Search size={16} className="text-faint" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher une personne, un bien" className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-faint" />
      </label>
      <div className="mb-3 flex gap-1.5">
        {(
          [
            ['nonlus', `Non lus ${unread}`],
            ['tous', 'Tous'],
            ['locataire', 'Locataires'],
            ['proprietaire', 'Propriétaires'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} onClick={() => setF(k)} className={cn('h-8 shrink-0 rounded-full px-3 text-[12.5px] font-semibold whitespace-nowrap', f === k ? 'bg-navy text-white' : 'bg-white text-body')}>
            {l}
          </button>
        ))}
      </div>
      <div className="overflow-hidden rounded-[22px] bg-white shadow-[var(--shadow-card)]">
        {list.map((t) => {
          const w = who(t.personId, t.kind)
          const lastMsg = t.messages[t.messages.length - 1]
          return (
            <button key={t.id} onClick={() => open({ kind: 'thread', personId: t.personId })} className="flex w-full items-center gap-3 border-b border-line px-4 py-3 text-left last:border-0">
              <Avatar name={w.name} hue={w.hue} size={42} square={w.square} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className={cn('truncate text-[14.5px]', t.unread ? 'font-bold' : 'font-semibold')}>{w.name}</span>
                  <span className="shrink-0 text-[11px] text-faint">{lastMsg.at.split(' · ').pop()}</span>
                </span>
                <span className="block truncate text-[11.5px] text-faint">{where(t)}</span>
                <span className="flex items-center gap-2">
                  <span className={cn('min-w-0 flex-1 truncate text-[12.5px]', t.unread ? 'text-ink' : 'text-muted')}>{lastMsg.text}</span>
                  {t.unread > 0 && <span className="h-2 w-2 shrink-0 rounded-full bg-brand" />}
                </span>
              </span>
            </button>
          )
        })}
        {list.length === 0 && <div className="p-6 text-center text-[13.5px] text-muted">Aucune conversation.</div>}
      </div>
    </div>
  )
}

function ThreadView({ personId, onBack }: { personId: string; onBack: () => void }) {
  const thread = useStore((s) => s.threads.find((t) => t.personId === personId))
  const tenant = useStore((s) => s.tenants.find((t) => t.id === personId))
  const owner = useStore((s) => s.owners.find((o) => o.id === personId))
  const post = useStore((s) => s.postMessage)
  const readThread = useStore((s) => s.readThread)
  const toast = useStore((s) => s.toast)
  const [draft, setDraft] = useState('')
  const name = tenant ? `${tenant.firstName} ${tenant.lastName}` : owner?.name ?? ''
  const kind = tenant ? 'locataire' : 'proprietaire'
  useMemo(() => thread?.unread && readThread(thread.id), [thread?.id])
  const send = () => {
    if (!draft.trim()) return
    post(personId, kind, { from: 'agence', text: draft.trim(), date: TODAY, at: 'À l’instant' })
    setDraft('')
    toast({ title: 'Message envoyé', description: `${name} reçoit une notification` })
  }
  const lastFromContact = thread && thread.messages[thread.messages.length - 1]?.from === 'contact'
  return (
    <>
      <Back onBack={onBack} title={name} sub={tenant ? 'Locataire · espace en ligne' : 'Propriétaire · espace en ligne'} />
      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-4 py-4">
        {(thread?.messages ?? []).map((m) => {
          const mine = m.from !== 'contact'
          return (
            <div key={m.id} className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
              <div className={cn('max-w-[82%] rounded-[20px] px-3.5 py-2.5 text-[13.5px] leading-relaxed', !mine ? 'rounded-bl-md bg-white shadow-[var(--shadow-card)]' : m.type === 'relance' ? 'rounded-br-md border border-warn/20 bg-warn-bg' : 'btn-brand rounded-br-md text-white')}>
                {m.text}
                <div className={cn('mt-0.5 text-right text-[10.5px]', mine && m.type !== 'relance' ? 'text-white/70' : 'text-faint')}>{m.at.split(' · ').pop()}</div>
              </div>
            </div>
          )
        })}
        {!thread && <div className="py-10 text-center text-[13px] text-muted">Aucun échange pour l’instant.</div>}
      </div>
      <div className="shrink-0 border-t border-line bg-white px-3 pt-2.5 pb-8">
        {lastFromContact && !draft && (
          <button onClick={() => setDraft(`Bonjour, merci pour votre message. Nous revenons vers vous aujourd’hui.`)} className="mb-2 flex w-full items-center gap-2 rounded-2xl bg-frost/70 px-3 py-2 text-left text-[12.5px] text-electric">
            <Sparkles size={13} className="shrink-0" /> Réponse suggérée
          </button>
        )}
        <div className="flex items-end gap-2">
          <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={1} placeholder="Écrire un message…" className="min-h-10 flex-1 resize-none rounded-[20px] bg-mist px-4 py-2.5 text-[14px] outline-none" />
          <button onClick={send} disabled={!draft.trim()} className="btn-brand flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white disabled:opacity-40">
            <Send size={15} />
          </button>
        </div>
      </div>
    </>
  )
}

// ── Finances ────────────────────────────────────────────────────────
function MoneyTab({ open }: { open: (o: Overlay) => void }) {
  const m = useMetrics()
  const bal = useBalances()
  const last = useStore((s) => s.lastStatement)
  const echeances = useStore((s) => s.echeances)
  const tenants = useStore((s) => s.tenants)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const relances = useStore((s) => s.relances)
  const expenses = useStore((s) => s.expenses)
  const sendRelance = useStore((s) => s.sendRelance)
  const toast = useStore((s) => s.toast)
  const transmit = useStore((s) => s.transmitReversements)
  const [pay, setPay] = useState<Echeance | null>(null)
  const ready = m.statements.filter((x) => x.rev.status === 'pret')
  const readyTotal = ready.reduce((a, x) => a + Math.max(0, x.st.net), 0)
  const unpaid = useMemo(() => {
    const ids = [...new Set(echeances.filter((e) => e.due <= TODAY && dueOf(e) > 0 && (statusOf(e) === 'retard' || statusOf(e) === 'partiel')).map((e) => e.tenantId))]
    return ids
      .map((id) => {
        const t = tenants.find((x) => x.id === id)!
        const es = echeances.filter((e) => e.tenantId === id && e.due <= TODAY && dueOf(e) > 0)
        return { t, amount: es.reduce((a, e) => a + dueOf(e), 0), days: daysBetween(es.reduce((a, e) => (e.due < a ? e.due : a), TODAY), TODAY) }
      })
      .sort((a, b) => b.amount - a.amount)
  }, [echeances, tenants])
  const place = (lotId?: string | null) => {
    const l = lots.find((x) => x.id === lotId)
    return l ? `${buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}` : ''
  }
  const invoices = useStore((s) => s.invoices)
  const [allLate, setAllLate] = useState(false)
  const recent = [...invoices].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5)
  const invStatus = (st: string, due?: string) => (st === 'payee' ? { l: 'Payée', c: 'bg-ok-bg text-ok' } : st === 'a_payer' ? { l: due ? `À payer · ${fmtDayMonth(due)}` : 'À payer', c: 'bg-warn-bg text-warn' } : st === 'partiel' ? { l: 'Payée en partie', c: 'bg-warn-bg text-warn' } : { l: 'À vérifier', c: 'bg-frost text-electric' })
  return (
    <div data-testid="m-money">
      <TopBar title="Finances" sub={`Octobre · relevé du ${fmtDayMonth(last.date)}`} />
      <div className="rounded-[24px] bg-navy px-5 py-4 text-white">
        <div className="text-[12.5px] text-white/60">Compte mandant</div>
        <Count value={bal.total} format={(n) => eur(n)} className="mt-0.5 block text-[28px] font-bold tracking-[-0.03em]" />
        <div className="mt-3 grid grid-cols-3 gap-2 text-[12px]">
          {[
            [pct(m.collectionRate * 100, 0), 'encaissés'],
            [eur(m.unpaid), 'impayés'],
            [String(m.readyVirements), 'virements prêts'],
          ].map(([v, l]) => (
            <span key={l}>
              <span className="num block text-[15px] font-extrabold">{v}</span>
              <span className="text-white/60">{l}</span>
            </span>
          ))}
        </div>
        <button onClick={() => open({ kind: 'releve' })} className="mt-3.5 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-white/12 text-[13.5px] font-semibold" style={{ background: 'rgba(255,255,255,0.12)' }}>
          <Upload size={15} /> Importer le relevé bancaire
        </button>
      </div>

      {ready.length > 0 && (
        <div className="mt-3 flex items-center gap-3 rounded-[20px] bg-white px-4 py-3.5 shadow-[var(--shadow-card)]" data-testid="m-reversements">
          <span className="min-w-0 flex-1">
            <span className="block text-[14.5px] font-bold">{ready.length} reversement{ready.length > 1 ? 's' : ''} à faire</span>
            <span className="block text-[12.5px] text-muted">{eur(readyTotal)} · à saisir dans votre banque</span>
          </span>
          <button onClick={() => (transmit(ready.map((x) => x.owner.id)), toast({ title: `${ready.length} virements transmis`, description: 'LocMate n’exécute aucun virement · confirmés au prochain relevé' }))} className="btn-brand h-9 shrink-0 rounded-full px-3.5 text-[12.5px] font-bold text-white">
            J’ai saisi
          </button>
        </div>
      )}

      <div className="mt-6 mb-2 flex items-baseline justify-between">
        <span className="text-[16px] font-bold">Impayés</span>
        {unpaid.length > 3 && (
          <button onClick={() => setAllLate(!allLate)} className="text-[13px] font-semibold text-brand">
            {allLate ? 'Réduire' : `${unpaid.length} · tout voir`}
          </button>
        )}
      </div>
      <div className="overflow-hidden rounded-[20px] bg-white shadow-[var(--shadow-card)]">
        {unpaid.length === 0 && <div className="p-5 text-center text-[13.5px] text-muted">Aucun impayé.</div>}
        {(allLate ? unpaid : unpaid.slice(0, 3)).map(({ t, amount, days }) => {
          const done = relances.some((r) => r.tenantId === t.id && r.date === TODAY)
          return (
            <div key={t.id} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-0">
              <Avatar name={`${t.firstName} ${t.lastName}`} hue={t.hue} size={36} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold">
                  {t.firstName} {t.lastName}
                </span>
                <span className="block truncate text-[12px] text-muted">
                  {place(t.lotId)} · {days} j
                </span>
              </span>
              <span className="text-right">
                <span className="num block text-[14px] font-bold text-crit">{eur(amount)}</span>
                <button
                  disabled={done}
                  onClick={() => (sendRelance({ tenantId: t.id, level: 1, date: TODAY, subject: 'Rappel amiable', amount, channel: 'E-mail', text: relanceText(1, t.civility, t.lastName, amount) }), toast({ title: 'Rappel amiable envoyé', description: 'Avec la lettre et l’avis d’échéance en PDF' }))}
                  className={cn('text-[12px] font-bold', done ? 'text-ok' : 'text-brand')}
                >
                  {done ? 'Relancé ✓' : 'Relancer'}
                </button>
                <button onClick={() => setPay(echeances.filter((e) => e.tenantId === t.id && e.due <= TODAY && dueOf(e) > 0).sort((a, b) => a.due.localeCompare(b.due))[0] ?? null)} className="ml-2 text-[12px] font-bold text-ok">
                  Réglé
                </button>
              </span>
            </div>
          )
        })}
      </div>

      <PaymentDialog e={pay} label={pay ? place(pay.lotId) : ''} onClose={() => setPay(null)} />

      <div className="mt-6 mb-2 text-[16px] font-bold">Factures récentes</div>
      <div className="overflow-hidden rounded-[20px] bg-white shadow-[var(--shadow-card)]" data-testid="m-recent-invoices">
        {recent.map((x) => {
          const st = invStatus(x.status, x.due)
          return (
            <div key={x.id} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-0">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-mist text-body">
                <Receipt size={16} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13.5px] font-semibold">{x.supplier}</span>
                <span className="block truncate text-[12px] text-muted">
                  {x.category}
                  {x.lotId ? ` · ${place(x.lotId)}` : ''}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="num block text-[13.5px] font-bold">{eur(x.ttc)}</span>
                <span className={cn('mt-0.5 inline-block rounded-full px-2 py-px text-[10.5px] font-bold', st.c)}>{st.l}</span>
              </span>
            </div>
          )
        })}
      </div>
      <button onClick={() => open({ kind: 'scan' })} className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-[16px] bg-white text-[14px] font-bold text-brand shadow-[var(--shadow-card)]">
        <Camera size={18} /> Photographier une facture
      </button>
    </div>
  )
}

function ScanInvoice({ onBack }: { onBack: () => void }) {
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const owners = useStore((s) => s.owners)
  const addExpense = useStore((s) => s.addExpense)
  const toast = useStore((s) => s.toast)
  const [step, setStep] = useState<'camera' | 'read' | 'check'>('camera')
  const [lotId, setLotId] = useState('port-4B')
  const [nature, setNature] = useState<'proprietaire' | 'recuperable' | 'agence'>('proprietaire')
  const lot = lots.find((l) => l.id === lotId)!
  const owner = owners.find((o) => o.id === lot.ownerId)!
  const shoot = () => (setStep('read'), setTimeout(() => setStep('check'), 1500))
  const save = () => {
    addExpense({ lotId, ownerId: lot.ownerId, label: 'Remplacement serrure porte d’entrée', supplier: 'Serrurerie Azur (démo)', amount: 480, date: TODAY, nature })
    toast({ title: 'Facture enregistrée en comptabilité', description: nature === 'proprietaire' ? `Déduite du prochain relevé de ${owner.name}` : nature === 'agence' ? 'Frais propres de l’agence' : 'À refacturer au locataire avec les charges' })
    onBack()
  }
  return (
    <>
      <Back onBack={onBack} title="Nouvelle facture" sub="Photo ou PDF reçu par e-mail" />
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-10">
        {step !== 'check' ? (
          <div className="relative mx-auto mt-2 flex h-[440px] items-center justify-center overflow-hidden rounded-[28px] bg-[#0b1530]">
            <div className="h-[360px] w-[260px] rotate-[-2deg] rounded-md bg-white p-5 text-[9px] leading-relaxed text-body shadow-2xl">
              <div className="text-[13px] font-bold text-ink">SERRURERIE AZUR</div>
              <div className="text-muted">Démonstration · Monaco</div>
              <div className="mt-5 font-bold text-ink">FACTURE N° 2026-318</div>
              <div>15 octobre 2026</div>
              <div className="mt-4">Le Port Lumière · lot 4B</div>
              <div className="mt-4 flex justify-between border-t border-line pt-2">
                <span>Remplacement serrure porte d’entrée</span>
                <span>400,00</span>
              </div>
              <div className="mt-2 flex justify-between">
                <span>TVA 20 %</span>
                <span>80,00</span>
              </div>
              <div className="mt-2 flex justify-between font-bold text-ink">
                <span>Total TTC</span>
                <span>480,00 €</span>
              </div>
            </div>
            <div className="pointer-events-none absolute inset-8 rounded-2xl border-2 border-white/70" />
            {step === 'read' && <motion.div initial={{ top: '10%' }} animate={{ top: '85%' }} transition={{ duration: 1.4, ease: 'easeInOut' }} className="absolute inset-x-8 h-0.5 bg-sky shadow-[0_0_20px_4px_rgba(46,155,255,0.8)]" />}
            <div className="absolute inset-x-0 bottom-5 flex justify-center">
              {step === 'camera' ? (
                <button onClick={shoot} className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-white/80 bg-white/20">
                  <span className="h-12 w-12 rounded-full bg-white" />
                </button>
              ) : (
                <span className="flex items-center gap-2 rounded-full bg-white/90 px-4 py-2 text-[13px] font-semibold">
                  <Spinner className="text-brand" /> Lecture de la facture…
                </span>
              )}
            </div>
          </div>
        ) : (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            <div className="flex items-center gap-2 text-[13px] font-semibold text-brand">
              <Check size={15} strokeWidth={3} /> Facture lue, vérifiez
            </div>
            <div className="mt-3 divide-y divide-line rounded-[20px] bg-white shadow-[var(--shadow-card)]">
              {[
                ['Fournisseur', 'Serrurerie Azur (démo)'],
                ['Objet', 'Remplacement serrure porte d’entrée'],
                ['Date', '15 octobre 2026'],
                ['Montant TTC', '480,00 € · dont 80,00 € de TVA'],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 px-4 py-3 text-[13.5px]">
                  <span className="text-muted">{k}</span>
                  <span className="text-right font-semibold">{v}</span>
                </div>
              ))}
            </div>
            <div className="mt-5 mb-2 text-[13px] font-semibold text-body">Affecter au bien</div>
            <select value={lotId} onChange={(e) => setLotId(e.target.value)} className="h-12 w-full rounded-2xl border border-line-strong bg-white px-4 text-[14px] outline-none">
              {lots.slice(0, 60).map((l) => (
                <option key={l.id} value={l.id}>
                  {buildings.find((b) => b.id === l.buildingId)?.name} · {l.number}
                </option>
              ))}
            </select>
            <div className="mt-1.5 px-1 text-[12px] text-muted">Suggéré : intervention « serrure » en cours sur ce lot · propriétaire {owner.name}</div>
            <div className="mt-4 mb-1.5 text-[13px] font-semibold text-body">Qui la prend en charge ?</div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['proprietaire', 'Propriétaire'],
                  ['recuperable', 'Locataire'],
                  ['agence', 'Agence'],
                ] as const
              ).map(([k, l]) => (
                <button key={k} onClick={() => setNature(k)} className={cn('rounded-2xl border px-3 py-3 text-[12.5px] font-semibold', nature === k ? 'border-brand bg-frost/60 text-electric' : 'border-line bg-white')}>
                  {l}
                </button>
              ))}
            </div>
            <Button variant="brand" size="lg" className="mt-6 w-full" onClick={save}>
              Enregistrer la facture
            </Button>
          </motion.div>
        )}
      </div>
    </>
  )
}

function ImportStatement({ onBack }: { onBack: () => void }) {
  const importStatement = useStore((s) => s.importStatement)
  const last = useStore((s) => s.lastStatement)
  const toast = useStore((s) => s.toast)
  const [step, setStep] = useState<'pick' | 'read' | 'done'>('pick')
  const [res, setRes] = useState<{ ops: number; matched: number; duplicates: number; manual: number } | null>(null)
  const run = () => (setStep('read'), setTimeout(() => (setRes(importStatement()), setStep('done')), 1400))
  return (
    <>
      <Back onBack={onBack} title="Relevé bancaire" sub={`Dernier import : ${fmtDayMonth(last.date)}`} />
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-5 pb-10">
        <p className="text-[14px] leading-relaxed text-muted">Téléchargez le relevé du compte mandant depuis l’application de votre banque (CAMT.053, MT940 ou CSV), puis choisissez-le ici.</p>
        {step === 'pick' && (
          <button onClick={run} className="mt-5 flex w-full flex-col items-center rounded-[24px] border-2 border-dashed border-ice bg-white py-12">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-frost text-brand">
              <Upload size={22} />
            </span>
            <span className="mt-3 text-[15px] font-semibold">Choisir le fichier</span>
            <span className="mt-1 text-[12.5px] text-muted">Fichiers, e-mail ou téléchargements · démo : releve_15-10-2026.xml</span>
          </button>
        )}
        {step === 'read' && (
          <div className="mt-5 flex items-center justify-center gap-2 rounded-[24px] bg-white py-12 text-[14px] text-muted">
            <Spinner className="text-brand" /> Rapprochement des virements…
          </div>
        )}
        {step === 'done' && res && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-5 space-y-2">
            {(
              [
                [`${res.ops} opérations lues`, true],
                [`${res.matched} loyers rapprochés`, true],
                [`${res.duplicates} déjà importées`, true],
                [`${res.manual} à affecter depuis l’ordinateur`, false],
              ] as const
            ).map(([t, ok]) => (
              <div key={t} className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3 text-[14px] shadow-[var(--shadow-card)]">
                <span className={cn('flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-bold', ok ? 'bg-ok-bg text-ok' : 'bg-warn-bg text-warn')}>{ok ? <Check size={13} strokeWidth={3} /> : '!'}</span>
                {t}
              </div>
            ))}
            <Button variant="brand" size="lg" className="mt-4 w-full" onClick={() => (toast({ title: 'Relevé importé', description: `${res.matched} loyers rapprochés` }), onBack())}>
              Terminer
            </Button>
          </motion.div>
        )}
        <div className="mt-6 rounded-2xl bg-frost/60 px-4 py-3 text-[12.5px] text-body">La connexion directe aux banques monégasques sera étudiée avec elles plus tard.</div>
      </div>
    </>
  )
}

// ── Compte ────────────────────────────────────────────────────────
function AccountTab() {
  const me = useMe()
  const agency = useStore((s) => s.agency)
  const team = useStore((s) => s.team)
  const switchUser = useStore((s) => s.switchUser)
  const toast = useStore((s) => s.toast)
  const nav = useNavigate()
  const [notif, setNotif] = useState({ msg: true, urgent: true, releve: true })
  return (
    <>
      <TopBar title="Compte" sub={agency.name} />
      <div className="flex items-center gap-3 rounded-[22px] bg-white p-4 shadow-[var(--shadow-card)]">
        <Avatar name={me.name} hue={me.hue} size={48} />
        <div>
          <div className="text-[16px] font-bold">{me.name}</div>
          <div className="text-[12.5px] text-muted">{ROLES[me.role].label}</div>
        </div>
      </div>
      <div className="mt-2 px-1 text-[12px] leading-relaxed text-muted">{ROLES[me.role].description}</div>

      <div className="mt-6 mb-2 text-[14px] font-bold">Notifications</div>
      <div className="divide-y divide-line rounded-[20px] bg-white shadow-[var(--shadow-card)]">
        {(
          [
            ['msg', 'Nouveaux messages'],
            ['urgent', 'Interventions urgentes'],
            ['releve', 'Rappel : importer le relevé du jour'],
          ] as const
        ).map(([k, l]) => (
          <label key={k} className="flex items-center justify-between px-4 py-3 text-[14px]">
            {l}
            <input type="checkbox" checked={notif[k]} onChange={() => setNotif({ ...notif, [k]: !notif[k] })} className="h-5 w-5 accent-[#1f6bff]" />
          </label>
        ))}
      </div>

      <div className="mt-6 mb-2 text-[14px] font-bold">Changer de compte (démo)</div>
      <div className="divide-y divide-line rounded-[20px] bg-white shadow-[var(--shadow-card)]">
        {team.map((m) => (
            <button key={m.id} onClick={() => (switchUser(m.id), toast({ title: `Connecté : ${m.name}`, description: ROLES[m.role].short }))} className="flex w-full items-center gap-3 px-4 py-3 text-left">
              <Avatar name={m.name} hue={m.hue} size={32} />
              <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{m.name}</span>
              <span className="text-[12px] text-muted">{ROLES[m.role].short}</span>
              {m.id === me.id && <Check size={15} className="text-brand" />}
            </button>
          ))}
      </div>

      <div className="mt-6 space-y-2">
        <button onClick={() => nav('/')} className="flex w-full items-center gap-3 rounded-[20px] bg-white px-4 py-3.5 text-left text-[14px] font-semibold shadow-[var(--shadow-card)]">
          <Building2 size={17} className="text-brand" /> Ouvrir la version ordinateur
        </button>
        {usePerm('equipe') && (
          <button onClick={() => nav('/parametres?section=equipe')} className="flex w-full items-center gap-3 rounded-[20px] bg-white px-4 py-3.5 text-left text-[14px] font-semibold shadow-[var(--shadow-card)]">
            <Users size={17} className="text-brand" /> Équipe et accès
          </button>
        )}
      </div>
    </>
  )
}


// ── Growth sur le terrain (Performance) ───────────────────────────
function GrowthTab() {
  const nav = useNavigate()
  const me = useMe()
  const prospects = useStore((s) => s.prospects)
  const visits = useStore((s) => s.visits)
  const update = useStore((s) => s.updateProspect)
  const toast = useStore((s) => s.toast)
  const mine = prospects.filter((p) => p.assigneeId === me.id && p.stage !== 'perdu' && !p.convertedOwnerId).sort((a, b) => (a.nextAction?.date ?? '9').localeCompare(b.nextAction?.date ?? '9'))
  return (
    <>
      <TopBar title="Growth" sub="Mes prospects et mes visites" />
      <button onClick={() => nav('/visite/nouvelle')} className="btn-brand flex w-full items-center justify-center gap-2 rounded-[20px] py-4 text-[15px] font-semibold text-white">
        <Plus size={18} /> Nouvelle visite
      </button>
      <div className="mt-6 mb-2 flex items-center justify-between">
        <span className="text-[16px] font-bold">Mes prospects</span>
        <span className="text-[12.5px] text-muted">{mine.length}</span>
      </div>
      <div className="space-y-2">
        {mine.map((p) => {
          const vs = visits.filter((v) => v.prospectId === p.id && v.status === 'terminee').length
          const prop = p.deals?.find((d) => d.kind === 'proposition')
          return (
            <div key={p.id} className="rounded-[20px] bg-white p-4 shadow-[var(--shadow-card)]">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-[14.5px] font-semibold">{p.name}</div>
                  <div className="truncate text-[12px] text-muted">
                    {stageOf(p.stage).label} · {p.quartier} · {eur(potentialFees(p))}/an
                  </div>
                </div>
                {p.phone && (
                  <a href={`tel:${p.phone}`} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-frost text-brand">
                    <Phone size={15} />
                  </a>
                )}
              </div>
              {p.nextAction && <div className={cn('mt-2 text-[12.5px] font-semibold', p.nextAction.date < TODAY ? 'text-crit' : 'text-brand')}>{p.nextAction.label} · {fmtDate(p.nextAction.date).replace(' 2026', '')}</div>}
              <div className="mt-1 text-[11.5px] text-faint">
                {vs ? `${vs} visite${vs > 1 ? 's' : ''} réalisée${vs > 1 ? 's' : ''}` : 'Pas encore visité'}
                {prop ? ` · proposition ${prop.status === 'envoye' ? 'envoyée' : prop.status === 'signe' ? 'acceptée' : 'en brouillon'}` : ''}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button onClick={() => nav(`/visite/nouvelle?prospect=${p.id}`)} className="h-10 rounded-xl bg-mist text-[13px] font-semibold">
                  Démarrer une visite
                </button>
                <button onClick={() => (update(p.id, { nextAction: { kind: 'relance', date: addDays(TODAY, 2), label: 'Relancer' } }, { kind: 'note', text: 'Relance programmée depuis le téléphone' }), toast({ title: 'Relance programmée', description: `${p.name} · dans 2 jours` }))} className="h-10 rounded-xl bg-mist text-[13px] font-semibold">
                  Relancer dans 2 j
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}

// ── Visites (offre Automatiser) ─────────────────────────────────────
function VisitsTab({ open }: { open: (o: Overlay) => void }) {
  const nav = useNavigate()
  const visits = useStore((s) => s.visits)
  const lots = useStore((s) => s.lots)
  const edls = useStore((s) => s.edls)
  const buildings = useStore((s) => s.buildings)
  const place = (id: string) => {
    const l = lots.find((x) => x.id === id)
    return l ? `${buildings.find((b) => b.id === l.buildingId)?.name} ${l.number}` : ''
  }
  const recent = edls.filter((e) => e.status !== 'signe' || e.date >= '2026-01-01')
  return (
    <>
      <button onClick={() => nav('/visite/nouvelle')} className="btn-brand flex w-full items-center justify-center gap-2 rounded-[20px] py-4 text-[15px] font-semibold text-white" data-testid="new-mission">
        <Plus size={18} /> Nouvelle mission
      </button>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button onClick={() => nav('/edl/nouveau')} className="rounded-[18px] bg-white py-3 text-[13px] font-semibold shadow-[var(--shadow-card)]">
          État des lieux
        </button>
        <button onClick={() => nav('/visite/nouvelle?mission=incident')} className="rounded-[18px] bg-white py-3 text-[13px] font-semibold shadow-[var(--shadow-card)]">
          Inspection d’incident
        </button>
      </div>
      <p className="mt-3 px-1 text-[12.5px] text-muted">États des lieux, premières visites, visites commerciales, constats d’incident : tout ce que vous saisissez ici est déjà dans LocMate en rentrant.</p>
      {recent.length > 0 && (
        <>
          <div className="mt-6 mb-2 flex items-center justify-between">
            <span className="text-[16px] font-bold">États des lieux</span>
            <span className="text-[12.5px] text-muted">{recent.length}</span>
          </div>
          <div className="space-y-2">
            {recent.map((e) => {
              const p = e.rooms.flatMap((r) => r.items)
              const done = p.filter((i) => i.state).length
              return (
                <button key={e.id} onClick={() => nav(`/edl/${e.id}`)} className="flex w-full items-center gap-3 rounded-[20px] bg-white px-4 py-3 text-left shadow-[var(--shadow-card)]" data-testid="edl-row">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-frost text-[11px] font-bold text-brand">{e.kind === 'entree' ? 'Entrée' : 'Sortie'}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold">{place(e.lotId)}</span>
                    <span className="block truncate text-[12px] text-muted">
                      {e.tenantName} · {e.status === 'signe' ? `signé le ${fmtDate(e.signatures[0]?.at.slice(0, 10) ?? e.date)}` : `${done} / ${p.length} contrôlés`}
                    </span>
                  </span>
                  <Status tone={e.status === 'signe' ? 'ok' : 'warn'}>{e.status === 'signe' ? 'Signé' : 'À reprendre'}</Status>
                </button>
              )
            })}
          </div>
        </>
      )}
      <div className="mt-6 mb-2 flex items-center justify-between">
        <span className="text-[16px] font-bold">Mes visites</span>
        <span className="text-[12.5px] text-muted">{visits.length}</span>
      </div>
      <div className="space-y-2">
        {visits.map((v) => {
          const lot = lots.find((l) => l.id === v.lotId)
          return (
            <button key={v.id} onClick={() => (lot ? open({ kind: 'lot', id: lot.id }) : nav(`/visite/${v.id}`))} className="flex w-full items-center gap-3 rounded-[20px] bg-white px-4 py-3 text-left shadow-[var(--shadow-card)]">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-frost text-brand">{v.photos[0] ? <img src={v.photos[0].src} className="h-full w-full object-cover" /> : <Building2 size={17} />}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold">{v.property.buildingName || v.property.address} {v.property.unit}</span>
                <span className="block truncate text-[12px] text-muted">{v.kind === 'commerciale' ? `Visite commerciale · ${v.candidate?.name || 'candidat'}` : `${fmtDate(v.date)} · ${v.photos.length} photo${v.photos.length > 1 ? 's' : ''}`}</span>
              </span>
              <Status tone={lot ? 'warn' : v.status === 'terminee' ? 'ok' : 'neutral'}>{lot ? lotStatusMeta[lot.status].label : v.status === 'terminee' ? 'Terminée' : 'Brouillon'}</Status>
            </button>
          )
        })}
      </div>
    </>
  )
}
