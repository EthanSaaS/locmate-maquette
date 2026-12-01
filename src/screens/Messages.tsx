import { RelanceAttachments } from '../ui/RelanceAttachments'
import { ctxOf, relanceTemplateId, tenantVars } from '../lib/templates'
import { relanceAttachments } from '../lib/relanceDocs'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, BellRing, Building2, Check, Clock, Copy, FileText, Image as ImageIcon, Paperclip, Search, Send, Smartphone, Sparkles, Wrench, Zap } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { templates, type Thread, type ThreadMsg } from '../data/threads'
import { TODAY, daysBetween } from '../data/seed'
import { dueOf, statusOf } from '../lib/finance'
import { eur, fmtDate } from '../lib/format'
import { lotStatusMeta, regimeMeta } from '../lib/status'
import { TenantStatementButton } from '../ui/AccountDocs'
import { useStore } from '../store/store'
import { Avatar, Button, Menu, MenuItem, Pills, Seg, Sheet, Status, cn } from '../ui/kit'
import { TICKET_STAGE } from '../data/extra'
import { MVP, mvpThreads, ed } from '../lib/edition'

export function copyText(text: string, toast: (t: { title: string; description?: string }) => void) {
  try {
    navigator.clipboard?.writeText(text).catch(() => {})
  } catch {}
  toast({ title: 'Message copié', description: 'Collez-le dans un e-mail ou WhatsApp si vous le souhaitez' })
}

/** Relances dues selon les règles actives. */
export function usePendingRelances() {
  const echeances = useStore((s) => s.echeances)
  const tenants = useStore((s) => s.tenants)
  const rules = useStore((s) => s.relanceRules)
  return useMemo(() => {
    const ids = [...new Set(echeances.filter((e) => e.due <= TODAY && (statusOf(e) === 'retard' || statusOf(e) === 'partiel')).map((e) => e.tenantId))]
    return ids
      .map((id) => {
        const es = echeances.filter((e) => e.tenantId === id && e.due <= TODAY && dueOf(e) > 0)
        const amount = es.reduce((a, e) => a + dueOf(e), 0)
        const oldest = es.reduce((a, e) => (e.due < a ? e.due : a), TODAY)
        const late = daysBetween(oldest, TODAY)
        const done = Math.max(0, ...es.map((e) => e.relanceLevel))
        const rule = rules.find((r) => r.level === done + 1 && r.enabled && late >= r.day)
        const t = tenants.find((x) => x.id === id)!
        return rule ? { t, amount, late, rule } : null
      })
      .filter(Boolean) as { t: (typeof tenants)[number]; amount: number; late: number; rule: (typeof rules)[number] }[]
  }, [echeances, tenants, rules])
}

export function relanceText(level: number, civ: string, last: string, amount: number) {
  const name = `${civ === 'Mme' ? 'Madame' : 'Monsieur'} ${last}`
  return [
    `Bonjour ${name}, sauf erreur de notre part, ${eur(amount)} restent à régler sur votre loyer. Merci de procéder au règlement dès que possible, ou de nous écrire ici en cas de difficulté.`,
    `Bonjour ${name}, malgré notre précédent rappel, ${eur(amount)} restent impayés à ce jour. Merci de régulariser sous 8 jours. Nous restons disponibles pour convenir d’un échéancier.`,
    `[Modèle à valider par un juriste] ${name}, nous vous mettons en demeure de régler la somme de ${eur(amount)} sous 8 jours. À défaut, le bailleur pourra engager les démarches prévues au bail.`,
  ][level - 1]
}

const suggestions: Record<string, string> = {
  paiement: 'Bonjour Monsieur, merci de nous avoir prévenus. Nous proposons au propriétaire un échéancier en 3 versements de 900 € (15 nov., 15 déc., 15 janv.) et revenons vers vous dès son accord.',
  quittance: ed('Bonjour Madame, votre quittance de septembre est disponible dans l’application, rubrique Documents. Bonne journée !', 'Bonjour Madame, vous trouverez votre quittance de septembre en pièce jointe. Bonne journée !'),
  edl: 'Bonjour Madame, nous vous proposons l’état des lieux de sortie le samedi 30 novembre à 10 h. Merci de nous confirmer ce créneau.',
  incident: 'Bonjour, merci pour votre signalement. Par précaution, n’utilisez plus la prise et coupez le disjoncteur correspondant. Un électricien vous contacte aujourd’hui.',
  devis: 'Bonjour, nous vous recommandons le devis de Chauffage Riviera Démo (5 980 € TTC), le moins cher et le plus rapide. Avec votre accord, nous lançons l’intervention dès demain.',
}
function suggestFor(t: Thread) {
  const last = [...t.messages].reverse().find((x) => x.from === 'contact')
  if (!last || t.messages[t.messages.length - 1].from !== 'contact') return null
  const s = last.text.toLowerCase()
  if (last.type === 'incident' || s.includes('prise')) return suggestions.incident
  if (s.includes('trois fois') || s.includes('payer')) return suggestions.paiement
  if (s.includes('quittance')) return suggestions.quittance
  if (s.includes('état des lieux')) return suggestions.edl
  if (s.includes('conseillez') || s.includes('devis')) return suggestions.devis
  return null
}

