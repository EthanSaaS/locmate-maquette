import { vacancyReminder } from '../data/obligations'
import { avisDates, ofMonth, useMonthCalendar, type CalEvent } from '../lib/monthCalendar'
import { DoneButton } from '../ui/Motion'
import { AnimatePresence, motion } from 'motion/react'
import { Settings2, TrendingUp, Building2, Landmark, Upload, Search, AlertTriangle, BellRing, Copy, MessageSquare, ArrowLeft, ArrowRight, CalendarClock, Check, Scale, ChevronRight, FileSignature, Layers, List, Send, ShieldCheck, UserPlus, Users, Wallet, Wrench, X, ChevronDown, Download } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { STEP_NAMES, TO_COMPLETE, installPending, questionsLeft, stepNumber, useInstall } from '../domain/install'
import { situation } from '../lib/incidentFlow'
import { PhaseBar } from '../ui/IncidentKit'
import type { Ticket } from '../data/extra'
import { PERIOD, TODAY, daysBetween } from '../data/seed'
import type { Building, Lot, Quartier } from '../data/types'
import { dueOf, lotStatement, paidOf, statusOf, totalOf } from '../lib/finance'
import { eur, fmtDate, fmtDayMonth, monthLabel, pct, relDays, todayLong } from '../lib/format'
import { useMetrics, useStatementInput } from '../lib/selectors'
import { lotStatusMeta, regimeMeta } from '../lib/status'
import { useCan, useMe, usePerm, useStore, useTickets, useIncidentCaps } from '../store/store'
import { BankImportDialog } from '../ui/BankImport'
import { Avatar, Button, Count, Mate, Status, cn, type Tone } from '../ui/kit'
import { Crumbs } from '../ui/MonacoMap'
import { Map3D, type Marker } from '../ui/Map3D'
import { useBalances } from './Compta'
import { RelanceSheet } from './sheets'
import { DemoDayPicker } from '../ui/Presenter'
import { QuittancesSheet } from '../ui/QuittancesSheet'
import { LeaseTaskSheet, useLeaseTasks, type TaskSheetState } from '../ui/LeaseTasks'
import { copyText, relanceText } from './Messages'
import { TICKET_STAGE, stageText } from '../data/extra'
import { stageOf, type Prospect } from '../data/growth'
import { usePlanEvents } from '../lib/planning'
import { MVP, ed } from '../lib/edition'
import { BAR, mine, nowHHMM, timedFirst } from '../ui/MobilePlanning'
import { mandateExpired, parcoursLabel, useParcoursOf } from './ParcoursLocatif'
import { RadarDot, RadarReveal, prefersReducedMotion } from '../ui/RadarReveal'

type LayerKey = 'occupation' | 'loyers' | 'interventions' | 'relocation' | 'echeances' | 'prospects'
const LAYERS: { key: LayerKey; label: string; icon: ReactNode }[] = [
  { key: 'occupation', label: 'Tout', icon: <Users size={15} /> },
  { key: 'interventions', label: 'Incidents', icon: <Wrench size={15} /> },
  { key: 'loyers', label: 'Retards', icon: <Wallet size={15} /> },
  { key: 'relocation', label: 'À louer', icon: <UserPlus size={15} /> },
  { key: 'echeances', label: 'Échéances', icon: <CalendarClock size={15} /> },
]
const cellColor: Record<Tone | 'faint', string> = {
  ok: 'bg-[#d6f5e6] text-[#067647]',
  brand: 'bg-gradient-to-br from-[#2a74ff] to-[#0a4fe0] text-white',
  warn: 'bg-[#ffe9c2] text-[#b54708]',
  crit: 'bg-[#ffd9d4] text-[#c0352b]',
  neutral: 'bg-[#e8eef9] text-muted',
  faint: 'bg-[#f1f4fa] text-faint',
}

/** Un sujet repéré par LocMate, rangé par urgence. */
type Bucket = 'late' | 'now' | 'next'
type Found = { key: string; bucket: Bucket; n?: number; icon?: ReactNode; title: string; sub: string; go: () => void; hover?: string; done?: ReactNode; testid: string }
const BUCKET: Record<Bucket, { name: string; label: string; dot: string }> = {
  late: { name: 'En retard', label: 'text-crit', dot: 'bg-gradient-to-br from-[#e5604f] to-[#b92d20] text-white' },
  now: { name: 'Aujourd’hui', label: 'text-brand', dot: 'bg-gradient-to-br from-[#3b82ff] to-[#0b46c9] text-white' },
  next: { name: 'Bientôt', label: 'text-faint', dot: 'bg-frost text-brand' },
}

