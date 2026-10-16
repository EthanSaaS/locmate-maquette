import { motion } from 'motion/react'
import { ArrowLeft, ChevronRight, Mail, Phone, Smartphone } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Reversements } from './Finances'
import { PERIOD } from '../data/seed'
import { ownerStatement } from '../lib/finance'
import { eur, pct } from '../lib/format'
import { useMetrics, useStatementInput } from '../lib/selectors'
import { lotStatusMeta, revStatusMeta } from '../lib/status'
import { useStore } from '../store/store'
import { Avatar, Button, Pills, Status } from '../ui/kit'
import { Page, PageHead } from '../ui/Shell'
import { OwnerVatSummary } from '../ui/Vat'

export function Owners() {
  const m = useMetrics()
  const nav = useNavigate()
  const lots = useStore((s) => s.lots)
  const [kind, setKind] = useState('tous')
  const [params, setParams] = useSearchParams()
  const vue = params.get('vue') === 'reversements' ? 'reversements' : 'liste'
  const list = m.statements.filter((s) => kind === 'tous' || s.owner.kind === kind)
  const tabs = (
    <div className="mb-8">
      <Pills value={vue} onChange={(v) => setParams(v === 'liste' ? {} : { vue: v }, { replace: true })} items={[{ value: 'liste', label: 'Propriétaires', count: m.statements.length }, { value: 'reversements', label: 'Reversements', count: m.readyVirements }]} />
    </div>
  )
  if (vue === 'reversements')
    return (
      <Page>
        {tabs}
        <Reversements />
      </Page>
    )
  return (
    <Page>
      {tabs}
      <PageHead title="Propriétaires" subtitle={`${m.statements.length} propriétaires vous confient leurs biens. ${m.statements.filter((s) => s.owner.portal).length} suivent tout depuis leur espace mobile.`} />
      <div className="mb-6">
        <Pills value={kind} onChange={setKind} items={[{ value: 'tous', label: 'Tous' }, { value: 'personne', label: 'Particuliers' }, { value: 'societe', label: 'Sociétés' }]} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {list.map(({ owner, st, rev }, i) => (
          <motion.button key={owner.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 12) * 0.025 }} onClick={() => nav(`/proprietaires/${owner.id}`)} className="card card-hover p-6 text-left">
            <div className="flex items-center gap-3.5">
              <Avatar name={owner.name} hue={owner.hue} size={44} square={owner.kind === 'societe'} />
              <div className="min-w-0">
                <div className="truncate text-[15.5px] font-semibold">{owner.name}</div>
                <div className="text-[13px] text-muted">{lots.filter((l) => l.ownerId === owner.id).length} biens</div>
              </div>
            </div>
            <div className="mt-6 flex items-end justify-between">
              <div>
                <div className="text-[12.5px] text-muted">Octobre</div>
                <div className="num text-[20px] font-bold tracking-[-0.02em]">{eur(st.net)}</div>
              </div>
              <Status tone={revStatusMeta[rev.status].tone}>{revStatusMeta[rev.status].label}</Status>
            </div>
          </motion.button>
        ))}
      </div>
    </Page>
  )
}

export function Owner() {
  const { id } = useParams()
  const nav = useNavigate()
  const owner = useStore((s) => s.owners.find((o) => o.id === id))
  const mandate = useStore((s) => s.mandates.find((m) => m.ownerId === id))
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const tenants = useStore((s) => s.tenants)
  const input = useStatementInput()
  if (!owner || !mandate) return <Page>Propriétaire introuvable.</Page>
  const st = ownerStatement(input, owner.id, PERIOD)
  const ol = lots.filter((l) => l.ownerId === owner.id)
  const occ = ol.filter((l) => l.status === 'loue' || l.status === 'preavis').length
  return (
    <Page>
      <button onClick={() => nav('/proprietaires')} className="mb-6 flex items-center gap-1.5 text-[14px] font-medium text-muted hover:text-ink">
        <ArrowLeft size={16} /> Propriétaires
      </button>
      <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
        <div className="flex items-center gap-5">
          <Avatar name={owner.name} hue={owner.hue} size={68} square={owner.kind === 'societe'} />
          <div>
            <h1 className="text-[34px] leading-tight font-bold tracking-[-0.03em] md:text-[40px]">{owner.name}</h1>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[14px] text-muted">
              <span className="flex items-center gap-1.5"><Mail size={14} /> {owner.email}</span>
              <span className="flex items-center gap-1.5"><Phone size={14} /> {owner.phone}</span>
            </div>
          </div>
        </div>
        <Button variant="brand" size="lg" icon={<Smartphone size={17} />} onClick={() => nav(`/espace/${owner.id}`)}>
          Voir son espace
        </Button>
      </div>

      <div className="grid gap-5 md:grid-cols-3">
        <div className="luminous rounded-[18px] border border-line p-6">
          <div className="text-[13.5px] text-muted">Versé en octobre</div>
          <div className="num mt-2 text-[30px] font-bold tracking-[-0.03em]">{eur(st.net)}</div>
        </div>
        <div className="card p-6">
          <div className="text-[13.5px] text-muted">Biens loués</div>
          <div className="num mt-2 text-[30px] font-bold tracking-[-0.03em]">
            {occ}/{ol.length}
          </div>
        </div>
        <div className="card p-6">
          <div className="text-[13.5px] text-muted">Honoraires du mandat</div>
          <div className="num mt-2 text-[30px] font-bold tracking-[-0.03em]">{pct(mandate.rate, mandate.rate % 1 ? 1 : 0)}</div>
          <div className="text-[12.5px] text-muted">TTC · sur loyers encaissés</div>
        </div>
      </div>

      <div className="mt-5">
        <OwnerVatSummary ownerId={owner.id} />
      </div>

      <h2 className="mt-12 mb-4 text-[17px] font-bold">Ses biens</h2>
      <div className="card overflow-hidden">
        {ol.map((l) => {
          const b = buildings.find((x) => x.id === l.buildingId)!
          const t = tenants.find((x) => x.id === l.tenantId)
          return (
            <button key={l.id} onClick={() => nav(`/biens/${l.id}`)} className="group grid w-full grid-cols-[1fr_auto] items-center gap-4 border-b border-line px-6 py-4 text-left last:border-0 hover:bg-frost/40 md:grid-cols-[1.4fr_1.2fr_0.6fr_0.8fr_20px]">
              <span>
                <span className="block text-[15px] font-semibold">
                  {b.name} · {l.number}
                </span>
                <span className="block text-[13px] text-muted">
                  {b.quartier} · {l.type}
                </span>
              </span>
              <span className="hidden text-[14px] text-body md:block">{t ? `${t.firstName} ${t.lastName}` : '—'}</span>
              <span className="num hidden text-right text-[15px] font-semibold md:block">{eur(l.rent)}</span>
              <span className="md:justify-self-end">
                <Status tone={lotStatusMeta[l.status].tone}>{lotStatusMeta[l.status].label}</Status>
              </span>
              <ChevronRight size={18} className="hidden text-faint group-hover:text-brand md:block" />
            </button>
          )
        })}
      </div>
    </Page>
  )
}
