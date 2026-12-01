import { RelanceAttachments } from '../ui/RelanceAttachments'
import { AnimatePresence, motion } from 'motion/react'
import { Paperclip, MessageCircle, Send, ArrowLeft, Bell, Camera, Check, ChevronRight, Download, Droplets, FileText, Flame, HelpCircle, Home, KeyRound, ListChecks, Microwave, ShieldCheck, Sparkles, Upload, Wrench, X, Zap } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { NotifBell } from '../ui/PhoneNotifs'
import { useNavigate, useParams } from 'react-router-dom'
import type { Ticket } from '../data/extra'
import { PERIOD, TODAY, addMonths } from '../data/seed'
import { paidOf, totalOf } from '../lib/finance'
import { eur, fmtDate, fmtDayMonth } from '../lib/format'
import { useStore } from '../store/store'
import { Avatar, Spinner, Symbol, Wordmark, cn } from '../ui/kit'
import { isTaxable, vatInvoiced, vatOf } from '../lib/vat'
import { TICKET_STAGE, DAY_PART, HOLDER_LABEL, stageText, type DayPart } from '../data/extra'
import { Composer, IncidentTimeline, PhaseBar, Thread } from '../ui/IncidentKit'
import { nextDays, phaseOf } from '../lib/incidentFlow'
import { TenantStatementButton, useTenantAccount } from '../ui/AccountDocs'
import { refundOf } from '../lib/deposits'

type Tab = 'accueil' | 'messages' | 'demandes' | 'documents'

