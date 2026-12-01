import { MVP } from '../lib/edition'
import { Camera, Check, MessageCircle, Plus, Upload, Wrench } from 'lucide-react'
import { ContractPreview } from './ContractPreview'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { TICKET_STAGE, type Ticket } from '../data/extra'
import { TODAY } from '../data/seed'
import type { DocKind, Lot } from '../data/types'
import { dueOf, paidOf, statusOf, totalOf } from '../lib/finance'
import { eur, fmtDate, monthLabel } from '../lib/format'
import { usePerm, useStore } from '../store/store'
import { EdlPreview } from './EdlPreview'
import { Avatar, Button, Dialog, Field, Input, Pills, Select, Status, Textarea, cn } from './kit'

/**
 * Espace de gestion d'un logement : chaque onglet lit les mêmes données que les autres modules
 * (interventions, messages, encaissements). Une seule donnée, plusieurs façons d'y accéder.
 */

const stageLabel = (k: Ticket['stage']) => TICKET_STAGE[k].agency

export function DocumentsTab({ lot, onAdd }: { lot: Lot; onAdd: () => void }) {
  const docs = useStore((s) => s.documents).filter((d) => d.lotId === lot.id)
  const toast = useStore((s) => s.toast)
  const [edl, setEdl] = useState<string>()
  const [contract, setContract] = useState<string>()
  const leases = useStore((s) => s.leases)
  const withContract = useMemo(() => new Set(leases.filter((l) => l.contract).map((l) => l.id)), [leases])
  return (
    <section className="card p-6">
      <EdlPreview id={edl} open={!!edl} onClose={() => setEdl(undefined)} />
      <ContractPreview leaseId={contract} open={!!contract} onClose={() => setContract(undefined)} />
      <Head title="Documents" count={docs.length} action={<Button size="sm" icon={<Plus size={14} />} onClick={onAdd}>Ajouter</Button>} />
      <div className="mt-3 divide-y divide-line">
        {docs.length === 0 && <Empty text="Aucun document pour ce logement." />}
        {docs.map((d) => (
          <button key={d.id} onClick={() => (d.edlId ? setEdl(d.edlId) : d.leaseId && withContract.has(d.leaseId) ? setContract(d.leaseId) : toast({ title: 'Document ouvert', description: `${d.name} · simulation` }))} className="flex w-full items-center gap-3 py-3 text-left hover:bg-mist/40">
            <span className="flex h-10 w-9 items-center justify-center rounded-lg bg-frost text-[9px] font-bold text-brand">{d.leaseId && withContract.has(d.leaseId) ? 'DOCX' : 'PDF'}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold">{d.name}</span>
              <span className="block text-[12px] text-muted">
                {d.kind} · {fmtDate(d.date)} · {d.size}
              </span>
            </span>
            <Status tone={d.status === 'expire' ? 'crit' : d.status === 'a_valider' ? 'warn' : 'neutral'}>{{ signe: 'Signé', genere: 'Généré', recu: 'Reçu', a_valider: 'À valider', expire: 'Expiré', envoye: 'Envoyé' }[d.status]}</Status>
          </button>
        ))}
      </div>
    </section>
  )
}

