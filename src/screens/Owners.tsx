import { motion } from 'motion/react'
import { ArrowLeft, ChevronRight, Mail, Phone, Smartphone } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Reversements } from './Finances'
import { PERIOD } from '../data/seed'
import { ownerStatement } from '../lib/finance'
import { eur, fmtDate, monthLabel, pct } from '../lib/format'
import { statusOf, totalOf } from '../lib/finance'
import { LAST_QUARTER_MONTH, OwnerQuarterButton, OwnerYearButton } from '../ui/AccountDocs'
import { quarterOf } from '../lib/annual'
import { useMetrics, useStatementInput } from '../lib/selectors'
import { echeanceStatusMeta, lotStatusMeta, revStatusMeta } from '../lib/status'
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
                <div className="truncate text-[15px] font-semibold">{owner.name}</div>
                <div className="text-[13px] text-muted">{lots.filter((l) => l.ownerId === owner.id).length} biens</div>
              </div>
            </div>
            <div className="mt-6 flex items-end justify-between">
              <div>
                <div className="text-[13px] text-muted">Octobre</div>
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
  const rev = useStore((s) => s.reversements.find((r) => r.ownerId === id))
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const tenants = useStore((s) => s.tenants)
  const echeances = useStore((s) => s.echeances)
  const input = useStatementInput()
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
          <Button onClick={() => nav(`/espace/${owner.id}`)}>Espace propriétaire</Button>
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

      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <section className="card p-5">
          <h2 className="text-[17px] font-bold">Coordonnées</h2>
          <dl className="mt-2 divide-y divide-[#eef1f6] text-[14px]">
            {[
              ['E-mail', owner.email],
              ['Téléphone', owner.phone],
              ['IBAN', mask(owner.iban)],
              ['Reversement', `le ${mandate.reversementDay} du mois`],
              ['Relevé de gestion', mandate.statementRhythm === 'trimestriel' ? 'chaque trimestre' : 'chaque mois'],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 py-2">
                <dt className="text-muted">{k}</dt>
                <dd className="truncate font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="card p-5">
          <h2 className="text-[17px] font-bold">Documents</h2>
          <dl className="mt-2 divide-y divide-[#eef1f6] text-[14px]">
            <div className="flex justify-between gap-3 py-2">
              <dt className="text-muted">Mandat de gestion</dt>
              <dd className="font-semibold">signé le {fmtDate(mandate.signedAt)}</dd>
            </div>
            {mandate.statementRhythm === 'trimestriel' ? (
              <div className="flex items-center justify-between gap-3 py-2">
                <dt className="text-muted">Relevé de gestion du {quarterOf(LAST_QUARTER_MONTH).label}</dt>
                <dd>
                  <OwnerQuarterButton ownerId={owner.id} className="font-semibold text-brand">
                    Ouvrir
                  </OwnerQuarterButton>
                </dd>
              </div>
            ) : (
              <div className="flex justify-between gap-3 py-2">
                <dt className="text-muted">Relevé de gestion de {month}</dt>
                <dd className="font-semibold">{rev && (rev.status === 'vire' || rev.status === 'en_cours') ? 'envoyé' : 'à envoyer'}</dd>
              </div>
            )}
            <div className="flex items-center justify-between gap-3 py-2">
              <dt className="text-muted">Récapitulatif annuel {PERIOD.slice(0, 4)}</dt>
              <dd>
                <OwnerYearButton ownerId={owner.id} className="font-semibold text-brand">
                  Ouvrir
                </OwnerYearButton>
              </dd>
            </div>
          </dl>
        </section>
      </div>

      <div className="mt-5">
        <OwnerVatSummary ownerId={owner.id} />
      </div>
    </Page>
  )
}