export default function MapHome() {
  const nav = useNavigate()
  const m = useMetrics()
  const bal = useBalances()
  const buildings = useStore((s) => s.buildings)
  const lots = useStore((s) => s.lots)
  const echeances = useStore((s) => s.echeances)
  const leases = useStore((s) => s.leases)
  const tickets = useTickets()
  const canIncidents = useCan('incident_management')
  const tenants = useStore((s) => s.tenants)
  const feed = useStore((s) => s.bankFeed)
  const relances = useStore((s) => s.relances)
  const obligations = useStore((s) => s.obligations)
  const completeObligation = useStore((s) => s.completeObligation)
  const lastStatement = useStore((s) => s.lastStatement)
  const callsToValidate = useStore((s) => s.fundCalls).filter((c) => c.status === 'a_valider').length
  const canMoney = usePerm('argent')
  const me = useMe()
  const [importing, setImporting] = useState(false)
  const relancedToday = (tenantId: string) => relances.some((r) => r.tenantId === tenantId && r.date === TODAY)
  const [layer, setLayer] = useState<LayerKey>('occupation')
  const [todoCat, setTodoCat] = useState<'tout' | 'loyers' | 'incidents' | 'obligations' | 'baux'>('tout')
  const leaseTodo = useLeaseTasks()
  const avisDl = useStore((s) => s.avisDownloaded)
  const avisCal = avisDates(useStore((s) => s.monthCalendar))
  const [taskSheet, setTaskSheet] = useState<TaskSheetState>(null)
  const [quitOpen, setQuitOpen] = useState(false)
  const [liveOpen, setLiveOpen] = useState(false)
  const [peek, setPeek] = useState<string | null>(null)
  const peekTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const hoverLot = (lotId: string | null) => {
    clearTimeout(peekTimer.current)
    peekTimer.current = setTimeout(() => setPeek(lotId ? lots.find((l) => l.id === lotId)?.buildingId ?? null : null), lotId ? 350 : 500)
  }
  const canGrowth = useCan('growth_crm')
  const prospects = useStore((s) => s.prospects)
  const prospectsIn = (bId: string) => prospects.filter((p) => p.buildingId === bId && p.stage !== 'perdu' && !p.convertedOwnerId)
  const baseLayers = canIncidents ? LAYERS : LAYERS.filter((l) => l.key !== 'interventions')
  const layers = canGrowth ? [...baseLayers, { key: 'prospects' as LayerKey, label: 'Prospects', icon: <TrendingUp size={15} /> }] : baseLayers
  const [quartier, setQuartier] = useState<Quartier | null>(null)
  const [bId, setBId] = useState<string | null>(null)
  const [lotId, setLotId] = useState<string | null>(null)

  const cur = (lotId: string) => echeances.find((e) => e.lotId === lotId && e.period === PERIOD)
  const openTicket = (lotId: string) => tickets.find((t) => t.lotId === lotId && t.stage !== 'termine')
  const artisanLinks = useStore((s) => s.artisanLinks)
  // Incidents qui attendent une action de l'agence : ils pulsent sur la carte et remontent dans le suivi en direct
  const caps = useIncidentCaps()
  const live = useMemo(() => (canIncidents ? tickets.filter((t) => t.stage !== 'termine').map((t) => ({ t, sit: situation(t, { hasLink: artisanLinks.some((l) => l.ticketId === t.id && l.status === 'actif'), caps }) })) : []), [tickets, artisanLinks, canIncidents, caps.artisanPortal, caps.ownerApproval, caps.insurance]) // eslint-disable-line react-hooks/exhaustive-deps
  const actionLots = new Set(live.filter((x) => x.sit.waiting === 'vous').map((x) => x.t.lotId))

  /** Couleur d'un lot selon le calque actif. */
  const lotTone = (l: Lot): { tone: Tone | 'faint'; hint: string } => {
    if (layer === 'occupation') {
      const t = { loue: 'ok', vacant: 'brand', preavis: 'warn', travaux: 'neutral', signature: 'brand', preparation: 'warn', hors_gestion: 'neutral', brouillon: 'neutral', vente: 'neutral' } as const
      return { tone: t[l.status], hint: lotStatusMeta[l.status].label }
    }
    if (layer === 'loyers') {
      const e = cur(l.id)
      if (!e) return { tone: 'faint', hint: 'Pas de loyer ce mois' }
      const s = statusOf(e)
      return { tone: s === 'paye' ? 'ok' : s === 'partiel' ? 'warn' : s === 'retard' ? 'crit' : 'neutral', hint: s === 'paye' ? 'Payé' : s === 'partiel' ? `Partiel · reste ${eur(dueOf(e))}` : s === 'retard' ? `En retard · ${eur(dueOf(e))}` : 'À venir' }
    }
    if (layer === 'interventions') {
      const t = openTicket(l.id)
      return t ? { tone: t.urgency === 'urgent' ? 'crit' : 'warn', hint: t.title } : { tone: 'faint', hint: 'Rien en cours' }
    }
    if (layer === 'relocation') {
      if (l.status !== 'vacant' && l.status !== 'preavis') return { tone: 'faint', hint: 'Loué' }
      return { tone: 'brand', hint: l.status === 'preavis' ? 'Préavis en cours' : 'Vacant' }
    }
    const lease = leases.find((x) => x.id === l.leaseId)
    if (!lease) return { tone: 'faint', hint: '—' }
    if (lease.status === 'preavis') return { tone: 'warn', hint: `Départ le ${fmtDate(lease.end)}` }
    if (lease.status === 'brouillon' || lease.status === 'signature') return { tone: 'brand', hint: `Entrée le ${fmtDate(lease.start)}` }
    if (daysBetween(TODAY, lease.end) <= 90) return { tone: 'brand', hint: `Fin de bail le ${fmtDate(lease.end)}` }
    return { tone: 'faint', hint: `Bail jusqu’au ${fmtDate(lease.end)}` }
  }

  const marker = (b: Building): Marker | null => {
    const bl = lots.filter((l) => l.buildingId === b.id)
    if (layer === 'prospects') {
      const n = prospectsIn(b.id).length
      return n ? { value: `${n} prospect${n > 1 ? 's' : ''}`, tone: 'prospect' } : null
    }
    if (layer === 'occupation') {
      const occ = bl.filter((l) => l.status === 'loue' || l.status === 'preavis').length / bl.length
      return { value: pct(occ * 100, 0), tone: occ === 1 ? 'ok' : 'brand', pulse: bl.some((l) => l.status === 'vacant' || actionLots.has(l.id)) }
    }
    if (layer === 'loyers') {
      const late = bl.filter((l) => cur(l.id) && statusOf(cur(l.id)!) === 'retard').length
      return late ? { value: `${late} retard${late > 1 ? 's' : ''}`, tone: 'crit', pulse: true } : { value: 'À jour', tone: 'ok' }
    }
    if (layer === 'interventions') {
      const ts = bl.map((l) => openTicket(l.id)).filter(Boolean)
      return ts.length ? { value: String(ts.length), tone: ts.some((t) => t!.urgency === 'urgent') ? 'crit' : 'warn', pulse: ts.some((t) => t!.urgency === 'urgent') } : null
    }
    if (layer === 'relocation') {
      const free = bl.filter((l) => l.status === 'vacant' || l.status === 'preavis' || l.status === 'preparation')
      return free.length ? { value: `${free.length} à louer`, tone: 'brand', pulse: true } : null
    }
    const hits = bl.filter((l) => lotTone(l).tone !== 'faint')
    const crit = hits.some((l) => lotTone(l).tone === 'crit')
    return hits.length ? { value: String(hits.length), tone: crit ? 'crit' : hits.some((l) => lotTone(l).tone === 'warn') ? 'warn' : 'brand', pulse: crit } : null
  }

  const lotCount = (b: Building) => lots.filter((l) => l.buildingId === b.id).length
  const quartierStat = (q: Quartier): Marker | null => {
    const ql = lots.filter((l) => buildings.find((b) => b.id === l.buildingId)?.quartier === q)
    if (layer === 'prospects') {
      const n = prospects.filter((p) => p.buildingId && buildings.find((b) => b.id === p.buildingId)?.quartier === q && p.stage !== 'perdu' && !p.convertedOwnerId).length
      return n ? { value: `${n} prospect${n > 1 ? 's' : ''}`, tone: 'prospect' } : null
    }
    if (layer === 'occupation') {
      const occ = ql.filter((l) => l.status === 'loue' || l.status === 'preavis').length / ql.length
      return { value: pct(occ * 100, 0), tone: occ === 1 ? 'ok' : 'brand' }
    }
    const hits = ql.filter((l) => {
      const t = lotTone(l).tone
      return layer === 'loyers' ? t === 'crit' : t !== 'faint'
    })
    if (!hits.length) return layer === 'loyers' ? { value: 'À jour', tone: 'ok' } : null
    const tone = hits.some((l) => lotTone(l).tone === 'crit') ? 'crit' : layer === 'relocation' || layer === 'echeances' ? 'brand' : 'warn'
    const label = { loyers: 'retard', interventions: 'intervention', relocation: 'à louer', echeances: 'échéance', occupation: '' }[layer]
    return { value: `${hits.length} ${label}${hits.length > 1 && layer !== 'relocation' ? 's' : ''}`, tone, pulse: tone === 'crit' }
  }

  // Alertes du jour, chacune rattachée à un lieu
  const place = (id: string) => {
    const l = lots.find((x) => x.id === id)!
    return `${buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}`
  }
  const alerts = useMemo(() => {
    const out: { id: string; lotId: string; layer: LayerKey; tone: Tone; icon: ReactNode; title: string; sub?: string; oblId?: string; legal?: boolean; task?: TaskSheetState; group?: boolean; n?: number; short?: string; line?: string; late?: boolean; soon?: boolean }[] = []
    const bel = tenants.find((t) => t.lastName === 'Bellandi')
    if (bel && echeances.some((e) => e.tenantId === bel.id && statusOf(e) === 'retard')) out.push({ id: 'bel', lotId: bel.lotId!, layer: 'loyers', tone: 'crit', icon: <AlertTriangle size={15} />, title: '2 loyers impayés · 2 700 €' })
    // Virements incomplets rapprochés : le reste dû est détecté sans pointage manuel
    echeances
      .filter((e) => e.period === PERIOD && statusOf(e) === 'partiel' && !relancedToday(e.tenantId))
      .sort((a, b) => dueOf(b) - dueOf(a))
      .slice(0, 2)
      .forEach((e) => out.push({ id: 'p' + e.id, lotId: e.lotId, layer: 'loyers', tone: 'warn', icon: <Wallet size={15} />, title: `Paiement partiel · reste ${eur(dueOf(e))}` }))
    leases.filter((l) => l.status === 'brouillon').slice(0, 1).forEach((l) => out.push({ id: l.id, lotId: l.lotId, layer: 'echeances', tone: 'warn', icon: <FileSignature size={15} />, title: 'Bail préparé à valider', short: 'Bail à valider' }))
    // Tâches de bail, au moment fixé par les règles de chaque bail (lib/leaseTasks)
    leaseTodo
      .filter((t) => t.kind === 'echeance')
      .forEach((t) => out.push({ id: t.key, lotId: t.lotId, layer: 'echeances', tone: t.late ? 'crit' : 'warn', icon: <CalendarClock size={15} />, title: `Bail à échéance le ${fmtDate(t.date)}`, sub: t.late ? 'délai de préavis dépassé' : `préavis avant le ${fmtDate(t.deadline!)}`, task: { kind: 'echeance', key: t.key }, late: t.late, soon: !t.late }))
    for (const [kind, label, Icon] of [
      ['indexation', 'Indexations à appliquer', TrendingUp],
      ['avis', 'Avis d’échéance à envoyer', Send],
      ['assurance', 'Attestations d’assurance à demander', ShieldCheck],
    ] as const) {
      const g = leaseTodo.filter((t) => t.kind === kind)
      if (!g.length) continue
      const late = g.filter((t) => t.late).length
      // Proposition C : les révisions de loyer se vérifient dans les avis du mois, une seule ligne « Avis d’échéance de … »
      // Les avis apparaissent le jour d'envoi du calendrier ; les révisions, seules, dans les 7 jours qui précèdent
      const avisT = TODAY >= avisCal.send ? leaseTodo.filter((t) => t.kind === 'avis') : []
      if (kind === 'indexation') {
        if (!avisT.length && TODAY >= avisCal.revisionsFrom) out.push({ id: `group-${kind}`, lotId: g[0].lotId, layer: 'echeances', tone: 'brand', icon: <TrendingUp size={15} />, title: `Révisions de loyer à vérifier · ${g.length}`, sub: TODAY < avisCal.send ? `à valider avant les avis du ${fmtDayMonth(avisCal.send)}` : 'calculées par LocMate · à valider', task: { kind }, group: true, n: g.length, short: 'Révisions de loyer', line: TODAY < avisCal.send ? `à valider avant le ${fmtDayMonth(avisCal.send)}` : 'calculées par LocMate · à valider', soon: TODAY < avisCal.send })
        continue
      }
      if (kind === 'avis') {
        if (!avisT.length) continue
        const revs = leaseTodo.filter((t) => t.kind === 'indexation')
        const nWait = g.filter((a) => revs.some((r) => r.leaseId === a.leaseId)).length
        const nDl = g.filter((a) => avisDl[a.key]).length
        const mois = monthLabel(g[0].date.slice(0, 7)).replace(/ \d{4}$/, '')
        const de = /^[aoéèu]/i.test(mois) ? `d’${mois}` : `de ${mois}`
        out.push({ id: `group-${kind}`, lotId: g[0].lotId, layer: 'echeances', tone: 'brand', icon: <Download size={15} />, title: `Avis d’échéance ${de} · ${g.length}`, sub: revs.length ? `${revs.length} révision${revs.length > 1 ? 's' : ''} de loyer à vérifier · ${g.length - nWait} prêts` : nDl ? `${nDl} téléchargé${nDl > 1 ? 's' : ''} sur ${g.length}` : 'prêts à télécharger', task: { kind }, group: true, n: g.length, short: `Avis d’échéance ${de}` })
        continue
      }
      out.push({ id: `group-${kind}`, lotId: g[0].lotId, layer: 'echeances', tone: late ? 'crit' : 'brand', icon: <Icon size={15} />, title: `${label} · ${g.length}`, sub: late ? `${late} en retard` : `à partir du ${fmtDate(g[0].date)}`, task: { kind }, group: true, n: g.length, short: kind === 'assurance' ? 'Attestations d’assurance' : label, line: late ? `à demander · ${late} en retard` : `à partir du ${fmtDayMonth(g[0].date)}`, late: late > 0, soon: !late && g[0].date > TODAY })
    }
    // Obligations légales après un départ (lois n° 887 et n° 1.235) : les retards d'abord
    obligations
      .filter((o) => o.status === 'a_faire')
      .forEach((o) => {
        const r = o.kind === 'declaration_vacance' ? vacancyReminder(o, TODAY) : null
        // Déclaration : en tête de liste pendant tout le délai, jusqu'au clic sur « Fait »
        out.splice(o.kind === 'declaration_vacance' ? 0 : out.length, 0, { id: o.id, lotId: o.lotId, layer: 'echeances', tone: r?.late || (o.due && daysBetween(TODAY, o.due) <= 3) ? 'crit' : 'warn', icon: <Scale size={15} />, title: r ? r.title : 'Insertion au Journal de Monaco avant le bail', sub: r?.detail, oblId: r ? o.id : undefined, legal: true, short: r ? r.title : 'Journal de Monaco', line: r ? undefined : `${place(o.lotId)} · avant le bail`, late: !!r?.late, soon: !r })
      })
    return out
  }, [tickets, tenants, echeances, leases, m.ending, relances, obligations, leaseTodo, avisDl, avisCal.send, avisCal.revisionsFrom])

  // À faire aujourd'hui : déclarations de vacance d'abord, puis les incidents qui attendent l'agence, puis le reste
  const todo = useMemo(() => {
    const cat = (x: (typeof alerts)[number]) => (x.layer === 'loyers' ? 'loyers' : x.layer === 'interventions' ? 'incidents' : x.legal || x.oblId ? 'obligations' : 'baux')
    const inc: typeof alerts = live.filter((x) => x.sit.waiting === 'vous').sort((p, q) => Number(q.t.urgency === 'urgent') - Number(p.t.urgency === 'urgent')).map((x) => ({ id: `t-${x.t.id}`, lotId: x.t.lotId, layer: 'interventions' as LayerKey, tone: (x.t.urgency === 'urgent' ? 'crit' : 'warn') as Tone, icon: <Wrench size={15} />, title: x.t.title, sub: x.t.urgency === 'urgent' ? `urgent · ${x.sit.title.toLowerCase()}` : x.sit.title, oblId: undefined as string | undefined, legal: false }))
    const decl = alerts.filter((x) => x.oblId)
    const rest = alerts.filter((x) => !x.oblId)
    return [...decl, ...inc, ...rest].map((x) => ({ ...x, cat: cat(x) }))
  }, [alerts, live])
  // Les déclarations de vacance restent en tête pendant tout le délai ; le reste est rangé par groupe
  // Ce que LocMate a préparé (obligations, avis, indexations, attestations, bail prêt) sort de « À faire » et passe sous le personnage
  const isPrepared = (x: (typeof todo)[number]) => !!x.oblId || x.cat === 'obligations' || ('group' in x && !!x.group) || x.title === 'Bail préparé à valider'
  // Calendrier du mois de l'agence : alerte le jour J, puis en retard tant que ce n'est pas fait.
  // Les avis déjà préparés par LocMate (tâches de bail) portent la date du calendrier ; les reversements prêts ne sont pas répétés.
  const calendar = useMonthCalendar()
  const markCal = useStore((s) => s.markCalendarDone)
  const avisAlert = calendar.alerts.find((e) => e.kind === 'avis')
  const prepared = todo
    .filter(isPrepared)
    .map((x) => (x.id === 'group-avis' && avisAlert?.state === 'retard' ? { ...x, tone: 'crit' as const, sub: `prévus le ${fmtDayMonth(avisAlert.date)} · ${x.sub}` } : x))
  const calAlerts = calendar.alerts.filter((e) => !(e.kind === 'avis' && todo.some((x) => x.id === 'group-avis')))
  const [mateOpen, setMateOpen] = useState(true)
  const planEvents = usePlanEvents()
  const dayEvents = planEvents.filter((e) => mine(e, me.id) && e.date === TODAY && e.start).sort(timedFirst)
  const nextEvent = dayEvents.find((e) => (e.start ?? '') >= nowHHMM()) ?? dayEvents[0]
  // Installation de l'agence : ce qui reste à terminer (parcours d'accueil quitté avant la fin)
  const install = useInstall((x) => x.i)
  const setInstall = useInstall((x) => x.set)
  const installRows: [string, string, string, string][] = !installPending(install)
    ? []
    : ([
        !install.done && ['resume', 'Reprendre votre installation', `étape ${stepNumber(install.step)} sur 7 · ${STEP_NAMES[stepNumber(install.step) - 1].toLowerCase()}`, install.step],
        install.done && questionsLeft(install) > 0 && ['questions', `Répondre à ${questionsLeft(install)} question${questionsLeft(install) > 1 ? 's' : ''}`, 'sur vos fichiers importés', '4b'],
        install.done && install.files && TO_COMPLETE - install.fixed.length > 0 && ['biens', `Compléter ${TO_COMPLETE - install.fixed.length} bien${TO_COMPLETE - install.fixed.length > 1 ? 's' : ''}`, 'une information manque', '5'],
        install.done && !install.soldesOk && ['soldes', 'Valider vos soldes de départ', 'ouvre les reversements', install.bascule ? '6c' : '6a'],
      ].filter(Boolean) as [string, string, string, string][])
  // Ce que LocMate a repéré, en une seule liste rangée par urgence : en retard, aujourd'hui, bientôt.
  // Un sujet = une ligne : l'étape du calendrier (reversements, relevés) et ce que LocMate a préparé pour elle sont réunis.
  const month = ofMonth(PERIOD)
  const found: Found[] = []
  const revCal = calAlerts.find((e) => e.kind === 'reversement')
  const relCal = calAlerts.find((e) => e.kind === 'releve')
  const planned = (e: CalEvent) => (e.state === 'retard' ? `prévus le ${fmtDayMonth(e.date)}` : 'prévus aujourd’hui')
  for (const e of calAlerts) {
    if (e.kind === 'releve' && m.releveReady > 0) continue
    const rev = e.kind === 'reversement'
    found.push({
      key: e.key,
      bucket: e.state === 'retard' ? 'late' : 'now',
      n: rev ? m.toOrderReversements || m.readyVirements || undefined : undefined,
      icon: <CalendarClock size={14} />,
      title: e.label,
      sub: rev ? `${planned(e)}${m.toOrderReversements ? ` · ${eur(m.toOrderAmount)}` : ''}` : e.state === 'retard' ? `prévu le ${fmtDayMonth(e.date)} · en retard` : 'prévu aujourd’hui',
      go: () => nav(e.to),
      done: e.kind === 'avis' || e.kind === 'bank' ? <button onClick={(ev) => (ev.stopPropagation(), markCal(e.key))} className="h-7 shrink-0 rounded-lg border border-line bg-white px-2.5 text-[12px] font-semibold hover:border-brand hover:text-brand" data-testid={`map-cal-done-${e.kind}`}>Fait</button> : undefined,
      testid: `map-cal-${e.kind}`,
    })
  }
  if (m.releveReady > 0) found.push({ key: 'releves', bucket: relCal?.state === 'retard' ? 'late' : 'now', n: m.releveReady, title: 'Relevés de gestion', sub: relCal?.state === 'retard' ? `${month} · prévus le ${fmtDayMonth(relCal.date)}` : `${month} · à vérifier et valider`, go: () => nav('/argent?vue=proprietaires&sous=releves'), testid: 'map-prepared-releves' })
  if (m.toOrderReversements > 0 && !revCal) found.push({ key: 'rev-calc', bucket: 'now', n: m.toOrderReversements, title: 'Reversements calculés', sub: `à mettre dans un ordre · ${eur(m.toOrderAmount)}`, go: () => nav('/argent?vue=proprietaires&sous=reversements'), testid: 'map-prepared-rev-calc' })
  if (m.ordersToTransmit > 0) found.push({ key: 'rev', bucket: 'now', n: m.ordersToTransmit, title: 'Ordres de virements', sub: 'à remettre à votre banque', go: () => nav('/argent?vue=proprietaires&sous=reversements'), testid: 'map-prepared-rev' })
  if (m.quittancesReady > 0) found.push({ key: 'quit', bucket: 'now', n: m.quittancesReady, title: `Quittances ${month}`, sub: ed('prêtes à envoyer', 'prêtes à télécharger'), go: () => setQuitOpen(true), testid: 'map-prepared-quit' })
  for (const x of prepared) {
    const late = !!x.late || (x.id === 'group-avis' && x.tone === 'crit')
    found.push({
      key: x.id,
      bucket: late ? 'late' : x.soon ? 'next' : 'now',
      n: x.n ?? 1,
      title: x.short ?? x.title,
      sub: x.line ?? (x.group ? x.sub ?? '' : `${place(x.lotId)}${x.sub ? ` · ${x.sub}` : ''}`),
      go: () => (setPeek(null), x.task ? setTaskSheet(x.task) : focus(x.lotId, x.layer)),
      // Survol : la carte s'approche du logement, sans quitter la liste
      hover: x.group ? undefined : x.lotId,
      done: x.oblId ? <DoneButton onDone={() => completeObligation(x.oblId!, { date: TODAY })} /> : undefined,
      testid: x.oblId ? 'map-vacancy' : x.task ? `map-task-${x.task.kind}` : 'map-todo',
    })
  }
  if (callsToValidate > 0) found.push({ key: 'calls', bucket: 'now', n: callsToValidate, title: 'Appels de fonds', sub: 'à valider avant les travaux', go: () => nav('/argent?vue=loyers&sous=appels'), testid: 'map-prepared-calls' })
  const nFound = found.length
  const nLate = found.filter((f) => f.bucket === 'late').length
  const foundRow = (f: Found) => (
    <div
      key={f.key}
      role="button"
      tabIndex={0}
      title={`${f.title} · ${f.sub}`}
      onClick={f.go}
      onKeyDown={(e) => e.key === 'Enter' && f.go()}
      onMouseEnter={() => f.hover && hoverLot(f.hover)}
      onMouseLeave={() => hoverLot(null)}
      className="group flex w-full cursor-pointer items-center gap-[11px] rounded-xl py-[5px] pr-2 pl-1.5 text-left hover:bg-frost"
      data-testid={f.testid}
    >
      <span className={cn('num flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full text-[12.5px] font-bold', BUCKET[f.bucket].dot)}>{f.n ?? f.icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] leading-[1.3] font-bold">{f.title}</span>
        <span className={cn('block truncate text-[11.5px] leading-[1.3]', f.bucket === 'late' ? 'text-crit' : 'text-muted')}>{f.sub}</span>
      </span>
      {f.done ?? <ChevronRight size={14} className="shrink-0 text-faint transition group-hover:translate-x-0.5 group-hover:text-brand" />}
    </div>
  )

  const focus = (lotId: string, l: LayerKey) => {
    const lot = lots.find((x) => x.id === lotId)!
    setLayer(l)
    setQuartier(buildings.find((b) => b.id === lot.buildingId)!.quartier)
    setBId(lot.buildingId)
    setLotId(lotId)
  }

  const [params, setParams] = useSearchParams()
  // Fin du parcours locatif (« &radar=1 ») : cinématique radar sur le bien, une seule fois, une fois la caméra posée
  const root = useRef<HTMLDivElement>(null)
  const [radar, setRadar] = useState<null | { lotId: string; phase: 'wait' | 'play' | 'dot'; x: number; y: number; title: string; address: string }>(null)
  useEffect(() => {
    const f = params.get('focus')
    if (f && lots.some((l) => l.id === f)) {
      setTimeout(() => focus(f, 'occupation'), 400)
      if (params.get('radar') === '1') {
        const l = lots.find((x) => x.id === f)!
        const b = buildings.find((x) => x.id === l.buildingId)!
        setRadar({ lotId: f, phase: 'wait', x: 0, y: 0, title: `${b.name} · lot ${l.number}`, address: `${b.address}, ${b.quartier}, Monaco` })
        // Position : le bien choisi est centré dans la zone visible de la carte (entre le panneau de gauche et celui du lot)
        setTimeout(() => {
          const r = root.current?.getBoundingClientRect()
          const w = r?.width ?? window.innerWidth
          const h = r?.height ?? window.innerHeight
          const compact = w < 768
          setRadar((x) => x && { ...x, phase: 'play', x: compact ? w / 2 : (400 + (w - 460)) / 2, y: h / 2 })
        }, 2400)
      }
      setParams({}, { replace: true })
    }
  }, [params.get('focus')]) // eslint-disable-line react-hooks/exhaustive-deps
  // Le point reste allumé jusqu'à ce que l'on déplace la carte ou que l'on change de bien
  useEffect(() => {
    if (radar?.phase !== 'dot') return
    const el = root.current
    const off = (e: Event) => (e.target as HTMLElement)?.tagName === 'CANVAS' && setRadar(null)
    el?.addEventListener('pointerdown', off)
    el?.addEventListener('wheel', off)
    return () => (el?.removeEventListener('pointerdown', off), el?.removeEventListener('wheel', off))
  }, [radar?.phase])
  useEffect(() => {
    if (radar && radar.phase !== 'wait' && lotId !== radar.lotId) setRadar(null)
  }, [lotId]) // eslint-disable-line react-hooks/exhaustive-deps
  const building = buildings.find((b) => b.id === bId)
  const lot = lots.find((x) => x.id === lotId)

  return (
    <div ref={root} className="luminous relative h-full overflow-hidden">
      {radar?.phase === 'play' && <RadarReveal x={radar.x} y={radar.y} title={radar.title} address={radar.address} onDone={() => setRadar((r) => r && { ...r, phase: 'dot' })} />}
      {radar?.phase === 'dot' && <RadarDot x={radar.x} y={radar.y} pulse={!prefersReducedMotion()} />}
      <Map3D
            buildings={buildings}
            lotCount={lotCount}
            quartier={quartier}
            selected={bId}
            onQuartier={(q) => (setQuartier(q), setBId(null), setLotId(null))}
            onSelect={(id) => (setBId(id), setLotId(null))}
            marker={marker}
            quartierStat={quartierStat}
        padLeft={400}
            peek={quartier ? null : peek}
          />

      <LeaseTaskSheet state={taskSheet} onClose={() => setTaskSheet(null)} onSwitch={setTaskSheet} />
      <QuittancesSheet open={quitOpen} onClose={() => setQuitOpen(false)} />
      {/* Fil d'Ariane et recherche sur la carte */}
      <div className="absolute top-[88px] left-1/2 z-30 flex -translate-x-1/2 items-center gap-2">
        <MapSearch onPick={(lotId) => focus(lotId, layer)} onBuilding={(id) => { const bb = buildings.find((x) => x.id === id)!; setQuartier(bb.quartier); setBId(id); setLotId(null) }} />
        <Crumbs quartier={quartier} building={building?.name} onRoot={() => (setQuartier(null), setBId(null), setLotId(null))} onQuartier={() => (setBId(null), setLotId(null))} />
      </div>

      {/* Panneau Aujourd'hui */}
      <AnimatePresence>
        {quartier && (
          <motion.aside key="qp" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.35 }} className="glass-panel absolute top-[92px] bottom-24 left-4 z-20 hidden w-[340px] flex-col overflow-hidden rounded-[28px] md:flex md:left-6">
            <QuartierPanel q={quartier} buildings={buildings.filter((b) => b.quartier === quartier)} marker={marker} selected={bId} onSelect={(id) => (setBId(id), setLotId(null))} />
          </motion.aside>
        )}
        {!quartier && (
          <motion.aside key="today" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.35 }} className="glass-panel absolute top-[92px] left-4 z-20 hidden max-h-[calc(100%-104px)] w-[360px] flex-col overflow-y-auto overscroll-contain rounded-[28px] md:flex md:left-6">
            <div className="shrink-0 px-6 pt-5">
              {MVP ? <DemoDayPicker label={todayLong()} /> : <div className="text-[13px] font-medium text-muted">{todayLong()}</div>}
              <div role="heading" aria-level={1} className="mt-0.5 truncate text-[32px] leading-tight font-bold tracking-[-0.035em]">Bonjour {me.name.split(' ')[0]}.</div>
              {!MVP && <p className="mt-0.5 text-[13.5px] text-muted" data-testid="map-summary">{dayEvents.length} rendez-vous aujourd’hui.</p>}
            </div>
            {/* Le compte mandant (clic = Finances) */}
            {canMoney ? (
              <div role="button" tabIndex={0} onClick={() => nav('/argent')} onKeyDown={(e) => e.key === 'Enter' && nav('/argent')} className="group mx-4 mt-3 shrink-0 cursor-pointer rounded-[20px] bg-navy px-4 py-3.5 text-white" data-testid="map-balance">
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-[12px] text-white/65">Compte mandant · relevé du {fmtDayMonth(lastStatement.date)}</span>
                  <button onClick={(e) => (e.stopPropagation(), setImporting(true))} aria-label="Importer le relevé du jour" title={feed.length ? `${feed.length} loyers rapprochés au dernier import` : 'Importer le relevé du jour'} className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-[#9fd0ff] hover:bg-white/20">
                    <Upload size={13} />
                  </button>
                  <ChevronRight size={16} className="text-white/50 transition group-hover:translate-x-0.5" />
                </div>
                <Count value={bal.total} format={(n) => eur(n)} className="mt-1 block text-[24px] leading-tight font-bold tracking-[-0.03em]" />
                <div className="mt-2 flex items-center justify-between text-[12px]">
                  <span className="text-white/65">Loyers du mois</span>
                  <span className="font-semibold">{pct(m.collectionRate * 100, 0)} encaissés</span>
                </div>
                <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/15">
                  <motion.div className="h-full rounded-full bg-gradient-to-r from-[#5b9bff] to-[#9fd0ff]" animate={{ width: `${m.collectionRate * 100}%` }} transition={{ duration: 1 }} />
                </div>
              </div>
            ) : (
              <div className="mx-4 mt-3 shrink-0 rounded-2xl bg-navy px-4 py-3 text-[12.5px] text-white/80">
                {[canIncidents ? `${tickets.filter((t) => t.stage !== 'termine').length} interventions` : `${m.ending.length} fins de bail`, `${lots.filter((l) => l.status === 'vacant' || l.status === 'preavis').length} à louer`, `${leases.filter((l) => l.status === 'brouillon' || l.status === 'signature').length} baux en cours`].join(' · ')}
              </div>
            )}

            {/* Maintenant : les rendez-vous du jour (retirés de l'édition MVP, comme le Planning) */}
            {!MVP && <><div className="mt-5 flex shrink-0 items-center justify-between px-6">
              <span className="text-[12px] font-bold tracking-[0.06em] text-faint uppercase">Maintenant</span>
              <button onClick={() => nav('/planning')} className="text-[12.5px] font-semibold text-brand">Planning</button>
            </div>
            <div className="mt-2 shrink-0 space-y-2 px-4" data-testid="map-now">
              {dayEvents.length === 0 && <div className="flex items-center gap-3 rounded-2xl bg-white/60 px-4 py-3 text-[13px] text-muted"><Mate width={44} mood="repos" />Aucun rendez-vous aujourd’hui.</div>}
              {dayEvents.slice(0, 3).map((e) => (
                <button key={e.id} onClick={() => (e.lotId ? focus(e.lotId, 'occupation') : nav('/planning'))} className="flex w-full items-stretch gap-3 text-left" data-testid="map-now-event">
                  <span className={cn('w-11 shrink-0 pt-2.5 text-[13px] font-bold', e.id === nextEvent?.id ? 'text-ink' : 'text-muted')}>{e.start}</span>
                  <span className={cn('min-w-0 flex-1 rounded-xl border-l-[3px] px-3 py-2', e.id === nextEvent?.id ? (BAR[e.kind] ?? 'border-l-brand bg-frost') : 'border-l-line bg-white/70', e.done && 'opacity-50')}>
                    <span className="block truncate text-[13.5px] font-semibold">{e.title}</span>
                    <span className="block truncate text-[12px] text-muted">{e.sub}</span>
                  </span>
                </button>
              ))}
              {dayEvents.length > 3 && (
                <button onClick={() => nav('/planning')} className="block w-full pl-14 text-left text-[12.5px] font-semibold text-brand">
                  + {dayEvents.length - 3} autre{dayEvents.length - 3 > 1 ? 's' : ''} aujourd’hui
                </button>
              )}
            </div></>}

            {/* Ce que LocMate a repéré : le nuage annonce et replie ; en retard, aujourd'hui, bientôt, avec des pastilles comme sur la carte */}
            <div className="mx-4 mt-3 mb-3 shrink-0 overflow-hidden rounded-[20px] bg-white shadow-[0_8px_24px_rgba(20,50,120,0.10)]" data-testid="today-list">
              <button onClick={() => setMateOpen(!mateOpen)} aria-expanded={mateOpen} title={mateOpen ? 'Replier' : 'Voir ce que LocMate a repéré'} className="flex w-full items-center gap-3 bg-gradient-to-b from-[#eaf2ff] to-[#f6f9ff] px-3.5 pt-2.5 pb-2 text-left" data-testid="map-locmate-toggle">
                <Mate width={52} mood={nFound === 0 ? 'repos' : mateOpen ? 'clin' : 'neutre'} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[14.5px] leading-tight font-extrabold">{nFound === 0 ? 'Rien à signaler' : 'LocMate a repéré'}</span>
                  <span className="block truncate text-[12px] text-muted">
                    {nFound === 0 ? 'Tout est à jour aujourd’hui.' : `${nFound} sujet${nFound > 1 ? 's' : ''}`}
                    {nLate > 0 && <b className="text-crit"> · {nLate} en retard</b>}
                  </span>
                </span>
                <ChevronRight size={15} className={cn('shrink-0 text-faint transition-transform', mateOpen && 'rotate-90')} />
              </button>
              {mateOpen &&
                (['late', 'now', 'next'] as const).map((k) => {
                  const rows = found.filter((f) => f.bucket === k)
                  return rows.length ? (
                    <div key={k} className="border-t border-line px-1.5 pt-1.5 pb-1" data-testid={`map-group-${k}`}>
                      <div className={cn('px-2 text-[10.5px] font-extrabold tracking-[0.07em] uppercase', BUCKET[k].label)}>{BUCKET[k].name}</div>
                      {rows.map(foundRow)}
                    </div>
                  ) : null
                })}
              {mateOpen && installRows.length > 0 && (
                <div className="border-t border-line px-1.5 pt-1.5 pb-1">
                  <div className="px-2 text-[10.5px] font-extrabold tracking-[0.07em] text-faint uppercase" data-testid="map-install">Votre installation · {installRows.length} à terminer</div>
                  {installRows.map(([k, title, sub, step]) => foundRow({ key: `install-${k}`, bucket: 'next', icon: <Settings2 size={14} />, title, sub, go: () => (setInstall({ step }), nav('/installation')), testid: `map-prepared-install-${k}` }))}
                </div>
              )}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Panneau immeuble / appartement */}
      <AnimatePresence>
        {building && (
          <motion.aside key="panel" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 40 }} transition={{ type: 'spring', stiffness: 260, damping: 30 }} className="glass-panel absolute top-[92px] right-4 bottom-24 z-20 flex w-[min(440px,calc(100vw-32px))] flex-col overflow-hidden rounded-[28px] md:right-6">
            <AnimatePresence mode="wait">
              {lot ? (
                <motion.div key={lot.id} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="flex min-h-0 flex-1 flex-col">
                  <LotPanel lot={lot} building={building} onBack={() => setLotId(null)} />
                </motion.div>
              ) : (
                <motion.div key={building.id} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} className="flex min-h-0 flex-1 flex-col">
                  <BuildingPanel b={building} lots={lots.filter((l) => l.buildingId === building.id)} tone={lotTone} layer={layers.find((x) => x.key === layer)!.label} onLot={(id) => setLotId(id)} onClose={() => setBId(null)} prospects={layer === 'prospects' ? prospectsIn(building.id) : []} />
                </motion.div>
              )}
            </AnimatePresence>
          </motion.aside>
        )}
      </AnimatePresence>

      <BankImportDialog open={importing} onClose={() => setImporting(false)} />

      {/* Calques */}
      <div className="absolute bottom-5 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2">
        <div className="glass flex items-center gap-1 rounded-full p-1.5">
          {layers.map((l) => (
            <button key={l.key} onClick={() => setLayer(l.key)} className={cn('relative flex h-10 items-center gap-2 rounded-full px-3.5 text-[13.5px] font-semibold transition-colors', layer === l.key ? 'text-white' : 'text-body hover:text-ink')}>
              {layer === l.key && <motion.span layoutId="layer" className="absolute inset-0 rounded-full bg-navy" transition={{ type: 'spring', stiffness: 480, damping: 36 }} />}
              <span className="relative">{l.icon}</span>
              <span className="relative whitespace-nowrap">{l.label}</span>
            </button>
          ))}
        </div>
        <button onClick={() => nav('/biens')} className="glass flex h-[52px] items-center gap-2 rounded-full px-5 text-[13.5px] font-semibold text-body hover:text-ink">
          <List size={16} /> <span className="hidden sm:inline">Liste</span>
        </button>
      </div>

    </div>
  )
}

