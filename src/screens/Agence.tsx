import { motion } from 'motion/react'
import { FileText } from 'lucide-react'
import { useMemo, useState } from 'react'
import { r2 } from '../lib/finance'
import { eur, fmtDate } from '../lib/format'
import { useMetrics } from '../lib/selectors'
import { useStore } from '../store/store'
import { Avatar, Button, Status, cn } from '../ui/kit'

/** Barème d'exemple, entièrement paramétrable par l'agence. */
export const DEFAULT_SCALE = {
  locationRate: 10, // % du loyer annuel hors charges, HT
  tenantShare: 50, // % des honoraires de location payés par le locataire
  forfait: 450, // rédaction du bail + état des lieux, HT, par nouveau bail
  worksRate: 3, // % HT du montant des travaux suivis
  worksThreshold: 1500, // seuil de travaux à partir duquel on facture le suivi
  negotiatorRate: 30, // % des honoraires de location HT reversés au négociateur
  technicalRate: 10, // % des honoraires de travaux reversés au gestionnaire technique
}

export function useAgencyRevenue(scale = DEFAULT_SCALE) {
  const m = useMetrics()
  const leases = useStore((s) => s.leases)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const tenants = useStore((s) => s.tenants)
  const tickets = useStore((s) => s.tickets)
  const expenses = useStore((s) => s.expenses)
  return useMemo(() => {
    const vat = 1.2
    const gestionHT = r2(m.statements.reduce((a, s) => a + s.st.commission + s.st.fees, 0) / vat)
    const newLeases = leases.filter((l) => l.status === 'brouillon' || l.status === 'signature').map((l) => {
      const lot = lots.find((x) => x.id === l.lotId)!
      const b = buildings.find((x) => x.id === lot.buildingId)!
      const t = tenants.find((x) => x.id === l.tenantId)!
      const fee = r2((l.rent * 12 * scale.locationRate) / 100)
      return { l, place: `${b.name} · ${lot.number}`, tenant: `${t.firstName} ${t.lastName}`, fee, tenantPart: r2((fee * scale.tenantShare) / 100), ownerPart: r2((fee * (100 - scale.tenantShare)) / 100), forfait: scale.forfait }
    })
    const locationHT = r2(newLeases.reduce((a, x) => a + x.fee, 0))
    const forfaitsHT = r2(newLeases.length * scale.forfait)
    const works = tickets
      .map((t) => ({ t, amount: t.cost ?? t.quotes?.[t.chosen ?? 0]?.amount ?? 0 }))
      .filter((x) => x.amount >= scale.worksThreshold)
      .map((x) => {
        const lot = lots.find((l) => l.id === x.t.lotId)!
        const b = buildings.find((bb) => bb.id === lot.buildingId)!
        return { ...x, place: `${b.name} · ${lot.number}`, fee: r2((x.amount * scale.worksRate) / 100) }
      })
    const worksHT = r2(works.reduce((a, w) => a + w.fee, 0))
    const totalHT = r2(gestionHT + locationHT + forfaitsHT + worksHT)
    const team = [
      { name: 'Hugo Fabre', role: 'Négociateur · gestionnaire', hue: 28, base: locationHT, rate: scale.negotiatorRate, label: 'des honoraires de location' },
      { name: 'Marco Aliprandi', role: 'Gestionnaire technique', hue: 140, base: worksHT, rate: scale.technicalRate, label: 'des honoraires de suivi de travaux' },
    ].map((p) => ({ ...p, amount: r2((p.base * p.rate) / 100) }))
    const agencyCosts = r2(expenses.filter((x) => x.nature === 'agence').reduce((a, x) => a + x.amount, 0))
    return { gestionHT, newLeases, locationHT, forfaitsHT, works, worksHT, totalHT, vat: r2(totalHT * 0.2), team, agencyCosts, net: r2(totalHT - team.reduce((a, p) => a + p.amount, 0) - agencyCosts) }
  }, [m.statements, leases, lots, buildings, tenants, tickets, scale, expenses])
}