export default function TenantApp() {
  const { id } = useParams()
  const nav = useNavigate()
  const tenants = useStore((s) => s.tenants)
  const lots = useStore((s) => s.lots)
  const tenant = tenants.find((t) => t.id === id) ?? tenants.find((t) => t.lastName === 'Lindqvist')!
  const showcase = tenants.filter((t) => t.lotId && ['helios-5B', 'cap-2A', 'aurore-1A', 'mirabel-3B'].includes(t.lotId))
  return (
    <div className="luminous relative min-h-full overflow-hidden">
      <div className="relative mx-auto flex min-h-full max-w-[1160px] items-center justify-center gap-20 md:px-10 md:py-10">
        <div className="hidden max-w-[400px] lg:block">
          <button onClick={() => nav(-1)} className="mb-12 flex items-center gap-1.5 text-[14px] font-medium text-muted hover:text-ink">
            <ArrowLeft size={16} /> Retour à l’outil de l’agence
          </button>
          <div className="flex items-center gap-2.5">
            <Symbol size={40} beside />
            <Wordmark className="text-[24px]" />
          </div>
          <h1 className="mt-8 text-[44px] leading-[1.05] font-bold tracking-[-0.035em]">L’espace locataire.</h1>
          <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-[12.5px] font-semibold text-electric shadow-sm">Site en ligne · sans téléchargement · V1 bis</div>
          <p className="mt-4 text-[17px] leading-relaxed text-muted">Accessible depuis un simple lien envoyé par l’agence, sur téléphone ou ordinateur. Le locataire signale un problème en quelques gestes. Ses réponses orientent vers le bon type d’intervenant et le degré d’urgence, et l’agence est prévenue instantanément.</p>
          <div className="mt-8 space-y-3 text-[15px] text-body">
            {['Signalement guidé, avec photo', 'Premiers gestes pour limiter les dégâts', 'Suivi de la demande, mis à jour par l’agence', 'Quittances et documents toujours disponibles'].map((t) => (
              <div key={t} className="flex items-center gap-3">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-frost text-brand">
                  <Check size={13} strokeWidth={3} />
                </span>
                {t}
              </div>
            ))}
          </div>
          <div className="mt-10">
            <div className="mb-2 text-[12.5px] text-faint">Voir l’espace de</div>
            <div className="flex flex-wrap gap-2">
              {showcase.map((t) => (
                <button key={t.id} onClick={() => nav(`/app-locataire/${t.id}`, { replace: true })} className={cn('rounded-full border px-3.5 py-1.5 text-[13px] font-semibold', t.id === tenant.id ? 'border-navy bg-navy text-white' : 'border-line bg-white text-body')}>
                  {t.firstName} {t.lastName}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="relative w-full md:w-[390px]">
          <div className="pointer-events-none absolute -inset-10 hidden rounded-full bg-sky/20 blur-3xl md:block" />
          <div className="relative overflow-hidden bg-mist md:h-[820px] md:rounded-[56px] md:border-[10px] md:border-white md:shadow-[0_40px_100px_-30px_rgba(10,79,224,0.45),0_0_0_1px_rgba(11,21,48,0.06)]">
            <div className="absolute top-3 left-1/2 z-40 hidden h-[28px] w-[104px] -translate-x-1/2 rounded-full bg-navy md:block" />
            <TenantPhone key={tenant.id} tenantId={tenant.id} lotId={tenant.lotId!} />
          </div>
        </div>
      </div>
      {lots.length < 0 && null}
    </div>
  )
}

export function TenantPhone({ tenantId, lotId, go }: { tenantId: string; lotId: string; go?: { tab?: string; k: number } }) {
  const [tab, setTab] = useState<Tab>('accueil')
  useEffect(() => {
    if (go?.tab) setTab(go.tab as Tab)
  }, [go?.k]) // eslint-disable-line react-hooks/exhaustive-deps
  const [report, setReport] = useState(false)
  const t = useStore((s) => s.tenants.find((x) => x.id === tenantId))!
  return (
    <div className="relative flex h-full min-h-[100dvh] flex-col md:min-h-0">
      <div className="flex shrink-0 items-center justify-between px-6 pt-5 pb-2 md:pt-12">
        <span className="flex items-center gap-2">
          <Symbol size={26} glow={false} beside />
          <Wordmark className="text-[16px]" />
        </span>
        <span className="flex items-center gap-2">
          <NotifBell role="locataire" to={tenantId} onOpen={(n) => n.tab && setTab(n.tab as Tab)} />
          <Avatar name={`${t.firstName} ${t.lastName}`} hue={t.hue} size={36} />
        </span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-28">
        <AnimatePresence mode="wait">
          <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
            {tab === 'accueil' && <HomeTab tenantId={tenantId} lotId={lotId} onReport={() => setReport(true)} onTab={setTab} />}
            {tab === 'messages' && <Chat tenantId={tenantId} />}
            {tab === 'demandes' && <Requests lotId={lotId} onReport={() => setReport(true)} />}
            {tab === 'documents' && <Docs tenantId={tenantId} />}
          </motion.div>
        </AnimatePresence>
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-20 flex justify-around border-t border-line bg-white/90 px-4 pt-2.5 pb-7 backdrop-blur-xl md:absolute md:rounded-b-[46px]">
        {(
          [
            ['accueil', 'Accueil', Home],
            ['messages', 'Messages', MessageCircle],
            ['demandes', 'Demandes', ListChecks],
            ['documents', 'Compte', FileText],
          ] as const
        ).map(([k, l, Icon]) => (
          <button key={k} onClick={() => setTab(k)} className={cn('relative flex w-20 flex-col items-center gap-1 text-[11px] font-semibold', tab === k ? 'text-brand' : 'text-faint')}>
            <Icon size={21} strokeWidth={1.9} />
            {l}
          </button>
        ))}
      </nav>
      <AnimatePresence>{report && <ReportFlow tenantId={tenantId} lotId={lotId} onClose={(sent) => (setReport(false), sent && setTab('demandes'))} />}</AnimatePresence>
    </div>
  )
}

const stageLabel = Object.fromEntries(Object.entries(TICKET_STAGE).map(([k, v]) => [k, v.tenant])) as Record<Ticket['stage'], string>

/** « Comment payer » : de quoi faire le virement soi-même depuis sa banque (LocMate n'exécute aucun paiement). */
function PayInfo({ amount, reference }: { amount: number; reference: string }) {
  const iban = useStore((s) => s.agency.mandantIban)
  const agency = useStore((s) => s.agency.name)
  const toast = useStore((s) => s.toast)
  const copy = (v: string, l: string) => {
    try {
      void navigator.clipboard?.writeText(v)
    } catch {
      /* copie indisponible */
    }
    toast({ title: `${l} copié` })
  }
  return (
    <div className="mt-2.5 rounded-[20px] bg-white p-4 shadow-[var(--shadow-card)]" data-testid="pay-info">
      <div className="text-[14px] font-bold">Virement à faire depuis votre banque</div>
      <div className="text-[12px] text-muted">Sur le compte de votre agence, {agency}</div>
      {[
        ['Montant', eur(amount, true)],
        ['IBAN', iban],
        ['Référence à indiquer', reference],
      ].map(([k, v]) => (
        <div key={k} className="mt-2.5 flex items-center justify-between gap-3 rounded-xl bg-mist px-3 py-2">
          <span className="min-w-0">
            <span className="block text-[11px] text-faint">{k}</span>
            <span className="num block truncate text-[13.5px] font-semibold">{v}</span>
          </span>
          <button onClick={() => copy(v, k)} className="shrink-0 text-[12.5px] font-bold text-brand">Copier</button>
        </div>
      ))}
      <div className="mt-2.5 text-[11.5px] text-faint">Votre compte se met à jour dès que l’agence reçoit le virement.</div>
    </div>
  )
}

function HomeTab({ tenantId, lotId, onReport, onTab }: { tenantId: string; lotId: string; onReport: () => void; onTab: (t: Tab) => void }) {
  const t = useStore((s) => s.tenants.find((x) => x.id === tenantId))!
  const lot = useStore((s) => s.lots.find((l) => l.id === lotId))!
  const b = useStore((s) => s.buildings.find((x) => x.id === lot.buildingId))!
  const e = useStore((s) => s.echeances.find((x) => x.lotId === lotId && x.period === PERIOD))
  const lease = useStore((s) => s.leases.find((l) => l.tenantId === tenantId && l.status !== 'termine'))
  const [pay, setPay] = useState(false)
  const paid = e ? paidOf(e) >= totalOf(e) : false
  const month = (p: string) => new Date(p + '-01T12:00:00').toLocaleDateString('fr-FR', { month: 'long' })
  const next = `${addMonths(`${PERIOD}-01`, 1).slice(0, 7)}`
  const nextAmount = lease ? lease.rent + lease.charges : e ? totalOf(e) : 0
  const due = paid ? nextAmount : e ? totalOf(e) - paidOf(e) : 0
  return (
    <div data-testid="tenant-home">
      <div className="pt-4 pb-5">
        <div className="text-[14px] text-muted">Bonjour {t.firstName},</div>
        <div className="mt-1 text-[24px] leading-tight font-bold tracking-[-0.025em]">{b.name} · {lot.number}</div>
      </div>
      <div className="rounded-[24px] bg-navy p-5 text-white">
        <div className="flex items-baseline justify-between text-[12.5px]">
          <span className="text-white/60">Loyer {paid ? `de ${month(next)}` : `d’${month(PERIOD)}`}</span>
          <span className={cn('font-bold', paid ? 'text-[#8fe0b4]' : 'text-[#fca5a5]')}>{paid ? `${month(PERIOD)[0].toUpperCase() + month(PERIOD).slice(1)} payé` : paidOf(e!) > 0 ? 'Payé en partie' : 'En attente'}</span>
        </div>
        <div className="num mt-1 text-[30px] font-bold tracking-[-0.03em]">{eur(due)}</div>
        <div className="text-[13px] text-white/70">{paid ? `à régler avant le 1er ${month(next)}` : `reste à régler · échéance du ${fmtDayMonth(e!.due)}`}</div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button onClick={() => setPay(!pay)} className="h-10 rounded-xl text-[13px] font-bold" style={{ background: 'rgba(255,255,255,0.14)' }} data-testid="tenant-how-to-pay">
            Comment payer
          </button>
          <button onClick={() => onTab('documents')} className="h-10 rounded-xl text-[13px] font-bold" style={{ background: 'rgba(255,255,255,0.14)' }}>
            {paid ? `Quittance d’${month(PERIOD)}` : 'Mon compte'}
          </button>
        </div>
      </div>
      {pay && <PayInfo amount={due} reference={lease?.ref ?? lot.number} />}

      <Appointments tenantId={tenantId} lotId={lotId} />

      <button onClick={onReport} className="mt-4 flex w-full items-center gap-4 rounded-[24px] bg-white p-5 text-left shadow-[0_14px_34px_-18px_rgba(10,79,224,0.45)]">
        <span className="btn-brand flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white">
          <Wrench size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-bold">Un problème dans le logement ?</span>
          <span className="block text-[13px] text-muted">Fuite, panne, serrure… prévenez votre agence.</span>
        </span>
        <ChevronRight size={18} className="text-faint" />
      </button>

      <div className="mt-4 rounded-[16px] bg-[#fff4e0] px-4 py-3 text-[13px] text-[#7a4a00]">
        <b>Coupure d’eau</b> jeudi 23 octobre, 9 h – 11 h · travaux du syndic
      </div>
    </div>
  )
}

function Requests({ lotId, onReport }: { lotId: string; onReport: () => void }) {
  const allTickets = useStore((s) => s.tickets)
  const tickets = allTickets.filter((x) => x.lotId === lotId)
  const providers = useStore((s) => s.providers)
  const updateTicket = useStore((s) => s.updateTicket)
  const notify = useStore((s) => s.notify)
  const toast = useStore((s) => s.toast)
  // Le locataire voit un parcours simplifié, sans montants ni notes internes.
  const step: Record<Ticket['stage'], number> = { nouveau: 0, qualifier: 1, pris: 1, devis: 2, validation: 2, programme: 3, en_cours: 3, resolu: 4, termine: 4 }
  const confirm = (x: Ticket, ok: boolean) => {
    updateTicket(x.id, {}, ok ? 'Le locataire confirme que tout est réglé' : 'Le locataire signale que le problème persiste')
    notify({ role: 'agence', title: ok ? 'Intervention confirmée par le locataire' : 'Le problème persiste', body: x.title, link: `/interventions?id=${x.id}`, tab: 'accueil', ticketId: x.id })
    toast({ title: ok ? 'Merci pour votre retour' : 'Votre agence est prévenue' })
  }
  const [f, setF] = useState<'encours' | 'terminees'>('encours')
  const open = tickets.filter((x) => x.stage !== 'termine')
  const closed = tickets.filter((x) => x.stage === 'termine')
  const shown = f === 'encours' ? open : closed
  return (
    <div className="pt-4" data-testid="tenant-requests">
      <div className="mb-4 flex items-center justify-between">
        <div className="text-[24px] font-bold tracking-[-0.025em]">Mes demandes</div>
        <button onClick={onReport} className="btn-brand rounded-full px-4 py-2 text-[13px] font-semibold text-white">
          Signaler
        </button>
      </div>
      <div className="mb-3 flex gap-1.5">
        {(
          [
            ['encours', 'En cours', open.length],
            ['terminees', 'Terminées', closed.length],
          ] as const
        ).map(([k, l, n]) => (
          <button key={k} onClick={() => setF(k)} className={cn('h-9 flex-1 rounded-full text-[13px] font-semibold', f === k ? 'bg-navy text-white' : 'bg-white text-body shadow-[var(--shadow-card)]')}>
            {l} <span className={cn('text-[11.5px]', f === k ? 'text-white/60' : 'text-faint')}>{n}</span>
          </button>
        ))}
      </div>
      {shown.length === 0 && <div className="rounded-[20px] bg-white p-6 text-center text-[14px] text-muted">{f === 'encours' ? 'Aucune demande en cours.' : 'Aucune demande terminée.'}</div>}
      <div className="space-y-3">
        {shown.map((x) => <RequestCard key={x.id} x={x} providers={providers} onConfirm={confirm} />)}
      </div>
    </div>
  )
}

/** Fichier .ics : le locataire ajoute le rendez-vous à l'agenda de son téléphone. */
function addToCalendar(title: string, date: string, time: string, minutes: number, where: string) {
  const d = date.replace(/-/g, '')
  const [h, m] = time.split(':').map(Number)
  const end = h * 60 + m + minutes
  const fmt = (x: number) => `${String(Math.floor(x / 60)).padStart(2, '0')}${String(x % 60).padStart(2, '0')}00`
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LocMate//FR', 'BEGIN:VEVENT', `UID:${d}${fmt(h * 60 + m)}@locmate`, `DTSTART:${d}T${fmt(h * 60 + m)}`, `DTEND:${d}T${fmt(end)}`, `SUMMARY:${title}`, `LOCATION:${where}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')
  try {
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'rendez-vous.ics'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch {}
}

/** Accueil : les prochains rendez-vous du locataire (interventions et rendez-vous de l'agence), reliés au planning de l'agence. */
function Appointments({ tenantId, lotId }: { tenantId: string; lotId: string }) {
  const appts = useStore((s) => s.appointments)
  const tickets = useStore((s) => s.tickets)
  const providers = useStore((s) => s.providers)
  const lot = useStore((s) => s.lots.find((l) => l.id === lotId))
  const b = useStore((s) => s.buildings.find((x) => x.id === lot?.buildingId))
  const answer = useStore((s) => s.tenantAnswerAppointment)
  const answerSlot = useStore((s) => s.tenantAnswerSlot)
  const toast = useStore((s) => s.toast)
  const where = `${b?.address ?? ''} · ${lot?.number ?? ''}`
  const mine = appts.filter((a) => a.tenantId === tenantId && a.status === 'prevu' && a.date >= TODAY)
  const ivs = tickets.filter((t) => t.lotId === lotId && t.intervention && (t.stage === 'programme' || t.stage === 'en_cours'))
  const proposals = tickets.filter((t) => t.lotId === lotId && t.slotProposal?.status === 'proposee')
  if (!mine.length && !ivs.length && !proposals.length) return null
  const when = (d: string, h: string) => `${fmtDate(d, 'long')} à ${h.replace(':', ' h ')}`
  return (
    <>
      <div className="mt-8 mb-3 text-[16px] font-bold">Mes rendez-vous</div>
      <div className="space-y-2.5" data-testid="tenant-appointments">
        {proposals.map((t) => (
          <div key={'p' + t.id} className="rounded-[20px] bg-white px-5 py-4 shadow-[var(--shadow-card)]">
            <div className="text-[12px] font-semibold text-brand">Créneau proposé · {t.title}</div>
            <div className="mt-0.5 text-[15px] font-bold">{when(t.slotProposal!.date, t.slotProposal!.time)}</div>
            <div className="text-[12.5px] text-muted">{providers.find((p) => p.id === t.slotProposal!.providerId)?.company}</div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button onClick={() => (answerSlot(t.id, true), toast({ title: 'Rendez-vous confirmé', description: 'L’artisan et votre agence sont prévenus' }))} className="btn-brand h-10 rounded-xl text-[13px] font-semibold text-white" data-testid="tenant-accept-slot">
                Ça me convient
              </button>
              <button onClick={() => (answerSlot(t.id, false), toast({ title: 'Autre créneau demandé', description: 'Indiquez vos disponibilités dans « Demandes »' }))} className="h-10 rounded-xl bg-mist text-[13px] font-semibold">
                Autre moment
              </button>
            </div>
          </div>
        ))}
        {ivs.map((t) => (
          <div key={t.id} className="rounded-[20px] bg-white px-5 py-4 shadow-[var(--shadow-card)]">
            <div className="text-[12px] font-semibold text-[#9a5a00]">Intervention · {t.title}</div>
            <div className="mt-0.5 text-[15px] font-bold">{when(t.intervention!.date, t.intervention!.time)}</div>
            <div className="text-[12.5px] text-muted">{providers.find((p) => p.id === t.intervention!.providerId)?.company}</div>
            <button onClick={() => (addToCalendar(t.title, t.intervention!.date, t.intervention!.time, 60, where), toast({ title: 'Ajouté à votre agenda' }))} className="mt-2 text-[13px] font-semibold text-brand">
              Ajouter à mon agenda
            </button>
          </div>
        ))}
        {mine.map((a) => (
          <div key={a.id} className="rounded-[20px] bg-white px-5 py-4 shadow-[var(--shadow-card)]" data-testid="tenant-appointment">
            <div className="text-[12px] font-semibold text-brand">{a.title}</div>
            <div className="mt-0.5 text-[15px] font-bold">{when(a.date, a.start)}</div>
            <div className="text-[12.5px] text-muted">Avec votre agence · {where}</div>
            {a.tenantConfirmed === undefined ? (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button onClick={() => (answer(a.id, true), toast({ title: 'Présence confirmée', description: 'Votre agence est prévenue' }))} className="btn-brand h-10 rounded-xl text-[13px] font-semibold text-white" data-testid="tenant-confirm">
                  Je serai là
                </button>
                <button onClick={() => (answer(a.id, false), toast({ title: 'Demande envoyée', description: 'Votre agence vous propose un autre moment' }))} className="h-10 rounded-xl bg-mist text-[13px] font-semibold">
                  Autre moment
                </button>
              </div>
            ) : (
              <div className="mt-2 flex items-center justify-between text-[13px]">
                <span className={cn('font-semibold', a.tenantConfirmed ? 'text-ok' : 'text-warn')}>{a.tenantConfirmed ? 'Présence confirmée' : 'Autre moment demandé'}</span>
                <button onClick={() => (addToCalendar(a.title, a.date, a.start, 60, where), toast({ title: 'Ajouté à votre agenda' }))} className="font-semibold text-brand">
                  Ajouter à mon agenda
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  )
}

/** Une demande vue par le locataire : 4 étapes, ses disponibilités, ses échanges avec l'agence. Jamais de montants. */
function RequestCard({ x, providers, onConfirm }: { x: Ticket; providers: { id: string; company: string }[]; onConfirm: (x: Ticket, ok: boolean) => void }) {
  const setSlots = useStore((s) => s.setTenantSlots)
  const reschedule = useStore((s) => s.tenantReschedule)
  const answerSlot = useStore((s) => s.tenantAnswerSlot)
  const toast = useStore((s) => s.toast)
  const resolvedFollow = useStore((s) => s.tenantResolvedFollow)
  const [open, setOpen] = useState(x.stage !== 'termine')
  const [pick, setPick] = useState(false)
  const [resolving, setResolving] = useState(false)
  const [note, setNote] = useState('')
  const insurer = x.handledBy === 'assurance' ? x.insurerFollow : undefined
  const iv = x.intervention
  const pv = providers.find((p) => p.id === iv?.providerId)
  const answered = x.log.some((l) => l.label.startsWith('Le locataire confirme') || l.label.startsWith('Le locataire signale que'))
  const needSlots = !insurer && !x.tenantSlots?.length && (phaseOf(x) < 2 || (!iv && x.stage !== 'resolu' && x.stage !== 'termine'))
  return (
    <div className="rounded-[22px] bg-white p-5 shadow-[var(--shadow-card)]">
      <button onClick={() => setOpen(!open)} className="flex w-full items-start justify-between gap-2 text-left">
        <div className="text-[15px] font-semibold">{x.title}</div>
        <span className="text-[11.5px] text-faint">{fmtDayMonth(x.reported)}</span>
      </button>
      <div className="mt-3">
        <PhaseBar t={x} compact />
      </div>
      <div className="mt-2 text-[13px] font-semibold text-brand">{stageText(x, 'tenant')}</div>
      {open && (
        <div className="mt-3 space-y-3">
          {insurer && x.stage !== 'termine' && (
            <div className="rounded-2xl bg-[#f3efff] px-4 py-3" data-testid="tenant-follow">
              <div className="text-[12px] font-semibold text-[#7c3aed]">{HOLDER_LABEL[insurer.holder]}{insurer.insurer ? ` · ${insurer.insurer}` : ''}</div>
              <div className="mt-0.5 text-[13.5px] leading-snug">L’assurance gère la réparation{insurer.claimNumber ? ` (sinistre n° ${insurer.claimNumber})` : ''}. Votre agence suit le dossier : prévenez-la ici dès que le problème est réglé.</div>
              {!resolving ? (
                <button onClick={() => setResolving(true)} className="btn-brand mt-3 h-10 w-full rounded-xl text-[13.5px] font-semibold text-white" data-testid="tenant-resolved">
                  Le problème est résolu
                </button>
              ) : (
                <div className="mt-3 space-y-2">
                  <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Un mot pour votre agence (facultatif)" className="h-10 w-full rounded-xl border border-line bg-white px-3 text-[13px] outline-none" />
                  <div className="grid grid-cols-2 gap-2">
                    <button onClick={() => (resolvedFollow(x.id, note.trim() || undefined), setResolving(false), toast({ title: 'Merci, votre agence est prévenue', description: 'Votre demande est clôturée' }))} className="btn-brand h-10 rounded-xl text-[13px] font-semibold text-white" data-testid="tenant-resolved-confirm">
                      Confirmer
                    </button>
                    <button onClick={() => setResolving(false)} className="h-10 rounded-xl bg-white text-[13px] font-semibold">
                      Annuler
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
          {insurer && x.stage === 'termine' && insurer.closedBy === 'locataire' && <div className="rounded-2xl bg-ok-bg px-4 py-3 text-[13px] text-ok">Vous avez indiqué le {fmtDayMonth(insurer.closedAt ?? TODAY)} que le problème est résolu.</div>}
          {(x.stage === 'programme' || x.stage === 'en_cours') && iv && (
            <div className="rounded-2xl bg-navy px-4 py-3 text-white">
              <div className="text-[11.5px] text-white/60">Rendez-vous</div>
              <div className="text-[15px] font-bold">
                {fmtDate(iv.date, 'long')} à {iv.time.replace(':', ' h ')}
              </div>
              {pv && <div className="text-[12.5px] text-white/70">{pv.company}{iv.technician ? ` · ${iv.technician}` : ''}</div>}
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={() => (addToCalendar(x.title, iv.date, iv.time, 60, ''), toast({ title: 'Ajouté à votre agenda' }))} className="h-8 rounded-full bg-white/15 px-3 text-[12.5px] font-semibold">
                  Ajouter à mon agenda
                </button>
                <button onClick={() => (reschedule(x.id), setPick(true), toast({ title: 'Votre agence est prévenue', description: 'Indiquez d’autres disponibilités' }))} className="h-8 rounded-full bg-white/15 px-3 text-[12.5px] font-semibold" data-testid="tenant-reschedule">
                  Je ne serai pas disponible
                </button>
              </div>
            </div>
          )}
          {x.slotProposal?.status === 'proposee' && !iv && (
            <div className="rounded-2xl bg-frost px-4 py-3">
              <div className="text-[12px] font-semibold text-brand">Créneau proposé par l’artisan</div>
              <div className="text-[15px] font-bold">
                {fmtDate(x.slotProposal.date, 'long')} à {x.slotProposal.time.replace(':', ' h ')}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button onClick={() => (answerSlot(x.id, true), toast({ title: 'Rendez-vous confirmé', description: 'L’artisan et votre agence sont prévenus' }))} className="btn-brand h-9 rounded-xl text-[13px] font-semibold text-white">
                  Ça me convient
                </button>
                <button onClick={() => (answerSlot(x.id, false), setPick(true))} className="h-9 rounded-xl bg-white text-[13px] font-semibold">
                  Autre moment
                </button>
              </div>
            </div>
          )}
          {needSlots && !pick && (
            <button onClick={() => setPick(true)} className="flex w-full items-center gap-3 rounded-2xl border-2 border-dashed border-brand/40 bg-frost/40 px-4 py-3 text-left">
              <span className="text-[20px]">🗓</span>
              <span>
                <span className="block text-[14px] font-semibold text-electric">Indiquez vos disponibilités</span>
                <span className="block text-[12px] text-muted">L’artisan choisira un créneau qui vous convient.</span>
              </span>
            </button>
          )}
          {(pick || (x.tenantSlots?.length && phaseOf(x) < 2 && !iv)) && <SlotPicker x={x} onSave={(slots) => (setSlots(x.id, slots), setPick(false), toast({ title: 'Disponibilités envoyées', description: 'Votre agence et l’artisan les voient' }))} />}
          {x.stage === 'resolu' && !answered && (
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => onConfirm(x, true)} className="h-10 rounded-xl bg-ok-bg text-[13px] font-semibold text-ok">Tout est réglé</button>
              <button onClick={() => onConfirm(x, false)} className="h-10 rounded-xl bg-mist text-[13px] font-semibold">Le problème persiste</button>
            </div>
          )}
          <div className="rounded-2xl bg-mist p-3.5" data-testid="tenant-history">
            <div className="mb-2 text-[12px] font-bold tracking-[0.06em] text-muted">HISTORIQUE</div>
            <IncidentTimeline t={x} viewer="locataire" next={stageText(x, 'tenant')} />
          </div>
          <div className="border-t border-line pt-3">
            <Thread t={x} viewer="locataire" names={{ agence: 'Votre agence', locataire: 'Vous' }} />
            {x.stage !== 'termine' && (
              <div className="mt-3">
                <Composer t={x} from="locataire" targets={['agence']} />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * Disponibilités du locataire : la même grille que celle de l'agence (jours × matin, après-midi, fin de journée),
 * synchronisée avec l'incident — créneau proposé par l'artisan et rendez-vous confirmé y apparaissent aussi.
 */
function SlotPicker({ x, onSave }: { x: Ticket; onSave: (slots: { date: string; part: DayPart }[]) => void }) {
  const days = nextDays(TODAY, 5)
  const [sel, setSel] = useState<{ date: string; part: DayPart }[]>(x.tenantSlots ?? [])
  const has = (d: string, p: DayPart) => sel.some((s) => s.date === d && s.part === p)
  const toggle = (d: string, p: DayPart) => setSel(has(d, p) ? sel.filter((s) => !(s.date === d && s.part === p)) : [...sel, { date: d, part: p }])
  const parts: DayPart[] = ['matin', 'apresmidi', 'soir']
  const partOf = (h: string): DayPart => (h < '13:00' ? 'matin' : h < '18:00' ? 'apresmidi' : 'soir')
  const prop = x.slotProposal?.status === 'proposee' ? x.slotProposal : undefined
  const conf = x.intervention && (x.stage === 'programme' || x.stage === 'en_cours') ? x.intervention : undefined
  return (
    <div className="rounded-2xl bg-white p-3 ring-1 ring-line" data-testid="tenant-slot-grid">
      <div className="text-[11.5px] font-bold tracking-[0.08em] text-brand">À VOUS</div>
      <div className="text-[15px] font-bold">Quand êtes-vous disponible ?</div>
      <div className="mb-2.5 text-[12px] text-muted">Le même calendrier que votre agence et l’artisan, mis à jour en direct.</div>
      <div className="grid gap-1" style={{ gridTemplateColumns: `58px repeat(${days.length}, minmax(0,1fr))` }}>
        <span />
        {days.map((d) => (
          <button key={d} onClick={() => setSel(parts.every((p) => has(d, p)) ? sel.filter((s) => s.date !== d) : [...sel.filter((s) => s.date !== d), ...parts.map((p) => ({ date: d, part: p }))])} className="text-center text-[10.5px] font-bold text-muted capitalize" title="Toute la journée">
            {new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' })}
          </button>
        ))}
        {parts.map((p) => (
          <div key={p} className="contents">
            <span className="flex flex-col justify-center text-[10.5px] leading-tight">
              <span className="font-bold text-body">{DAY_PART[p].label}</span>
              <span className="text-faint">{DAY_PART[p].hours}</span>
            </span>
            {days.map((d) => {
              const isConf = conf && conf.date === d && partOf(conf.time) === p
              const isProp = prop && prop.date === d && partOf(prop.time) === p
              const on = has(d, p)
              return (
                <button key={d + p} disabled={!!isConf} onClick={() => toggle(d, p)} className={cn('h-10 rounded-[10px] border text-[10.5px] font-bold', isConf ? 'border-navy bg-navy text-white' : isProp ? 'border-brand bg-frost text-electric ring-2 ring-brand/30' : on ? 'border-ok/30 bg-ok-bg text-ok' : 'border-line bg-white text-faint')}>
                  {isConf ? conf!.time.replace(':', 'h') : isProp ? 'Artisan' : on ? 'Dispo' : ''}
                </button>
              )
            })}
          </div>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded bg-ok-bg ring-1 ring-ok/30" /> Vos dispos</span>
        {prop && <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded bg-frost ring-1 ring-brand" /> Proposé par l’artisan</span>}
        {conf && <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded bg-navy" /> Rendez-vous confirmé</span>}
      </div>
      <button disabled={!sel.length} onClick={() => onSave(sel)} className="btn-brand mt-3 h-11 w-full rounded-xl text-[13.5px] font-bold text-white disabled:opacity-40">
        Envoyer {sel.length ? `${sel.length} disponibilité${sel.length > 1 ? 's' : ''}` : 'mes disponibilités'}
      </button>
    </div>
  )
}

/** Dépôt de garantie : détenu pendant le bail, puis décompte et restitution à la fin. */
function DepositCard({ tenantId }: { tenantId: string }) {
  const acc = useTenantAccount(tenantId)
  if (!acc?.deposit) return null
  const d = acc.settlement
  return (
    <div className="mt-4 rounded-[20px] bg-white p-5 shadow-[var(--shadow-card)]" data-testid="tenant-deposit">
      <div className="flex items-center justify-between">
        <span className="text-[13px] text-faint">Dépôt de garantie</span>
        <span className="num text-[15px] font-bold">{eur(acc.deposit.held)}</span>
      </div>
      {!d || d.status === 'brouillon' ? (
        <div className="mt-1 text-[12.5px] text-muted">{acc.lease?.status === 'termine' ? 'Votre décompte est en préparation : vous le recevrez ici.' : 'Conservé par l’agence pendant toute la durée du bail, puis restitué à votre départ.'}</div>
      ) : (
        <>
          <div className="mt-3 space-y-1 text-[12.5px]">
            {d.deductions.map((x) => (
              <div key={x.id} className="flex justify-between gap-3">
                <span className="text-muted">{x.label}</span>
                <span className="num">− {eur(x.amount)}</span>
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between border-t border-line pt-2 text-[14px] font-bold">
            <span>{refundOf(d) >= 0 ? 'À vous restituer' : 'Reste à régler'}</span>
            <span className="num">{eur(Math.abs(refundOf(d)))}</span>
          </div>
          <div className="mt-1 text-[12px] text-muted">{d.status === 'restitue' ? `Virement effectué le ${fmtDate(d.refundedAt ?? '')}` : `Au plus tard le ${fmtDate(d.deadline)}`}</div>
        </>
      )}
    </div>
  )
}

function Docs({ tenantId }: { tenantId: string }) {
  const toast = useStore((s) => s.toast)
  const t = useStore((s) => s.tenants.find((x) => x.id === tenantId))!
  const lease = useStore((s) => s.leases.find((l) => l.tenantId === tenantId && l.status !== 'termine'))
  const leaseLot = useStore((s) => s.lots.find((l) => l.id === lease?.lotId))
  const allLots = useStore((s) => s.lots)
  const lotVat = leaseLot ? vatOf(leaseLot) : null
  const taxRate = lotVat && isTaxable(lotVat, allLots) ? lotVat.rate : 0
  const all = useStore((s) => s.echeances)
  const rows = all.filter((e) => e.tenantId === tenantId).sort((a, b) => b.period.localeCompare(a.period))
  const balance = rows.filter((e) => e.due <= TODAY).reduce((a, e) => a + totalOf(e) - paidOf(e), 0)
  const [pay, setPay] = useState(false)
  const thread = useStore((s) => s.threads.find((x) => x.kind === 'locataire' && x.personId === tenantId))
  const lastRelance = thread?.messages.filter((m) => m.type === 'relance').at(-1)
  const notice = lease ? { libre: 'Selon les conditions prévues au bail', protege: 'À tout moment, avec un préavis de 3 mois (loi n° 1.235, art. 13)', loi887: 'Résiliable chaque année à votre initiative (loi n° 887, art. 3)' , autre: 'Selon les conditions prévues au bail', a_confirmer: 'Selon les conditions prévues au bail' }[lease.regime] : ''
  return (
    <div className="pt-4">
      <div className="mb-5 text-[24px] font-bold tracking-[-0.025em]">Mon compte</div>
      <div className={cn('rounded-[24px] p-5 text-white', balance > 0 ? 'bg-gradient-to-br from-[#e5484d] to-[#c0352b]' : 'bg-gradient-to-br from-[#2a74ff] to-[#0a4fe0]')}>
        <div className="text-[13px] text-white/70">Mon solde</div>
        <div className="num mt-1 text-[30px] font-bold tracking-[-0.03em]">{balance > 0 ? `${eur(balance, true)} à régler` : 'À jour'}</div>
        <div className="mt-1 text-[12.5px] text-white/70">Mis à jour à chaque règlement reçu par l’agence</div>
        <div className="mt-3 flex flex-wrap gap-2">
          {balance > 0 && (
            <button onClick={() => setPay(!pay)} className="inline-flex h-8 items-center rounded-full bg-white px-3 text-[12.5px] font-bold text-[#9b1c13]" data-testid="tenant-account-pay">
              Comment payer
            </button>
          )}
          <TenantStatementButton tenantId={tenantId} send={false} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/20 px-3 text-[12.5px] font-semibold text-white hover:bg-white/30">
            <FileText size={13} /> Mon relevé de compte
          </TenantStatementButton>
        </div>
      </div>
      {pay && balance > 0 && <PayInfo amount={balance} reference={lease?.ref ?? ''} />}
      {balance > 0 && lastRelance?.meta?.attachments?.length ? (
        <div className="mt-2.5 rounded-[20px] bg-white p-4 shadow-[var(--shadow-card)]">
          <div className="text-[13px] font-bold">Dernier rappel de votre agence</div>
          <RelanceAttachments compact items={lastRelance.meta.attachments} r={{ tenantId, level: lastRelance.meta.level ?? 1, subject: lastRelance.meta.subject ?? 'Rappel', text: lastRelance.text, date: lastRelance.date }} />
          <div className="mt-2 text-[12px] text-muted">Une difficulté pour payer ? Écrivez à votre agence depuis Messages.</div>
        </div>
      ) : null}
      <DepositCard tenantId={tenantId} />

      {lease && (
        <div className="mt-4 rounded-[20px] bg-white p-5 shadow-[var(--shadow-card)]">
          <div className="text-[13px] text-faint">Mon bail · {lease.ref}</div>
          <div className="mt-1 text-[15px] font-semibold">
            Du {fmtDate(lease.start)} au {fmtDate(lease.end)}
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            {[
              [taxRate ? 'Loyer HT' : 'Loyer', eur(lease.rent)],
              ['Charges', eur(lease.charges)],
              taxRate ? [`TVA ${taxRate} %`, eur(vatInvoiced(lease.rent, lease.charges, lotVat!))] : ['Dépôt', eur(lease.deposit)],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-mist py-2">
                <div className="text-[11px] text-faint">{k}</div>
                <div className="num text-[13.5px] font-bold">{v}</div>
              </div>
            ))}
          </div>
          <div className="mt-3 text-[12.5px] leading-relaxed text-muted">
            <b className="text-body">Donner congé :</b> {notice}
          </div>
        </div>
      )}

      <div className="mt-6 mb-2 text-[15px] font-bold">Paiements et quittances</div>
      <div className="space-y-2">
        {rows.map((e) => {
          const paid = paidOf(e)
          const full = paid >= totalOf(e)
          const kind = full ? 'Quittance' : paid > 0 ? 'Reçu de paiement partiel' : 'Avis d’échéance'
          return (
            <button key={e.id} onClick={() => toast({ title: `${kind} téléchargé`, description: `${fmtDate(e.due)} · simulation` })} className="flex w-full items-center gap-3 rounded-[18px] bg-white px-4 py-3 text-left shadow-[var(--shadow-card)]">
              <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', full ? 'bg-ok' : paid > 0 ? 'bg-warn' : e.due > TODAY ? 'bg-ice' : 'bg-crit')} />
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-semibold capitalize">{new Date(e.period + '-01').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</span>
                <span className="block text-[12px] text-muted">
                  {full ? `Payé · ${eur(paid)}` : paid > 0 ? `Payé ${eur(paid)} sur ${eur(totalOf(e))}` : e.due > TODAY ? `À régler le ${fmtDayMonth(e.due)}` : `En attente · ${eur(totalOf(e))}`}
                </span>
              </span>
              <span className="text-[11.5px] font-semibold text-brand">{kind.split(' ')[0]}</span>
              <Download size={15} className="text-faint" />
            </button>
          )
        })}
      </div>

      <div className="mt-6 mb-2 text-[15px] font-bold">Documents</div>
      <button onClick={() => toast({ title: 'Attestation reçue par l’agence', description: 'Lue automatiquement · valable jusqu’en 2027 · simulation' })} className="mb-2.5 flex w-full items-center gap-3 rounded-[20px] border-2 border-dashed border-ice bg-white/70 px-5 py-4 text-left">
        <Upload size={18} className="text-brand" />
        <span className="text-[14px] font-semibold">Déposer mon attestation d’assurance</span>
      </button>
      <div className="space-y-2.5">
        {['Contrat de location', 'État des lieux d’entrée', `Attestation d’assurance · expire le ${fmtDate(t.insuranceExpiry)}`].map((d) => (
          <button key={d} onClick={() => toast({ title: 'Document téléchargé', description: d })} className="flex w-full items-center gap-3.5 rounded-[20px] bg-white px-5 py-4 text-left shadow-[var(--shadow-card)]">
            <span className="flex h-10 w-9 items-center justify-center rounded-lg bg-frost text-[10px] font-bold text-brand">PDF</span>
            <span className="flex-1 text-[14px] font-semibold">{d}</span>
            <Download size={17} className="text-faint" />
          </button>
        ))}
      </div>
      <p className="mt-5 flex items-start gap-2 text-[11.5px] leading-relaxed text-faint">
        <ShieldCheck size={13} className="mt-0.5 shrink-0" /> Vous ne voyez que votre logement, vos paiements et vos documents. Les données du propriétaire et des autres locataires ne sont jamais accessibles.
      </p>
    </div>
  )
}

// ── Signalement guidé ─────────────────────────────────────────────
type Cat = 'fuite' | 'chauffage' | 'electricite' | 'serrure' | 'electromenager' | 'autre'
const CATS: { key: Cat; label: string; icon: ReactNode; trade: string; category: Ticket['category'] }[] = [
  { key: 'fuite', label: 'Fuite d’eau', icon: <Droplets size={22} />, trade: 'Plombier', category: 'Plomberie' },
  { key: 'chauffage', label: 'Chauffage, eau chaude', icon: <Flame size={22} />, trade: 'Chauffagiste', category: 'Chauffage' },
  { key: 'electricite', label: 'Électricité', icon: <Zap size={22} />, trade: 'Électricien', category: 'Électricité' },
  { key: 'serrure', label: 'Porte, serrure', icon: <KeyRound size={22} />, trade: 'Serrurier', category: 'Serrurerie' },
  { key: 'electromenager', label: 'Électroménager', icon: <Microwave size={22} />, trade: 'Technicien électroménager', category: 'Électroménager' },
  { key: 'autre', label: 'Autre chose', icon: <HelpCircle size={22} />, trade: 'Votre gestionnaire', category: 'Menuiserie' },
]
const QUESTIONS: Record<Cat, { q: string; a: string[]; urgent?: string[] }[]> = {
  fuite: [
    { q: 'Où se situe la fuite ?', a: ['Salle de bains', 'Cuisine', 'WC', 'Au plafond'] },
    { q: 'L’eau coule-t-elle en continu ?', a: ['Oui, en continu', 'Goutte à goutte'], urgent: ['Oui, en continu'] },
  ],
  chauffage: [
    { q: 'Quel est le problème ?', a: ['Plus de chauffage', 'Plus d’eau chaude', 'Les deux'], urgent: ['Les deux'] },
    { q: 'Un code erreur s’affiche-t-il ?', a: ['Oui', 'Non', 'Je ne sais pas'] },
  ],
  electricite: [
    { q: 'Que se passe-t-il ?', a: ['Prise ou interrupteur', 'Plus de courant dans une pièce', 'Plus de courant du tout'], urgent: ['Plus de courant du tout'] },
    { q: 'Odeur de brûlé ou étincelles ?', a: ['Oui', 'Non'], urgent: ['Oui'] },
  ],
  serrure: [
    { q: 'Quel est le problème ?', a: ['La clé tourne mal', 'La porte ne ferme plus', 'Clé perdue'], urgent: ['La porte ne ferme plus'] },
    { q: 'Êtes-vous bloqué(e) dehors ?', a: ['Oui', 'Non'], urgent: ['Oui'] },
  ],
  electromenager: [
    { q: 'Quel appareil ?', a: ['Four ou plaques', 'Lave-linge', 'Réfrigérateur', 'Hotte'] },
    { q: 'Était-il fourni avec le logement ?', a: ['Oui', 'Non', 'Je ne sais pas'] },
  ],
  autre: [
    { q: 'Où se situe le problème ?', a: ['Dans le logement', 'Parties communes', 'Cave ou parking'] },
    { q: 'Est-ce gênant au quotidien ?', a: ['Oui, beaucoup', 'Un peu'] },
  ],
}
const TIPS: Record<Cat, string[]> = {
  fuite: ['Coupez l’arrivée d’eau (robinet sous l’évier ou compteur général)', 'Placez un récipient et épongez pour protéger le sol', 'Prévenez votre voisin du dessous si l’eau traverse'],
  chauffage: ['Vérifiez que le disjoncteur de la chaudière est enclenché', 'Notez le code erreur affiché si possible', 'Ne démontez pas l’appareil'],
  electricite: ['N’utilisez plus la prise ou l’appareil concerné', 'Coupez le disjoncteur de la pièce', 'En cas d’odeur de brûlé persistante, appelez les secours'],
  serrure: ['Ne forcez pas la serrure', 'Si vous êtes dehors, l’agence peut organiser une ouverture', 'Gardez votre téléphone à portée de main'],
  electromenager: ['Débranchez l’appareil', 'Ne tentez pas de réparation vous-même', 'Retrouvez la notice si vous l’avez'],
  autre: ['Décrivez le problème le plus précisément possible', 'Ajoutez une photo, cela accélère le traitement'],
}

function ReportFlow({ tenantId, lotId, onClose }: { tenantId: string; lotId: string; onClose: (sent: boolean) => void }) {
  const t = useStore((s) => s.tenants.find((x) => x.id === tenantId))!
  const lot = useStore((s) => s.lots.find((l) => l.id === lotId))!
  const b = useStore((s) => s.buildings.find((x) => x.id === lot.buildingId))!
  const addTicket = useStore((s) => s.addTicket)
  const post = useStore((s) => s.postMessage)
  const addEvent = useStore((s) => s.addEvent)
  const toast = useStore((s) => s.toast)
  const [step, setStep] = useState(0)
  const [cat, setCat] = useState<Cat | null>(null)
  const [answers, setAnswers] = useState<string[]>([])
  const [photo, setPhoto] = useState(false)
  const [slot, setSlot] = useState('')
  const [ref, setRef] = useState('')
  const c = CATS.find((x) => x.key === cat)
  const qs = cat ? QUESTIONS[cat] : []
  const urgent = cat ? qs.some((q, i) => q.urgent?.includes(answers[i])) || cat === 'fuite' && answers[1] === 'Oui, en continu' : false
  const title = c ? (cat === 'fuite' ? `Fuite d’eau · ${answers[0]?.toLowerCase() ?? ''}` : cat === 'chauffage' ? answers[0] ?? c.label : cat === 'electricite' ? (answers[0] ?? c.label) : `${c.label} · ${answers[0]?.toLowerCase() ?? ''}`) : ''

  const send = () => {
    const id = `i${Date.now() % 100000}`
    setRef(`INT-${id.slice(1)}`)
    addTicket({
      id,
      lotId,
      title,
      category: c!.category,
      urgency: urgent ? 'urgent' : 'normal',
      stage: 'nouveau',
      reportedBy: 'Locataire (espace en ligne)',
      reported: TODAY,
      description: `${qs.map((q, i) => `${q.q} ${answers[i]}`).join(' · ')}${photo ? ' · photo jointe' : ''} · disponibilités : ${slot}`,
      log: [
        { date: TODAY, label: `Signalé par ${t.firstName} ${t.lastName} depuis son espace en ligne` },
        { date: TODAY, label: `Orientation : ${c!.trade.toLowerCase()}, ${urgent ? 'signalé urgent' : 'non urgent'}` },
      ],
    })
    addEvent({ date: TODAY, lotId, tenantId, kind: 'travaux', label: `Signalement depuis l’espace locataire : ${title}`, actor: `${t.firstName} ${t.lastName}` })
    post(tenantId, 'locataire', { from: 'contact', type: 'incident', text: `${qs.map((q, i) => answers[i]).join(' · ')}${photo ? ' · photo jointe' : ''} · disponible : ${slot}`, date: TODAY, at: 'À l’instant', meta: { ticketId: id } })
    setStep(5)
    setTimeout(() => toast({ title: `Nouveau signalement${urgent ? ' urgent' : ''}`, description: `${t.firstName} ${t.lastName} · ${b.name} ${lot.number} · ${c!.trade}`, action: { label: 'Ouvrir', to: `/interventions?id=${id}` } }), 900)
  }

  const next = () => setStep(step + 1)
  return (
    <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 300, damping: 34 }} className="absolute inset-0 z-30 flex flex-col bg-mist md:rounded-[46px]">
      <div className="flex shrink-0 items-center gap-3 px-6 pt-5 pb-3 md:pt-12">
        <button onClick={() => (step > 0 && step < 5 ? setStep(step - 1) : onClose(step === 5))} className="flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-sm">
          {step > 0 && step < 5 ? <ArrowLeft size={16} /> : <X size={16} />}
        </button>
        <div className="flex flex-1 gap-1">
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i} className={cn('h-1 flex-1 rounded-full transition-colors', i <= step ? 'bg-brand' : 'bg-ice')} />
          ))}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-4 pb-8">
        <AnimatePresence mode="wait">
          <motion.div key={step} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.2 }}>
            {step === 0 && (
              <>
                <H t="Que se passe-t-il ?" s="Choisissez ce qui ressemble le plus à votre problème." />
                <div className="grid grid-cols-2 gap-3">
                  {CATS.map((x) => (
                    <button key={x.key} onClick={() => (setCat(x.key), setAnswers([]), next())} className="flex flex-col items-start gap-3 rounded-[22px] bg-white p-4 text-left shadow-[var(--shadow-card)] active:scale-[0.98]">
                      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-frost text-brand">{x.icon}</span>
                      <span className="text-[14px] leading-tight font-semibold">{x.label}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
            {step === 1 && cat && (
              <>
                <H t={c!.label} s="Deux questions pour orienter la bonne personne." />
                {qs.map((q, i) => (
                  <div key={q.q} className="mb-6">
                    <div className="mb-3 text-[15px] font-semibold">{q.q}</div>
                    <div className="flex flex-wrap gap-2">
                      {q.a.map((a) => (
                        <button key={a} onClick={() => setAnswers((x) => Object.assign([...x], { [i]: a }))} className={cn('rounded-full border px-4 py-2.5 text-[13.5px] font-semibold transition', answers[i] === a ? 'border-brand bg-brand text-white' : 'border-line bg-white text-body')}>
                          {a}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                <Primary disabled={answers.filter(Boolean).length < qs.length} onClick={next}>
                  Continuer
                </Primary>
              </>
            )}
            {step === 2 && (
              <>
                <H t="Ajoutez une photo" s="Elle aide votre agence à comprendre la situation." />
                {photo ? (
                  <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="relative aspect-[4/3] overflow-hidden rounded-[24px] bg-gradient-to-br from-[#c9d9f2] via-[#e7eef9] to-[#a9bfe0]">
                    <div className="absolute inset-0 flex items-center justify-center text-brand/60">{c?.icon}</div>
                    <div className="absolute bottom-3 left-3 rounded-full bg-white/90 px-3 py-1 text-[12px] font-semibold">photo_signalement.jpg</div>
                    <button onClick={() => setPhoto(false)} className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/90">
                      <X size={14} />
                    </button>
                  </motion.div>
                ) : (
                  <button onClick={() => setPhoto(true)} className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-3 rounded-[24px] border-2 border-dashed border-ice bg-white/70">
                    <span className="btn-brand flex h-14 w-14 items-center justify-center rounded-full text-white">
                      <Camera size={22} />
                    </span>
                    <span className="text-[14.5px] font-semibold">Prendre une photo</span>
                    <span className="text-[12px] text-muted">Démo : une image fictive est utilisée</span>
                  </button>
                )}
                <div className="mt-6">
                  <Primary onClick={next}>{photo ? 'Continuer' : 'Passer cette étape'}</Primary>
                </div>
              </>
            )}
            {step === 3 && c && <Diagnosis cat={cat!} trade={c.trade} urgent={urgent} onNext={next} />}
            {step === 4 && (
              <>
                <H t="Quand êtes-vous disponible ?" s="Votre agence vous confirmera le rendez-vous." />
                <div className="space-y-2.5">
                  {[urgent ? 'Aujourd’hui, dès que possible' : 'Aujourd’hui, 14 h – 18 h', 'Demain, 8 h – 12 h', 'Demain, 14 h – 18 h', 'Accès possible en mon absence (clé à l’agence)'].map((s) => (
                    <button key={s} onClick={() => setSlot(s)} className={cn('flex w-full items-center justify-between rounded-[20px] border bg-white px-5 py-4 text-left text-[14px] font-semibold transition', slot === s ? 'border-brand shadow-[0_0_0_3px_rgba(31,107,255,0.15)]' : 'border-white')}>
                      {s}
                      {slot === s && <Check size={17} className="text-brand" strokeWidth={3} />}
                    </button>
                  ))}
                </div>
                <div className="mt-6">
                  <Primary disabled={!slot} onClick={send}>
                    Envoyer à mon agence
                  </Primary>
                </div>
              </>
            )}
            {step === 5 && (
              <div className="flex flex-col items-center pt-10 text-center">
                <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }} className="btn-brand flex h-20 w-20 items-center justify-center rounded-full text-white">
                  <Check size={34} strokeWidth={2.6} />
                </motion.div>
                <div className="mt-6 text-[22px] font-bold tracking-[-0.02em]">C’est envoyé.</div>
                <p className="mt-2 text-[14.5px] leading-relaxed text-muted">
                  Maison Albane a reçu votre demande {ref}. Votre gestionnaire revient vers vous{urgent ? ' en priorité' : ''}.
                </p>
                <div className="mt-6 w-full rounded-[20px] bg-white p-4 text-left text-[13.5px] shadow-[var(--shadow-card)]">
                  <div className="font-semibold">{title}</div>
                  <div className="mt-0.5 text-muted">
                    {c?.trade} · {urgent ? 'urgent' : 'non urgent'} · {slot}
                  </div>
                </div>
                <div className="mt-6 w-full">
                  <Primary onClick={() => onClose(true)}>Suivre ma demande</Primary>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </motion.div>
  )
}

function Diagnosis({ cat, trade, urgent, onNext }: { cat: Cat; trade: string; urgent: boolean; onNext: () => void }) {
  const [ready, setReady] = useState(false)
  useState(() => {
    setTimeout(() => setReady(true), 1300)
  })
  if (!ready)
    return (
      <div className="flex flex-col items-center pt-20 text-center">
        <motion.div animate={{ scale: [1, 1.08, 1] }} transition={{ duration: 1.2, repeat: Infinity }}>
          <Symbol size={70} />
        </motion.div>
        <div className="mt-6 flex items-center gap-2 text-[15px] font-semibold">
          <Spinner className="text-brand" /> Préparation de votre demande…
        </div>
      </div>
    )
  return (
    <>
      <div className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-brand">
        <Sparkles size={14} /> Orientation
      </div>
      <div className="rounded-[24px] bg-white p-5 shadow-[0_14px_34px_-18px_rgba(10,79,224,0.45)]">
        <div className="text-[13px] text-muted">Type d’intervenant probable</div>
        <div className="mt-0.5 text-[22px] font-bold tracking-[-0.02em]">{trade}</div>
        <div className={cn('mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] font-bold', urgent ? 'bg-crit-bg text-crit' : 'bg-frost text-electric')}>
          <span className={cn('h-1.5 w-1.5 rounded-full', urgent ? 'bg-crit' : 'bg-brand')} />
          {urgent ? 'Signalé comme urgent' : 'Non urgent'}
        </div>
      </div>
      <div className="mt-5 mb-3 text-[15px] font-semibold">À faire maintenant</div>
      <div className="space-y-2">
        {TIPS[cat].map((tip, i) => (
          <motion.div key={tip} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.1 }} className="flex items-start gap-3 rounded-[18px] bg-white px-4 py-3 text-[13.5px] shadow-[var(--shadow-card)]">
            <span className="num flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-frost text-[12px] font-bold text-brand">{i + 1}</span>
            {tip}
          </motion.div>
        ))}
      </div>
      <p className="mt-4 text-[12px] leading-relaxed text-faint">Indication basée sur vos réponses. Votre agence décide de l’intervention et de sa prise en charge selon le bail.</p>
      <div className="mt-5">
        <Primary onClick={onNext}>Continuer</Primary>
      </div>
    </>
  )
}

function H({ t, s }: { t: string; s: string }) {
  return (
    <div className="mb-6">
      <div className="text-[24px] leading-tight font-bold tracking-[-0.025em]">{t}</div>
      <div className="mt-1.5 text-[14px] text-muted">{s}</div>
    </div>
  )
}
function Primary({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button disabled={disabled} onClick={onClick} className="btn-brand h-13 w-full rounded-full py-3.5 text-[15px] font-semibold text-white disabled:opacity-40">
      {children}
    </button>
  )
}

function Chat({ tenantId }: { tenantId: string }) {
  const thread = useStore((s) => s.threads.find((t) => t.id === `th-${tenantId}`))
  const post = useStore((s) => s.postMessage)
  const [text, setText] = useState('')
  const msgs = thread?.messages ?? []
  const send = () => {
    if (!text.trim()) return
    post(tenantId, 'locataire', { from: 'contact', text: text.trim(), date: TODAY, at: 'À l’instant' })
    setText('')
  }
  return (
    <div className="flex flex-col pt-4">
      <div className="mb-1 text-[24px] font-bold tracking-[-0.025em]">Messages</div>
      <div className="mb-5 text-[13px] text-muted">Votre agence · Maison Albane · photos et PDF jusqu’à 10 Mo</div>
      <div className="space-y-2.5">
        {msgs.length === 0 && <div className="rounded-[20px] bg-white p-6 text-center text-[14px] text-muted">Écrivez à votre agence, elle vous répond ici.</div>}
        {msgs.map((m) => {
          const mine = m.from === 'contact'
          return (
            <div key={m.id} className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
              <div className={cn('max-w-[82%] rounded-[20px] px-4 py-2.5 text-[13.5px] leading-relaxed', mine ? 'btn-brand rounded-br-md text-white' : m.type === 'relance' ? 'rounded-bl-md border border-warn/20 bg-warn-bg' : 'rounded-bl-md bg-white shadow-[var(--shadow-card)]')}>
                {m.type === 'incident' && <div className="mb-1 flex items-center gap-1 text-[11.5px] font-semibold text-white/80"><Wrench size={11} /> Signalement</div>}
                {m.type === 'document' ? <span className="flex items-center gap-2"><FileText size={14} className="text-brand" /> {m.meta?.doc}</span> : m.text}
                {m.type === 'relance' && m.meta?.attachments?.length ? <RelanceAttachments compact items={m.meta.attachments} r={{ tenantId, level: m.meta.level ?? 1, subject: m.meta.subject ?? 'Relance', text: m.text, date: m.date }} /> : null}
                <div className={cn('mt-1 text-right text-[10.5px]', mine ? 'text-white/70' : 'text-faint')}>{m.at.split(' · ').pop()}</div>
              </div>
            </div>
          )
        })}
      </div>
      <div className="sticky bottom-0 mt-5 flex items-end gap-2 bg-mist pt-2 pb-1">
        <button onClick={() => post(tenantId, 'locataire', { from: 'contact', type: 'document', text: 'Photo jointe', date: TODAY, at: 'À l’instant', meta: { doc: 'photo_' + (msgs.length + 1) + '.jpg · 1,2 Mo' } })} title="Joindre une photo ou un PDF (10 Mo max)" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-muted shadow-[var(--shadow-card)]">
          <Paperclip size={16} />
        </button>
        <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} placeholder="Écrire à mon agence…" className="h-11 flex-1 rounded-full bg-white px-4 text-[14px] shadow-[var(--shadow-card)] outline-none" />
        <button onClick={send} className="btn-brand flex h-11 w-11 items-center justify-center rounded-full text-white">
          <Send size={16} />
        </button>
      </div>
    </div>
  )
}