function BuildingPanel({ b, lots, tone, layer, onLot, onClose, prospects }: { b: Building; lots: Lot[]; tone: (l: Lot) => { tone: Tone | 'faint'; hint: string }; layer: string; onLot: (id: string) => void; onClose: () => void; prospects: Prospect[] }) {
  const nav = useNavigate()
  const buildingView = useStore((s) => s.features.immeuble)
  const echeances = useStore((s) => s.echeances)
  const occ = lots.filter((l) => l.status === 'loue' || l.status === 'preavis').length
  const rent = lots.filter((l) => l.tenantId).reduce((a, l) => a + l.rent, 0)
  const called = lots.reduce((a, l) => a + (echeances.find((e) => e.lotId === l.id && e.period === PERIOD) ? totalOf(echeances.find((e) => e.lotId === l.id && e.period === PERIOD)!) : 0), 0)
  const paid = lots.reduce((a, l) => a + (echeances.find((e) => e.lotId === l.id && e.period === PERIOD) ? paidOf(echeances.find((e) => e.lotId === l.id && e.period === PERIOD)!) : 0), 0)
  const [hover, setHover] = useState<Lot | null>(null)
  return (
    <>
      <div className="flex items-start justify-between gap-3 px-6 pt-6">
        <div>
          <div className="text-[12.5px] font-semibold text-brand">{b.quartier}</div>
          <h2 className="mt-0.5 text-[24px] leading-tight font-bold tracking-[-0.025em]">{b.name}</h2>
          <div className="mt-1 text-[13px] text-muted">
            {b.address} · {b.built} · {regimeMeta[b.regime].short}
          </div>
        </div>
        <button onClick={onClose} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-white hover:text-ink">
          <X size={18} />
        </button>
      </div>
      <div className="mt-5 grid grid-cols-3 gap-2 px-6">
        {[
          [`${occ}/${lots.length}`, 'lots loués'],
          [eur(rent), 'loyers / mois'],
          [called ? pct((paid / called) * 100, 0) : '—', 'encaissé oct.'],
        ].map(([v, l]) => (
          <div key={l} className="rounded-2xl bg-white/80 px-3 py-3">
            <div className="num text-[16px] font-bold tracking-[-0.02em]">{v}</div>
            <div className="text-[11.5px] text-muted">{l}</div>
          </div>
        ))}
      </div>
      {buildingView && (
        <div className="mt-4 px-6">
          <button onClick={() => nav(`/immeubles/${b.id}`)} className="flex w-full items-center gap-3 rounded-2xl bg-navy px-4 py-3 text-left text-white">
            <Building2 size={17} className="text-[#9fd0ff]" />
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-semibold">Ouvrir l’immeuble</span>
              <span className="block text-[12px] text-white/60">Étages, logements, parties communes</span>
            </span>
            <ArrowRight size={16} className="text-white/60" />
          </button>
        </div>
      )}
      {prospects.length > 0 && (
        <div className="mt-4 space-y-1.5 px-6">
          {prospects.map((p) => (
            <button key={p.id} onClick={() => nav(`/growth?p=${p.id}`)} className="flex w-full items-center gap-3 rounded-2xl bg-[#f3efff] px-4 py-3 text-left">
              <TrendingUp size={16} className="text-[#7c3aed]" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold">{p.name}</span>
                <span className="block text-[12px] text-muted">
                  Lots {p.units.join(', ')} · {stageOf(p.stage).label}
                </span>
              </span>
              <ArrowRight size={15} className="text-[#7c3aed]" />
            </button>
          ))}
        </div>
      )}
      <div className="mt-6 flex items-center justify-between px-6">
        <span className="text-[13.5px] font-bold">{lots.length} lot{lots.length > 1 ? 's' : ''} géré{lots.length > 1 ? 's' : ''} · {layer}</span>
        <span className="text-[12px] text-muted">Cliquez un appartement</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-3 pb-4">
        <div className="mx-auto mb-1 h-2 w-[80%] rounded-t-lg bg-white/70" />
        <div className="space-y-1.5 rounded-2xl bg-white/60 p-2">
          {groupFloors(b, lots).map((g) =>
            g.empty ? (
              <div key={g.key} className="flex h-7 items-center gap-1.5">
                <span className="num w-9 text-right text-[10.5px] text-faint">{g.label}</span>
                <span className="flex h-full flex-1 items-center justify-center rounded-lg border border-dashed border-line-strong text-[11px] text-faint">Aucun lot géré</span>
              </div>
            ) : (
              <div key={g.key} className="flex items-center gap-1.5">
                <span className="num w-9 text-right text-[11px] text-faint">{g.label}</span>
                {g.slots.map((slot) => {
                  const l = lots.find((x) => x.number === slot)
                  const pr = !l && prospects.find((p) => p.units.includes(slot))
                  if (pr)
                    return (
                      <button key={slot} onClick={() => nav(`/growth?p=${pr.id}`)} className="flex h-10 flex-1 items-center justify-center rounded-xl border border-dashed border-[#a78bfa] bg-[#f3efff] text-[10.5px] font-semibold text-[#7c3aed]" title={`Prospect : ${pr.name}`}>
                        {slot} · prospect
                      </button>
                    )
                  if (!l)
                    return (
                      <span key={slot} className="flex h-10 flex-1 items-center justify-center rounded-xl border border-dashed border-line-strong text-[10.5px] text-faint" title="Lot non géré par l’agence">
                        {slot}
                      </span>
                    )
                  const t = tone(l)
                  return (
                    <motion.button key={l.id} layout whileHover={{ y: -2 }} onMouseEnter={() => setHover(l)} onMouseLeave={() => setHover(null)} onClick={() => onLot(l.id)} className={cn('flex h-10 flex-1 items-center justify-between rounded-xl px-2.5 text-[12px] font-bold transition-colors', cellColor[t.tone])}>
                      <span>{l.number}</span>
                      <span className="num font-medium opacity-70">{l.surface} m²</span>
                    </motion.button>
                  )
                })}
              </div>
            ),
          )}
        </div>
        <div className="mt-2 flex items-center gap-2 px-1 text-[11.5px] text-faint">
          <span className="h-3 w-5 rounded border border-dashed border-line-strong" /> Lot non géré par l’agence
        </div>
        <div className="mt-3 h-12 rounded-2xl bg-white/60 px-4 py-2 text-[12.5px]">
          {hover ? (
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">
                Lot {hover.number} · {hover.type}
              </span>
              <span className="truncate text-muted">{tone(hover).hint}</span>
            </div>
          ) : (
            <span className="text-faint">Survolez un appartement pour un aperçu</span>
          )}
        </div>
      </div>
    </>
  )
}