export function IncidentsTab({ lot, onNew }: { lot: Lot; onNew: () => void }) {
  const nav = useNavigate()
  const all = useStore((s) => s.tickets).filter((t) => t.lotId === lot.id)
  const providers = useStore((s) => s.providers)
  const lease = useStore((s) => s.leases.find((l) => l.id === lot.leaseId))
  const tenant = useStore((s) => s.tenants.find((t) => t.id === lot.tenantId))
  const [scope, setScope] = useState<'bien' | 'bail'>('bien')
  // L'historique technique reste attaché au bien ; la vue « bail » se limite au locataire actuel.
  const tickets = scope === 'bail' && lease ? all.filter((t) => t.reported >= lease.start) : all
  const open = tickets.filter((t) => t.stage !== 'termine')
  const done = tickets.filter((t) => t.stage === 'termine')
  const spent = tickets.reduce((a, t) => a + (t.invoice?.amount ?? (t.stage === 'termine' ? t.cost ?? 0 : 0)), 0)
  const pvIds = [...new Set(tickets.map((t) => t.intervention?.providerId ?? t.quotes?.[t.chosen ?? 0]?.providerId).filter(Boolean))] as string[]
  const byCat = tickets.reduce<Record<string, number>>((m, t) => ((m[t.category] = (m[t.category] ?? 0) + 1), m), {})
  const recurring = Object.entries(byCat).filter(([, n]) => n >= 2)
  return (
    <section className="card p-6">
      <Head title="Incidents et interventions" count={open.length} action={<Button size="sm" icon={<Wrench size={14} />} onClick={onNew}>Signaler</Button>} />
      {lease && tenant && (
        <div className="mt-3">
          <Pills value={scope} onChange={setScope} items={[{ value: 'bien', label: 'Tout l’historique du bien' }, { value: 'bail', label: `Bail de ${tenant.firstName} ${tenant.lastName}` }]} />
        </div>
      )}
      {tickets.length > 0 && (
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl bg-mist px-4 py-3">
            <div className="text-[12px] text-muted">Incidents</div>
            <div className="num text-[17px] font-bold">{tickets.length}</div>
            <div className="text-[12px] text-faint">{open.length} en cours</div>
          </div>
          <div className="rounded-2xl bg-mist px-4 py-3">
            <div className="text-[12px] text-muted">Montant des factures</div>
            <div className="num text-[17px] font-bold">{eur(spent)}</div>
            <div className="text-[12px] text-faint">{done.length} clôturé{done.length > 1 ? 's' : ''}</div>
          </div>
          <div className="rounded-2xl bg-mist px-4 py-3">
            <div className="text-[12px] text-muted">Entreprises intervenues</div>
            <div className="truncate text-[14px] font-semibold">{pvIds.map((id) => providers.find((p) => p.id === id)?.company).filter(Boolean).join(', ') || '—'}</div>
          </div>
        </div>
      )}
      {recurring.length > 0 && (
        <div className="mt-3 rounded-2xl bg-warn-bg px-4 py-3 text-[13px] text-body">
          <b>Problème récurrent :</b> {recurring.map(([c, n]) => `${c.toLowerCase()} (${n} incidents)`).join(', ')}. À signaler au propriétaire si une rénovation est à envisager.
        </div>
      )}
      <div className="mt-4 space-y-3">
        {tickets.length === 0 && <Empty text="Aucun incident sur ce logement." />}
        {[...open, ...done].map((t) => {
          const q = t.chosen !== undefined ? t.quotes?.[t.chosen] : undefined
          const pv = providers.find((p) => p.id === (t.intervention?.providerId ?? q?.providerId))
          return (
            <button key={t.id} onClick={() => nav(`/interventions?id=${t.id}`)} className={cn('block w-full rounded-2xl border p-4 text-left transition hover:border-line-strong', t.stage === 'termine' ? 'border-line bg-mist/40' : t.urgency === 'urgent' ? 'border-crit/25 bg-crit-bg/40' : 'border-line bg-white')}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[15px] font-semibold">{t.title}</div>
                  <div className="text-[13px] text-muted">
                    {t.category} · {fmtDate(t.reported)}
                    {pv ? ` · ${pv.company}` : ''}
                  </div>
                </div>
                <Status tone={t.stage === 'termine' || t.stage === 'resolu' ? 'ok' : t.urgency === 'urgent' ? 'crit' : 'brand'}>{stageLabel(t.stage)}</Status>
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
                {t.quotes && t.quotes.length > 0 && <span>Devis : {t.quotes.map((x, i) => `${x.supplier} ${eur(x.amount)}${t.chosen === i ? ' (retenu)' : ''}`).join(' · ')}</span>}
                {t.invoice && <span className="font-semibold text-ink">Facture {eur(t.invoice.amount)}</span>}
                {!t.invoice && t.cost && t.stage === 'termine' && <span className="font-semibold text-ink">Coût final {eur(t.cost)}</span>}
                {t.resolution && <span>Solution : {t.resolution}</span>}
                {!!t.photos && (
                  <span className="flex items-center gap-1">
                    <Camera size={12} /> {t.photos} photo{t.photos > 1 ? 's' : ''}
                  </span>
                )}
              </div>
            </button>
          )
        })}
      </div>
    </section>
  )
}

