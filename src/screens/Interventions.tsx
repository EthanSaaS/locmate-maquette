import { motion } from 'motion/react'
import { Bell, Check, FileText, Paperclip, Plus, Smartphone } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { TICKET_STAGE, type Quote, type Ticket, type TicketStage } from '../data/extra'
import { TODAY } from '../data/seed'
import { eur, fmtDate, fmtDayMonth } from '../lib/format'
import { useCan, useStore } from '../store/store'
import { useNavigate } from 'react-router-dom'
import { TaskDialog } from './Pilotage'
import { Button, Input, Sheet, Status, Textarea, cn } from '../ui/kit'
import { ActivityTabs, Page } from '../ui/Shell'

const PAYER = { proprietaire: 'Propriétaire', recuperable: 'Locataire (récupérable)', agence: 'Agence' } as const
const COLS: { key: TicketStage; label: string }[] = (['nouveau', 'pris', 'devis', 'validation', 'en_cours', 'termine'] as TicketStage[]).map((key) => ({ key, label: TICKET_STAGE[key].agency }))

export default function Interventions() {
  const [params, setParams] = useSearchParams()
  const tickets = useStore((s) => s.tickets)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const [open, setOpen] = useState<string | null>(params.get('id'))
  const place = (id: string) => {
    const l = lots.find((x) => x.id === id)
    return l ? `${buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}` : ''
  }
  useEffect(() => {
    if (params.get('id')) setOpen(params.get('id'))
  }, [params])
  const fresh = tickets.filter((t) => t.stage === 'nouveau')
  const t = tickets.find((x) => x.id === open)
  return (
    <Page width={1300}>
      <ActivityTabs />
      <h1 className="text-[36px] leading-[1.1] font-bold tracking-[-0.03em] md:text-[42px]">Interventions</h1>
      <p className="mt-3 max-w-[660px] text-[16px] text-muted">Les signalements des locataires arrivent ici depuis leur application. Vous suivez chaque intervention, étape par étape, jusqu’à la facture.</p>

      {fresh.length > 0 && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-8 flex flex-wrap items-center gap-4 rounded-[22px] bg-navy p-5 text-white">
          <span className="relative flex h-11 w-11 items-center justify-center rounded-full bg-white/10">
            <Bell size={18} />
            <span className="absolute top-2 right-2.5 h-2 w-2 rounded-full bg-[#ff6b5b]" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[15.5px] font-semibold">
              {fresh.length} nouveau{fresh.length > 1 ? 'x' : ''} signalement{fresh.length > 1 ? 's' : ''} de locataires
            </div>
            <div className="text-[13px] text-white/60">{fresh.map((f) => `${f.title} · ${place(f.lotId)}`).join('  ·  ')}</div>
          </div>
          <Button variant="white" onClick={() => setOpen(fresh[0].id)}>
            Prendre en compte
          </Button>
        </motion.div>
      )}

      <div className="mt-8 grid gap-4 md:grid-cols-3 xl:grid-cols-6">
        {COLS.map((col) => {
          const items = tickets.filter((x) => x.stage === col.key)
          return (
            <div key={col.key} className="min-w-0">
              <div className="mb-3 flex items-center justify-between px-1">
                <span className="text-[14px] font-semibold">{col.label}</span>
                <span className="num text-[13px] text-faint">{items.length}</span>
              </div>
              <div className="min-h-[140px] space-y-3 rounded-[22px] bg-[#eef2fa] p-3">
                {items.map((x) => (
                  <motion.button layout key={x.id} onClick={() => setOpen(x.id)} className={cn('card card-hover w-full p-4 text-left', x.stage === 'nouveau' && 'ring-2 ring-brand/30')}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-semibold text-muted">{x.category}</span>
                      {x.urgency === 'urgent' && x.stage !== 'termine' && <Status tone="crit">Urgent</Status>}
                    </div>
                    <div className="mt-2 text-[14.5px] leading-snug font-semibold">{x.title}</div>
                    <div className="mt-1 text-[12.5px] text-muted">{place(x.lotId)}</div>
                    <div className="mt-3 flex items-center justify-between text-[12px] text-faint">
                      <span className="flex items-center gap-1">
                        {x.reportedBy.includes('application') && <Smartphone size={12} />}
                        {fmtDayMonth(x.reported)}
                      </span>
                      {x.quotes && x.quotes.length > 0 && <span className="font-semibold text-ink">{eur(x.quotes[x.chosen ?? 0].amount)}</span>}
                    </div>
                  </motion.button>
                ))}
              </div>
            </div>
          )
        })}
      </div>
      <TicketSheet t={t} place={t ? place(t.lotId) : ''} onClose={() => (setOpen(null), params.get('id') && setParams({}, { replace: true }))} />
    </Page>
  )
}