function LotPanel({ lot, building, onBack }: { lot: Lot; building: Building; onBack: () => void }) {
  const nav = useNavigate()
  const tenant = useStore((s) => s.tenants.find((t) => t.id === lot.tenantId))
  const owner = useStore((s) => s.owners.find((o) => o.id === lot.ownerId))
  const lease = useStore((s) => s.leases.find((l) => l.id === lot.leaseId))
  const ticket = useTickets().find((t) => t.lotId === lot.id && t.stage !== 'termine')
  const echeances = useStore((s) => s.echeances)
  const openTenant = useStore((s) => s.openTenant)
  const input = useStatementInput()
  const [relance, setRelance] = useState<string | null>(null)
  const canMoneyLot = usePerm('argent')
  const e = echeances.find((x) => x.lotId === lot.id && x.period === PERIOD)
  const st = lotStatement(input, lot, PERIOD)
  const s = e ? statusOf(e) : null
  const owed = tenant ? echeances.filter((x) => x.tenantId === tenant.id && x.due <= TODAY).reduce((a, x) => a + dueOf(x), 0) : 0
  const free = lot.status === 'vacant' || lot.status === 'travaux' || lot.status === 'preparation'
  const parcours = useParcoursOf(lot.id)
  const canLease = useCan('lease_generation')

  return (
    <>
      <div className="px-6 pt-6">
        <button onClick={onBack} className="flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink">
          <ArrowLeft size={15} /> {building.name}
        </button>
        <div className="mt-3 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[26px] leading-tight font-bold tracking-[-0.025em]">Lot {lot.number}</h2>
            <div className="mt-1 text-[13px] text-muted">
              {lot.type} · {lot.surface} m² · {lot.floor}e étage · vue {lot.view.toLowerCase()}
            </div>
            <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-1 text-[11.5px] font-semibold text-body">
              <Scale size={12} className="text-brand" /> {regimeMeta[lot.regime ?? building.regime].label}
              {lot.regimeCheck?.status === 'suggere' && <span className="text-warn">· à confirmer</span>}
            </div>
          </div>
          <Status tone={lotStatusMeta[lot.status].tone}>{lotStatusMeta[lot.status].label}</Status>
        </div>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pt-5 pb-4">
        {/* Actions contextuelles */}
        {owed > 0 && tenant && <RelanceCard tenant={tenant} owed={owed} onThread={() => setRelance(tenant.id)} />}
        {ticket && <Act tone={ticket.urgency === 'urgent' ? 'crit' : 'warn'} title={ticket.title} sub={stageText(ticket, 'agency')} cta="Ouvrir" onClick={() => nav(`/interventions?id=${ticket.id}`)} />}
        {lot.status === 'preparation' && <Act tone="warn" title="Créé depuis une visite" sub="En préparation · proposition et bail sans ressaisie" cta="Préparer" onClick={() => nav(`/biens/${lot.id}`)} />}
        {free && lot.status !== 'preparation' && <Act tone="brand" title="Prêt à être loué" sub="Fiche du bien, documents et bail" cta="Ouvrir" onClick={() => nav(`/biens/${lot.id}`)} />}
        {/* Parcours locatif : lancé ou repris depuis le panneau du lot */}
        {parcours ? (
          <Act tone="brand" title="Parcours locatif en cours" sub={parcoursLabel(parcours)} cta="Reprendre" onClick={() => nav(`/parcours-locatif?lot=${lot.id}`)} />
        ) : (lot.status === 'vacant' || lot.status === 'preavis') && canLease ? (
          mandateExpired(lot.sheet?.mandat?.fin) ? (
            <Act tone="crit" title="Mandat expiré" sub="Renouvelez le mandat avant toute location" cta="Fiche" onClick={() => nav(`/biens/${lot.id}?tab=fiche`)} />
          ) : (
            <Act tone="brand" title="Lancer un parcours locatif" sub="Candidat, engagement, bail, entrée dans le bien" cta="Lancer" onClick={() => nav(`/parcours-locatif?lot=${lot.id}`)} />
          )
        ) : null}
        {lease?.status === 'brouillon' && <Act tone="warn" title="Bail préparé à valider" sub={`Entrée le ${fmtDate(lease.start)}`} cta="Relire" onClick={() => nav(`/biens/${lot.id}`)} />}

        {tenant && (
          <button onClick={() => openTenant(tenant.id)} className="flex w-full items-center gap-3 rounded-2xl bg-white/85 p-4 text-left hover:bg-white">
            <Avatar name={`${tenant.firstName} ${tenant.lastName}`} hue={tenant.hue} size={42} />
            <span className="min-w-0 flex-1">
              <span className="block text-[12px] text-faint">Locataire</span>
              <span className="block truncate text-[15px] font-semibold">
                {tenant.firstName} {tenant.lastName}
              </span>
            </span>
            <ChevronRight size={17} className="text-faint" />
          </button>
        )}

        {e && (
          <div className="rounded-2xl bg-white/85 p-4">
            <div className="flex items-center justify-between">
              <span className="text-[13px] text-muted">Loyer d’octobre</span>
              <Status tone={s === 'paye' ? 'ok' : s === 'partiel' ? 'warn' : s === 'retard' ? 'crit' : 'neutral'}>{s === 'paye' ? `Payé le ${fmtDayMonth(e.payments[e.payments.length - 1].date)}` : s === 'partiel' ? 'Partiel' : s === 'retard' ? 'En retard' : 'À venir'}</Status>
            </div>
            <div className="num mt-2 text-[22px] font-bold tracking-[-0.02em]">{eur(totalOf(e))}</div>
            {!!e.vat && <div className="text-[12px] text-muted">dont TVA {e.vatRate} % : {eur(e.vat, true)} · due par le propriétaire</div>}
            {canMoneyLot && <div className="mt-3 space-y-1.5 border-t border-line pt-3 text-[13px]">
              <Row k="Encaissé (part loyer)" v={eur(st.rentPart, true)} />
              <Row k={`Honoraires ${pct(st.rate, st.rate % 1 ? 1 : 0)}`} v={`− ${eur(st.commission, true)}`} />
              {st.expenses.map((x) => (
                <Row key={x.id} k={x.label} v={`− ${eur(x.amount, true)}`} />
              ))}
              <div className="flex justify-between pt-1 font-bold">
                <span>Pour le propriétaire</span>
                <span className="num text-brand">{eur(st.net, true)}</span>
              </div>
            </div>}
          </div>
        )}

        {lease && (
          <div className="rounded-2xl bg-white/85 p-4 text-[13px]">
            <div className="text-muted">Bail {lease.ref}</div>
            <div className="mt-1 font-semibold">
              {fmtDate(lease.start)} → {fmtDate(lease.end)}
            </div>
            <div className="mt-1 text-muted">
              Dépôt {eur(lease.deposit)} · {regimeMeta[lease.regime].short}
            </div>
          </div>
        )}

        {owner && (
          <button onClick={() => nav(`/proprietaires/${owner.id}`)} className="flex w-full items-center gap-3 rounded-2xl bg-white/85 p-4 text-left hover:bg-white">
            <Avatar name={owner.name} hue={owner.hue} size={42} square={owner.kind === 'societe'} />
            <span className="min-w-0 flex-1">
              <span className="block text-[12px] text-faint">Propriétaire</span>
              <span className="block truncate text-[15px] font-semibold">{owner.name}</span>
            </span>
            <ChevronRight size={17} className="text-faint" />
          </button>
        )}
      </div>
      <div className="border-t border-white/80 px-6 py-4">
        <Button className="w-full" iconRight={<ArrowRight size={16} />} onClick={() => nav(`/biens/${lot.id}`)}>
          Fiche complète
        </Button>
      </div>
      <RelanceSheet tenantId={relance} onClose={() => setRelance(null)} />
    </>
  )
}