export default function Messages() {
  const [params, setParams] = useSearchParams()
  const nav = useNavigate()
  const allThreads = useStore((s) => s.threads)
  const threads = useMemo(() => mvpThreads(allThreads), [allThreads])
  const tenants = useStore((s) => s.tenants)
  const owners = useStore((s) => s.owners)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const readThread = useStore((s) => s.readThread)
  const post = useStore((s) => s.postMessage)
  const toast = useStore((s) => s.toast)
  const pending = usePendingRelances()
  const [f, setF] = useState('tous')
  const [q, setQ] = useState('')
  const [draft, setDraft] = useState('')
  const [relances, setRelances] = useState(false)
  const end = useRef<HTMLDivElement>(null)

  const who = (t: Thread) => {
    if (t.kind === 'locataire') {
      const p = tenants.find((x) => x.id === t.personId)!
      return { name: `${p.firstName} ${p.lastName}`, hue: p.hue, square: false }
    }
    const o = owners.find((x) => x.id === t.personId)!
    return { name: o.name, hue: o.hue, square: o.kind === 'societe' }
  }
  const place = (lotId?: string) => {
    const l = lots.find((x) => x.id === lotId)
    return l ? `${buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}` : ''
  }
  const list = threads.filter((t) => (f === 'tous' || (f === 'non' ? t.unread > 0 : t.kind === f)) && (!q || who(t).name.toLowerCase().includes(q.toLowerCase())))
  const wanted = params.get('t') ? `th-${params.get('t')}` : null
  const selId = wanted && threads.some((t) => t.id === wanted) ? wanted : list[0]?.id
  const sel = threads.find((t) => t.id === selId)
  const suggestion = sel ? suggestFor(sel) : null

  useEffect(() => {
    if (sel?.unread) readThread(sel.id)
    setDraft('')
    setTimeout(() => end.current?.scrollIntoView({ block: 'end' }), 30)
  }, [sel?.id])
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [sel?.messages.length])

  const fileRef = useRef<HTMLInputElement>(null)
  const pick = (kind: 'doc' | 'photo') => {
    if (!fileRef.current) return
    fileRef.current.accept = kind === 'photo' ? 'image/*' : '.pdf,.doc,.docx,.xls,.xlsx,.odt,.txt,application/pdf'
    fileRef.current.click()
  }
  /** Pièces jointes : type et taille vérifiés (10 Mo max), visibles par ce seul destinataire. Les photos gardent un aperçu. */
  const attach = (files: FileList | null) => {
    if (!sel || !files?.length) return
    ;[...files].forEach((file) => {
      const size = file.size < 1e6 ? `${Math.max(1, Math.round(file.size / 1024))} Ko` : `${(file.size / 1e6).toFixed(1).replace('.', ',')} Mo`
      if (file.size > 10e6) return toast({ title: 'Fichier trop lourd', description: `${file.name} · ${size} (10 Mo maximum)`, tone: 'warning' })
      const photo = file.type.startsWith('image/')
      const ok = photo || /\.(pdf|docx?|xlsx?|odt|txt)$/i.test(file.name)
      if (!ok) return toast({ title: 'Format non accepté', description: 'PDF, Word, Excel, texte ou photo', tone: 'warning' })
      const postIt = (image?: string) => {
        post(sel.personId, sel.kind, { from: 'agence', type: 'document', text: photo ? 'Photo' : 'Document joint', date: TODAY, at: 'À l’instant', meta: { doc: file.name, size, image } })
        toast({ title: photo ? 'Photo envoyée' : 'Document envoyé', description: `${file.name} · visible par ce seul destinataire · simulation` })
      }
      if (!photo) return postIt()
      const r = new FileReader()
      r.onload = () => postIt(typeof r.result === 'string' ? r.result : undefined)
      r.onerror = () => postIt()
      r.readAsDataURL(file)
    })
  }

  const send = () => {
    if (!sel || !draft.trim()) return
    post(sel.personId, sel.kind, { from: 'agence', text: draft.trim(), date: TODAY, at: 'À l’instant' })
    setDraft('')
    toast({ title: ed('Message envoyé dans l’espace en ligne', 'Message envoyé'), description: `${who(sel).name} reçoit une notification · simulation` })
  }

  return (
    <div className="mx-auto flex h-full w-full max-w-[1320px] flex-col px-4 pt-[88px] pb-6 md:px-6">
      {MVP && (
        <div className="mb-3 flex items-center gap-4 rounded-[20px] bg-navy px-5 py-3.5 text-white" data-testid="messages-later">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10">
            <Clock size={17} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-bold">Messagerie · à venir</span>
            <span className="block text-[13px] leading-snug text-white/75">Pas encore dans LocMate. Voici ce qui sera possible demain : les échanges avec locataires et propriétaires, à côté de leur dossier, au lieu de WhatsApp et Outlook.</span>
          </span>
          <span className="hidden shrink-0 rounded-full border border-white/25 px-3 py-1 text-[12px] font-semibold whitespace-nowrap md:block">À venir</span>
        </div>
      )}
      <div className="grid min-h-0 flex-1 overflow-hidden rounded-[28px] border border-[#eef1f6] bg-white shadow-[var(--shadow-card)] lg:grid-cols-[330px_1fr] xl:grid-cols-[330px_1fr_300px]">
        {/* Liste */}
        <div className="flex min-h-0 flex-col border-b border-line lg:border-r lg:border-b-0">
          <div className="px-5 pt-5">
            <div className="flex items-center gap-2">
              <h1 className="text-[22px] font-extrabold tracking-[-0.025em]">Messages</h1>
            </div>
            <div className="mt-3 [&>div]:flex-nowrap [&_button]:px-2.5">
              <Seg value={f} onChange={setF} items={[{ value: 'tous', label: `Tous · ${threads.filter((t) => t.unread).length}` }, { value: 'locataire', label: 'Locataires' }, { value: 'proprietaire', label: 'Propriétaires' }]} />
            </div>
            <div className="relative mt-3">
              <Search size={14} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-faint" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher une personne" className="h-9 w-full rounded-xl border border-[#eef1f6] bg-[#f6f8fc] pr-3 pl-8 text-[13px] outline-none placeholder:text-faint focus:border-brand" />
            </div>
          </div>
          {pending.length > 0 && (
            <button onClick={() => setRelances(true)} className="mx-5 mt-3 flex items-center gap-2 rounded-xl bg-[#fff4e0] px-3 py-2 text-left text-[13px] font-semibold text-[#9a5a00]">
              <BellRing size={14} />
              <span className="min-w-0 flex-1">
                {pending.length} relance{pending.length > 1 ? 's' : ''} à envoyer
              </span>
              <ArrowRight size={14} />
            </button>
          )}
          <div className="mt-3 min-h-0 flex-1 overflow-y-auto pb-2">
            <AnimatePresence initial={false}>
              {list.map((t) => {
                const w = who(t)
                const last = t.messages[t.messages.length - 1]
                const on = t.id === sel?.id
                return (
                  <motion.button layout key={t.id} onClick={() => setParams({ t: t.personId }, { replace: true })} className={cn('flex w-full items-center gap-3 border-b border-l-[3px] border-b-[#f1f3f8] px-4 py-3 text-left transition-colors', on ? 'border-l-brand bg-[#eef4ff]' : 'border-l-transparent hover:bg-mist')}>
                    <Avatar name={w.name} hue={w.hue} size={34} square={w.square} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-[14px] font-semibold">{w.name}</span>
                        <span className="shrink-0 text-[12px] text-[#6b7487]">{last.at.replace(' · ', ' ')}</span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        {last.type === 'incident' && <Wrench size={12} className="shrink-0 text-crit" />}
                        {last.type === 'relance' && <BellRing size={12} className="shrink-0 text-warn" />}
                        <span className={cn('truncate text-[12.5px]', t.unread ? 'text-ink' : 'text-muted')}>
                          {last.from === 'agence' ? 'Vous : ' : last.from === 'auto' ? 'Auto : ' : ''}
                          {last.text}
                        </span>
                        {t.unread > 0 && <span className="ml-auto h-2 w-2 shrink-0 rounded-full bg-brand" aria-label={`${t.unread} non lu`} />}
                      </span>
                    </span>
                  </motion.button>
                )
              })}
            </AnimatePresence>
          </div>
        </div>

        {/* Conversation */}
        {sel ? (
          <div className="flex min-h-0 flex-col">
            <div className="flex items-center gap-3 border-b border-[#eef1f6] px-6 py-3.5">
              <Avatar name={who(sel).name} hue={who(sel).hue} size={36} square={who(sel).square} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[15px] font-bold">{who(sel).name}</div>
                <div className="text-[12.5px] text-muted">{sel.kind === 'locataire' ? `Locataire · ${place(sel.lotId)}` : 'Propriétaire'}</div>
              </div>
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-[#f6f8fc] px-6 py-6">
              {sel.messages.map((msg, i) => (
                <Bubble key={msg.id} msg={msg} personId={sel.personId} prevDate={sel.messages[i - 1]?.date} onCopy={() => copyText(msg.text, toast)} onTicket={(id) => nav(`/interventions?id=${id}`)} />
              ))}
              <div ref={end} />
            </div>
            <div className="border-t border-line bg-white px-5 py-4">
              {suggestion && !draft && (
                <button onClick={() => !MVP && setDraft(suggestion)} className="mb-3 flex w-full items-start gap-2 rounded-2xl border border-brand/20 bg-frost/50 px-4 py-2.5 text-left text-[13px] text-electric hover:bg-frost">
                  <Sparkles size={14} className="mt-0.5 shrink-0" />
                  <span className="line-clamp-2">
                    <b className="font-semibold">Réponse suggérée · </b>
                    {suggestion}
                  </span>
                </button>
              )}
              {MVP ? (
                <div className="flex h-11 items-center gap-2 rounded-xl border border-dashed border-line-strong bg-mist px-4 text-[13.5px] text-muted" data-testid="composer-later">
                  <Clock size={15} className="shrink-0" />
                  À venir : l’envoi de messages depuis LocMate.
                </div>
              ) : (
              <div className="flex items-end gap-2">
                <Menu
                  align="left"
                  up
                  width={290}
                  trigger={(toggle) => (
                    <button onClick={toggle} title="Modèles" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-mist text-muted hover:text-ink">
                      <Zap size={17} />
                    </button>
                  )}
                >
                  {(close) => (
                    <>
                      <div className="px-3 pt-2 pb-1 text-[12px] font-semibold text-faint">Modèles</div>
                      {templates.map((tp) => (
                        <MenuItem key={tp.id} onClick={() => (close(), setDraft(tp.text))}>
                          {tp.label}
                        </MenuItem>
                      ))}
                    </>
                  )}
                </Menu>
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), send())}
                  rows={draft.length > 90 ? 3 : 1}
                  placeholder={sel.kind === 'locataire' ? `Écrire à ${tenants.find((x) => x.id === sel.personId)?.firstName ?? ''}…` : 'Écrire un message…'}
                  className="max-h-40 min-h-11 flex-1 resize-none rounded-xl border border-[#dfe4ee] bg-white px-4 py-3 text-[14px] outline-none placeholder:text-faint focus:border-brand"
                />
                <Menu
                  align="right"
                  up
                  width={250}
                  trigger={(toggle) => (
                    <button onClick={toggle} title="Joindre un document ou une photo (10 Mo max)" aria-label="Joindre" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-mist text-muted hover:text-ink" data-testid="attach">
                      <Paperclip size={16} />
                    </button>
                  )}
                >
                  {(close) => (
                    <>
                      <MenuItem icon={<FileText size={16} />} onClick={() => (close(), pick('doc'))}>
                        Document (PDF, Word, Excel)
                      </MenuItem>
                      <MenuItem icon={<ImageIcon size={16} />} onClick={() => (close(), pick('photo'))}>
                        Photo
                      </MenuItem>
                    </>
                  )}
                </Menu>
                <input ref={fileRef} type="file" multiple hidden onChange={(e) => (attach(e.target.files), (e.target.value = ''))} data-testid="attach-input" />
                {draft && (
                  <button onClick={() => copyText(draft, toast)} title="Copier pour e-mail ou WhatsApp" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-mist text-muted hover:text-ink">
                    <Copy size={16} />
                  </button>
                )}
                <Button variant="brand" onClick={send} disabled={!draft.trim()} className="h-11">
                  Envoyer
                </Button>
              </div>
              )}
              {!MVP && <div className="mt-2 pl-[52px] text-[12px] text-faint">Envoyé dans l’espace locataire en ligne. Pour un e-mail ou un WhatsApp, copiez le message.</div>}
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center text-[14px] text-muted">Aucune conversation</div>
        )}

        {/* Contexte */}
        {sel && <Context thread={sel} onRelance={() => setRelances(true)} />}
      </div>
      <RelancesSheet open={relances} onClose={() => setRelances(false)} />
    </div>
  )
}

