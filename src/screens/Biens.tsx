import { motion } from 'motion/react'
import { Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { LotStatus } from '../data/types'
import { eur } from '../lib/format'
import { lotStatusMeta } from '../lib/status'
import { useStore } from '../store/store'
import { Mate, Button, Seg, Status, cn } from '../ui/kit'
import { Page, PageHead } from '../ui/Shell'
import { evaluateSheet, type Sector } from '../domain/sheet'
import { DRAFT_STEP_LABEL, draftName, useDrafts } from '../domain/onboarding'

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
  const drafts = useDrafts((s) => s.drafts)
  const removeDraft = useDrafts((s) => s.remove)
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
  // Bien mis sous gestion dans le parcours et dont la fiche n'est pas encore prête : un clic reprend le parcours
  const pending = (l: (typeof lots)[number]) => !!l.sheet?.mandat && !sheets.get(l.id)?.ready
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
        return +pending(b.l) - +pending(a.l) || order[a.l.status] - order[b.l.status] || a.b.name.localeCompare(b.b.name) || a.l.floor - b.l.floor
      })
  }, [lots, buildings, tenants, f, q, quartier, sheets])

  return (
    <Page>
      <PageHead
        title="Biens"
        subtitle={`${lots.length} biens dans ${buildings.length} immeubles.${drafts.length ? ` ${drafts.length} en cours de saisie.` : ''}`}
        right={
          <Button variant="brand" onClick={() => nav('/nouveau-bien')}>
            + Nouveau bien
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {tiles.map((t) => {
          const on = f === t.value
          return (
            <button key={t.value} onClick={() => setParams(t.value === 'tous' ? {} : { statut: t.value }, { replace: true })} className={cn('rounded-2xl px-4 py-3.5 text-left shadow-[var(--shadow-card)] transition-all', on ? 'bg-navy text-white' : 'border border-[#eef1f6] bg-white hover:border-[#c3d6fb]')}>
              <div className="num text-[22px] leading-tight font-extrabold tracking-[-0.025em]">{count(t.value)}</div>
              <div className={cn('text-[12.5px]', on ? 'text-white/70' : 'text-muted')}>{t.label}</div>
            </button>
          )
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[260px] flex-1">
          <Search size={15} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-faint" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Immeuble, lot, locataire…" className="h-10 w-full rounded-xl border border-[#dfe4ee] bg-white pr-4 pl-10 text-[14px] outline-none placeholder:text-faint focus:border-brand" />
        </div>
        <Seg value={quartier} onChange={setQuartier} items={[{ value: 'tous', label: 'Tous les quartiers' }, ...['Monte-Carlo', 'Larvotto', 'La Condamine', 'Fontvieille', 'Jardin Exotique', 'Moneghetti'].map((x) => ({ value: x, label: x }))]} />
      </div>

      <div className="card mt-4 overflow-hidden">
        <div className="hidden grid-cols-[1.6fr_1.2fr_0.7fr_130px_0.9fr] gap-4 border-b border-[#eef1f6] px-6 py-3 text-[12px] font-semibold text-[#6b7487] md:grid">
          <span>Bien</span>
          <span>Locataire</span>
          <span className="text-right">Loyer</span>
          <span>Fiche</span>
          <span>Statut</span>
        </div>
        {/* Biens commencés dans « Nouveau bien sous gestion » puis laissés pour plus tard : reprise à la même étape */}
        {drafts.map((d) => (
          <div key={d.id} role="button" tabIndex={0} onClick={() => nav(`/nouveau-bien?brouillon=${d.id}`)} onKeyDown={(e) => e.key === 'Enter' && nav(`/nouveau-bien?brouillon=${d.id}`)} className="grid w-full cursor-pointer grid-cols-[1fr_auto] items-center gap-4 border-b border-[#f1f3f8] bg-warn-bg/30 px-6 py-3 text-left hover:bg-frost/40 md:grid-cols-[1.6fr_1.2fr_0.7fr_130px_0.9fr]" data-testid="draft-row">
            <div className="min-w-0">
              <div className="truncate text-[15px] font-semibold">
                {draftName(d.form)}
                {d.form.lot ? ` · ${d.form.lot}` : ''}
              </div>
              <div className="text-[12.5px] text-muted">
                {DRAFT_STEP_LABEL[d.step]} · enregistré le {new Date(d.savedAt + 'T12:00:00').toLocaleDateString('fr-FR')}
              </div>
            </div>
            <span className="hidden text-[14px] text-faint md:block">—</span>
            <span className="hidden text-right text-[14px] text-faint md:block">—</span>
            <button onClick={(e) => (e.stopPropagation(), removeDraft(d.id))} className="hidden w-fit text-[12.5px] font-semibold text-muted hover:text-crit md:block">
              Supprimer
            </button>
            <div>
              <Status tone="neutral">Brouillon</Status>
            </div>
          </div>
        ))}
        {rows.slice(0, limit).map(({ l, b, t }, i) => (
          <motion.button key={l.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i, 12) * 0.02 }} onClick={() => nav(pending(l) ? `/nouveau-bien?bien=${l.id}` : `/biens/${l.id}`)} className="group grid w-full grid-cols-[1fr_auto] items-center gap-4 border-b border-[#f1f3f8] px-6 py-3 text-left last:border-0 hover:bg-frost/40 md:grid-cols-[1.6fr_1.2fr_0.7fr_130px_0.9fr]">
            <div className="min-w-0">
              <div className="truncate text-[15px] font-semibold">
                {b.name} · {l.number}
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-muted">
                <span className="truncate">
                  {b.quartier} · {l.type} · {l.surface} m²
                </span>
              </div>
            </div>
            <div className="hidden min-w-0 items-center gap-2.5 md:flex">
              {t ? (
                <span className="truncate text-[14px] text-body">
                  {t.firstName} {t.lastName}
                </span>
              ) : (
                <span className="text-[14px] text-faint">—</span>
              )}
            </div>
            <div className="num hidden text-right text-[15px] font-semibold md:block">{eur(l.rent)}</div>
            <div className="hidden md:block" title="Remplissage de la fiche du bien">
              {((pct) => (
                <>
                  <span className="block h-1 overflow-hidden rounded-full bg-[#e6eaf2]">
                    <span className={cn('block h-full rounded-full', pct >= 85 ? 'bg-[#0f7a4a]' : 'bg-brand')} style={{ width: `${pct}%` }} />
                  </span>
                  <span className="num mt-1 block text-[12px] text-[#6b7487]">Fiche {pct} %</span>
                </>
              ))(sheets.get(l.id)?.pct ?? 0)}
            </div>
            <div>{pending(l) ? <Status tone="warn">Fiche à compléter</Status> : sheets.get(l.id)?.sector || l.status !== 'loue' ? <Status tone={lotStatusMeta[l.status].tone}>{lotStatusMeta[l.status].label}</Status> : <Status tone="warn">Secteur à compléter</Status>}</div>
          </motion.button>
        ))}
        {rows.length > limit && (
          <button onClick={() => setLimit(limit + 40)} className="w-full py-4 text-[14px] font-semibold text-brand hover:bg-frost/40">
            Afficher plus · {rows.length - limit} restants
          </button>
        )}
        {rows.length === 0 && drafts.length === 0 && <div className="flex flex-col items-center gap-3 py-14 text-center text-[15px] text-muted"><Mate width={96} mood="surpris" />Aucun bien ne correspond.</div>}
      </div>
    </Page>
  )
}
