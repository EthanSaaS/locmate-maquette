import { motion } from 'motion/react'
import { ArrowRight, Check, Clock, Download, FileText } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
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

/**
 * Revenus de l'agence : ce que l'agence gagne, ce qu'il lui reste, et ce qu'elle doit faire ce mois-ci.
 * Une lecture de dirigeant (honoraires de gestion + location + forfaits + travaux), avec le détail
 * par mandat, par bail et par collaborateur toujours à portée de clic.
 */
type Tab = 'gestion' | 'location' | 'travaux' | 'equipe' | 'bareme' | 'historique'

export function AgencyIncome() {
  const r = useAgencyRevenue()
  const vat = useVatReturn()
  const s = useStore()
  const nav = useNavigate()
  const m = useMetrics()
  const [tab, setTab] = useState<Tab>('gestion')
  const [invoice, setInvoice] = useState(false)
  const transfers = s.feeTransfers.filter((f) => f.period === PERIOD)
  const pending = transfers.find((f) => f.status === 'transmis')
  const confirmed = transfers.filter((f) => f.status === 'confirme')
  const remaining = r2(r.gestionTTC - transfers.reduce((a, f) => a + f.amount, 0))
  const vatTotal = r2(vat.agency.collected)
  const sources = [
    { k: 'gestion' as Tab, label: 'Gestion locative', sub: `${m.statements.length} mandats · taux de chaque mandat`, v: r.gestionHT, c: 'bg-gradient-to-r from-electric to-brand' },
    { k: 'location' as Tab, label: 'Mises en location', sub: `${r.newLeases.length} nouveaux baux · ${r.scale.locationRate} % du loyer annuel`, v: r.locationHT, c: 'bg-sky' },
    { k: 'location' as Tab, label: 'Rédaction et états des lieux', sub: `${eur(r.scale.forfait)} HT par bail`, v: r.forfaitsHT, c: 'bg-ice' },
    { k: 'travaux' as Tab, label: 'Suivi de travaux', sub: `${r.works.length} chantier${r.works.length > 1 ? 's' : ''} · ${r.scale.worksRate} % au-delà de ${eur(r.scale.worksThreshold)}`, v: r.worksHT, c: 'bg-[#f5a524]' },
  ]
  const steps: { done: boolean; wait?: boolean; title: string; sub: string; action?: ReactNode }[] = [
    { done: false, title: 'Facture d’honoraires de gestion', sub: `HON-2026-10 · ${eur(r.gestionTTC, true)} TTC, prélevés sur le compte mandant`, action: <Button size="sm" icon={<FileText size={14} />} onClick={() => setInvoice(true)}>Voir</Button> },
    {
      done: !pending && remaining <= 0.01,
      wait: !!pending,
      title: 'Transférer les honoraires vers le compte de l’agence',
      sub: pending
        ? `${eur(pending.amount, true)} saisis le ${fmtDayMonth(pending.at)} · confirmation au prochain relevé`
        : remaining > 0.01
          ? `${confirmed.length ? `${eur(confirmed.reduce((a, f) => a + f.amount, 0), true)} déjà confirmés · reste ` : ''}${eur(remaining, true)} à transférer depuis votre banque · LocMate n’exécute aucun virement`
          : `Confirmé par le relevé du ${fmtDayMonth(confirmed[confirmed.length - 1]?.confirmedAt ?? PERIOD)}`,
      action: !pending && remaining > 0.01 && (
        <Button size="sm" variant="brand" icon={<Check size={14} />} onClick={() => (s.transmitFees(PERIOD, remaining), s.toast({ title: 'Transfert noté', description: 'Il sera confirmé automatiquement au prochain relevé importé' }))}>
          J’ai fait le virement
        </Button>
      ),
    },
    { done: false, title: 'Factures de mise en location', sub: `${r.newLeases.length * 2} factures (locataires et bailleurs) · ${eur(r.locationHT + r.forfaitsHT, true)} HT`, action: <Button size="sm" icon={<FileText size={14} />} onClick={() => s.toast({ title: 'Factures préparées', description: `${r.newLeases.length * 2} factures d’honoraires de location · simulation` })}>Préparer</Button> },
    {
      done: !!vat.current && !vat.changed,
      title: 'TVA de l’agence',
      sub: vat.current && !vat.changed ? `Nette ${eur(vat.current.net, true)} · ${vat.current.status === 'declaree' ? 'déclarée' : 'validée'}` : `Nette estimée ${eur(vat.agency.net, true)} · à valider`,
      action: <Button size="sm" onClick={() => nav('/argent?vue=compta&espace=comptes&sous=tva')}>Ouvrir</Button>,
    },
  ]
  const max = Math.max(r.totalHT, 1)
  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
        <div className="luminous rounded-[24px] border border-line p-7">
          <div className="text-[14px] font-medium text-muted">Ce que l’agence a gagné · {monthLabel(PERIOD)}</div>
          <div className="num mt-2 text-[44px] leading-none font-bold tracking-[-0.04em]">{eur(r.totalHT, true)}</div>
          <div className="mt-2 text-[13.5px] text-muted">
            HT · {eur(r.totalHT + vatTotal, true)} TTC, dont <b className="text-ink">{eur(vatTotal, true)} de TVA</b> qui ne vous appartient pas
          </div>

          {/* Cascade : du chiffre d'affaires à la marge */}
          <div className="mt-6 space-y-2.5">
            <Bar label="Revenus HT" v={r.totalHT} max={max} tone="brand" />
            <Bar label="Commissions des collaborateurs" v={-r.commissions} max={max} tone="neutral" />
            {r.agencyCostsHT > 0 && <Bar label="Interventions payées par l’agence (HT)" v={-r.agencyCostsHT} max={max} tone="neutral" />}
            <Bar label="Ce qu’il reste à l’agence" v={r.margin} max={max} tone="ok" strong />
          </div>
          <div className="mt-3 text-[11.5px] text-faint">Avant charges de structure (loyer, salaires fixes…), non suivies dans LocMate.</div>
        </div>

        <div className="card p-6">
          <div className="text-[17px] font-bold">À faire ce mois-ci</div>
          <div className="mt-4 space-y-3">
            {steps.map((x) => (
              <div key={x.title} className="flex items-start gap-3">
                <span className={cn('mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full', x.done ? 'bg-ok-bg text-ok' : x.wait ? 'bg-frost text-brand' : 'bg-mist text-faint')}>{x.done ? <Check size={13} strokeWidth={3} /> : x.wait ? <Clock size={12} /> : <span className="h-1.5 w-1.5 rounded-full bg-faint" />}</span>
                <div className="min-w-0 flex-1">
                  <div className="text-[14px] font-semibold">{x.title}</div>
                  <div className="text-[12.5px] text-muted">{x.sub}</div>
                </div>
                {x.action}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* D'où viennent les revenus */}
      <div className="card p-6">
        <div className="flex h-3 gap-1 overflow-hidden rounded-full">
          {sources.map((p, i) => (
            <motion.div key={p.label} className={cn('h-full first:rounded-l-full last:rounded-r-full', p.c)} initial={{ width: 0 }} animate={{ width: `${(p.v / max) * 100}%` }} transition={{ duration: 0.8, delay: i * 0.06 }} />
          ))}
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {sources.map((p) => (
            <button key={p.label} onClick={() => setTab(p.k)} className={cn('rounded-[18px] border p-4 text-left transition hover:border-line-strong', tab === p.k ? 'border-brand bg-frost/40' : 'border-line')}>
              <div className="flex items-center gap-2 text-[12.5px] text-muted">
                <span className={cn('h-2 w-2 rounded-full', p.c)} /> {p.label}
              </div>
              <div className="num mt-1 text-[19px] font-bold">{eur(p.v, true)}</div>
              <div className="truncate text-[11.5px] text-faint">{p.sub}</div>
            </button>
          ))}
        </div>
      </div>

      <div>
        <Pills
          value={tab}
          onChange={setTab}
          items={[
            { value: 'gestion', label: 'Par mandat' },
            { value: 'location', label: 'Mises en location', count: r.newLeases.length || undefined },
            { value: 'travaux', label: 'Suivi de travaux' },
            { value: 'equipe', label: 'Collaborateurs' },
            { value: 'bareme', label: 'Barème' },
            { value: 'historique', label: '12 mois' },
          ]}
        />
        <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-4">
          {tab === 'gestion' && <ByMandate />}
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

      <InvoiceDialog open={invoice} onClose={() => setInvoice(false)} />
    </div>
  )
}

function Bar({ label, v, max, tone, strong }: { label: string; v: number; max: number; tone: 'brand' | 'neutral' | 'ok'; strong?: boolean }) {
  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-3">
      <div>
        <div className={cn('text-[13px]', strong ? 'font-bold text-ink' : 'text-body')}>{label}</div>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/70">
          <motion.div className={cn('h-full rounded-full', tone === 'brand' ? 'bg-brand' : tone === 'ok' ? 'bg-ok' : 'bg-line-strong')} initial={{ width: 0 }} animate={{ width: `${(Math.abs(v) / max) * 100}%` }} transition={{ duration: 0.7 }} />
        </div>
      </div>
      <span className={cn('num w-32 text-right text-[14.5px]', strong ? 'text-[17px] font-bold text-ok' : 'font-semibold')}>
        {v < 0 ? '− ' : ''}
        {eur(Math.abs(v), true)}
      </span>
    </div>
  )
}

function ByMandate() {
  const m = useMetrics()
  const mandates = useStore((s) => s.mandates)
  const rows = useMemo(() => m.statements.map((x) => ({ ...x, md: mandates.find((d) => d.ownerId === x.owner.id)! })).sort((a, b) => b.st.commission + b.st.fees - (a.st.commission + a.st.fees)), [m.statements, mandates])
  return (
    <div className="card overflow-hidden">
      <div className="hidden grid-cols-[1.6fr_1fr_0.6fr_0.8fr_0.8fr] gap-4 border-b border-line px-6 py-3 text-[12.5px] font-semibold text-faint md:grid">
        <span>Propriétaire · mandat</span>
        <span className="text-right">Loyers encaissés (assiette)</span>
        <span className="text-right">Taux</span>
        <span className="text-right">HT</span>
        <span className="text-right">TTC</span>
      </div>
      {rows.map(({ owner, st, md }) => (
        <div key={owner.id} className="grid grid-cols-[1fr_auto] items-center gap-4 border-b border-line px-6 py-3 last:border-0 md:grid-cols-[1.6fr_1fr_0.6fr_0.8fr_0.8fr]">
          <span className="flex min-w-0 items-center gap-3">
            <Avatar name={owner.name} hue={owner.hue} size={30} square={owner.kind === 'societe'} />
            <span className="min-w-0">
              <span className="block truncate text-[14px] font-semibold">{owner.name}</span>
              <span className="block truncate text-[11.5px] text-faint">
                {md.ref} · {baseLabels[md.base].toLowerCase()}
                {md.cap ? ` · plafond ${eur(md.cap)}` : ''}
                {md.fees.length ? ` · ${md.fees.map((f) => f.label.toLowerCase()).join(', ')}` : ''}
              </span>
            </span>
          </span>
          <span className="num hidden text-right text-[13.5px] text-muted md:block">{eur(md.base === 'cc_encaisse' ? st.collected : st.rentCollected)}</span>
          <span className="num hidden text-right text-[13.5px] md:block">{pct(md.rate, md.rate % 1 ? 1 : 0)}</span>
          <span className="num hidden text-right text-[13.5px] text-muted md:block">{eur(r2((st.commission + st.fees) / (1 + md.vat / 100)), true)}</span>
          <span className="num text-right text-[14px] font-semibold">{eur(st.commission + st.fees, true)}</span>
        </div>
      ))}
      <div className="border-t border-line px-6 py-3 text-[12px] text-faint">Calculés sur les loyers réellement encaissés, selon le taux, l’assiette, les plafonds et les frais de chaque mandat. Détail ligne à ligne dans Relevés propriétaires.</div>
    </div>
  )
}

type Rev = ReturnType<typeof useAgencyRevenue>
function Leases({ r }: { r: Rev }) {
  return (
    <div className="card overflow-hidden">
      <div className="hidden grid-cols-[1.5fr_1fr_0.8fr_0.8fr_0.8fr] gap-4 border-b border-line px-6 py-3 text-[12.5px] font-semibold text-faint md:grid">
        <span>Bien · locataire</span>
        <span className="text-right">Honoraires HT</span>
        <span className="text-right">Part locataire</span>
        <span className="text-right">Part bailleur</span>
        <span className="text-right">Forfait</span>
      </div>
      {r.newLeases.length === 0 && <div className="px-6 py-5 text-[13.5px] text-muted">Aucune mise en location ce mois-ci.</div>}
      {r.newLeases.map((x) => (
        <div key={x.l.id} className="grid grid-cols-[1fr_auto] items-center gap-4 border-b border-line px-6 py-3 last:border-0 md:grid-cols-[1.5fr_1fr_0.8fr_0.8fr_0.8fr]">
          <span>
            <span className="block text-[14px] font-semibold">{x.place}</span>
            <span className="block text-[12px] text-muted">
              {x.tenant} · {eur(x.l.rent)} / mois · entrée le {fmtDate(x.l.start)}
            </span>
          </span>
          <span className="num text-right text-[14.5px] font-bold">{eur(x.fee)}</span>
          <span className="num hidden text-right text-[13.5px] text-muted md:block">{eur(x.tenantPart)}</span>
          <span className="num hidden text-right text-[13.5px] text-muted md:block">{eur(x.ownerPart)}</span>
          <span className="num hidden text-right text-[13.5px] text-muted md:block">{eur(x.forfait)}</span>
        </div>
      ))}
    </div>
  )
}
function Works({ r }: { r: Rev }) {
  return (
    <div className="card p-6">
      {r.works.length === 0 && <div className="text-[13.5px] text-muted">Aucun chantier au-dessus du seuil de {eur(r.scale.worksThreshold)}.</div>}
      {r.works.map((w) => (
        <div key={w.t.id} className="flex items-center justify-between gap-4 border-b border-line py-3 text-[14px] last:border-0">
          <span>
            <span className="block font-semibold">{w.t.title}</span>
            <span className="block text-[12.5px] text-muted">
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
            <span className="block text-[12.5px] text-muted">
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
        <div className="rounded-[18px] bg-white p-9 text-[13px] text-body shadow-[0_20px_60px_-30px_rgba(10,79,224,0.4)] ring-1 ring-line">
          <div className="-mx-9 -mt-9 mb-8 h-1 rounded-t-[18px] bg-gradient-to-r from-electric to-sky" />
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2.5">
              <Symbol size={30} />
              <div className="text-[11px] leading-tight">
                <div className="font-semibold text-ink">{AGENCY.legal}</div>
                {AGENCY.address}
              </div>
            </div>
            <div className="text-right text-[11px] text-muted">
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