function Bubble({ msg, personId, prevDate, onCopy, onTicket }: { msg: ThreadMsg; personId: string; prevDate?: string; onCopy: () => void; onTicket: (id: string) => void }) {
  const tickets = useStore((s) => s.tickets)
  const mine = msg.from !== 'contact'
  const day = prevDate !== msg.date
  const dayLabel = msg.date === TODAY ? 'Aujourd’hui' : msg.at.includes('Hier') ? 'Hier' : msg.at.split(' · ')[0]
  return (
    <>
      {day && <div className="py-2 text-center text-[12px] font-semibold text-faint">{dayLabel}</div>}
      <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={cn('group flex items-end gap-2', mine ? 'justify-end' : 'justify-start')}>
        {mine && (
          <button onClick={onCopy} title="Copier" className="mb-1 flex h-8 w-8 items-center justify-center rounded-full text-faint opacity-0 transition group-hover:opacity-100 hover:bg-white hover:text-ink">
            <Copy size={14} />
          </button>
        )}
        {msg.type === 'incident' ? (
          <IncidentCard msg={msg} ticket={tickets.find((t) => t.id === msg.meta?.ticketId)} onOpen={onTicket} />
        ) : msg.type === 'document' && msg.meta?.image ? (
          <figure className="max-w-[min(320px,78%)] overflow-hidden rounded-2xl bg-white shadow-[var(--shadow-card)]" data-testid="msg-photo">
            <img src={msg.meta.image} alt={msg.meta.doc ?? 'Photo jointe'} className="max-h-[260px] w-full object-cover" />
            <figcaption className="px-3.5 py-2 text-[12px] text-muted">
              {msg.meta.doc} · {msg.meta.size} · {msg.at.split(' · ').pop()}
            </figcaption>
          </figure>
        ) : msg.type === 'document' ? (
          <div className="flex max-w-[80%] items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-[var(--shadow-card)]" data-testid="msg-doc">
            <span className="flex h-9 w-8 items-center justify-center rounded-lg bg-frost text-[9px] font-bold text-brand uppercase">{(msg.meta?.doc?.match(/\.(\w+)$/)?.[1] ?? 'pdf').slice(0, 4)}</span>
            <span>
              <span className="block text-[14px] font-semibold">{msg.meta?.doc}</span>
              <span className="block text-[12px] text-muted">
                {msg.from === 'auto' ? 'Envoyé automatiquement' : 'Pièce jointe'}
                {msg.meta?.size ? ` · ${msg.meta.size}` : ''} · {msg.at}
              </span>
            </span>
          </div>
        ) : (
          <div className={cn('max-w-[78%] rounded-2xl px-4 py-3 text-[14px] leading-relaxed', msg.from === 'contact' ? 'rounded-bl-md bg-white text-ink shadow-[var(--shadow-card)]' : msg.type === 'relance' ? 'rounded-br-md border border-warn/20 bg-warn-bg text-ink' : msg.from === 'auto' ? 'rounded-br-md bg-frost text-ink' : 'btn-brand rounded-br-md text-white')}>
            {(msg.type === 'relance' || msg.from === 'auto') && (
              <div className={cn('mb-1 flex items-center gap-1.5 text-[12px] font-semibold', msg.type === 'relance' ? 'text-warn' : 'text-electric')}>
                {msg.type === 'relance' ? <BellRing size={12} /> : <Zap size={12} />}
                {msg.type === 'relance' ? `Relance ${msg.from === 'auto' ? 'automatique' : ''} · niveau ${msg.meta?.level ?? 1}` : 'Message automatique'}
              </div>
            )}
            {msg.text}
            {msg.type === 'relance' && msg.meta?.attachments?.length ? <RelanceAttachments items={msg.meta.attachments} r={{ tenantId: personId, level: msg.meta.level ?? 1, subject: msg.meta.subject ?? 'Relance', text: msg.text, date: msg.date }} /> : null}
            <div className={cn('mt-1 text-right text-[12px]', msg.from === 'agence' && msg.type !== 'relance' ? 'text-white/70' : 'text-faint')}>
              {msg.at.split(' · ').pop()}
              {mine && ' · Lu'}
            </div>
          </div>
        )}
      </motion.div>
    </>
  )
}

