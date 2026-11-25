import { motion } from 'motion/react'
import { ArrowRight, Check, Clock, Download, FileText } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { feesHistory } from '../data/extra'
import { AGENCY, PERIOD } from '../data/seed'
import { baseLabels, r2 } from '../lib/finance'
import { eur, fmtDate, fmtDayMonth, monthLabel, pct } from '../lib/format'
import { useMetrics } from '../lib/selectors'
import { useVatReturn } from '../lib/vatReturn'
import { useStore } from '../store/store'
import { Bars } from '../ui/charts'
import { Avatar, Button, Dialog, Pills, Status, Symbol, cn } from '../ui/kit'
import { useAgencyRevenue } from './Agence'
import { VatAgency, VatOwners } from './VatCenter'

/**
 * Revenus de l'agence : ce que l'agence gagne, ce qu'il lui reste, et ce qu'elle doit faire ce mois-ci.
 * Une lecture de dirigeant (honoraires de gestion + location + forfaits + travaux), avec le détail
 * par mandat, par bail et par collaborateur toujours à portée de clic.
 */
type Tab = 'gestion' | 'location' | 'travaux' | 'equipe' | 'bareme' | 'historique'

export function AgencyIncome() {
  const r = useAgencyRevenue()
  const vat = useVatReturn()
  const vatOn = useStore((x) => x.features.tva)
  const s = useStore()
  const m = useMetrics()
  const [tab, setTab] = useState<Tab>('location')
  const [invoice, setInvoice] = useState(false)
  const transfers = s.feeTransfers.filter((f) => f.period === PERIOD)
  const pending = transfers.find((f) => f.status === 'transmis')
  const confirmed = transfers.filter((f) => f.status === 'confirme')
  const remaining = r2(r.gestionTTC - transfers.reduce((a, f) => a + f.amount, 0))
  const vatTotal = r2(vat.agency.collected)
  const sources = [
    { k: 'gestion' as Tab, label: 'Gestion locative', sub: `${m.statements.length} mandats · taux de chaque mandat`, v: r.gestionHT, c: 'bg-gradient-to-r from-electric to-brand' },
    // Tout ce que l'agence facture autour d'un bail : honoraires de location, rédaction, états des lieux, timbres…
    { k: 'location' as Tab, label: 'Location et frais de bail', sub: `${r.newLeases.length} ${r.newLeases.length > 1 ? 'baux' : 'bail'} · honoraires, rédaction, états des lieux, timbres`, v: r2(r.locationHT + r.forfaitsHT), c: 'bg-sky' },
    { k: 'travaux' as Tab, label: 'Suivi de travaux', sub: `${r.works.length} chantier${r.works.length > 1 ? 's' : ''} · ${r.scale.worksRate} % au-delà de ${eur(r.scale.worksThreshold)}`, v: r.worksHT, c: 'bg-[#f5a524]' },
  ]
  const max = Math.max(r.totalHT, 1)
  return (
    <div className="space-y-5">
      {/* 1. Honoraires de gestion du mois : la liste par propriétaire = la facture = le virement à faire */}
      <GestionFees onInvoice={() => setInvoice(true)} transfers={{ pending, confirmed, remaining }} onTransfer={() => (s.transmitFees(PERIOD, remaining), s.toast({ title: 'Transfert noté', description: 'Il sera confirmé automatiquement au prochain relevé importé' }))} />

      {/* 2. TVA de l'agence : uniquement sur ses honoraires, validée et déclarée ici */}
      <VatAgency />

      {/* 3. Ce que l'agence a gagné */}
      <div className="grid items-start gap-5 pt-2 lg:grid-cols-[1.15fr_1fr]">
        <div className="luminous rounded-[28px] border border-white p-6 shadow-[0_20px_50px_-30px_rgba(10,79,224,0.35)]">
          <div className="text-[13px] text-muted">Ce que l’agence a gagné · {monthLabel(PERIOD)}</div>
          <div className="num mt-2 text-[36px] leading-none font-extrabold tracking-[-0.04em]">{eur(r.totalHT, true)}</div>
          <div className="mt-2 text-[13px] text-muted">
            HT · {eur(r.totalHT + vatTotal, true)} TTC, dont <b className="text-ink">{eur(vatTotal, true)} de TVA</b> qui ne vous appartient pas
          </div>
          <div className="mt-5 space-y-3">
            <Bar label="Revenus HT" v={r.totalHT} max={max} tone="brand" />
            <Bar label="Commissions des collaborateurs" v={-r.commissions} max={max} tone="neutral" />
            {r.agencyCostsHT > 0 && <Bar label="Interventions payées par l’agence (HT)" v={-r.agencyCostsHT} max={max} tone="neutral" />}
            <Bar label="Ce qu’il reste à l’agence" v={r.margin} max={max} tone="ok" strong />
          </div>
          <div className="mt-4 text-[12px] text-[#6b7487]">Avant charges de structure (loyer, salaires fixes…), non suivies dans LocMate.</div>
        </div>
        <div className="grid gap-3">
          {sources.map((p) => (
            <button key={p.label} onClick={() => p.k !== 'gestion' && setTab(p.k)} className={cn('card p-5 text-left transition', p.k !== 'gestion' && 'hover:shadow-[var(--shadow-lift)]', tab === p.k && p.k !== 'gestion' && 'ring-1 ring-brand')}>
              <div className="flex items-center gap-2 text-[13px] text-muted">
                <span className={cn('h-2 w-2 rounded-full', p.c)} /> {p.label}
              </div>
              <div className="num mt-1 text-[22px] font-extrabold tracking-[-0.025em]">{eur(p.v, true)}</div>
              <div className="truncate text-[12.5px] text-muted">{p.sub}</div>
            </button>
          ))}
        </div>
      </div>

      <div>
        <Pills
          value={tab}
          onChange={setTab}
          items={[
            { value: 'location', label: 'Location et frais de bail', count: r.newLeases.length || undefined },
            { value: 'travaux', label: 'Suivi de travaux' },
            { value: 'equipe', label: 'Collaborateurs' },
            { value: 'bareme', label: 'Barème' },
            { value: 'historique', label: '12 mois' },
          ]}
        />
        <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-4">
          {tab === 'location' && <Leases r={r} />}
          {tab === 'travaux' && <Works r={r} />}
          {tab === 'equipe' && <Team r={r} />}
          {tab === 'bareme' && <Scale />}
          {tab === 'historique' && (
            <div className="card p-6">
              <div className="text-[15px] font-bold">Honoraires de gestion · 12 derniers mois (TTC)</div>
              <div className="mt-5">
                <Bars data={[...feesHistory.map((f) => ({ label: f.m, value: f.v })), { label: 'oct.', value: r.gestionTTC }]} height={160} format={(n) => eur(n)} />
              </div>
            </div>
          )}
        </motion.div>
      </div>

      {vatOn && (
        <div className="pt-2">
          <VatOwners />
        </div>
      )}
      <InvoiceDialog open={invoice} onClose={() => setInvoice(false)} />
    </div>
  )
}