/** Relance en un clic depuis la fiche du lot, puis suivi des étapes. */
function RelanceCard({ tenant, owed, onThread }: { tenant: { id: string; firstName: string; lastName: string; civility: 'M.' | 'Mme' }; owed: number; onThread: () => void }) {
  const echeances = useStore((s) => s.echeances)
  const rules = useStore((s) => s.relanceRules)
  const relances = useStore((s) => s.relances)
  const sendRelance = useStore((s) => s.sendRelance)
  const toast = useStore((s) => s.toast)
  const [open, setOpen] = useState(false)
  // Sans portail locataire (offre Centraliser), la relance se copie pour un e-mail
  const canSend = useCan('messaging')
  const unpaid = echeances.filter((e) => e.tenantId === tenant.id && e.due <= TODAY && dueOf(e) > 0).sort((a, b) => a.due.localeCompare(b.due))
  const level = Math.min(2, Math.max(0, ...unpaid.map((e) => e.relanceLevel)) + 1)
  const rule = rules.find((r) => r.level === level)
  const text = relanceText(level, tenant.civility, tenant.lastName, owed)
  const sent = relances.find((r) => r.tenantId === tenant.id && r.date === TODAY)
  const first = unpaid[0]
  const partial = first && first.payments.length > 0
  const detected = first ? (partial ? first.payments[first.payments.length - 1].date : first.due) : TODAY

  if (sent) {
    const steps: [string, string, boolean][] = [
      ['Retard détecté', `${fmtDate(detected)} · ${partial ? 'virement incomplet rapproché' : 'échéance non réglée'}`, true],
      ['Relance préparée', `${sent.subject} · selon vos règles`, true],
      ['Envoyée au locataire', ed('Espace en ligne · à l’instant', 'Par e-mail · à l’instant'), true],
      ['Règlement attendu', `Reste ${eur(owed)}`, false],
    ]
    return (
      <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl bg-white/90 p-4">
        <div className="flex items-center justify-between">
          <span className="text-[14px] font-bold">Suivi de la relance</span>
          <Status tone="brand">En cours</Status>
        </div>
        <div className="mt-3 space-y-0">
          {steps.map(([t, sub, done], i) => (
            <motion.div key={t} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.22 }} className="flex gap-3">
              <div className="flex flex-col items-center">
                <span className={cn('mt-0.5 flex h-5 w-5 items-center justify-center rounded-full', done ? 'bg-brand text-white' : 'border-2 border-brand/40 bg-white')}>
                  {done ? <Check size={12} strokeWidth={3} /> : <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand" />}
                </span>
                {i < steps.length - 1 && <span className="my-0.5 w-px flex-1 bg-brand/25" />}
              </div>
              <div className="pb-3">
                <div className={cn('text-[13.5px] font-semibold', !done && 'text-muted')}>{t}</div>
                <div className="text-[12px] text-muted">{sub}</div>
              </div>
            </motion.div>
          ))}
        </div>
        <button onClick={onThread} className="flex items-center gap-1.5 text-[12.5px] font-semibold text-brand">
          <MessageSquare size={13} /> Voir la conversation
        </button>
      </motion.div>
    )
  }

  return (
    <motion.div layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="overflow-hidden rounded-2xl bg-crit-bg p-4">
      <div className="flex items-center gap-3">
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-bold text-crit">{eur(owed)} impayés</span>
          <span className="block truncate text-[12.5px] text-body">
            {tenant.firstName} {tenant.lastName} · relance prête
          </span>
        </span>
        {!open && (
          <Button size="sm" variant="brand" onClick={() => setOpen(true)}>
            Relancer
          </Button>
        )}
      </div>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="mt-3 rounded-xl bg-white p-3.5">
              <div className="mb-1.5 flex items-center gap-1.5 text-[11.5px] font-semibold text-warn">
                <BellRing size={12} /> {rule?.label ?? 'Rappel'} · préparée automatiquement
              </div>
              <p className="text-[13px] leading-relaxed text-body">{text}</p>
            </div>
            <div className="mt-3 flex items-center gap-2">
              {canSend && <Button
                size="sm"
                variant="brand"
                icon={<Send size={14} />}
                onClick={() => (
                  sendRelance({ tenantId: tenant.id, level, date: TODAY, subject: rule?.label ?? 'Rappel', amount: owed, channel: 'E-mail', text }),
                  toast({ title: ed('Relance envoyée dans l’espace locataire', 'Relance envoyée par e-mail'), description: ed(`${tenant.firstName} ${tenant.lastName} reçoit une notification · simulation`, `${tenant.firstName} ${tenant.lastName} · simulation`) })
                )}
              >
                Envoyer
              </Button>}
              <Button size="sm" icon={<Copy size={14} />} onClick={() => copyText(text, toast)}>
                Copier
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

function Act({ tone, title, sub, cta, onClick }: { tone: Tone; title: string; sub: string; cta: string; onClick: () => void }) {
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={cn('flex items-center gap-3 rounded-2xl p-4', { crit: 'bg-crit-bg', warn: 'bg-warn-bg', brand: 'bg-frost', ok: 'bg-ok-bg', neutral: 'bg-mist' }[tone])}>
      <span className="min-w-0 flex-1">
        <span className={cn('block text-[14px] font-bold', { crit: 'text-crit', warn: 'text-warn', brand: 'text-electric', ok: 'text-ok', neutral: 'text-ink' }[tone])}>{title}</span>
        <span className="block truncate text-[12.5px] text-body">{sub}</span>
      </span>
      <Button size="sm" variant="brand" onClick={onClick}>
        {cta}
      </Button>
    </motion.div>
  )
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="truncate text-muted">{k}</span>
      <span className="num shrink-0">{v}</span>
    </div>
  )
}

