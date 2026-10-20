import { motion } from 'motion/react'
import { ArrowRight, Bell, CalendarClock, Check, ClipboardCopy, FileText, Image, KeyRound, Lightbulb, Paperclip, Plus, Printer, Smartphone, User, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { STAGE_ORDER, TICKET_STAGE, type Quote, type Ticket, type TicketStage } from '../data/extra'
import { AGENCY, TODAY, addDays } from '../data/seed'
import { eur, fmtDate, fmtDayMonth } from '../lib/format'
import { OWNER_THRESHOLD, chosenQuote, interventionHtml, interventionText, nextAction, suggestions, type Actor } from '../lib/incidents'
import { useCan, useStore } from '../store/store'
import { TaskDialog } from './Pilotage'
import { HtmlPrintPreview } from '../ui/LeasePrint'
import { Button, Input, Pills, Select, Sheet, Status, Textarea, cn } from '../ui/kit'
import { ActivityTabs, Page } from '../ui/Shell'

const PAYER = { proprietaire: 'Propriétaire', recuperable: 'Locataire (récupérable)', agence: 'Agence' } as const
/** Le tableau regroupe les neuf étapes en cinq colonnes lisibles. */
const COLS: { key: string; label: string; stages: TicketStage[] }[] = [
  { key: 'traiter', label: 'À traiter', stages: ['nouveau', 'qualifier'] },
  { key: 'organiser', label: 'À organiser', stages: ['pris', 'devis', 'validation'] },
  { key: 'programme', label: 'Programmé', stages: ['programme', 'en_cours'] },
  { key: 'resolu', label: 'Résolu', stages: ['resolu'] },
  { key: 'cloture', label: 'Clôturé', stages: ['termine'] },
]
const WHO_TONE: Record<Actor, string> = { Agence: 'bg-frost text-electric', Propriétaire: 'bg-warn-bg text-warn', Prestataire: 'bg-mist text-body', Locataire: 'bg-ok-bg text-ok' }

export default function Interventions() {
  const [params, setParams] = useSearchParams()
  const tickets = useStore((s) => s.tickets)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const [open, setOpen] = useState<string | null>(params.get('id'))
  const [showClosed, setShowClosed] = useState(false)
  const [view, setView] = useState<'incidents' | 'prestataires'>(params.get('vue') === 'prestataires' ? 'prestataires' : 'incidents')
  const providersCount = useStore((s) => s.providers.length)
  const place = (id: string) => {
    const l = lots.find((x) => x.id === id)
    return l ? `${buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}` : ''
  }
  useEffect(() => {
    if (params.get('id')) setOpen(params.get('id'))
    if (params.get('vue') === 'prestataires') setView('prestataires')
  }, [params])
  const fresh = tickets.filter((t) => t.stage === 'nouveau')
  const t = tickets.find((x) => x.id === open)
  const mine = tickets.filter((x) => nextAction(x)?.who === 'Agence').length
  return (
    <Page width={1300}>
      <ActivityTabs />
      <h1 className="text-[36px] leading-[1.1] font-bold tracking-[-0.03em] md:text-[42px]">Incidents</h1>
      <p className="mt-3 max-w-[680px] text-[16px] text-muted">Du signalement du locataire à la facture : chaque incident indique sa prochaine action, qui doit agir et pour quand. {mine > 0 && <span className="font-semibold text-ink">{mine} attendent une action de l’agence.</span>}</p>

      <div className="mt-6">
        <Pills value={view} onChange={setView} items={[{ value: 'incidents', label: 'Incidents' }, { value: 'prestataires', label: 'Prestataires', count: providersCount }]} />
      </div>
      {view === 'incidents' && (
      <>
      {fresh.length > 0 && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-8 flex flex-wrap items-center gap-4 rounded-[22px] bg-navy p-5 text-white">
          <span className="relative flex h-11 w-11 items-center justify-center rounded-full bg-white/10">
            <Bell size={18} />
            <span className="absolute top-2 right-2.5 h-2 w-2 rounded-full bg-[#ff6b5b]" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[15.5px] font-semibold">
              {fresh.length} nouveau{fresh.length > 1 ? 'x' : ''} signalement{fresh.length > 1 ? 's' : ''}
            </div>
            <div className="text-[13px] text-white/60">{fresh.map((f) => `${f.title} · ${place(f.lotId)}`).join('  ·  ')}</div>
          </div>
          <Button variant="white" onClick={() => setOpen(fresh[0].id)}>
            Prendre en charge
          </Button>
        </motion.div>
      )}

      <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        {COLS.map((col) => {
          const all = tickets.filter((x) => col.stages.includes(x.stage))
          const items = col.key === 'cloture' && !showClosed ? all.slice(0, 2) : all
          return (
            <div key={col.key} className="min-w-0">
              <div className="mb-3 flex items-center justify-between px-1">
                <span className="text-[14px] font-semibold">{col.label}</span>
                <span className="num text-[13px] text-faint">{all.length}</span>
              </div>
              <div className="min-h-[140px] space-y-3 rounded-[22px] bg-[#eef2fa] p-3">
                {items.map((x) => {
                  const na = nextAction(x)
                  return (
                    <motion.button layout key={x.id} onClick={() => setOpen(x.id)} className={cn('card card-hover w-full p-4 text-left', x.stage === 'nouveau' && 'ring-2 ring-brand/30')}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-semibold text-muted">{TICKET_STAGE[x.stage].agency}</span>
                        {x.urgency === 'urgent' && x.stage !== 'termine' && x.stage !== 'resolu' && <Status tone="crit">Urgent</Status>}
                      </div>
                      <div className="mt-2 text-[14.5px] leading-snug font-semibold">{x.title}</div>
                      <div className="mt-1 text-[12.5px] text-muted">{place(x.lotId)}</div>
                      {na && (
                        <div className="mt-3 rounded-xl bg-mist/70 px-2.5 py-2 text-[12px] leading-snug">
                          <span className={cn('mr-1.5 rounded-md px-1.5 py-0.5 text-[10.5px] font-bold', WHO_TONE[na.who])}>{na.who}</span>
                          <span className="text-body">{na.label}</span>
                          {na.due && <span className={cn('ml-1 whitespace-nowrap', na.due < TODAY ? 'font-semibold text-crit' : 'text-faint')}>· {na.due < TODAY ? 'en retard' : na.due === TODAY ? 'aujourd’hui' : fmtDayMonth(na.due)}</span>}
                        </div>
                      )}
                      <div className="mt-3 flex items-center justify-between text-[12px] text-faint">
                        <span className="flex items-center gap-1">
                          {x.reportedBy.includes('application') && <Smartphone size={12} />}
                          {x.category} · {fmtDayMonth(x.reported)}
                        </span>
                        {(x.invoice || chosenQuote(x)) && <span className="font-semibold text-ink">{eur(x.invoice?.amount ?? chosenQuote(x)!.amount)}</span>}
                      </div>
                    </motion.button>
                  )
                })}
                {col.key === 'cloture' && all.length > 2 && (
                  <button onClick={() => setShowClosed(!showClosed)} className="w-full py-1 text-[12.5px] font-semibold text-brand">
                    {showClosed ? 'Réduire' : `Voir les ${all.length} incidents clôturés`}
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
      </>
      )}
      {view === 'prestataires' && <ProvidersView />}
      <TicketSheet t={t} place={t ? place(t.lotId) : ''} initialTab={(params.get('tab') as Tab) ?? undefined} onClose={() => (setOpen(null), params.get('id') && setParams({}, { replace: true }))} />
    </Page>
  )
}

type Tab = 'suivi' | 'devis' | 'intervention' | 'artisan' | 'documents' | 'historique'

export function TicketSheet({ t, place, onClose, initialTab }: { t?: Ticket; place: string; onClose: () => void; initialTab?: Tab }) {
  const [tab, setTab] = useState<Tab>(initialTab ?? 'suivi')
  useEffect(() => {
    setTab(initialTab ?? 'suivi')
  }, [t?.id, initialTab])
  const links = useStore((s) => s.artisanLinks).filter((l) => l.ticketId === t?.id && l.status === 'actif')
  const pending = t ? (t.slotProposal?.status === 'proposee' ? 1 : 0) + (t.quotes ?? []).filter((q) => q.source === 'portail' && q.status === 'recu').length : 0
  const docs = t ? docsOf(t).length : 0
  return (
    <Sheet open={!!t} onClose={onClose} width={640} title={t?.title} subtitle={t ? `${t.category} · ${place}` : undefined}>
      {t && (
        <div className="space-y-6">
          <Pills
            value={tab}
            onChange={setTab}
            items={[
              { value: 'suivi', label: 'Suivi' },
              { value: 'devis', label: 'Devis', count: t.quotes?.length || undefined },
              { value: 'artisan', label: 'Artisan', count: pending || links.length || undefined },
              { value: 'intervention', label: 'Planning' },
              { value: 'documents', label: 'Pièces', count: docs || undefined },
              { value: 'historique', label: 'Historique' },
            ]}
          />
          {tab === 'suivi' && <Suivi t={t} goTo={setTab} onClose={onClose} />}
          {tab === 'devis' && <Devis t={t} goTo={setTab} />}
          {tab === 'intervention' && <InterventionTab t={t} />}
          {tab === 'documents' && <Documents t={t} />}
          {tab === 'artisan' && <ArtisanTab t={t} goTo={setTab} />}
          {tab === 'historique' && <Historique t={t} />}
        </div>
      )}
    </Sheet>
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

function Suivi({ t, goTo, onClose }: { t: Ticket; goTo: (t: Tab) => void; onClose: () => void }) {
  const { s, tenant, owner } = useT(t)
  const canTeam = useCan('team_management')
  const [taskOpen, setTaskOpen] = useState(false)
  const [comment, setComment] = useState('')
  const [resolution, setResolution] = useState(t.resolution ?? '')
  const [inv, setInv] = useState({ amount: t.invoice?.amount ?? t.artisanReport?.invoice?.amount ?? chosenQuote(t)?.amount ?? 0, file: t.artisanReport?.invoice?.file ?? '', payer: (t.invoice?.payer ?? 'proprietaire') as keyof typeof PAYER })
  const na = nextAction(t)
  const sugg = useMemo(() => suggestions(t, s.tickets, s.providers, s.lots), [t, s.tickets, s.providers, s.lots])
  const informed = s.notifications.filter((n) => n.ticketId === t.id)
  const q = chosenQuote(t)
  const go = (stage: TicketStage, patch?: Partial<Ticket>, log?: string, toast?: string) => {
    s.setTicketStage(t.id, stage, patch, log)
    s.toast({ title: toast ?? TICKET_STAGE[stage].agency, description: stage === 'nouveau' ? undefined : 'Les personnes concernées sont prévenues dans leur espace' })
  }
  const closeTicket = () => {
    const pv = s.providers.find((p) => p.id === (t.intervention?.providerId ?? q?.providerId))
    const file = inv.file || `facture_${(pv?.company ?? 'prestataire').toLowerCase().replace(/[^a-z0-9]+/g, '_')}.pdf`
    s.addExpense({ lotId: t.lotId, ownerId: s.lots.find((l) => l.id === t.lotId)!.ownerId, label: t.title, supplier: pv?.company ?? q?.supplier ?? 'Prestataire', amount: inv.amount, date: TODAY, nature: inv.payer, ticketId: t.id })
    const where = { proprietaire: 'déduite du prochain reversement du propriétaire', recuperable: 'refacturée au locataire avec ses charges', agence: 'passée en frais de l’agence' }[inv.payer]
    s.setTicketStage(t.id, 'termine', { cost: inv.amount, invoice: { amount: inv.amount, date: TODAY, file, providerId: pv?.id, payer: inv.payer }, files: [...(t.files ?? []), { name: file, kind: 'facture', date: TODAY }] }, `Facture enregistrée · ${eur(inv.amount)} ${where} · clôturé`)
    s.addEvent({ date: TODAY, lotId: t.lotId, kind: 'travaux', label: `${t.title} · clôturé (${eur(inv.amount)}, ${PAYER[inv.payer].toLowerCase()})`, actor: 'Camille Rinaldi' })
    s.toast({ title: 'Incident clôturé · comptabilité à jour', description: `${eur(inv.amount)} ${where}` })
    onClose()
  }

  // Action principale proposée selon l'étape. Un incident simple peut sauter des étapes.
  const primary: { label: string; run: () => void; alt?: { label: string; run: () => void } } | null = (() => {
    switch (t.stage) {
      case 'nouveau':
        return { label: 'Prendre en charge', run: () => go('qualifier', undefined, `Pris en charge par ${s.team.find((m) => m.id === s.meId)?.name}`, 'Incident pris en charge') }
      case 'qualifier':
        return { label: 'Qualifié : organiser l’intervention', run: () => go('pris', undefined, `Qualifié · ${t.category} · ${t.urgency === 'urgent' ? 'urgent' : 'normal'}`) }
      case 'pris':
        return { label: 'Demander des devis', run: () => (go('devis', undefined, 'Devis demandés aux prestataires'), goTo('devis')), alt: { label: 'Intervention simple : programmer directement', run: () => goTo('intervention') } }
      case 'devis':
        return q ? { label: q.amount > OWNER_THRESHOLD ? 'Demander la validation du propriétaire' : 'Valider le devis (sous le seuil du mandat)', run: () => (q.amount > OWNER_THRESHOLD ? askApproval() : approveSelf()) } : { label: 'Ajouter un devis reçu', run: () => goTo('devis') }
      case 'validation':
        return t.approval?.status === 'acceptee' ? { label: 'Programmer l’intervention', run: () => goTo('intervention') } : t.approval?.status === 'refusee' ? { label: 'Voir les devis', run: () => goTo('devis') } : null
      case 'programme':
        return { label: 'Intervention commencée', run: () => go('en_cours'), alt: { label: 'Reporter', run: () => goTo('intervention') } }
      case 'en_cours':
        return { label: 'Marquer comme résolu', run: () => go('resolu', { resolution: resolution.trim() || undefined }, `Résolu${resolution.trim() ? ` : ${resolution.trim()}` : ''}`) }
      default:
        return null
    }
  })()
  function askApproval() {
    s.setTicketStage(t.id, 'validation', { approval: { status: 'demandee', requestedAt: TODAY }, quotes: t.quotes?.map((x, i) => (i === t.chosen ? { ...x, status: 'recu' } : x)) }, `Validation demandée au propriétaire : ${q?.supplier} · ${eur(q?.amount ?? 0)}`)
    s.toast({ title: 'Validation demandée au propriétaire', description: 'Notification dans son application · aucun e-mail réel envoyé' })
  }
  function approveSelf() {
    s.updateTicket(t.id, { quotes: t.quotes?.map((x, i) => (i === t.chosen ? { ...x, status: 'valide' } : x)) }, `Devis validé par l’agence (${eur(q?.amount ?? 0)}, sous le seuil de ${eur(OWNER_THRESHOLD)} du mandat)`)
    goTo('intervention')
  }

  return (
    <div className="space-y-6">
      <TaskDialog open={taskOpen} onClose={() => setTaskOpen(false)} link={`/interventions?id=${t.id}`} linkLabel={`l’incident « ${t.title} »`} defaultAssignee={t.assigneeId} />
      <Stepper t={t} />

      {na ? (
        <div className="rounded-[22px] border border-brand/25 bg-frost/40 p-5">
          <div className="flex items-center gap-2 text-[12px] font-semibold tracking-[0.08em] text-electric uppercase">Prochaine action</div>
          <div className="mt-1.5 text-[17px] leading-snug font-bold">{na.label}</div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px]">
            <span className={cn('rounded-md px-2 py-0.5 text-[11.5px] font-bold', WHO_TONE[na.who])}>{na.who === 'Propriétaire' && owner ? owner.name : na.who === 'Agence' ? s.team.find((m) => m.id === t.assigneeId)?.name ?? 'Agence' : na.who}</span>
            {na.due && <span className={cn(na.due < TODAY ? 'font-semibold text-crit' : 'text-muted')}>{na.due < TODAY ? `En retard depuis le ${fmtDate(na.due)}` : na.due === TODAY ? 'Aujourd’hui' : `Avant le ${fmtDate(na.due)}`}</span>}
          </div>
          {t.stage === 'en_cours' && <Input className="mt-3" placeholder="Solution apportée (facultatif) · ex. joint remplacé" value={resolution} onChange={(e) => setResolution(e.target.value)} />}
          {primary && (
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="brand" iconRight={<ArrowRight size={15} />} onClick={primary.run}>
                {primary.label}
              </Button>
              {primary.alt && (
                <Button variant="ghost" onClick={primary.alt.run}>
                  {primary.alt.label}
                </Button>
              )}
            </div>
          )}
          {t.stage === 'resolu' && (
            <div className="mt-4 space-y-3 rounded-[18px] border border-line bg-white p-4">
              <div className="text-[13px] font-semibold">Facture finale</div>
              <div className="flex gap-3">
                <div className="flex-1">
                  <Input type="number" value={inv.amount || ''} onChange={(e) => setInv({ ...inv, amount: +e.target.value })} placeholder="Montant TTC" suffix="€" />
                </div>
                <button onClick={() => setInv({ ...inv, file: inv.file ? '' : `facture_${t.id}.pdf` })} className={cn('flex items-center gap-1.5 rounded-2xl border border-dashed px-3 text-[12.5px] font-semibold', inv.file ? 'border-brand bg-frost/50 text-electric' : 'border-line-strong text-muted')}>
                  <Paperclip size={14} /> {inv.file || 'Joindre (démo)'}
                </button>
              </div>
              {q && inv.amount > 0 && inv.amount !== q.amount && <div className="text-[12.5px] text-warn">Écart avec le devis retenu : {eur(inv.amount - q.amount)}</div>}
              <div className="text-[12.5px] font-semibold text-body">Qui supporte la facture ?</div>
              <div className="grid grid-cols-3 gap-2">
                {(['proprietaire', 'recuperable', 'agence'] as const).map((k) => (
                  <button key={k} onClick={() => setInv({ ...inv, payer: k })} className={cn('rounded-2xl border px-3 py-2.5 text-left text-[12.5px] font-semibold', inv.payer === k ? 'border-brand bg-frost/60 text-electric' : 'border-line text-body')}>
                    {PAYER[k]}
                  </button>
                ))}
              </div>
              <div className="text-[12px] text-faint">{{ proprietaire: 'Enregistrée au compte du propriétaire et déduite de son prochain reversement.', recuperable: 'Charge récupérable, refacturée au locataire lors de la régularisation.', agence: 'Frais propres de l’agence : le relevé du propriétaire n’est pas touché.' }[inv.payer]}</div>
              <Button variant="brand" className="w-full" icon={<Check size={15} />} disabled={!inv.amount} onClick={closeTicket}>
                Enregistrer la facture et clôturer
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl bg-ok-bg p-4 text-[14px] text-ok">
          Clôturé{t.invoice ? ` · facture de ${eur(t.invoice.amount)} enregistrée en comptabilité (${PAYER[t.invoice.payer ?? 'proprietaire'].toLowerCase()})` : t.cost ? ` · ${eur(t.cost)}` : ''}.{t.resolution && <div className="mt-1 text-body">Solution : {t.resolution}</div>}
        </div>
      )}

      {t.slotProposal?.status === 'proposee' && (
        <button onClick={() => goTo('artisan')} className="flex w-full items-center gap-3 rounded-2xl border border-warn/30 bg-warn-bg px-4 py-3 text-left text-[13.5px]">
          <CalendarClock size={17} className="text-warn" />
          <span className="flex-1">
            <b>Créneau proposé par l’artisan</b> · {fmtDate(t.slotProposal.date, 'long')} à {t.slotProposal.time.replace(':', ' h ')}
          </span>
          <span className="font-semibold text-brand">Répondre</span>
        </button>
      )}
      {t.artisanReport && t.stage === 'resolu' && (
        <div className="rounded-2xl border border-ok/25 bg-ok-bg px-4 py-3 text-[13.5px] text-body">
          <b>Fin des travaux signalée par l’artisan</b> le {fmtDate(t.artisanReport.date)} · {t.artisanReport.photos} photo(s){t.artisanReport.invoice ? ` · facture ${eur(t.artisanReport.invoice.amount)} jointe` : ''}
          {t.artisanReport.note && <div className="text-muted">« {t.artisanReport.note} »</div>}
        </div>
      )}
      {sugg.length > 0 && (
        <div className="space-y-2">
          {sugg.map((x) => (
            <div key={x.key} className="flex items-start gap-3 rounded-2xl border border-line bg-white p-3.5">
              <Lightbulb size={16} className="mt-0.5 shrink-0 text-warn" />
              <div className="min-w-0 flex-1">
                <div className="text-[13.5px] font-semibold">{x.title}</div>
                <div className="text-[12.5px] text-muted">{x.detail}</div>
              </div>
              {x.apply && (
                <Button size="sm" onClick={() => (s.updateTicket(t.id, x.apply!.patch, x.apply!.log), s.toast({ title: 'Suggestion appliquée', description: 'Vous pouvez la modifier à tout moment' }))}>
                  {x.apply.label}
                </Button>
              )}
            </div>
          ))}
          <div className="px-1 text-[11.5px] text-faint">Suggestions basées sur l’historique du bien · rien n’est appliqué sans votre validation.</div>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <Mini label="Signalé" value={fmtDate(t.reported)} sub={tenant ? `${tenant.firstName} ${tenant.lastName}` : t.reportedBy} />
        <Mini label="Coût estimé" value={q ? eur(q.amount) : '—'} sub={q?.supplier ?? 'Aucun devis retenu'} />
        <Mini label="Coût final" value={t.invoice ? eur(t.invoice.amount) : '—'} sub={t.invoice ? PAYER[t.invoice.payer ?? 'proprietaire'] : 'Facture à venir'} />
      </div>

      <div className="rounded-2xl bg-mist p-4 text-[14px] leading-relaxed text-body">
        {t.description}
        {!!t.photos && (
          <div className="mt-3 flex gap-2">
            {Array.from({ length: Math.min(t.photos, 4) }).map((_, i) => (
              <span key={i} className="flex h-14 w-14 items-center justify-center rounded-xl bg-white text-faint">
                <Image size={18} />
              </span>
            ))}
            <span className="self-end text-[12px] text-muted">{t.photos} photo{t.photos > 1 ? 's' : ''} du locataire</span>
          </div>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex items-center gap-3 rounded-2xl border border-line px-4 py-3">
          <span className="text-[13px] font-semibold text-body">Catégorie</span>
          <select value={t.category} onChange={(e) => s.updateTicket(t.id, { category: e.target.value as Ticket['category'] }, `Catégorie : ${e.target.value}`)} className="flex-1 bg-transparent text-right text-[14px] font-medium outline-none">
            {['Plomberie', 'Chauffage', 'Climatisation', 'Électricité', 'Serrurerie', 'Menuiserie', 'Électroménager', 'Autre'].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-3 rounded-2xl border border-line px-4 py-3">
          <span className="text-[13px] font-semibold text-body">Urgence</span>
          <select value={t.urgency} onChange={(e) => s.updateTicket(t.id, { urgency: e.target.value as Ticket['urgency'] }, `Urgence : ${e.target.value === 'urgent' ? 'urgent' : 'normal'}`)} className="flex-1 bg-transparent text-right text-[14px] font-medium outline-none">
            <option value="normal">Normale</option>
            <option value="urgent">Urgente</option>
          </select>
        </div>
        <div className="flex items-center gap-3 rounded-2xl border border-line px-4 py-3 sm:col-span-2">
          <span className="text-[13px] font-semibold text-body">Responsable</span>
          {canTeam ? (
            <select value={t.assigneeId ?? ''} onChange={(e) => (s.assignTicket(t.id, e.target.value), s.toast({ title: 'Incident attribué', description: s.team.find((m) => m.id === e.target.value)?.name }))} className="flex-1 bg-transparent text-right text-[14px] font-medium outline-none">
              <option value="">Non attribué</option>
              {s.team.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          ) : (
            <span className="flex-1 text-right text-[14px] font-medium">{s.team.find((m) => m.id === t.assigneeId)?.name ?? 'Agence'}</span>
          )}
          {canTeam && (
            <button onClick={() => setTaskOpen(true)} className="text-[13px] font-semibold text-brand">
              + Tâche
            </button>
          )}
        </div>
      </div>

      <div>
        <div className="mb-2 text-[13px] font-semibold text-body">Personnes informées</div>
        <div className="flex flex-wrap gap-2">
          {(['locataire', 'proprietaire', 'agence'] as const).map((r) => {
            const last = informed.find((n) => n.role === r)
            return (
              <span key={r} className={cn('flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-semibold', last ? 'bg-ok-bg text-ok' : 'bg-mist text-faint')} title={last?.body}>
                {last ? <Check size={13} /> : <User size={13} />}
                {{ locataire: 'Locataire', proprietaire: 'Propriétaire', agence: 'Agence' }[r]}
                {last && <span className="font-normal opacity-80">· {last.title.toLowerCase()}</span>}
              </span>
            )
          })}
        </div>
      </div>

      <div>
        <div className="mb-2 text-[13px] font-semibold text-body">Commentaire ou décision</div>
        <div className="flex gap-2">
          <Input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Ex. le propriétaire préfère attendre la fin du mois" />
          <Button disabled={!comment.trim()} onClick={() => (s.updateTicket(t.id, {}, `Commentaire : ${comment.trim()}`), setComment(''))}>
            Ajouter
          </Button>
          <Button variant="ghost" disabled={!comment.trim()} onClick={() => (s.updateTicket(t.id, {}, `Décision : ${comment.trim()}`), setComment(''))}>
            Décision
          </Button>
        </div>
      </div>
    </div>
  )
}

function Stepper({ t }: { t: Ticket }) {
  const setStage = useStore((s) => s.setTicketStage)
  const idx = STAGE_ORDER.indexOf(t.stage)
  const cur = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    cur.current?.scrollIntoView({ inline: 'center', block: 'nearest' })
  }, [t.stage])
  return (
    <div className="no-scrollbar -mx-1 overflow-x-auto px-1">
      <div className="flex min-w-max items-center gap-1">
        {STAGE_ORDER.map((st, i) => (
          <button key={st} ref={i === idx ? cur : undefined} onClick={() => st !== t.stage && setStage(t.id, st)} title="Changer d’étape (un incident simple peut en sauter)" className={cn('flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[12px] font-semibold whitespace-nowrap transition', i === idx ? 'bg-navy text-white' : i < idx ? 'text-electric hover:bg-frost' : 'text-faint hover:bg-mist')}>
            <span className={cn('flex h-4 w-4 items-center justify-center rounded-full text-[9px]', i === idx ? 'bg-white text-navy' : i < idx ? 'bg-brand text-white' : 'border border-line-strong')}>{i < idx ? <Check size={10} strokeWidth={3} /> : i + 1}</span>
            {TICKET_STAGE[st].agency}
          </button>
        ))}
      </div>
    </div>
  )
}

function Mini({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-2xl border border-line px-4 py-3">
      <div className="text-[12px] text-muted">{label}</div>
      <div className="num mt-0.5 text-[16px] font-bold">{value}</div>
      <div className="truncate text-[12px] text-faint">{sub}</div>
    </div>
  )
}

function Devis({ t, goTo }: { t: Ticket; goTo: (t: Tab) => void }) {
  const s = useStore()
  const nav = useNavigate()
  const canOwnerPortal = useCan('owner_portal')
  const ownerId = s.lots.find((l) => l.id === t.lotId)?.ownerId
  const [adding, setAdding] = useState(false)
  const [q, setQ] = useState<Quote & { newCompany?: string; newContact?: string; newPhone?: string }>({ supplier: '', amount: 0, delay: '', providerId: '' })
  const quotes = t.quotes ?? []
  const live = quotes.filter((x) => x.status !== 'refuse')
  const cheapest = live.length > 1 ? Math.min(...live.map((x) => x.amount)) : undefined
  const trade = s.providers.filter((p) => p.trade === t.category)
  const others = s.providers.filter((p) => p.trade !== t.category)
  const save = () => {
    let providerId = q.providerId
    let supplier = s.providers.find((p) => p.id === providerId)?.company ?? ''
    if (providerId === 'new') {
      providerId = s.addProvider({ company: q.newCompany!.trim(), contact: q.newContact?.trim() ?? '', phone: q.newPhone?.trim() ?? '', email: '', trade: t.category })
      supplier = q.newCompany!.trim()
    }
    const file = q.file ?? `devis_${supplier.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.pdf`
    const nq: Quote = { supplier, providerId, amount: q.amount, delay: q.delay, file, date: TODAY, status: 'recu' }
    s.setTicketStage(t.id, t.stage === 'validation' || t.stage === 'devis' ? t.stage : 'devis', { quotes: [...quotes, nq], chosen: t.chosen ?? quotes.length, files: [...(t.files ?? []), { name: file, kind: 'devis', date: TODAY }] }, `Devis reçu : ${supplier} · ${eur(q.amount)}`)
    s.addEvent({ date: TODAY, lotId: t.lotId, kind: 'travaux', label: `Devis ${supplier} · ${eur(q.amount)} (${t.title})`, actor: 'Camille Rinaldi' })
    setAdding(false)
    setQ({ supplier: '', amount: 0, delay: '', providerId: '' })
    s.toast({ title: 'Devis enregistré', description: `${supplier} · ${eur(q.amount)} · visible dans l’historique du bien` })
  }
  const setStatus = (i: number, status: Quote['status']) => {
    const x = quotes[i]
    s.updateTicket(t.id, { quotes: quotes.map((y, j) => (j === i ? { ...y, status } : y)), ...(status === 'refuse' && t.chosen === i ? { chosen: quotes.findIndex((y, j) => j !== i && y.status !== 'refuse') >= 0 ? quotes.findIndex((y, j) => j !== i && y.status !== 'refuse') : undefined } : {}) }, status === 'refuse' ? `Devis refusé : ${x.supplier}` : `Devis validé : ${x.supplier}`)
  }
  const q0 = chosenQuote(t)
  const ask = () => {
    s.setTicketStage(t.id, 'validation', { approval: { status: 'demandee', requestedAt: TODAY } }, `Validation demandée au propriétaire : ${q0?.supplier} · ${eur(q0?.amount ?? 0)}`)
    s.toast({ title: 'Validation demandée au propriétaire', description: 'Notification dans son application · aucun e-mail réel envoyé' })
  }
  return (
    <div className="space-y-4">
      {!quotes.length && !adding && <div className="rounded-2xl border border-dashed border-line-strong px-4 py-6 text-center text-[13.5px] text-muted">Aucun devis pour l’instant.</div>}
      {live.length > 1 && <div className="text-[12.5px] text-muted">Comparaison de {live.length} devis · écart {eur(Math.max(...live.map((x) => x.amount)) - Math.min(...live.map((x) => x.amount)))}</div>}
      <div className="space-y-2">
        {quotes.map((x, i) => {
          const pv = s.providers.find((p) => p.id === x.providerId)
          const sel = i === t.chosen
          return (
            <div key={i} className={cn('rounded-[18px] border p-4 transition', x.status === 'refuse' ? 'border-line bg-mist/50 opacity-60' : sel ? 'border-brand bg-frost/50' : 'border-line bg-white')}>
              <div className="flex items-start gap-3">
                <button disabled={x.status === 'refuse'} onClick={() => s.updateTicket(t.id, { chosen: i }, `Devis retenu : ${x.supplier}`)} className="min-w-0 flex-1 text-left">
                  <span className="flex flex-wrap items-center gap-2 text-[14.5px] font-semibold">
                    {x.supplier}
                    {sel && x.status !== 'refuse' && <Status tone="brand">Retenu</Status>}
                    {x.amount === cheapest && <Status tone="ok">Le moins cher</Status>}
                    {x.source === 'portail' && <Status tone="neutral">Déposé via son lien</Status>}
                  </span>
                  <span className="mt-0.5 block text-[12.5px] text-muted">
                    {pv ? `${pv.contact} · ${pv.phone}` : 'Prestataire'}
                    {x.date && ` · reçu le ${fmtDayMonth(x.date)}`}
                    {x.delay && ` · délai ${x.delay}`}
                  </span>
                  {x.file && (
                    <span className="mt-1 flex items-center gap-1 text-[12px] text-electric">
                      <FileText size={12} /> {x.file}
                    </span>
                  )}
                </button>
                <div className="text-right">
                  <div className="num text-[16px] font-bold">{eur(x.amount)}</div>
                  <div className="mt-0.5 text-[11.5px] font-semibold text-faint">{x.status === 'valide' ? 'Validé' : x.status === 'refuse' ? 'Refusé' : 'Reçu'}</div>
                </div>
              </div>
              {x.status !== 'refuse' && t.stage !== 'termine' && (
                <div className="mt-3 flex gap-3 border-t border-line pt-2.5 text-[12.5px] font-semibold">
                  {!sel && (
                    <button onClick={() => s.updateTicket(t.id, { chosen: i }, `Devis retenu : ${x.supplier}`)} className="text-brand">
                      Retenir
                    </button>
                  )}
                  <button onClick={() => setStatus(i, 'refuse')} className="text-muted hover:text-crit">
                    Refuser
                  </button>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {t.approval ? (
        <div className={cn('rounded-2xl px-4 py-3 text-[13.5px]', t.approval.status === 'acceptee' ? 'bg-ok-bg text-ok' : t.approval.status === 'refusee' ? 'bg-crit-bg text-crit' : 'bg-warn-bg text-warn')}>
          {t.approval.status === 'demandee' ? `Validation demandée au propriétaire le ${fmtDate(t.approval.requestedAt)} · en attente de sa réponse` : t.approval.status === 'acceptee' ? `Devis validé par le propriétaire le ${fmtDate(t.approval.answeredAt!)}` : `Devis refusé par le propriétaire${t.approval.comment ? ` : « ${t.approval.comment} »` : ''}`}
          <div className="mt-1 flex gap-3">
            {ownerId && canOwnerPortal && (
              <button onClick={() => nav(`/espace/${ownerId}`)} className="text-[12.5px] font-semibold underline underline-offset-2">
                Voir l’espace du propriétaire
              </button>
            )}
            {t.approval.status === 'acceptee' && (
              <button onClick={() => goTo('intervention')} className="text-[12.5px] font-semibold underline underline-offset-2">
                Programmer l’intervention
              </button>
            )}
            {t.approval.status === 'refusee' && q0 && (
              <button onClick={ask} className="text-[12.5px] font-semibold underline underline-offset-2">
                Redemander avec le devis retenu
              </button>
            )}
          </div>
        </div>
      ) : (
        q0 &&
        t.stage !== 'termine' && (
          <div className="flex flex-wrap gap-2">
            {q0.amount > OWNER_THRESHOLD && canOwnerPortal ? (
              <Button variant="brand" className="flex-1" icon={<Check size={15} />} onClick={ask}>
                Demander la validation du propriétaire
              </Button>
            ) : (
              <Button variant="brand" className="flex-1" icon={<Check size={15} />} onClick={() => (setStatus(t.chosen!, 'valide'), goTo('intervention'))}>
                Valider le devis et programmer
              </Button>
            )}
            <div className="w-full text-[12px] text-faint">Au-delà de {eur(OWNER_THRESHOLD)}, l’accord du propriétaire est demandé (seuil de démonstration, à paramétrer dans chaque mandat).</div>
          </div>
        )
      )}

      {!adding && t.stage !== 'termine' && (
        <button onClick={() => setAdding(true)} className="flex items-center gap-1.5 text-[13.5px] font-semibold text-brand">
          <Plus size={15} /> Ajouter un devis
        </button>
      )}
      {adding && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-3 rounded-[20px] border border-line bg-white p-4">
          <Select value={q.providerId} onChange={(e) => setQ({ ...q, providerId: e.target.value })}>
            <option value="">Choisir le prestataire…</option>
            {trade.length > 0 && (
              <optgroup label={t.category}>
                {trade.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.company} · {p.contact}
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label="Autres prestataires">
              {others.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.company} · {p.trade}
                </option>
              ))}
            </optgroup>
            <option value="new">+ Nouveau prestataire</option>
          </Select>
          {q.providerId === 'new' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <Input placeholder="Entreprise" value={q.newCompany ?? ''} onChange={(e) => setQ({ ...q, newCompany: e.target.value })} />
              <Input placeholder="Contact" value={q.newContact ?? ''} onChange={(e) => setQ({ ...q, newContact: e.target.value })} />
              <Input placeholder="Téléphone" value={q.newPhone ?? ''} onChange={(e) => setQ({ ...q, newPhone: e.target.value })} />
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Input type="number" placeholder="Montant TTC" value={q.amount || ''} onChange={(e) => setQ({ ...q, amount: +e.target.value })} suffix="€" />
            <Input placeholder="Délai (ex. 3 jours)" value={q.delay} onChange={(e) => setQ({ ...q, delay: e.target.value })} />
          </div>
          <button onClick={() => setQ({ ...q, file: q.file ? undefined : 'devis_recu.pdf' })} className={cn('flex w-full items-center gap-2 rounded-2xl border border-dashed px-4 py-3 text-[13.5px] font-semibold', q.file ? 'border-brand bg-frost/50 text-electric' : 'border-line-strong text-muted')}>
            <Paperclip size={15} /> {q.file ?? 'Joindre le PDF du devis (démo)'}
          </button>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setAdding(false)}>
              Annuler
            </Button>
            <Button variant="brand" size="sm" disabled={!q.providerId || (q.providerId === 'new' && !q.newCompany?.trim()) || !q.amount} onClick={save}>
              Enregistrer le devis
            </Button>
          </div>
        </motion.div>
      )}
    </div>
  )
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
        <div className="flex items-center gap-3 rounded-2xl bg-frost/60 px-4 py-3 text-[13.5px] text-electric">
          <CalendarClock size={17} />
          <span className="flex-1">
            Programmée le <b>{fmtDate(iv0.date, 'long')}</b> à {iv0.time.replace(':', ' h ')}
            {iv0.postponed ? ` · reportée ${iv0.postponed} fois` : ''}
          </span>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1.5 sm:col-span-2">
          <span className="text-[12.5px] font-semibold text-body">Entreprise</span>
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
          <span className="text-[12.5px] font-semibold text-body">Technicien</span>
          <Input value={f.technician} onChange={(e) => setF({ ...f, technician: e.target.value })} />
        </label>
        <label className="space-y-1.5">
          <span className="text-[12.5px] font-semibold text-body">Contact sur place</span>
          <Input value={f.onSite} onChange={(e) => setF({ ...f, onSite: e.target.value })} />
        </label>
        <label className="space-y-1.5">
          <span className="text-[12.5px] font-semibold text-body">Date</span>
          <Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        </label>
        <label className="space-y-1.5">
          <span className="text-[12.5px] font-semibold text-body">Heure</span>
          <Input type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} />
        </label>
        <label className="space-y-1.5 sm:col-span-2">
          <span className="text-[12.5px] font-semibold text-body">Consignes</span>
          <Textarea value={f.instructions} onChange={(e) => setF({ ...f, instructions: e.target.value })} placeholder="Ex. couper l’arrivée d’eau avant intervention, protéger le parquet" className="min-h-[64px] text-[14px]" />
        </label>
      </div>
      {building.access?.digicode && (
        <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-line p-4">
          <input type="checkbox" checked={f.shareAccess} onChange={(e) => setF({ ...f, shareAccess: e.target.checked })} className="mt-1 accent-[#1f6bff]" />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5 text-[13.5px] font-semibold">
              <KeyRound size={14} /> Transmettre le code d’accès à ce prestataire
            </span>
            <span className="block text-[12.5px] text-muted">{f.shareAccess ? `Code ${building.access.digicode} · ${building.access.notes ?? ''}` : 'Masqué par défaut : jamais visible des locataires, propriétaires ou prestataires non autorisés.'}</span>
          </span>
        </label>
      )}

      <div className="rounded-[20px] border border-line bg-mist/40 p-4">
        <div className="mb-2 text-[12px] font-semibold tracking-[0.08em] text-muted uppercase">Fiche préremplie</div>
        <pre className="text-[12.5px] leading-relaxed whitespace-pre-wrap text-body" style={{ fontFamily: 'inherit' }}>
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
      {!files.length && <div className="rounded-2xl border border-dashed border-line-strong px-4 py-6 text-center text-[13.5px] text-muted">Aucun document.</div>}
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
          <div className="text-[12.5px] text-faint">{fmtDate(l.date)}</div>
        </div>
      ))}
    </div>
  )
}

// ── Portail artisan : lien d'intervention, réception, validation ──
function ArtisanTab({ t, goTo }: { t: Ticket; goTo: (t: Tab) => void }) {
  const s = useStore()
  const nav = useNavigate()
  const lot = s.lots.find((l) => l.id === t.lotId)!
  const b = s.buildings.find((x) => x.id === lot.buildingId)!
  const links = s.artisanLinks.filter((l) => l.ticketId === t.id)
  const suggested = t.intervention?.providerId ?? chosenQuote(t)?.providerId ?? s.providers.find((p) => p.trade === t.category)?.id ?? ''
  const [pid, setPid] = useState(suggested)
  const [share, setShare] = useState({ accessCode: false, tenantContact: true })
  const q = chosenQuote(t)
  const slot = t.slotProposal
  const slotPv = s.providers.find((p) => p.id === slot?.providerId)
  // Le créneau ne peut être confirmé qu'une fois le devis validé (par l'agence sous le seuil, sinon par le propriétaire).
  const needsOwner = !!q && q.amount > OWNER_THRESHOLD && q.status !== 'valide' && t.approval?.status !== 'acceptee'
  const selfValidate = !!q && q.amount <= OWNER_THRESHOLD && q.status !== 'valide'
  const url = (token: string) => `${location.origin}${location.pathname}#/intervention/${token}`
  const generate = () => {
    const token = s.createArtisanLink(t.id, pid, share)
    s.toast({ title: 'Lien d’intervention créé', description: 'Envoyez-le à l’artisan par SMS ou e-mail' })
    return token
  }
  const copy = async (token: string) => {
    try {
      await navigator.clipboard.writeText(url(token))
      s.toast({ title: 'Lien copié' })
    } catch {
      s.toast({ title: 'Copie impossible ici', tone: 'warning' })
    }
  }
  const confirmSlot = () => {
    if (selfValidate) s.updateTicket(t.id, { quotes: t.quotes?.map((x, i) => (i === t.chosen ? { ...x, status: 'valide' } : x)) }, `Devis ${q!.supplier} validé par l’agence (sous le seuil de ${eur(OWNER_THRESHOLD)})`)
    s.answerSlot(t.id, true)
    s.toast({ title: 'Créneau confirmé', description: 'Artisan, locataire et propriétaire prévenus' })
  }
  return (
    <div className="space-y-5">
      {slot?.status === 'proposee' && (
        <div className="rounded-[20px] border border-warn/30 bg-warn-bg/60 p-4">
          <div className="text-[12px] font-semibold tracking-[0.08em] text-warn uppercase">Créneau proposé</div>
          <div className="mt-1 text-[16px] font-bold">
            {slotPv?.company} · {fmtDate(slot.date, 'long')} à {slot.time.replace(':', ' h ')}
          </div>
          {slot.note && <div className="text-[13px] text-muted">« {slot.note} »</div>}
          {needsOwner && <div className="mt-2 text-[12.5px] text-body">Le devis de {eur(q!.amount)} dépasse le seuil du mandat : la validation du propriétaire est nécessaire avant de confirmer.</div>}
          <div className="mt-3 flex flex-wrap gap-2">
            {needsOwner ? (
              t.approval?.status === 'demandee' ? (
                <Button disabled>Validation du propriétaire en attente</Button>
              ) : (
                <Button variant="brand" onClick={() => (s.setTicketStage(t.id, 'validation', { approval: { status: 'demandee', requestedAt: TODAY } }, `Validation demandée au propriétaire : ${q!.supplier} · ${eur(q!.amount)}`), s.toast({ title: 'Validation demandée au propriétaire' }))}>
                  Demander la validation du propriétaire
                </Button>
              )
            ) : (
              <Button variant="brand" icon={<Check size={15} />} onClick={confirmSlot}>
                {selfValidate ? 'Valider le devis et confirmer' : 'Confirmer le créneau'}
              </Button>
            )}
            <Button variant="ghost" onClick={() => (s.answerSlot(t.id, false), s.toast({ title: 'Créneau refusé', description: 'L’artisan peut en proposer un autre depuis son lien' }))}>
              Demander un autre créneau
            </Button>
          </div>
        </div>
      )}

      {(t.quotes ?? []).some((x) => x.source === 'portail') && (
        <div className="rounded-[20px] border border-line p-4">
          <div className="text-[13px] font-semibold">Devis reçus via le lien</div>
          {(t.quotes ?? [])
            .filter((x) => x.source === 'portail')
            .map((x, i) => (
              <div key={i} className="mt-2 flex items-center justify-between text-[13.5px]">
                <span>
                  {x.supplier} · <span className="text-muted">{x.file}</span>
                </span>
                <span className="num font-bold">{eur(x.amount)}</span>
              </div>
            ))}
          <button onClick={() => goTo('devis')} className="mt-2 text-[12.5px] font-semibold text-brand">
            Comparer et valider dans l’onglet Devis →
          </button>
        </div>
      )}

      {t.artisanReport && (
        <div className="rounded-[20px] border border-ok/25 bg-ok-bg/60 p-4 text-[13.5px]">
          <div className="font-semibold text-ok">Fin des travaux signalée le {fmtDate(t.artisanReport.date)}</div>
          <div className="text-body">
            {t.artisanReport.photos} photo(s){t.artisanReport.invoice ? ` · facture ${eur(t.artisanReport.invoice.amount)} (${t.artisanReport.invoice.file})` : ' · facture à venir'}
          </div>
          {t.stage === 'resolu' && (
            <Button className="mt-3" variant="brand" onClick={() => goTo('suivi')}>
              Valider la clôture
            </Button>
          )}
        </div>
      )}

      {t.stage !== 'termine' && (
        <div className="rounded-[20px] border border-line p-4">
          <div className="text-[14px] font-semibold">Envoyer un lien d’intervention</div>
          <div className="text-[12.5px] text-muted">L’artisan consulte l’intervention, dépose son devis, propose un créneau et signale la fin des travaux. Sans compte, depuis son téléphone.</div>
          <div className="mt-3">
            <Select value={pid} onChange={(e) => setPid(e.target.value)}>
              <option value="">Choisir l’artisan…</option>
              {[...s.providers]
                .sort((a, b2) => Number(b2.trade === t.category) - Number(a.trade === t.category))
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.company} · {p.trade}
                  </option>
                ))}
            </Select>
          </div>
          <div className="mt-3 space-y-2 text-[13px]">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={share.tenantContact} onChange={(e) => setShare({ ...share, tenantContact: e.target.checked })} className="accent-[#1f6bff]" />
              Afficher le prénom et le téléphone du locataire
            </label>
            {b.access?.digicode && (
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={share.accessCode} onChange={(e) => setShare({ ...share, accessCode: e.target.checked })} className="accent-[#1f6bff]" />
                <KeyRound size={13} /> Afficher le code d’accès de l’immeuble
              </label>
            )}
            <div className="text-[11.5px] text-faint">Jamais affichés : nom du propriétaire, loyers, autres devis, notes internes.</div>
          </div>
          <Button variant="brand" className="mt-3" disabled={!pid} onClick={generate}>
            Générer le lien
          </Button>
        </div>
      )}

      {links.length > 0 && (
        <div className="space-y-2">
          <div className="text-[13px] font-semibold">Liens envoyés</div>
          {links.map((l) => {
            const pv = s.providers.find((p) => p.id === l.providerId)
            return (
              <div key={l.token} className={cn('rounded-2xl border p-3.5', l.status === 'actif' ? 'border-line bg-white' : 'border-line bg-mist/50 opacity-60')}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[14px] font-semibold">{pv?.company}</span>
                  <Status tone={l.status !== 'actif' ? 'neutral' : l.openedAt ? 'ok' : 'brand'}>{l.status !== 'actif' ? 'Désactivé' : l.openedAt ? 'Ouvert' : 'Envoyé'}</Status>
                </div>
                <div className="mt-1 truncate rounded-lg bg-mist px-2.5 py-1.5 font-mono text-[11.5px] text-muted">{url(l.token)}</div>
                <div className="mt-1 text-[11.5px] text-faint">
                  Créé le {fmtDayMonth(l.createdAt)} par {l.createdBy} · valable jusqu’au {fmtDayMonth(l.expiresAt)}
                  {l.share.accessCode ? ' · code d’accès visible' : ''}
                </div>
                {l.status === 'actif' && (
                  <div className="mt-2 flex flex-wrap gap-3 text-[12.5px] font-semibold">
                    <button onClick={() => copy(l.token)} className="text-brand">
                      Copier
                    </button>
                    <button onClick={() => (s.updateTicket(t.id, {}, `Lien envoyé par SMS à ${pv?.company} (${pv?.phone})`), s.toast({ title: 'SMS simulé', description: `${pv?.phone} · aucun envoi réel` }))} className="text-brand">
                      Envoyer par SMS
                    </button>
                    <button onClick={() => nav(`/intervention/${l.token}`)} className="text-brand">
                      Ouvrir comme l’artisan
                    </button>
                    <button onClick={() => s.revokeArtisanLink(l.token)} className="text-muted hover:text-crit">
                      Désactiver
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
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
      <div className="mb-4 flex justify-end">
        <Button icon={<Plus size={15} />} onClick={() => setAdding(true)}>
          Nouveau prestataire
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {s.providers.map((p) => {
          const x = stats(p.id)
          return (
            <button key={p.id} onClick={() => setOpen(p.id)} className="card card-hover p-5 text-left">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[15px] font-semibold">{p.company}</span>
                <Status tone="neutral">{p.trade}</Status>
              </div>
              <div className="mt-1 text-[13px] text-muted">
                {p.contact} · {p.phone}
              </div>
              <div className="mt-3 flex gap-4 text-[12.5px] text-muted">
                <span>
                  <b className="text-ink">{x.ts.length}</b> dossier{x.ts.length > 1 ? 's' : ''}
                </span>
                <span>
                  <b className="text-ink">{eur(x.invoiced)}</b> facturés
                </span>
                {x.last && <span>dernier : {fmtDayMonth(x.last)}</span>}
              </div>
            </button>
          )
        })}
      </div>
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
                      <div className="text-[12.5px] text-muted">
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
