import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, CalendarClock, Camera, Check, ChevronRight, ClipboardCopy, FileText, Image, KeyRound, MessageCircle, Phone, Plus, Search, Send, Wrench, X } from 'lucide-react'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { STAGE_ORDER, TICKET_STAGE, type Quote, type Ticket } from '../data/extra'
import { TODAY, addDays } from '../data/seed'
import { eur, fmtDate, fmtDayMonth } from '../lib/format'
import { OWNER_THRESHOLD, chosenQuote, guessCategory, interventionText, nextAction, suggestions } from '../lib/incidents'
import { useCan, useStore } from '../store/store'
import { Status, cn } from '../ui/kit'

/**
 * Incidents dans l'application agence : tout le circuit se règle depuis le téléphone,
 * du signalement à la facture, y compris la planification et les consignes à l'artisan et au locataire.
 */
const CATS: Ticket['category'][] = ['Plomberie', 'Chauffage', 'Climatisation', 'Électricité', 'Serrurerie', 'Menuiserie', 'Électroménager', 'Autre']
const PAYER = { proprietaire: 'Propriétaire', recuperable: 'Locataire', agence: 'Agence' } as const

function usePlace() {
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  return (lotId: string) => {
    const l = lots.find((x) => x.id === lotId)
    return l ? `${buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}` : ''
  }
}

// ── Liste ─────────────────────────────────────────────────────────
export function IncidentsTab({ onOpen, onNew }: { onOpen: (id: string) => void; onNew: () => void }) {
  const tickets = useStore((s) => s.tickets)
  const place = usePlace()
  const [f, setF] = useState<'moi' | 'attente' | 'programme' | 'clos'>('moi')
  const groups = {
    moi: tickets.filter((t) => t.stage !== 'termine' && nextAction(t)?.who === 'Agence'),
    attente: tickets.filter((t) => ['Prestataire', 'Propriétaire', 'Locataire'].includes(nextAction(t)?.who ?? '') && t.stage !== 'programme' && t.stage !== 'en_cours'),
    programme: tickets.filter((t) => t.stage === 'programme' || t.stage === 'en_cours'),
    clos: tickets.filter((t) => t.stage === 'termine'),
  }
  const list = groups[f]
  return (
    <>
      <div className="flex items-end justify-between gap-3 pt-5 pb-4 md:pt-14">
        <div>
          <div className="text-[13px] text-muted">{groups.moi.length} à faire avancer</div>
          <div className="text-[26px] leading-tight font-bold tracking-[-0.03em]">Incidents</div>
        </div>
        <button onClick={onNew} className="btn-brand flex h-10 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold text-white">
          <Plus size={16} /> Nouveau
        </button>
      </div>
      <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
        {(
          [
            ['moi', 'À faire'],
            ['attente', 'En attente'],
            ['programme', 'Programmés'],
            ['clos', 'Clôturés'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} onClick={() => setF(k)} className={cn('h-9 shrink-0 rounded-full px-3.5 text-[13px] font-semibold', f === k ? 'bg-navy text-white' : 'bg-white text-body shadow-[var(--shadow-card)]')}>
            {l} <span className={cn('ml-0.5 text-[11.5px]', f === k ? 'text-white/60' : 'text-faint')}>{groups[k].length}</span>
          </button>
        ))}
      </div>
      <div className="mt-3 space-y-2">
        {list.length === 0 && <div className="rounded-[20px] bg-white p-6 text-center text-[13.5px] text-muted">Rien ici pour l’instant.</div>}
        {list.map((t) => {
          const na = nextAction(t)
          return (
            <button key={t.id} onClick={() => onOpen(t.id)} className="w-full rounded-[20px] bg-white p-4 text-left shadow-[var(--shadow-card)]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] font-semibold text-muted">{TICKET_STAGE[t.stage].agency}</span>
                {t.urgency === 'urgent' && t.stage !== 'termine' && t.stage !== 'resolu' && <Status tone="crit">Urgent</Status>}
              </div>
              <div className="mt-1 text-[14.5px] leading-snug font-semibold">{t.title}</div>
              <div className="text-[12px] text-muted">{place(t.lotId)}</div>
              {na && (
                <div className="mt-2 flex items-center gap-1.5 text-[12px]">
                  <span className={cn('rounded-md px-1.5 py-0.5 text-[10.5px] font-bold', na.who === 'Agence' ? 'bg-frost text-electric' : 'bg-mist text-body')}>{na.who}</span>
                  <span className="truncate text-body">{na.label}</span>
                </div>
              )}
            </button>
          )
        })}
      </div>
    </>
  )
}

