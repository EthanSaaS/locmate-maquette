import { MVP } from '../lib/edition'
import { motion } from 'motion/react'
import { ArrowLeft, ChevronRight, Mail, Phone, Search, Smartphone } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Reversements } from './Finances'
import { PERIOD } from '../data/seed'
import { ownerStatement } from '../lib/finance'
import { eur, fmtDate, monthLabel, pct } from '../lib/format'
import { statusOf, totalOf } from '../lib/finance'
import { LAST_QUARTER_MONTH, OwnerMonthButton, OwnerQuarterButton, OwnerYearButton } from '../ui/AccountDocs'
import { quarterOf } from '../lib/annual'
import { useMetrics, useStatementInput } from '../lib/selectors'
import { echeanceStatusMeta, lotStatusMeta, revStatusMeta } from '../lib/status'
import { useStore } from '../store/store'
import { Avatar, Button, Pills, Seg, Status } from '../ui/kit'
import { ContactsCard, PartyDocuments } from '../ui/PartyCards'
import { Page, PageHead } from '../ui/Shell'

/** Propriétaires : la liste seule (les reversements restent dans Finances), en tableau comme les biens, avec recherche. */
export function Owners() {
  const nav = useNavigate()
  const owners = useStore((s) => s.owners)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const mandates = useStore((s) => s.mandates)
  const documents = useStore((s) => s.documents)
  const [kind, setKind] = useState('tous')
  const [q, setQ] = useState('')
  const rows = useMemo(() => {
    const n = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    return owners
      .map((o) => {
        const ol = lots.filter((l) => l.ownerId === o.id)
        const places = ol.map((l) => `${buildings.find((b) => b.id === l.buildingId)?.name ?? ''} ${l.number}`).join(' ')
        return { o, ol, places, md: mandates.find((m) => m.ownerId === o.id), nDocs: documents.filter((d) => d.ownerId === o.id).length }
      })
      .filter(({ o, places }) => (kind === 'tous' || o.kind === kind) && (!q || n(`${o.name} ${o.email} ${o.phone} ${places}`).includes(n(q))))
      .sort((a, b) => a.o.name.localeCompare(b.o.name))
  }, [owners, lots, buildings, mandates, documents, kind, q])
  const cols = 'md:grid-cols-[1.5fr_1.4fr_0.6fr_1fr_0.6fr]'
  return (
    <Page>
      <PageHead title="Propriétaires" subtitle={`${owners.length} propriétaires vous confient leurs biens.`} />
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[260px] flex-1">
          <Search size={15} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-faint" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom, e-mail, téléphone, bien…" className="h-10 w-full rounded-xl border border-[#dfe4ee] bg-white pr-4 pl-10 text-[14px] outline-none placeholder:text-faint focus:border-brand" data-testid="owners-search" />
        </div>
        <Seg value={kind} onChange={setKind} items={[{ value: 'tous', label: 'Tous' }, { value: 'personne', label: 'Particuliers' }, { value: 'societe', label: 'Sociétés' }]} />
      </div>
      <div className="card mt-4 overflow-hidden">
        <div className={`hidden gap-4 border-b border-[#eef1f6] px-6 py-3 text-[12px] font-semibold text-[#6b7487] md:grid ${cols}`}>
          <span>Propriétaire</span>
          <span>Contact</span>
          <span className="text-right">Biens</span>
          <span>Mandat</span>
          <span className="text-right">Documents</span>
        </div>
        {rows.map(({ o, ol, md, nDocs }) => (
          <button key={o.id} onClick={() => nav(`/proprietaires/${o.id}`)} className={`grid w-full grid-cols-[1fr_auto] items-center gap-4 border-b border-[#f1f3f8] px-6 py-3 text-left last:border-0 hover:bg-frost/40 ${cols}`} data-testid="owner-row">
            <span className="flex min-w-0 items-center gap-3">
              <Avatar name={o.name} hue={o.hue} size={34} square={o.kind === 'societe'} />
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-semibold">{o.name}</span>
                <span className="block text-[12.5px] text-muted">{o.kind === 'societe' ? (o.form ?? 'Société') : 'Particulier'}</span>
              </span>
            </span>
            <span className="hidden min-w-0 md:block">
              <span className="block truncate text-[13.5px]">{o.email || '—'}</span>
              <span className="block truncate text-[12.5px] text-muted">{o.phone}</span>
            </span>
            <span className="num hidden text-right text-[14px] md:block">{ol.length}</span>
            <span className="hidden truncate text-[13.5px] text-body md:block">{md ? `${md.ref} · ${pct(md.rate, md.rate % 1 ? 1 : 0)}` : '—'}</span>
            <span className="num text-right text-[14px] text-muted">{nDocs}</span>
          </button>
        ))}
        {!rows.length && <div className="py-14 text-center text-[15px] text-muted">Aucun propriétaire ne correspond.</div>}
      </div>
    </Page>
  )
}

