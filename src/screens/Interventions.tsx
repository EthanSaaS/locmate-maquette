import { AnimatePresence, motion } from 'motion/react'
import { ShieldCheck, AlertTriangle, ArrowRight, CalendarClock, Check, ChevronDown, ChevronRight, ClipboardCopy, Clock, ExternalLink, FileText, Image, KeyRound, Paperclip, Phone, Plus, Printer, Send, Smartphone, Sparkles, User, Wrench, X } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CLAIM_STATUS, HOLDER_LABEL, STAGE_ORDER, TICKET_STAGE, insurers, type InsuranceClaim, type InsurerFollow, type Quote, type Ticket, type TicketStage } from '../data/extra'
import { AGENCY, TODAY, addDays, daysBetween } from '../data/seed'
import { eur, fmtDate, fmtDayMonth } from '../lib/format'
import { OWNER_THRESHOLD, chosenQuote, interventionHtml, interventionText, suggestions } from '../lib/incidents'
import { PHASES, WAITING_LABEL, nextDays, phaseOf, situation, type ActionKey } from '../lib/incidentFlow'
import { useIncidentCaps, usePlanHas, useStore } from '../store/store'
import { HtmlPrintPreview } from '../ui/LeasePrint'
import { Composer, PhaseBar, SlotGrid, Thread } from '../ui/IncidentKit'
import { Button, Input, Pills, Seg, Select, Sheet, Status, Textarea, cn } from '../ui/kit'
import { ActivityTabs, Page } from '../ui/Shell'

const PAYER = { proprietaire: 'Propriétaire', recuperable: 'Locataire (récupérable)', agence: 'Agence' } as const

/**
 * Incidents : un centre de suivi et une fiche « façon livraison ».
 * 4 étapes en clair (Problème → Devis → Intervention → Terminé), une seule action à la fois,
 * et un fil d'échanges à trois (locataire, agence, artisan).
 */
export default function Interventions() {
  const [params, setParams] = useSearchParams()
  const s = useStore()
  const caps = useIncidentCaps()
  const dashboard = usePlanHas('coordination_dashboard')
  const [open, setOpen] = useState<{ id: string; action?: ActionKey; n?: number } | null>(params.get('id') ? { id: params.get('id')! } : null)
  const [view, setView] = useState<'incidents' | 'prestataires'>(params.get('vue') === 'prestataires' ? 'prestataires' : 'incidents')
  const [showDone, setShowDone] = useState(false)
  useEffect(() => {
    if (params.get('id')) setOpen({ id: params.get('id')! })
    if (params.get('vue') === 'prestataires') setView('prestataires')
  }, [params])
  const place = (id: string) => {
    const l = s.lots.find((x) => x.id === id)
    return l ? `${s.buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}` : ''
  }
  const rows = useMemo(
    () =>
      s.tickets.map((t) => {
        const link = s.artisanLinks.find((l) => l.ticketId === t.id && l.status === 'actif')
        const pv = s.providers.find((p) => p.id === (t.intervention?.providerId ?? link?.providerId ?? chosenQuote(t)?.providerId))
        return { t, pv, sit: situation(t, { artisanName: pv?.company, hasLink: !!link, caps }), fresh: s.notifications.some((n) => n.role === 'agence' && !n.read && n.ticketId === t.id) }
      }),
    [s.tickets, s.artisanLinks, s.providers, s.notifications, caps.artisanPortal, caps.ownerApproval, caps.insurance], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const mine = rows.filter((r) => r.sit.waiting === 'vous').sort((a, b) => Number(b.t.urgency === 'urgent') - Number(a.t.urgency === 'urgent') || a.t.reported.localeCompare(b.t.reported))
  const others = rows.filter((r) => r.sit.waiting === 'artisan' || r.sit.waiting === 'proprietaire' || r.sit.waiting === 'locataire').filter((r) => phaseOf(r.t) < 2)
  const followed = rows.filter((r) => r.sit.waiting === 'assurance')
  const planned = rows.filter((r) => phaseOf(r.t) === 2).sort((a, b) => (a.t.intervention?.date ?? '').localeCompare(b.t.intervention?.date ?? ''))
  const done = rows.filter((r) => r.t.stage === 'termine')
  const closedDurations = done.filter((r) => r.t.invoice).map((r) => daysBetween(r.t.reported, r.t.invoice!.date))
  const avg = closedDurations.length ? closedDurations.reduce((a, b) => a + b, 0) / closedDurations.length : 0
  const week = planned.filter((r) => r.t.intervention && r.t.intervention.date <= addDays(TODAY, 7)).length
  const t = s.tickets.find((x) => x.id === open?.id)
  return (
    <Page width={1180}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] leading-[1.1] font-extrabold tracking-[-0.035em]">Incidents</h1>
          <p className="mt-2 max-w-[640px] text-[15px] text-muted">{view === 'prestataires' ? 'Vos artisans de confiance, réutilisés d’un incident à l’autre.' : 'Chaque incident avance en 4 étapes : problème, devis, intervention, terminé.'}</p>
        </div>
        <Seg value={view} onChange={setView} items={[{ value: 'incidents', label: 'Suivi' }, { value: 'prestataires', label: `Prestataires · ${s.providers.length}` }]} />
      </div>

      {view === 'incidents' && (
        <>
          {/* Centre de suivi en direct (tableau de coordination : offre Connecter) */}
          {dashboard ? (
            <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi live={mine.length > 0} label="À vous de jouer" value={String(mine.length)} sub={mine.some((r) => r.t.urgency === 'urgent') ? `dont ${mine.filter((r) => r.t.urgency === 'urgent').length} urgent(s)` : 'actions en attente'} tone={mine.length ? 'brand' : 'ok'} />
            <Kpi label="En attente des autres" value={String(others.length)} sub="artisans, propriétaires" />
            <Kpi label="Interventions à 7 jours" value={String(week)} sub={planned[0]?.t.intervention ? `prochaine le ${fmtDayMonth(planned[0].t.intervention.date)}` : 'aucune prévue'} />
            <Kpi label="Délai moyen de résolution" value={avg ? `${avg.toFixed(1).replace('.', ',')} j` : '—'} sub={`${done.length} incident${done.length > 1 ? 's' : ''} clôturé${done.length > 1 ? 's' : ''}`} />
            </div>
          ) : (
            <div className="mt-6 flex items-center gap-3 rounded-2xl border border-dashed border-line-strong px-4 py-3 text-[13px] text-muted" data-testid="coordination-upsell">
              <Sparkles size={15} className="shrink-0 text-brand" />
              <span className="min-w-0 flex-1">
                Les artisans déposent eux-mêmes devis, dates et factures, le propriétaire valide en ligne, et un tableau de coordination suit les délais : <b className="text-ink">offre Connecter</b>.
              </span>
            </div>
          )}

          <Group title="À vous de jouer" hint="Une action de l’agence fait avancer l’incident" rows={mine} place={place} onOpen={(id, action) => setOpen({ id, action, n: Date.now() })} empty="Rien à faire : tout avance." primary />
          <Group title="En attente des autres" hint={caps.artisanPortal ? 'LocMate relance et vous prévient dès qu’ils répondent' : 'Le locataire est tenu informé'} rows={others} place={place} onOpen={(id) => setOpen({ id })} empty="Personne n’est attendu." />
          {followed.length > 0 && <Group title="Gérés par l’assurance" hint="Vous suivez seulement : le locataire indique dans son application quand c’est résolu" rows={followed} place={place} onOpen={(id) => setOpen({ id })} empty="—" />}
          <Group title="Interventions prévues" hint="Locataire et propriétaire sont prévenus" rows={planned} place={place} onOpen={(id) => setOpen({ id })} empty="Aucune intervention programmée." />
          <Group title="Terminés" rows={showDone ? done : done.slice(0, 3)} place={place} onOpen={(id) => setOpen({ id })} empty="—" footer={done.length > 3 && <button onClick={() => setShowDone(!showDone)} className="px-5 py-3 text-[13px] font-semibold text-brand">{showDone ? 'Réduire' : `Voir les ${done.length} incidents terminés`}</button>} />
        </>
      )}
      {view === 'prestataires' && <ProvidersView />}
      <TicketSheet t={t} place={t ? place(t.lotId) : ''} initialAction={open?.action} nonce={open?.n} onClose={() => (setOpen(null), params.get('id') && setParams({}, { replace: true }))} />
    </Page>
  )
}

function Kpi({ label, value, sub, tone, live }: { label: string; value: string; sub: string; tone?: 'brand' | 'ok'; live?: boolean }) {
  return (
    <div className={cn('rounded-2xl p-4 shadow-[var(--shadow-card)]', tone === 'brand' ? 'bg-navy text-white' : 'border border-[#eef1f6] bg-white')}>
      <div className={cn('flex items-center gap-2 text-[13px]', tone === 'brand' ? 'text-white/70' : 'text-muted')}>
        {live && (
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#5b9bff] opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-[#5b9bff]" />
          </span>
        )}
        {label}
      </div>
      <div className="num mt-1 text-[22px] leading-tight font-extrabold tracking-[-0.025em]">{value}</div>
      <div className={cn('text-[12.5px]', tone === 'brand' ? 'text-white/60' : 'text-muted')}>{sub}</div>
    </div>
  )
}

