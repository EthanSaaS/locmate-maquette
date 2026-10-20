import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, CalendarClock, Camera, Check, FileText, Image, KeyRound, Lock, MapPin, Phone, ShieldCheck, Upload, User } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { TODAY, addDays } from '../data/seed'
import { eur, fmtDate, fmtDayMonth } from '../lib/format'
import { useStore } from '../store/store'
import { Symbol, Wordmark, cn } from '../ui/kit'

/**
 * Mini-portail d'intervention pour l'artisan : un lien, aucune création de compte.
 * Il voit seulement ce dont il a besoin (et ce que l'agence a autorisé), dépose son devis,
 * propose un créneau, puis signale la fin des travaux avec photos et facture.
 * Les envois de fichiers sont simulés dans la maquette.
 */
type Step = null | 'devis' | 'creneau' | 'fin'

export default function ArtisanPortal({ token }: { token: string }) {
  const nav = useNavigate()
  const s = useStore()
  const link = s.artisanLinks.find((l) => l.token === token)
  const t = s.tickets.find((x) => x.id === link?.ticketId)
  const [step, setStep] = useState<Step>(null)
  const loggedIn = s.loggedIn
  useEffect(() => {
    if (link?.status === 'actif') s.artisanOpen(token)
  }, [token]) // eslint-disable-line react-hooks/exhaustive-deps

  const back = loggedIn && (
    <button onClick={() => nav(t ? `/interventions?id=${t.id}&tab=artisan` : '/interventions')} className="mx-auto mb-3 flex items-center gap-1.5 rounded-full bg-navy px-3.5 py-1.5 text-[12px] font-semibold text-white">
      <ArrowLeft size={13} /> Démo : revenir dans LocMate (vue agence)
    </button>
  )

  if (!link || !t || link.status !== 'actif' || link.expiresAt < TODAY)
    return (
      <Shell back={back}>
        <div className="mt-16 rounded-[24px] bg-white p-6 text-center shadow-[var(--shadow-card)]">
          <Lock size={26} className="mx-auto text-faint" />
          <div className="mt-3 text-[18px] font-bold">Ce lien n’est plus actif</div>
          <p className="mt-1 text-[14px] text-muted">Il a été désactivé par l’agence ou a expiré. Contactez l’agence pour obtenir un nouveau lien.</p>
        </div>
      </Shell>
    )

  const lot = s.lots.find((l) => l.id === t.lotId)!
  const b = s.buildings.find((x) => x.id === lot.buildingId)!
  const tenant = s.tenants.find((x) => x.id === lot.tenantId)
  const pv = s.providers.find((p) => p.id === link.providerId)!
  const myQuote = [...(t.quotes ?? [])].reverse().find((q) => q.providerId === pv.id)
  const mine = t.intervention?.providerId === pv.id
  const slot = t.slotProposal?.providerId === pv.id ? t.slotProposal : undefined
  const report = t.artisanReport?.providerId === pv.id ? t.artisanReport : undefined
  const confirmed = mine && (t.stage === 'programme' || t.stage === 'en_cours')
  const closed = t.stage === 'termine'
  const floor = lot.floor === 0 ? 'Rez-de-chaussée' : `${lot.floor}e étage`

  // Une seule chose à faire à la fois : l'état du dossier décide de l'action proposée.
  const status: { tone: 'brand' | 'ok' | 'warn'; title: string; sub: string } = closed
    ? { tone: 'ok', title: 'Intervention clôturée', sub: 'Merci. L’agence a validé la fin du dossier.' }
    : report
      ? { tone: 'ok', title: 'Fin des travaux transmise', sub: 'L’agence vérifie et clôture le dossier.' }
      : confirmed
        ? { tone: 'brand', title: `Rendez-vous confirmé`, sub: `${fmtDate(t.intervention!.date, 'long')} à ${t.intervention!.time.replace(':', ' h ')}` }
        : slot?.status === 'proposee'
          ? { tone: 'warn', title: 'Créneau proposé', sub: `${fmtDate(slot.date, 'long')} à ${slot.time.replace(':', ' h ')} · en attente de confirmation par l’agence` }
          : slot?.status === 'refusee'
            ? { tone: 'warn', title: 'Créneau non retenu', sub: 'Merci de proposer une autre date.' }
            : myQuote?.status === 'refuse'
              ? { tone: 'warn', title: 'Devis non retenu', sub: 'L’agence ne donne pas suite à ce devis.' }
              : myQuote
                ? { tone: 'warn', title: 'Devis transmis', sub: `${eur(myQuote.amount)} · ${myQuote.status === 'valide' ? 'accepté' : 'en cours de validation'}` }
                : { tone: 'brand', title: 'Nouvelle demande d’intervention', sub: 'Envoyez votre devis ou proposez directement un créneau.' }

  return (
    <Shell back={back}>
      <div className="mt-5 text-[13px] text-muted">
        Bonjour {pv.contact.split(' ')[0] || pv.company}, {s.agency.name} vous confie une intervention.
      </div>
      <h1 className="mt-1 text-[26px] leading-tight font-bold tracking-[-0.03em]">{t.title}</h1>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <span className="rounded-full bg-white px-2.5 py-1 text-[12px] font-semibold text-body shadow-sm">{t.category}</span>
        {t.urgency === 'urgent' && <span className="rounded-full bg-crit-bg px-2.5 py-1 text-[12px] font-semibold text-crit">Urgent</span>}
        <span className="rounded-full bg-white px-2.5 py-1 text-[12px] text-muted shadow-sm">Réf. {t.id.toUpperCase()}</span>
      </div>

      <div className={cn('mt-5 rounded-[22px] p-4', status.tone === 'ok' ? 'bg-ok-bg' : status.tone === 'warn' ? 'bg-warn-bg' : 'bg-navy text-white')}>
        <div className={cn('text-[15.5px] font-bold', status.tone === 'ok' ? 'text-ok' : status.tone === 'warn' ? 'text-warn' : '')}>{status.title}</div>
        <div className={cn('text-[13px]', status.tone === 'brand' ? 'text-white/70' : 'text-body')}>{status.sub}</div>
      </div>

      {!closed && !report && (
        <div className="mt-3 space-y-2">
          {confirmed ? (
            <Big onClick={() => setStep('fin')} icon={<Check size={18} />}>
              Signaler la fin des travaux
            </Big>
          ) : (
            <>
              {(!myQuote || myQuote.status === 'refuse') && (
                <Big onClick={() => setStep('devis')} icon={<Upload size={18} />}>
                  Envoyer mon devis
                </Big>
              )}
              {(!slot || slot.status === 'refusee') && (
                <Big secondary={!myQuote || myQuote.status === 'refuse'} onClick={() => setStep('creneau')} icon={<CalendarClock size={18} />}>
                  Proposer un rendez-vous
                </Big>
              )}
            </>
          )}
        </div>
      )}

      <Card title="Le problème">
        <p className="text-[14px] leading-relaxed text-body">{t.description}</p>
        {!!t.photos && (
          <div className="mt-3 flex items-center gap-2">
            {Array.from({ length: Math.min(t.photos, 3) }).map((_, i) => (
              <span key={i} className="flex h-14 w-14 items-center justify-center rounded-xl bg-mist text-faint">
                <Image size={18} />
              </span>
            ))}
            <span className="text-[12px] text-muted">{t.photos} photo{t.photos > 1 ? 's' : ''} du locataire</span>
          </div>
        )}
      </Card>

      <Card title="Adresse et accès">
        <Line icon={<MapPin size={15} />} k={b.name} v={`${b.address}, 98000 Monaco`} />
        <Line icon={<MapPin size={15} />} k={`Appartement ${lot.number}`} v={floor} />
        {link.share.accessCode && b.access?.digicode ? (
          <Line icon={<KeyRound size={15} />} k={`Code d’accès : ${b.access.digicode}`} v={b.access.notes ?? ''} />
        ) : (
          <Line icon={<KeyRound size={15} />} k="Code d’accès" v="Communiqué par l’agence si nécessaire" />
        )}
        {link.share.tenantContact && tenant ? (
          <Line icon={<User size={15} />} k={`Sur place : ${tenant.firstName}`} v={tenant.phone} href={`tel:${tenant.phone}`} />
        ) : (
          <Line icon={<User size={15} />} k="Contact sur place" v="Organisé par l’agence" />
        )}
        {confirmed && t.intervention?.instructions && <div className="mt-2 rounded-xl bg-mist px-3 py-2 text-[13px]">Consignes : {t.intervention.instructions}</div>}
      </Card>

      {(myQuote || slot || report) && (
        <Card title="Mon suivi">
          {myQuote && <Line icon={<FileText size={15} />} k={`Devis ${eur(myQuote.amount)}`} v={`${myQuote.file ?? ''} · ${myQuote.status === 'valide' ? 'accepté' : myQuote.status === 'refuse' ? 'non retenu' : 'transmis le ' + fmtDayMonth(myQuote.date ?? TODAY)}`} />}
          {slot && <Line icon={<CalendarClock size={15} />} k={`Créneau ${fmtDayMonth(slot.date)} · ${slot.time.replace(':', ' h ')}`} v={slot.status === 'acceptee' ? 'confirmé' : slot.status === 'refusee' ? 'non retenu' : 'en attente'} />}
          {report && <Line icon={<Check size={15} />} k="Fin des travaux" v={`${report.photos} photo(s)${report.invoice ? ` · facture ${eur(report.invoice.amount)}` : ''}`} />}
        </Card>
      )}

      <a href={`tel:${s.agency.phone}`} className="mt-4 flex items-center justify-center gap-2 rounded-2xl bg-white py-3.5 text-[14px] font-semibold shadow-[var(--shadow-card)]">
        <Phone size={16} className="text-brand" /> Appeler l’agence · {s.agency.phone}
      </a>
      <div className="mt-6 flex items-start gap-2 pb-10 text-[11.5px] leading-relaxed text-faint">
        <ShieldCheck size={14} className="mt-0.5 shrink-0" />
        Lien personnel et sécurisé, valable jusqu’au {fmtDate(link.expiresAt)}. Aucun compte à créer. Seules les informations utiles à l’intervention sont affichées. Envoi de fichiers simulé dans cette démonstration.
      </div>

      <QuoteStep open={step === 'devis'} onClose={() => setStep(null)} onSend={(q) => (s.artisanQuote(token, q), setStep(null), s.toast({ title: 'Devis envoyé', description: 'L’agence l’a reçu dans son dossier' }))} pvName={pv.company} />
      <SlotStep open={step === 'creneau'} onClose={() => setStep(null)} urgent={t.urgency === 'urgent'} onSend={(p) => (s.artisanSlot(token, p), setStep(null), s.toast({ title: 'Créneau proposé', description: 'Vous serez prévenu dès sa confirmation' }))} />
      <DoneStep open={step === 'fin'} onClose={() => setStep(null)} quote={myQuote?.amount} onSend={(r) => (s.artisanDone(token, r), setStep(null), s.toast({ title: 'Merci !', description: 'Fin des travaux et facture transmises à l’agence' }))} />
    </Shell>
  )
}