// ── Petits éléments ───────────────────────────────────────────────
function Header({ onBack, title, sub }: { onBack: () => void; title: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex shrink-0 items-center gap-3 border-b border-line bg-white/90 px-4 pt-5 pb-3 backdrop-blur md:pt-14">
      <button onClick={onBack} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-mist">
        <ArrowLeft size={18} />
      </button>
      <div className="min-w-0">
        <div className="truncate text-[16px] font-bold">{title}</div>
        {sub && <div className="truncate text-[12px] text-muted">{sub}</div>}
      </div>
    </div>
  )
}
/** Feuille qui monte du bas de l'écran, pensée pour le pouce. */
function BottomSheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <AnimatePresence>
      {open && (
        <div className="absolute inset-0 z-[70] flex flex-col justify-end">
          <motion.div className="absolute inset-0 bg-navy/30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 380, damping: 38 }} className="relative flex max-h-[90%] flex-col rounded-t-[28px] bg-white md:rounded-b-[46px]">
            <div className="flex items-center justify-between px-5 pt-3 pb-2">
              <span className="mx-auto mb-1 h-1 w-10 rounded-full bg-line-strong" />
            </div>
            <div className="flex items-center justify-between px-5 pb-3">
              <div className="text-[18px] font-bold tracking-[-0.02em]">{title}</div>
              <button onClick={onClose} className="flex h-8 w-8 items-center justify-center rounded-full bg-mist">
                <X size={16} />
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 pb-4">{children}</div>
            {footer && <div className="border-t border-line px-5 pt-3 pb-7">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
const L = ({ children }: { children: ReactNode }) => <div className="mb-1.5 text-[12.5px] font-semibold text-body">{children}</div>
const inputCls = 'h-12 w-full rounded-2xl border border-line-strong bg-white px-4 text-[15px] outline-none focus:border-brand'
function Chips<T extends string>({ options, value, onChange, label }: { options: { v: T; l: string }[]; value?: T; onChange: (v: T) => void; label?: string }) {
  return (
    <div>
      {label && <L>{label}</L>}
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={o.v} onClick={() => onChange(o.v)} className={cn('h-10 rounded-full border px-3.5 text-[13.5px] font-semibold', value === o.v ? 'border-brand bg-frost text-electric' : 'border-line bg-white')}>
            {o.l}
          </button>
        ))}
      </div>
    </div>
  )
}
function Primary({ children, onClick, disabled, icon }: { children: ReactNode; onClick: () => void; disabled?: boolean; icon?: ReactNode }) {
  return (
    <button disabled={disabled} onClick={onClick} className="btn-brand flex h-13 w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-[15px] font-semibold text-white disabled:opacity-40">
      {icon}
      {children}
    </button>
  )
}
function Secondary({ children, onClick, icon }: { children: ReactNode; onClick: () => void; icon?: ReactNode }) {
  return (
    <button onClick={onClick} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-mist text-[14px] font-semibold">
      {icon}
      {children}
    </button>
  )
}
/** Photo prise avec le téléphone (devis, facture) : seul le nom du fichier est conservé dans la maquette. */
function PhotoButton({ label, file, onFile }: { label: string; file?: string; onFile: (name: string) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <input ref={ref} type="file" accept="image/*,application/pdf" capture="environment" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0].name)} />
      <button onClick={() => (file ? onFile('') : ref.current?.click())} className={cn('flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-dashed text-[13.5px] font-semibold', file ? 'border-brand bg-frost/60 text-electric' : 'border-line-strong text-muted')}>
        <Camera size={16} /> {file || `Photographier ${label.toLowerCase()}`}
      </button>
      {!file && (
        <button onClick={() => onFile(`${label.toLowerCase().replace(/\s+/g, '_')}_demo.pdf`)} className="-mt-2 w-full text-center text-[12px] font-semibold text-brand">
          Joindre un fichier de démonstration
        </button>
      )}
    </>
  )
}
async function shareText(title: string, text: string): Promise<'share' | 'copy' | 'none'> {
  try {
    if (navigator.share) {
      await navigator.share({ title, text })
      return 'share'
    }
  } catch {
    /* partage annulé */
  }
  try {
    await navigator.clipboard.writeText(text)
    return 'copy'
  } catch {
    return 'none'
  }
}