export function PaymentsTab({ lot }: { lot: Lot }) {
  const canMoney = usePerm('argent')
  const echeances = useStore((s) => s.echeances).filter((e) => e.lotId === lot.id).sort((a, b) => b.period.localeCompare(a.period))
  if (!canMoney) return <section className="card p-6 text-[14px] text-muted">Les paiements sont visibles par les comptes ayant accès à l’onglet Finances.</section>
  return (
    <section className="card p-6">
      <Head title="Échéances et paiements" count={echeances.length} />
      <div className="mt-3 divide-y divide-line">
        {echeances.length === 0 && <Empty text="Aucune échéance : le logement n’est pas loué." />}
        {echeances.map((e) => {
          const s = statusOf(e)
          return (
            <div key={e.id} className="flex items-center gap-4 py-3">
              <span className="w-32 text-[14px] font-semibold capitalize">{monthLabel(e.period)}</span>
              <span className="min-w-0 flex-1 text-[13px] text-muted">
                {eur(e.rent)}
                {e.charges ? ` + ${eur(e.charges)} charges` : ''}
                {e.vat ? ` + ${eur(e.vat, true)} TVA` : ''}
                {e.payments.length ? ` · payé ${e.payments.map((p) => fmtDate(p.date)).join(', ')}` : ''}
              </span>
              <span className="num text-[14px] font-semibold">{eur(totalOf(e))}</span>
              <Status tone={s === 'paye' ? 'ok' : s === 'partiel' ? 'warn' : s === 'retard' ? 'crit' : 'neutral'}>{s === 'paye' ? 'Payé' : s === 'partiel' ? `Reste ${eur(dueOf(e))}` : s === 'retard' ? 'En retard' : 'À venir'}</Status>
            </div>
          )
        })}
      </div>
      {echeances.some((e) => paidOf(e) >= totalOf(e)) && <p className="mt-3 text-[12px] text-faint">Les quittances sont générées dès qu’une échéance est réglée en totalité.</p>}
    </section>
  )
}