function Shell({ children, back }: { children: ReactNode; back?: ReactNode }) {
  const agency = useStore((s) => s.agency)
  return (
    <div className="min-h-full bg-[#eef2f8]">
      <div className="relative mx-auto min-h-full max-w-[480px] bg-mist px-5 pt-4 md:my-6 md:min-h-[calc(100%-48px)] md:rounded-[36px] md:shadow-[0_40px_100px_-30px_rgba(10,79,224,0.35)]">
        {back}
        <div className="flex items-center justify-between">
          <span className="text-[14px] font-bold">{agency.name}</span>
          <span className="flex items-center gap-1.5 text-[11.5px] text-muted">
            via <Symbol size={18} glow={false} /> <Wordmark className="text-[13px]" />
          </span>
        </div>
        {children}
      </div>
    </div>
  )
}
function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mt-4 rounded-[22px] bg-white p-4 shadow-[var(--shadow-card)]">
      <div className="mb-2 text-[11.5px] font-semibold tracking-[0.08em] text-muted uppercase">{title}</div>
      {children}
    </div>
  )
}
function Line({ icon, k, v, href }: { icon: ReactNode; k: string; v: string; href?: string }) {
  const body = (
    <>
      <span className="mt-0.5 text-brand">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-semibold">{k}</span>
        {v && <span className="block text-[12.5px] text-muted">{v}</span>}
      </span>
    </>
  )
  return href ? (
    <a href={href} className="flex items-start gap-3 py-1.5">
      {body}
    </a>
  ) : (
    <div className="flex items-start gap-3 py-1.5">{body}</div>
  )
}
function Big({ children, onClick, icon, secondary }: { children: ReactNode; onClick: () => void; icon: ReactNode; secondary?: boolean }) {
  return (
    <button onClick={onClick} className={cn('flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-[15.5px] font-semibold', secondary ? 'bg-white shadow-[var(--shadow-card)]' : 'btn-brand text-white')}>
      {icon}
      {children}
    </button>
  )
}
function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80] flex flex-col justify-end">
          <motion.div className="absolute inset-0 bg-navy/30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 380, damping: 38 }} className="relative mx-auto max-h-[92%] w-full max-w-[480px] space-y-4 overflow-y-auto rounded-t-[28px] bg-white px-5 pt-3 pb-8">
            <span className="mx-auto block h-1 w-10 rounded-full bg-line-strong" />
            <div className="text-[19px] font-bold tracking-[-0.02em]">{title}</div>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