type Row = { t: Ticket; pv?: { company: string }; sit: ReturnType<typeof situation>; fresh: boolean }
function Group({ title, hint, rows, place, onOpen, empty, primary, footer }: { title: string; hint?: string; rows: Row[]; place: (id: string) => string; onOpen: (id: string, action?: ActionKey) => void; empty: string; primary?: boolean; footer?: ReactNode }) {
  return (
    <section className="mt-8">
      <div className="mb-3">
        <h2 className="text-[17px] font-bold">{title}</h2>
        {hint && <p className="text-[13px] text-muted">{hint}</p>}
      </div>
      <div className="card overflow-hidden">
        {rows.length === 0 && <div className="px-5 py-4 text-[14px] text-muted">{empty}</div>}
        {rows.map(({ t, pv, sit, fresh }) => (
          <div key={t.id} className="group flex flex-wrap items-center gap-4 border-b border-[#f1f3f8] px-5 py-3 last:border-0 hover:bg-mist/50">
            <button onClick={() => onOpen(t.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
              <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-xl', t.urgency === 'urgent' && t.stage !== 'termine' ? 'bg-[#fde8e8] text-[#b42318]' : 'bg-[#e8f0ff] text-brand')}>
                <Wrench size={14} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  {fresh && <span className="h-2 w-2 shrink-0 rounded-full bg-brand" />}
                  <span className="truncate text-[15px] font-semibold">{t.title}</span>
                  {t.urgency === 'urgent' && t.stage !== 'termine' && <Status tone="crit">Urgent</Status>}
                </span>
                <span className="block truncate text-[12.5px] text-muted">
                  {place(t.lotId)} · {sit.title.charAt(0).toLowerCase() + sit.title.slice(1)}
                  {pv ? ` · ${pv.company}` : ''}
                </span>
              </span>
            </button>
            <div className="hidden w-44 md:block">
              <PhaseBar t={t} compact />
              <div className="mt-1 text-[12px] text-[#6b7487]">
                {t.stage === 'termine' ? 'Terminé' : PHASES[phaseOf(t)]} · {daysBetween(t.reported, TODAY) === 0 ? 'aujourd’hui' : `signalé il y a ${daysBetween(t.reported, TODAY)} j`}
              </div>
            </div>
            {primary && sit.primary ? (
              <Button size="sm" variant="brand" onClick={() => onOpen(t.id, sit.primary!.key)}>
                {sit.primary.label.length > 26 ? sit.primary.label.split(' (')[0].split(' et ')[0] : sit.primary.label}
              </Button>
            ) : (
              <span className="hidden text-[12px] font-semibold text-muted sm:block">{sit.waiting ? WAITING_LABEL[sit.waiting] : 'Clôturé'}</span>
            )}
          </div>
        ))}
        {footer}
      </div>
    </section>
  )
}

// ── La fiche : suivi façon livraison ─────────────────────────────
export function TicketSheet({ t, place, onClose, initialAction, nonce }: { t?: Ticket; place: string; onClose: () => void; initialAction?: ActionKey; nonce?: number }) {
  return (
    <Sheet
      open={!!t}
      onClose={onClose}
      width={680}
      title={
        t && (
          <span className="flex flex-wrap items-center gap-2">
            {t.title}
            {t.urgency === 'urgent' && t.stage !== 'termine' && <Status tone="crit">Urgent</Status>}
          </span>
        )
      }
      subtitle={t ? `${place} · ${t.category}` : undefined}
    >
      {t && <Flow key={`${t.id}-${nonce ?? 0}`} t={t} initialAction={initialAction} onClose={onClose} />}
    </Sheet>
  )
}

function Flow({ t, initialAction, onClose }: { t: Ticket; initialAction?: ActionKey; onClose: () => void }) {
  const { s, lot, building, tenant, owner } = useT(t)
  const nav = useNavigate()
  const link = s.artisanLinks.find((l) => l.ticketId === t.id && l.status === 'actif')
  const pv = s.providers.find((p) => p.id === (t.intervention?.providerId ?? link?.providerId ?? chosenQuote(t)?.providerId ?? t.slotProposal?.providerId))
  const caps = useIncidentCaps()
  const canAssign = usePlanHas('team_management')
  const sit = situation(t, { artisanName: pv?.company, hasLink: !!link, caps })
  const [panel, setPanel] = useState<ActionKey | null>(null)
  const [section, setSection] = useState<string | null>(null)
  const q = chosenQuote(t)
  const sugg = useMemo(() => suggestions(t, s.tickets, s.providers, s.lots), [t, s.tickets, s.providers, s.lots])
  const me = s.team.find((m) => m.id === s.meId)?.name ?? 'Agence'
  useEffect(() => {
    // Lecture de la fiche = notifications de cet incident lues
    s.notifications.filter((n) => n.role === 'agence' && !n.read && n.ticketId === t.id).forEach((n) => s.readNotif(n.id))
  }, [t.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const run = (k: ActionKey) => {
    const toast = (title: string, description?: string) => s.toast({ title, description })
    switch (k) {
      case 'take':
        s.setTicketStage(t.id, 'pris', undefined, `Pris en charge par ${me}`)
        toast('Incident pris en charge', 'Le locataire est prévenu')
        return setPanel(null)
      case 'accept': {
        if (!q) return
        if (q.amount > OWNER_THRESHOLD && caps.ownerApproval) {
          s.setTicketStage(t.id, 'validation', { approval: { status: 'demandee', requestedAt: TODAY } }, `Devis ${q.supplier} accepté par l’agence · accord du propriétaire demandé (${eur(q.amount)})`)
          toast('Accord du propriétaire demandé', `${owner?.name} est notifié dans son application`)
        } else {
          s.updateTicket(t.id, { quotes: t.quotes?.map((x, i) => (i === t.chosen ? { ...x, status: 'valide' } : x)) }, `Devis ${q.supplier} accepté (${eur(q.amount)}, sous le seuil du mandat)`)
          if (link && caps.artisanPortal) {
            s.postIncidentMessage(t.id, 'agence', 'artisan', 'Votre devis est accepté. Merci de confirmer votre créneau parmi les disponibilités du locataire.')
            toast('Devis accepté', 'L’artisan est prévenu sur son lien')
          } else toast('Devis accepté', 'Fixez maintenant le rendez-vous avec l’artisan')
        }
        return setPanel(null)
      }
      case 'confirmSlot': {
        const p = t.slotProposal!
        if (q && q.status !== 'valide' && t.approval?.status !== 'acceptee') s.updateTicket(t.id, { quotes: t.quotes?.map((x, i) => (i === t.chosen ? { ...x, status: 'valide' } : x)) }, `Devis ${q.supplier} validé`)
        s.answerSlot(t.id, true)
        toast('Rendez-vous confirmé', 'Artisan, locataire et propriétaire prévenus')
        return setPanel(null)
      }
      case 'remindArtisan':
        s.postIncidentMessage(t.id, 'agence', 'artisan', 'Petit rappel : pouvez-vous nous transmettre votre devis et votre créneau via le lien ? Merci !')
        return toast('Artisan relancé', 'Message déposé sur son lien · SMS simulé')
      case 'askTenant':
        s.postIncidentMessage(t.id, 'agence', 'locataire', 'Bonjour, où en est le traitement par l’assurance ? Si le problème est réglé, touchez « Le problème est résolu » dans le suivi de votre demande.')
        return toast('Locataire relancé', 'Message dans son application')
      case 'takeBack':
        s.setTicketStage(t.id, 'pris', { handledBy: 'agence' }, `Gestion reprise par l’agence (${me})`)
        toast('Gestion reprise par l’agence', 'Le parcours habituel reprend : artisan, devis, intervention')
        return setPanel(null)
      case 'remindOwner':
        if (owner) s.notify({ role: 'proprietaire', to: owner.id, title: 'Rappel : un devis attend votre accord', body: `${q?.supplier} · ${eur(q?.amount ?? 0)} pour « ${t.title} »`, tab: 'accueil', ticketId: t.id })
        s.updateTicket(t.id, {}, 'Propriétaire relancé')
        return toast('Propriétaire relancé', 'Notification dans son application')
      default:
        return setPanel(k)
    }
  }
  useEffect(() => {
    if (initialAction) run(initialAction)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const yours = sit.waiting === 'vous'

  return (
    <div className="space-y-5">
      {/* Qui est qui */}
      <div className="flex flex-wrap gap-2">
        {tenant && (
          <a href={tenant.phone ? `tel:${tenant.phone}` : undefined} className="flex h-7 items-center gap-1.5 rounded-full bg-[#e4f6ec] px-3 text-[13px] font-semibold text-[#0f7a4a]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#0f7a4a]" /> Locataire · {tenant.firstName} {tenant.lastName}
          </a>
        )}
        {pv && (
          <a href={`tel:${pv.phone}`} className="flex h-7 items-center gap-1.5 rounded-full bg-[#fff4e0] px-3 text-[13px] font-semibold text-[#9a5a00]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#9a5a00]" /> Artisan · {pv.company}
          </a>
        )}
        {owner && (
          <span className="flex h-7 items-center gap-1.5 rounded-full bg-[#eef1f6] px-3 text-[13px] font-semibold text-[#3a4356]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#3a4356]" /> Propriétaire · {owner.name}
          </span>
        )}
      </div>

      <PhaseBar t={t} bars />

      {/* À faire maintenant */}
      <div className={cn('rounded-2xl p-5', yours ? 'bg-navy text-white' : t.stage === 'termine' ? 'bg-[#e4f6ec]' : 'border border-[#eef1f6] bg-white shadow-[var(--shadow-card)]')}>
        <div className={cn('text-[12px] font-semibold tracking-[0.08em] uppercase', yours ? 'text-[#9fc3ff]' : t.stage === 'termine' ? 'text-ok' : 'text-muted')}>{sit.waiting ? WAITING_LABEL[sit.waiting] : 'Terminé'}</div>
        <div className="mt-1 text-[19px] leading-snug font-extrabold">{sit.title}</div>
        {sit.detail && <div className={cn('mt-1 text-[14px]', yours ? 'text-white/70' : 'text-muted')}>{sit.detail}</div>}
        {(sit.primary || sit.secondary.length > 0) && !panel && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {sit.primary && (
              <button onClick={() => run(sit.primary!.key)} className={cn('flex h-10 items-center rounded-xl px-4.5 text-[14px] font-bold', yours ? 'bg-white text-navy hover:bg-frost' : 'bg-brand text-white hover:bg-electric')}>
                {sit.primary.label}
              </button>
            )}
            {sit.secondary.map((x) => (
              <button key={x.key} onClick={() => run(x.key)} className={cn('h-10 rounded-xl px-4 text-[14px] font-semibold', yours ? 'bg-[#1c2745] text-white hover:bg-[#25325a]' : 'border border-[#dfe4ee] bg-white text-ink hover:bg-frost')}>
                {x.label}
              </button>
            ))}
          </div>
        )}
        <AnimatePresence>
          {panel && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
              <div className="mt-4 rounded-2xl bg-white p-4 text-ink">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-[14px] font-bold">{PANEL_TITLE[panel]}</span>
                  <button onClick={() => setPanel(null)} className="flex h-8 w-8 items-center justify-center rounded-full bg-mist">
                    <X size={15} />
                  </button>
                </div>
                {panel === 'send' && caps.artisanPortal && <SendPanel t={t} onDone={() => setPanel(null)} />}
                {(panel === 'book' || panel === 'reschedule') && <BookPanel t={t} pvId={pv?.id} onDone={() => setPanel(null)} />}
                {panel === 'addQuote' && <AddQuotePanel t={t} onDone={() => setPanel(null)} />}
                {panel === 'compare' && <ComparePanel t={t} onAccept={() => run('accept')} />}
                {panel === 'done' && <DonePanel t={t} onDone={() => setPanel(null)} />}
                {panel === 'close' && <ClosePanel t={t} onDone={() => (setPanel(null), onClose())} />}
                {panel === 'insure' && caps.insurance && <InsurePanel t={t} onDone={() => setPanel(null)} />}
                {panel === 'byInsurer' && <ByInsurerPanel t={t} onDone={() => setPanel(null)} />}
                {panel === 'closeFollow' && <FollowClosePanel t={t} onDone={() => setPanel(null)} />}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {t.stage === 'resolu' && panel !== 'close' && (
        <section className="rounded-2xl border border-[#eef1f6] bg-white p-5" data-testid="before-close">
          <h3 className="mb-2 text-[15px] font-bold">Avant de clôturer</h3>
          {[
            { ok: !!t.artisanReport, label: t.artisanReport ? 'Rapport d’intervention reçu' : 'Rapport d’intervention à recevoir' },
            { ok: !!t.artisanReport?.invoice, label: t.artisanReport?.invoice ? `Facture jointe · ${eur(t.artisanReport.invoice.amount, true)} TTC` : 'Facture à joindre' },
            { ok: false, label: 'Qui paie : choisi à la clôture (propriétaire, locataire ou agence)' },
            { ok: true, label: 'Propriétaire et locataire prévenus' },
          ].map((c) => (
            <div key={c.label} className="flex items-center gap-2.5 py-1.5 text-[14px]">
              <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-md', c.ok ? 'bg-[#e4f6ec] text-[#0f7a4a]' : 'bg-[#eef1f6] text-[#6b7487]')}>{c.ok ? <Check size={12} strokeWidth={3} /> : '·'}</span>
              <span className={c.ok ? 'text-ink' : 'text-muted'}>{c.label}</span>
            </div>
          ))}
        </section>
      )}

      {phaseOf(t) === 1 && (t.quotes?.length ?? 0) > 0 && panel !== 'compare' && (
        <section>
          <h3 className="mb-2 text-[15px] font-bold">Comparer les devis</h3>
          <ComparePanel t={t} onAccept={() => run('accept')} />
        </section>
      )}

      {t.inspection && (
        <div className="rounded-2xl border border-line bg-white p-4" data-testid="desk-inspection">
          <div className="flex items-center justify-between text-[12px] font-semibold tracking-wide text-faint uppercase">
            <span>Constat sur place · {fmtDayMonth(t.inspection.date)} · {t.inspection.by}</span>
            <span className={cn('rounded-full px-2 py-0.5 normal-case', t.inspection.severity === 'importante' ? 'bg-crit-bg text-crit' : t.inspection.severity === 'moderee' ? 'bg-warn-bg text-warn' : 'bg-mist text-body')}>Gravité {({ faible: 'faible', moderee: 'modérée', importante: 'importante' } as const)[t.inspection.severity]}</span>
          </div>
          <div className="mt-1.5 text-[14px]">{t.inspection.observations}</div>
          {t.inspection.zones.length > 0 && <div className="mt-1 text-[13px] text-muted">Zones : {t.inspection.zones.join(', ')}</div>}
          {t.inspection.photos.length > 0 && (
            <div className="mt-2 flex gap-1.5">
              {t.inspection.photos.slice(0, 6).map((ph) => (
                <img key={ph.id} src={ph.src} className="h-14 w-18 rounded-lg object-cover" />
              ))}
            </div>
          )}
          <div className="mt-2 text-[13px]">
            <b>{{ resolu: 'Résolu sur place', a_traiter: 'Reste à traiter', surveiller: 'À surveiller' }[t.inspection.outcome]}</b>
            {t.inspection.needsIntervention ? ' · intervention nécessaire' : ''}
            {t.inspection.recommendations ? ` · ${t.inspection.recommendations}` : ''}
          </div>
        </div>
      )}
      {t.handledBy === 'assurance' && t.insurerFollow && <FollowCard t={t} f={t.insurerFollow} onComplete={() => setPanel('closeFollow')} />}
      {t.insurance && caps.insurance && <ClaimCard t={t} onOpen={() => nav(`/assurance/${t.insurance!.token}`)} />}
      {caps.insurance && !t.insurance && t.handledBy !== 'assurance' && t.stage !== 'termine' && phaseOf(t) >= 1 && phaseOf(t) < 3 && (
        <button onClick={() => setPanel('insure')} className="flex w-full items-center gap-3 rounded-2xl border border-dashed border-line-strong px-4 py-3 text-left text-[13px] text-muted hover:border-[#7c3aed]">
          <ShieldCheck size={16} className="text-[#7c3aed]" /> Sinistre couvert par une assurance (dégât des eaux, bris…) ? <span className="font-semibold text-[#7c3aed]">Déclarer à l’assurance</span>
        </button>
      )}
      {sugg.length > 0 && t.handledBy !== 'assurance' && phaseOf(t) < 2 && (
        <div className="flex items-start gap-3 rounded-2xl border border-line bg-white p-3.5">
          <Sparkles size={16} className="mt-0.5 shrink-0 text-brand" />
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-semibold">{sugg[0].title}</div>
            <div className="text-[13px] text-muted">{sugg[0].detail}</div>
          </div>
          {sugg[0].apply && (
            <Button size="sm" onClick={() => (s.updateTicket(t.id, sugg[0].apply!.patch, sugg[0].apply!.log), s.toast({ title: 'Suggestion appliquée' }))}>
              {sugg[0].apply.label}
            </Button>
          )}
        </div>
      )}

      {/* Créneaux visibles dès qu'ils existent */}
      {t.handledBy !== 'assurance' && (t.tenantSlots?.length || t.slotProposal || t.intervention) && phaseOf(t) < 3 && panel !== 'book' && panel !== 'reschedule' && (
        <div>
          <div className="mb-2 flex items-center gap-2 text-[14px] font-bold">
            <CalendarClock size={15} className="text-brand" /> Créneaux
          </div>
          <SlotGrid days={nextDays(addDays(TODAY, -1), 6)} t={t} />
        </div>
      )}

      {/* Échanges */}
      <div>
        <div className="mb-3 text-[14px] font-bold">Échanges</div>
        <Thread t={t} viewer="agence" names={{ locataire: tenant ? tenant.firstName : undefined, artisan: pv?.company, agence: AGENCY.name, assurance: insurers.find((i) => i.id === t.insurance?.insurerId)?.name }} />
        {t.stage !== 'termine' && (
          <div className="mt-3">
            <Composer t={t} from="agence" targets={[...(['locataire'] as const), ...(link && caps.artisanPortal ? (['artisan', 'tous'] as const) : []), ...(t.insurance && caps.insurance ? (['assurance'] as const) : [])]} />
            <div className="mt-1.5 px-1 text-[12px] text-faint">{caps.artisanPortal ? 'Le locataire ne voit jamais vos échanges avec l’artisan, ni les montants.' : 'Le locataire voit vos messages dans son espace. Il ne voit jamais les montants.'}</div>
          </div>
        )}
      </div>

      {/* Le reste, rangé */}
      <div className="divide-y divide-line rounded-2xl border border-line">
        <Section id="devis" open={section} setOpen={setSection} title="Devis" count={t.quotes?.length}>
          {t.quotes?.length ? <ComparePanel t={t} onAccept={() => run('accept')} /> : <div className="text-[13px] text-muted">Aucun devis pour l’instant.</div>}
          <button onClick={() => (setSection(null), setPanel('addQuote'))} className="mt-3 flex items-center gap-1.5 text-[13px] font-semibold text-brand">
            <Plus size={14} /> Ajouter un devis reçu
          </button>
        </Section>
        {caps.artisanPortal && (
          <Section id="artisan" open={section} setOpen={setSection} title="Artisan et lien d’intervention" count={s.artisanLinks.filter((l) => l.ticketId === t.id).length || undefined}>
            <LinksPanel t={t} onSend={() => (setSection(null), setPanel('send'))} onOpen={(token) => nav(`/intervention/${token}`)} />
          </Section>
        )}
        <Section id="fiche" open={section} setOpen={setSection} title="Fiche d’intervention, accès et consignes">
          <InterventionTab t={t} />
        </Section>
        <Section id="details" open={section} setOpen={setSection} title={canAssign ? 'Catégorie, urgence et responsable' : 'Catégorie et urgence'}>
          <div className="grid gap-3 sm:grid-cols-3">
            <Select value={t.category} onChange={(e) => s.updateTicket(t.id, { category: e.target.value as Ticket['category'] }, `Catégorie : ${e.target.value}`)}>
              {['Plomberie', 'Chauffage', 'Climatisation', 'Électricité', 'Serrurerie', 'Menuiserie', 'Électroménager', 'Autre'].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
            <Select value={t.urgency} onChange={(e) => s.updateTicket(t.id, { urgency: e.target.value as Ticket['urgency'] }, `Urgence : ${e.target.value}`)}>
              <option value="normal">Urgence normale</option>
              <option value="urgent">Urgent</option>
            </Select>
            {canAssign && (
              <Select value={t.assigneeId ?? ''} onChange={(e) => s.assignTicket(t.id, e.target.value)}>
                <option value="">Non attribué</option>
                {s.team.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </Select>
            )}
          </div>
        </Section>
        <Section id="docs" open={section} setOpen={setSection} title="Documents" count={docsOf(t).length || undefined}>
          <Documents t={t} />
        </Section>
        <Section id="histo" open={section} setOpen={setSection} title="Historique complet">
          <Historique t={t} />
        </Section>
        <Section id="etapes" open={section} setOpen={setSection} title="Étapes détaillées (avancé)">
          <div className="flex flex-wrap gap-1.5">
            {STAGE_ORDER.map((st) => (
              <button key={st} onClick={() => st !== t.stage && s.setTicketStage(t.id, st)} className={cn('h-8 rounded-full border px-3 text-[12px] font-semibold', t.stage === st ? 'border-navy bg-navy text-white' : 'border-line text-body hover:border-line-strong')}>
                {TICKET_STAGE[st].agency}
              </button>
            ))}
          </div>
          <div className="mt-2 text-[12px] text-faint">Pour les cas particuliers : un incident simple peut sauter des étapes.</div>
        </Section>
      </div>
      <div className="text-center text-[12px] text-faint">
        {building.name} · {lot.number} · signalé le {fmtDate(t.reported)} par {t.reportedBy.toLowerCase()}
      </div>
    </div>
  )
}

const PANEL_TITLE: Partial<Record<ActionKey, string>> = {
  send: 'Confier à un artisan',
  book: 'Fixer le rendez-vous',
  reschedule: 'Déplacer le rendez-vous',
  addQuote: 'Ajouter un devis reçu',
  compare: 'Devis',
  done: 'Intervention terminée',
  byInsurer: 'Qui gère la résolution ?',
  closeFollow: 'Clôturer l’incident',
  close: 'Clôturer l’incident',
  insure: 'Déclarer à l’assurance',
}

function Section({ id, open, setOpen, title, count, children }: { id: string; open: string | null; setOpen: (v: string | null) => void; title: string; count?: number; children: ReactNode }) {
  const on = open === id
  return (
    <div>
      <button onClick={() => setOpen(on ? null : id)} className="flex w-full items-center justify-between px-4 py-3.5 text-left">
        <span className="text-[14px] font-semibold">
          {title}
          {count ? <span className="ml-1.5 text-faint">{count}</span> : null}
        </span>
        <ChevronDown size={16} className={cn('text-faint transition', on && 'rotate-180')} />
      </button>
      <AnimatePresence initial={false}>
        {on && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="px-4 pb-4">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ── Panneaux d'action, ouverts dans la carte « À faire » ─────────
function SendPanel({ t, onDone }: { t: Ticket; onDone: () => void }) {
  const s = useStore()
  const nav = useNavigate()
  const lot = s.lots.find((l) => l.id === t.lotId)!
  const b = s.buildings.find((x) => x.id === lot.buildingId)!
  const past = (pid: string) => s.tickets.filter((x) => x.id !== t.id && (x.intervention?.providerId === pid || x.quotes?.some((q) => q.providerId === pid))).length
  const list = [...s.providers].sort((a, c) => Number(c.trade === t.category) * 10 + past(c.id) - (Number(a.trade === t.category) * 10 + past(a.id)))
  const [pid, setPid] = useState(list[0]?.id ?? '')
  const [share, setShare] = useState({ tenantContact: true, accessCode: false })
  const [msg, setMsg] = useState('Bonjour, nous vous confions cette intervention. Merci de nous transmettre votre devis et de choisir un créneau parmi les disponibilités du locataire.')
  const [sent, setSent] = useState<string | null>(null)
  if (sent) {
    const url = `${location.origin}${location.pathname}#/intervention/${sent}`
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-[14px] font-semibold text-ok">
          <Check size={16} /> Lien envoyé à {s.providers.find((p) => p.id === pid)?.company} (SMS et e-mail simulés)
        </div>
        <div className="truncate rounded-xl bg-mist px-3 py-2 font-mono text-[12px] text-muted">{url}</div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" icon={<ClipboardCopy size={14} />} onClick={() => navigator.clipboard?.writeText(url).then(() => s.toast({ title: 'Lien copié' })).catch(() => {})}>
            Copier
          </Button>
          <Button size="sm" icon={<ExternalLink size={14} />} onClick={() => nav(`/intervention/${sent}`)}>
            Voir ce que voit l’artisan
          </Button>
          <Button size="sm" variant="brand" onClick={onDone}>
            Terminé
          </Button>
        </div>
      </div>
    )
  }
  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2">
        {list.slice(0, 4).map((p) => (
          <button key={p.id} onClick={() => setPid(p.id)} className={cn('rounded-2xl border p-3 text-left transition', pid === p.id ? 'border-brand bg-frost/50' : 'border-line hover:border-line-strong')}>
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[14px] font-semibold">{p.company}</span>
              {pid === p.id && <Check size={14} className="text-brand" />}
            </div>
            <div className="text-[12px] text-muted">
              {p.trade} · {p.contact}
            </div>
            {past(p.id) > 0 && <div className="mt-1 text-[12px] font-semibold text-ok">Déjà intervenu {past(p.id)} fois</div>}
          </button>
        ))}
      </div>
      <Select value={pid} onChange={(e) => setPid(e.target.value)}>
        {list.map((p) => (
          <option key={p.id} value={p.id}>
            {p.company} · {p.trade}
          </option>
        ))}
      </Select>
      <Textarea value={msg} onChange={(e) => setMsg(e.target.value)} rows={2} className="text-[14px]" />
      <div className="flex flex-wrap gap-4 text-[13px]">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={share.tenantContact} onChange={(e) => setShare({ ...share, tenantContact: e.target.checked })} className="accent-[#1f6bff]" /> Prénom et téléphone du locataire
        </label>
        {b.access?.digicode && (
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={share.accessCode} onChange={(e) => setShare({ ...share, accessCode: e.target.checked })} className="accent-[#1f6bff]" />
            <KeyRound size={12} /> Code d’accès
          </label>
        )}
      </div>
      <div className="rounded-xl bg-mist px-3 py-2 text-[12px] text-muted">L’artisan verra : le problème, les photos, l’adresse, les disponibilités du locataire. Jamais : le propriétaire, les loyers, les autres devis, vos notes.</div>
      <Button variant="brand" className="w-full" icon={<Send size={15} />} disabled={!pid} onClick={() => setSent(s.sendToArtisan(t.id, pid, share, msg))}>
        Envoyer le lien à l’artisan
      </Button>
    </div>
  )
}

function BookPanel({ t, pvId, onDone }: { t: Ticket; pvId?: string; onDone: () => void }) {
  const s = useStore()
  const [pid, setPid] = useState(pvId ?? s.providers.find((p) => p.trade === t.category)?.id ?? '')
  const [instr, setInstr] = useState(t.intervention?.instructions ?? '')
  return (
    <div className="space-y-3">
      {!pvId && (
        <Select value={pid} onChange={(e) => setPid(e.target.value)}>
          <option value="">Choisir l’artisan…</option>
          {s.providers.map((p) => (
            <option key={p.id} value={p.id}>
              {p.company} · {p.trade}
            </option>
          ))}
        </Select>
      )}
      <Input value={instr} onChange={(e) => setInstr(e.target.value)} placeholder="Consignes pour l’artisan (facultatif)" />
      <div className="text-[13px] text-muted">Choisissez un créneau où le locataire est disponible{t.tenantSlots?.length ? '' : ' (ou n’importe quel créneau s’il n’a rien indiqué)'} :</div>
      <SlotGrid
        days={nextDays(addDays(TODAY, -1), 6)}
        t={t}
        allowAny={!t.tenantSlots?.length}
        pickLabel="Confirmer ce rendez-vous"
        onPick={(date, time) => {
          if (!pid) return s.toast({ title: 'Choisissez d’abord l’artisan', tone: 'warning' })
          s.bookSlot(t.id, pid, date, time, instr.trim() || undefined)
          s.toast({ title: 'Rendez-vous confirmé', description: 'Artisan, locataire et propriétaire prévenus' })
          onDone()
        }}
      />
    </div>
  )
}

function AddQuotePanel({ t, onDone }: { t: Ticket; onDone: () => void }) {
  const s = useStore()
  const [q, setQ] = useState({ providerId: '', amount: 0, delay: '', file: '' })
  const save = () => {
    const pv = s.providers.find((p) => p.id === q.providerId)!
    const file = q.file || `devis_${pv.company.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.pdf`
    const quotes: Quote[] = [...(t.quotes ?? []), { supplier: pv.company, providerId: pv.id, amount: q.amount, delay: q.delay, file, date: TODAY, status: 'recu', source: 'agence' }]
    s.setTicketStage(t.id, t.stage === 'validation' ? 'validation' : 'devis', { quotes, chosen: t.chosen !== undefined && t.quotes?.[t.chosen]?.status !== 'refuse' ? t.chosen : quotes.length - 1, files: [...(t.files ?? []), { name: file, kind: 'devis', date: TODAY }] }, `Devis ajouté : ${pv.company} · ${eur(q.amount)}`)
    s.addEvent({ date: TODAY, lotId: t.lotId, kind: 'travaux', label: `Devis ${pv.company} · ${eur(q.amount)} (${t.title})`, actor: 'Agence' })
    s.toast({ title: 'Devis enregistré' })
    onDone()
  }
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Select value={q.providerId} onChange={(e) => setQ({ ...q, providerId: e.target.value })} className="sm:col-span-2">
        <option value="">Prestataire…</option>
        {s.providers.map((p) => (
          <option key={p.id} value={p.id}>
            {p.company} · {p.trade}
          </option>
        ))}
      </Select>
      <Input type="number" placeholder="Montant TTC" value={q.amount || ''} onChange={(e) => setQ({ ...q, amount: +e.target.value })} suffix="€" />
      <Input placeholder="Délai (ex. 48 h)" value={q.delay} onChange={(e) => setQ({ ...q, delay: e.target.value })} />
      <button onClick={() => setQ({ ...q, file: q.file ? '' : 'devis_recu.pdf' })} className={cn('flex h-11 items-center justify-center gap-2 rounded-2xl border border-dashed text-[13px] font-semibold sm:col-span-2', q.file ? 'border-brand bg-frost/50 text-electric' : 'border-line-strong text-muted')}>
        <Paperclip size={14} /> {q.file || 'Joindre le PDF (démo)'}
      </button>
      <Button variant="brand" className="sm:col-span-2" disabled={!q.providerId || !q.amount} onClick={save}>
        Enregistrer le devis
      </Button>
    </div>
  )
}

function ComparePanel({ t, onAccept }: { t: Ticket; onAccept: () => void }) {
  const s = useStore()
  const { ownerApproval } = useIncidentCaps()
  const quotes = t.quotes ?? []
  const live = quotes.filter((x) => x.status !== 'refuse')
  const cheapest = live.length > 1 ? Math.min(...live.map((x) => x.amount)) : undefined
  const refuse = (i: number, sel: boolean) => s.updateTicket(t.id, { quotes: quotes.map((y, j) => (j === i ? { ...y, status: 'refuse' } : y)), ...(sel ? { chosen: quotes.findIndex((y, j) => j !== i && y.status !== 'refuse') >= 0 ? quotes.findIndex((y, j) => j !== i && y.status !== 'refuse') : undefined } : {}) }, `Devis refusé : ${quotes[i].supplier}`)
  // Deux devis ou plus : tableau comparatif, un devis par ligne
  if (quotes.length > 1)
    return (
      <div className="space-y-2" data-testid="quote-compare">
        <div className="overflow-hidden rounded-2xl border border-[#e6eaf2]">
          <div className="grid grid-cols-[minmax(0,1fr)_96px_110px_120px] gap-3 border-b border-[#e6eaf2] bg-[#f6f8fc] px-4 py-2.5 text-[12px] font-semibold text-[#6b7487]">
            <span>Artisan</span>
            <span className="text-right">Montant</span>
            <span>Délai</span>
            <span />
          </div>
          {quotes.map((x, i) => {
            const sel = i === t.chosen
            const off = x.status === 'refuse'
            return (
              <div key={i} className={cn('grid grid-cols-[minmax(0,1fr)_96px_110px_120px] items-center gap-3 border-b border-[#f1f3f8] px-4 py-3 last:border-0', off && 'opacity-50', sel && !off && 'bg-[#f3f7ff]')}>
                <span className="min-w-0">
                  <span className="block truncate text-[14px] font-semibold">{x.supplier}</span>
                  <span className="block truncate text-[12.5px] text-muted">
                    {x.lines?.length ? x.lines.map((l) => l.label).join(', ') : x.notes ?? (x.date ? `reçu le ${fmtDayMonth(x.date)}` : 'devis reçu')}
                    {x.source === 'portail' ? ' · via son lien' : ''}
                  </span>
                  {!off && x.status !== 'valide' && t.stage !== 'termine' && (
                    <span className="mt-1 flex gap-3 text-[12px] font-semibold">
                      {sel ? (
                        <button onClick={onAccept} className="text-brand">
                          Accepter
                        </button>
                      ) : (
                        <button onClick={() => s.updateTicket(t.id, { chosen: i }, `Devis retenu : ${x.supplier}`)} className="text-brand">
                          Retenir
                        </button>
                      )}
                      <button onClick={() => refuse(i, sel)} className="text-[#6b7487]">
                        Refuser
                      </button>
                    </span>
                  )}
                </span>
                <span className="num text-right text-[14px] font-bold">{eur(x.amount)}</span>
                <span className="text-[14px] text-body">{x.delay || '—'}</span>
                <span className="text-right">{off ? <Status tone="neutral">Refusé</Status> : x.status === 'valide' ? <Status tone="ok">Accepté</Status> : sel ? <Status tone="ok">Retenu</Status> : x.amount === cheapest ? <Status tone="brand">Le moins cher</Status> : <Status tone="neutral">Plus cher</Status>}</span>
              </div>
            )
          })}
        </div>
        <div className="text-[12px] text-[#6b7487]">{ownerApproval ? `Au-delà de ${eur(OWNER_THRESHOLD)}, l’accord du propriétaire est demandé dans son espace (seuil de démonstration, réglable par mandat).` : `Au-delà de ${eur(OWNER_THRESHOLD)}, vérifiez l’accord du propriétaire prévu au mandat. Validation en ligne par le propriétaire : offre Connecter.`}</div>
      </div>
    )
  return (
    <div className="space-y-2">
      {quotes.map((x, i) => {
        const sel = i === t.chosen
        return (
          <div key={i} className={cn('rounded-2xl border p-3.5', x.status === 'refuse' ? 'border-line opacity-50' : sel ? 'border-brand bg-frost/40' : 'border-line')}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 text-[14px] font-semibold">
                  {x.supplier}
                  {x.amount === cheapest && <Status tone="ok">Le moins cher</Status>}
                  {x.status === 'valide' && <Status tone="ok">Accepté</Status>}
                  {x.source === 'portail' && <Status tone="neutral">Via son lien</Status>}
                </div>
                <div className="text-[12px] text-muted">
                  {x.date ? `reçu le ${fmtDayMonth(x.date)}` : ''}
                  {x.delay ? ` · délai ${x.delay}` : ''}
                  {x.file ? ` · ${x.file}` : ''}
                </div>
              </div>
              <div className="num text-[17px] font-bold">{eur(x.amount, true)}</div>
            </div>
            {x.lines && (
              <div className="mt-2 rounded-xl bg-mist p-2.5 text-[12px]">
                {x.lines.map((l, k) => (
                  <div key={k} className="flex justify-between gap-3 py-0.5">
                    <span>
                      {l.label} <span className="text-faint">× {l.qty}</span>
                    </span>
                    <span className="num">{eur(l.qty * l.unit, true)} HT</span>
                  </div>
                ))}
              </div>
            )}
            {x.status !== 'refuse' && x.status !== 'valide' && t.stage !== 'termine' && (
              <div className="mt-2.5 flex gap-4 text-[13px] font-semibold">
                {sel ? (
                  <button onClick={onAccept} className="text-brand">
                    Accepter ce devis
                  </button>
                ) : (
                  <button onClick={() => s.updateTicket(t.id, { chosen: i }, `Devis retenu : ${x.supplier}`)} className="text-brand">
                    Retenir
                  </button>
                )}
                <button onClick={() => s.updateTicket(t.id, { quotes: quotes.map((y, j) => (j === i ? { ...y, status: 'refuse' } : y)), ...(sel ? { chosen: quotes.findIndex((y, j) => j !== i && y.status !== 'refuse') >= 0 ? quotes.findIndex((y, j) => j !== i && y.status !== 'refuse') : undefined } : {}) }, `Devis refusé : ${x.supplier}`)} className="text-muted">
                  Refuser
                </button>
              </div>
            )}
          </div>
        )
      })}
      <div className="text-[12px] text-faint">{ownerApproval ? `Au-delà de ${eur(OWNER_THRESHOLD)}, l’accord du propriétaire est demandé dans son espace (seuil de démonstration, réglable par mandat).` : `Au-delà de ${eur(OWNER_THRESHOLD)}, vérifiez l’accord du propriétaire prévu au mandat. Validation en ligne par le propriétaire : offre Connecter.`}</div>
    </div>
  )
}

function DonePanel({ t, onDone }: { t: Ticket; onDone: () => void }) {
  const s = useStore()
  const [r, setR] = useState(t.resolution ?? '')
  return (
    <div className="space-y-3">
      <Input value={r} onChange={(e) => setR(e.target.value)} placeholder="Ce qui a été fait (facultatif) · ex. joint remplacé" />
      <Button variant="brand" className="w-full" icon={<Check size={15} />} onClick={() => (s.setTicketStage(t.id, 'resolu', { resolution: r.trim() || undefined }, `Intervention terminée${r.trim() ? ` : ${r.trim()}` : ''}`), s.toast({ title: 'Intervention terminée', description: 'Locataire et propriétaire prévenus' }), onDone())}>
        Confirmer la fin de l’intervention
      </Button>
    </div>
  )
}

function ClosePanel({ t, onDone }: { t: Ticket; onDone: () => void }) {
  const s = useStore()
  const q = chosenQuote(t)
  const [amount, setAmount] = useState(t.artisanReport?.invoice?.amount ?? q?.amount ?? 0)
  const [payer, setPayer] = useState<keyof typeof PAYER>('proprietaire')
  const close = () => {
    const lot = s.lots.find((l) => l.id === t.lotId)!
    const pv = s.providers.find((p) => p.id === (t.intervention?.providerId ?? q?.providerId))
    const file = t.artisanReport?.invoice?.file ?? `facture_${(pv?.company ?? 'prestataire').toLowerCase().replace(/[^a-z0-9]+/g, '_')}.pdf`
    s.addExpense({ lotId: t.lotId, ownerId: lot.ownerId, label: t.title, supplier: pv?.company ?? q?.supplier ?? 'Prestataire', amount, date: TODAY, nature: payer, ticketId: t.id })
    s.setTicketStage(t.id, 'termine', { cost: amount, invoice: { amount, date: TODAY, file, providerId: pv?.id, payer }, files: [...(t.files ?? []), { name: file, kind: 'facture', date: TODAY }] }, `Clôturé · facture ${eur(amount)} (${PAYER[payer].toLowerCase()})`)
    s.addEvent({ date: TODAY, lotId: t.lotId, kind: 'travaux', label: `${t.title} · clôturé (${eur(amount)})`, actor: 'Agence' })
    s.toast({ title: 'Incident clôturé', description: 'Facture enregistrée en comptabilité, historique du bien à jour' })
    onDone()
  }
  const checks = [
    { ok: phaseOf(t) >= 3 || t.stage === 'resolu', label: 'Intervention terminée' },
    { ok: !!t.artisanReport, label: 'Compte rendu de l’artisan reçu' },
    { ok: !!t.artisanReport?.invoice || amount > 0, label: 'Facture reçue et montant saisi' },
    { ok: true, label: `Qui paie : ${PAYER[payer].toLowerCase()}` },
  ]
  return (
    <div className="space-y-3">
      <div className="rounded-2xl bg-mist p-3.5" data-testid="close-checklist">
        <div className="mb-2 text-[13px] font-bold">Avant de clôturer</div>
        {checks.map((c) => (
          <div key={c.label} className="flex items-center gap-2 py-0.5 text-[13px]">
            <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-full', c.ok ? 'bg-ok text-white' : 'bg-white text-faint ring-1 ring-line')}>{c.ok && <Check size={11} strokeWidth={3} />}</span>
            <span className={c.ok ? 'text-body' : 'text-muted'}>{c.label}</span>
          </div>
        ))}
        <div className="mt-1.5 text-[12px] text-faint">Indicatif : la clôture reste possible, comme aujourd’hui.</div>
      </div>
      {t.artisanReport?.invoice && <div className="rounded-xl bg-ok-bg px-3 py-2 text-[13px] text-ok">Facture de l’artisan reçue : {t.artisanReport.invoice.file}</div>}
      <Input type="number" value={amount || ''} onChange={(e) => setAmount(+e.target.value)} suffix="€" placeholder="Montant TTC de la facture" />
      {q && amount > 0 && Math.abs(amount - q.amount) > 0.01 && <div className="text-[12px] text-warn">Écart avec le devis : {eur(amount - q.amount)}</div>}
      <div className="grid grid-cols-3 gap-2">
        {(['proprietaire', 'recuperable', 'agence'] as const).map((k) => (
          <button key={k} onClick={() => setPayer(k)} className={cn('rounded-xl border px-2 py-2.5 text-[13px] font-semibold', payer === k ? 'border-brand bg-frost text-electric' : 'border-line')}>
            {PAYER[k]}
          </button>
        ))}
      </div>
      <Button variant="brand" className="w-full" icon={<Check size={15} />} disabled={!amount} onClick={close}>
        Enregistrer la facture et clôturer
      </Button>
    </div>
  )
}

function LinksPanel({ t, onSend, onOpen }: { t: Ticket; onSend: () => void; onOpen: (token: string) => void }) {
  const s = useStore()
  const links = s.artisanLinks.filter((l) => l.ticketId === t.id)
  return (
    <div className="space-y-2">
      {links.length === 0 && <div className="text-[13px] text-muted">Aucun artisan sollicité pour l’instant.</div>}
      {links.map((l) => {
        const pv = s.providers.find((p) => p.id === l.providerId)
        return (
          <div key={l.token} className={cn('flex flex-wrap items-center gap-3 rounded-2xl border border-line p-3', l.status !== 'actif' && 'opacity-50')}>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-semibold">{pv?.company}</span>
              <span className="block text-[12px] text-muted">
                Envoyé le {fmtDayMonth(l.createdAt)} · {l.status !== 'actif' ? 'désactivé' : l.openedAt ? 'ouvert par l’artisan' : 'pas encore ouvert'}
              </span>
            </span>
            {l.status === 'actif' && (
              <>
                <button onClick={() => onOpen(l.token)} className="text-[13px] font-semibold text-brand">
                  Voir son portail
                </button>
                <button onClick={() => s.revokeArtisanLink(l.token)} className="text-[13px] font-semibold text-muted">
                  Désactiver
                </button>
              </>
            )}
          </div>
        )
      })}
      {t.stage !== 'termine' && (
        <button onClick={onSend} className="flex items-center gap-1.5 text-[13px] font-semibold text-brand">
          <Send size={13} /> Solliciter un artisan
        </button>
      )}
    </div>
  )
}

function Mini({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-2xl border border-line px-4 py-3">
      <div className="text-[12px] text-muted">{label}</div>
      <div className="num mt-0.5 text-[15px] font-bold">{value}</div>
      <div className="truncate text-[12px] text-faint">{sub}</div>
    </div>
  )
}

function useT(t: Ticket) {
  const s = useStore()
  const lot = s.lots.find((l) => l.id === t.lotId)!
  const building = s.buildings.find((b) => b.id === lot.buildingId)!
  const tenant = s.tenants.find((x) => x.id === lot.tenantId)
  const owner = s.owners.find((o) => o.id === lot.ownerId)
  const provider = s.providers.find((p) => p.id === (t.intervention?.providerId ?? chosenQuote(t)?.providerId))
  const me = s.team.find((m) => m.id === s.meId)
  return { s, lot, building, tenant, owner, provider, me }
}

function InterventionTab({ t }: { t: Ticket }) {
  const { s, lot, building, tenant, me } = useT(t)
  const q = chosenQuote(t)
  const iv0 = t.intervention
  const [f, setF] = useState({
    providerId: iv0?.providerId ?? q?.providerId ?? '',
    technician: iv0?.technician ?? '',
    date: iv0?.date ?? addDays(TODAY, 1),
    time: iv0?.time ?? '09:00',
    onSite: iv0?.onSite ?? (tenant ? `${tenant.firstName} ${tenant.lastName} (locataire)` : ''),
    instructions: iv0?.instructions ?? '',
    shareAccess: iv0?.shareAccess ?? false,
  })
  const [pdf, setPdf] = useState(false)
  const pv = s.providers.find((p) => p.id === f.providerId)
  useEffect(() => {
    if (pv && !f.technician) setF((x) => ({ ...x, technician: pv.contact }))
  }, [pv]) // eslint-disable-line react-hooks/exhaustive-deps
  const scheduled = t.stage === 'programme' || t.stage === 'en_cours'
  const preview: Ticket = { ...t, intervention: { ...f, postponed: iv0?.postponed } }
  const data = { t: preview, lot, building, tenant, provider: pv, agencyName: s.agency.name || AGENCY.name, agencyPhone: s.agency.phone, manager: me?.name }
  const program = () => {
    const postponed = scheduled && iv0 && (iv0.date !== f.date || iv0.time !== f.time) ? (iv0.postponed ?? 0) + 1 : iv0?.postponed
    const when = `${fmtDate(f.date, 'long')} à ${f.time.replace(':', ' h ')}`
    s.setTicketStage(t.id, 'programme', { intervention: { ...f, postponed } }, postponed && postponed !== iv0?.postponed ? `Intervention reportée au ${when}` : `Intervention programmée · ${pv?.company} · ${when}${f.shareAccess ? ' · code d’accès transmis' : ''}`)
    s.addEvent({ date: TODAY, lotId: t.lotId, kind: 'travaux', label: `Intervention ${pv?.company} programmée le ${fmtDate(f.date)} (${t.title})`, actor: me?.name ?? 'Agence' })
    s.toast({ title: postponed && postponed !== iv0?.postponed ? 'Intervention reportée' : 'Intervention programmée', description: 'Locataire et propriétaire prévenus dans leur application' })
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(interventionText(data))
      s.toast({ title: 'Informations copiées', description: 'Prêtes à coller dans un e-mail ou un SMS au prestataire' })
    } catch {
      s.toast({ title: 'Copie impossible dans ce navigateur', description: 'Utilisez la fiche PDF', tone: 'warning' })
    }
  }
  return (
    <div className="space-y-5">
      <HtmlPrintPreview html={interventionHtml(data)} name={`fiche-intervention-${t.id}.html`} title="Fiche d’intervention · aperçu" sub="Format A4 · à transmettre uniquement au prestataire mandaté" open={pdf} onClose={() => setPdf(false)} />
      {scheduled && iv0 && (
        <div className="flex items-center gap-3 rounded-2xl bg-frost/60 px-4 py-3 text-[14px] text-electric">
          <CalendarClock size={17} />
          <span className="flex-1">
            Programmée le <b>{fmtDate(iv0.date, 'long')}</b> à {iv0.time.replace(':', ' h ')}
            {iv0.postponed ? ` · reportée ${iv0.postponed} fois` : ''}
          </span>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1.5 sm:col-span-2">
          <span className="text-[13px] font-semibold text-body">Entreprise</span>
          <Select value={f.providerId} onChange={(e) => setF({ ...f, providerId: e.target.value, technician: '' })}>
            <option value="">Choisir…</option>
            {s.providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.company} · {p.trade}
              </option>
            ))}
          </Select>
        </label>
        <label className="space-y-1.5">
          <span className="text-[13px] font-semibold text-body">Technicien</span>
          <Input value={f.technician} onChange={(e) => setF({ ...f, technician: e.target.value })} />
        </label>
        <label className="space-y-1.5">
          <span className="text-[13px] font-semibold text-body">Contact sur place</span>
          <Input value={f.onSite} onChange={(e) => setF({ ...f, onSite: e.target.value })} />
        </label>
        <label className="space-y-1.5">
          <span className="text-[13px] font-semibold text-body">Date</span>
          <Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        </label>
        <label className="space-y-1.5">
          <span className="text-[13px] font-semibold text-body">Heure</span>
          <Input type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} />
        </label>
        <label className="space-y-1.5 sm:col-span-2">
          <span className="text-[13px] font-semibold text-body">Consignes</span>
          <Textarea value={f.instructions} onChange={(e) => setF({ ...f, instructions: e.target.value })} placeholder="Ex. couper l’arrivée d’eau avant intervention, protéger le parquet" className="min-h-[64px] text-[14px]" />
        </label>
      </div>
      {building.access?.digicode && (
        <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-line p-4">
          <input type="checkbox" checked={f.shareAccess} onChange={(e) => setF({ ...f, shareAccess: e.target.checked })} className="mt-1 accent-[#1f6bff]" />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5 text-[14px] font-semibold">
              <KeyRound size={14} /> Transmettre le code d’accès à ce prestataire
            </span>
            <span className="block text-[13px] text-muted">{f.shareAccess ? `Code ${building.access.digicode} · ${building.access.notes ?? ''}` : 'Masqué par défaut : jamais visible des locataires, propriétaires ou prestataires non autorisés.'}</span>
          </span>
        </label>
      )}

      <div className="rounded-2xl border border-line bg-mist/40 p-4">
        <div className="mb-2 text-[12px] font-semibold tracking-[0.08em] text-muted uppercase">Fiche préremplie</div>
        <pre className="text-[13px] leading-relaxed whitespace-pre-wrap text-body" style={{ fontFamily: 'inherit' }}>
          {interventionText(data)}
        </pre>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" icon={<ClipboardCopy size={14} />} onClick={copy}>
            Copier les informations utiles
          </Button>
          <Button size="sm" icon={<Printer size={14} />} onClick={() => setPdf(true)}>
            Générer une fiche d’intervention PDF
          </Button>
        </div>
      </div>

      {t.stage !== 'termine' && t.stage !== 'resolu' && (
        <Button variant="brand" className="w-full" icon={<CalendarClock size={15} />} disabled={!f.providerId || !f.date} onClick={program}>
          {scheduled ? 'Enregistrer le nouveau créneau' : 'Programmer l’intervention et prévenir'}
        </Button>
      )}
    </div>
  )
}

function docsOf(t: Ticket) {
  const files = [...(t.files ?? [])]
  for (const q of t.quotes ?? []) if (q.file && !files.some((f) => f.name === q.file)) files.push({ name: q.file, kind: 'devis', date: q.date ?? t.reported })
  if (t.invoice?.file && !files.some((f) => f.name === t.invoice!.file)) files.push({ name: t.invoice.file, kind: 'facture', date: t.invoice.date })
  for (let i = 0; i < (t.photos ?? 0); i++) if (files.filter((f) => f.kind === 'photo').length < (t.photos ?? 0)) files.push({ name: `photo_locataire_${i + 1}.jpg`, kind: 'photo', date: t.reported })
  return files
}

function Documents({ t }: { t: Ticket }) {
  const update = useStore((s) => s.updateTicket)
  const [kind, setKind] = useState<'devis' | 'facture' | 'autre'>('autre')
  const files = docsOf(t)
  const KIND = { photo: 'Photo', devis: 'Devis', facture: 'Facture', autre: 'Autre' } as const
  return (
    <div className="space-y-4">
      {!files.length && <div className="rounded-2xl border border-dashed border-line-strong px-4 py-6 text-center text-[14px] text-muted">Aucun document.</div>}
      <div className="space-y-2">
        {files.map((f, i) => (
          <div key={i} className="flex items-center gap-3 rounded-2xl border border-line px-4 py-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-frost text-electric">{f.kind === 'photo' ? <Image size={16} /> : <FileText size={16} />}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-medium">{f.name}</span>
              <span className="text-[12px] text-faint">{fmtDate(f.date)}</span>
            </span>
            <Status tone={f.kind === 'facture' ? 'ok' : f.kind === 'devis' ? 'brand' : 'neutral'}>{KIND[f.kind]}</Status>
            {t.files?.some((x) => x.name === f.name) && f.kind === 'autre' && (
              <button onClick={() => update(t.id, { files: t.files!.filter((x) => x.name !== f.name) })} className="text-faint hover:text-crit">
                <X size={15} />
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2 rounded-2xl border border-dashed border-line-strong p-3">
        <Select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className="w-[130px]">
          <option value="devis">Devis</option>
          <option value="facture">Facture</option>
          <option value="autre">Autre</option>
        </Select>
        <Button size="sm" icon={<Paperclip size={14} />} onClick={() => update(t.id, { files: [...(t.files ?? []), { name: `${kind}_${(t.files?.length ?? 0) + 1}.pdf`, kind, date: TODAY }] }, `Document ajouté (${KIND[kind].toLowerCase()})`)}>
          Ajouter un document (démo)
        </Button>
      </div>
    </div>
  )
}

function Historique({ t }: { t: Ticket }) {
  return (
    <div className="relative space-y-4 pl-5">
      <span className="absolute top-1 bottom-1 left-[5px] w-px bg-line" />
      {[...t.log].reverse().map((l, i) => (
        <div key={i} className="relative">
          <span className={cn('absolute top-1.5 -left-5 h-[11px] w-[11px] rounded-full border-2 border-white', l.label.startsWith('Décision') ? 'bg-warn' : l.label.startsWith('Commentaire') ? 'bg-line-strong' : 'bg-brand')} />
          <div className="text-[14px]">{l.label}</div>
          <div className="text-[13px] text-faint">{fmtDate(l.date)}</div>
        </div>
      ))}
    </div>
  )
}

// ── Fiches prestataires réutilisables ─────────────────────────────
function ProvidersView() {
  const s = useStore()
  const [open, setOpen] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [nw, setNw] = useState({ company: '', trade: 'Plomberie', contact: '', phone: '', email: '' })
  const stats = (id: string) => {
    const ts = s.tickets.filter((t) => t.intervention?.providerId === id || t.quotes?.some((q) => q.providerId === id))
    const done = ts.filter((t) => t.stage === 'termine' && (t.intervention?.providerId === id || t.invoice?.providerId === id))
    const invoiced = done.reduce((a, t) => a + (t.invoice?.amount ?? 0), 0)
    const last = ts.map((t) => t.intervention?.date ?? t.reported).sort().pop()
    return { ts, done, invoiced, last }
  }
  const pv = s.providers.find((p) => p.id === open)
  const st = pv ? stats(pv.id) : null
  const place = (lotId: string) => {
    const l = s.lots.find((x) => x.id === lotId)
    return l ? `${s.buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}` : ''
  }
  return (
    <div className="mt-6">
      <div className="card overflow-hidden">
        <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1.3fr)_90px_110px_80px] gap-4 border-b border-[#eef1f6] px-5 py-3 text-[12px] font-semibold text-[#6b7487]">
          <span>Prestataire</span>
          <span>Contact</span>
          <span className="text-right">Dossiers</span>
          <span className="text-right">Facturé</span>
          <span />
        </div>
        {s.providers.map((p) => {
          const x = stats(p.id)
          return (
            <button key={p.id} onClick={() => setOpen(p.id)} className="grid w-full grid-cols-[minmax(0,1.5fr)_minmax(0,1.3fr)_90px_110px_80px] items-center gap-4 border-b border-[#f1f3f8] px-5 py-3 text-left last:border-0 hover:bg-mist/50">
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-semibold">{p.company}</span>
                <span className="block text-[12.5px] text-muted">{p.trade}</span>
              </span>
              <span className="truncate text-[14px] text-body">
                {p.contact} · {p.phone}
              </span>
              <span className="num text-right text-[14px] font-bold">{x.ts.length}</span>
              <span className="num text-right text-[14px] font-bold">{eur(x.invoiced)}</span>
              <span className="text-right text-[13px] font-semibold text-brand">Fiche</span>
            </button>
          )
        })}
      </div>
      <button onClick={() => setAdding(true)} className="mt-3 text-[13px] font-semibold text-brand">
        + Nouveau prestataire
      </button>
      <Sheet open={!!pv} onClose={() => setOpen(null)} width={520} title={pv?.company} subtitle={pv ? `${pv.trade} · fiche prestataire` : undefined}>
        {pv && st && (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2">
              {(['contact', 'phone', 'email'] as const).map((k) => (
                <label key={k} className={cn('space-y-1', k === 'email' && 'sm:col-span-2')}>
                  <span className="text-[12px] font-semibold text-body">{{ contact: 'Contact', phone: 'Téléphone', email: 'E-mail' }[k]}</span>
                  <Input value={pv[k]} onChange={(e) => s.updateProvider(pv.id, { [k]: e.target.value })} />
                </label>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-3">
              <Mini label="Dossiers" value={String(st.ts.length)} sub="devis ou interventions" />
              <Mini label="Terminés" value={String(st.done.length)} sub="interventions clôturées" />
              <Mini label="Facturé" value={eur(st.invoiced)} sub="total des factures" />
            </div>
            <div>
              <div className="mb-2 text-[13px] font-semibold">Interventions et devis</div>
              <div className="space-y-2">
                {st.ts.length === 0 && <div className="text-[13px] text-muted">Aucun dossier pour l’instant.</div>}
                {st.ts.map((t) => {
                  const q = t.quotes?.find((x) => x.providerId === pv.id)
                  return (
                    <a key={t.id} href={`#/interventions?id=${t.id}`} onClick={() => setOpen(null)} className="block rounded-2xl border border-line px-4 py-3 hover:border-line-strong">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[14px] font-semibold">{t.title}</span>
                        <span className="text-[12px] text-muted">{TICKET_STAGE[t.stage].agency}</span>
                      </div>
                      <div className="text-[13px] text-muted">
                        {place(t.lotId)} · {fmtDate(t.intervention?.date ?? t.reported)}
                        {q ? ` · devis ${eur(q.amount)}` : ''}
                        {t.invoice?.providerId === pv.id ? ` · facture ${eur(t.invoice.amount)}` : ''}
                      </div>
                    </a>
                  )
                })}
              </div>
            </div>
          </div>
        )}
      </Sheet>
      <Sheet open={adding} onClose={() => setAdding(false)} width={480} title="Nouveau prestataire">
        <div className="space-y-3">
          <Input placeholder="Entreprise" value={nw.company} onChange={(e) => setNw({ ...nw, company: e.target.value })} />
          <Select value={nw.trade} onChange={(e) => setNw({ ...nw, trade: e.target.value })}>
            {['Plomberie', 'Chauffage', 'Climatisation', 'Électricité', 'Serrurerie', 'Menuiserie', 'Électroménager', 'Autre'].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
          <Input placeholder="Contact" value={nw.contact} onChange={(e) => setNw({ ...nw, contact: e.target.value })} />
          <Input placeholder="Téléphone" value={nw.phone} onChange={(e) => setNw({ ...nw, phone: e.target.value })} />
          <Input placeholder="E-mail" value={nw.email} onChange={(e) => setNw({ ...nw, email: e.target.value })} />
          <Button variant="brand" className="w-full" disabled={nw.company.trim().length < 2} onClick={() => (s.addProvider({ ...nw, company: nw.company.trim() }), setAdding(false), setNw({ company: '', trade: 'Plomberie', contact: '', phone: '', email: '' }), s.toast({ title: 'Prestataire ajouté' }))}>
            Enregistrer
          </Button>
        </div>
      </Sheet>
    </div>
  )
}

// ── Géré par l'assurance : l'agence suit seulement ───────────────
function ByInsurerPanel({ t, onDone }: { t: Ticket; onDone: () => void }) {
  const s = useStore()
  const [holder, setHolder] = useState<InsuranceClaim['holder']>('locataire')
  const [insurer, setInsurer] = useState('')
  const [claim, setClaim] = useState('')
  const [tell, setTell] = useState(true)
  const msg = `Bonjour, ce sinistre est géré par ${holder === 'locataire' ? 'votre assurance' : holder === 'proprietaire' ? 'l’assurance du propriétaire' : 'l’assurance de l’immeuble'}. Nous suivons le dossier. Quand le problème est réglé, touchez « Le problème est résolu » dans le suivi de votre demande.`
  return (
    <div className="space-y-3" data-testid="by-insurer">
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-line px-3 py-2.5 text-[13px] text-muted">
          <b className="block text-ink">L’agence gère</b>
          Parcours habituel : artisan, devis, intervention. Rien de plus à faire.
        </div>
        <div className="rounded-xl border-2 border-[#7c3aed] bg-[#faf8ff] px-3 py-2.5 text-[13px] text-muted">
          <b className="block text-[#7c3aed]">L’assurance gère</b>
          Vous suivez seulement. Le locataire indique quand c’est résolu.
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {(['locataire', 'proprietaire', 'immeuble'] as const).map((k) => (
          <button key={k} onClick={() => setHolder(k)} className={cn('rounded-xl border px-2 py-2.5 text-[13px] font-semibold', holder === k ? 'border-[#7c3aed] bg-[#f3efff] text-[#7c3aed]' : 'border-line')}>
            {HOLDER_LABEL[k]}
          </button>
        ))}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Input value={insurer} onChange={(e) => setInsurer(e.target.value)} placeholder="Assureur (facultatif)" />
        <Input value={claim} onChange={(e) => setClaim(e.target.value)} placeholder="N° de sinistre (facultatif)" />
      </div>
      <label className="flex items-start gap-2.5 rounded-xl bg-mist px-3 py-2.5 text-[13px]">
        <input type="checkbox" checked={tell} onChange={(e) => setTell(e.target.checked)} className="mt-0.5" />
        <span>
          <b>Prévenir le locataire</b>
          <span className="mt-0.5 block text-muted">{msg}</span>
        </span>
      </label>
      <Button className="w-full" variant="brand" icon={<ShieldCheck size={15} />} data-testid="by-insurer-confirm" onClick={() => (s.followByInsurer(t.id, { holder, insurer: insurer.trim() || undefined, claimNumber: claim.trim() || undefined, message: tell ? msg : undefined }), s.toast({ title: 'Géré par l’assurance', description: 'Vous suivez la résolution ; vous serez prévenu à la clôture' }), onDone())}>
        Passer en suivi : l’assurance gère
      </Button>
    </div>
  )
}

const FOLLOW_DOCS = [
  { kind: 'facture', label: 'Facture des travaux' },
  { kind: 'rapport', label: 'Rapport d’expertise' },
  { kind: 'indemnisation', label: 'Courrier d’indemnisation' },
  { kind: 'autre', label: 'Autre justificatif' },
] as const

function FollowClosePanel({ t, onDone }: { t: Ticket; onDone: () => void }) {
  const s = useStore()
  const f = t.insurerFollow!
  const closed = t.stage === 'termine'
  const [summary, setSummary] = useState('')
  const [claim, setClaim] = useState(f.claimNumber ?? '')
  const [docs, setDocs] = useState<(typeof FOLLOW_DOCS)[number]['kind'][]>([])
  const [charge, setCharge] = useState(false)
  const [amount, setAmount] = useState(0)
  const [supplier, setSupplier] = useState('')
  const [payer, setPayer] = useState<keyof typeof PAYER>('proprietaire')
  const slug = (x: string) => x.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
  const save = () => {
    const list = docs.map((k) => ({ name: `${slug(FOLLOW_DOCS.find((d) => d.kind === k)!.label)}_${t.id}.pdf`, kind: k, date: TODAY }))
    s.closeFollow(t.id, { summary: summary.trim() || undefined, claimNumber: claim.trim() || undefined, docs: list, expense: charge && amount > 0 ? { amount, payer, supplier: supplier.trim() || f.insurer || 'Prestataire' } : undefined })
    s.toast({ title: closed ? 'Dossier complété' : 'Incident clôturé', description: charge && amount > 0 ? 'Dépense enregistrée en comptabilité' : 'Justificatifs rangés dans les documents de l’incident' })
    onDone()
  }
  return (
    <div className="space-y-3" data-testid="follow-close">
      {!closed && <Input value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Résumé (facultatif) · ex. réparé par l’entreprise de l’assureur le 20/10" />}
      <Input value={claim} onChange={(e) => setClaim(e.target.value)} placeholder="N° de sinistre (facultatif)" />
      <div>
        <div className="mb-1.5 text-[13px] font-semibold">Justificatifs reçus</div>
        <div className="flex flex-wrap gap-2">
          {FOLLOW_DOCS.map((d) => (
            <button key={d.kind} onClick={() => setDocs(docs.includes(d.kind) ? docs.filter((x) => x !== d.kind) : [...docs, d.kind])} className={cn('flex h-9 items-center gap-1.5 rounded-xl border px-3 text-[13px] font-semibold', docs.includes(d.kind) ? 'border-brand bg-frost text-electric' : 'border-line')}>
              {docs.includes(d.kind) ? <Check size={13} /> : <Paperclip size={13} />} {d.label}
            </button>
          ))}
        </div>
        <div className="mt-1 text-[12px] text-faint">Dépôt du fichier simulé dans la maquette.</div>
      </div>
      <label className="flex items-center gap-2.5 text-[13px] font-semibold">
        <input type="checkbox" checked={charge} onChange={(e) => setCharge(e.target.checked)} data-testid="follow-charge" /> Une somme reste à payer (franchise, travaux non couverts…)
      </label>
      {charge && (
        <div className="space-y-2 rounded-xl bg-mist p-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <Input type="number" value={amount || ''} onChange={(e) => setAmount(+e.target.value)} suffix="€" placeholder="Montant TTC" />
            <Input value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="Fournisseur ou assureur" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(['proprietaire', 'recuperable', 'agence'] as const).map((k) => (
              <button key={k} onClick={() => setPayer(k)} className={cn('rounded-xl border bg-white px-2 py-2 text-[13px] font-semibold', payer === k ? 'border-brand text-electric' : 'border-line')}>
                {PAYER[k]}
              </button>
            ))}
          </div>
        </div>
      )}
      <Button variant="brand" className="w-full" icon={<Check size={15} />} disabled={closed && !docs.length && !(charge && amount > 0) && claim === (f.claimNumber ?? '')} onClick={save} data-testid="follow-close-confirm">
        {closed ? 'Ajouter au dossier' : 'Clôturer l’incident'}
      </Button>
    </div>
  )
}

function FollowCard({ t, f, onComplete }: { t: Ticket; f: InsurerFollow; onComplete: () => void }) {
  const closed = t.stage === 'termine'
  return (
    <div className="rounded-2xl border border-[#7c3aed]/25 bg-[#faf8ff] p-4" data-testid="follow-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-[14px] font-bold">
          <ShieldCheck size={16} className="text-[#7c3aed]" /> Géré par l’assurance
        </span>
        <span className={cn('rounded-full px-2.5 py-0.5 text-[12px] font-semibold', closed ? 'bg-ok-bg text-ok' : 'bg-[#f3efff] text-[#7c3aed]')}>{closed ? (f.closedBy === 'locataire' ? 'Résolu, confirmé par le locataire' : 'Clôturé par l’agence') : 'Suivi en cours'}</span>
      </div>
      <div className="mt-2 grid gap-1 text-[13px] text-body sm:grid-cols-2">
        <span>{HOLDER_LABEL[f.holder]}{f.insurer ? ` · ${f.insurer}` : ''}</span>
        <span>{f.claimNumber ? `N° de sinistre ${f.claimNumber}` : 'N° de sinistre non renseigné'}</span>
        <span>Suivi depuis le {fmtDayMonth(f.since)}</span>
        {f.closedAt && <span>Clôturé le {fmtDayMonth(f.closedAt)}</span>}
        {f.summary && <span className="sm:col-span-2">« {f.summary} »</span>}
        {(f.docs?.length ?? 0) > 0 && <span className="sm:col-span-2">Justificatifs : {f.docs!.map((d) => FOLLOW_DOCS.find((x) => x.kind === d.kind)?.label ?? d.name).join(', ')}</span>}
      </div>
      {closed && (
        <button onClick={onComplete} className="mt-3 text-[13px] font-semibold text-[#7c3aed]" data-testid="follow-complete">
          Ajouter la facture ou des justificatifs
        </button>
      )}
    </div>
  )
}

// ── Assurance : déclaration et suivi du sinistre ─────────────────
function InsurePanel({ t, onDone }: { t: Ticket; onDone: () => void }) {
  const s = useStore()
  const nav = useNavigate()
  const [insurerId, setInsurer] = useState(insurers[0].id)
  const [holder, setHolder] = useState<InsuranceClaim['holder']>('locataire')
  const [policy, setPolicy] = useState('')
  const [token, setToken] = useState<string | null>(null)
  if (token)
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-[14px] font-semibold text-ok">
          <Check size={16} /> Dossier transmis à {insurers.find((i) => i.id === insurerId)?.name} (e-mail simulé)
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" icon={<ExternalLink size={14} />} onClick={() => nav(`/assurance/${token}`)}>
            Voir ce que voit l’assureur
          </Button>
          <Button size="sm" variant="brand" onClick={onDone}>
            Terminé
          </Button>
        </div>
      </div>
    )
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        {(
          [
            ['locataire', 'Assurance du locataire'],
            ['proprietaire', 'Assurance du propriétaire'],
            ['immeuble', 'Assurance de l’immeuble'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} onClick={() => setHolder(k)} className={cn('rounded-xl border px-2 py-2.5 text-[13px] font-semibold', holder === k ? 'border-[#7c3aed] bg-[#f3efff] text-[#7c3aed]' : 'border-line')}>
            {l}
          </button>
        ))}
      </div>
      <Select value={insurerId} onChange={(e) => setInsurer(e.target.value)}>
        {insurers.map((i) => (
          <option key={i.id} value={i.id}>
            {i.name} · {i.service}
          </option>
        ))}
      </Select>
      <Input value={policy} onChange={(e) => setPolicy(e.target.value)} placeholder="N° de contrat (facultatif)" />
      <div className="rounded-xl bg-mist px-3 py-2 text-[12px] text-muted">L’assureur reçoit un lien sécurisé : descriptif, photos, devis, disponibilités de l’occupant. Il ouvre le sinistre, missionne un expert, transmet son estimation et sa décision : tout revient ici.</div>
      <Button className="w-full" variant="brand" icon={<ShieldCheck size={15} />} onClick={() => setToken(s.declareInsurance(t.id, insurerId, holder, policy.trim() || undefined))}>
        Transmettre le dossier à l’assureur
      </Button>
    </div>
  )
}

function ClaimCard({ t, onOpen }: { t: Ticket; onOpen: () => void }) {
  const s = useStore()
  const c = t.insurance!
  const ins = insurers.find((i) => i.id === c.insurerId)!
  const st = CLAIM_STATUS[c.status]
  const useEstimate = () => {
    const quotes: Quote[] = [...(t.quotes ?? []), { supplier: `${ins.name} (estimation)`, amount: c.estimate!.amount, delay: '', file: c.estimate!.file, lines: c.estimate!.lines, date: TODAY, status: 'recu', source: 'agence' }]
    s.setTicketStage(t.id, t.stage === 'pris' ? 'devis' : t.stage, { quotes, chosen: t.chosen ?? quotes.length - 1 }, `Estimation de l’assureur reprise comme devis : ${eur(c.estimate!.amount)}`)
    s.toast({ title: 'Estimation ajoutée aux devis' })
  }
  return (
    <div className="rounded-2xl border border-[#7c3aed]/25 bg-[#faf8ff] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-[14px] font-bold">
          <ShieldCheck size={16} className="text-[#7c3aed]" /> Assurance · {ins.name}
        </span>
        <span className={cn('rounded-full px-2.5 py-0.5 text-[12px] font-semibold', st.tone === 'ok' ? 'bg-ok-bg text-ok' : st.tone === 'crit' ? 'bg-crit-bg text-crit' : st.tone === 'warn' ? 'bg-warn-bg text-warn' : 'bg-[#f3efff] text-[#7c3aed]')}>{st.label}</span>
      </div>
      <div className="mt-2 grid gap-1 text-[13px] text-body sm:grid-cols-2">
        <span>{c.claimNumber ? `N° de sinistre ${c.claimNumber}` : 'Numéro de sinistre en attente'}</span>
        <span>{c.openedAt ? `Dossier consulté le ${fmtDayMonth(c.openedAt)}` : 'Pas encore consulté'}</span>
        {c.expert && <span>Expertise : {c.expert.name}, {fmtDayMonth(c.expert.date)} à {c.expert.time.replace(':', ' h ')}</span>}
        {c.estimate && <span>Estimation : {eur(c.estimate.amount, true)}</span>}
        {c.decision && <span>{c.decision.accepted ? `Accepté${c.decision.franchise ? ` · franchise ${eur(c.decision.franchise)}` : ''}` : `Refusé : ${c.decision.reason}`}</span>}
        {c.indemnity && <span>Indemnité : {eur(c.indemnity.amount, true)} ({c.indemnity.payee === 'artisan' ? 'à l’artisan' : c.indemnity.payee === 'proprietaire' ? 'au propriétaire' : 'à l’assuré'})</span>}
      </div>
      <div className="mt-3 flex flex-wrap gap-3 text-[13px] font-semibold">
        <button onClick={onOpen} className="text-[#7c3aed]">
          Voir le dossier côté assureur
        </button>
        {c.estimate && !(t.quotes ?? []).some((q) => q.supplier.startsWith(ins.name)) && (
          <button onClick={useEstimate} className="text-[#7c3aed]">
            Utiliser l’estimation comme devis
          </button>
        )}
        {!c.decision && (
          <button onClick={() => (s.postIncidentMessage(t.id, 'agence', 'assurance', 'Bonjour, pouvez-vous nous indiquer où en est l’instruction de ce sinistre ? Merci.'), s.toast({ title: 'Assureur relancé' }))} className="text-muted">
            Relancer l’assureur
          </button>
        )}
      </div>
    </div>
  )
}