export function ExchangesTab({ lot }: { lot: Lot }) {
  const nav = useNavigate()
  const canMsg = usePerm('messages')
  const threads = useStore((s) => s.threads).filter((t) => t.lotId === lot.id || t.personId === lot.ownerId)
  const tenants = useStore((s) => s.tenants)
  const owners = useStore((s) => s.owners)
  if (!canMsg) return <section className="card p-6 text-[14px] text-muted">Les échanges sont visibles par les comptes ayant accès aux messages.</section>
  return (
    <section className="card p-6">
      <Head title="Échanges" count={threads.length} />
      <div className="mt-3 space-y-4">
        {threads.length === 0 && <Empty text="Aucun échange rattaché à ce logement." />}
        {threads.map((t) => {
          const p = t.kind === 'locataire' ? tenants.find((x) => x.id === t.personId) : null
          const o = t.kind === 'proprietaire' ? owners.find((x) => x.id === t.personId) : null
          const name = p ? `${p.firstName} ${p.lastName}` : o?.name ?? ''
          return (
            <div key={t.id} className="rounded-2xl bg-mist p-4">
              <div className="flex items-center gap-2.5">
                <Avatar name={name} hue={p?.hue ?? o?.hue ?? 200} size={30} square={o?.kind === 'societe'} />
                <span className="text-[14px] font-semibold">{name}</span>
                <span className="text-[12px] text-muted">{t.kind === 'locataire' ? 'Locataire' : 'Propriétaire'}</span>
                <button onClick={() => nav(`/messages?t=${t.personId}`)} className="ml-auto flex items-center gap-1 text-[13px] font-semibold text-brand">
                  <MessageCircle size={14} /> Ouvrir
                </button>
              </div>
              <div className="mt-3 space-y-1.5">
                {t.messages.slice(-3).map((m) => (
                  <div key={m.id} className={cn('max-w-[85%] rounded-2xl px-3 py-2 text-[13px]', m.from === 'contact' ? 'bg-white' : 'ml-auto bg-frost')}>
                    {m.text}
                  </div>
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

export function HistoryTab({ lot }: { lot: Lot }) {
  const events = useStore((s) => s.events).filter((e) => e.lotId === lot.id).sort((a, b) => b.date.localeCompare(a.date))
  const done = useStore((s) => s.tickets).filter((t) => t.lotId === lot.id && t.stage === 'termine')
  const items = [...events.map((e) => ({ id: e.id, date: e.date, label: e.label, who: e.actor })), ...(MVP ? [] : done).map((t) => ({ id: t.id, date: t.log.at(-1)?.date ?? t.reported, label: `Intervention terminée : ${t.title}`, who: 'Agence' }))].sort((a, b) => b.date.localeCompare(a.date))
  return (
    <section className="card p-6">
      <Head title="Historique" count={items.length} />
      <div className="mt-4 space-y-4">
        {items.length === 0 && <Empty text="Aucun événement enregistré." />}
        {items.map((e) => (
          <div key={e.id} className="flex gap-3">
            <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand/60" />
            <div>
              <div className="text-[14px] text-ink">{e.label}</div>
              <div className="text-[13px] text-faint">
                {fmtDate(e.date)} · {e.who}
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

function Head({ title, count, action }: { title: string; count: number; action?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-[17px] font-bold">
        {title} <span className="num text-[13px] font-medium text-faint">{count}</span>
      </h2>
      {action}
    </div>
  )
}
const Empty = ({ text }: { text: string }) => <div className="py-4 text-[14px] text-faint">{text}</div>

// ── Ajouts depuis la fiche du logement ────────────────────────────
export function AddDocumentDialog({ lot, open, onClose, preset }: { lot: Lot; open: boolean; onClose: () => void; preset?: { docType: string; label: string } }) {
  const addDocument = useStore((s) => s.addDocument)
  const addEvent = useStore((s) => s.addEvent)
  const toast = useStore((s) => s.toast)
  const [kind, setKind] = useState<DocKind>('État des lieux')
  const [name, setName] = useState('')
  const [file, setFile] = useState(false)
  const kinds: DocKind[] = ['Bail', 'État des lieux', 'Quittance', 'Facture', 'Devis', 'Attestation assurance']
  // Pièce attendue par la fiche du bien (plan, règlement, diagnostic…) : catégorie déjà choisie
  const presetKind: DocKind = preset ? ({ ancien_bail: 'Bail', edl: 'État des lieux', assurance_locataire: 'Attestation assurance', photos: 'Photos', entretien: 'Facture' } as Record<string, DocKind>)[preset.docType] ?? 'Document du bien' : kind
  const save = () => {
    const n = name.trim() || `${preset?.label ?? kind} · lot ${lot.number}`
    addDocument({ name: n, kind: presetKind, docType: preset?.docType, lotId: lot.id, ownerId: lot.ownerId, tenantId: lot.tenantId ?? undefined, date: TODAY, size: '420 Ko', status: 'recu' })
    addEvent({ date: TODAY, lotId: lot.id, kind: 'document', label: `Document ajouté : ${n}`, actor: 'Camille Rinaldi' })
    toast({ title: 'Document ajouté', description: `${n} · rattaché au lot ${lot.number}` })
    setName('')
    setFile(false)
    onClose()
  }
  return (
    <Dialog open={open} onClose={onClose} width={460}>
      <h2 className="text-[22px] font-bold tracking-[-0.02em]">Ajouter un document</h2>
      <p className="mt-1.5 text-[14px] text-muted">Rattaché au lot {lot.number}, visible aussi depuis le propriétaire et le locataire concernés.</p>
      <div className="mt-5 space-y-4">
        {preset ? <div className="rounded-2xl bg-mist px-4 py-3 text-[14px] font-semibold">{preset.label}</div> : <Pills value={kind} onChange={setKind} items={kinds.map((k) => ({ value: k, label: k }))} />}
        <Field label="Nom (facultatif)">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={`${preset?.label ?? kind} · lot ${lot.number}`} />
        </Field>
        <button onClick={() => setFile(true)} className={cn('flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed py-6 text-[14px] font-semibold', file ? 'border-ok/40 bg-ok-bg/50 text-ok' : 'border-ice bg-mist text-body')}>
          {file ? <Check size={16} /> : <Upload size={16} className="text-brand" />} {file ? 'Fichier prêt' : 'Déposer le fichier · démo'}
        </button>
      </div>
      <Button variant="brand" className="mt-6 w-full" disabled={!file} onClick={save}>
        Ajouter
      </Button>
    </Dialog>
  )
}

export function NewIncidentDialog({ lot, open, onClose }: { lot: Lot; open: boolean; onClose: () => void }) {
  const addTicket = useStore((s) => s.addTicket)
  const addEvent = useStore((s) => s.addEvent)
  const toast = useStore((s) => s.toast)
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<Ticket['category']>('Plomberie')
  const [urgent, setUrgent] = useState(false)
  const [desc, setDesc] = useState('')
  const save = () => {
    const id = `i${Date.now() % 100000}`
    addTicket({ id, lotId: lot.id, title: title.trim(), category, urgency: urgent ? 'urgent' : 'normal', stage: 'nouveau', reportedBy: 'Agence', reported: TODAY, description: desc.trim() || title.trim(), log: [{ date: TODAY, label: 'Créé depuis la fiche du logement' }] })
    addEvent({ date: TODAY, lotId: lot.id, kind: 'travaux', label: `Incident signalé : ${title.trim()}`, actor: 'Camille Rinaldi' })
    toast({ title: 'Incident créé', description: `Lot ${lot.number} · visible dans Interventions et sur la carte` })
    setTitle('')
    setDesc('')
    onClose()
  }
  return (
    <Dialog open={open} onClose={onClose} width={480}>
      <h2 className="text-[22px] font-bold tracking-[-0.02em]">Signaler un incident</h2>
      <p className="mt-1.5 text-[14px] text-muted">Rattaché au lot {lot.number}. Il apparaît aussitôt dans Interventions, sur la carte et dans l’espace du locataire.</p>
      <div className="mt-5 space-y-4">
        <Field label="Ce qui se passe">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex. fuite sous l’évier" />
        </Field>
        <Field label="Type d’intervenant">
          <Select value={category} onChange={(e) => setCategory(e.target.value as Ticket['category'])}>
            {(['Plomberie', 'Chauffage', 'Électricité', 'Serrurerie', 'Menuiserie', 'Électroménager'] as const).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        <Field label="Détails (facultatif)">
          <Textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={2} />
        </Field>
        <label className="flex cursor-pointer items-center gap-3 text-[14px]">
          <input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} className="h-4 w-4 accent-[#c0352b]" /> Urgent
        </label>
      </div>
      <Button variant="brand" className="mt-6 w-full" disabled={title.trim().length < 3} onClick={save}>
        Créer l’incident
      </Button>
    </Dialog>
  )
}