const ticketStage: Record<string, string> = Object.fromEntries(Object.entries(TICKET_STAGE).map(([k, v]) => [k, v.agency]))
function IncidentCard({ msg, ticket, onOpen }: { msg: ThreadMsg; ticket?: { id: string; title: string; stage: string; urgency: string }; onOpen: (id: string) => void }) {
  return (
    <div className="w-[min(380px,85%)] overflow-hidden rounded-2xl rounded-bl-md bg-white shadow-[var(--shadow-card)]">
      <div className="flex items-center gap-2 bg-crit-bg px-4 py-2 text-[12px] font-semibold text-crit">
        <Wrench size={13} /> Signalement depuis l’espace en ligne
      </div>
      <div className="px-4 py-3">
        <div className="text-[15px] font-semibold">{ticket?.title ?? msg.text}</div>
        <div className="mt-1 text-[13px] text-muted">{msg.text}</div>
        {ticket && (
          <div className="mt-3 flex items-center justify-between">
            <Status tone={ticket.stage === 'nouveau' ? 'crit' : ticket.stage === 'termine' ? 'ok' : 'brand'}>{ticketStage[ticket.stage]}</Status>
            <button onClick={() => onOpen(ticket.id)} className="text-[13px] font-semibold text-brand">
              Suivre →
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

function Context({ thread, onRelance }: { thread: Thread; onRelance: () => void }) {
  const nav = useNavigate()
  const tenant = useStore((s) => s.tenants.find((t) => t.id === thread.personId))
  const owner = useStore((s) => s.owners.find((o) => o.id === thread.personId))
  const lot = useStore((s) => s.lots.find((l) => l.id === thread.lotId))
  const b = useStore((s) => s.buildings.find((x) => x.id === lot?.buildingId))
  const lease = useStore((s) => s.leases.find((l) => l.id === lot?.leaseId))
  const echeances = useStore((s) => s.echeances)
  const allTickets = useStore((s) => s.tickets)
  const allLots = useStore((s) => s.lots)
  const owed = tenant ? echeances.filter((e) => e.tenantId === tenant.id && e.due <= TODAY).reduce((a, e) => a + dueOf(e), 0) : 0
  const tickets = MVP ? [] : allTickets.filter((t) => t.lotId === lot?.id && t.stage !== 'termine')
  const lotOwner = useStore((s) => s.owners.find((o) => o.id === lot?.ownerId))
  const lastPay = tenant ? echeances.filter((e) => e.tenantId === tenant.id).flatMap((e) => e.payments).sort((x, y) => y.date.localeCompare(x.date))[0] : undefined
  return (
    <aside className="hidden min-h-0 flex-col overflow-y-auto border-l border-line p-5 xl:flex" aria-label="Le bien en un coup d’œil">
      {tenant && lot && b && (
        <div className="flex min-h-full flex-col" data-testid="glance">
          <div className="text-[11px] font-bold tracking-[0.08em] text-[#6b7487] uppercase">Le bien en un coup d’œil</div>
          <div className="mt-1.5 text-[17px] font-bold">
            {b.name} · {lot.number}
          </div>
          <div className="text-[12.5px] text-muted">
            {b.quartier} · {lot.type} · {lot.surface} m²
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Status tone={lotStatusMeta[lot.status].tone}>{lotStatusMeta[lot.status].label}</Status>
            {lease && <Status tone="neutral">{regimeMeta[lease.regime].label}</Status>}
          </div>
          <dl className="mt-4 divide-y divide-[#eef1f6] text-[13px]">
            <div className="flex items-baseline justify-between gap-3 py-2">
              <dt className="text-muted">Solde dû</dt>
              <dd className={cn('num font-bold', owed > 0 ? 'text-[#b42318]' : 'text-[#0f7a4a]')}>
                {owed > 0 ? `${eur(owed)} dus` : 'À jour'}
                {owed > 0 && (
                  <button onClick={onRelance} className="ml-2 text-[12px] font-semibold text-brand">
                    Relancer
                  </button>
                )}
              </dd>
            </div>
            {[
              ['Loyer + charges', lease ? `${eur(lease.rent)} + ${eur(lease.charges)}` : '—'],
              ['Dernier paiement', lastPay ? `${eur(lastPay.amount)} · ${fmtDate(lastPay.date)}` : '—'],
              ['Bail', lease ? `jusqu’au ${fmtDate(lease.end)}` : '—'],
              ['Dépôt de garantie', lease?.deposit ? eur(lease.deposit) : '—'],
              ...(MVP ? [] : [['Incidents en cours', tickets.length ? String(tickets.length) : 'Aucun']]),
              ['Propriétaire', lotOwner?.name ?? '—'],
            ].map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between gap-3 py-2">
                <dt className="text-muted">{k}</dt>
                <dd className="num truncate text-right font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
          {tickets.map((t) => (
            <button key={t.id} onClick={() => nav(`/interventions?id=${t.id}`)} className="mt-2 flex items-center gap-2.5 rounded-xl bg-[#f6f8fc] px-3 py-2 text-left">
              <Wrench size={14} className="text-[#b42318]" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold">{t.title}</span>
                <span className="block text-[12px] text-muted">{ticketStage[t.stage]}</span>
              </span>
            </button>
          ))}
          <div className="mt-5 space-y-1">
            <Button className="w-full" onClick={() => nav(`/biens/${lot.id}`)}>
              Ouvrir la fiche du bien
            </Button>
            <TenantStatementButton tenantId={tenant.id} className="flex h-10 w-full items-center justify-center rounded-xl text-[14px] font-semibold text-brand hover:bg-frost">
              Relevé de compte
            </TenantStatementButton>
            {!MVP && <button onClick={() => nav(`/app-locataire/${tenant.id}`)} className="h-9 w-full text-[13px] font-semibold text-muted hover:text-ink">
              Voir son espace
            </button>}
          </div>
        </div>
      )}
      {owner && (
        <>
          <div className="rounded-2xl bg-mist p-4">
            <div className="text-[12px] text-faint">Propriétaire</div>
            <div className="mt-0.5 text-[15px] font-bold">{owner.name}</div>
            <div className="text-[13px] text-muted">{allLots.filter((l) => l.ownerId === owner.id).length} biens confiés</div>
          </div>
          <div className="mt-auto space-y-2 pt-5">
            <Button className="w-full" onClick={() => nav(`/proprietaires/${owner.id}`)}>
              Fiche propriétaire
            </Button>
            {!MVP && <Button className="w-full" variant="ghost" icon={<Smartphone size={15} />} onClick={() => nav(`/espace/${owner.id}`)}>
              Voir son espace
            </Button>}
          </div>
        </>
      )}
    </aside>
  )
}

export function RelancesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const nav = useNavigate()
  const pending = usePendingRelances()
  const rules = useStore((s) => s.relanceRules)
  const toggleRule = useStore((s) => s.toggleRule)
  const sendRelance = useStore((s) => s.sendRelance)
  const toast = useStore((s) => s.toast)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const [sent, setSent] = useState<string[]>([])
  useEffect(() => {
    if (open) setSent([])
  }, [open])
  const place = (id: string) => {
    const l = lots.find((x) => x.id === id)!
    return `${buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}`
  }
  const echeances = useStore((x) => x.echeances)
  const state = useStore()
  const fill = useStore((x) => x.fillTemplate)
  const [edits, setEdits] = useState<Record<string, string>>({})
  const modelOf = (p: (typeof pending)[number]) => fill(relanceTemplateId(p.rule.level), tenantVars(ctxOf(state), p.t.id, { amount: p.amount }))
  const textOf = (p: (typeof pending)[number]) => edits[p.t.id] ?? modelOf(p)
  const sendOne = (p: (typeof pending)[number]) => {
    const text = textOf(p)
    sendRelance({ tenantId: p.t.id, level: p.rule.level, date: TODAY, subject: p.rule.label, amount: p.amount, channel: p.rule.channel === 'courrier' ? 'Courrier' : 'E-mail', text })
    setSent((x) => [...x, p.t.id])
  }
  const appPending = pending.filter((p) => p.rule.channel === 'app' && !sent.includes(p.t.id))
  return (
    <Sheet
      open={open}
      onClose={onClose}
      width={620}
      title="Relances"
      subtitle="Préparées automatiquement selon vos règles. Vous gardez la main."
      footer={
        appPending.length > 1 ? (
          <Button variant="brand" icon={<Send size={16} />} onClick={() => (appPending.forEach(sendOne), toast({ title: `${appPending.length} relances envoyées dans l’application`, description: 'Chaque locataire reçoit une notification · simulation' }))}>
            Tout envoyer dans l’app
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-7">
        <div className="space-y-3">
          {pending.length === 0 && <div className="rounded-2xl bg-ok-bg p-5 text-[14px] text-ok">Aucune relance à envoyer.</div>}
          {pending.map((p) => {
            const done = sent.includes(p.t.id)
            const text = textOf(p)
            return (
              <motion.div layout key={p.t.id} className={cn('rounded-2xl border p-5 transition', done ? 'border-ok/25 bg-ok-bg/50' : 'border-line bg-white')}>
                <div className="flex items-start gap-3">
                  <Avatar name={`${p.t.firstName} ${p.t.lastName}`} hue={p.t.hue} size={38} />
                  <div className="min-w-0 flex-1">
                    <div className="text-[15px] font-semibold">
                      {p.t.firstName} {p.t.lastName}
                    </div>
                    <div className="text-[13px] text-muted">
                      {place(p.t.lotId!)} · {p.late} jours de retard
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="num text-[15px] font-bold text-crit">{eur(p.amount)}</div>
                    <Status tone={p.rule.level === 3 ? 'crit' : 'warn'}>{p.rule.label}</Status>
                  </div>
                </div>
                {done ? (
                  <p className="mt-3 rounded-2xl bg-mist px-4 py-3 text-[14px] leading-relaxed whitespace-pre-line text-body">{text}</p>
                ) : (
                  <>
                    <textarea value={text} onChange={(e) => setEdits((x) => ({ ...x, [p.t.id]: e.target.value }))} rows={6} aria-label={`Message de relance pour ${p.t.firstName} ${p.t.lastName}`} className="mt-3 w-full rounded-2xl border border-line bg-white px-4 py-3 text-[14px] leading-relaxed outline-none focus:border-brand" data-testid="relance-edit" />
                    {edits[p.t.id] !== undefined && edits[p.t.id] !== modelOf(p) && (
                      <button onClick={() => setEdits((x) => { const n = { ...x }; delete n[p.t.id]; return n })} className="mt-1 text-[12.5px] font-semibold text-brand">
                        Rétablir le modèle
                      </button>
                    )}
                  </>
                )}
                {!done && (
                  <div className="mt-2" data-testid="relance-pdfs">
                    <div className="text-[12px] font-semibold text-muted">{p.rule.channel === 'app' ? 'Joints en PDF' : 'À imprimer et envoyer en recommandé avec AR'}</div>
                    <RelanceAttachments compact items={relanceAttachments({ echeances }, p.t.id, p.rule.label, TODAY)} r={{ tenantId: p.t.id, level: p.rule.level, subject: p.rule.label, text, date: TODAY }} />
                  </div>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {done ? (
                    <span className="flex items-center gap-1.5 text-[14px] font-semibold text-ok">
                      <Check size={15} strokeWidth={3} /> {p.rule.channel === 'app' ? 'Envoyée dans l’application' : 'Marquée comme envoyée'}
                    </span>
                  ) : p.rule.channel === 'app' ? (
                    <Button size="sm" variant="brand" icon={<Send size={14} />} onClick={() => (sendOne(p), toast({ title: 'Relance envoyée dans l’application', description: `${p.t.firstName} ${p.t.lastName}` }))}>
                      Envoyer dans l’app
                    </Button>
                  ) : (
                    <Button size="sm" variant="brand" icon={<FileText size={14} />} onClick={() => (sendOne(p), toast({ title: 'Mise en demeure marquée comme envoyée', description: 'Courrier envoyé hors de LocMate' }))}>
                      Marquer comme envoyée par courrier
                    </Button>
                  )}
                  {!done && (
                    <Button size="sm" icon={<Copy size={14} />} onClick={() => copyText(text, toast)}>
                      Copier
                    </Button>
                  )}
                </div>
              </motion.div>
            )
          })}
        </div>

        <div>
          <div className="mb-3 text-[13px] font-semibold text-body">Vos règles de relance</div>
          <div className="card divide-y divide-line">
            {rules.map((r) => (
              <div key={r.level} className="flex items-center gap-4 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-semibold">
                    {r.label} · J+{r.day}
                  </div>
                  <div className="text-[13px] text-muted">{r.channel === 'app' ? 'Message dans l’application' : 'Courrier, envoyé hors de LocMate (modèle à copier)'}</div>
                </div>
                {r.channel === 'app' && (
                  <button onClick={() => toggleRule(r.level, { mode: r.mode === 'auto' ? 'validation' : 'auto' })} className={cn('rounded-full px-3 py-1 text-[12px] font-semibold', r.mode === 'auto' ? 'bg-frost text-electric' : 'bg-mist text-muted')}>
                    {r.mode === 'auto' ? 'Automatique' : 'À valider'}
                  </button>
                )}
                <button onClick={() => toggleRule(r.level, { enabled: !r.enabled })} role="switch" aria-checked={r.enabled} className={cn('relative h-7 w-12 shrink-0 rounded-full transition-colors', r.enabled ? 'bg-brand' : 'bg-line-strong')}>
                  <motion.span className="absolute top-1 left-1 h-5 w-5 rounded-full bg-white shadow" animate={{ x: r.enabled ? 20 : 0 }} transition={{ type: 'spring', stiffness: 600, damping: 35 }} />
                </button>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[12px] text-faint">Délais et formulations d’exemple, à valider au regard du droit monégasque. En mode automatique, le rappel part seul dans l’application à la date prévue.</p>
          <button onClick={() => (onClose(), nav('/parametres?section=relances'))} className="mt-2 text-[13px] font-semibold text-brand">
            Modifier les délais de toutes les relances →
          </button>
        </div>
      </div>
    </Sheet>
  )
}
