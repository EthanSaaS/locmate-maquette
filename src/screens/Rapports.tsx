import { Download } from 'lucide-react'
import { useMemo } from 'react'
import { feesHistory } from '../data/extra'
import { PERIOD, historicalCollections } from '../data/seed'
import { paidOf } from '../lib/finance'
import { eur, pct } from '../lib/format'
import { useMetrics } from '../lib/selectors'
import { useStore } from '../store/store'
import { Area, Bars, Ring } from '../ui/charts'
import { Button, Status } from '../ui/kit'
import { Page } from '../ui/Shell'

export default function Rapports() {
  const m = useMetrics()
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const echeances = useStore((s) => s.echeances)
  const toast = useStore((s) => s.toast)
  const yearFees = feesHistory.reduce((a, f) => a + f.v, 0) + m.commissions
  const byQuartier = useMemo(() => {
    const map = new Map<string, number>()
    lots.forEach((l) => {
      if (l.status !== 'loue' && l.status !== 'preavis') return
      const q = buildings.find((b) => b.id === l.buildingId)!.quartier
      map.set(q, (map.get(q) ?? 0) + l.rent)
    })
    return [...map.entries()].sort((a, b) => b[1] - a[1])
  }, [lots, buildings])
  const maxQ = Math.max(...byQuartier.map((q) => q[1]))
  const rec = [...historicalCollections.map((h) => (h.collected / h.called) * 100), 98.1, 98.6, 97.9, 98.8, 99.2, m.collectionRate * 100 + 11]
  const forecast = [m.called * 0.99, m.called * 1.0, m.called * 1.012]

  return (
    <Page width={1200}>
      <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
        <div>
          <h1 className="text-[36px] leading-[1.1] font-bold tracking-[-0.03em] md:text-[42px]">Rapports</h1>
          <p className="mt-3 text-[16px] text-muted">La santé de votre portefeuille et de votre activité de gestion, au dernier relevé importé.</p>
        </div>
        <Button icon={<Download size={16} />} onClick={() => toast({ title: 'Rapport mensuel généré', description: 'PDF prêt à partager · simulation' })}>
          Rapport mensuel
        </Button>
      </div>

      <div className="grid gap-5 md:grid-cols-4">
        {[
          ['Honoraires sur 12 mois', eur(yearFees), '+11,2 % sur un an'],
          ['Loyers gérés par mois', eur(m.called), `${lots.length} biens`],
          ['Impayés du mois', pct((m.unpaid / m.called) * 100), `${m.lateTenants.length} locataires en relance`],
          ['Délai moyen de remise en location', '23 jours', '−6 jours sur un an'],
        ].map(([k, v, s]) => (
          <div key={k} className="card p-6">
            <div className="text-[13.5px] text-muted">{k}</div>
            <div className="num mt-2 text-[26px] font-bold tracking-[-0.03em]">{v}</div>
            <div className="mt-1 text-[12.5px] text-muted">{s}</div>
          </div>
        ))}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <div className="card p-6">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[17px] font-bold">Honoraires de gestion</h2>
            <Status tone="ok">+11,2 %</Status>
          </div>
          <div className="mt-6">
            <Bars data={[...feesHistory.map((f) => ({ label: f.m, value: f.v })), { label: 'oct.', value: m.commissions }]} format={(n) => eur(n)} />
          </div>
        </div>
        <div className="card flex flex-col items-center justify-center p-6 text-center">
          <h2 className="self-start text-[17px] font-bold">Occupation</h2>
          <div className="mt-4">
            <Ring value={m.occupancy} size={170} stroke={14}>
              <span className="num text-[32px] font-bold tracking-[-0.03em]">{pct(m.occupancy * 100)}</span>
              <span className="text-[12.5px] text-muted">des biens loués</span>
            </Ring>
          </div>
          <div className="mt-5 text-[13.5px] text-muted">
            {m.vacant} disponibles · {m.toValidate.length + m.inSignature.length} en signature
          </div>
        </div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <div className="card p-6">
          <h2 className="text-[17px] font-bold">Taux de recouvrement à fin de mois</h2>
          <div className="mt-6">
            <Area data={rec} labels={['nov.', 'déc.', 'janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct. (est.)']} format={(n) => pct(n)} height={180} />
          </div>
        </div>
        <div className="card p-6">
          <h2 className="text-[17px] font-bold">Loyers en place par quartier</h2>
          <div className="mt-6 space-y-4">
            {byQuartier.map(([q, v]) => (
              <div key={q}>
                <div className="flex justify-between text-[14px]">
                  <span className="font-medium">{q}</span>
                  <span className="num font-semibold">{eur(v)}</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-frost">
                  <div className="h-full rounded-full bg-gradient-to-r from-electric to-sky" style={{ width: `${(v / maxQ) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card mt-5 p-6">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[17px] font-bold">Prévisionnel des encaissements · 3 mois</h2>
          <span className="text-[13px] text-muted">Basé sur les baux en cours, départs et entrées connus</span>
        </div>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {['Novembre', 'Décembre', 'Janvier'].map((mo, i) => (
            <div key={mo} className="rounded-2xl bg-mist p-5">
              <div className="text-[13.5px] text-muted">{mo}</div>
              <div className="num mt-1 text-[24px] font-bold tracking-[-0.02em]">{eur(forecast[i])}</div>
              <div className="text-[12.5px] text-muted">{['1 entrée, 1 sortie', '1 entrée, 1 sortie', '1 sortie · 1 remise en location prévue'][i]}</div>
            </div>
          ))}
        </div>
      </div>
    </Page>
  )
}
