import { motion } from 'motion/react'
import { Building2, Camera, Check, FileText, Send, ShieldCheck, User, Wrench } from 'lucide-react'
import { useState } from 'react'
import { DAY_PART, type DayPart, type Party, type Ticket } from '../data/extra'
import { phaseIndex, phasesOf } from '../lib/incidentFlow'
import { eur, fmtDayMonth } from '../lib/format'
import { useStore } from '../store/store'
import { cn } from './kit'

/** Suivi façon livraison : 4 étapes, la position actuelle mise en avant. */
export function PhaseBar({ t, compact, dark, bars }: { t: Ticket; compact?: boolean; dark?: boolean; bars?: boolean }) {
  const idx = phaseIndex(t)
  const closed = t.stage === 'termine'
  const PHASES = phasesOf(t)
  const n = PHASES.length
  const dates = t.handledBy === 'assurance' ? [t.reported, t.insurerFollow?.since, t.insurerFollow?.closedAt] : [t.reported, t.quotes?.[0]?.date, t.intervention?.date, t.invoice?.date ?? t.artisanReport?.date]
  // Bureau : 4 barres datées (le mobile garde les pastilles)
  if (bars)
    return (
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }} data-testid="phase-bars">
        {PHASES.map((p, i) => {
          const done = i < idx || closed
          const cur = i === idx && !closed
          return (
            <div key={p} className="min-w-0">
              <span className={cn('block h-1.5 rounded-full', done ? 'bg-ok' : cur ? 'bg-brand' : 'bg-line')} />
              <span className={cn('mt-2 block truncate text-[13px] font-semibold', cur ? 'text-ink' : done ? 'text-body' : 'text-faint')}>{p}</span>
              <span className="block text-[12px] text-faint">{done && dates[i] ? fmtDayMonth(dates[i]!) : cur ? 'en cours' : '—'}</span>
            </div>
          )
        })}
      </div>
    )
  if (compact)
    return (
      <div className="flex items-center gap-1">
        {PHASES.map((p, i) => (
          <span key={p} title={p} className={cn('h-1.5 flex-1 rounded-full', i < idx || closed ? 'bg-ok' : i === idx ? 'bg-brand' : dark ? 'bg-white/15' : 'bg-line')} />
        ))}
      </div>
    )
  return (
    <div className="relative">
      <div className="absolute top-[15px] h-[3px] rounded-full bg-line" style={{ left: `${50 / n}%`, right: `${50 / n}%` }} />
      <motion.div className="absolute top-[15px] h-[3px] rounded-full bg-gradient-to-r from-ok to-brand" style={{ left: `${50 / n}%` }} initial={{ width: 0 }} animate={{ width: `${((closed ? n - 1 : idx) * 100) / n}%` }} transition={{ duration: 0.8, ease: 'easeOut' }} />
      <div className="relative grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {PHASES.map((p, i) => {
          const done = i < idx || closed
          const cur = i === idx && !closed
          return (
            <div key={p} className="flex flex-col items-center text-center">
              <span className={cn('relative flex h-8 w-8 items-center justify-center rounded-full border-[3px] text-[12px] font-bold transition', done ? 'border-ok bg-ok text-white' : cur ? 'border-brand bg-white text-brand' : 'border-line bg-white text-faint')}>
                {done ? <Check size={14} strokeWidth={3} /> : i + 1}
                {cur && <span className="absolute inset-0 animate-ping rounded-full border-2 border-brand/40" />}
              </span>
              <span className={cn('mt-1.5 text-[12.5px] font-semibold', cur ? 'text-ink' : done ? 'text-body' : 'text-faint')}>{p}</span>
              <span className="text-[11px] text-faint">{done && dates[i] ? fmtDayMonth(dates[i]!) : cur ? 'en cours' : ''}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

const PARTS: DayPart[] = ['matin', 'apresmidi', 'soir']
const dayLabel = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' })

/**
 * Créneaux croisés : disponibilités du locataire (vert), proposition de l'artisan (bleu), rendez-vous confirmé (plein).
 * En mode sélection, on choisit une case puis une heure.
 */
export function SlotGrid({ days, t, onPick, pickLabel = 'Choisir ce créneau', allowAny }: { days: string[]; t: Ticket; onPick?: (date: string, time: string) => void; pickLabel?: string; allowAny?: boolean }) {
  const [sel, setSel] = useState<{ date: string; part: DayPart } | null>(null)
  const [time, setTime] = useState('')
  const avail = (d: string, p: DayPart) => t.tenantSlots?.some((x) => x.date === d && x.part === p)
  const partOf = (h: string): DayPart => (h < '13:00' ? 'matin' : h < '18:00' ? 'apresmidi' : 'soir')
  const prop = t.slotProposal && t.slotProposal.status === 'proposee' ? t.slotProposal : undefined
  const conf = t.intervention && (t.stage === 'programme' || t.stage === 'en_cours') ? t.intervention : undefined
  return (
    <div>
      <div className="no-scrollbar overflow-x-auto">
        <div className="grid min-w-[440px] gap-1" style={{ gridTemplateColumns: `88px repeat(${days.length}, minmax(0, 1fr))` }}>
          <span />
          {days.map((d) => (
            <span key={d} className="pb-1 text-center text-[11.5px] font-semibold text-muted capitalize">
              {dayLabel(d)}
            </span>
          ))}
          {PARTS.map((p) => (
            <div key={p} className="contents">
              <span className="flex flex-col justify-center pr-2 text-[11.5px] leading-tight">
                <span className="font-semibold text-body">{DAY_PART[p].label}</span>
                <span className="text-faint">{DAY_PART[p].hours}</span>
              </span>
              {days.map((d) => {
                const a = avail(d, p)
                const isProp = prop && prop.date === d && partOf(prop.time) === p
                const isConf = conf && conf.date === d && partOf(conf.time) === p
                const isSel = sel?.date === d && sel.part === p
                const can = !!onPick && (a || allowAny)
                return (
                  <button
                    key={d + p}
                    disabled={!can}
                    onClick={() => (setSel({ date: d, part: p }), setTime(DAY_PART[p].times[0]))}
                    className={cn(
                      'relative h-11 rounded-xl border text-[11px] font-semibold transition',
                      isConf ? 'border-navy bg-navy text-white' : isSel ? 'border-brand bg-brand text-white' : isProp ? 'border-brand bg-frost text-electric ring-2 ring-brand/30' : a ? 'border-ok/30 bg-ok-bg text-ok' : 'border-line bg-white text-faint',
                      can && !isSel && !isConf && 'hover:border-brand',
                      !can && 'cursor-default',
                    )}
                  >
                    {isConf ? conf!.time.replace(':', 'h') : isProp ? prop!.time.replace(':', 'h') : a ? 'Dispo' : ''}
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded bg-ok-bg ring-1 ring-ok/30" /> Locataire disponible
        </span>
        {prop && (
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded bg-frost ring-1 ring-brand" /> Proposé par l’artisan
          </span>
        )}
        {conf && (
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded bg-navy" /> Rendez-vous confirmé
          </span>
        )}
        {!t.tenantSlots?.length && <span className="text-warn">Le locataire n’a pas encore donné ses disponibilités.</span>}
      </div>
      {sel && onPick && (
        <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-mist p-3">
          <span className="text-[12.5px] font-semibold capitalize">{dayLabel(sel.date)} ·</span>
          {DAY_PART[sel.part].times.map((h) => (
            <button key={h} onClick={() => setTime(h)} className={cn('h-8 rounded-full border px-3 text-[12.5px] font-semibold', time === h ? 'border-brand bg-white text-electric' : 'border-line bg-white')}>
              {h.replace(':', ' h ')}
            </button>
          ))}
          <button onClick={() => (onPick(sel.date, time), setSel(null))} className="btn-brand ml-auto h-9 rounded-full px-4 text-[12.5px] font-semibold text-white">
            {pickLabel}
          </button>
        </motion.div>
      )}
    </div>
  )
}

const PARTY: Record<Party, { label: string; icon: typeof User; tone: string }> = {
  locataire: { label: 'Locataire', icon: User, tone: 'bg-ok-bg text-ok' },
  agence: { label: 'Agence', icon: Building2, tone: 'bg-frost text-electric' },
  artisan: { label: 'Artisan', icon: Wrench, tone: 'bg-warn-bg text-warn' },
  assurance: { label: 'Assurance', icon: ShieldCheck, tone: 'bg-[#f3efff] text-[#7c3aed]' },
}

type Item = { key: string; date: string; seq?: number; at?: string; from: Party; to?: Party | 'tous'; text?: string; card?: 'photos' | 'quote' | 'slot' | 'rdv' | 'done'; amount?: number; sub?: string }

/** Fil d'échanges à trois. Chacun ne voit que les messages qui le concernent ; les étapes clés apparaissent en cartes. */
export function Thread({ t, viewer, names }: { t: Ticket; viewer: Party; names: Partial<Record<Party, string>> }) {
  const items: Item[] = []
  const visible = (to: Party | 'tous', from: Party) => viewer === 'agence' || from === viewer || to === viewer || to === 'tous'
  // Les étapes clés prennent la date et la place de leur ligne d'historique
  const at = (re: RegExp) => {
    const i = t.log.findIndex((l) => re.test(l.label))
    return i >= 0 ? { seq: i, date: t.log[i].date } : {}
  }
  if (!(t.thread ?? []).some((m) => m.from === 'locataire') && viewer !== 'artisan') items.push({ key: 'sig', date: t.reported, from: t.reportedBy.startsWith('Agence') ? 'agence' : 'locataire', text: t.description })
  if (t.photos) items.push({ key: 'ph', date: t.reported, from: t.reportedBy.startsWith('Agence') ? 'agence' : 'locataire', card: 'photos', sub: `${t.photos} photo${t.photos > 1 ? 's' : ''}` })
  ;(t.thread ?? []).forEach((m) => visible(m.to, m.from) && items.push({ key: m.id, date: m.date, seq: m.seq, at: m.at, from: m.from, to: m.to, text: m.text }))
  ;(t.quotes ?? []).forEach((q, i) => (viewer !== 'locataire' || false) && items.push({ key: `q${i}`, date: q.date ?? t.reported, ...at(/Devis (déposé|reçu|ajouté)/), from: q.source === 'portail' ? 'artisan' : 'agence', card: 'quote', amount: q.amount, sub: `${q.supplier}${q.status === 'valide' ? ' · accepté' : q.status === 'refuse' ? ' · refusé' : ''}` }))
  if (t.slotProposal) items.push({ key: 'sp', date: t.slotProposal.at, ...at(/Créneau proposé/), from: 'artisan', card: 'slot', sub: `${fmtDayMonth(t.slotProposal.date)} à ${t.slotProposal.time.replace(':', ' h ')}${t.slotProposal.status === 'acceptee' ? ' · confirmé' : t.slotProposal.status === 'refusee' ? ' · non retenu' : ''}` })
  if (t.intervention && t.stage !== 'nouveau') items.push({ key: 'rdv', date: t.intervention.date, ...at(/Rendez-vous confirmé|Créneau confirmé|Intervention programmée|planifiée/), from: 'agence', card: 'rdv', sub: `${fmtDayMonth(t.intervention.date)} à ${t.intervention.time.replace(':', ' h ')}` })
  if (t.artisanReport) items.push({ key: 'done', date: t.artisanReport.date, ...at(/Fin des travaux/), from: 'artisan', card: 'done', sub: `${t.artisanReport.photos} photo(s)${t.artisanReport.invoice && viewer !== 'locataire' ? ` · facture ${eur(t.artisanReport.invoice.amount)}` : ''}` })
  items.sort((a, b) => a.date.localeCompare(b.date) || (a.seq ?? -1) - (b.seq ?? -1) || (a.at ?? '').localeCompare(b.at ?? ''))
  return (
    <div className="space-y-2.5">
      {items.map((it) => {
        const P = PARTY[it.from]
        const mine = it.from === viewer
        return (
          <div key={it.key} className={cn('flex gap-2.5', mine && 'flex-row-reverse')}>
            <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full', P.tone)}>
              <P.icon size={14} />
            </span>
            <div className={cn('max-w-[78%]', mine && 'text-right')}>
              <div className="text-[11px] text-faint">
                {names[it.from] ?? P.label} · {fmtDayMonth(it.date)}
                {it.at ? ` ${it.at}` : ''}
                {viewer === 'agence' && it.to && it.to !== 'tous' && it.from === 'agence' ? ` · à ${it.to === 'locataire' ? 'locataire' : 'artisan'}` : ''}
              </div>
              {it.text && <div className={cn('mt-0.5 inline-block rounded-2xl px-3.5 py-2 text-left text-[13.5px] leading-snug', mine ? 'bg-navy text-white' : 'bg-mist text-body')}>{it.text}</div>}
              {it.card && (
                <div className="mt-0.5 inline-flex items-center gap-2.5 rounded-2xl border border-line bg-white px-3.5 py-2.5 text-left">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-frost text-brand">{it.card === 'photos' ? <Camera size={15} /> : it.card === 'quote' ? <FileText size={15} /> : <Check size={15} />}</span>
                  <span>
                    <span className="block text-[13px] font-semibold">{it.card === 'photos' ? 'Photos jointes' : it.card === 'quote' ? `Devis · ${eur(it.amount ?? 0)}` : it.card === 'slot' ? 'Créneau proposé' : it.card === 'rdv' ? 'Rendez-vous fixé' : 'Travaux terminés'}</span>
                    <span className="block text-[12px] text-muted">{it.sub}</span>
                  </span>
                </div>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** Zone d'écriture avec choix du destinataire (le locataire ne voit jamais les échanges agence-artisan). */
export function Composer({ t, from, targets }: { t: Ticket; from: Party; targets: (Party | 'tous')[] }) {
  const post = useStore((s) => s.postIncidentMessage)
  const [to, setTo] = useState<Party | 'tous'>(targets[0])
  const [text, setText] = useState('')
  const label = (x: Party | 'tous') => (x === 'tous' ? 'Locataire et artisan' : x === 'locataire' ? 'Locataire' : x === 'artisan' ? 'Artisan' : x === 'assurance' ? 'Assurance' : 'Agence')
  return (
    <div className="rounded-2xl border border-line bg-white p-2">
      {targets.length > 1 && (
        <div className="mb-1.5 flex flex-wrap gap-1 px-1">
          {targets.map((x) => (
            <button key={x} onClick={() => setTo(x)} className={cn('h-7 rounded-full px-2.5 text-[11.5px] font-semibold', to === x ? 'bg-navy text-white' : 'bg-mist text-body')}>
              {label(x)}
            </button>
          ))}
        </div>
      )}
      <div className="flex items-center gap-2">
        <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && text.trim() && (post(t.id, from, to, text.trim()), setText(''))} placeholder={`Écrire ${targets.length > 1 ? `à : ${label(to).toLowerCase()}` : 'un message'}…`} className="h-9 min-w-0 flex-1 bg-transparent px-2 text-[13.5px] outline-none" />
        <button disabled={!text.trim()} onClick={() => (post(t.id, from, to, text.trim()), setText(''))} className="btn-brand flex h-9 w-9 items-center justify-center rounded-full text-white disabled:opacity-40">
          <Send size={14} />
        </button>
      </div>
    </div>
  )
}

/**
 * Historique de l'incident, même présentation pour l'agence, le locataire et le propriétaire.
 * Alimenté par le journal de l'incident ; chacun ne voit que ce qui le concerne (pas de montants pour le locataire,
 * pas de notes internes ni d'attribution pour le locataire et le propriétaire).
 */
const INTERNAL = /^(Commentaire|Attribué|Lien|Lien ouvert|Pris en compte par|Catégorie|Urgence|Statut)/
const stripAmounts = (s: string) => s.replace(/\s*[·:(]?\s*[−-]?\s?\d[\d\s  ]*(,\d+)?\s?€\)?/g, '').replace(/\s+·\s*$/, '').trim()
export function IncidentTimeline({ t, viewer, next }: { t: Ticket; viewer: 'agence' | 'locataire' | 'proprietaire'; next?: string }) {
  const rows = t.log
    .filter((l) => viewer === 'agence' || !INTERNAL.test(l.label))
    .map((l) => ({ date: l.date, label: viewer === 'locataire' ? stripAmounts(l.label) : l.label }))
    .filter((l) => l.label)
  const done = t.stage === 'termine'
  return (
    <div data-testid="incident-timeline">
      {rows.map((r, i) => (
        <TimelineRow key={i} date={fmtDayMonth(r.date)} text={r.label} done last={done && i === rows.length - 1} />
      ))}
      {!done && next && <TimelineRow date="Maintenant" text={next} done={false} />}
      {!done && <TimelineRow date="Ensuite" text={viewer === 'locataire' ? 'Demande résolue : vous pourrez confirmer que tout est réglé' : 'Intervention terminée, puis clôture'} done={false} last />}
    </div>
  )
}
function TimelineRow({ date, text, done, last }: { date: string; text: string; done: boolean; last?: boolean }) {
  return (
    <div className="relative flex gap-3 pb-3.5">
      {!last && <span className="absolute top-[18px] -bottom-1 left-[5px] w-0.5 bg-line" />}
      <span className={cn('mt-[3px] h-3 w-3 shrink-0 rounded-full', done ? 'bg-ok' : 'bg-white ring-2 ring-brand ring-inset')} />
      <span className="min-w-0 flex-1">
        <span className="block text-[12px] font-bold text-muted">{date}</span>
        <span className="block text-[13.5px] leading-snug font-semibold">{text}</span>
      </span>
    </div>
  )
}
