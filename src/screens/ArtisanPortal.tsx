import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, CalendarClock, Camera, Check, FileText, Image, KeyRound, Lock, MapPin, Minus, PenLine, Phone, Plus, ShieldCheck, Trash2, Upload, User } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Quote } from '../data/extra'
import { TODAY, addDays } from '../data/seed'
import { nextDays } from '../lib/incidentFlow'
import { eur, fmtDate, fmtDayMonth } from '../lib/format'
import { useStore } from '../store/store'
import { planHas } from '../lib/access'
import { Composer, SlotGrid, Thread } from '../ui/IncidentKit'
import { Symbol, Wordmark, cn } from '../ui/kit'

/**
 * Portail d'intervention de l'artisan : un lien, aucun compte.
 * Un ordre d'intervention en 4 étapes (Mission → Devis → Rendez-vous → Fin des travaux),
 * un devis chiffré ligne par ligne, les disponibilités du locataire en grille, une messagerie avec l'agence.
 * Envois de fichiers simulés dans la maquette.
 */
type Step = 'mission' | 'devis' | 'rdv' | 'fin'
const r2 = (n: number) => Math.round(n * 100) / 100

export default function ArtisanPortal({ token }: { token: string }) {
  const nav = useNavigate()
  const s = useStore()
  const link = s.artisanLinks.find((l) => l.token === token)
  const t = s.tickets.find((x) => x.id === link?.ticketId)
  const [view, setView] = useState<Step | null>(null)
  // Espace externe : actif seulement si l'offre de l'agence comprend le portail artisan (Connecter)
  const enabled = planHas(s.agency.plan, 'artisan_portal')
  useEffect(() => {
    if (enabled && link?.status === 'actif') s.artisanOpen(token)
  }, [token]) // eslint-disable-line react-hooks/exhaustive-deps

  const back = s.loggedIn && (
    <button onClick={() => nav(t ? `/interventions?id=${t.id}` : '/interventions')} className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-navy px-4 py-2 text-[12.5px] font-semibold text-white shadow-xl">
      <ArrowLeft size={13} /> Démo : revenir dans LocMate (vue agence)
    </button>
  )

  if (!enabled || !link || !t || link.status !== 'actif' || link.expiresAt < TODAY)
    return (
      <Shell agency={s.agency.name} back={back}>
        <div className="mx-5 mt-16 rounded-[24px] bg-white p-6 text-center shadow-[var(--shadow-card)]">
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
  const quoteDone = !!myQuote && myQuote.status !== 'refuse'
  const slotDone = confirmed || slot?.status === 'proposee'
  const steps: { k: Step; label: string; done: boolean; sub: string }[] = [
    { k: 'mission', label: 'Mission', done: true, sub: 'Consultée' },
    { k: 'devis', label: 'Devis', done: quoteDone, sub: myQuote ? (myQuote.status === 'valide' ? 'Accepté' : myQuote.status === 'refuse' ? 'Non retenu' : 'Envoyé') : 'À envoyer' },
    { k: 'rdv', label: 'Rendez-vous', done: !!slotDone, sub: confirmed ? `Confirmé ${fmtDayMonth(t.intervention!.date)}` : slot?.status === 'proposee' ? 'Proposé' : 'À choisir' },
    { k: 'fin', label: 'Fin', done: !!report || closed, sub: closed ? 'Clôturé' : report ? 'Transmise' : 'Après travaux' },
  ]
  const current: Step = closed || report ? 'fin' : confirmed ? 'fin' : !quoteDone ? 'devis' : !slotDone ? 'rdv' : 'rdv'
  const open = view ?? current
  const banner = closed
    ? { tone: 'ok', title: 'Intervention clôturée', sub: 'Merci ! L’agence a validé votre facture.' }
    : report
      ? { tone: 'ok', title: 'Fin des travaux transmise', sub: 'L’agence vérifie et règle votre facture.' }
      : confirmed
        ? { tone: 'brand', title: `Rendez-vous confirmé · ${fmtDate(t.intervention!.date, 'long')} à ${t.intervention!.time.replace(':', ' h ')}`, sub: 'Le locataire est prévenu. Après les travaux, transmettez votre rapport et votre facture.' }
        : slot?.status === 'proposee'
          ? { tone: 'warn', title: 'Créneau proposé, en attente de l’agence', sub: `${fmtDate(slot.date, 'long')} à ${slot.time.replace(':', ' h ')}` }
          : myQuote?.status === 'valide'
            ? { tone: 'brand', title: 'Devis accepté', sub: 'Choisissez maintenant votre créneau parmi les disponibilités du locataire.' }
            : myQuote && myQuote.status !== 'refuse'
              ? { tone: 'warn', title: 'Devis envoyé', sub: 'En attente de validation. Vous pouvez déjà proposer un créneau.' }
              : { tone: 'brand', title: 'Nouvelle intervention', sub: 'Consultez la mission, envoyez votre devis et choisissez un créneau.' }

  return (
    <Shell agency={s.agency.name} back={back}>
      {/* En-tête professionnel */}
      <div className="bg-navy px-5 pt-5 pb-6 text-white">
        <div className="flex items-center justify-between text-[12px] text-white/60">
          <span>Ordre d’intervention n° {t.id.toUpperCase()}</span>
          <span>{fmtDate(link.createdAt)}</span>
        </div>
        <div className="mt-2 text-[24px] leading-tight font-bold tracking-[-0.02em]">{t.title}</div>
        <div className="mt-1 flex flex-wrap gap-1.5 text-[12px]">
          <span className="rounded-full bg-white/10 px-2.5 py-0.5">{t.category}</span>
          {t.urgency === 'urgent' && <span className="rounded-full bg-[#ff6b5b] px-2.5 py-0.5 font-semibold">Urgent</span>}
          <span className="rounded-full bg-white/10 px-2.5 py-0.5">pour {pv.company}</span>
        </div>
        <div className="mt-5 grid grid-cols-4 gap-1">
          {steps.map((x) => (
            <button key={x.k} onClick={() => setView(x.k)} className="text-left">
              <span className={cn('block h-1 rounded-full', x.done ? 'bg-[#7ee2b8]' : x.k === open ? 'bg-white' : 'bg-white/20')} />
              <span className={cn('mt-1.5 block text-[12px] font-semibold', x.k === open ? 'text-white' : 'text-white/60')}>{x.label}</span>
              <span className="block text-[10.5px] text-white/45">{x.sub}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-4 px-5 py-5">
        <div className={cn('rounded-[20px] p-4', banner.tone === 'ok' ? 'bg-ok-bg' : banner.tone === 'warn' ? 'bg-warn-bg' : 'bg-frost')}>
          <div className={cn('text-[15px] font-bold', banner.tone === 'ok' ? 'text-ok' : banner.tone === 'warn' ? 'text-warn' : 'text-electric')}>{banner.title}</div>
          <div className="text-[13px] text-body">{banner.sub}</div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div key={open} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} className="space-y-4">
            {open === 'mission' && (
              <>
                <Card title="Le problème">
                  <p className="text-[14px] leading-relaxed text-body">{t.description}</p>
                  {!!t.photos && (
                    <div className="mt-3 flex items-center gap-2">
                      {Array.from({ length: Math.min(t.photos, 3) }).map((_, i) => (
                        <span key={i} className="flex h-16 w-16 items-center justify-center rounded-xl bg-mist text-faint">
                          <Image size={18} />
                        </span>
                      ))}
                      <span className="text-[12px] text-muted">{t.photos} photo{t.photos > 1 ? 's' : ''}</span>
                    </div>
                  )}
                </Card>
                <Card title="Adresse et accès">
                  <Line icon={<MapPin size={15} />} k={b.name} v={`${b.address}, 98000 Monaco`} />
                  <Line icon={<MapPin size={15} />} k={`Appartement ${lot.number}`} v={lot.floor === 0 ? 'Rez-de-chaussée' : `${lot.floor}e étage`} />
                  {link.share.accessCode && b.access?.digicode ? <Line icon={<KeyRound size={15} />} k={`Code d’accès : ${b.access.digicode}`} v={b.access.notes ?? ''} /> : <Line icon={<KeyRound size={15} />} k="Code d’accès" v="Communiqué par l’agence si nécessaire" />}
                  {link.share.tenantContact && tenant ? <Line icon={<User size={15} />} k={`Sur place : ${tenant.firstName}`} v={tenant.phone} href={`tel:${tenant.phone}`} /> : <Line icon={<User size={15} />} k="Contact sur place" v="Organisé par l’agence" />}
                </Card>
                {!quoteDone && !closed && <Primary onClick={() => setView('devis')}>Préparer mon devis</Primary>}
              </>
            )}
            {open === 'devis' && (myQuote && myQuote.status !== 'refuse' ? <QuoteSummary q={myQuote} /> : !closed && <QuoteForm onSend={(q) => (s.artisanQuote(token, q), setView('rdv'), s.toast({ title: 'Devis envoyé', description: 'L’agence l’a reçu dans son dossier' }))} />)}
            {open === 'rdv' && (
              <Card title={confirmed ? 'Votre rendez-vous' : 'Choisissez un créneau'}>
                {!confirmed && <p className="mb-3 text-[13px] text-muted">En vert, les moments où le locataire est disponible. Touchez une case, choisissez l’heure.</p>}
                <SlotGrid days={nextDays(addDays(TODAY, -1), 6)} t={t} allowAny={!t.tenantSlots?.length} pickLabel="Proposer ce créneau" onPick={confirmed || closed ? undefined : (date, time) => (s.artisanSlot(token, { date, time }), s.toast({ title: 'Créneau proposé', description: 'Vous serez prévenu dès sa confirmation' }))} />
                {confirmed && t.intervention?.instructions && <div className="mt-3 rounded-xl bg-mist px-3 py-2 text-[13px]">Consignes : {t.intervention.instructions}</div>}
              </Card>
            )}
            {open === 'fin' && (report || closed ? <ReportSummary r={report} closed={closed} /> : confirmed ? <ReportForm quote={myQuote} tenantName={tenant?.firstName} onSend={(r) => (s.artisanDone(token, r), s.toast({ title: 'Merci !', description: 'Rapport et facture transmis à l’agence' }))} /> : <Card title="Fin des travaux"><p className="text-[13.5px] text-muted">Disponible une fois le rendez-vous confirmé.</p></Card>)}
          </motion.div>
        </AnimatePresence>

        <Card title="Messages avec l’agence">
          <Thread t={t} viewer="artisan" names={{ agence: s.agency.name, artisan: pv.company, locataire: tenant?.firstName }} />
          {!closed && (
            <div className="mt-3">
              <Composer t={t} from="artisan" targets={['agence']} />
            </div>
          )}
        </Card>

        <a href={`tel:${s.agency.phone}`} className="flex items-center justify-center gap-2 rounded-2xl bg-white py-3.5 text-[14px] font-semibold shadow-[var(--shadow-card)]">
          <Phone size={16} className="text-brand" /> Appeler l’agence · {s.agency.phone}
        </a>
        <div className="flex items-start gap-2 pb-16 text-[11.5px] leading-relaxed text-faint">
          <ShieldCheck size={14} className="mt-0.5 shrink-0" />
          Lien personnel et sécurisé, valable jusqu’au {fmtDate(link.expiresAt)}. Aucun compte à créer. Seules les informations utiles à l’intervention sont affichées. Envoi de fichiers simulé dans cette démonstration.
        </div>
      </div>
    </Shell>
  )
}

function Shell({ children, back, agency }: { children: ReactNode; back?: ReactNode; agency: string }) {
  return (
    <div className="min-h-full bg-[#eef2f8]">
      <div className="relative mx-auto min-h-full max-w-[520px] bg-mist md:my-6 md:min-h-[calc(100%-48px)] md:overflow-hidden md:rounded-[32px] md:shadow-[0_40px_100px_-30px_rgba(10,79,224,0.35)]">
        <div className="flex items-center justify-between bg-navy px-5 pt-4 text-white">
          <span className="text-[14px] font-bold">{agency}</span>
          <span className="flex items-center gap-1.5 text-[11.5px] text-white/60">
            via <Symbol size={18} glow={false} /> <Wordmark dark className="text-[13px]" />
          </span>
        </div>
        {children}
        {back}
      </div>
    </div>
  )
}
function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-[22px] bg-white p-4 shadow-[var(--shadow-card)]">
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
  return href ? <a href={href} className="flex items-start gap-3 py-1.5">{body}</a> : <div className="flex items-start gap-3 py-1.5">{body}</div>
}
function Primary({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button disabled={disabled} onClick={onClick} className="btn-brand h-14 w-full rounded-2xl text-[15.5px] font-semibold text-white disabled:opacity-40">
      {children}
    </button>
  )
}
const inputCls = 'h-11 w-full rounded-xl border border-line-strong bg-white px-3 text-[15px] outline-none focus:border-brand'

/** Devis chiffré ligne par ligne : HT, TVA et TTC calculés. Le PDF du devis peut aussi être joint. */
function QuoteForm({ onSend }: { onSend: (q: { amount: number; delay: string; file: string; notes?: string; lines?: Quote['lines'] }) => void }) {
  const [lines, setLines] = useState<NonNullable<Quote['lines']>>([{ label: '', qty: 1, unit: 0, vat: 20 }])
  const [delay, setDelay] = useState('')
  const [notes, setNotes] = useState('')
  const [file, setFile] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  const ht = r2(lines.reduce((a, l) => a + l.qty * l.unit, 0))
  const vat = r2(lines.reduce((a, l) => a + (l.qty * l.unit * l.vat) / 100, 0))
  const ok = lines.some((l) => l.label.trim() && l.unit > 0)
  const set = (i: number, patch: Partial<(typeof lines)[number]>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)))
  return (
    <Card title="Votre devis">
      <div className="space-y-3">
        {lines.map((l, i) => (
          <div key={i} className="rounded-2xl border border-line p-3">
            <div className="flex items-center gap-2">
              <input value={l.label} onChange={(e) => set(i, { label: e.target.value })} placeholder={i === 0 ? 'Ex. Remplacement du moteur de volet' : 'Désignation'} className={inputCls} />
              {lines.length > 1 && (
                <button onClick={() => setLines(lines.filter((_, j) => j !== i))} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-mist text-muted">
                  <Trash2 size={15} />
                </button>
              )}
            </div>
            <div className="mt-2 grid grid-cols-[auto_1fr_auto] items-center gap-2">
              <span className="flex items-center rounded-xl border border-line">
                <button onClick={() => set(i, { qty: Math.max(1, l.qty - 1) })} className="flex h-10 w-9 items-center justify-center text-muted">
                  <Minus size={14} />
                </button>
                <span className="num w-6 text-center text-[14px] font-semibold">{l.qty}</span>
                <button onClick={() => set(i, { qty: l.qty + 1 })} className="flex h-10 w-9 items-center justify-center text-muted">
                  <Plus size={14} />
                </button>
              </span>
              <input type="number" inputMode="decimal" value={l.unit || ''} onChange={(e) => set(i, { unit: +e.target.value })} placeholder="Prix unitaire HT €" className={inputCls} />
              <select value={l.vat} onChange={(e) => set(i, { vat: +e.target.value })} className="h-11 rounded-xl border border-line-strong bg-white px-2 text-[14px]">
                {[20, 10, 5.5, 0].map((v) => (
                  <option key={v} value={v}>
                    TVA {String(v).replace('.', ',')} %
                  </option>
                ))}
              </select>
            </div>
          </div>
        ))}
        <button onClick={() => setLines([...lines, { label: '', qty: 1, unit: 0, vat: 20 }])} className="flex items-center gap-1.5 text-[13.5px] font-semibold text-brand">
          <Plus size={14} /> Ajouter une ligne
        </button>
        <button onClick={() => setLines([{ label: 'Déplacement et diagnostic', qty: 1, unit: 65, vat: 20 }, { label: 'Moteur de volet roulant', qty: 1, unit: 180, vat: 20 }, { label: 'Main-d’œuvre (heure)', qty: 1, unit: 55, vat: 20 }])} className="ml-4 text-[12px] font-semibold text-muted underline">
          Exemple de démonstration
        </button>
        <div className="rounded-2xl bg-mist p-3 text-[13.5px]">
          <div className="flex justify-between">
            <span className="text-muted">Total HT</span>
            <span className="num">{eur(ht, true)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">TVA</span>
            <span className="num">{eur(vat, true)}</span>
          </div>
          <div className="mt-1 flex justify-between border-t border-line pt-1 text-[16px] font-bold">
            <span>Total TTC</span>
            <span className="num">{eur(ht + vat, true)}</span>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input value={delay} onChange={(e) => setDelay(e.target.value)} placeholder="Délai (ex. 48 h)" className={inputCls} />
          <input ref={ref} type="file" accept="application/pdf,image/*" className="hidden" onChange={(e) => e.target.files?.[0] && setFile(e.target.files[0].name)} />
          <button onClick={() => (file ? setFile('') : ref.current?.click())} className={cn('flex h-11 items-center justify-center gap-1.5 rounded-xl border border-dashed text-[13px] font-semibold', file ? 'border-brand bg-frost/60 text-electric' : 'border-line-strong text-muted')}>
            <Upload size={14} /> {file ? file.slice(0, 18) : 'Joindre mon PDF'}
          </button>
        </div>
        <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Remarques (facultatif)" className={inputCls} />
        <Primary disabled={!ok} onClick={() => onSend({ amount: r2(ht + vat), delay, file: file || 'devis_portail.pdf', notes: notes.trim() || undefined, lines: lines.filter((l) => l.label.trim() && l.unit > 0) })}>
          Envoyer le devis · {eur(ht + vat, true)}
        </Primary>
      </div>
    </Card>
  )
}

function QuoteSummary({ q }: { q: Quote }) {
  return (
    <Card title="Votre devis">
      <div className="flex items-center justify-between">
        <span className="text-[13px] text-muted">Envoyé le {fmtDayMonth(q.date ?? TODAY)}</span>
        <span className={cn('rounded-full px-2.5 py-0.5 text-[12px] font-semibold', q.status === 'valide' ? 'bg-ok-bg text-ok' : 'bg-warn-bg text-warn')}>{q.status === 'valide' ? 'Accepté' : 'En attente de validation'}</span>
      </div>
      {q.lines?.map((l, i) => (
        <div key={i} className="mt-2 flex justify-between text-[13.5px]">
          <span>
            {l.label} <span className="text-faint">× {l.qty}</span>
          </span>
          <span className="num">{eur(l.qty * l.unit, true)} HT</span>
        </div>
      ))}
      <div className="mt-3 flex justify-between border-t border-line pt-2 text-[16px] font-bold">
        <span>Total TTC</span>
        <span className="num">{eur(q.amount, true)}</span>
      </div>
      {q.file && (
        <div className="mt-2 flex items-center gap-1.5 text-[12.5px] text-electric">
          <FileText size={13} /> {q.file}
        </div>
      )}
    </Card>
  )
}

function ReportForm({ quote, tenantName, onSend }: { quote?: Quote; tenantName?: string; onSend: (r: { note?: string; photos: number; invoice?: { amount: number; file: string } }) => void }) {
  const [note, setNote] = useState('')
  const [before, setBefore] = useState(0)
  const [after, setAfter] = useState(0)
  const [signed, setSigned] = useState(false)
  const [invoice, setInvoice] = useState(true)
  const amount = quote?.amount ?? 0
  return (
    <Card title="Fin des travaux">
      <div className="space-y-3">
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="Ce qui a été fait · ex. moteur remplacé, essais OK" className="w-full rounded-xl border border-line-strong px-3 py-2.5 text-[15px] outline-none focus:border-brand" />
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ['Avant', before, setBefore],
              ['Après', after, setAfter],
            ] as const
          ).map(([l, n, setN]) => (
            <button key={l} onClick={() => setN(n + 1)} className="flex h-20 flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong text-[13px] font-semibold text-muted">
              <Camera size={18} className="text-brand" />
              Photos {l.toLowerCase()} {n ? `· ${n}` : ''}
            </button>
          ))}
        </div>
        <button onClick={() => setSigned(!signed)} className={cn('flex w-full items-center gap-3 rounded-2xl border p-3 text-left', signed ? 'border-ok bg-ok-bg' : 'border-line')}>
          <PenLine size={18} className={signed ? 'text-ok' : 'text-brand'} />
          <span className="flex-1">
            <span className="block text-[14px] font-semibold">{signed ? `Signé par ${tenantName ?? 'l’occupant'} sur place` : 'Faire signer l’occupant'}</span>
            <span className="block text-[12px] text-muted">Bon d’intervention signé sur votre téléphone (simulation)</span>
          </span>
          {signed && <Check size={16} className="text-ok" />}
        </button>
        <label className="flex items-center gap-3 rounded-2xl border border-line p-3">
          <input type="checkbox" checked={invoice} onChange={(e) => setInvoice(e.target.checked)} className="accent-[#1f6bff]" />
          <span className="flex-1 text-[14px]">
            <span className="font-semibold">Joindre ma facture</span>
            <span className="block text-[12px] text-muted">{amount ? `Reprend votre devis : ${eur(amount, true)} TTC` : 'Montant à confirmer'}</span>
          </span>
        </label>
        <Primary disabled={!note.trim() && !after} onClick={() => onSend({ note: [note.trim(), signed ? `bon signé par ${tenantName ?? 'l’occupant'}` : ''].filter(Boolean).join(' · ') || undefined, photos: before + after, invoice: invoice && amount ? { amount, file: 'facture_portail.pdf' } : undefined })}>
          Transmettre à l’agence
        </Primary>
      </div>
    </Card>
  )
}

function ReportSummary({ r, closed }: { r?: { date: string; note?: string; photos: number; invoice?: { amount: number; file: string } }; closed: boolean }) {
  return (
    <Card title="Fin des travaux">
      {r ? (
        <div className="space-y-1 text-[13.5px]">
          <div className="font-semibold">Transmis le {fmtDayMonth(r.date)}</div>
          {r.note && <div className="text-muted">{r.note}</div>}
          <div className="text-muted">
            {r.photos} photo(s){r.invoice ? ` · facture ${eur(r.invoice.amount, true)}` : ''}
          </div>
        </div>
      ) : (
        <div className="text-[13.5px] text-muted">Intervention clôturée par l’agence.</div>
      )}
      {closed && (
        <div className="mt-2 flex items-center gap-1.5 text-[13px] font-semibold text-ok">
          <Check size={14} /> Clôturée par l’agence
        </div>
      )}
      <div className="mt-2 flex items-center gap-1.5 text-[12px] text-faint">
        <CalendarClock size={12} /> Historique conservé dans le dossier du bien
      </div>
    </Card>
  )
}