function Bar({ label, v, max, tone, strong }: { label: string; v: number; max: number; tone: 'brand' | 'neutral' | 'ok'; strong?: boolean }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className={cn('text-[14px]', strong ? 'font-bold text-ink' : 'text-body')}>{label}</span>
        <span className={cn('num text-[14px]', strong ? 'text-[17px] font-extrabold text-[#0f7a4a]' : 'font-semibold')}>
          {v < 0 ? '−' : ''}
          {eur(Math.abs(v), true)}
        </span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/70">
        <motion.div className={cn('h-full rounded-full', tone === 'brand' ? 'bg-brand' : tone === 'ok' ? 'bg-[#0f7a4a]' : 'bg-[#a3acbd]')} initial={{ width: 0 }} animate={{ width: `${(Math.abs(v) / max) * 100}%` }} transition={{ duration: 0.7 }} />
      </div>
    </div>
  )
}

type FeeTransfers = { pending?: { amount: number; at: string }; confirmed: { amount: number; confirmedAt?: string }[]; remaining: number }

/**
 * Honoraires de gestion du mois : une ligne par propriétaire (c'est le détail de la facture HON),
 * puis le virement compte de gestion → compte de l'agence, saisi par l'agence et confirmé par le relevé.
 * Un loyer d'un mois précédent reçu ce mois-ci porte ses honoraires ce mois-ci (mentionné sous le propriétaire).
 */