// ── Nouvel incident (depuis le terrain) ───────────────────────────
export function NewIncident({ onBack, onCreated, lotId: initialLot }: { onBack: () => void; onCreated: (id: string) => void; lotId?: string }) {
  const s = useStore()
  const place = usePlace()
  const [q, setQ] = useState('')
  const [lotId, setLotId] = useState(initialLot ?? '')
  const [title, setTitle] = useState('')
  const [desc, setDesc] = useState('')
  const [cat, setCat] = useState<Ticket['category'] | undefined>()
  const [urgent, setUrgent] = useState(false)
  const [photos, setPhotos] = useState(0)
  const norm = (x: string) => x.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  const results = q.length > 1 ? s.lots.filter((l) => norm(place(l.id)).includes(norm(q))).slice(0, 6) : []
  const guess = guessCategory(`${title} ${desc}`)
  const create = () => {
    const id = `i${Date.now() % 100000}`
    s.addTicket({ id, lotId, title: title.trim(), category: cat ?? guess ?? 'Autre', urgency: urgent ? 'urgent' : 'normal', stage: 'qualifier', reportedBy: 'Agence (application mobile)', reported: TODAY, description: desc.trim() || title.trim(), photos: photos || undefined, files: Array.from({ length: photos }, (_, i) => ({ name: `photo_${i + 1}.jpg`, kind: 'photo' as const, date: TODAY })), log: [{ date: TODAY, label: 'Créé sur le terrain depuis l’application agence' }] })
    s.toast({ title: 'Incident créé', description: place(lotId) })
    onCreated(id)
  }
  return (
    <>
      <Header onBack={onBack} title="Nouvel incident" sub="Depuis le terrain" />
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5 pb-10">
        {!lotId ? (
          <div>
            <L>Logement</L>
            <div className="relative">
              <Search size={16} className="absolute top-1/2 left-4 -translate-y-1/2 text-faint" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Immeuble ou lot" className={cn(inputCls, 'pl-10')} />
            </div>
            <div className="mt-2 space-y-1.5">
              {results.map((l) => (
                <button key={l.id} onClick={() => setLotId(l.id)} className="flex w-full items-center justify-between rounded-2xl bg-white px-4 py-3 text-left text-[14px] shadow-[var(--shadow-card)]">
                  {place(l.id)} <ChevronRight size={15} className="text-faint" />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <button onClick={() => setLotId('')} className="flex w-full items-center justify-between rounded-2xl bg-frost/60 px-4 py-3 text-left text-[14px] font-semibold text-electric">
            {place(lotId)} <span className="text-[12px]">Changer</span>
          </button>
        )}
        <div>
          <L>Problème</L>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex. fuite sous l’évier" className={inputCls} />
        </div>
        <div>
          <L>Détails</L>
          <textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={3} className="w-full rounded-2xl border border-line-strong bg-white px-4 py-3 text-[15px] outline-none focus:border-brand" />
        </div>
        <Chips label={guess && !cat ? `Catégorie (suggérée : ${guess})` : 'Catégorie'} options={CATS.map((c) => ({ v: c, l: c }))} value={cat ?? guess} onChange={setCat} />
        <Chips label="Urgence" options={[{ v: 'normal', l: 'Normale' }, { v: 'urgent', l: 'Urgente' }]} value={urgent ? 'urgent' : 'normal'} onChange={(v) => setUrgent(v === 'urgent')} />
        <button onClick={() => setPhotos(photos + 1)} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-line-strong text-[13.5px] font-semibold text-muted">
          <Camera size={16} /> {photos ? `${photos} photo${photos > 1 ? 's' : ''} · en ajouter` : 'Prendre une photo'}
        </button>
        <Primary disabled={!lotId || title.trim().length < 3} onClick={create}>
          Créer l’incident
        </Primary>
      </div>
    </>
  )
}

// ── Fiche incident mobile : tout le circuit ───────────────────────
type SheetKind = null | 'demande' | 'devis' | 'planifier' | 'resolu' | 'facture' | 'note' | 'lien'

export function MobileTicket({ id, onBack }: { id: string; onBack: () => void }) {
  const s = useStore()
  const place = usePlace()
  const canOwner = useCan('owner_portal')
  const [sheet, setSheet] = useState<SheetKind>(null)
  const t = s.tickets.find((x) => x.id === id)
  const sugg = useMemo(() => (t ? suggestions(t, s.tickets, s.providers, s.lots) : []), [t, s.tickets, s.providers, s.lots])
  if (!t) return null
  const lot = s.lots.find((l) => l.id === t.lotId)!
  const b = s.buildings.find((x) => x.id === lot.buildingId)!
  const tenant = s.tenants.find((x) => x.id === lot.tenantId)
  const owner = s.owners.find((o) => o.id === lot.ownerId)
  const q = chosenQuote(t)
  const pv = s.providers.find((p) => p.id === (t.intervention?.providerId ?? q?.providerId))
  const na = nextAction(t)
  const idx = STAGE_ORDER.indexOf(t.stage)
  const informed = s.notifications.filter((n) => n.ticketId === t.id)
  const toast = (title: string, description?: string) => s.toast({ title, description })

  const askOwner = () => {
    s.setTicketStage(t.id, 'validation', { approval: { status: 'demandee', requestedAt: TODAY } }, `Validation demandée au propriétaire depuis le téléphone : ${q?.supplier} · ${eur(q?.amount ?? 0)}`)
    toast('Validation demandée', `${owner?.name} est notifié dans son application`)
  }
  const approveSelf = () => {
    s.updateTicket(t.id, { quotes: t.quotes?.map((x, i) => (i === t.chosen ? { ...x, status: 'valide' } : x)) }, `Devis validé par l’agence (sous le seuil de ${eur(OWNER_THRESHOLD)} du mandat)`)
    setSheet('planifier')
  }
  const remindOwner = () => {
    if (owner) s.notify({ role: 'proprietaire', to: owner.id, title: 'Rappel : un devis attend votre validation', body: `${q?.supplier} · ${eur(q?.amount ?? 0)} pour « ${t.title} »`, tab: 'accueil', ticketId: t.id })
    s.updateTicket(t.id, {}, 'Propriétaire relancé depuis le téléphone')
    toast('Propriétaire relancé', 'Notification dans son application')
  }

  const actions: { label: string; run: () => void; primary?: boolean }[] = (() => {
    switch (t.stage) {
      case 'nouveau':
        return [{ label: 'Prendre en charge', primary: true, run: () => (s.setTicketStage(t.id, 'qualifier', undefined, `Pris en charge depuis le téléphone par ${s.team.find((m) => m.id === s.meId)?.name}`), toast('Pris en charge', 'Le locataire est prévenu')) }]
      case 'qualifier':
        return [{ label: 'Qualifié : organiser', primary: true, run: () => (s.setTicketStage(t.id, 'pris', undefined, `Qualifié · ${t.category} · ${t.urgency === 'urgent' ? 'urgent' : 'normal'}`), toast('Incident qualifié')) }]
      case 'pris':
        return [
          { label: 'Envoyer un lien à l’artisan', primary: true, run: () => setSheet('lien') },
          { label: 'Demander un devis par SMS', run: () => setSheet('demande') },
          { label: 'Intervention simple : planifier', run: () => setSheet('planifier') },
        ]
      case 'devis':
        return q
          ? [
              q.amount > OWNER_THRESHOLD && canOwner ? { label: 'Demander la validation du propriétaire', primary: true, run: askOwner } : { label: 'Valider le devis et planifier', primary: true, run: approveSelf },
              { label: 'Ajouter un autre devis', run: () => setSheet('devis') },
            ]
          : [
              { label: 'Ajouter le devis reçu', primary: true, run: () => setSheet('devis') },
              { label: 'Envoyer un lien à l’artisan', run: () => setSheet('lien') },
              { label: 'Relancer le prestataire', run: () => (s.updateTicket(t.id, {}, 'Prestataire relancé pour le devis (appel depuis le téléphone)'), toast('Relance notée')) },
            ]
      case 'validation':
        return t.approval?.status === 'acceptee' ? [{ label: 'Planifier l’intervention', primary: true, run: () => setSheet('planifier') }] : t.approval?.status === 'refusee' ? [{ label: 'Ajouter un autre devis', primary: true, run: () => setSheet('devis') }] : [{ label: 'Relancer le propriétaire', primary: true, run: remindOwner }]
      case 'programme':
        return [
          { label: 'Intervention commencée', primary: true, run: () => (s.setTicketStage(t.id, 'en_cours'), toast('Intervention en cours')) },
          { label: 'Reporter le rendez-vous', run: () => setSheet('planifier') },
        ]
      case 'en_cours':
        return [{ label: 'Marquer comme résolu', primary: true, run: () => setSheet('resolu') }]
      case 'resolu':
        return [{ label: 'Enregistrer la facture et clôturer', primary: true, run: () => setSheet('facture') }]
      default:
        return []
    }
  })()

  return (
    <>
      <Header onBack={onBack} title={t.title} sub={place(t.lotId)} />
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4 pb-10">
        <div className="rounded-[22px] bg-white p-4 shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between">
            <Status tone={t.stage === 'termine' || t.stage === 'resolu' ? 'ok' : t.urgency === 'urgent' ? 'crit' : 'brand'}>{TICKET_STAGE[t.stage].agency}</Status>
            <span className="text-[12px] text-faint">
              {t.category} · {fmtDayMonth(t.reported)}
            </span>
          </div>
          <div className="mt-3 flex gap-1">
            {STAGE_ORDER.map((st, i) => (
              <span key={st} className={cn('h-1.5 flex-1 rounded-full', i <= idx ? 'bg-brand' : 'bg-line')} />
            ))}
          </div>
          <div className="mt-3 text-[13.5px] leading-relaxed text-body">{t.description}</div>
          {!!t.photos && (
            <div className="mt-3 flex items-center gap-2">
              {Array.from({ length: Math.min(t.photos, 3) }).map((_, i) => (
                <span key={i} className="flex h-12 w-12 items-center justify-center rounded-xl bg-mist text-faint">
                  <Image size={16} />
                </span>
              ))}
              <span className="text-[12px] text-muted">{t.photos} photo{t.photos > 1 ? 's' : ''}</span>
            </div>
          )}
        </div>

        {na ? (
          <div className="rounded-[22px] border border-brand/25 bg-frost/50 p-4">
            <div className="text-[11.5px] font-semibold tracking-[0.08em] text-electric uppercase">Prochaine action · {na.who === 'Propriétaire' && owner ? owner.name : na.who}</div>
            <div className="mt-1 text-[15.5px] font-bold">{na.label}</div>
            {na.due && <div className={cn('text-[12.5px]', na.due < TODAY ? 'font-semibold text-crit' : 'text-muted')}>{na.due < TODAY ? 'En retard' : na.due === TODAY ? 'Aujourd’hui' : `Avant le ${fmtDate(na.due)}`}</div>}
            {t.stage === 'qualifier' && (
              <div className="mt-3 space-y-3">
                <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
                  {CATS.map((c) => (
                    <button key={c} onClick={() => s.updateTicket(t.id, { category: c }, `Catégorie : ${c}`)} className={cn('h-9 shrink-0 rounded-full border px-3 text-[12.5px] font-semibold', t.category === c ? 'border-brand bg-white text-electric' : 'border-line bg-white/70')}>
                      {c}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(['normal', 'urgent'] as const).map((u) => (
                    <button key={u} onClick={() => s.updateTicket(t.id, { urgency: u }, `Urgence : ${u === 'urgent' ? 'urgent' : 'normal'}`)} className={cn('h-10 rounded-xl border text-[13px] font-semibold', t.urgency === u ? (u === 'urgent' ? 'border-crit bg-crit-bg text-crit' : 'border-brand bg-white text-electric') : 'border-line bg-white/70')}>
                      {u === 'urgent' ? 'Urgent' : 'Normal'}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="mt-3 space-y-2">
              {actions.map((a) =>
                a.primary ? (
                  <Primary key={a.label} onClick={a.run}>
                    {a.label}
                  </Primary>
                ) : (
                  <Secondary key={a.label} onClick={a.run}>
                    {a.label}
                  </Secondary>
                ),
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-[20px] bg-ok-bg p-4 text-[13.5px] text-ok">
            Clôturé{t.invoice ? ` · facture ${eur(t.invoice.amount)} (${PAYER[t.invoice.payer ?? 'proprietaire'].toLowerCase()})` : ''}.
          </div>
        )}

        {t.slotProposal?.status === 'proposee' && <SlotCard t={t} />}
        {t.artisanReport && t.stage === 'resolu' && (
          <div className="rounded-[20px] bg-ok-bg p-4 text-[13px] text-body">
            <b className="text-ok">Fin des travaux signalée par l’artisan</b> · {t.artisanReport.photos} photo(s){t.artisanReport.invoice ? ` · facture ${eur(t.artisanReport.invoice.amount)}` : ''}
          </div>
        )}
        {sugg.map((x) => (
          <div key={x.key} className="rounded-[18px] border border-line bg-white p-3.5">
            <div className="text-[13px] font-semibold">💡 {x.title}</div>
            <div className="text-[12px] text-muted">{x.detail}</div>
            {x.apply && (
              <button onClick={() => (s.updateTicket(t.id, x.apply!.patch, x.apply!.log), toast('Suggestion appliquée'))} className="mt-2 text-[12.5px] font-semibold text-brand">
                {x.apply.label}
              </button>
            )}
          </div>
        ))}

        {t.intervention && (
          <div className="rounded-[20px] bg-white p-4 shadow-[var(--shadow-card)]">
            <div className="flex items-center gap-2 text-[12px] font-semibold tracking-wide text-muted uppercase">
              <CalendarClock size={14} /> Rendez-vous
            </div>
            <div className="mt-1 text-[15px] font-bold">
              {fmtDate(t.intervention.date, 'long')} · {t.intervention.time.replace(':', ' h ')}
            </div>
            <div className="text-[12.5px] text-muted">
              {pv?.company}
              {t.intervention.technician ? ` · ${t.intervention.technician}` : ''}
              {t.intervention.postponed ? ` · reporté ${t.intervention.postponed} fois` : ''}
            </div>
            {t.intervention.instructions && <div className="mt-1 text-[12.5px] text-body">Consignes : {t.intervention.instructions}</div>}
          </div>
        )}

        {!!t.quotes?.length && (
          <div className="overflow-hidden rounded-[20px] bg-white shadow-[var(--shadow-card)]">
            <div className="px-4 pt-3 text-[12px] font-semibold tracking-wide text-muted uppercase">Devis</div>
            {t.quotes.map((x, i) => (
              <button key={i} disabled={x.status === 'refuse' || t.stage === 'termine'} onClick={() => s.updateTicket(t.id, { chosen: i }, `Devis retenu : ${x.supplier}`)} className={cn('flex w-full items-center gap-3 border-b border-line px-4 py-3 text-left last:border-0', x.status === 'refuse' && 'opacity-50')}>
                <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2', i === t.chosen ? 'border-brand bg-brand text-white' : 'border-line-strong')}>{i === t.chosen && <Check size={11} strokeWidth={3} />}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold">{x.supplier}</span>
                  <span className="block truncate text-[11.5px] text-muted">
                    {x.delay ? `délai ${x.delay}` : ''}
                    {x.file ? ` · ${x.file}` : ''}
                    {x.status === 'refuse' ? ' · refusé' : x.status === 'valide' ? ' · validé' : ''}
                  </span>
                </span>
                <span className="num text-[14.5px] font-bold">{eur(x.amount)}</span>
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-3 gap-2">
          {tenant?.phone && (
            <a href={`tel:${tenant.phone}`} className="flex flex-col items-center gap-1 rounded-[18px] bg-white py-3 text-[11.5px] font-semibold shadow-[var(--shadow-card)]">
              <Phone size={16} className="text-brand" /> Locataire
            </a>
          )}
          {pv && (
            <a href={`tel:${pv.phone}`} className="flex flex-col items-center gap-1 rounded-[18px] bg-white py-3 text-[11.5px] font-semibold shadow-[var(--shadow-card)]">
              <Wrench size={16} className="text-brand" /> Prestataire
            </a>
          )}
          <button onClick={() => setSheet('note')} className="flex flex-col items-center gap-1 rounded-[18px] bg-white py-3 text-[11.5px] font-semibold shadow-[var(--shadow-card)]">
            <MessageCircle size={16} className="text-brand" /> Note
          </button>
        </div>

        <div className="rounded-[20px] bg-white p-4 shadow-[var(--shadow-card)]">
          <div className="text-[12px] font-semibold tracking-wide text-muted uppercase">Informés</div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {(['locataire', 'proprietaire'] as const).map((r) => {
              const n = informed.find((x) => x.role === r)
              return (
                <span key={r} className={cn('rounded-full px-2.5 py-1 text-[11.5px] font-semibold', n ? 'bg-ok-bg text-ok' : 'bg-mist text-faint')}>
                  {r === 'locataire' ? 'Locataire' : 'Propriétaire'}
                  {n ? ` · ${n.title.toLowerCase()}` : ''}
                </span>
              )
            })}
          </div>
          <div className="mt-3 text-[12px] font-semibold tracking-wide text-muted uppercase">Historique</div>
          <div className="mt-1.5 space-y-1.5">
            {[...t.log]
              .reverse()
              .slice(0, 5)
              .map((l, i) => (
                <div key={i} className="text-[12.5px]">
                  <span className="text-faint">{fmtDayMonth(l.date)} · </span>
                  {l.label}
                </div>
              ))}
          </div>
        </div>
      </div>

      <RequestSheet t={t} open={sheet === 'demande'} onClose={() => setSheet(null)} onAddQuote={() => setSheet('devis')} />
      <QuoteSheet t={t} open={sheet === 'devis'} onClose={() => setSheet(null)} />
      <ScheduleSheet t={t} open={sheet === 'planifier'} onClose={() => setSheet(null)} />
      <ResolveSheet t={t} open={sheet === 'resolu'} onClose={() => setSheet(null)} />
      <InvoiceSheet t={t} open={sheet === 'facture'} onClose={() => setSheet(null)} />
      <NoteSheet t={t} open={sheet === 'note'} onClose={() => setSheet(null)} />
      <LinkSheet t={t} open={sheet === 'lien'} onClose={() => setSheet(null)} />
      {b && null}
    </>
  )
}

// ── Demander un devis ─────────────────────────────────────────────
function RequestSheet({ t, open, onClose, onAddQuote }: { t: Ticket; open: boolean; onClose: () => void; onAddQuote: () => void }) {
  const s = useStore()
  const place = usePlace()
  const [ids, setIds] = useState<string[]>([])
  const list = [...s.providers].sort((a, b) => Number(b.trade === t.category) - Number(a.trade === t.category))
  const lot = s.lots.find((l) => l.id === t.lotId)!
  const b = s.buildings.find((x) => x.id === lot.buildingId)!
  const text = `Bonjour,\nPourriez-vous nous adresser un devis pour : ${t.title}.\n${b.name}, ${b.address} · appartement ${lot.number}, ${lot.floor}e étage.\n${t.description}\n${t.photos ? `${t.photos} photo(s) disponibles.` : ''}\nMerci de préciser votre délai d’intervention.\n${s.agency.name} · ${s.agency.phone}`
  const send = async () => {
    const names = ids.map((id) => s.providers.find((p) => p.id === id)?.company).join(', ')
    s.setTicketStage(t.id, 'devis', undefined, `Devis demandé à ${names} depuis le téléphone`)
    setIds([])
    onClose()
    const how = await shareText('Demande de devis', text)
    s.toast({ title: 'Demande de devis envoyée', description: how === 'share' ? names : `${names} · texte copié (envoi simulé)` })
  }
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Demander un devis"
      footer={
        <div className="space-y-2">
          <Primary disabled={!ids.length} onClick={send} icon={<Send size={16} />}>
            Envoyer la demande{ids.length > 1 ? ` à ${ids.length} prestataires` : ''}
          </Primary>
          <button onClick={() => (onClose(), onAddQuote())} className="w-full text-center text-[13px] font-semibold text-brand">
            J’ai déjà un devis : l’ajouter
          </button>
        </div>
      }
    >
      <div className="text-[13px] text-muted">{place(t.lotId)} · {t.category}</div>
      <div className="space-y-2">
        {list.map((p) => {
          const on = ids.includes(p.id)
          return (
            <button key={p.id} onClick={() => setIds(on ? ids.filter((x) => x !== p.id) : [...ids, p.id])} className={cn('flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left', on ? 'border-brand bg-frost/60' : 'border-line')}>
              <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2', on ? 'border-brand bg-brand text-white' : 'border-line-strong')}>{on && <Check size={11} strokeWidth={3} />}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold">{p.company}</span>
                <span className="block truncate text-[12px] text-muted">
                  {p.trade} · {p.contact}
                </span>
              </span>
            </button>
          )
        })}
      </div>
      <div className="rounded-2xl bg-mist p-3 text-[12px] leading-relaxed whitespace-pre-line text-body">{text}</div>
      <div className="text-[11.5px] text-faint">Envoi par SMS ou e-mail via le partage du téléphone ; sinon le texte est copié. Aucun envoi réel dans la maquette.</div>
    </BottomSheet>
  )
}

// ── Ajouter un devis reçu ─────────────────────────────────────────
function QuoteSheet({ t, open, onClose }: { t: Ticket; open: boolean; onClose: () => void }) {
  const s = useStore()
  const [f, setF] = useState({ providerId: '', amount: 0, delay: '', file: '', company: '' })
  const save = () => {
    let providerId = f.providerId
    let supplier = s.providers.find((p) => p.id === providerId)?.company ?? ''
    if (providerId === 'new') {
      providerId = s.addProvider({ company: f.company.trim(), contact: '', phone: '', email: '', trade: t.category })
      supplier = f.company.trim()
    }
    const file = f.file || `devis_${supplier.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.pdf`
    const quotes: Quote[] = [...(t.quotes ?? []), { supplier, providerId, amount: f.amount, delay: f.delay, file, date: TODAY, status: 'recu' }]
    s.setTicketStage(t.id, t.stage === 'validation' && t.approval?.status !== 'refusee' ? 'validation' : 'devis', { quotes, chosen: t.chosen !== undefined && t.quotes?.[t.chosen]?.status !== 'refuse' ? t.chosen : quotes.length - 1, files: [...(t.files ?? []), { name: file, kind: 'devis', date: TODAY }], ...(t.approval?.status === 'refusee' ? { approval: undefined } : {}) }, `Devis reçu (saisi sur le téléphone) : ${supplier} · ${eur(f.amount)}`)
    s.addEvent({ date: TODAY, lotId: t.lotId, kind: 'travaux', label: `Devis ${supplier} · ${eur(f.amount)} (${t.title})`, actor: s.team.find((m) => m.id === s.meId)?.name ?? 'Agence' })
    s.toast({ title: 'Devis enregistré', description: `${supplier} · ${eur(f.amount)}` })
    setF({ providerId: '', amount: 0, delay: '', file: '', company: '' })
    onClose()
  }
  return (
    <BottomSheet open={open} onClose={onClose} title="Devis reçu" footer={<Primary disabled={!f.providerId || !f.amount || (f.providerId === 'new' && f.company.trim().length < 2)} onClick={save}>Enregistrer le devis</Primary>}>
      <div>
        <L>Prestataire</L>
        <select value={f.providerId} onChange={(e) => setF({ ...f, providerId: e.target.value })} className={inputCls}>
          <option value="">Choisir…</option>
          {s.providers.map((p) => (
            <option key={p.id} value={p.id}>
              {p.company} · {p.trade}
            </option>
          ))}
          <option value="new">+ Nouveau prestataire</option>
        </select>
      </div>
      {f.providerId === 'new' && <input value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} placeholder="Nom de l’entreprise" className={inputCls} />}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <L>Montant TTC €</L>
          <input type="number" inputMode="decimal" value={f.amount || ''} onChange={(e) => setF({ ...f, amount: +e.target.value })} className={inputCls} />
        </div>
        <div>
          <L>Délai</L>
          <input value={f.delay} onChange={(e) => setF({ ...f, delay: e.target.value })} placeholder="48 h" className={inputCls} />
        </div>
      </div>
      <PhotoButton label="Le devis" file={f.file} onFile={(n) => setF({ ...f, file: n })} />
    </BottomSheet>
  )
}

// ── Planifier l'intervention : modalités pour l'artisan et le locataire ──
function ScheduleSheet({ t, open, onClose }: { t: Ticket; open: boolean; onClose: () => void }) {
  const s = useStore()
  const lot = s.lots.find((l) => l.id === t.lotId)!
  const b = s.buildings.find((x) => x.id === lot.buildingId)!
  const tenant = s.tenants.find((x) => x.id === lot.tenantId)
  const me = s.team.find((m) => m.id === s.meId)
  const q = chosenQuote(t)
  const iv0 = t.intervention
  const tenantName = tenant ? `${tenant.firstName} ${tenant.lastName}` : ''
  const ON_SITE = [
    { v: 'locataire', l: tenant ? `${tenant.firstName} sur place` : 'Locataire sur place', text: tenant ? `${tenantName} (locataire)` : 'Locataire' },
    { v: 'gardien', l: 'Le gardien ouvre', text: 'Le gardien de l’immeuble' },
    { v: 'agence', l: 'Clés à l’agence', text: `Clés à retirer à l’agence ${s.agency.name}` },
  ] as const
  const [f, setF] = useState({
    providerId: iv0?.providerId ?? q?.providerId ?? '',
    technician: iv0?.technician ?? '',
    date: iv0?.date ?? addDays(TODAY, 1),
    time: iv0?.time ?? '09:00',
    onSite: 'locataire' as (typeof ON_SITE)[number]['v'],
    instructions: iv0?.instructions ?? '',
    shareAccess: iv0?.shareAccess ?? false,
  })
  const pv = s.providers.find((p) => p.id === f.providerId)
  const when = `${fmtDate(f.date, 'long')} à ${f.time.replace(':', ' h ')}`
  const onSite = ON_SITE.find((o) => o.v === f.onSite)!.text
  const [tenantMsg, setTenantMsg] = useState<string | null>(null)
  const defaultTenantMsg = `Bonjour ${tenant?.firstName ?? ''}, ${pv?.company ?? 'le prestataire'} interviendra le ${when} pour « ${t.title} ». ${f.onSite === 'locataire' ? 'Merci d’être présent(e) ou de nous prévenir si le créneau ne convient pas.' : f.onSite === 'gardien' ? 'Le gardien lui ouvrira : votre présence n’est pas obligatoire.' : 'Il récupérera les clés à l’agence : votre présence n’est pas obligatoire.'}${f.instructions ? ` À savoir : ${f.instructions}` : ''}`
  const msg = tenantMsg ?? defaultTenantMsg
  const iv = { ...f, onSite, technician: f.technician || pv?.contact }
  const artisanText = interventionText({ t: { ...t, intervention: iv }, lot, building: b, tenant, provider: pv, agencyName: s.agency.name, agencyPhone: s.agency.phone, manager: me?.name })
  const days = [0, 1, 2, 3].map((d) => addDays(TODAY, d))
  const program = async () => {
    const rescheduled = !!iv0 && (t.stage === 'programme' || t.stage === 'en_cours')
    const postponed = rescheduled ? (iv0!.postponed ?? 0) + 1 : iv0?.postponed
    s.setTicketStage(t.id, 'programme', { intervention: { ...iv, postponed } }, `${rescheduled ? 'Intervention reportée' : 'Intervention planifiée'} depuis le téléphone · ${pv?.company} · ${when}${f.shareAccess ? ' · code d’accès transmis' : ''}`)
    if (tenant) s.postMessage(tenant.id, 'locataire', { from: 'agence', text: msg, date: TODAY, at: 'À l’instant', meta: { ticketId: t.id } })
    s.addEvent({ date: TODAY, lotId: t.lotId, kind: 'travaux', label: `Intervention ${pv?.company} ${rescheduled ? 'reportée au' : 'le'} ${fmtDate(f.date)} (${t.title})`, actor: me?.name ?? 'Agence' })
    setTenantMsg(null)
    onClose()
    s.toast({ title: rescheduled ? 'Rendez-vous reporté' : 'Intervention planifiée', description: 'Locataire prévenu dans son application · fiche prête pour l’artisan' })
    const how = await shareText(`Intervention ${t.title}`, artisanText)
    s.updateTicket(t.id, {}, `Fiche transmise à ${pv?.company}${how === 'share' ? '' : ' (texte copié, envoi simulé)'}`)
  }
  return (
    <BottomSheet open={open} onClose={onClose} title={iv0 && t.stage === 'programme' ? 'Reporter le rendez-vous' : 'Planifier l’intervention'} footer={<Primary disabled={!f.providerId} onClick={program} icon={<Send size={16} />}>Planifier et prévenir</Primary>}>
      <div>
        <L>Artisan</L>
        <select value={f.providerId} onChange={(e) => setF({ ...f, providerId: e.target.value, technician: '' })} className={inputCls}>
          <option value="">Choisir…</option>
          {[...s.providers]
            .sort((a, b) => Number(b.trade === t.category) - Number(a.trade === t.category))
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.company} · {p.trade}
              </option>
            ))}
        </select>
        {pv && <input value={f.technician} onChange={(e) => setF({ ...f, technician: e.target.value })} placeholder={`Technicien (ex. ${pv.contact})`} className={cn(inputCls, 'mt-2')} />}
      </div>
      <div>
        <L>Jour</L>
        <div className="grid grid-cols-4 gap-2">
          {days.map((d, i) => (
            <button key={d} onClick={() => setF({ ...f, date: d })} className={cn('rounded-2xl border py-2 text-center', f.date === d ? 'border-brand bg-frost text-electric' : 'border-line')}>
              <span className="block text-[11px] font-semibold">{i === 0 ? 'Auj.' : i === 1 ? 'Demain' : new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short' })}</span>
              <span className="block text-[15px] font-bold">{fmtDayMonth(d).split(' ')[0]}</span>
            </button>
          ))}
        </div>
        <input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} className={cn(inputCls, 'mt-2')} />
      </div>
      <div>
        <L>Heure</L>
        <div className="flex flex-wrap gap-2">
          {['08:00', '09:00', '10:30', '14:00', '16:00', '18:00'].map((h) => (
            <button key={h} onClick={() => setF({ ...f, time: h })} className={cn('h-10 rounded-full border px-3.5 text-[13.5px] font-semibold', f.time === h ? 'border-brand bg-frost text-electric' : 'border-line')}>
              {h.replace(':', ' h ')}
            </button>
          ))}
          <input type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} className="h-10 rounded-full border border-line px-3 text-[13.5px]" />
        </div>
      </div>
      <Chips label="Accès au logement" options={ON_SITE.map((o) => ({ v: o.v, l: o.l }))} value={f.onSite} onChange={(v) => setF({ ...f, onSite: v })} />
      {b.access?.digicode && (
        <label className="flex items-start gap-3 rounded-2xl border border-line p-3.5">
          <input type="checkbox" checked={f.shareAccess} onChange={(e) => setF({ ...f, shareAccess: e.target.checked })} className="mt-1 accent-[#1f6bff]" />
          <span className="text-[13px]">
            <span className="flex items-center gap-1.5 font-semibold">
              <KeyRound size={13} /> Donner le code d’accès à l’artisan
            </span>
            <span className="block text-[12px] text-muted">{f.shareAccess ? `Code ${b.access.digicode} ajouté à sa fiche uniquement` : 'Masqué par défaut, jamais envoyé au locataire'}</span>
          </span>
        </label>
      )}
      <div>
        <L>Consignes</L>
        <textarea value={f.instructions} onChange={(e) => setF({ ...f, instructions: e.target.value })} rows={2} placeholder="Ex. couper l’eau avant, protéger le parquet" className="w-full rounded-2xl border border-line-strong px-4 py-3 text-[14.5px] outline-none focus:border-brand" />
      </div>
      <div>
        <L>Message au locataire (dans son application)</L>
        <textarea value={msg} onChange={(e) => setTenantMsg(e.target.value)} rows={4} className="w-full rounded-2xl border border-line-strong bg-ok-bg/30 px-4 py-3 text-[13.5px] outline-none focus:border-brand" />
      </div>
      <div>
        <L>Fiche pour l’artisan (SMS ou e-mail)</L>
        <div className="rounded-2xl bg-mist p-3 text-[12px] leading-relaxed whitespace-pre-line text-body">{artisanText}</div>
        <button onClick={async () => s.toast({ title: (await shareText('Intervention', artisanText)) === 'none' ? 'Copie impossible' : 'Fiche prête à envoyer', description: 'Partage du téléphone ou texte copié' })} className="mt-2 flex items-center gap-1.5 text-[12.5px] font-semibold text-brand">
          <ClipboardCopy size={13} /> Copier ou partager seulement la fiche
        </button>
      </div>
    </BottomSheet>
  )
}

// ── Résolu, facture, note ─────────────────────────────────────────
function ResolveSheet({ t, open, onClose }: { t: Ticket; open: boolean; onClose: () => void }) {
  const s = useStore()
  const [r, setR] = useState('')
  const [photo, setPhoto] = useState('')
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Intervention terminée"
      footer={
        <Primary
          onClick={() => {
            s.setTicketStage(t.id, 'resolu', { resolution: r.trim() || undefined, files: photo ? [...(t.files ?? []), { name: photo, kind: 'photo', date: TODAY }] : t.files }, `Résolu (constaté sur le téléphone)${r.trim() ? ` : ${r.trim()}` : ''}`)
            s.toast({ title: 'Marqué comme résolu', description: 'Locataire et propriétaire prévenus' })
            onClose()
          }}
        >
          Valider
        </Primary>
      }
    >
      <div>
        <L>Solution apportée</L>
        <textarea value={r} onChange={(e) => setR(e.target.value)} rows={3} placeholder="Ex. siphon remplacé, joints refaits" className="w-full rounded-2xl border border-line-strong px-4 py-3 text-[14.5px] outline-none focus:border-brand" />
      </div>
      <PhotoButton label="Le résultat" file={photo} onFile={setPhoto} />
    </BottomSheet>
  )
}

function InvoiceSheet({ t, open, onClose }: { t: Ticket; open: boolean; onClose: () => void }) {
  const s = useStore()
  const q = chosenQuote(t)
  const [f, setF] = useState({ amount: t.artisanReport?.invoice?.amount ?? q?.amount ?? 0, file: t.artisanReport?.invoice?.file ?? '', payer: 'proprietaire' as keyof typeof PAYER })
  const close = () => {
    const lot = s.lots.find((l) => l.id === t.lotId)!
    const pv = s.providers.find((p) => p.id === (t.intervention?.providerId ?? q?.providerId))
    const file = f.file || `facture_${(pv?.company ?? 'prestataire').toLowerCase().replace(/[^a-z0-9]+/g, '_')}.pdf`
    s.addExpense({ lotId: t.lotId, ownerId: lot.ownerId, label: t.title, supplier: pv?.company ?? q?.supplier ?? 'Prestataire', amount: f.amount, date: TODAY, nature: f.payer, ticketId: t.id })
    s.setTicketStage(t.id, 'termine', { cost: f.amount, invoice: { amount: f.amount, date: TODAY, file, providerId: pv?.id, payer: f.payer }, files: [...(t.files ?? []), { name: file, kind: 'facture', date: TODAY }] }, `Facture enregistrée sur le téléphone · ${eur(f.amount)} (${PAYER[f.payer].toLowerCase()}) · clôturé`)
    s.addEvent({ date: TODAY, lotId: t.lotId, kind: 'travaux', label: `${t.title} · clôturé (${eur(f.amount)})`, actor: s.team.find((m) => m.id === s.meId)?.name ?? 'Agence' })
    s.toast({ title: 'Incident clôturé', description: 'Facture enregistrée en comptabilité' })
    onClose()
  }
  return (
    <BottomSheet open={open} onClose={onClose} title="Facture finale" footer={<Primary disabled={!f.amount} onClick={close}>Enregistrer et clôturer</Primary>}>
      <PhotoButton label="La facture" file={f.file} onFile={(n) => setF({ ...f, file: n })} />
      <div>
        <L>Montant TTC €</L>
        <input type="number" inputMode="decimal" value={f.amount || ''} onChange={(e) => setF({ ...f, amount: +e.target.value })} className={inputCls} />
        {q && f.amount > 0 && f.amount !== q.amount && <div className="mt-1 text-[12px] text-warn">Écart avec le devis : {eur(f.amount - q.amount)}</div>}
      </div>
      <Chips label="Qui la supporte ?" options={(['proprietaire', 'recuperable', 'agence'] as const).map((k) => ({ v: k, l: PAYER[k] }))} value={f.payer} onChange={(v) => setF({ ...f, payer: v })} />
      <div className="text-[12px] text-faint">{{ proprietaire: 'Déduite du prochain reversement du propriétaire.', recuperable: 'Charge récupérable, refacturée au locataire à la régularisation.', agence: 'Frais de l’agence : le propriétaire n’est pas touché.' }[f.payer]}</div>
    </BottomSheet>
  )
}

function NoteSheet({ t, open, onClose }: { t: Ticket; open: boolean; onClose: () => void }) {
  const s = useStore()
  const [n, setN] = useState('')
  return (
    <BottomSheet open={open} onClose={onClose} title="Note ou décision" footer={<Primary disabled={!n.trim()} onClick={() => (s.updateTicket(t.id, {}, `Commentaire : ${n.trim()}`), setN(''), onClose())}>Ajouter à l’historique</Primary>}>
      <textarea value={n} onChange={(e) => setN(e.target.value)} rows={4} placeholder="Ex. le locataire préfère un passage après 17 h" className="w-full rounded-2xl border border-line-strong px-4 py-3 text-[14.5px] outline-none focus:border-brand" />
      <div className="flex items-center gap-1.5 text-[12px] text-faint">
        <FileText size={12} /> Visible uniquement par l’agence.
      </div>
    </BottomSheet>
  )
}

// ── Portail artisan depuis le téléphone ───────────────────────────
function LinkSheet({ t, open, onClose }: { t: Ticket; open: boolean; onClose: () => void }) {
  const s = useStore()
  const lot = s.lots.find((l) => l.id === t.lotId)!
  const b = s.buildings.find((x) => x.id === lot.buildingId)!
  const [pid, setPid] = useState(t.intervention?.providerId ?? chosenQuote(t)?.providerId ?? s.providers.find((p) => p.trade === t.category)?.id ?? '')
  const [share, setShare] = useState({ accessCode: false, tenantContact: true })
  const send = async () => {
    const token = s.createArtisanLink(t.id, pid, share)
    const pv = s.providers.find((p) => p.id === pid)
    const url = `${location.origin}${location.pathname}#/intervention/${token}`
    onClose()
    const how = await shareText('Intervention', `Bonjour, ${s.agency.name} vous confie une intervention : ${t.title}. Consultez-la, envoyez votre devis et proposez un créneau ici (sans compte) : ${url}`)
    s.toast({ title: 'Lien envoyé', description: how === 'share' ? pv?.company : `${pv?.company} · lien copié (SMS simulé)` })
  }
  return (
    <BottomSheet open={open} onClose={onClose} title="Lien d’intervention" footer={<Primary disabled={!pid} onClick={send} icon={<Send size={16} />}>Générer et envoyer</Primary>}>
      <div className="text-[13px] text-muted">L’artisan consulte l’intervention, dépose son devis et propose un créneau, sans créer de compte. Tout arrive ici automatiquement.</div>
      <select value={pid} onChange={(e) => setPid(e.target.value)} className={inputCls}>
        <option value="">Choisir l’artisan…</option>
        {[...s.providers]
          .sort((a, c) => Number(c.trade === t.category) - Number(a.trade === t.category))
          .map((p) => (
            <option key={p.id} value={p.id}>
              {p.company} · {p.trade}
            </option>
          ))}
      </select>
      <label className="flex items-center gap-3 text-[13.5px]">
        <input type="checkbox" checked={share.tenantContact} onChange={(e) => setShare({ ...share, tenantContact: e.target.checked })} className="accent-[#1f6bff]" />
        Prénom et téléphone du locataire
      </label>
      {b.access?.digicode && (
        <label className="flex items-center gap-3 text-[13.5px]">
          <input type="checkbox" checked={share.accessCode} onChange={(e) => setShare({ ...share, accessCode: e.target.checked })} className="accent-[#1f6bff]" />
          Code d’accès de l’immeuble
        </label>
      )}
      <div className="text-[11.5px] text-faint">Jamais affichés : propriétaire, loyers, autres devis, notes internes.</div>
    </BottomSheet>
  )
}

function SlotCard({ t }: { t: Ticket }) {
  const s = useStore()
  const p = t.slotProposal!
  const pv = s.providers.find((x) => x.id === p.providerId)
  const q = chosenQuote(t)
  const needsOwner = !!q && q.amount > OWNER_THRESHOLD && q.status !== 'valide' && t.approval?.status !== 'acceptee'
  const selfValidate = !!q && q.amount <= OWNER_THRESHOLD && q.status !== 'valide'
  return (
    <div className="rounded-[22px] border border-warn/30 bg-warn-bg/70 p-4">
      <div className="text-[11.5px] font-semibold tracking-[0.08em] text-warn uppercase">Créneau proposé par l’artisan</div>
      <div className="mt-1 text-[15px] font-bold">
        {pv?.company} · {fmtDate(p.date, 'long')} à {p.time.replace(':', ' h ')}
      </div>
      {p.note && <div className="text-[12.5px] text-muted">« {p.note} »</div>}
      <div className="mt-3 space-y-2">
        {needsOwner ? (
          <Secondary onClick={() => (s.setTicketStage(t.id, 'validation', { approval: { status: 'demandee', requestedAt: TODAY } }, `Validation demandée au propriétaire : ${q!.supplier} · ${eur(q!.amount)}`), s.toast({ title: 'Validation demandée au propriétaire' }))}>
            {t.approval?.status === 'demandee' ? 'Validation du propriétaire en attente' : 'Devis > seuil : demander au propriétaire'}
          </Secondary>
        ) : (
          <Primary
            onClick={() => {
              if (selfValidate) s.updateTicket(t.id, { quotes: t.quotes?.map((x, i) => (i === t.chosen ? { ...x, status: 'valide' } : x)) }, `Devis ${q!.supplier} validé par l’agence (sous le seuil)`)
              s.answerSlot(t.id, true)
              s.toast({ title: 'Créneau confirmé', description: 'Artisan, locataire et propriétaire prévenus' })
            }}
          >
            {selfValidate ? 'Valider le devis et confirmer' : 'Confirmer le créneau'}
          </Primary>
        )}
        <Secondary onClick={() => (s.answerSlot(t.id, false), s.toast({ title: 'Autre créneau demandé' }))}>Demander un autre créneau</Secondary>
      </div>
    </div>
  )
}