/** Regroupe les étages : chaque étage avec un lot géré, et les suites d'étages sans lot géré en une ligne. */
function groupFloors(b: Building, lots: Lot[]) {
  const out: { key: string; label: string; empty: boolean; slots: string[] }[] = []
  let run: number[] = []
  const flush = () => {
    if (!run.length) return
    out.push({ key: `e${run[0]}`, label: run.length > 1 ? `${run[run.length - 1]}–${run[0]}` : String(run[0]), empty: true, slots: [] })
    run = []
  }
  for (let f = b.floors; f >= 1; f--) {
    const has = lots.some((l) => l.floor === f)
    if (!has) {
      run.push(f)
      continue
    }
    flush()
    out.push({ key: `f${f}`, label: String(f), empty: false, slots: Array.from({ length: b.perFloor }, (_, k) => `${f}${'ABC'[k]}`) })
  }
  flush()
  // Rez-de-chaussée et sous-sol : locaux, bureaux, parkings
  for (const f of [0, -1]) {
    const fl = lots.filter((l) => l.floor === f)
    if (fl.length) out.push({ key: `f${f}`, label: f === 0 ? 'RDC' : '−1', empty: false, slots: fl.map((l) => l.number) })
  }
  return out
}

function QuartierPanel({ q, buildings, marker, selected, onSelect }: { q: Quartier; buildings: Building[]; marker: (b: Building) => Marker | null; selected: string | null; onSelect: (id: string) => void }) {
  const lots = useStore((s) => s.lots)
  const ql = lots.filter((l) => buildings.some((b) => b.id === l.buildingId))
  const occ = ql.filter((l) => l.status === 'loue' || l.status === 'preavis').length
  const rent = ql.filter((l) => l.tenantId).reduce((a, l) => a + l.rent, 0)
  const sorted = [...buildings].sort((a, b) => {
    const rank = (m: Marker | null) => (m ? { prospect: 0, crit: 0, warn: 1, brand: 2, ok: 3, neutral: 4 }[m.tone] : 5)
    return rank(marker(a)) - rank(marker(b)) || a.name.localeCompare(b.name)
  })
  return (
    <>
      <div className="px-6 pt-6">
        <div className="text-[12.5px] font-semibold text-brand">Quartier</div>
        <h2 className="mt-0.5 text-[26px] leading-tight font-bold tracking-[-0.025em]">{q}</h2>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {[
            [String(ql.length), 'biens gérés'],
            [`${occ}/${ql.length}`, 'loués'],
            [eur(rent), 'loyers / mois'],
          ].map(([v, l]) => (
            <div key={l} className="rounded-2xl bg-white/80 px-3 py-3">
              <div className="num text-[15px] font-bold tracking-[-0.02em]">{v}</div>
              <div className="text-[11px] text-muted">{l}</div>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-5 flex items-center justify-between px-6">
        <span className="text-[13.5px] font-bold">{buildings.length} immeubles</span>
        <span className="text-[12px] text-muted">Les plus urgents en premier</span>
      </div>
      <div className="mt-2 min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {sorted.map((b) => {
          const mk = marker(b)
          const n = lots.filter((l) => l.buildingId === b.id).length
          return (
            <button key={b.id} onClick={() => onSelect(b.id)} className={cn('flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition-colors', selected === b.id ? 'bg-navy text-white' : 'hover:bg-white')}>
              <span className={cn('num flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[13px] font-bold', selected === b.id ? 'bg-white/15' : 'bg-gradient-to-br from-[#5b9bff] to-[#0a3fd0] text-white')}>{n}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold">{b.name}</span>
                <span className={cn('block truncate text-[12px]', selected === b.id ? 'text-white/60' : 'text-muted')}>{b.address}</span>
              </span>
              {mk && (mk.tone === 'prospect' ? <span className="rounded-full bg-[#f3efff] px-2.5 py-0.5 text-[12px] font-semibold text-[#7c3aed]">{mk.value}</span> : <Status tone={mk.tone}>{mk.value}</Status>)}
            </button>
          )
        })}
      </div>
    </>
  )
}

