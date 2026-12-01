import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, Bell, Check, ChevronDown, ChevronRight, Download, FileText, Home, MessageCircle, Phone, PieChart, Send, Wrench } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { NotifBell } from '../ui/PhoneNotifs'
import { useNavigate, useParams } from 'react-router-dom'
import { PERIOD, TODAY } from '../data/seed'
import { ownerStatement, r2 } from '../lib/finance'
import { capitalize, eur, fmtDate, monthLabel } from '../lib/format'
import { useStatementInput } from '../lib/selectors'
import { usePlanHas, useStore } from '../store/store'
import { Avatar, Symbol, Wordmark, cn } from '../ui/kit'
import { OwnerVatSummary } from '../ui/Vat'
import { useLotAccounts } from '../lib/lotAccounts'
import { ownerStatementHtml } from '../lib/financeDocs'
import { OwnerQuarterButton, OwnerYearButton, LAST_QUARTER_MONTH } from '../ui/AccountDocs'
import { quarterOf } from '../lib/annual'
import { HtmlPrintPreview } from '../ui/LeasePrint'
import { TICKET_STAGE, stageText } from '../data/extra'
import { IncidentTimeline } from '../ui/IncidentKit'
import { nextAction } from '../lib/incidents'

type Tab = 'accueil' | 'finances' | 'documents'

export default function Portal() {
  const { id = 'o1' } = useParams()
  const nav = useNavigate()
  const owners = useStore((s) => s.owners)
  const owner = owners.find((o) => o.id === id) ?? owners[0]
  return (
    <div className="luminous relative min-h-full overflow-hidden">
      <div className="relative mx-auto flex min-h-full max-w-[1160px] items-center justify-center gap-20 md:px-10 md:py-10">
        <div className="hidden max-w-[400px] lg:block">
          <button onClick={() => nav(-1)} className="mb-12 flex items-center gap-1.5 text-[14px] font-medium text-muted hover:text-ink">
            <ArrowLeft size={16} /> Retour
          </button>
          <div className="flex items-center gap-3"><Symbol size={48} beside /><Wordmark className="text-[30px]" /></div>
          <h1 className="mt-8 text-[44px] leading-[1.05] font-bold tracking-[-0.035em]">L’espace propriétaire.</h1>
          <p className="mt-4 text-[17px] leading-relaxed text-muted">Vos propriétaires voient leurs loyers, leurs virements et leurs documents. Clair, à jour, sur leur téléphone.</p>
          <div className="mt-8 space-y-3 text-[15px] text-body">
            {['Chaque montant expliqué simplement', 'Une notification à chaque virement', 'Comptes-rendus et documents en un geste'].map((t) => (
              <div key={t} className="flex items-center gap-3">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-frost text-brand">
                  <Check size={13} strokeWidth={3} />
                </span>
                {t}
              </div>
            ))}
          </div>
        </div>

        <div className="relative w-full md:w-[390px]">
          <div className="pointer-events-none absolute -inset-10 hidden rounded-full bg-sky/20 blur-3xl md:block" />
          <div className="relative overflow-hidden bg-mist md:h-[820px] md:rounded-[56px] md:border-[10px] md:border-white md:shadow-[0_40px_100px_-30px_rgba(10,79,224,0.45),0_0_0_1px_rgba(11,21,48,0.06)]">
            <div className="absolute top-3 left-1/2 z-30 hidden h-[28px] w-[104px] -translate-x-1/2 rounded-full bg-navy md:block" />
            <OwnerPhone ownerId={owner.id} key={owner.id} />
          </div>
        </div>
      </div>
    </div>
  )
}

type OwnerOverlay = { kind: 'incident'; id: string } | { kind: 'bien'; id: string } | { kind: 'messages' } | null
export function OwnerPhone({ ownerId, go }: { ownerId: string; go?: { tab?: string; k: number } }) {
  const [tab, setTab] = useState<Tab>('accueil')
  const [ov, setOv] = useState<OwnerOverlay>(null)
  const unreadMsg = useStore((s) => s.threads.find((t) => t.kind === 'proprietaire' && t.personId === ownerId)?.messages.filter((m) => m.from !== 'contact').length ?? 0)
  useEffect(() => {
    if (go?.tab) setTab(go.tab as Tab)
  }, [go?.k]) // eslint-disable-line react-hooks/exhaustive-deps
  const owner = useStore((s) => s.owners.find((o) => o.id === ownerId))!
  return (
    <div className="relative flex h-full min-h-[100dvh] flex-col md:min-h-0">
      <div className="flex shrink-0 items-center justify-between px-6 pt-5 pb-2 md:pt-12">
        <span className="flex items-center gap-2">
          <Symbol size={26} beside />
          <Wordmark className="text-[16px]" />
        </span>
        <span className="flex items-center gap-2">
          <button onClick={() => setOv({ kind: 'messages' })} aria-label="Écrire à votre agence" className="relative flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-sm" data-testid="owner-msg-button">
            <MessageCircle size={17} className="text-body" />
          </button>
          <NotifBell role="proprietaire" to={ownerId} onOpen={(n) => (n.ticketId ? setOv({ kind: 'incident', id: n.ticketId }) : n.tab && setTab(n.tab as Tab))} />
          <Avatar name={owner.name} hue={owner.hue} size={36} square={owner.kind === 'societe'} />
        </span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-28">
        <AnimatePresence mode="wait">
          <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
            {tab === 'accueil' && <HomeTab ownerId={ownerId} onTab={setTab} open={setOv} />}
            {tab === 'finances' && <FinTab ownerId={ownerId} />}
            {tab === 'documents' && <DocTab ownerId={ownerId} />}
          </motion.div>
        </AnimatePresence>
      </div>
      <AnimatePresence>
        {ov && (
          <motion.div key={ov.kind} initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', stiffness: 380, damping: 38 }} className="fixed inset-0 z-40 flex flex-col bg-mist md:absolute">
            {ov.kind === 'incident' && <OwnerIncident ownerId={ownerId} id={ov.id} onBack={() => setOv(null)} />}
            {ov.kind === 'bien' && <OwnerLot id={ov.id} onBack={() => setOv(null)} onIncident={(id) => setOv({ kind: 'incident', id })} />}
            {ov.kind === 'messages' && <OwnerMessages ownerId={ownerId} onBack={() => setOv(null)} />}
          </motion.div>
        )}
      </AnimatePresence>
      <nav className="fixed inset-x-0 bottom-0 z-20 flex justify-around border-t border-line bg-white/90 px-4 pt-2.5 pb-7 backdrop-blur-xl md:absolute md:rounded-b-[46px]">
        {(
          [
            ['accueil', 'Accueil', Home],
            ['finances', 'Finances', PieChart],
            ['documents', 'Documents', FileText],
          ] as const
        ).map(([k, l, Icon]) => (
          <button key={k} onClick={() => setTab(k)} className={cn('flex w-20 flex-col items-center gap-1 text-[11px] font-semibold', tab === k ? 'text-brand' : 'text-faint')}>
            <Icon size={21} strokeWidth={1.9} />
            {l}
          </button>
        ))}
      </nav>
    </div>
  )
}