function GestionFees({ onInvoice, onTransfer, transfers }: { onInvoice: () => void; onTransfer: () => void; transfers: FeeTransfers }) {
  const m = useMetrics()
  const r = useAgencyRevenue()
  const mandates = useStore((s) => s.mandates)
  const bankLines = useStore((s) => s.bankLines)
  const echeances = useStore((s) => s.echeances)
  const rows = useMemo(() => m.statements.filter((x) => x.st.commission + x.st.fees > 0.004).map((x) => ({ ...x, md: mandates.find((d) => d.ownerId === x.owner.id)! })).sort((a, b) => b.st.commission + b.st.fees - (a.st.commission + a.st.fees)), [m.statements, mandates])
  // Loyers d'un mois précédent identifiés sur le relevé importé, par propriétaire
  const lateOf = (ownerId: string) =>
    m.statements
      .find((x) => x.owner.id === ownerId)!
      .st.lines.flatMap((l) => l.late.map((x) => ({ ...x, lotId: l.lot.id })))
      .filter((x) => echeances.some((e) => e.lotId === x.lotId && e.period === x.period && e.payments.some((p) => p.date === x.date && p.bankLineId && bankLines.some((b) => b.id === p.bankLineId && b.status === 'identifie'))))
  const ht = r.gestionHT
  const ttc = r.gestionTTC
  const { pending, confirmed, remaining } = transfers
  const done = !pending && remaining <= 0.01
  const short = (p: string) => monthLabel(p).split(' ')[0].toLowerCase()
  return (
    <section className="card overflow-hidden" data-testid="gestion-fees">
      <div className="flex flex-wrap items-start justify-between gap-4 px-6 pt-5 pb-4">
        <div>
          <h2 className="text-[17px] font-bold">Honoraires de gestion · {monthLabel(PERIOD)}</h2>
          <div className="mt-0.5 text-[13px] text-muted">Facture HON-2026-10 · taux de chaque mandat sur les loyers encaissés ce mois-ci · prélevés sur le compte de gestion</div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" icon={<FileText size={14} />} onClick={onInvoice}>
            Facture
          </Button>
          {done ? (
            <Status tone="ok">Virement confirmé par le relevé du {fmtDayMonth(confirmed[confirmed.length - 1]?.confirmedAt ?? PERIOD)}</Status>
          ) : pending ? (
            <Status tone="brand">{eur(pending.amount, true)} saisis le {fmtDayMonth(pending.at)} · confirmation au prochain relevé</Status>
          ) : (
            <Button size="sm" variant="brand" onClick={onTransfer} data-testid="fees-transfer">
              J’ai fait le virement · {eur(remaining, true)}
            </Button>
          )}
        </div>
      </div>
      <div className="hidden grid-cols-[1.8fr_1fr_0.5fr_0.8fr_0.7fr_0.8fr] gap-4 border-y border-line bg-mist/60 px-6 py-2.5 text-[12px] font-semibold text-muted md:grid">
        <span>Propriétaire · mandat</span>
        <span className="text-right">Loyers encaissés</span>
        <span className="text-right">Taux</span>
        <span className="text-right">HT</span>
        <span className="text-right">TVA</span>
        <span className="text-right">TTC</span>
      </div>
      {rows.map(({ owner, st, md }) => {
        const tt = r2(st.commission + st.fees)
        const h = r2(tt / (1 + md.vat / 100))
        const late = lateOf(owner.id)
        return (
          <div key={owner.id} className="grid grid-cols-[1fr_auto] items-center gap-4 border-b border-line px-6 py-3 md:grid-cols-[1.8fr_1fr_0.5fr_0.8fr_0.7fr_0.8fr]">
            <span className="min-w-0">
              <span className="block truncate text-[14px] font-semibold">{owner.name}</span>
              <span className="block truncate text-[12px] text-muted">
                {md.ref} · {baseLabels[md.base].toLowerCase()}
              </span>
              {late.map((x) => (
                <span key={`${x.lotId}-${x.period}-${x.date}`} className="block text-[12px] font-semibold text-[#9a5a00]" data-testid="fees-late">
                  dont loyer {/^[aeiouyàâéèêh]/i.test(short(x.period)) ? `d’${short(x.period)}` : `de ${short(x.period)}`} reçu le {fmtDayMonth(x.date)} ({eur(x.amount)})
                </span>
              ))}
            </span>
            <span className="num hidden text-right text-[14px] text-muted md:block">{eur(md.base === 'cc_encaisse' ? st.collected : st.rentCollected)}</span>
            <span className="num hidden text-right text-[14px] md:block">{pct(md.rate, md.rate % 1 ? 1 : 0)}</span>
            <span className="num hidden text-right text-[14px] text-muted md:block">{eur(h, true)}</span>
            <span className="num hidden text-right text-[14px] text-muted md:block">{eur(r2(tt - h), true)}</span>
            <span className="num text-right text-[14px] font-semibold">{eur(tt, true)}</span>
          </div>
        )
      })}
      <div className="grid grid-cols-[1fr_auto] items-center gap-4 bg-mist/60 px-6 py-3 text-[14px] font-bold md:grid-cols-[1.8fr_1fr_0.5fr_0.8fr_0.7fr_0.8fr]">
        <span>
          Total · {rows.length} propriétaire{rows.length > 1 ? 's' : ''}
        </span>
        <span className="hidden md:block" />
        <span className="hidden md:block" />
        <span className="num hidden text-right md:block">{eur(ht, true)}</span>
        <span className="num hidden text-right md:block">{eur(r2(ttc - ht), true)}</span>
        <span className="num text-right">{eur(ttc, true)}</span>
      </div>
      <div className="px-6 py-3 text-[12px] text-faint">Le virement se fait depuis votre banque : LocMate n’exécute aucun virement. Il est confirmé au prochain relevé importé, et la facture est alors passée en comptabilité agence.</div>
    </section>
  )
}