const L = ({ children }: { children: ReactNode }) => <div className="mb-1.5 text-[12.5px] font-semibold text-body">{children}</div>
const inputCls = 'h-12 w-full rounded-2xl border border-line-strong bg-white px-4 text-[16px] outline-none focus:border-brand'
function Send({ disabled, onClick, children }: { disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button disabled={disabled} onClick={onClick} className="btn-brand h-14 w-full rounded-2xl text-[15.5px] font-semibold text-white disabled:opacity-40">
      {children}
    </button>
  )
}
function FilePick({ label, file, onFile, accept = 'application/pdf,image/*' }: { label: string; file: string; onFile: (n: string) => void; accept?: string }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <div>
      <input ref={ref} type="file" accept={accept} className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0].name)} />
      <button onClick={() => ref.current?.click()} className={cn('flex h-14 w-full items-center justify-center gap-2 rounded-2xl border border-dashed text-[14px] font-semibold', file ? 'border-brand bg-frost/60 text-electric' : 'border-line-strong text-muted')}>
        <FileText size={17} /> {file || label}
      </button>
      {!file && (
        <button onClick={() => onFile(`${label.toLowerCase().includes('facture') ? 'facture' : 'devis'}_artisan.pdf`)} className="mt-1.5 w-full text-center text-[12px] font-semibold text-brand">
          Utiliser un PDF de démonstration
        </button>
      )}
    </div>
  )
}

