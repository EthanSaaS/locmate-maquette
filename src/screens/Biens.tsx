import { motion } from 'motion/react'
import { ChevronRight, Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { LotStatus } from '../data/types'
import { eur } from '../lib/format'
import { lotStatusMeta } from '../lib/status'
import { useStore } from '../store/store'
import { Avatar, Button, Pills, Status, cn } from '../ui/kit'
import { Page, PageHead } from '../ui/Shell'
import { evaluateSheet, type Sector } from '../domain/sheet'

type F = 'tous' | LotStatus

export default function Biens() {
  const [params, setParams] = useSearchParams()
  const nav = useNavigate()
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const tenants = useStore((s) => s.tenants)
  const leases = useStore((s) => s.leases)
  const owners = useStore((s) => s.owners)
  const mandates = useStore((s) => s.mandates)
  const agency = useStore((s) => s.agency)
  const documents = useStore((s) => s.documents)
  const config = useStore((s) => s.sectorConfig)
  // Complétude de chaque fiche (même calcul que dans la fiche du bien)
  const sheets = useMemo(() => {
    const m = new Map<string, { pct: number; sector: Sector | null; ready: boolean }>()
    for (const l of lots) {
      const b = buildings.find((x) => x.id === l.buildingId)
      if (!b) continue
      const r = evaluateSheet({ lot: l, building: b, owner: owners.find((o) => o.id === l.ownerId), mandate: mandates.find((x) => x.ownerId === l.ownerId), agency, lease: leases.find((x) => x.id === l.leaseId && ['actif', 'preavis', 'signature'].includes(x.status)), lots, docs: documents.filter((d) => d.lotId === l.id), config })
      m.set(l.id, { pct: r.pct, sector: r.sector, ready: r.ready })
    }
    return m
  }, [lots, buildings, owners, mandates, agency, leases, documents, config])
  const [q, setQ] = useState('')
  const [quartier, setQuartier] = useState('tous')
  const [limit, setLimit] = useState(20)
  const f = (params.get('statut') as F) ?? 'tous'

  const tiles: { value: F; label: string }[] = [
    { value: 'tous', label: 'Tous les biens' },
    { value: 'loue', label: 'Loués' },
    { value: 'vacant', label: 'Disponibles' },
    { value: 'preavis', label: 'Départs annoncés' },
    { value: 'signature', label: 'En signature' },
    { value: 'travaux', label: 'En travaux' },
  ]
  const count = (v: F) => (v === 'tous' ? lots.length : lots.filter((l) => l.status === v).length)

  const rows = useMemo(() => {
    const n = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    return lots
      .map((l) => ({ l, b: buildings.find((x) => x.id === l.buildingId)!, t: tenants.find((x) => x.id === l.tenantId) }))
      .filter(({ l, b, t }) => (f === 'tous' || l.status === f) && (quartier === 'tous' || b.quartier === quartier) && (!q || n(`${b.name} ${l.number} ${b.quartier} ${t?.firstName} ${t?.lastName}`).includes(n(q))))
      .sort((a, b) => {
        const order = { preparation: 0, vacant: 1, signature: 2, preavis: 3, travaux: 4, loue: 5 , hors_gestion: 9, brouillon: 10, vente: 8 }
        return order[a.l.status] - order[b.l.status] || a.b.name.localeCompare(b.b.name) || a.l.floor - b.l.floor
      })
  }, [lots, buildings, tenants, f, q, quartier])

  return (
    <Page>
      <PageHead
        title="Biens"
        subtitle={`${lots.length} biens dans ${buildings.length} immeubles, suivis en continu par LocMate.`}
        right={
          <Button variant="brand" icon={<Plus size={16} />} onClick={() => nav('/nouveau-bien')}>
            Nouveau bien
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {tiles.map((t) => {
          const on = f === t.value
          return (
            <button key={t.value} onClick={() => setParams(t.value === 'tous' ? {} : { statut: t.value }, { replace: true })} className={cn('rounded-2xl border p-4 text-left transition-all', on ? 'border-navy bg-navy text-white shadow-[var(--shadow-lift)]' : 'border-line bg-white hover:border-[#c3d6fb]')}>
              <div className={cn('num text-[28px] font-bold tracking-[-0.03em]', !on && t.value === 'vacant' && 'text-brand')}>{count(t.value)}</div>
              <div className={cn('mt-0.5 text-[13px] font-medium', on ? 'text-white/70' : 'text-muted')}>{t.label}</div>
            </button>
          )
        })}
      </div>

      <div className="relative mt-6">
        <Search size={18} className="pointer-events-none absolute top-1/2 left-5 -translate-y-1/2 text-faint" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un immeuble, un lot, un locataire…" className="h-14 w-full rounded-2xl border border-line bg-white pr-5 pl-13 text-[15px] shadow-[var(--shadow-card)] outline-none placeholder:text-faint focus:border-brand focus:ring-4 focus:ring-brand/10" />
      </div>

      <div className="mt-5">
        <Pills value={quartier} onChange={setQuartier} items={[{ value: 'tous', label: 'Tous les quartiers' }, ...['Monte-Carlo', 'Larvotto', 'La Condamine', 'Fontvieille', 'Jardin Exotique', 'Moneghetti'].map((x) => ({ value: x, label: x }))]} />
      </div>

      <div className="card mt-6 overflow-hidden">
        <div className="hidden grid-cols-[1.6fr_1.2fr_0.7fr_0.8fr_24px] gap-4 border-b border-line px-6 py-3.5 text-[13px] font-semibold text-faint md:grid">
          <span>Bien</span>
          <span>Locataire</span>
          <span className="text-right">Loyer</span>
          <span>Fiche</span>
          <span>Statut</span>
          <span />
        </div>
        {rows.slice(0, limit).map(({ l, b, t }, i) => (
          <motion.button key={l.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i, 12) * 0.02 }} onClick={() => nav(`/biens/${l.id}`)} className="group grid w-full grid-cols-[1fr_auto] items-center gap-4 border-b border-line px-6 py-4 text-left last:border-0 hover:bg-frost/40 md:grid-cols-[1.6fr_1.2fr_0.7fr_120px_0.8fr_24px]">
            <div className="min-w-0">
              <div className="truncate text-[15px] font-semibold">
                {b.name} · {l.number}
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
                <span className="truncate">
                  {b.quartier} · {l.type} · {l.surface} m²
                </span>
                {!sheets.get(l.id)?.sector && <Status tone="warn">Secteur à compléter</Status>}
              </div>
            </div>
            <div className="hidden min-w-0 items-center gap-2.5 md:flex">
              {t ? (
                <>
                  <Avatar name={`${t.firstName} ${t.lastName}`} hue={t.hue} size={30} />
                  <span className="truncate text-[14px] text-body">
                    {t.firstName} {t.lastName}
                  </span>
                </>
              ) : (
                <span className="text-[14px] text-faint">—</span>
              )}
            </div>
            <div className="num hidden text-right text-[15px] font-semibold md:block">{eur(l.rent)}</div>
            <div className="hidden items-center gap-2 md:flex" title="Remplissage de la fiche du bien">
              {((pct) => (
                <>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
                    <span className={cn('block h-full rounded-full', pct >= 100 ? 'bg-ok' : pct >= 70 ? 'bg-brand' : 'bg-warn')} style={{ width: `${pct}%` }} />
                  </span>
                  <span className="num w-9 text-right text-[12px] font-semibold text-muted">{pct} %</span>
                </>
              ))(sheets.get(l.id)?.pct ?? 0)}
            </div>
            <div>
              <Status tone={lotStatusMeta[l.status].tone}>{lotStatusMeta[l.status].label}</Status>
            </div>
            <ChevronRight size={18} className="hidden text-faint transition group-hover:translate-x-0.5 group-hover:text-brand md:block" />
          </motion.button>
        ))}
        {rows.length > limit && (
          <button onClick={() => setLimit(limit + 40)} className="w-full py-4 text-[14px] font-semibold text-brand hover:bg-frost/40">
            Afficher plus · {rows.length - limit} restants
          </button>
        )}
        {rows.length === 0 && <div className="py-16 text-center text-[15px] text-muted">Aucun bien ne correspond.</div>}
      </div>
    </Page>
  )
}