type Rev = ReturnType<typeof useAgencyRevenue>
function Leases({ r }: { r: Rev }) {
  const toast = useStore((s) => s.toast)
  return (
    <div className="card overflow-hidden">
      {r.newLeases.length > 0 && (
        <div className="flex items-center justify-between gap-3 border-b border-line px-6 py-3">
          <span className="text-[13px] text-muted">
            {r.newLeases.length * 2} factures à préparer (locataires et bailleurs) · {eur(r.locationHT + r.forfaitsHT, true)} HT
          </span>
          <Button size="sm" onClick={() => toast({ title: 'Factures préparées', description: `${r.newLeases.length * 2} factures de location et frais de bail · simulation` })}>
            Préparer les factures
          </Button>
        </div>
      )}
      <div className="hidden grid-cols-[1.5fr_1fr_0.8fr_0.8fr_0.8fr] gap-4 border-b border-line px-6 py-3 text-[13px] font-semibold text-faint md:grid">
        <span>Bien · locataire</span>
        <span className="text-right">Honoraires HT</span>
        <span className="text-right">Part locataire</span>
        <span className="text-right">Part bailleur</span>
        <span className="text-right">Frais de bail</span>
      </div>
      {r.newLeases.length === 0 && <div className="px-6 py-5 text-[14px] text-muted">Aucun nouveau bail ce mois-ci.</div>}
      {r.newLeases.map((x) => (
        <div key={x.l.id} className="grid grid-cols-[1fr_auto] items-center gap-4 border-b border-line px-6 py-3 last:border-0 md:grid-cols-[1.5fr_1fr_0.8fr_0.8fr_0.8fr]">
          <span>
            <span className="block text-[14px] font-semibold">{x.place}</span>
            <span className="block text-[12px] text-muted">
              {x.tenant} · {eur(x.l.rent)} / mois · entrée le {fmtDate(x.l.start)}
            </span>
          </span>
          <span className="num text-right text-[15px] font-bold">{eur(x.fee)}</span>
          <span className="num hidden text-right text-[14px] text-muted md:block">{eur(x.tenantPart)}</span>
          <span className="num hidden text-right text-[14px] text-muted md:block">{eur(x.ownerPart)}</span>
          <span className="num hidden text-right text-[14px] text-muted md:block">{eur(x.forfait)}</span>
        </div>
      ))}
    </div>
  )
}
function Works({ r }: { r: Rev }) {
  return (
    <div className="card p-6">
      {r.works.length === 0 && <div className="text-[14px] text-muted">Aucun chantier au-dessus du seuil de {eur(r.scale.worksThreshold)}.</div>}
      {r.works.map((w) => (
        <div key={w.t.id} className="flex items-center justify-between gap-4 border-b border-line py-3 text-[14px] last:border-0">
          <span>
            <span className="block font-semibold">{w.t.title}</span>
            <span className="block text-[13px] text-muted">
              {w.place} · travaux {eur(w.amount)} × {r.scale.worksRate} %
            </span>
          </span>
          <span className="num font-bold">{eur(w.fee)}</span>
        </div>
      ))}
    </div>
  )
}
function Team({ r }: { r: Rev }) {
  return (
    <div className="card p-6">
      {r.team.map((p) => (
        <div key={p.name} className="flex items-center gap-3 border-b border-line py-3 last:border-0">
          <Avatar name={p.name} hue={p.hue} size={38} />
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-semibold">{p.name}</span>
            <span className="block text-[13px] text-muted">
              {p.role} · {p.rate} % {p.label} ({eur(p.base)} HT)
            </span>
          </span>
          <span className="num text-[15px] font-bold">{eur(p.amount, true)}</span>
        </div>
      ))}
      <div className="mt-3">
        <Status tone="neutral">Calcul indicatif, à intégrer à la paie</Status>
      </div>
    </div>
  )
}
function Scale() {
  const sc = useStore((s) => s.agencyScale)
  const set = useStore((s) => s.setAgencyScale)
  const rows: [keyof typeof sc, string, string][] = [
    ['locationRate', 'Honoraires de location', '% du loyer annuel HT'],
    ['tenantShare', 'Part payée par le locataire', '%'],
    ['forfait', 'Rédaction du bail et état des lieux', '€ HT / bail'],
    ['worksRate', 'Suivi de travaux', '% HT du montant'],
    ['worksThreshold', 'Seuil de facturation des travaux', '€'],
    ['negotiatorRate', 'Commission du négociateur', '% des honoraires de location'],
    ['technicalRate', 'Commission du gestionnaire technique', '% du suivi de travaux'],
  ]
  return (
    <div className="card p-6">
      <div className="space-y-3">
        {rows.map(([k, l, suf]) => (
          <div key={k} className="flex items-center justify-between gap-3">
            <span className="text-[14px] text-body">{l}</span>
            <span className="flex items-center gap-2">
              <input type="number" value={sc[k]} onChange={(e) => set({ [k]: +e.target.value })} className="num h-9 w-24 rounded-xl border border-line-strong bg-white px-2.5 text-right text-[14px] font-semibold outline-none focus:border-brand" />
              <span className="w-44 text-[12px] text-muted">{suf}</span>
            </span>
          </div>
        ))}
      </div>
      <p className="mt-4 text-[12px] text-faint">Barème d’exemple, appliqué partout (revenus, TVA, commissions). Les honoraires de gestion suivent le taux de chaque mandat. À adapter à la politique de l’agence et à la réglementation.</p>
    </div>
  )
}

function InvoiceDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const m = useMetrics()
  const r = useAgencyRevenue()
  const toast = useStore((s) => s.toast)
  const rows = [...m.statements].sort((a, b) => b.st.commission - a.st.commission)
  const ht = r.gestionHT
  const ttc = r.gestionTTC
  return (
    <Dialog open={open} onClose={onClose} width={640}>
      <div className="-m-8 bg-mist p-8">
        <div className="rounded-2xl bg-white p-9 text-[13px] text-body shadow-[0_20px_60px_-30px_rgba(10,79,224,0.4)] ring-1 ring-line">
          <div className="-mx-9 -mt-9 mb-8 h-1 rounded-t-[18px] bg-gradient-to-r from-electric to-sky" />
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2.5">
              <Symbol size={30} />
              <div className="text-[12px] leading-tight">
                <div className="font-semibold text-ink">{AGENCY.legal}</div>
                {AGENCY.address}
              </div>
            </div>
            <div className="text-right text-[12px] text-muted">
              Facture HON-2026-10
              <br />
              Émise le {fmtDate('2026-10-20', 'long')}
            </div>
          </div>
          <h2 className="mt-8 text-[22px] font-bold tracking-[-0.02em] text-ink">Honoraires de gestion · {monthLabel(PERIOD)}</h2>
          <p className="mt-1 text-[12px] text-muted">Prélevés sur le compte mandant, conformément aux mandats de gestion.</p>
          <div className="mt-6 divide-y divide-line">
            {rows.slice(0, 6).map(({ owner, st }) => (
              <div key={owner.id} className="flex justify-between py-2">
                <span>{owner.name}</span>
                <span className="num">{eur(r2((st.commission + st.fees) / 1.2), true)}</span>
              </div>
            ))}
            <div className="flex justify-between py-2 text-muted">
              <span>{rows.length - 6} autres mandats</span>
              <span className="num">{eur(r2(rows.slice(6).reduce((a, x) => a + x.st.commission + x.st.fees, 0) / 1.2), true)}</span>
            </div>
          </div>
          <div className="mt-4 ml-auto w-64 space-y-1.5">
            <div className="flex justify-between">
              <span className="text-muted">Total HT</span>
              <span className="num">{eur(ht, true)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">TVA 20 %</span>
              <span className="num">{eur(r2(ttc - ht), true)}</span>
            </div>
            <div className="flex justify-between border-t border-ink pt-2 text-[15px] font-bold text-ink">
              <span>Total TTC</span>
              <span className="num">{eur(ttc, true)}</span>
            </div>
          </div>
          <p className="mt-8 text-center text-[10.5px] text-faint">Document de démonstration · données fictives · taux de TVA à valider</p>
        </div>
        <div className="mt-5 flex justify-end gap-3">
          <Button onClick={() => toast({ title: 'Facture téléchargée', description: 'HON-2026-10.pdf · simulation' })} icon={<Download size={16} />}>
            PDF
          </Button>
          <Button variant="brand" onClick={onClose} icon={<ArrowRight size={16} />}>
            Fermer
          </Button>
        </div>
      </div>
    </Dialog>
  )
}
