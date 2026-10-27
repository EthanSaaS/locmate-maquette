import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, Bell, Check, ChevronDown, Download, FileText, Home, PieChart, Wrench } from 'lucide-react'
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
import { lotStatementHtml, ownerMultiHtml } from '../lib/financeDocs'
import { OwnerYearButton } from '../ui/AccountDocs'
import { HtmlPrintPreview } from '../ui/LeasePrint'
import { TICKET_STAGE, stageText } from '../data/extra'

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
          <div className="flex items-center gap-3"><Symbol size={48} /><Wordmark className="text-[30px]" /></div>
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

export function OwnerPhone({ ownerId, go }: { ownerId: string; go?: { tab?: string; k: number } }) {
  const [tab, setTab] = useState<Tab>('accueil')
  useEffect(() => {
    if (go?.tab) setTab(go.tab as Tab)
  }, [go?.k]) // eslint-disable-line react-hooks/exhaustive-deps
  const owner = useStore((s) => s.owners.find((o) => o.id === ownerId))!
  return (
    <div className="flex h-full min-h-[100dvh] flex-col md:min-h-0">
      <div className="flex shrink-0 items-center justify-between px-6 pt-5 pb-2 md:pt-12">
        <span className="flex items-center gap-2">
          <Symbol size={26} />
          <Wordmark className="text-[16px]" />
        </span>
        <span className="flex items-center gap-2">
          <NotifBell role="proprietaire" to={ownerId} onOpen={(n) => n.tab && setTab(n.tab as Tab)} />
          <Avatar name={owner.name} hue={owner.hue} size={36} square={owner.kind === 'societe'} />
        </span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-28">
        <AnimatePresence mode="wait">
          <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
            {tab === 'accueil' && <HomeTab ownerId={ownerId} onTab={setTab} />}
            {tab === 'finances' && <FinTab ownerId={ownerId} />}
            {tab === 'documents' && <DocTab ownerId={ownerId} />}
          </motion.div>
        </AnimatePresence>
      </div>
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

function HomeTab({ ownerId, onTab }: { ownerId: string; onTab: (t: Tab) => void }) {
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
      {approvals.map((t) => {
        const q = t.quotes?.[t.chosen ?? 0]
        const lot = ol.find((l) => l.id === t.lotId)!
        const b = buildings.find((x) => x.id === lot.buildingId)!
        return (
          <motion.div key={t.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mb-4 rounded-[24px] border border-brand/20 bg-white p-5 shadow-[0_14px_30px_-18px_rgba(10,79,224,0.45)]">
            <div className="text-[12.5px] font-semibold text-brand">Devis à valider · {b.name} {lot.number}</div>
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
          </motion.div>
        )
      })}
      {pending && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mb-4 rounded-[24px] bg-white p-5 shadow-[0_14px_30px_-18px_rgba(10,79,224,0.45)]">
          <div className="text-[12.5px] font-semibold text-brand">Intervention en cours dans votre bien</div>
          <div className="mt-1 text-[16px] font-bold">{pending.title}</div>
          <div className="mt-1 text-[13px] text-muted">Votre agence s’en occupe et vous tient informé(e).</div>
        </motion.div>
      )}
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

      <div className="mt-8 mb-3 text-[16px] font-bold">Vos biens</div>
      <div className="space-y-2.5">
        {ol.map((l) => {
          const b = buildings.find((x) => x.id === l.buildingId)!
          return (
            <div key={l.id} className="flex items-center justify-between rounded-[20px] bg-white px-5 py-4 shadow-[var(--shadow-card)]">
              <span>
                <span className="block text-[14.5px] font-semibold">
                  {b.name} · {l.number}
                </span>
                <span className="block text-[12.5px] text-muted">
                  {l.type} · {l.surface} m²
                </span>
              </span>
              <span className={cn('text-[12.5px] font-semibold', l.status === 'loue' ? 'text-ok' : l.status === 'preavis' ? 'text-warn' : 'text-brand')}>{l.status === 'loue' ? 'Loué' : l.status === 'preavis' ? 'Départ annoncé' : 'Disponible'}</span>
            </div>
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
      <HtmlPrintPreview html={pdf ? (one ? lotStatementHtml(one, agency) : ownerMultiHtml(owner, accts, agency)) : ''} name={`releve-${one ? one.lot.id : ownerId}-${PERIOD}.html`} title={one ? `Relevé · ${one.building?.name} ${one.lot.number}` : `Relevé de gestion · ${owner.name}`} sub={`${monthLabel(PERIOD)} · ${one ? 'un bien' : `${accts.length} biens`}`} open={pdf} onClose={() => setPdf(false)} />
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
  const documents = useStore((s) => s.documents)
  const docs = [
    { name: 'Relevé d’octobre 2026', date: '2026-10-20' },
    ...documents.filter((d) => d.ownerId === ownerId && (d.kind === 'Compte-rendu de gestion' || d.kind === 'Mandat' || d.docType === 'depot')).map((d) => ({ name: d.name, date: d.date })),
    { name: 'Relevé de septembre 2026', date: '2026-09-20' },
    { name: 'Relevé d’août 2026', date: '2026-08-20' },
  ]
  return (
    <div className="pt-4">
      <div className="mb-6 text-[24px] font-bold tracking-[-0.025em]">Documents</div>
      <OwnerYearButton ownerId={ownerId} className="mb-2.5 flex w-full items-center gap-3.5 rounded-[20px] bg-navy px-5 py-4 text-left text-white">
        <span className="flex h-10 w-9 items-center justify-center rounded-lg bg-white/15 text-[10px] font-bold">PDF</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-semibold">Récapitulatif annuel {PERIOD.slice(0, 4)}</span>
          <span className="block text-[12.5px] text-white/60">Loyers, honoraires, charges et travaux, bien par bien</span>
        </span>
        <Download size={17} className="text-white/60" />
      </OwnerYearButton>
      <div className="space-y-2.5">
        {docs.map((d, i) => (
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