export function Owner() {
  const { id } = useParams()
  const nav = useNavigate()
  const owner = useStore((s) => s.owners.find((o) => o.id === id))
  const mandate = useStore((s) => s.mandates.find((m) => m.ownerId === id))
  const rev = useStore((s) => s.reversements.find((r) => r.ownerId === id))
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const tenants = useStore((s) => s.tenants)
  const echeances = useStore((s) => s.echeances)
  const input = useStatementInput()
  const updateOwner = useStore((s) => s.updateOwner)
  if (!owner || !mandate) return <Page>Propriétaire introuvable.</Page>
  const st = ownerStatement(input, owner.id, PERIOD)
  const ol = lots.filter((l) => l.ownerId === owner.id)
  const occ = ol.filter((l) => l.status === 'loue' || l.status === 'preavis').length
  const vacant = ol.length - occ
  const month = monthLabel(PERIOD).split(' ')[0]
  const rate = pct(mandate.rate, mandate.rate % 1 ? 1 : 0)
  const mask = (iban: string) => `${iban.slice(0, 4)} •••• ${iban.replace(/\s/g, '').slice(-4)}`
  const sub = owner.kind === 'societe' ? `${owner.form === 'SAM' ? 'Société anonyme monégasque' : owner.form === 'SARL' ? 'SARL' : 'Société civile'}${owner.representative ? ` · représentée par ${owner.representative}` : ''}` : owner.email
  return (
    <Page>
      <div className="mb-4 flex items-center gap-1 text-[12.5px] text-muted">
        <button onClick={() => nav('/proprietaires')} className="hover:text-ink">
          Propriétaires
        </button>
        <span>›</span>
        <span className="font-semibold text-ink">{owner.name}</span>
      </div>
      <div className="mb-5 flex flex-wrap items-center gap-5 rounded-[28px] border border-white bg-[linear-gradient(120deg,#ffffff_0%,#f3f7ff_45%,#e3ecff_100%)] p-6 shadow-[0_20px_50px_-30px_rgba(10,79,224,0.35)]">
        <Avatar name={owner.name} hue={owner.hue} size={52} square />
        <div className="min-w-0 flex-1">
          <h1 className="text-[28px] leading-tight font-extrabold tracking-[-0.035em]">{owner.name}</h1>
          <div className="text-[13px] text-muted">
            {sub} · mandat {mandate.ref} · {rate} TTC
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {!MVP && <Button onClick={() => nav(`/espace/${owner.id}`)}>Espace propriétaire</Button>}
          <Button variant="brand" onClick={() => nav(`/messages?t=${owner.id}`)}>
            Envoyer un message
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ['Biens loués', `${occ} / ${ol.length}`, vacant ? `${vacant} vacant${vacant > 1 ? 's' : ''}` : 'aucun vacant'],
          [`Encaissé en ${month}`, eur(st.collected), `${st.called ? Math.round((st.collected / st.called) * 100) : 0} % des loyers`],
          ['Honoraires du mandat', eur(st.commission), 'TTC · sur loyers encaissés'],
          ['À reverser', eur(st.net), rev ? revStatusMeta[rev.status].label.toLowerCase() : '—'],
        ].map(([k, v, d]) => (
          <div key={k} className="card p-4">
            <div className="text-[13px] text-muted">{k}</div>
            <div className="num mt-1 text-[22px] font-extrabold tracking-[-0.025em]">{v}</div>
            <div className="text-[12.5px] text-muted">{d}</div>
          </div>
        ))}
      </div>

      <h2 className="mt-8 mb-3 text-[17px] font-bold">Ses biens</h2>
      <div className="card overflow-hidden">
        {ol.map((l) => {
          const b = buildings.find((x) => x.id === l.buildingId)!
          const t = tenants.find((x) => x.id === l.tenantId)
          const e = echeances.find((x) => x.lotId === l.id && x.period === PERIOD)
          const es = e ? statusOf(e) : null
          return (
            <button key={l.id} onClick={() => nav(`/biens/${l.id}`)} className="grid w-full grid-cols-[1fr_auto] items-center gap-4 border-b border-[#f1f3f8] px-6 py-3 text-left last:border-0 hover:bg-frost/40 md:grid-cols-[1.4fr_1.2fr_0.6fr_150px]">
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-semibold">
                  {b.name} · {l.number}
                </span>
                <span className="block text-[12.5px] text-muted">
                  {b.quartier} · {l.type}
                </span>
              </span>
              <span className="hidden truncate text-[14px] text-body md:block">{t ? `${t.firstName} ${t.lastName}` : '—'}</span>
              <span className="num hidden text-right text-[14px] font-bold md:block">{e ? eur(totalOf(e)) : eur(l.rent)}</span>
              <span className="md:justify-self-end">{es ? <Status tone={echeanceStatusMeta[es].tone}>{echeanceStatusMeta[es].label}</Status> : <Status tone={lotStatusMeta[l.status].tone}>{lotStatusMeta[l.status].label}</Status>}</span>
            </button>
          )
        })}
      </div>

      <div className="mt-5 grid items-start gap-5 md:grid-cols-2">
        <ContactsCard
          fields={[
            { key: 'email', label: 'E-mail', value: owner.email, type: 'email' },
            { key: 'phone', label: 'Téléphone', value: owner.phone, type: 'tel' },
            { key: 'address', label: 'Adresse', value: owner.address },
            { key: 'iban', label: 'IBAN', value: owner.iban, display: owner.iban ? mask(owner.iban) : '' },
            { key: 'reversement', label: 'Reversement', value: `le ${mandate.reversementDay} du mois`, readOnly: true },
            { key: 'rythme', label: 'Relevé de gestion', value: mandate.statementRhythm === 'trimestriel' ? 'chaque trimestre' : 'chaque mois', readOnly: true },
          ]}
          onSave={(p) => updateOwner(owner.id, p)}
        />
        <PartyDocuments ownerId={owner.id}>
          <div className="flex justify-between gap-3 py-2">
            <span className="text-muted">Mandat de gestion {mandate.ref}</span>
            <span className="font-semibold">signé le {fmtDate(mandate.signedAt)}</span>
          </div>
          <div className="flex items-center justify-between gap-3 py-2">
            <span className="text-muted">Relevé de gestion de {month}</span>
            <OwnerMonthButton ownerId={owner.id} className="text-[13px] font-semibold text-brand">
              Ouvrir
            </OwnerMonthButton>
          </div>
          <div className="flex items-center justify-between gap-3 py-2">
            <span className="text-muted">Relevé du {quarterOf(LAST_QUARTER_MONTH).label}</span>
            <OwnerQuarterButton ownerId={owner.id} className="text-[13px] font-semibold text-brand">
              Ouvrir
            </OwnerQuarterButton>
          </div>
          <div className="flex items-center justify-between gap-3 py-2">
            <span className="text-muted">Relevé annuel {PERIOD.slice(0, 4)}</span>
            <OwnerYearButton ownerId={owner.id} className="text-[13px] font-semibold text-brand">
              Ouvrir
            </OwnerYearButton>
          </div>
        </PartyDocuments>
      </div>
    </Page>
  )
}