function QuoteStep({ open, onClose, onSend, pvName }: { open: boolean; onClose: () => void; onSend: (q: { amount: number; delay: string; file: string; notes?: string }) => void; pvName: string }) {
  const [f, setF] = useState({ amount: 0, delay: '', file: '', notes: '' })
  return (
    <Sheet open={open} onClose={onClose} title="Envoyer mon devis">
      <FilePick label="Joindre le devis (PDF ou photo)" file={f.file} onFile={(n) => setF({ ...f, file: n })} />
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
      <div>
        <L>Précisions (facultatif)</L>
        <textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} rows={2} className="w-full rounded-2xl border border-line-strong px-4 py-3 text-[15px] outline-none focus:border-brand" />
      </div>
      <Send disabled={!f.file || !f.amount} onClick={() => (onSend({ ...f, notes: f.notes.trim() || undefined }), setF({ amount: 0, delay: '', file: '', notes: '' }))}>
        Envoyer à l’agence
      </Send>
      <div className="text-center text-[11.5px] text-faint">Envoyé au nom de {pvName}</div>
    </Sheet>
  )
}

function SlotStep({ open, onClose, onSend, urgent }: { open: boolean; onClose: () => void; onSend: (p: { date: string; time: string; note?: string }) => void; urgent: boolean }) {
  const [f, setF] = useState({ date: addDays(TODAY, urgent ? 0 : 1), time: '09:00', note: '' })
  const days = [0, 1, 2, 3, 4].map((d) => addDays(TODAY, d))
  return (
    <Sheet open={open} onClose={onClose} title="Proposer un rendez-vous">
      <div>
        <L>Jour</L>
        <div className="grid grid-cols-5 gap-1.5">
          {days.map((d, i) => (
            <button key={d} onClick={() => setF({ ...f, date: d })} className={cn('rounded-2xl border py-2 text-center', f.date === d ? 'border-brand bg-frost text-electric' : 'border-line')}>
              <span className="block text-[10.5px] font-semibold">{i === 0 ? 'Auj.' : i === 1 ? 'Dem.' : new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short' })}</span>
              <span className="block text-[15px] font-bold">{fmtDayMonth(d).split(' ')[0]}</span>
            </button>
          ))}
        </div>
      </div>
      <div>
        <L>Heure</L>
        <div className="flex flex-wrap gap-2">
          {['08:00', '09:00', '10:30', '14:00', '16:00', '18:00'].map((h) => (
            <button key={h} onClick={() => setF({ ...f, time: h })} className={cn('h-11 rounded-full border px-4 text-[14px] font-semibold', f.time === h ? 'border-brand bg-frost text-electric' : 'border-line')}>
              {h.replace(':', ' h ')}
            </button>
          ))}
        </div>
      </div>
      <div>
        <L>Message pour l’agence (facultatif)</L>
        <input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Ex. prévoir 2 heures" className={inputCls} />
      </div>
      <Send onClick={() => onSend({ ...f, note: f.note.trim() || undefined })}>Proposer ce créneau</Send>
    </Sheet>
  )
}

function DoneStep({ open, onClose, onSend, quote }: { open: boolean; onClose: () => void; onSend: (r: { note?: string; photos: number; invoice?: { amount: number; file: string } }) => void; quote?: number }) {
  const [f, setF] = useState({ note: '', photos: 0, file: '', amount: quote ?? 0 })
  return (
    <Sheet open={open} onClose={onClose} title="Fin des travaux">
      <div>
        <L>Ce qui a été fait</L>
        <textarea value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} rows={3} placeholder="Ex. siphon remplacé, joints refaits, essai d’étanchéité OK" className="w-full rounded-2xl border border-line-strong px-4 py-3 text-[15px] outline-none focus:border-brand" />
      </div>
      <button onClick={() => setF({ ...f, photos: f.photos + 1 })} className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-line-strong text-[14px] font-semibold text-muted">
        <Camera size={17} /> {f.photos ? `${f.photos} photo${f.photos > 1 ? 's' : ''} · en ajouter` : 'Photos après travaux'}
      </button>
      <FilePick label="Joindre ma facture" file={f.file} onFile={(n) => setF({ ...f, file: n })} />
      {f.file && (
        <div>
          <L>Montant de la facture TTC €</L>
          <input type="number" inputMode="decimal" value={f.amount || ''} onChange={(e) => setF({ ...f, amount: +e.target.value })} className={inputCls} />
        </div>
      )}
      <Send disabled={!f.note.trim() && !f.photos} onClick={() => onSend({ note: f.note.trim() || undefined, photos: f.photos, invoice: f.file && f.amount ? { amount: f.amount, file: f.file } : undefined })}>
        Transmettre à l’agence
      </Send>
    </Sheet>
  )
}