export function AgencyRevenue() {
  const [scale, setScale] = useState(DEFAULT_SCALE)
  const r = useAgencyRevenue(scale)
  const toast = useStore((s) => s.toast)
  const parts = [
    { label: 'Gestion locative', v: r.gestionHT, c: 'bg-gradient-to-r from-electric to-brand' },
    { label: 'Mises en location', v: r.locationHT, c: 'bg-sky' },
    { label: 'Rédaction et états des lieux', v: r.forfaitsHT, c: 'bg-ice' },
    { label: 'Suivi de travaux', v: r.worksHT, c: 'bg-[#f5a524]' },
  ]
  const set = (k: keyof typeof DEFAULT_SCALE, v: number) => setScale({ ...scale, [k]: v })
  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
        <div className="luminous rounded-[24px] border border-line p-7">
          <div className="text-[14px] font-medium text-muted">Revenus de l’agence · octobre 2026</div>
          <div className="num mt-2 text-[42px] font-bold tracking-[-0.04em]">{eur(r.totalHT, true)}</div>
          <div className="num text-[14px] text-muted">
            HT · {eur(r.totalHT + r.vat, true)} TTC · {eur(r.net, true)} après commissions des collaborateurs{r.agencyCosts ? ` et ${eur(r.agencyCosts, true)} d’interventions prises en charge par l’agence` : ''}
          </div>
          <div className="mt-6 flex h-3 gap-1 overflow-hidden rounded-full">
            {parts.map((p, i) => (
              <motion.div key={p.label} className={cn('h-full first:rounded-l-full last:rounded-r-full', p.c)} initial={{ width: 0 }} animate={{ width: `${(p.v / r.totalHT) * 100}%` }} transition={{ duration: 0.9, delay: i * 0.08 }} />
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-[13.5px]">
            {parts.map((p) => (
              <div key={p.label} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-muted">
                  <span className={cn('h-2 w-2 rounded-full', p.c)} />
                  {p.label}
                </span>
                <span className="num font-semibold">{eur(p.v)}</span>
              </div>
            ))}
          </div>
          <Button className="mt-6" variant="brand" icon={<FileText size={16} />} onClick={() => toast({ title: 'Factures préparées', description: `${r.newLeases.length * 2} factures d’honoraires de location (locataires et bailleurs) · simulation` })}>
            Préparer les factures
          </Button>
        </div>

        <div className="card p-6">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[17px] font-bold">Barème de l’agence</h2>
            <span className="text-[12px] text-faint">Exemple modifiable</span>
          </div>
          <div className="mt-4 space-y-3">
            <Rule label="Honoraires de location" suffix="% du loyer annuel HT" v={scale.locationRate} onChange={(v) => set('locationRate', v)} />
            <Rule label="Part payée par le locataire" suffix="%" v={scale.tenantShare} onChange={(v) => set('tenantShare', v)} />
            <Rule label="Rédaction du bail et état des lieux" suffix="€ HT / bail" v={scale.forfait} onChange={(v) => set('forfait', v)} />
            <Rule label="Suivi de travaux" suffix={`% au-delà de ${eur(scale.worksThreshold)}`} v={scale.worksRate} onChange={(v) => set('worksRate', v)} />
            <Rule label="Commission du négociateur" suffix="% des honoraires de location" v={scale.negotiatorRate} onChange={(v) => set('negotiatorRate', v)} />
          </div>
          <p className="mt-4 text-[12px] text-faint">Les honoraires de gestion suivent le taux de chaque mandat (vue Honoraires). Barème d’exemple, à adapter à la politique de l’agence et à la réglementation.</p>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="flex items-baseline justify-between px-6 pt-5 pb-3">
          <h2 className="text-[17px] font-bold">Mises en location du mois</h2>
          <span className="text-[13px] text-muted">{r.newLeases.length} nouveaux baux</span>
        </div>
        <div className="hidden grid-cols-[1.5fr_1fr_0.8fr_0.8fr_0.8fr] gap-4 border-y border-line px-6 py-3 text-[12.5px] font-semibold text-faint md:grid">
          <span>Bien · locataire</span>
          <span className="text-right">Honoraires HT</span>
          <span className="text-right">Part locataire</span>
          <span className="text-right">Part bailleur</span>
          <span className="text-right">Forfait</span>
        </div>
        {r.newLeases.map((x) => (
          <div key={x.l.id} className="grid grid-cols-[1fr_auto] items-center gap-4 border-b border-line px-6 py-3.5 last:border-0 md:grid-cols-[1.5fr_1fr_0.8fr_0.8fr_0.8fr]">
            <span>
              <span className="block text-[14.5px] font-semibold">{x.place}</span>
              <span className="block text-[12.5px] text-muted">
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

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="card p-6">
          <h2 className="text-[17px] font-bold">Suivi de travaux facturable</h2>
          <div className="mt-4 space-y-3">
            {r.works.map((w) => (
              <div key={w.t.id} className="flex items-center justify-between gap-4 border-b border-line pb-3 text-[14px] last:border-0">
                <span>
                  <span className="block font-semibold">{w.t.title}</span>
                  <span className="block text-[12.5px] text-muted">
                    {w.place} · travaux {eur(w.amount)}
                  </span>
                </span>
                <span className="num font-bold">{eur(w.fee)}</span>
              </div>
            ))}
            {r.works.length === 0 && <div className="text-[13.5px] text-muted">Aucun chantier au-dessus du seuil.</div>}
          </div>
        </div>
        <div className="card p-6">
          <h2 className="text-[17px] font-bold">Commissions des collaborateurs</h2>
          <div className="mt-4 space-y-3">
            {r.team.map((p) => (
              <div key={p.name} className="flex items-center gap-3 border-b border-line pb-3 last:border-0">
                <Avatar name={p.name} hue={p.hue} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[14.5px] font-semibold">{p.name}</span>
                  <span className="block text-[12.5px] text-muted">
                    {p.rate} % {p.label}
                  </span>
                </span>
                <span className="num text-[15px] font-bold">{eur(p.amount, true)}</span>
              </div>
            ))}
          </div>
          <div className="mt-4">
            <Status tone="neutral">Calcul indicatif, à intégrer à la paie</Status>
          </div>
        </div>
      </div>
    </div>
  )
}

function Rule({ label, suffix, v, onChange }: { label: string; suffix: string; v: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[14px] text-body">{label}</span>
      <span className="flex items-center gap-2">
        <input type="number" value={v} onChange={(e) => onChange(+e.target.value)} className="num h-9 w-20 rounded-xl border border-line-strong bg-white px-2.5 text-right text-[14px] font-semibold outline-none focus:border-brand" />
        <span className="w-32 text-[12px] text-muted">{suffix}</span>
      </span>
    </div>
  )
}
