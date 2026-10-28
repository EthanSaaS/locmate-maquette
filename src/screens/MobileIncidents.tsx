import { AnimatePresence, motion, useDragControls } from 'motion/react'
import { ArrowLeft, CalendarClock, Camera, Check, ChevronRight, ClipboardCopy, Droplets, FileText, Flame, HelpCircle, Image, KeyRound, MessageCircle, Microwave, Phone, Plus, Search, Send, Wind, Wrench, X, Zap } from 'lucide-react'
import { demoPhoto } from '../data/growth'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { DAY_PART, HOLDER_LABEL, STAGE_ORDER, TICKET_STAGE, type DayPart, type InsuranceClaim, type Quote, type Ticket, stageText } from '../data/extra'
import { TODAY, addDays } from '../data/seed'
import { eur, fmtDate, fmtDayMonth } from '../lib/format'
import { OWNER_THRESHOLD, chosenQuote, guessCategory, interventionText, nextAction, suggestions } from '../lib/incidents'
import { useCan, useStore, useIncidentCaps } from '../store/store'
import { Status, cn } from '../ui/kit'
import { IncidentTimeline, PhaseBar } from '../ui/IncidentKit'
import { SwipeRow } from '../ui/Motion'
import { readPhoto, useDictation } from './Visite'
import type { Inspection } from '../data/extra'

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
type IncFilter = 'traiter' | 'encours' | 'termines'
const whoLabel: Record<string, string> = { Agence: 'vous', Prestataire: 'l’artisan', Propriétaire: 'le propriétaire', Locataire: 'le locataire' }
export function IncidentsTab({ onOpen, onNew }: { onOpen: (id: string, tab?: 'artisan') => void; onNew: () => void }) {
  const tickets = useStore((s) => s.tickets)
  const notifs = useStore((s) => s.notifications)
  const archived = useStore((s) => s.archivedTickets)
  const archive = useStore((s) => s.archiveTicket)
  const toast = useStore((s) => s.toast)
  const place = usePlace()
  const [f, setF] = useState<IncFilter>('traiter')
  const [showArchived, setShowArchived] = useState(false)
  const groups: Record<IncFilter, Ticket[]> = {
    traiter: tickets.filter((t) => t.stage !== 'termine' && nextAction(t)?.who === 'Agence').sort((a, b) => Number(b.urgency === 'urgent') - Number(a.urgency === 'urgent')),
    encours: tickets.filter((t) => t.stage !== 'termine' && nextAction(t)?.who !== 'Agence'),
    termines: tickets.filter((t) => t.stage === 'termine' && !archived.includes(t.id)),
  }
  const archivedList = tickets.filter((t) => t.stage === 'termine' && archived.includes(t.id))
  const list = showArchived && f === 'termines' ? archivedList : groups[f]
  const week = tickets.filter((t) => t.intervention && (t.stage === 'programme' || t.stage === 'en_cours') && t.intervention.date >= TODAY && t.intervention.date <= addDays(TODAY, 7)).sort((a, b) => a.intervention!.date.localeCompare(b.intervention!.date))
  const step = (t: Ticket) => {
    const na = nextAction(t)
    if (t.handledBy === 'assurance') return { dot: 'bg-[#7c3aed]', text: 'Géré par l’assurance', who: 'vous suivez' }
    if ((t.stage === 'programme' || t.stage === 'en_cours') && t.intervention) return { dot: 'bg-ok', text: `Intervention ${fmtDate(t.intervention.date, 'long').replace(/ \d{4}$/, '')} à ${t.intervention.time.replace(':', ' h ')}`, who: '' }
    return { dot: t.urgency === 'urgent' ? 'bg-crit' : na?.who === 'Agence' ? 'bg-brand' : 'bg-warn', text: na?.label ?? stageText(t, 'agency'), who: na && na.who !== 'Agence' ? `attente de ${whoLabel[na.who] ?? na.who.toLowerCase()}` : '' }
  }
  return (
    <div data-testid="m-incidents">
      <div className="flex items-end justify-between gap-3 pt-5 pb-4 md:pt-14">
        <div className="text-[26px] leading-tight font-bold tracking-[-0.03em]">Incidents</div>
        <button onClick={onNew} className="btn-brand flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-bold text-white">
          <Camera size={16} /> Signaler
        </button>
      </div>
      <div className="flex gap-1.5" data-testid="m-inc-filters">
        {(
          [
            ['traiter', 'À traiter'],
            ['encours', 'En cours'],
            ['termines', 'Terminés'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} onClick={() => (setF(k), setShowArchived(false))} className={cn('h-9 flex-1 rounded-full text-[13px] font-semibold', f === k ? 'bg-navy text-white' : 'bg-white text-body shadow-[var(--shadow-card)]')}>
            {l} <span className={cn('ml-0.5 text-[11.5px]', f === k ? 'text-white/60' : 'text-faint')}>{groups[k].length}</span>
          </button>
        ))}
      </div>
      {showArchived && <div className="mt-3 text-[12.5px] font-semibold text-muted">Archivés · retirés du téléphone, toujours dans le logiciel</div>}
      <div className="mt-3 overflow-hidden rounded-[20px] bg-white shadow-[var(--shadow-card)]">
        {list.length === 0 && <div className="p-6 text-center text-[13.5px] text-muted">Rien ici pour l’instant.</div>}
        {list.map((t) => {
          const news = notifs.some((n) => n.role === 'agence' && !n.read && n.ticketId === t.id)
          if (f === 'termines') {
            const row = (
              <div className="flex items-center gap-3 border-b border-line bg-white px-4 py-3 last:border-0">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ok-bg text-ok">
                  <Check size={16} strokeWidth={2.6} />
                </span>
                <button onClick={() => onOpen(t.id)} className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-[14px] font-semibold">{t.title}</span>
                  <span className="block truncate text-[12px] text-muted">
                    {place(t.lotId)} · clôturé{t.invoice ? ` le ${fmtDayMonth(t.invoice.date)} · ${eur(t.invoice.amount)}` : ''}
                    {t.handledBy === 'assurance' ? ' · assurance' : ''}
                  </span>
                </button>
                {showArchived && (
                  <button onClick={() => (archive(t.id, false), toast({ title: 'Remis dans la liste' }))} className="text-[12.5px] font-semibold text-brand">
                    Restaurer
                  </button>
                )}
              </div>
            )
            return showArchived ? (
              <div key={t.id}>{row}</div>
            ) : (
              <SwipeRow key={t.id} label="Archiver" tone="bg-[#3a4356]" testId="m-inc-done" onSwipe={() => (archive(t.id, true), toast({ title: 'Archivé', description: 'Toujours visible au bureau et dans l’historique du bien' }))}>
                {row}
              </SwipeRow>
            )
          }
          const st = step(t)
          return (
            <button key={t.id} onClick={() => onOpen(t.id)} className="block w-full border-b border-line px-4 py-3.5 text-left last:border-0" data-testid="m-inc-row">
              <span className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1.5 text-[15px] font-bold">
                  {news && <span className="h-2 w-2 shrink-0 rounded-full bg-brand" />}
                  <span className="truncate">{t.title}</span>
                </span>
                {t.urgency === 'urgent' && t.stage !== 'resolu' && <Status tone="crit">Urgent</Status>}
              </span>
              <span className="block text-[12.5px] text-muted">{place(t.lotId)}</span>
              <span className="mt-2 flex items-center gap-2 text-[13px]">
                <span className={cn('h-2 w-2 shrink-0 rounded-full', st.dot)} />
                <span className="truncate font-semibold">{st.text}</span>
                {st.who && <span className="shrink-0 text-faint">· {st.who}</span>}
              </span>
            </button>
          )
        })}
      </div>
      {f === 'traiter' && week.length > 0 && (
        <div className="mt-3 flex items-center gap-2.5 rounded-2xl border border-dashed border-line-strong bg-white px-4 py-3 text-[13px] text-muted">
          <Check size={15} className="text-ok" /> {week.length} intervention{week.length > 1 ? 's' : ''} prévue{week.length > 1 ? 's' : ''} cette semaine · <b className="text-ink">{new Date(week[0].intervention!.date + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long' })} {week[0].intervention!.time.replace(':00', ' h').replace(':', ' h ')}</b>
        </div>
      )}
      {f === 'termines' && (
        <div className="mt-3 flex items-center justify-between text-[13px]">
          <span className="text-faint">{showArchived ? '' : 'Glissez ← pour archiver'}</span>
          <button onClick={() => setShowArchived(!showArchived)} className="font-semibold text-brand" data-testid="m-inc-archived">
            {showArchived ? 'Retour aux terminés' : `Archivés · ${archivedList.length}`}
          </button>
        </div>
      )}
    </div>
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
  const drag = useDragControls()
  return (
    <AnimatePresence>
      {open && (
        <div className="absolute inset-0 z-[70] flex flex-col justify-end">
          <motion.div className="absolute inset-0 bg-navy/30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 380, damping: 38 }} drag="y" dragListener={false} dragControls={drag} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.7 }} onDragEnd={(_, i) => (i.offset.y > 110 || i.velocity.y > 700) && onClose()} className="relative flex max-h-[90%] flex-col rounded-t-[28px] bg-white md:rounded-b-[46px]">
            <div onPointerDown={(e) => drag.start(e)} className="flex cursor-grab touch-none items-center justify-between px-5 pt-3 pb-2" data-testid="sheet-handle">
              <span className="mx-auto mb-1 h-1 w-10 rounded-full bg-line-strong" />
            </div>
            <div onPointerDown={(e) => drag.start(e)} className="flex touch-none items-center justify-between px-5 pb-3">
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

// ── Signaler sur place (comme le ferait un locataire) ─────────────
const PROBLEMS: { id: string; label: string; cat: Ticket['category']; icon: ReactNode; hint: string }[] = [
  { id: 'fuite', label: 'Fuite d’eau', cat: 'Plomberie', icon: <Droplets size={22} />, hint: 'Évier, WC, canalisation, infiltration' },
  { id: 'chauffage', label: 'Chauffage', cat: 'Chauffage', icon: <Flame size={22} />, hint: 'Chaudière, radiateur, eau chaude' },
  { id: 'electricite', label: 'Électricité', cat: 'Électricité', icon: <Zap size={22} />, hint: 'Prise, disjoncteur, éclairage' },
  { id: 'serrure', label: 'Porte, serrure', cat: 'Serrurerie', icon: <KeyRound size={22} />, hint: 'Clé, verrou, porte d’entrée' },
  { id: 'clim', label: 'Climatisation', cat: 'Climatisation', icon: <Wind size={22} />, hint: 'Ne refroidit plus, bruit, fuite' },
  { id: 'menuiserie', label: 'Fenêtre, volet', cat: 'Menuiserie', icon: <Wrench size={22} />, hint: 'Volet, fenêtre, placard' },
  { id: 'electromenager', label: 'Électroménager', cat: 'Électroménager', icon: <Microwave size={22} />, hint: 'Four, plaques, lave-linge' },
  { id: 'autre', label: 'Autre', cat: 'Autre', icon: <HelpCircle size={22} />, hint: 'Parties communes, autre problème' },
]

export function NewIncident({ onBack, onCreated, lotId: initialLot }: { onBack: () => void; onCreated: (id: string) => void; lotId?: string }) {
  const s = useStore()
  const place = usePlace()
  const camera = useRef<HTMLInputElement>(null)
  const [step, setStep] = useState(initialLot ? 1 : 0)
  const [q, setQ] = useState('')
  const [lotId, setLotId] = useState(initialLot ?? '')
  const [pb, setPb] = useState<(typeof PROBLEMS)[number] | null>(null)
  const [desc, setDesc] = useState('')
  const [urgent, setUrgent] = useState(false)
  const [photos, setPhotos] = useState<string[]>([])
  const norm = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const results = q.length > 1 ? s.lots.filter((l) => norm(place(l.id)).includes(norm(q))).slice(0, 6) : []
  const addPhotos = (files: FileList | null) => {
    for (const f of Array.from(files ?? []).slice(0, 6)) {
      const r = new FileReader()
      r.onload = () => setPhotos((p) => [...p, String(r.result)])
      r.readAsDataURL(f)
    }
  }
  const send = () => {
    const id = `i${Date.now() % 100000}`
    const title = desc.trim() ? `${pb!.label} · ${desc.trim().split(/[.,\n]/)[0].slice(0, 48)}` : pb!.label
    s.addTicket({ id, lotId, title, category: pb!.cat, urgency: urgent ? 'urgent' : 'normal', stage: 'pris', reportedBy: 'Agence (constat sur place)', reported: TODAY, description: desc.trim() || `${pb!.label} constaté sur place par l’agence.`, photos: photos.length || undefined, files: photos.map((_, i) => ({ name: `constat_${i + 1}.jpg`, kind: 'photo' as const, date: TODAY })), log: [{ date: TODAY, label: `Constaté sur place par ${s.team.find((m) => m.id === s.meId)?.name}${photos.length ? ` · ${photos.length} photo(s)` : ''}` }] })
    s.toast({ title: 'Incident enregistré', description: 'Choisissez maintenant l’artisan ou demandez un devis' })
    onCreated(id)
  }
  const steps = ['Logement', 'Problème', 'Photos et détails']
  return (
    <>
      <Header onBack={step > (initialLot ? 1 : 0) ? () => setStep(step - 1) : onBack} title="Signaler sur place" sub={lotId ? place(lotId) : 'Constat de l’agence'} />
      <div className="flex shrink-0 gap-1.5 bg-white/90 px-5 py-2.5">
        {steps.map((x, i) => (
          <span key={x} className="flex-1">
            <span className={cn('block h-1.5 rounded-full', i <= step ? 'bg-brand' : 'bg-line')} />
            <span className={cn('mt-1 block text-[10.5px] font-semibold', i === step ? 'text-brand' : 'text-faint')}>{x}</span>
          </span>
        ))}
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5 pb-10">
        {step === 0 && (
          <>
            <div className="text-[22px] font-bold tracking-[-0.02em]">Où êtes-vous ?</div>
            <div className="relative">
              <Search size={16} className="absolute top-1/2 left-4 -translate-y-1/2 text-faint" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Immeuble ou numéro de lot" className={cn(inputCls, 'pl-10')} />
            </div>
            <div className="space-y-1.5">
              {results.map((l) => (
                <button key={l.id} onClick={() => (setLotId(l.id), setStep(1))} className="flex w-full items-center justify-between rounded-2xl bg-white px-4 py-3 text-left text-[14px] shadow-[var(--shadow-card)]">
                  {place(l.id)} <ChevronRight size={15} className="text-faint" />
                </button>
              ))}
            </div>
          </>
        )}
        {step === 1 && (
          <>
            <div className="text-[22px] font-bold tracking-[-0.02em]">Quel est le problème ?</div>
            <div className="grid grid-cols-2 gap-2.5">
              {PROBLEMS.map((x) => (
                <button key={x.id} onClick={() => (setPb(x), setStep(2))} className={cn('rounded-[20px] border bg-white p-4 text-left shadow-[var(--shadow-card)]', pb?.id === x.id ? 'border-brand' : 'border-transparent')}>
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-frost text-brand">{x.icon}</span>
                  <span className="mt-2 block text-[14px] font-semibold">{x.label}</span>
                  <span className="block text-[11.5px] leading-snug text-muted">{x.hint}</span>
                </button>
              ))}
            </div>
          </>
        )}
        {step === 2 && pb && (
          <>
            <div className="text-[22px] font-bold tracking-[-0.02em]">{pb.label}</div>
            <input ref={camera} type="file" accept="image/*" capture="environment" multiple className="hidden" onChange={(e) => addPhotos(e.target.files)} />
            <button onClick={() => camera.current?.click()} className="btn-brand flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-semibold text-white">
              <Camera size={18} /> Prendre une photo
            </button>
            {photos.length === 0 && (
              <button onClick={() => setPhotos([demoPhoto(pb.label, 205)])} className="-mt-2 w-full text-center text-[12px] font-semibold text-brand">
                Ajouter un visuel de démonstration
              </button>
            )}
            {photos.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {photos.map((src, i) => (
                  <div key={i} className="relative">
                    <img src={src} className="aspect-square w-full rounded-xl object-cover" />
                    <button onClick={() => setPhotos(photos.filter((_, j) => j !== i))} className="absolute top-1 right-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/50 text-white">
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div>
              <L>Ce que vous constatez</L>
              <textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={3} placeholder="Ex. trace d’humidité au plafond de la salle de bains, eau qui goutte" className="w-full rounded-2xl border border-line-strong bg-white px-4 py-3 text-[15px] outline-none focus:border-brand" />
            </div>
            <button onClick={() => setUrgent(!urgent)} className={cn('flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left', urgent ? 'border-crit bg-crit-bg' : 'border-line bg-white')}>
              <span className={cn('flex h-5 w-5 items-center justify-center rounded-md border-2', urgent ? 'border-crit bg-crit text-white' : 'border-line-strong')}>{urgent && <Check size={11} strokeWidth={3} />}</span>
              <span>
                <span className={cn('block text-[14px] font-semibold', urgent && 'text-crit')}>C’est urgent</span>
                <span className="block text-[12px] text-muted">Dégâts en cours, sécurité, logement inutilisable</span>
              </span>
            </button>
            <Primary onClick={send}>Enregistrer l’incident</Primary>
            <div className="text-center text-[11.5px] text-faint">L’incident rejoint le dossier du logement. Le locataire et le propriétaire seront prévenus aux étapes clés.</div>
          </>
        )}
      </div>
    </>
  )
}

// ── Fiche incident mobile : tout le circuit ───────────────────────
type SheetKind = null | 'demande' | 'devis' | 'planifier' | 'resolu' | 'facture' | 'note' | 'lien' | 'constat' | 'assurance' | 'clotureAssurance'

export function MobileTicket({ id, onBack, initialTab, constat }: { id: string; onBack: () => void; initialTab?: 'suivi' | 'devis' | 'artisan' | 'planning' | 'historique'; constat?: boolean }) {
  const s = useStore()
  const place = usePlace()
  const caps = useIncidentCaps()
  const canOwner = useCan('owner_portal') && caps.ownerApproval
  const [sheet, setSheet] = useState<SheetKind>(constat ? 'constat' : null)
  const [tab, setTab] = useState<'suivi' | 'devis' | 'artisan' | 'planning' | 'historique'>(initialTab ?? 'suivi')
  const t = s.tickets.find((x) => x.id === id)
  const sugg = useMemo(() => (t ? suggestions(t, s.tickets, s.providers, s.lots) : []), [t, s.tickets, s.providers, s.lots])
  // Ouvrir l'incident vaut lecture de ses notifications
  const unreadIds = s.notifications.filter((n) => n.role === 'agence' && !n.read && n.ticketId === id).map((n) => n.id).join(',')
  useEffect(() => {
    if (unreadIds) unreadIds.split(',').forEach((x) => s.readNotif(x))
  }, [unreadIds]) // eslint-disable-line react-hooks/exhaustive-deps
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
    if (t.handledBy === 'assurance' && t.stage !== 'termine')
      return [
        { label: 'Clôturer manuellement', primary: true, run: () => setSheet('clotureAssurance') },
        { label: 'Demander des nouvelles au locataire', run: () => (s.postIncidentMessage(t.id, 'agence', 'locataire', 'Bonjour, où en est le traitement par l’assurance ? Si le problème est réglé, touchez « Le problème est résolu » dans le suivi de votre demande.'), toast('Locataire relancé', 'Message dans son application')) },
        { label: 'Reprendre la gestion par l’agence', run: () => (s.setTicketStage(t.id, 'pris', { handledBy: 'agence' }, 'Gestion reprise par l’agence depuis le téléphone'), toast('Gestion reprise par l’agence')) },
      ]
    switch (t.stage) {
      case 'nouveau':
        return [{ label: 'L’agence gère : prendre en charge', primary: true, run: () => (s.setTicketStage(t.id, 'qualifier', undefined, `Pris en charge depuis le téléphone par ${s.team.find((m) => m.id === s.meId)?.name}`), toast('Pris en charge', 'Le locataire est prévenu')) }, { label: 'L’assurance gère : suivre seulement', run: () => setSheet('assurance') }]
      case 'qualifier':
        return [{ label: 'Qualifié : organiser', primary: true, run: () => (s.setTicketStage(t.id, 'pris', undefined, `Qualifié · ${t.category} · ${t.urgency === 'urgent' ? 'urgent' : 'normal'}`), toast('Incident qualifié')) }]
      case 'pris':
        return [
          ...(caps.artisanPortal ? [{ label: 'Envoyer un lien à l’artisan', primary: true, run: () => setSheet('lien') }] : []),
          { label: 'Demander un devis par SMS', primary: !caps.artisanPortal, run: () => setSheet('demande') },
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
              ...(caps.artisanPortal ? [{ label: 'Envoyer un lien à l’artisan', run: () => setSheet('lien') }] : []),
              { label: 'Relancer le prestataire', run: () => (s.updateTicket(t.id, {}, 'Prestataire relancé pour le devis (appel depuis le téléphone)'), toast('Relance notée')) },
            ]
      case 'validation':
        return t.approval?.status === 'acceptee' ? [{ label: 'Planifier l’intervention', primary: true, run: () => setSheet('planifier') }] : t.approval?.status === 'refusee' ? [{ label: 'Ajouter un autre devis', primary: true, run: () => setSheet('devis') }] : canOwner ? [{ label: 'Relancer le propriétaire', primary: true, run: remindOwner }] : [{ label: 'Valider le devis et planifier', primary: true, run: approveSelf }]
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

  const links = s.artisanLinks.filter((l) => l.ticketId === t.id)
  const portalNew = (t.quotes ?? []).filter((x) => x.source === 'portail' && x.status === 'recu').length + (t.slotProposal?.status === 'proposee' ? 1 : 0)
  const live = (t.quotes ?? []).filter((x) => x.status !== 'refuse')
  const cheapest = live.length > 1 ? Math.min(...live.map((x) => x.amount)) : undefined
  const linkUrl = (token: string) => `${location.origin}${location.pathname}#/intervention/${token}`
  const files = [...(t.files ?? [])]
  for (const x of t.quotes ?? []) if (x.file && !files.some((f) => f.name === x.file)) files.push({ name: x.file, kind: 'devis', date: x.date ?? t.reported })
  const card = 'rounded-[20px] bg-white p-4 shadow-[var(--shadow-card)]'
  const cap = 'text-[11.5px] font-semibold tracking-[0.08em] text-muted uppercase'

  return (
    <>
      <Header onBack={onBack} title={t.title} sub={place(t.lotId)} />
      <div className="no-scrollbar flex shrink-0 gap-1.5 overflow-x-auto border-b border-line bg-white/90 px-4 py-2.5">
        {(
          [
            ['suivi', 'Suivi', 0],
            ['devis', 'Devis', t.quotes?.length ?? 0],
            ...(caps.artisanPortal ? ([['artisan', 'Artisan', portalNew]] as const) : []),
            ['planning', 'Planning', 0],
            ['historique', 'Historique', 0],
          ] as const
        ).map(([k, l, n]) => (
          <button key={k} onClick={() => setTab(k)} className={cn('h-9 shrink-0 rounded-full px-3.5 text-[13px] font-semibold', tab === k ? 'bg-navy text-white' : 'bg-mist text-body')}>
            {l}
            {n > 0 && <span className={cn('ml-1 text-[11px]', tab === k ? 'text-white/70' : k === 'artisan' ? 'font-bold text-brand' : 'text-faint')}>{n}</span>}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4 pb-10">
        {tab === 'suivi' && (
          <>
            <div className={card}>
              <div className="flex items-center justify-between">
                <Status tone={t.stage === 'termine' || t.stage === 'resolu' ? 'ok' : t.urgency === 'urgent' ? 'crit' : 'brand'}>{stageText(t, 'agency')}</Status>
                <span className="text-[12px] text-faint">
                  {t.category} · {fmtDayMonth(t.reported)}
                </span>
              </div>
              <div className="mt-4">
                <PhaseBar t={t} />
              </div>
              <div className="mt-3 text-[13.5px] leading-relaxed text-body">{t.description}</div>
              <div className="mt-1 text-[12px] text-faint">Signalé par {tenant && t.reportedBy.startsWith('Locataire') ? `${tenant.firstName} ${tenant.lastName}` : t.reportedBy.toLowerCase()}</div>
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

            {/* Constat de l'agent sur place : prolonge l'incident, rien à ressaisir au bureau */}
            {t.inspection ? (
              <button onClick={() => setSheet('constat')} className={cn(card, 'w-full text-left')} data-testid="inspection-card">
                <div className="flex items-center justify-between">
                  <span className={cap}>Constat sur place · {fmtDayMonth(t.inspection.date)}</span>
                  <span className="text-[12px] font-semibold text-brand">Compléter</span>
                </div>
                <div className="mt-1.5 text-[13.5px] leading-snug">{t.inspection.observations}</div>
                {t.inspection.photos.length > 0 && (
                  <div className="mt-2 flex gap-1.5">
                    {t.inspection.photos.slice(0, 4).map((ph) => (
                      <img key={ph.id} src={ph.src} className="h-12 w-14 rounded-lg object-cover" />
                    ))}
                  </div>
                )}
                <div className="mt-2 flex flex-wrap gap-1.5 text-[11.5px] font-semibold">
                  <span className={cn('rounded-full px-2 py-0.5', t.inspection.severity === 'importante' ? 'bg-crit-bg text-crit' : t.inspection.severity === 'moderee' ? 'bg-warn-bg text-warn' : 'bg-mist text-body')}>Gravité {SEVERITY[t.inspection.severity].toLowerCase()}</span>
                  {t.inspection.urgent && <span className="rounded-full bg-crit-bg px-2 py-0.5 text-crit">Urgent</span>}
                  <span className="rounded-full bg-mist px-2 py-0.5 text-body">{OUTCOME[t.inspection.outcome]}</span>
                  {t.inspection.needsIntervention && <span className="rounded-full bg-frost px-2 py-0.5 text-electric">Intervention nécessaire</span>}
                </div>
                {t.inspection.recommendations && <div className="mt-1.5 text-[12.5px] text-muted">Suite : {t.inspection.recommendations}</div>}
              </button>
            ) : (
              t.stage !== 'termine' && (
                <button onClick={() => setSheet('constat')} className="flex w-full items-center gap-3 rounded-[20px] border border-dashed border-brand/40 bg-white px-4 py-3.5 text-left" data-testid="start-inspection">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-frost text-brand">
                    <Camera size={17} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14.5px] font-semibold">Je suis sur place : faire le constat</span>
                    <span className="block text-[12px] text-muted">Photos, gravité, zones touchées, suite à donner</span>
                  </span>
                  <ChevronRight size={15} className="text-faint" />
                </button>
              )
            )}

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
                  {actions.map((x) =>
                    x.primary ? (
                      <Primary key={x.label} onClick={x.run}>
                        {x.label}
                      </Primary>
                    ) : (
                      <Secondary key={x.label} onClick={x.run}>
                        {x.label}
                      </Secondary>
                    ),
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-[20px] bg-ok-bg p-4 text-[13.5px] text-ok">Clôturé{t.invoice ? ` · facture ${eur(t.invoice.amount)} (${PAYER[t.invoice.payer ?? 'proprietaire'].toLowerCase()})` : ''}.</div>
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

            <div className={card} data-testid="m-ticket-history">
              <div className={cap}>Historique</div>
              <div className="mt-3">
                <IncidentTimeline t={t} viewer="agence" next={nextAction(t)?.label} />
              </div>
            </div>
          </>
        )}

        {tab === 'devis' && (
          <>
            {!t.quotes?.length && <div className="rounded-[20px] bg-white p-6 text-center text-[13.5px] text-muted">Aucun devis pour l’instant.</div>}
            {live.length > 1 && <div className="px-1 text-[12.5px] text-muted">Comparaison de {live.length} devis · écart {eur(Math.max(...live.map((x) => x.amount)) - Math.min(...live.map((x) => x.amount)))}</div>}
            {(t.quotes ?? []).map((x, i) => {
              const sel = i === t.chosen
              return (
                <div key={i} className={cn('rounded-[20px] border p-4', x.status === 'refuse' ? 'border-line bg-mist/60 opacity-60' : sel ? 'border-brand bg-frost/50' : 'border-transparent bg-white shadow-[var(--shadow-card)]')}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[14.5px] font-semibold">{x.supplier}</div>
                      <div className="text-[11.5px] text-muted">
                        {x.date ? `reçu le ${fmtDayMonth(x.date)}` : ''}
                        {x.delay ? ` · délai ${x.delay}` : ''}
                      </div>
                      {x.file && <div className="mt-0.5 truncate text-[11.5px] text-electric">{x.file}</div>}
                    </div>
                    <div className="text-right">
                      <div className="num text-[16px] font-bold">{eur(x.amount)}</div>
                      <div className="text-[11px] font-semibold text-faint">{x.status === 'valide' ? 'Validé' : x.status === 'refuse' ? 'Refusé' : 'Reçu'}</div>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {sel && x.status !== 'refuse' && <Status tone="brand">Retenu</Status>}
                    {x.amount === cheapest && <Status tone="ok">Le moins cher</Status>}
                    {x.source === 'portail' && <Status tone="neutral">Via son lien</Status>}
                  </div>
                  {x.status !== 'refuse' && t.stage !== 'termine' && (
                    <div className="mt-3 flex gap-4 border-t border-line pt-2.5 text-[13px] font-semibold">
                      {!sel && (
                        <button onClick={() => s.updateTicket(t.id, { chosen: i }, `Devis retenu : ${x.supplier}`)} className="text-brand">
                          Retenir
                        </button>
                      )}
                      <button onClick={() => s.updateTicket(t.id, { quotes: t.quotes!.map((y, j) => (j === i ? { ...y, status: 'refuse' } : y)), ...(sel ? { chosen: t.quotes!.findIndex((y, j) => j !== i && y.status !== 'refuse') >= 0 ? t.quotes!.findIndex((y, j) => j !== i && y.status !== 'refuse') : undefined } : {}) }, `Devis refusé : ${x.supplier}`)} className="text-muted">
                        Refuser
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
            {t.approval && (
              <div className={cn('rounded-2xl px-4 py-3 text-[13px]', t.approval.status === 'acceptee' ? 'bg-ok-bg text-ok' : t.approval.status === 'refusee' ? 'bg-crit-bg text-crit' : 'bg-warn-bg text-warn')}>
                {t.approval.status === 'demandee' ? `Validation demandée au propriétaire le ${fmtDate(t.approval.requestedAt)}` : t.approval.status === 'acceptee' ? 'Devis validé par le propriétaire' : `Devis refusé par le propriétaire${t.approval.comment ? ` : « ${t.approval.comment} »` : ''}`}
                {t.approval.status === 'demandee' && canOwner && (
                  <button onClick={remindOwner} className="mt-1 block text-[12.5px] font-semibold underline">
                    Relancer le propriétaire
                  </button>
                )}
              </div>
            )}
            {q && !t.approval && q.status !== 'valide' && t.stage !== 'termine' && (q.amount > OWNER_THRESHOLD && canOwner ? <Primary onClick={askOwner}>Demander la validation du propriétaire</Primary> : <Primary onClick={approveSelf}>Valider le devis et planifier</Primary>)}
            {t.stage !== 'termine' && (
              <div className="grid grid-cols-2 gap-2">
                <Secondary onClick={() => setSheet('devis')} icon={<Plus size={15} />}>
                  Ajouter un devis
                </Secondary>
                <Secondary onClick={() => setSheet('demande')}>Demander par SMS</Secondary>
              </div>
            )}
            <div className="px-1 text-[11.5px] text-faint">{canOwner ? `Au-delà de ${eur(OWNER_THRESHOLD)}, l’accord du propriétaire est demandé (seuil de démonstration, à régler par mandat).` : `Au-delà de ${eur(OWNER_THRESHOLD)}, vérifiez l’accord du propriétaire prévu au mandat.`}</div>
          </>
        )}

        {tab === 'artisan' && caps.artisanPortal && (
          <>
            {t.slotProposal?.status === 'proposee' && <SlotCard t={t} />}
            {(t.quotes ?? []).some((x) => x.source === 'portail') && (
              <div className={card}>
                <div className={cap}>Reçu via le lien</div>
                {(t.quotes ?? [])
                  .filter((x) => x.source === 'portail')
                  .map((x, i) => (
                    <div key={i} className="mt-2 flex items-center justify-between text-[13.5px]">
                      <span className="min-w-0 truncate">Devis {x.supplier}</span>
                      <span className="num font-bold">{eur(x.amount)}</span>
                    </div>
                  ))}
                <button onClick={() => setTab('devis')} className="mt-2 text-[12.5px] font-semibold text-brand">
                  Comparer et valider →
                </button>
              </div>
            )}
            {t.artisanReport && (
              <div className="rounded-[20px] bg-ok-bg p-4 text-[13px] text-body">
                <b className="text-ok">Fin des travaux signalée le {fmtDayMonth(t.artisanReport.date)}</b> · {t.artisanReport.photos} photo(s){t.artisanReport.invoice ? ` · facture ${eur(t.artisanReport.invoice.amount)}` : ''}
                {t.stage === 'resolu' && (
                  <button onClick={() => setSheet('facture')} className="mt-2 block font-semibold text-brand">
                    Valider la clôture →
                  </button>
                )}
              </div>
            )}
            {links.map((l) => {
              const lp = s.providers.find((p) => p.id === l.providerId)
              return (
                <div key={l.token} className={cn(card, l.status !== 'actif' && 'opacity-55')}>
                  <div className="flex items-center justify-between">
                    <span className="text-[14px] font-semibold">{lp?.company}</span>
                    <Status tone={l.status !== 'actif' ? 'neutral' : l.openedAt ? 'ok' : 'brand'}>{l.status !== 'actif' ? 'Désactivé' : l.openedAt ? 'Ouvert' : 'Envoyé'}</Status>
                  </div>
                  <div className="mt-1 text-[11.5px] text-faint">
                    Envoyé le {fmtDayMonth(l.createdAt)} · valable jusqu’au {fmtDayMonth(l.expiresAt)}
                    {l.share.accessCode ? ' · code d’accès visible' : ''}
                  </div>
                  {l.status === 'actif' && (
                    <div className="mt-2 flex gap-4 text-[12.5px] font-semibold">
                      <button onClick={async () => toast((await shareText('Intervention', linkUrl(l.token))) === 'none' ? 'Copie impossible' : 'Lien prêt à renvoyer')} className="text-brand">
                        Renvoyer
                      </button>
                      <button onClick={() => s.revokeArtisanLink(l.token)} className="text-muted">
                        Désactiver
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
            {t.stage !== 'termine' && (
              <Primary onClick={() => setSheet('lien')} icon={<Send size={16} />}>
                {links.some((l) => l.status === 'actif') ? 'Envoyer un lien à un autre artisan' : 'Envoyer un lien à l’artisan'}
              </Primary>
            )}
            <div className="px-1 text-[11.5px] leading-relaxed text-faint">L’artisan ouvre le lien sans compte : il dépose son devis, propose un créneau et signale la fin des travaux. Tout arrive ici, avec une notification.</div>
          </>
        )}

        {tab === 'planning' && (
          <>
            {t.intervention ? (
              <div className={card}>
                <div className="flex items-center gap-2">
                  <CalendarClock size={15} className="text-brand" />
                  <span className={cap}>Rendez-vous</span>
                </div>
                <div className="mt-1 text-[16px] font-bold">
                  {fmtDate(t.intervention.date, 'long')} · {t.intervention.time.replace(':', ' h ')}
                </div>
                <div className="text-[12.5px] text-muted">
                  {pv?.company}
                  {t.intervention.technician ? ` · ${t.intervention.technician}` : ''}
                  {t.intervention.postponed ? ` · reporté ${t.intervention.postponed} fois` : ''}
                </div>
                {t.intervention.onSite && <div className="mt-1 text-[12.5px]">Sur place : {t.intervention.onSite}</div>}
                {t.intervention.instructions && <div className="text-[12.5px]">Consignes : {t.intervention.instructions}</div>}
                <div className="mt-1 flex items-center gap-1 text-[12px] text-muted">
                  <KeyRound size={12} /> {t.intervention.shareAccess ? 'Code d’accès transmis à l’artisan' : 'Code d’accès non transmis'}
                </div>
              </div>
            ) : (
              <div className="rounded-[20px] bg-white p-6 text-center text-[13.5px] text-muted">Aucun rendez-vous pour l’instant.</div>
            )}
            {t.stage !== 'termine' && t.stage !== 'resolu' && (
              <Primary onClick={() => setSheet('planifier')} icon={<CalendarClock size={16} />}>
                {t.intervention && (t.stage === 'programme' || t.stage === 'en_cours') ? 'Reporter le rendez-vous' : 'Planifier l’intervention'}
              </Primary>
            )}
            {t.intervention && (
              <Secondary
                icon={<ClipboardCopy size={15} />}
                onClick={async () => {
                  const how = await shareText('Intervention', interventionText({ t, lot, building: b, tenant, provider: pv, agencyName: s.agency.name, agencyPhone: s.agency.phone, manager: s.team.find((m) => m.id === s.meId)?.name }))
                  toast(how === 'none' ? 'Copie impossible' : 'Fiche prête à envoyer', 'Partage du téléphone ou texte copié')
                }}
              >
                Renvoyer la fiche à l’artisan
              </Secondary>
            )}
          </>
        )}

        {tab === 'historique' && (
          <>
            <div className={card}>
              <div className={cap}>Chronologie</div>
              <div className="mt-2 space-y-2.5">
                {[...t.log].reverse().map((l, i) => (
                  <div key={i} className="text-[13px] leading-snug">
                    <span className="text-faint">{fmtDayMonth(l.date)} · </span>
                    {l.label}
                  </div>
                ))}
              </div>
            </div>
            {files.length > 0 && (
              <div className={card}>
                <div className={cap}>Pièces</div>
                {files.map((f, i) => (
                  <div key={i} className="mt-2 flex items-center gap-2 text-[13px]">
                    <FileText size={14} className="text-brand" />
                    <span className="min-w-0 flex-1 truncate">{f.name}</span>
                    <span className="text-[11px] text-faint">{{ photo: 'Photo', devis: 'Devis', facture: 'Facture', autre: 'Autre' }[f.kind]}</span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <RequestSheet t={t} open={sheet === 'demande'} onClose={() => setSheet(null)} onAddQuote={() => setSheet('devis')} />
      <QuoteSheet t={t} open={sheet === 'devis'} onClose={() => setSheet(null)} />
      <ScheduleSheet t={t} open={sheet === 'planifier'} onClose={() => setSheet(null)} />
      <ResolveSheet t={t} open={sheet === 'resolu'} onClose={() => setSheet(null)} />
      <InvoiceSheet t={t} open={sheet === 'facture'} onClose={() => setSheet(null)} />
      <NoteSheet t={t} open={sheet === 'note'} onClose={() => setSheet(null)} />
      <InsurerSheet t={t} open={sheet === 'assurance'} onClose={() => setSheet(null)} />
      <FollowCloseSheet t={t} open={sheet === 'clotureAssurance'} onClose={() => setSheet(null)} />
      {caps.artisanPortal && <LinkSheet t={t} open={sheet === 'lien'} onClose={() => setSheet(null)} />}
      <ConstatSheet t={t} open={sheet === 'constat'} onClose={() => setSheet(null)} onRequest={() => setSheet(caps.artisanPortal ? 'lien' : 'demande')} artisanPortal={caps.artisanPortal} />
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
  const text = `Bonjour,\nPourriez-vous nous adresser un devis pour : ${t.title}.\n${b.name}, ${b.address} · appartement ${lot.number}, ${lot.floor}e étage.\n${t.description}\n${t.inspection ? `Constat sur place (${fmtDate(t.inspection.date)}) : ${t.inspection.observations}${t.inspection.zones.length ? ` · zones : ${t.inspection.zones.join(', ')}` : ''}${t.inspection.recommendations ? ` · ${t.inspection.recommendations}` : ''}\n` : ''}${t.photos ? `${t.photos} photo(s) disponibles.` : ''}\nMerci de préciser votre délai d’intervention.\n${s.agency.name} · ${s.agency.phone}`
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
const PARTS_ORDER: DayPart[] = ['matin', 'apresmidi', 'soir']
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
  const partOf = (h: string): DayPart => (h < '13:00' ? 'matin' : h < '18:00' ? 'apresmidi' : 'soir')
  const slots = (t.tenantSlots ?? []).filter((x) => x.date >= TODAY).sort((a, b) => a.date.localeCompare(b.date) || PARTS_ORDER.indexOf(a.part) - PARTS_ORDER.indexOf(b.part))
  const prop = t.slotProposal?.status === 'proposee' ? t.slotProposal : undefined
  const [mode, setMode] = useState<'slots' | 'free' | 'ask'>(slots.length || !iv0 ? 'slots' : 'free')
  const chosen = slots.find((x) => x.date === f.date && x.part === partOf(f.time))
  const defaultAsk = slots.length
    ? `Bonjour ${tenant?.firstName ?? ''}, l’artisan n’est pas disponible sur les moments que vous avez indiqués pour « ${t.title} ». Pourriez-vous nous donner d’autres disponibilités dans l’application, ou nous dire si un autre moment vous convient ? Merci.`
    : `Bonjour ${tenant?.firstName ?? ''}, pour organiser l’intervention « ${t.title} », pourriez-vous indiquer vos disponibilités dans l’application (rubrique Demandes) ? Merci.`
  const [askMsg, setAskMsg] = useState(defaultAsk)
  const ask = () => {
    s.postIncidentMessage(t.id, 'agence', 'locataire', askMsg)
    s.updateTicket(t.id, {}, slots.length ? 'Aucun créneau commun : autre moment demandé au locataire' : 'Disponibilités demandées au locataire')
    onClose()
    s.toast({ title: 'Message envoyé au locataire', description: 'Il répond dans son application · vous serez prévenu' })
  }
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
    <BottomSheet open={open} onClose={onClose} title={iv0 && t.stage === 'programme' ? 'Reporter le rendez-vous' : 'Planifier l’intervention'} footer={mode === 'ask' ? undefined : <Primary disabled={!f.providerId || (mode === 'slots' && !chosen)} onClick={program} icon={<Send size={16} />}>Planifier et prévenir</Primary>}>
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
      <div data-testid="m-schedule-slots">
        <L>Créneau · d’après les disponibilités du locataire</L>
        {slots.length > 0 && mode !== 'free' && (
          <>
            <div className="grid grid-cols-2 gap-2">
              {slots.map((x) => {
                const on = f.date === x.date && partOf(f.time) === x.part
                const isProp = prop && prop.date === x.date && partOf(prop.time) === x.part
                return (
                  <button key={x.date + x.part} onClick={() => (setMode('slots'), setF({ ...f, date: x.date, time: isProp ? prop!.time : DAY_PART[x.part].times[0] }))} className={cn('rounded-2xl border px-3 py-2.5 text-left', on ? 'border-brand bg-frost text-electric' : 'border-ok/30 bg-ok-bg/50')} data-testid="m-slot">
                    <span className="block text-[13px] font-bold capitalize">{new Date(x.date + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' })}</span>
                    <span className="block text-[12px] text-muted">{DAY_PART[x.part].label} · {DAY_PART[x.part].hours}</span>
                    {isProp && <span className="mt-1 block text-[11px] font-bold text-brand">Proposé par l’artisan · {prop!.time.replace(':', ' h ')}</span>}
                  </button>
                )
              })}
            </div>
            {chosen && (
              <div className="mt-2.5">
                <L>Heure dans ce créneau</L>
                <div className="flex flex-wrap gap-2">
                  {DAY_PART[chosen.part].times.map((h) => (
                    <button key={h} onClick={() => setF({ ...f, time: h })} className={cn('h-10 rounded-full border px-3.5 text-[13.5px] font-semibold', f.time === h ? 'border-brand bg-frost text-electric' : 'border-line')}>
                      {h.replace(':', ' h ')}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
        {slots.length === 0 && mode !== 'free' && <div className="rounded-2xl bg-warn-bg px-4 py-3 text-[13px] text-warn">Le locataire n’a pas encore donné ses disponibilités.</div>}
        {mode === 'free' && (
          <div className="space-y-2 rounded-2xl border border-line p-3">
            <div className="text-[12.5px] text-muted">Autre date, déjà convenue avec le locataire par message :</div>
            <input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} className={inputCls} />
            <input type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} className={inputCls} />
            {slots.length > 0 && <button onClick={() => setMode('slots')} className="text-[12.5px] font-semibold text-brand">Revenir aux disponibilités du locataire</button>}
          </div>
        )}
        {mode !== 'ask' ? (
          <button onClick={() => setMode('ask')} className="mt-2.5 w-full rounded-2xl border border-dashed border-line-strong px-4 py-3 text-left text-[13px]" data-testid="m-no-slot">
            <b>{slots.length ? 'Aucun créneau ne convient à l’artisan ?' : 'Demander ses disponibilités'}</b>
            <span className="block text-[12px] text-muted">Proposer un autre moment au locataire par message</span>
          </button>
        ) : (
          <div className="mt-2.5 space-y-2 rounded-2xl bg-mist p-3" data-testid="m-ask-tenant">
            <L>Message au locataire (dans la conversation de l’incident)</L>
            <textarea value={askMsg} onChange={(e) => setAskMsg(e.target.value)} rows={4} className="w-full rounded-2xl border border-line-strong bg-white px-4 py-3 text-[13.5px] outline-none focus:border-brand" />
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => setMode(slots.length ? 'slots' : 'free')} className="h-10 rounded-xl bg-white text-[13px] font-semibold">Annuler</button>
              <button onClick={ask} className="btn-brand h-10 rounded-xl text-[13px] font-bold text-white" data-testid="m-ask-send">Envoyer au locataire</button>
            </div>
            <button onClick={() => setMode('free')} className="text-[12.5px] font-semibold text-brand">Une date est déjà convenue : la saisir</button>
          </div>
        )}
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

// ── Géré par l'assurance : l'agence suit seulement ───────────────
function InsurerSheet({ t, open, onClose }: { t: Ticket; open: boolean; onClose: () => void }) {
  const s = useStore()
  const [holder, setHolder] = useState<InsuranceClaim['holder']>('locataire')
  const [insurer, setInsurer] = useState('')
  const msg = `Bonjour, ce sinistre est géré par ${holder === 'locataire' ? 'votre assurance' : holder === 'proprietaire' ? 'l’assurance du propriétaire' : 'l’assurance de l’immeuble'}. Nous suivons le dossier. Quand le problème est réglé, touchez « Le problème est résolu » dans le suivi de votre demande.`
  return (
    <BottomSheet open={open} onClose={onClose} title="L’assurance gère" footer={<Primary onClick={() => (s.followByInsurer(t.id, { holder, insurer: insurer.trim() || undefined, message: msg }), s.toast({ title: 'Géré par l’assurance', description: 'Vous suivez la résolution' }), onClose())}>Passer en suivi</Primary>}>
      <div className="text-[13px] text-muted">Vous suivez seulement. Le locataire indique dans son application quand c’est résolu : l’incident se clôture et vous êtes prévenu.</div>
      <div className="space-y-2">
        {(['locataire', 'proprietaire', 'immeuble'] as const).map((k) => (
          <button key={k} onClick={() => setHolder(k)} className={cn('flex h-12 w-full items-center rounded-2xl border px-4 text-[14.5px] font-semibold', holder === k ? 'border-[#7c3aed] bg-[#f3efff] text-[#7c3aed]' : 'border-line bg-white')}>
            {HOLDER_LABEL[k]}
          </button>
        ))}
      </div>
      <input value={insurer} onChange={(e) => setInsurer(e.target.value)} placeholder="Assureur (facultatif)" className="h-12 w-full rounded-2xl border border-line-strong px-4 text-[14.5px] outline-none focus:border-brand" />
      <div className="rounded-2xl bg-mist px-4 py-3 text-[12.5px] text-muted">Message envoyé au locataire : {msg}</div>
    </BottomSheet>
  )
}

function FollowCloseSheet({ t, open, onClose }: { t: Ticket; open: boolean; onClose: () => void }) {
  const s = useStore()
  const [summary, setSummary] = useState('')
  const [docs, setDocs] = useState<('facture' | 'rapport' | 'indemnisation')[]>([])
  const LABEL = { facture: 'Facture des travaux', rapport: 'Rapport d’expertise', indemnisation: 'Courrier d’indemnisation' } as const
  const close = () => {
    s.closeFollow(t.id, { summary: summary.trim() || undefined, docs: docs.map((k) => ({ name: `${k}_${t.id}.jpg`, kind: k, date: TODAY })) })
    s.toast({ title: 'Incident clôturé', description: docs.length ? 'Justificatifs rangés dans l’incident' : 'Ajoutez la facture plus tard si besoin' })
    onClose()
  }
  return (
    <BottomSheet open={open} onClose={onClose} title="Clôturer l’incident" footer={<Primary onClick={close}>Clôturer</Primary>}>
      <textarea value={summary} onChange={(e) => setSummary(e.target.value)} rows={3} placeholder="Résumé (facultatif) · ex. réparé par l’entreprise de l’assureur" className="w-full rounded-2xl border border-line-strong px-4 py-3 text-[14.5px] outline-none focus:border-brand" />
      <div className="text-[13px] font-semibold">Justificatifs reçus (photo du document)</div>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(LABEL) as (keyof typeof LABEL)[]).map((k) => (
          <button key={k} onClick={() => setDocs(docs.includes(k) ? docs.filter((x) => x !== k) : [...docs, k])} className={cn('flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold', docs.includes(k) ? 'border-brand bg-frost text-electric' : 'border-line bg-white')}>
            {docs.includes(k) ? <Check size={13} /> : <Camera size={13} />} {LABEL[k]}
          </button>
        ))}
      </div>
      <div className="text-[12px] text-faint">Une somme restant à payer (franchise…) s’enregistre depuis le bureau.</div>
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
  const { ownerApproval } = useIncidentCaps()
  const needsOwner = ownerApproval && !!q && q.amount > OWNER_THRESHOLD && q.status !== 'valide' && t.approval?.status !== 'acceptee'
  const selfValidate = !!q && (q.amount <= OWNER_THRESHOLD || !ownerApproval) && q.status !== 'valide'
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

// ── Constat sur place (inspection terrain) ───────────────────────
const SEVERITY: Record<Inspection['severity'], string> = { faible: 'Faible', moderee: 'Modérée', importante: 'Importante' }
const OUTCOME: Record<Inspection['outcome'], string> = { resolu: 'Résolu sur place', a_traiter: 'Reste à traiter', surveiller: 'À surveiller' }
const ZONES: Record<string, string[]> = {
  Plomberie: ['Cuisine', 'Salle de bains', 'WC', 'Canalisation', 'Chauffe-eau', 'Plafond (voisin du dessus)'],
  Climatisation: ['Unité intérieure', 'Unité extérieure', 'Télécommande', 'Évacuation'],
  Chauffage: ['Chaudière', 'Radiateurs', 'Thermostat'],
  Électricité: ['Tableau électrique', 'Prises', 'Éclairage', 'Interphone'],
  Menuiserie: ['Volet', 'Fenêtre', 'Porte', 'Placard'],
  Serrurerie: ['Porte d’entrée', 'Serrure', 'Badge', 'Boîte aux lettres'],
}
function ConstatSheet({ t, open, onClose, onRequest, artisanPortal }: { t: Ticket; open: boolean; onClose: () => void; onRequest: () => void; artisanPortal: boolean }) {
  const s = useStore()
  const me = s.team.find((m) => m.id === s.meId)?.name ?? 'Agence'
  const init = (): Inspection => t.inspection ?? { date: TODAY, by: me, observations: '', severity: 'moderee', urgent: t.urgency === 'urgent', zones: [], photos: [], needsIntervention: true, outcome: 'a_traiter', recommendations: '' }
  const [f, setF] = useState<Inspection>(init)
  const [saved, setSaved] = useState(false)
  useEffect(() => {
    if (open) (setF(init()), setSaved(false))
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const cam = useRef<HTMLInputElement>(null)
  const dict = useDictation((x) => setF((y) => ({ ...y, observations: `${y.observations ? `${y.observations} ` : ''}${x}` })))
  const add = async (files: FileList | null) => {
    if (!files?.length) return
    const out: Inspection['photos'] = []
    for (const file of Array.from(files).slice(0, 6)) if (file.type.startsWith('image/')) out.push({ id: `ip${Date.now()}${out.length}`, src: await readPhoto(file) })
    setF((y) => ({ ...y, photos: [...y.photos, ...out] }))
  }
  const zones = ZONES[t.category] ?? ['Pièce principale', 'Cuisine', 'Salle de bains', 'Parties communes']
  const save = () => {
    s.recordInspection(t.id, { ...f, date: TODAY, by: me })
    s.toast({ title: 'Constat enregistré dans l’incident', description: f.outcome === 'resolu' ? 'Incident passé en « résolu »' : 'Visible à l’ordinateur et dans l’historique du bien' })
    if (f.needsIntervention && f.outcome !== 'resolu') setSaved(true)
    else onClose()
  }
  const chip = (on: boolean) => cn('h-10 rounded-xl border text-[13px] font-semibold', on ? 'border-brand bg-frost text-electric' : 'border-line bg-white')
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={saved ? 'Constat enregistré' : 'Constat sur place'}
      footer={
        saved ? (
          <div className="space-y-2">
            <Primary onClick={() => (onClose(), onRequest())} icon={<Send size={16} />}>
              {artisanPortal ? 'Envoyer à un artisan avec ce constat' : 'Demander un devis avec ce constat'}
            </Primary>
            <button onClick={onClose} className="w-full text-center text-[13px] font-semibold text-muted">
              Plus tard
            </button>
          </div>
        ) : (
          <Primary disabled={f.observations.trim().length < 3} onClick={save} icon={<Check size={16} />}>
            Enregistrer dans l’incident
          </Primary>
        )
      }
    >
      {saved ? (
        <div className="space-y-2 text-[13.5px] text-body">
          <p>Le constat, ses {f.photos.length} photo(s) et vos recommandations sont dans l’incident « {t.title} ».</p>
          <p className="text-muted">Préparez la demande d’intervention maintenant : le texte reprend le constat et les photos, sans ressaisie.</p>
        </div>
      ) : (
        <>
          <div className="rounded-2xl bg-mist px-3.5 py-2.5 text-[12.5px]">
            <b>Signalé :</b> {t.description}
          </div>
          <div>
            <L>Photos</L>
            <input ref={cam} type="file" accept="image/*" capture="environment" multiple className="hidden" onChange={(x) => add(x.target.files)} />
            <div className="no-scrollbar flex gap-2 overflow-x-auto">
              {f.photos.map((ph) => (
                <div key={ph.id} className="relative shrink-0">
                  <img src={ph.src} className="h-20 w-24 rounded-xl object-cover" />
                  <button onClick={() => setF({ ...f, photos: f.photos.filter((x) => x.id !== ph.id) })} className="absolute top-1 right-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/50 text-white" aria-label="Retirer">
                    <X size={12} />
                  </button>
                </div>
              ))}
              <button onClick={() => cam.current?.click()} className="btn-brand flex h-20 w-24 shrink-0 flex-col items-center justify-center gap-1 rounded-xl text-[11.5px] font-semibold text-white">
                <Camera size={18} /> Photo
              </button>
              <button onClick={() => setF({ ...f, photos: [...f.photos, { id: `ipd${Date.now()}`, src: demoPhoto(`${t.category} · constat`, 190 + f.photos.length * 40), demo: true }] })} className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border border-dashed border-line-strong text-[10.5px] font-semibold text-faint">
                Visuel démo
              </button>
            </div>
          </div>
          <div className="relative">
            <L>Ce que vous constatez</L>
            <textarea value={f.observations} onChange={(x) => setF({ ...f, observations: x.target.value })} rows={3} placeholder="Ex. fuite au raccord sous l’évier, meuble gonflé, pas d’infiltration chez le voisin" className="w-full rounded-2xl border border-line-strong px-4 py-3 text-[14.5px] outline-none focus:border-brand" />
            <button onClick={dict.start} className={cn('absolute top-0 right-0 rounded-full px-2.5 py-1 text-[12px] font-semibold', dict.on ? 'bg-crit-bg text-crit' : 'bg-frost text-electric')}>
              {dict.on ? 'J’écoute…' : 'Dicter'}
            </button>
          </div>
          <div>
            <L>Zones ou équipements concernés</L>
            <div className="flex flex-wrap gap-1.5">
              {zones.map((z) => (
                <button key={z} onClick={() => setF({ ...f, zones: f.zones.includes(z) ? f.zones.filter((x) => x !== z) : [...f.zones, z] })} className={cn('h-9 rounded-full border px-3 text-[12.5px] font-semibold', f.zones.includes(z) ? 'border-brand bg-frost text-electric' : 'border-line bg-white')}>
                  {z}
                </button>
              ))}
            </div>
          </div>
          <div>
            <L>Gravité</L>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(SEVERITY) as Inspection['severity'][]).map((k) => (
                <button key={k} onClick={() => setF({ ...f, severity: k })} className={chip(f.severity === k)}>
                  {SEVERITY[k]}
                </button>
              ))}
            </div>
          </div>
          <label className="flex items-center justify-between rounded-2xl bg-mist px-4 py-3 text-[13.5px] font-semibold">
            Urgent (dégâts en cours, sécurité)
            <input type="checkbox" checked={f.urgent} onChange={(x) => setF({ ...f, urgent: x.target.checked })} className="h-5 w-5 accent-[#e5484d]" />
          </label>
          <div>
            <L>Situation</L>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(OUTCOME) as Inspection['outcome'][]).map((k) => (
                <button key={k} onClick={() => setF({ ...f, outcome: k, needsIntervention: k === 'resolu' ? false : f.needsIntervention })} className={cn(chip(f.outcome === k), 'text-[12px]')}>
                  {OUTCOME[k]}
                </button>
              ))}
            </div>
          </div>
          {f.outcome !== 'resolu' && (
            <label className="flex items-center justify-between rounded-2xl bg-mist px-4 py-3 text-[13.5px] font-semibold">
              Une intervention est nécessaire
              <input type="checkbox" checked={f.needsIntervention} onChange={(x) => setF({ ...f, needsIntervention: x.target.checked })} className="h-5 w-5 accent-[#1f6bff]" />
            </label>
          )}
          <div>
            <L>Recommandations, prochaines actions</L>
            <textarea value={f.recommendations} onChange={(x) => setF({ ...f, recommendations: x.target.value })} rows={2} placeholder="Ex. plombier sous 48 h, couper l’arrivée d’eau en attendant" className="w-full rounded-2xl border border-line-strong px-4 py-3 text-[14.5px] outline-none focus:border-brand" />
          </div>
        </>
      )}
    </BottomSheet>
  )
}