function MapSearch({ onPick, onBuilding }: { onPick: (lotId: string) => void; onBuilding: (id: string) => void }) {
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const tenants = useStore((s) => s.tenants)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const n = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const res = q.length < 2 ? [] : [
    ...buildings.filter((b) => n(`${b.name} ${b.address}`).includes(n(q))).slice(0, 4).map((b) => ({ k: b.id, t: b.name, s: `${b.address} · ${b.quartier}`, go: () => onBuilding(b.id) })),
    ...tenants.filter((t) => t.lotId && n(`${t.firstName} ${t.lastName}`).includes(n(q))).slice(0, 4).map((t) => {
      const l = lots.find((x) => x.id === t.lotId)!
      return { k: t.id, t: `${t.firstName} ${t.lastName}`, s: `Locataire · ${buildings.find((b) => b.id === l.buildingId)?.name} ${l.number}`, go: () => onPick(l.id) }
    }),
  ]
  return (
    <div className="relative">
      <div className="glass-panel flex h-10 w-[300px] items-center gap-2 rounded-full px-4">
        <Search size={15} className="text-faint" />
        <input value={q} onChange={(e) => (setQ(e.target.value), setOpen(true))} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} placeholder="Adresse, immeuble, locataire…" className="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-faint" />
      </div>
      {open && res.length > 0 && (
        <div className="absolute top-12 left-0 z-50 w-[340px] rounded-2xl bg-white p-1.5 shadow-[var(--shadow-float)]">
          {res.map((r) => (
            <button key={r.k} onMouseDown={() => (r.go(), setQ(''), setOpen(false))} className="flex w-full flex-col rounded-xl px-3 py-2 text-left hover:bg-frost">
              <span className="text-[13.5px] font-semibold">{r.t}</span>
              <span className="text-[12px] text-muted">{r.s}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Suivi des incidents en direct, sur l'accueil : visible sans alourdir, un clic pour agir. */
function LiveIncidents({ live, place, onFocus, open, onToggle }: { live: { t: Ticket; sit: ReturnType<typeof situation> }[]; place: (id: string) => string; onFocus: (lotId: string) => void; open: boolean; onToggle: () => void }) {
  const nav = useNavigate()
  const yours = live.filter((x) => x.sit.waiting === 'vous').sort((a, b) => Number(b.t.urgency === 'urgent') - Number(a.t.urgency === 'urgent'))
  // Replié par défaut : les incidents qui attendent l'agence sont déjà dans « À faire aujourd'hui »
  const top = open ? (yours.length ? [...yours, ...live.filter((x) => !yours.includes(x))] : live).slice(0, 4) : []
  return (
    <div className="mx-4 mt-3 overflow-hidden rounded-[22px] border border-line bg-white/80">
      <button onClick={onToggle} className="flex w-full items-center justify-between px-4 py-3 text-left" data-testid="live-toggle">
        <span className="flex items-center gap-2 text-[13.5px] font-bold">
          <span className="relative flex h-2.5 w-2.5">
            <span className={cn('absolute inline-flex h-full w-full animate-ping rounded-full opacity-70', yours.length ? 'bg-[#ff6b5b]' : 'bg-brand')} />
            <span className={cn('relative inline-flex h-2.5 w-2.5 rounded-full', yours.length ? 'bg-[#ff6b5b]' : 'bg-brand')} />
          </span>
          Incidents en direct
        </span>
        <span className="flex items-center gap-1 text-[12px] font-semibold text-muted">
          {live.length} en cours <ChevronDown size={14} className={cn('transition-transform', open && 'rotate-180')} />
        </span>
      </button>
      {top.map(({ t, sit }) => (
        <button key={t.id} onClick={() => onFocus(t.lotId)} className="block w-full border-t border-line px-4 py-2.5 text-left hover:bg-frost/40">
          <span className="flex items-center justify-between gap-2">
            <span className="truncate text-[13px] font-semibold">{t.title}</span>
            {t.urgency === 'urgent' && <span className="shrink-0 text-[10.5px] font-bold text-crit">URGENT</span>}
          </span>
          <span className="block truncate text-[11.5px] text-muted">
            {place(t.lotId)} · {sit.title}
          </span>
          <span className="mt-1.5 block">
            <PhaseBar t={t} compact />
          </span>
        </button>
      ))}
      {open && (
        <button onClick={() => nav('/interventions')} className="block w-full border-t border-line px-4 py-2.5 text-left text-[12.5px] font-semibold text-brand hover:bg-frost/40">
          Tout le suivi des incidents →
        </button>
      )}
    </div>
  )
}