function TicketSheet({ t, place, onClose }: { t?: Ticket; place: string; onClose: () => void }) {
  const update = useStore((s) => s.updateTicket)
  const toast = useStore((s) => s.toast)
  const addEvent = useStore((s) => s.addEvent)
  const tenant = useStore((s) => s.tenants.find((x) => x.lotId === t?.lotId))
  const [adding, setAdding] = useState(false)
  const logAutomation = useStore((s) => s.logAutomation)
  const canOwnerPortal = useCan('owner_portal')
  const canTeam = useCan('team_management')
  const team = useStore((s) => s.team)
  const assignTicket = useStore((s) => s.assignTicket)
  const [taskOpen, setTaskOpen] = useState(false)
  const nav = useNavigate()
  const ownerId = useStore((s) => s.lots.find((l) => l.id === t?.lotId)?.ownerId)
  const [q, setQ] = useState<Quote>({ supplier: '', amount: 0, delay: '' })
  const [note, setNote] = useState('')
  const [cost, setCost] = useState(0)
  const [payer, setPayer] = useState<'proprietaire' | 'recuperable' | 'agence'>('proprietaire')
  const lots = useStore((s) => s.lots)
  const addExpense = useStore((s) => s.addExpense)
  useEffect(() => {
    setAdding(false)
    setQ({ supplier: '', amount: 0, delay: '' })
    setNote(t?.note ?? '')
    setCost(t?.quotes?.[t.chosen ?? 0]?.amount ?? 0)
  }, [t?.id])
  if (!t) return <Sheet open={false} onClose={onClose}>{null}</Sheet>

  const setStage = (stage: TicketStage) => {
    if (stage === t.stage) return
    const label = COLS.find((c) => c.key === stage)!.label
    update(t.id, { stage }, `Statut mis à jour : ${label.toLowerCase()} · Camille Rinaldi`)
    logAutomation(`Statut « ${label} » : notification au locataire dans son espace (${t.title})`)
    toast({ title: `Intervention : ${label.toLowerCase()}`, description: 'Le locataire voit la mise à jour dans son espace' })
  }
  const askApproval = () => {
    const chosen = t.quotes?.[t.chosen ?? 0]
    update(t.id, { stage: 'validation', approval: { status: 'demandee', requestedAt: TODAY } }, `Validation demandée au propriétaire : ${chosen?.supplier} · ${eur(chosen?.amount ?? 0)}`)
    logAutomation(`Demande de validation du devis déposée dans l’espace propriétaire (${t.title})`)
    toast({ title: 'Validation demandée au propriétaire', description: 'Visible dans son espace en ligne · aucun e-mail envoyé' })
  }
  const addQuote = () => {
    const quotes = [...(t.quotes ?? []), q]
    update(t.id, { quotes, chosen: t.chosen ?? 0, stage: t.stage === 'nouveau' || t.stage === 'pris' ? 'devis' : t.stage }, `Devis ajouté : ${q.supplier} · ${eur(q.amount)}`)
    setAdding(false)
    setQ({ supplier: '', amount: 0, delay: '' })
    toast({ title: 'Devis enregistré', description: `${q.supplier} · ${eur(q.amount)}` })
  }
  const close = () => {
    const lot = lots.find((l) => l.id === t.lotId)!
    const supplier = t.quotes?.[t.chosen ?? 0]?.supplier ?? 'Prestataire'
    // La facture rejoint automatiquement la comptabilité, au compte de celui qui la supporte
    addExpense({ lotId: t.lotId, ownerId: lot.ownerId, label: t.title, supplier, amount: cost, date: TODAY, nature: payer, ticketId: t.id })
    const where = { proprietaire: 'déduits du prochain reversement du propriétaire', recuperable: 'refacturés au locataire avec ses charges', agence: 'passés en frais de l’agence, sans toucher au propriétaire' }[payer]
    update(t.id, { stage: 'termine', cost }, `Intervention terminée · ${eur(cost)} ${where}`)
    addEvent({ date: TODAY, lotId: t.lotId, kind: 'travaux', label: `${t.title} · terminé (${eur(cost)}, ${PAYER[payer].toLowerCase()})`, actor: 'Camille Rinaldi' })
    toast({ title: 'Intervention clôturée · comptabilité à jour', description: `${eur(cost)} ${where}` })
    onClose()
  }

  return (
    <Sheet open={!!t} onClose={onClose} width={580} title={t.title} subtitle={`${t.category} · ${place}`}>
      <TaskDialog open={taskOpen} onClose={() => setTaskOpen(false)} link={`/interventions?id=${t.id}`} linkLabel={`l’incident « ${t.title} »`} defaultAssignee={t.assigneeId} />
      <div className="space-y-7">
        <div className="flex flex-wrap items-center gap-2">
          <Status tone={t.urgency === 'urgent' ? 'crit' : 'neutral'}>{t.urgency === 'urgent' ? 'Urgent' : 'Normal'}</Status>
          <span className="flex items-center gap-1.5 text-[13px] text-muted">
            {t.reportedBy.includes('application') && <Smartphone size={13} />}
            Signalé le {fmtDate(t.reported)} {tenant ? `par ${tenant.firstName} ${tenant.lastName}` : ''}
          </span>
        </div>
        <div className="rounded-2xl bg-mist p-4 text-[14px] leading-relaxed text-body">{t.description}</div>

        {canTeam && (
          <div className="flex items-center gap-3 rounded-2xl border border-line px-4 py-3">
            <span className="text-[13px] font-semibold text-body">Responsable</span>
            <select value={t.assigneeId ?? ''} onChange={(e) => (assignTicket(t.id, e.target.value), toast({ title: 'Incident attribué', description: team.find((m) => m.id === e.target.value)?.name }))} className="flex-1 bg-transparent text-right text-[14px] font-medium outline-none">
              <option value="">Non attribué</option>
              {team.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <button onClick={() => setTaskOpen(true)} className="text-[13px] font-semibold text-brand">
              + Tâche
            </button>
          </div>
        )}

        <div>
          <div className="mb-3 text-[13px] font-semibold text-body">Statut</div>
          <div className="flex flex-wrap gap-2">
            {COLS.filter((c) => c.key !== 'termine').map((c) => (
              <button key={c.key} onClick={() => setStage(c.key)} className={cn('h-9 rounded-full border px-4 text-[13.5px] font-semibold transition', t.stage === c.key ? 'border-navy bg-navy text-white' : 'border-line bg-white text-body hover:border-line-strong')}>
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-3 flex items-center justify-between text-[13px] font-semibold text-body">
            <span>Devis</span>
            {!adding && t.stage !== 'termine' && (
              <button onClick={() => setAdding(true)} className="flex items-center gap-1 font-semibold text-brand">
                <Plus size={15} /> Ajouter un devis
              </button>
            )}
          </div>
          {(!t.quotes || t.quotes.length === 0) && !adding && <div className="rounded-2xl border border-dashed border-line-strong px-4 py-5 text-center text-[13.5px] text-muted">Aucun devis pour l’instant.</div>}
          <div className="space-y-2">
            {t.quotes?.map((x, i) => (
              <button key={i} onClick={() => (update(t.id, { chosen: i }, `Devis retenu : ${x.supplier}`), setCost(x.amount))} className={cn('flex w-full items-center gap-4 rounded-[18px] border p-4 text-left transition', i === (t.chosen ?? 0) ? 'border-brand bg-frost/50' : 'border-line bg-white hover:border-line-strong')}>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14.5px] font-semibold">{x.supplier}</span>
                  <span className="flex items-center gap-2 text-[12.5px] text-muted">
                    {x.delay && <span>Délai {x.delay}</span>}
                    {x.file && (
                      <span className="flex items-center gap-1">
                        <FileText size={12} /> {x.file}
                      </span>
                    )}
                  </span>
                </span>
                {i === (t.chosen ?? 0) && <Status tone="brand">Retenu</Status>}
                <span className="num text-[16px] font-bold">{eur(x.amount)}</span>
              </button>
            ))}
          </div>
          {t.approval ? (
            <div className={cn('mt-3 rounded-2xl px-4 py-3 text-[13.5px]', t.approval.status === 'acceptee' ? 'bg-ok-bg text-ok' : t.approval.status === 'refusee' ? 'bg-crit-bg text-crit' : 'bg-warn-bg text-warn')}>
              {t.approval.status === 'demandee' ? `Validation demandée au propriétaire le ${fmtDate(t.approval.requestedAt)} · en attente de sa réponse` : t.approval.status === 'acceptee' ? `Devis validé par le propriétaire le ${fmtDate(t.approval.answeredAt!)}` : `Devis refusé par le propriétaire${t.approval.comment ? ` : « ${t.approval.comment} »` : ''}`}
              {ownerId && (
                <button onClick={() => nav(`/espace/${ownerId}`)} className="mt-1 block text-[12.5px] font-semibold underline underline-offset-2">
                  Voir l’espace du propriétaire
                </button>
              )}
            </div>
          ) : (
            !!t.quotes?.length &&
            canOwnerPortal &&
            t.stage !== 'termine' && (
              <Button className="mt-3 w-full" icon={<Check size={15} />} onClick={askApproval}>
                Demander la validation du propriétaire
              </Button>
            )
          )}
          {adding && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-3 space-y-3 rounded-[20px] border border-line bg-white p-4">
              <Input placeholder="Artisan ou entreprise" value={q.supplier} onChange={(e) => setQ({ ...q, supplier: e.target.value })} />
              <div className="grid grid-cols-2 gap-3">
                <Input type="number" placeholder="Montant TTC" value={q.amount || ''} onChange={(e) => setQ({ ...q, amount: +e.target.value })} suffix="€" />
                <Input placeholder="Délai (ex. 3 jours)" value={q.delay} onChange={(e) => setQ({ ...q, delay: e.target.value })} />
              </div>
              <button onClick={() => setQ({ ...q, file: q.file ? undefined : `devis_${(q.supplier || 'artisan').toLowerCase().replace(/\s+/g, '_')}.pdf` })} className={cn('flex w-full items-center gap-2 rounded-2xl border border-dashed px-4 py-3 text-[13.5px] font-semibold', q.file ? 'border-brand bg-frost/50 text-electric' : 'border-line-strong text-muted')}>
                <Paperclip size={15} /> {q.file ?? 'Joindre le PDF du devis (démo)'}
              </button>
              <div className="flex justify-end gap-2">
                <Button variant="ghost" size="sm" onClick={() => setAdding(false)}>
                  Annuler
                </Button>
                <Button variant="brand" size="sm" disabled={!q.supplier || !q.amount} onClick={addQuote}>
                  Enregistrer le devis
                </Button>
              </div>
            </motion.div>
          )}
        </div>

        <div>
          <div className="mb-3 text-[13px] font-semibold text-body">Note interne</div>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => note !== (t.note ?? '') && update(t.id, { note })} placeholder="Ex. plombier appelé, passage prévu jeudi matin" className="min-h-[80px] text-[14px]" />
        </div>

        {t.stage !== 'termine' ? (
          <div className="rounded-[20px] border border-line bg-white p-4">
            <div className="text-[13px] font-semibold text-body">Clôturer l’intervention</div>
            <div className="mt-3 flex items-center gap-3">
              <div className="flex-1">
                <Input type="number" value={cost || ''} onChange={(e) => setCost(+e.target.value)} placeholder="Coût réel TTC" suffix="€" />
              </div>
              <Button variant="brand" icon={<Check size={16} />} disabled={!cost} onClick={close}>
                Terminer
              </Button>
            </div>
            <div className="mt-3 text-[12.5px] font-semibold text-body">Qui prend en charge la facture ?</div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(['proprietaire', 'recuperable', 'agence'] as const).map((k) => (
                <button key={k} onClick={() => setPayer(k)} className={cn('rounded-2xl border px-3 py-2.5 text-left text-[12.5px] font-semibold', payer === k ? 'border-brand bg-frost/60 text-electric' : 'border-line text-body')}>
                  {PAYER[k]}
                </button>
              ))}
            </div>
            <div className="mt-2 text-[12px] text-faint">{{ proprietaire: 'Enregistrée en comptabilité au compte du propriétaire et déduite de son prochain reversement.', recuperable: 'Enregistrée comme charge récupérable, refacturée au locataire lors de la régularisation.', agence: 'Enregistrée dans les frais propres de l’agence : le relevé du propriétaire n’est pas touché.' }[payer]}</div>
          </div>
        ) : (
          t.cost && <div className="rounded-2xl bg-ok-bg p-4 text-[14px] text-ok">Terminée · {eur(t.cost)} enregistrés en comptabilité.</div>
        )}

        <div>
          <div className="mb-3 text-[13px] font-semibold text-body">Historique</div>
          <div className="relative space-y-4 pl-5">
            <span className="absolute top-1 bottom-1 left-[5px] w-px bg-line" />
            {t.log.map((l, i) => (
              <div key={i} className="relative">
                <span className="absolute top-1.5 -left-5 h-[11px] w-[11px] rounded-full border-2 border-white bg-brand" />
                <div className="text-[14px]">{l.label}</div>
                <div className="text-[12.5px] text-faint">{fmtDate(l.date)}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Sheet>
  )
}