function useData(ownerId: string) {
  const input = useStatementInput()
  const lots = useStore((s) => s.lots)
  const mandate = useStore((s) => s.mandates.find((m) => m.ownerId === ownerId))!
  const rev = useStore((s) => s.reversements.find((r) => r.ownerId === ownerId))
  return useMemo(() => {
    const history = ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10'].map((p) => {
      const s = ownerStatement(input, ownerId, p)
      return { p, s, net: s.net }
    })
    return { st: ownerStatement(input, ownerId, PERIOD), history, ol: lots.filter((l) => l.ownerId === ownerId), mandate, rev }
  }, [input, ownerId, lots, mandate, rev])
}

function HomeTab({ ownerId, onTab, open }: { ownerId: string; onTab: (t: Tab) => void; open: (o: OwnerOverlay) => void }) {
  const owner = useStore((s) => s.owners.find((o) => o.id === ownerId))!
  const buildings = useStore((s) => s.buildings)
  const { st, history, ol, mandate, rev } = useData(ownerId)
  const max = Math.max(...history.map((h) => h.net), 1)
  const first = owner.kind === 'societe' ? owner.representative?.split(' ')[0] : owner.firstName
  const tickets = useStore((s) => s.tickets)
  const updateTicket = useStore((s) => s.updateTicket)
  const notify = useStore((s) => s.notify)
  const toast = useStore((s) => s.toast)
  // Validation des devis en ligne : offre Connecter. Sinon le propriétaire suit l'incident sans décision à prendre ici.
  const ownerApproval = usePlanHas('quote_approval')
  const approvals = ownerApproval ? tickets.filter((t) => t.approval?.status === 'demandee' && ol.some((l) => l.id === t.lotId)) : []
  const pending = tickets.find((t) => t.stage !== 'termine' && !approvals.includes(t) && ol.some((l) => l.id === t.lotId))
  const logAutomation = useStore((s) => s.logAutomation)
  const [refusing, setRefusing] = useState<string | null>(null)
  const [comment, setComment] = useState('')
  const answer = (id: string, ok: boolean) => {
    const t = tickets.find((x) => x.id === id)!
    const q = t.quotes?.[t.chosen ?? 0]
    updateTicket(id, { approval: { ...t.approval!, status: ok ? 'acceptee' : 'refusee', answeredAt: TODAY, comment: ok ? undefined : comment.trim() || undefined }, quotes: t.quotes?.map((x, i) => (i === (t.chosen ?? 0) ? { ...x, status: ok ? 'valide' : 'refuse' } : x)) }, ok ? 'Devis validé par le propriétaire depuis son espace' : `Devis refusé par le propriétaire${comment.trim() ? ` : « ${comment.trim()} »` : ''}`)
    notify({ role: 'agence', title: ok ? 'Devis validé par le propriétaire' : 'Devis refusé par le propriétaire', body: `${owner.name} · ${q?.supplier ?? ''} ${q ? `${q.amount.toLocaleString('fr-FR')} €` : ''} · ${t.title}`, link: `/interventions?id=${id}`, tab: 'accueil', ticketId: id })
    logAutomation(`Réponse du propriétaire (${ok ? 'devis validé' : 'devis refusé'}) : alerte au gestionnaire`)
    toast({ title: ok ? 'Devis validé' : 'Devis refusé', description: 'Votre agence est prévenue dans LocMate' })
    setRefusing(null)
    setComment('')
  }
  const leasesAll = useStore((s) => s.leases)
  const notices = leasesAll.filter((l) => l.ownerId === ownerId && l.status === 'preavis')
  const status = rev?.status === 'vire' ? `Versé le ${mandate.reversementDay} octobre` : rev?.status === 'en_cours' ? 'Virement transmis par votre agence · confirmation à réception' : `Versement prévu le ${mandate.reversementDay} octobre`
  return (
    <div>
      <div className="pt-4 pb-6">
        <div className="text-[14px] text-muted">Bonjour {first},</div>
        <div className="mt-1 text-[24px] leading-tight font-bold tracking-[-0.025em]">{approvals.length ? 'Une décision vous attend.' : 'Tout est en ordre ce mois-ci.'}</div>
      </div>
      <div className="relative overflow-hidden rounded-[26px] bg-navy p-6 text-white shadow-[0_20px_40px_-20px_rgba(11,21,48,0.6)]">
        <div className="pointer-events-none absolute -top-16 -right-12 h-52 w-52 rounded-full bg-brand/55 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 left-10 h-40 w-40 rounded-full bg-glow/25 blur-3xl" />
        <div className="relative">
          <div className="text-[13px] text-white/60">Votre versement d’octobre</div>
          <div className="num mt-1 text-[36px] font-bold tracking-[-0.035em]">{eur(st.net, true)}</div>
          <div className="mt-1 flex items-center gap-1.5 text-[12.5px] text-[#9fc4ff]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#9fc4ff]" /> {status}
          </div>
          <div className="mt-6 flex h-14 items-end gap-2">
            {history.map((h, i) => (
              <div key={h.p} className="flex flex-1 flex-col items-center gap-1.5">
                <motion.div className={cn('w-full rounded-md', i === history.length - 1 ? 'bg-gradient-to-t from-brand to-sky' : 'bg-white/15')} initial={{ height: 0 }} animate={{ height: `${Math.max(8, (h.net / max) * 42)}px` }} transition={{ delay: i * 0.05, duration: 0.6 }} />
                <span className="text-[10px] text-white/45">{monthLabel(h.p, true).split(' ')[0]}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <button onClick={() => onTab('finances')} className="mt-3 flex w-full items-center justify-between rounded-[20px] bg-white px-5 py-4 text-left shadow-[var(--shadow-card)]">
        <span>
          <span className="block text-[14px] font-semibold">Comment est calculé ce montant ?</span>
          <span className="block text-[12.5px] text-muted">Loyers, honoraires et frais, ligne par ligne</span>
        </span>
        <ChevronDown size={18} className="-rotate-90 text-faint" />
      </button>
      {approvals.map((t) => {
        const q = t.quotes?.[t.chosen ?? 0]
        const lot = ol.find((l) => l.id === t.lotId)!
        const b = buildings.find((x) => x.id === lot.buildingId)!
        return (
          <motion.div key={t.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-4 rounded-[24px] bg-white p-5 shadow-[0_14px_30px_-18px_rgba(10,79,224,0.45)] ring-2 ring-brand" data-testid="owner-decision">
            <div className="text-[11.5px] font-bold tracking-[0.08em] text-brand uppercase">À décider · {b.name} {lot.number}</div>
            <div className="mt-1 text-[16px] font-bold">{t.title}</div>
            {q && (
              <div className="mt-3 flex items-center justify-between rounded-2xl bg-mist px-4 py-3 text-[13.5px]">
                <span>
                  <span className="block font-semibold">{q.supplier}</span>
                  <span className="block text-[12px] text-muted">{q.delay ? `Délai ${q.delay}` : 'Devis transmis par votre agence'}{q.file ? ` · ${q.file}` : ''}</span>
                </span>
                <span className="num text-[16px] font-bold">{eur(q.amount)}</span>
              </div>
            )}
            {refusing === t.id ? (
              <div className="mt-3 space-y-2">
                <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={2} placeholder="Votre commentaire pour l’agence (facultatif)" className="w-full rounded-2xl bg-mist px-4 py-3 text-[13.5px] outline-none" />
                <div className="flex gap-2">
                  <button onClick={() => setRefusing(null)} className="h-10 flex-1 rounded-full bg-mist text-[13.5px] font-semibold">Annuler</button>
                  <button onClick={() => answer(t.id, false)} className="h-10 flex-1 rounded-full bg-crit text-[13.5px] font-semibold text-white">Refuser le devis</button>
                </div>
              </div>
            ) : (
              <div className="mt-3 flex gap-2">
                <button onClick={() => setRefusing(t.id)} className="h-11 flex-1 rounded-full border border-line-strong text-[14px] font-semibold">Refuser</button>
                <button onClick={() => answer(t.id, true)} className="btn-brand h-11 flex-1 rounded-full text-[14px] font-semibold text-white">Valider le devis</button>
              </div>
            )}
            <div className="mt-3 flex justify-between text-[13px] font-semibold">
              <button onClick={() => open({ kind: 'incident', id: t.id })} className="text-brand">Voir les devis (PDF)</button>
              <button onClick={() => open({ kind: 'incident', id: t.id })} className="text-brand" data-testid="owner-follow">Suivre l’incident</button>
            </div>
          </motion.div>
        )
      })}
      {pending && (
        <motion.button onClick={() => open({ kind: 'incident', id: pending.id })} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-4 block w-full rounded-[24px] bg-white p-5 text-left shadow-[var(--shadow-card)]" data-testid="owner-pending">
          <div className="text-[12.5px] font-semibold text-brand">Intervention en cours dans votre bien · suivre</div>
          <div className="mt-1 text-[16px] font-bold">{pending.title}</div>
          <div className="mt-1 text-[13px] text-muted">{stageText(pending, 'owner')}</div>
        </motion.button>
      )}

      <div className="mt-8 mb-3 text-[16px] font-bold">Vos biens</div>
      <div className="space-y-2.5">
        {ol.map((l) => {
          const b = buildings.find((x) => x.id === l.buildingId)!
          return (
            <button key={l.id} onClick={() => open({ kind: 'bien', id: l.id })} className="flex w-full items-center justify-between rounded-[20px] bg-white px-5 py-4 text-left shadow-[var(--shadow-card)]">
              <span>
                <span className="block text-[14.5px] font-semibold">
                  {b.name} · {l.number}
                </span>
                <span className="block text-[12.5px] text-muted">
                  {l.type} · {l.surface} m²
                </span>
              </span>
              <span className={cn('text-[12.5px] font-semibold', l.status === 'loue' ? 'text-ok' : l.status === 'preavis' ? 'text-warn' : 'text-brand')}>{l.status === 'loue' ? 'Loué' : l.status === 'preavis' ? 'Départ annoncé' : 'Disponible'}</span>
            </button>
          )
        })}
      </div>

      <div className="mt-8 mb-3 text-[16px] font-bold">Actualités</div>
      <div className="space-y-2.5">
        <News icon={<Check size={15} strokeWidth={3} />} title="Loyers d’octobre encaissés" sub={`${eur(st.rentCollected)} reçus`} />
        {st.unpaid > 0 && <News icon={<Bell size={15} />} title="Un loyer est en attente" sub={`${eur(st.unpaid)} · votre agence s’en occupe, relance envoyée`} />}
        {tickets.filter((t) => t.stage !== 'termine' && t.id !== pending?.id && ol.some((l) => l.id === t.lotId)).map((t) => (
          <News key={t.id} icon={<Wrench size={15} />} title={`Intervention · ${t.title}`} sub={stageText(t, 'owner')} />
        ))}
        {notices.map((l) => (
          <News key={l.id} icon={<Home size={15} />} title="Départ annoncé" sub={`Fin de bail le ${fmtDate(l.end)} · remise en location préparée par l’agence`} />
        ))}
        {st.expenses > 0 && <News icon={<Wrench size={15} />} title="Intervention réalisée" sub={`${st.lines.flatMap((l) => l.expenses).map((x) => x.label)[0]} · ${eur(st.expenses)}`} />}
        <News icon={<FileText size={15} />} title="Compte-rendu du 3e trimestre" sub="Disponible dans vos documents" />
      </div>
    </div>
  )
}
function News({ icon, title, sub }: { icon: React.ReactNode; title: string; sub: string }) {
  return (
    <div className="flex items-center gap-3.5 rounded-[20px] bg-white px-5 py-4 shadow-[var(--shadow-card)]">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-frost text-brand">{icon}</span>
      <span>
        <span className="block text-[14px] font-semibold">{title}</span>
        <span className="block text-[12.5px] text-muted">{sub}</span>
      </span>
    </div>
  )
}

function FinTab({ ownerId }: { ownerId: string }) {
  const { history } = useData(ownerId)
  const toast = useStore((s) => s.toast)
  const [open, setOpen] = useState<string | null>(PERIOD)
  return (
    <div className="pt-4">
      <div className="text-[24px] font-bold tracking-[-0.025em]">Vos finances</div>
      <div className="mt-1 mb-6 text-[14px] text-muted">Chaque montant, expliqué sans jargon.</div>
      <ByProperty ownerId={ownerId} />
      <div className="mb-4 rounded-[20px] bg-white p-5 shadow-[var(--shadow-card)]">
        <OwnerVatSummary ownerId={ownerId} compact />
      </div>
      <div className="mb-2 text-[15px] font-bold">Historique mensuel · tous vos biens</div>
      <div className="space-y-2.5">
        {[...history].reverse().map((h) => {
          const on = open === h.p
          return (
            <div key={h.p} className="overflow-hidden rounded-[20px] bg-white shadow-[var(--shadow-card)]">
              <button onClick={() => setOpen(on ? null : h.p)} className="flex w-full items-center justify-between px-5 py-4 text-left">
                <span className="text-[15px] font-semibold">{capitalize(monthLabel(h.p))}</span>
                <span className="flex items-center gap-2">
                  <span className="num text-[16px] font-bold">{eur(h.net, true)}</span>
                  <ChevronDown size={16} className={cn('text-faint transition-transform', on && 'rotate-180')} />
                </span>
              </button>
              <AnimatePresence initial={false}>
                {on && (
                  <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
                    <div className="space-y-2.5 border-t border-line px-5 py-4 text-[14px]">
                      <Ln k={h.s.vatCollected > 0 ? 'Loyers payés par vos locataires (HT)' : 'Loyers payés par vos locataires'} v={eur(h.s.rentCollected, true)} />
                      {h.s.vatCollected > 0 && <Ln k="TVA encaissée pour votre compte (à déclarer)" v={eur(h.s.vatCollected, true)} />}
                      <Ln k="Honoraires de votre agence" v={`− ${eur(h.s.commission, true)}`} />
                      {h.s.fees + h.s.expenses > 0 && <Ln k="Factures réglées pour vous" v={`− ${eur(h.s.fees + h.s.expenses, true)}`} />}
                      {h.s.previousBalance !== 0 && <Ln k="Report du relevé précédent" v={eur(h.s.previousBalance, true)} />}
                      {h.s.adjustments.map((a, i) => (
                        <Ln key={i} k={a.label} v={eur(a.amount, true)} />
                      ))}
                      {h.s.called > h.s.collected && <Ln k="Loyers non encore reçus (suivis par l’agence)" v={eur(h.s.called - h.s.collected, true)} />}
                      <div className="flex justify-between border-t border-line pt-2.5 font-bold">
                        <span>Versé sur votre compte</span>
                        <span className="num text-brand">{eur(h.net, true)}</span>
                      </div>
                      <button onClick={() => toast({ title: 'Relevé téléchargé', description: `${monthLabel(h.p)} · détail des calculs inclus · simulation` })} className="flex items-center gap-1.5 pt-1 text-[13px] font-semibold text-brand">
                        <FileText size={14} /> Relevé détaillé (PDF)
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )
        })}
      </div>
    </div>
  )
}
/** Ce mois-ci : le total de tous vos biens, puis chaque bien et ses opérations (filtre par bien). */
function ByProperty({ ownerId }: { ownerId: string }) {
  const accts = useLotAccounts().byOwner(ownerId)
  const owner = useStore((s) => s.owners.find((o) => o.id === ownerId))
  const agency = useStore((s) => s.agency)
  const done = useStore((s) => s.leaseTasksDone)
  const [lot, setLot] = useState<string>('tous')
  const [pdf, setPdf] = useState(false)
  if (!accts.length || !owner) return null
  const one = accts.find((a) => a.lot.id === lot)
  const list = one ? [one] : accts
  const sum = (k: 'collected' | 'fees' | 'charges' | 'available') => list.reduce((x, a) => x + a[k], 0)
  const moves = list.flatMap((a) => a.moves.map((m) => ({ ...m, where: `${a.building?.name} ${a.lot.number}` }))).sort((x, y) => y.date.localeCompare(x.date))
  const calls = list.flatMap((a) => a.calls.filter((c) => c.status === 'envoye').map((c) => ({ c, where: `${a.building?.name} ${a.lot.number}` })))
  return (
    <div className="mb-6" data-testid="owner-by-property">
      <HtmlPrintPreview html={pdf ? ownerStatementHtml(owner, one ? [one] : accts, agency, done) : ''} name={`releve-${one ? one.lot.id : ownerId}-${PERIOD}.html`} title={one ? `Relevé · ${one.building?.name} ${one.lot.number}` : `Relevé de gestion · ${owner.name}`} sub={`${monthLabel(PERIOD)} · ${one ? 'un bien' : `${accts.length} biens`}`} open={pdf} onClose={() => setPdf(false)} />
      <div className="mb-2 text-[15px] font-bold">{capitalize(monthLabel(PERIOD))} · bien par bien</div>
      {accts.length > 1 && (
        <div className="no-scrollbar -mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1" data-testid="owner-lot-filter">
          {[{ id: 'tous', l: 'Tous mes biens' }, ...accts.map((a) => ({ id: a.lot.id, l: `${a.building?.name} ${a.lot.number}` }))].map((x) => (
            <button key={x.id} onClick={() => setLot(x.id)} className={cn('h-9 shrink-0 rounded-full px-3.5 text-[13px] font-semibold', lot === x.id ? 'bg-navy text-white' : 'bg-white text-body shadow-[var(--shadow-card)]')}>
              {x.l}
            </button>
          ))}
        </div>
      )}
      <div className="rounded-[20px] bg-navy p-5 text-white">
        <div className="text-[12.5px] text-white/60">{one ? `${one.building?.name} · ${one.lot.number}` : `${accts.length} bien${accts.length > 1 ? 's' : ''} · total du mois`}</div>
        <div className="num mt-1 text-[28px] font-bold tracking-[-0.03em]">{eur(sum('available'), true)}</div>
        <div className="text-[12px] text-white/60">disponible après honoraires et charges</div>
        <div className="mt-3 grid grid-cols-3 gap-2 text-[12px]">
          {[
            ['Encaissé', sum('collected')],
            ['Honoraires', -sum('fees')],
            ['Charges', -sum('charges')],
          ].map(([k, v]) => (
            <div key={k as string} className="rounded-xl bg-white/10 px-2.5 py-2">
              <div className="text-white/60">{k}</div>
              <div className="num font-semibold">{eur(v as number)}</div>
            </div>
          ))}
        </div>
      </div>
      {!one && accts.length > 1 && (
        <div className="mt-2 space-y-2">
          {accts.map((a) => (
            <button key={a.lot.id} onClick={() => setLot(a.lot.id)} className="flex w-full items-center gap-3 rounded-[18px] bg-white px-4 py-3 text-left shadow-[var(--shadow-card)]">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold">
                  {a.building?.name} · {a.lot.number}
                </span>
                <span className="block truncate text-[12px] text-muted">{a.tenant ? `Loué · ${eur(a.collected)} encaissés` : 'Vacant'}</span>
              </span>
              <span className={cn('num text-[14.5px] font-bold', a.available < 0 && 'text-crit')}>{eur(a.available)}</span>
              <ChevronDown size={15} className="-rotate-90 text-faint" />
            </button>
          ))}
        </div>
      )}
      {list.some((a) => a.deposit > 0) && (
        <div className="mt-2 flex items-center justify-between rounded-[18px] bg-white px-4 py-3 text-[13px] shadow-[var(--shadow-card)]" data-testid="owner-deposits">
          <span className="text-muted">Dépôts de garantie détenus pour vos locataires</span>
          <span className="num font-semibold">{eur(list.reduce((x, a) => x + a.deposit, 0))}</span>
        </div>
      )}
      {calls.length > 0 && (
        <div className="mt-2 rounded-[18px] bg-warn-bg px-4 py-3 text-[13px]">
          {calls.map(({ c, where }) => (
            <div key={c.id}>
              <b>Appel de fonds {c.ref}</b> · {eur(c.amount, true)} · {where} — {c.label}. Merci d’indiquer la référence sur votre virement.
            </div>
          ))}
        </div>
      )}
      <div className="mt-3 overflow-hidden rounded-[20px] bg-white shadow-[var(--shadow-card)]">
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <span className="text-[14px] font-bold">Opérations{one ? '' : ' de tous vos biens'}</span>
          <button onClick={() => setPdf(true)} className="flex items-center gap-1 text-[12.5px] font-semibold text-brand">
            <FileText size={13} /> Relevé PDF
          </button>
        </div>
        {moves.length === 0 && <div className="px-5 pb-4 text-[13px] text-muted">Aucune opération ce mois-ci.</div>}
        {moves.map((m, i) => (
          <div key={i} className="flex items-center gap-3 border-t border-line px-5 py-2.5" data-testid="owner-move">
            <span className="w-11 shrink-0 text-[11.5px] text-faint">{m.date.slice(8)}/{m.date.slice(5, 7)}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13.5px]">{m.label}</span>
              {!one && <span className="block truncate text-[11.5px] text-muted">{m.where}</span>}
            </span>
            <span className={cn('num shrink-0 text-[13.5px] font-semibold', m.amount < 0 ? 'text-body' : 'text-ok')}>{m.amount > 0 ? '+' : '−'} {eur(Math.abs(m.amount), true)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function Ln({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-body">{k}</span>
      <span className="num shrink-0 font-medium">{v}</span>
    </div>
  )
}

function DocTab({ ownerId }: { ownerId: string }) {
  const toast = useStore((s) => s.toast)
  const quarterly = useStore((s) => s.mandates.find((m) => m.ownerId === ownerId)?.statementRhythm === 'trimestriel')
  const documents = useStore((s) => s.documents)
  const docs = [
    { name: 'Relevé d’octobre 2026', date: '2026-10-20' },
    ...documents.filter((d) => d.ownerId === ownerId && (d.kind === 'Compte-rendu de gestion' || d.kind === 'Mandat' || d.docType === 'depot')).map((d) => ({ name: d.name, date: d.date })),
    { name: 'Relevé de septembre 2026', date: '2026-09-20' },
    { name: 'Relevé d’août 2026', date: '2026-08-20' },
  ]
  const [f, setF] = useState<'tous' | 'releves' | 'cr' | 'contrats'>('tous')
  const cat = (n: string) => (/^Relevé/i.test(n) ? 'releves' : /Compte-rendu/i.test(n) ? 'cr' : 'contrats')
  const shown = docs.filter((d) => f === 'tous' || cat(d.name) === f)
  return (
    <div className="pt-4">
      <div className="mb-4 text-[24px] font-bold tracking-[-0.025em]">Documents</div>
      {(
        <OwnerQuarterButton ownerId={ownerId} className="mb-2.5 flex w-full items-center gap-3.5 rounded-[20px] border border-line bg-white px-5 py-4 text-left">
          <span className="flex h-10 w-9 items-center justify-center rounded-lg bg-[#eef4ff] text-[10px] font-bold text-brand">PDF</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-semibold">Relevé du {quarterOf(LAST_QUARTER_MONTH).label}</span>
            <span className="block text-[12.5px] text-muted">Votre relevé de gestion trimestriel, bien par bien</span>
          </span>
          <Download size={17} className="text-muted" />
        </OwnerQuarterButton>
      )}
      <OwnerYearButton ownerId={ownerId} className="mb-2.5 flex w-full items-center gap-3.5 rounded-[20px] bg-navy px-5 py-4 text-left text-white">
        <span className="flex h-10 w-9 items-center justify-center rounded-lg bg-white/15 text-[10px] font-bold">PDF</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-semibold">Relevé annuel {PERIOD.slice(0, 4)}</span>
          <span className="block text-[12.5px] text-white/60">Votre relevé de gestion de l’année, bien par bien</span>
        </span>
        <Download size={17} className="text-white/60" />
      </OwnerYearButton>
      <div className="mt-3 mb-3 flex flex-wrap gap-1.5" data-testid="owner-doc-filters">
        {(
          [
            ['tous', 'Tous'],
            ['releves', 'Relevés'],
            ['cr', 'Comptes-rendus'],
            ['contrats', 'Contrats'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} onClick={() => setF(k)} className={cn('h-8 rounded-full px-3.5 text-[12.5px] font-semibold', f === k ? 'bg-navy text-white' : 'bg-white text-body shadow-[var(--shadow-card)]')}>
            {l}
          </button>
        ))}
      </div>
      <div className="space-y-2.5">
        {shown.length === 0 && <div className="rounded-[20px] bg-white p-6 text-center text-[13.5px] text-muted">Aucun document.</div>}
        {shown.map((d, i) => (
          <button key={i} onClick={() => toast({ title: 'Document téléchargé', description: 'Simulation' })} className="flex w-full items-center gap-3.5 rounded-[20px] bg-white px-5 py-4 text-left shadow-[var(--shadow-card)]">
            <span className="flex h-10 w-9 items-center justify-center rounded-lg bg-frost text-[10px] font-bold text-brand">PDF</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold">{d.name}</span>
              <span className="block text-[12.5px] text-muted">{fmtDate(d.date)}</span>
            </span>
            <Download size={17} className="text-faint" />
          </button>
        ))}
      </div>
    </div>
  )
}


// ── Écrans ouverts depuis l'accueil ───────────────────────────────
function OBack({ onBack, title, sub }: { onBack: () => void; title: string; sub?: string }) {
  return (
    <div className="flex shrink-0 items-center gap-3 border-b border-line bg-white/90 px-4 pt-5 pb-3 backdrop-blur md:pt-12">
      <button onClick={onBack} className="flex h-9 w-9 items-center justify-center rounded-full bg-mist" aria-label="Retour">
        <ArrowLeft size={18} />
      </button>
      <div className="min-w-0">
        <div className="truncate text-[16px] font-bold">{title}</div>
        {sub && <div className="truncate text-[12px] text-muted">{sub}</div>}
      </div>
    </div>
  )
}

/** Suivi de l'incident côté propriétaire : où on en est, l'historique, les devis et documents. */
function OwnerIncident({ id, onBack }: { ownerId: string; id: string; onBack: () => void }) {
  const t = useStore((s) => s.tickets.find((x) => x.id === id))
  const lot = useStore((s) => s.lots.find((l) => l.id === t?.lotId))
  const b = useStore((s) => s.buildings.find((x) => x.id === lot?.buildingId))
  if (!t) return null
  const iv = t.intervention
  const next = t.stage === 'termine' ? 'Incident clôturé' : t.approval?.status === 'demandee' ? 'Votre accord est attendu sur le devis' : iv && (t.stage === 'programme' || t.stage === 'en_cours') ? `Intervention ${fmtDate(iv.date, 'long').replace(/ \d{4}$/, '')} à ${iv.time.replace(':', ' h ')}` : stageText(t, 'owner')
  const quotes = (t.quotes ?? []).filter((q) => q.status !== 'refuse')
  return (
    <>
      <OBack onBack={onBack} title={t.title} sub={`${b?.name ?? ''} · ${lot?.number ?? ''} · suivi par votre agence`} />
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 pt-4 pb-10" data-testid="owner-incident">
        <div className={cn('rounded-[22px] px-5 py-4 text-white', t.stage === 'termine' ? 'bg-ok' : 'bg-[#2f7bff]')}>
          <div className="text-[12.5px] text-white/80">{t.stage === 'termine' ? 'Terminé' : 'Prochaine étape'}</div>
          <div className="mt-0.5 text-[18px] leading-snug font-extrabold">{next}</div>
          {t.handledBy === 'assurance' && <div className="mt-1 text-[12.5px] text-white/85">Géré par l’assurance · votre agence suit la résolution</div>}
        </div>
        {quotes.length > 0 && (
          <div className="rounded-[20px] bg-white p-4 shadow-[var(--shadow-card)]">
            <div className="mb-2 text-[12px] font-bold tracking-[0.06em] text-muted">{quotes.length > 1 ? `${quotes.length} DEVIS` : 'DEVIS'}</div>
            {quotes.map((q, i) => (
              <div key={i} className={cn('mt-2 rounded-2xl px-4 py-3', i === (t.chosen ?? 0) ? 'bg-frost ring-2 ring-brand' : 'bg-mist')}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[14px] font-bold">{q.supplier}</span>
                  <span className="num text-[15px] font-bold">{eur(q.amount)}</span>
                </div>
                <div className="flex justify-between text-[12px] text-muted">
                  <span>{q.delay ? `Délai ${q.delay}` : ''}</span>
                  <span>{q.status === 'valide' ? 'Validé' : i === (t.chosen ?? 0) ? 'Conseillé par l’agence' : ''}</span>
                </div>
                <div className="mt-2 flex items-center gap-2 rounded-lg bg-white px-2.5 py-1.5 text-[12px] font-semibold">
                  <span className="rounded bg-frost px-1 text-[8px] font-extrabold text-brand">PDF</span>
                  {q.file ?? `Devis ${q.supplier}.pdf`}
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="rounded-[20px] bg-white p-4 shadow-[var(--shadow-card)]">
          <div className="mb-3 text-[12px] font-bold tracking-[0.06em] text-muted">HISTORIQUE</div>
          <IncidentTimeline t={t} viewer="proprietaire" next={t.stage === 'termine' ? undefined : next} />
        </div>
      </div>
    </>
  )
}

/** Un bien : le loyer du mois (bleu payé, rouge en retard), le locataire, ce qui est en cours, les documents. */
function OwnerLot({ id, onBack, onIncident }: { id: string; onBack: () => void; onIncident: (id: string) => void }) {
  const lot = useStore((s) => s.lots.find((l) => l.id === id))!
  const b = useStore((s) => s.buildings.find((x) => x.id === lot.buildingId))!
  const tenant = useStore((s) => s.tenants.find((t) => t.id === lot.tenantId))
  const lease = useStore((s) => s.leases.find((l) => l.lotId === id && l.status !== 'termine'))
  const e = useStore((s) => s.echeances.find((x) => x.lotId === id && x.period === PERIOD))
  const tickets = useStore((s) => s.tickets).filter((t) => t.lotId === id && t.stage !== 'termine')
  const docs = useStore((s) => s.documents).filter((d) => d.lotId === id && ['Bail', 'État des lieux', 'Facture'].includes(d.kind)).slice(0, 3)
  const paid = e ? e.payments.reduce((a, p) => a + p.amount, 0) >= e.rent + e.charges : true
  const late = e && !paid && e.due < TODAY
  return (
    <>
      <OBack onBack={onBack} title={`${b.name} · ${lot.number}`} sub={`${b.address} · ${lot.type} · ${lot.surface} m²`} />
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 pt-4 pb-10" data-testid="owner-lot">
        {e && (
          <div className={cn('rounded-[22px] px-5 py-4 text-white', late ? 'bg-[#c8372d]' : 'bg-[#2f7bff]')}>
            <div className="flex justify-between text-[12.5px] text-white/85">
              <span>Loyer d’{monthLabel(PERIOD).split(' ')[0]}</span>
              <span className="font-bold">{paid ? `Payé le ${fmtDate(e.payments.at(-1)!.date)}` : late ? 'En retard · votre agence relance' : 'En attente'}</span>
            </div>
            <div className="num mt-0.5 text-[26px] font-extrabold tracking-[-0.03em]">{eur(e.rent + e.charges)}</div>
            <div className="text-[12.5px] text-white/85">dont {eur(e.charges)} de charges</div>
          </div>
        )}
        {tenant && (
          <div className="rounded-[20px] bg-white p-4 shadow-[var(--shadow-card)]">
            <div className="mb-2 text-[12px] font-bold tracking-[0.06em] text-muted">LOCATAIRE</div>
            <div className="flex items-center gap-3">
              <Avatar name={`${tenant.firstName} ${tenant.lastName}`} hue={tenant.hue} size={40} />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-bold">{tenant.firstName} {tenant.lastName}</span>
                {lease && <span className="block text-[12.5px] text-muted">Bail du {fmtDate(lease.start)} au {fmtDate(lease.end)}</span>}
              </span>
              <span className={cn('rounded-full px-2.5 py-0.5 text-[12px] font-bold', late ? 'bg-crit-bg text-crit' : 'bg-ok-bg text-ok')}>{late ? 'En retard' : 'À jour'}</span>
            </div>
            {lease && (
              <div className="mt-3 grid grid-cols-3 gap-2 text-[12px] text-muted">
                {[
                  [eur(lease.rent), 'loyer'],
                  [eur(lease.deposit), 'dépôt'],
                  [fmtDate(lease.end), 'fin du bail'],
                ].map(([v, k]) => (
                  <span key={k} className="rounded-xl bg-mist px-3 py-2">
                    <span className="num block text-[13.5px] font-bold text-ink">{v}</span>
                    {k}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
        {tickets.length > 0 && (
          <div className="rounded-[20px] bg-white p-2 shadow-[var(--shadow-card)]">
            <div className="px-3 pt-2 text-[12px] font-bold tracking-[0.06em] text-muted">EN COURS</div>
            {tickets.map((t) => (
              <button key={t.id} onClick={() => onIncident(t.id)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-frost text-brand"><Wrench size={15} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold">{t.title}</span>
                  <span className="block truncate text-[12px] text-muted">{stageText(t, 'owner')}</span>
                </span>
                <ChevronRight size={15} className="text-faint" />
              </button>
            ))}
          </div>
        )}
        {docs.length > 0 && (
          <div className="rounded-[20px] bg-white p-4 shadow-[var(--shadow-card)]">
            <div className="mb-2 text-[12px] font-bold tracking-[0.06em] text-muted">DOCUMENTS DU BIEN</div>
            {docs.map((d) => (
              <div key={d.id} className="mt-1.5 flex items-center gap-2 rounded-xl bg-mist px-3 py-2 text-[13px] font-semibold">
                <span className="rounded bg-frost px-1 text-[8px] font-extrabold text-brand">PDF</span>
                <span className="min-w-0 flex-1 truncate">{d.name}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  )
}

/** Messagerie avec le gestionnaire (icône en haut à droite). */
function OwnerMessages({ ownerId, onBack }: { ownerId: string; onBack: () => void }) {
  const thread = useStore((s) => s.threads.find((t) => t.kind === 'proprietaire' && t.personId === ownerId))
  const post = useStore((s) => s.postMessage)
  const team = useStore((s) => s.team)
  const owner = useStore((s) => s.owners.find((o) => o.id === ownerId))!
  const manager = team.find((m) => m.role === 'gestionnaire') ?? team[0]
  const [text, setText] = useState('')
  const send = () => {
    if (!text.trim()) return
    post(ownerId, 'proprietaire', { from: 'contact', type: 'text', text: text.trim(), date: TODAY, at: 'À l’instant' })
    setText('')
  }
  return (
    <>
      <div className="flex shrink-0 items-center gap-3 border-b border-line bg-white/90 px-4 pt-5 pb-3 backdrop-blur md:pt-12">
        <button onClick={onBack} className="flex h-9 w-9 items-center justify-center rounded-full bg-mist" aria-label="Retour">
          <ArrowLeft size={18} />
        </button>
        <Avatar name={manager.name} hue={manager.hue} size={38} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-bold">{manager.name}</div>
          <div className="truncate text-[12px] text-muted">Votre gestionnaire</div>
        </div>
        <a href="tel:" aria-label="Appeler" className="flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-sm"><Phone size={15} /></a>
      </div>
      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-4 pt-4 pb-4" data-testid="owner-messages">
        {(thread?.messages ?? []).map((m) => {
          const mine = m.from === 'contact'
          return (
            <div key={m.id} className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
              <div className={cn('max-w-[82%] rounded-[18px] px-4 py-2.5 text-[13.5px] leading-relaxed', mine ? 'btn-brand rounded-br-md text-white' : 'rounded-bl-md bg-white shadow-[var(--shadow-card)]')}>
                {m.type === 'document' ? <span className="flex items-center gap-2"><FileText size={14} className="text-brand" /> {m.meta?.doc}</span> : m.text}
                <div className={cn('mt-1 text-right text-[10.5px]', mine ? 'text-white/70' : 'text-faint')}>{m.at.split(' · ').pop()}</div>
              </div>
            </div>
          )
        })}
        {!thread?.messages.length && <div className="rounded-[20px] bg-white p-6 text-center text-[13.5px] text-muted">Écrivez à votre gestionnaire : la réponse arrive ici.</div>}
      </div>
      <div className="flex shrink-0 items-center gap-2 px-4 pb-6">
        <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} placeholder="Écrire à votre gestionnaire…" className="h-11 min-w-0 flex-1 rounded-full bg-white px-4 text-[14px] shadow-[var(--shadow-card)] outline-none" />
        <button onClick={send} aria-label="Envoyer" className="btn-brand flex h-11 w-11 items-center justify-center rounded-full text-white"><Send size={16} /></button>
      </div>
    </>
  )
}
