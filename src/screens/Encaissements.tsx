import { ed } from '../lib/edition'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, Check, FileText, Landmark, Link2, Send, ShieldCheck, Upload, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { PERIOD, TODAY } from '../data/seed'
import type { Echeance, EcheanceStatus } from '../data/types'
import { coverOf, coversPeriod, dueOf, monthlyOf, monthsOf, paidOf, paymentGap, rhythmOf, statusOf, totalOf } from '../lib/finance'
import { eur, fmtDayMonth, monthLabel, pct } from '../lib/format'
import { useMetrics } from '../lib/selectors'
import { echeanceStatusMeta, relanceLevels } from '../lib/status'
import { useStore } from '../store/store'
import { Avatar, Bar, Button, Count, Dialog, Pills, Sheet, Status, cn } from '../ui/kit'
import { Page } from '../ui/Shell'
import { RelanceSheet } from './sheets'
import { PaymentDialog } from './Essentiel'
import { TenantStatementButton } from '../ui/AccountDocs'
import { relanceState } from '../lib/relances'
import { RelanceComposer } from '../ui/RelanceComposer'
import { statementCoverage } from '../lib/statements'
import { BankImportDialog } from '../ui/BankImport'
import { TenantAccountSheet } from '../ui/TenantAccount'

type Vue = 'flux' | 'echeances' | 'impayes'

export default function Encaissements() {
  const [params, setParams] = useSearchParams()
  const vue = (params.get('vue') as Vue) ?? 'flux'
  const m = useMetrics()
  return (
    <Page width={1160}>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-6">
        <div>
          <h1 className="text-[32px] leading-[1.1] font-extrabold tracking-[-0.035em]">Encaissements</h1>
          <p className="mt-3 max-w-[620px] text-[15px] text-muted">
            <Count value={m.collected} format={(n) => eur(n)} className="font-semibold text-ink" /> encaissés sur {eur(m.called)} en {monthLabel(PERIOD).split(' ')[0]}. Les virements sont lus dans le relevé bancaire que vous importez, puis rapprochés automatiquement.
          </p>
        </div>
        <BankConnection />
      </div>
      <Bar value={m.collectionRate * 100} className="mb-8 h-2" />
      <div className="mb-8">
        <Pills
          value={vue}
          onChange={(v) => setParams(v === 'flux' ? {} : { vue: v }, { replace: true })}
          items={[
            { value: 'flux', label: 'Flux bancaire' },
            { value: 'echeances', label: 'Échéances', count: m.cur.length },
            { value: 'impayes', label: 'Impayés', count: m.lateTenants.length },
          ]}
        />
      </div>
      <motion.div key={vue} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
        {vue === 'flux' && <Flux />}
        {vue === 'echeances' && <Echeances />}
        {vue === 'impayes' && <Impayes />}
      </motion.div>
    </Page>
  )
}

export function BankConnection() {
  const [open, setOpen] = useState(false)
  const last = useStore((s) => s.lastStatement)
  return (
    <>
      <div className="flex items-center gap-3">
        <div className="glass flex items-center gap-3 rounded-2xl px-4 py-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-frost text-brand">
            <Landmark size={16} />
          </span>
          <div className="leading-tight">
            <div className="text-[13px] font-semibold">Compte mandant · Banque démo</div>
            <div className="text-[12px] text-muted">Dernier relevé importé le {fmtDayMonth(last.date)}</div>
          </div>
        </div>
        <Button icon={<Upload size={16} />} onClick={() => setOpen(true)}>
          Importer un relevé
        </Button>
      </div>
      <BankImportDialog open={open} onClose={() => setOpen(false)} />
    </>
  )
}

function Flux() {
  const echeances = useStore((s) => s.echeances)
  const tenants = useStore((s) => s.tenants)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const leases = useStore((s) => s.leases)
  const feed = useStore((s) => s.bankFeed)
  const record = useStore((s) => s.recordPayment)
  const toast = useStore((s) => s.toast)
  const [unmatched, setUnmatched] = useState(true)
  const [assign, setAssign] = useState(false)
  const place = (lotId: string) => {
    const l = lots.find((x) => x.id === lotId)!
    return `${buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}`
  }
  const refOf = (lotId: string) => `LM-${(leases.find((l) => l.lotId === lotId)?.ref ?? '').slice(-4)}`

  const rows = useMemo(() => {
    const seeded = echeances
      .filter((e) => e.period === PERIOD)
      .flatMap((e) => e.payments.map((p, i) => ({ id: e.id + i, date: p.date, amount: p.amount, tenantId: e.tenantId, lotId: e.lotId, live: false, mode: p.mode })))
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 14)
    return [...feed.map((t) => ({ id: t.id, date: TODAY, amount: t.amount, tenantId: t.tenantId, lotId: t.lotId, live: true, mode: 'Virement' as const })), ...seeded]
  }, [echeances, feed])

  const open = echeances.filter((e) => e.period === PERIOD && dueOf(e) > 0 && e.due <= TODAY)
  const suggestions = [...open.filter((e) => e.lotId === 'mirabel-3B'), ...open.filter((e) => e.lotId !== 'mirabel-3B' && dueOf(e) < 3000)].slice(0, 3)

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <span className="text-[15px] font-bold">Opérations du compte mandant</span>
          <span className="flex items-center gap-1.5 text-[13px] font-medium text-ok">
            <span className="h-1.5 w-1.5 rounded-full bg-ok" /> Relevé importé
          </span>
        </div>
        <AnimatePresence>
          {unmatched && (
            <motion.div exit={{ opacity: 0, height: 0 }} className="flex flex-wrap items-center gap-4 border-b border-line bg-warn-bg/60 px-6 py-4">
              <span className="w-14 text-[13px] text-muted">14 oct.</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-mono text-[13px] text-ink">VIR SEPA TRATTORIA DEMO SARL REF 77812</span>
                <span className="block text-[13px] text-warn">Émetteur inconnu, montant partiel · à confirmer</span>
              </span>
              <span className="num text-[15px] font-bold">+{eur(1200)}</span>
              <Button size="sm" variant="brand" icon={<Link2 size={14} />} onClick={() => setAssign(true)}>
                Affecter
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
        <AnimatePresence initial={false}>
          {rows.map((r) => {
            const t = tenants.find((x) => x.id === r.tenantId)!
            return (
              <motion.div key={r.id} layout initial={{ opacity: 0, backgroundColor: 'rgba(31,107,255,0.10)' }} animate={{ opacity: 1, backgroundColor: 'rgba(255,255,255,0)' }} transition={{ duration: 1.4 }} className="flex flex-wrap items-center gap-4 border-b border-line px-6 py-3.5 last:border-0">
                <span className="w-14 text-[13px] text-muted">{r.live ? 'À l’instant' : fmtDayMonth(r.date)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-mono text-[12px] text-muted">
                    {r.mode === 'Prélèvement' ? 'PRLV SEPA' : 'VIR SEPA'} {t.lastName.toUpperCase()} {refOf(r.lotId)}
                  </span>
                  <span className="flex flex-wrap items-center gap-x-2 text-[14px]">
                    <ArrowRight size={13} className="text-faint" />
                    <span className="font-semibold">
                      {t.firstName} {t.lastName}
                    </span>
                    <span className="text-muted">{place(r.lotId)}</span>
                  </span>
                </span>
                <span className="hidden gap-1.5 md:flex">
                  <span className="rounded-full bg-mist px-2 py-0.5 text-[12px] font-medium text-muted">Référence</span>
                  <span className="rounded-full bg-mist px-2 py-0.5 text-[12px] font-medium text-muted">Montant exact</span>
                </span>
                <span className="num w-24 text-right text-[15px] font-bold text-ok">+{eur(r.amount)}</span>
                <Status tone="ok">Rapproché</Status>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>

      <div className="space-y-5">
        <div className="card p-6">
          <div className="text-[14px] text-muted">Rapprochés automatiquement</div>
          <div className="num mt-1 text-[32px] font-extrabold tracking-[-0.035em]">97 %</div>
          <div className="text-[13px] text-muted">des virements depuis 3 mois</div>
        </div>
        <div className="card p-6">
          <div className="flex items-center gap-2 text-[15px] font-bold">
            <ShieldCheck size={17} className="text-brand" /> Comment LocMate rapproche
          </div>
          <ol className="mt-4 space-y-3 text-[14px] text-body">
            <li><b className="text-ink">1. La référence</b> unique du bail, indiquée sur chaque avis d’échéance.</li>
            <li><b className="text-ink">2. Le montant</b> attendu, total ou partiel.</li>
            <li><b className="text-ink">3. L’émetteur</b>, comparé au nom du locataire ou du garant.</li>
            <li><b className="text-ink">En cas de doute,</b> rien n’est rapproché sans vous.</li>
          </ol>
          <p className="mt-4 text-[12px] text-faint">Relevés au format CAMT.053 ou MT940, récupérés par EBICS ou importés. Règles déterministes, traçables dans le journal.</p>
        </div>
      </div>

      <Dialog open={assign} onClose={() => setAssign(false)} width={520}>
        <h2 className="text-[22px] font-bold tracking-[-0.02em]">Affecter 1 200,00 €</h2>
        <p className="mt-1.5 font-mono text-[13px] text-muted">VIR SEPA TRATTORIA DEMO SARL REF 77812 · 14 oct.</p>
        <div className="mt-6 text-[13px] font-semibold text-body">Suggestions de LocMate</div>
        <div className="mt-3 space-y-2">
          {suggestions.map((e) => {
            const t = tenants.find((x) => x.id === e.tenantId)!
            return (
              <button
                key={e.id}
                onClick={() => {
                  record(e.id, { amount: 1200, date: '2026-10-14', mode: 'Virement' })
                  setUnmatched(false)
                  setAssign(false)
                  toast({ title: '1 200 € affectés', description: `${t.firstName} ${t.lastName} · règle mémorisée pour cet émetteur` })
                }}
                className="card card-hover flex w-full items-center gap-3 p-4 text-left"
              >
                <Avatar name={`${t.firstName} ${t.lastName}`} hue={t.hue} size={36} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold">
                    {t.firstName} {t.lastName}
                  </span>
                  <span className="block text-[13px] text-muted">
                    {place(e.lotId)} · reste dû {eur(dueOf(e))}
                    {e.lotId === 'mirabel-3B' && ' · employeur : Trattoria (fictive)'}
                  </span>
                </span>
                <ArrowRight size={16} className="text-brand" />
              </button>
            )
          })}
        </div>
      </Dialog>
    </div>
  )
}

export function Echeances() {
  const m = useMetrics()
  const tenants = useStore((s) => s.tenants)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const toast = useStore((s) => s.toast)
  const sendRelance = useStore((s) => s.sendRelance)
  const f = 'tous' as 'tous' | EcheanceStatus
  const [sel, setSel] = useState<string[]>([])
  const [limit, setLimit] = useState(15)
  // Clic sur le nom : la fiche du compte locataire (solde, règlements par mois, quittances, relance)
  const [account, setAccount] = useState<string | null>(null)
  const order = { retard: 0, partiel: 1, a_venir: 2, paye: 3 }
  const bankLines = useStore((s) => s.bankLines)
  // Règlement différent du bail, identifié par le relevé importé : à décider, mis en tête et en évidence
  const gapLine = (e: Echeance) => (paymentGap(e)?.kind === 'un_mois' && !e.arrangement ? bankLines.find((l) => l.status === 'identifie' && e.payments.some((p) => p.bankLineId === l.id)) : undefined)
  const rows = m.cur.filter((e) => f === 'tous' || statusOf(e) === f).sort((a, b) => Number(!!gapLine(b)) - Number(!!gapLine(a)) || order[statusOf(a)] - order[statusOf(b)])
  const count = (s: EcheanceStatus) => m.cur.filter((e) => statusOf(e) === s).length
  const selected = m.cur.filter((e) => sel.includes(e.id))
  const toggle = (id: string) => setSel((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]))

  const declared = m.cur.filter((e) => e.payments.some((p) => p.confirmed === false))
  const collected = m.cur.reduce((a, e) => a + paidOf(e), 0)
  const called = m.cur.reduce((a, e) => a + totalOf(e), 0)
  const open = m.cur.filter((e) => dueOf(e) > 0)
  const shortName = (bid: string) => (buildings.find((b) => b.id === bid)?.name ?? '').replace(/^(Résidence|Le|La|Les|Palais|Villa|L’)\s+/i, '')
  const setArrangement = useStore((s) => s.setArrangement)
  const [howTo, setHowTo] = useState(false)
  // Avis émis un mois précédent mais qui couvrent ce mois (trimestre, année) : rien n'est attendu ce mois-ci
  const covered = useStore((s) => s.echeances).filter((e) => e.period < PERIOD && coversPeriod(e, PERIOD))
  const sub = (e: (typeof rows)[number]) => {
    const st = statusOf(e)
    const g = paymentGap(e)
    if (g?.kind === 'un_mois') return `${g.monthsPaid} mois réglé${(g.monthsPaid ?? 0) > 1 ? 's' : ''} sur ${monthsOf(e)} · ${e.arrangement?.kind === 'mensuel_accepte' ? `paiement au mois accepté, ${eur(monthlyOf(e))} le 1er de chaque mois` : e.arrangement?.kind === 'garder' ? 'trimestre maintenu, solde à relancer' : gapLine(e) ? 'règlement différent du bail, à décider' : 'à confirmer par le prochain relevé'}`
    if (g?.kind === 'trop_percu') return `avance de ${eur(g.extra ?? 0)}, reportée sur l’avis suivant`
    const last = [...e.payments].sort((x, y) => y.date.localeCompare(x.date))[0]
    if (last?.confirmed === false) return `${last.mode.toLowerCase()} déclaré le ${fmtDayMonth(last.date)}`
    if (st === 'paye') return last ? `${last.mode.toLowerCase()} reçu le ${fmtDayMonth(last.date)}` : 'payé'
    if (st === 'a_venir') return 'à venir'
    const n = m.cur.filter((x) => x.tenantId === e.tenantId && dueOf(x) > 0).length + echeancesBefore(e)
    return st === 'partiel' ? `reste ${eur(dueOf(e))}` : n > 1 ? `${n} échéances` : `reste ${eur(dueOf(e))}`
  }
  const allEch = useStore((s) => s.echeances)
  function echeancesBefore(e: (typeof rows)[number]) {
    return allEch.filter((x) => x.tenantId === e.tenantId && x.period < e.period && dueOf(x) > 0).length
  }

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          [`Encaissé en ${monthLabel(PERIOD).split(' ')[0]}`, eur(collected), `${called ? Math.round((collected / called) * 100) : 0} % des loyers appelés`],
          ['Reste à encaisser', eur(m.cur.reduce((a, e) => a + dueOf(e), 0)), `${open.length} échéances ouvertes`],
          ['Paiements déclarés', String(declared.length), 'en attente du prochain relevé'],
        ].map(([k, v, d]) => (
          <div key={k} className="card p-5">
            <div className="text-[13px] text-muted">{k}</div>
            <div className="num mt-1 text-[22px] font-extrabold tracking-[-0.025em]">{v}</div>
            <div className="text-[12.5px] text-muted">{d}</div>
          </div>
        ))}
      </div>
      <div className="card mt-5 overflow-hidden" data-testid="loyers-mois">
        <div className="hidden grid-cols-[minmax(0,1.6fr)_minmax(0,1.1fr)_150px_100px_120px_150px] gap-4 border-b border-[#eef1f6] px-6 py-3 text-[12px] font-semibold text-[#6b7487] md:grid">
          <span>Locataire</span>
          <span>Bien</span>
          <span>Rythme du bail</span>
          <span className="text-right">Échéance</span>
          <span className="text-right">Montant</span>
          <span className="text-right">Statut</span>
        </div>
        {rows.slice(0, limit).map((e) => {
          const t = tenants.find((x) => x.id === e.tenantId)!
          const l = lots.find((x) => x.id === e.lotId)!
          const s = statusOf(e)
          const on = sel.includes(e.id)
          const isDeclared = e.payments.some((p) => p.confirmed === false)
          return (
            <div key={e.id} className={cn(gapLine(e) && 'border-b border-l-4 border-[#f3d9a4] border-l-[#e8a33a] bg-[#fffaf0]')}>
            <div onClick={() => toggle(e.id)} className={cn('grid cursor-pointer grid-cols-[1fr_auto] items-center gap-4 border-b border-[#f1f3f8] px-6 py-3.5 text-[14px] last:border-0 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1.1fr)_150px_100px_120px_150px]', gapLine(e) ? 'border-b-0' : on ? 'bg-frost/60' : 'hover:bg-mist')} aria-selected={on} data-testid="loyer-row">
              <span className="min-w-0">
                <button onClick={(x) => (x.stopPropagation(), setAccount(t.id))} className="block max-w-full truncate text-left text-[15px] font-semibold underline-offset-2 hover:text-brand hover:underline" data-testid="loyer-tenant">
                  {t.firstName} {t.lastName}
                </button>
                <span className="block truncate text-[12.5px] text-muted">{sub(e)}</span>
              </span>
              <span className="hidden truncate text-body md:block">
                {shortName(l.buildingId)} · {l.number}
              </span>
              <span className="hidden min-w-0 md:block">
                <span className="block text-[13.5px] font-semibold">{rhythmOf(e)}</span>
                {monthsOf(e) > 1 && <span className="block truncate text-[12px] text-muted">{coverOf(e)}</span>}
              </span>
              <span className="num hidden text-right md:block">{fmtDayMonth(e.due)}</span>
              <span className="num hidden text-right font-bold md:block">{eur(totalOf(e))}</span>
              <span className="text-right">{isDeclared && s !== 'paye' ? <Status tone="brand">Déclaré</Status> : paymentGap(e)?.kind === 'un_mois' ? <Status tone={e.arrangement?.kind === 'mensuel_accepte' ? 'brand' : 'warn'}>{e.arrangement?.kind === 'mensuel_accepte' ? 'Payé au mois' : gapLine(e) ? 'À décider' : `${paymentGap(e)!.monthsPaid} mois sur ${monthsOf(e)}`}</Status> : s === 'paye' && monthsOf(e) > 1 ? <Status tone="ok">{monthsOf(e) === 3 ? 'Trimestre payé' : 'Année payée'}</Status> : <Status tone={echeanceStatusMeta[s].tone}>{echeanceStatusMeta[s].label}</Status>}</span>
            </div>
            {gapLine(e) && (() => {
              const line = gapLine(e)!
              const g = paymentGap(e)!
              return (
                <div className="flex flex-wrap items-center gap-x-5 gap-y-3 px-6 pb-4" data-testid="gap-actions">
                  <div className="min-w-[280px] flex-1">
                    <div className="text-[14px] font-semibold text-[#9a5a00]">Le relevé du {fmtDayMonth(line.date)} montre un paiement d’un seul mois : le bail est {monthsOf(e) === 3 ? 'trimestriel' : `de ${monthsOf(e)} mois`}</div>
                    <div className="num text-[12.5px] text-muted">
                      « {line.label} » · {eur(line.amount)} reçus · {g.monthsPaid} mois sur {monthsOf(e)} · avis {coverOf(e)} de {eur(totalOf(e))} · rien n’est appliqué sans votre choix
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => (setArrangement(e.id, 'garder', 'Solde à relancer'), toast({ title: 'Trimestre maintenu', description: `Solde de ${eur(dueOf(e))} à relancer` }))}>
                      Garder le trimestre · relancer {eur(dueOf(e))}
                    </Button>
                    <Button size="sm" variant="brand" onClick={() => (setArrangement(e.id, 'mensuel_accepte', 'Paiement mensuel accepté pour cet avis'), toast({ title: 'Paiement au mois accepté', description: `${eur(monthlyOf(e))} attendus le 1er de chaque mois · pas de relance pour ce trimestre` }))}>
                      Accepter le paiement au mois · {eur(monthlyOf(e))}
                    </Button>
                  </div>
                </div>
              )
            })()}
            </div>
          )
        })}
        <TenantAccountSheet tenantId={account} onClose={() => setAccount(null)} />
        {covered.map((e) => {
          const t = tenants.find((x) => x.id === e.tenantId)
          const l = lots.find((x) => x.id === e.lotId)
          return (
            <div key={`cov-${e.id}`} className="grid grid-cols-[1fr_auto] items-center gap-4 border-b border-[#f1f3f8] px-6 py-3.5 text-[14px] text-muted last:border-0 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1.1fr)_150px_100px_120px_150px]" data-testid="covered-row">
              <span className="min-w-0"><span className="block truncate text-[15px] font-semibold text-ink">{t?.firstName} {t?.lastName}</span><span className="block text-[12.5px]">avis du {fmtDayMonth(e.due)} · rien n’est attendu ce mois-ci</span></span>
              <span className="hidden truncate md:block">{l ? `${shortName(l.buildingId)} · ${l.number}` : ''}</span>
              <span className="hidden md:block"><span className="block text-[13.5px] font-semibold text-ink">{rhythmOf(e)}</span><span className="block text-[12px]">{coverOf(e)}</span></span>
              <span className="hidden md:block" />
              <span className="num hidden text-right md:block">—</span>
              <span className="text-right"><Status tone="ok">Couvert par l’avis</Status></span>
            </div>
          )
        })}
        {rows.length > limit && (
          <button onClick={() => setLimit(limit + 40)} className="w-full py-4 text-[14px] font-semibold text-brand hover:bg-mist">
            Afficher plus · {rows.length - limit} restantes
          </button>
        )}
      </div>
      <p className="mt-3 flex flex-wrap justify-between gap-2 text-[12px] text-[#6b7487]"><span>Touchez des lignes pour envoyer des quittances ou des relances groupées. Le rythme vient du bail : un avis peut couvrir 1, 3 ou 12 mois.</span><button onClick={() => setHowTo(true)} className="font-semibold text-brand" data-testid="quarterly-howto">Comment sont gérés les loyers trimestriels ?</button></p>
      <QuarterlyHowTo open={howTo} onClose={() => setHowTo(false)} />

      {/* Barre d'actions groupées */}
      <AnimatePresence>
        {sel.length > 0 && (
          <motion.div initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 34 }} className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-full bg-navy py-2 pr-2 pl-5 text-white shadow-[var(--shadow-float)]">
            <span className="text-[14px] font-semibold">{sel.length} sélectionnée{sel.length > 1 ? 's' : ''}</span>
            <span className="h-5 w-px bg-white/20" />
            <button onClick={() => (toast({ title: `${selected.filter((e) => statusOf(e) === 'paye').length} quittances envoyées`, description: ed('Par e-mail et dans l’espace locataire · simulation', 'Par e-mail · simulation') }), setSel([]))} className="flex h-9 items-center gap-2 rounded-full px-3 text-[14px] font-semibold hover:bg-white/10">
              <FileText size={15} /> Quittances
            </button>
            <button
              onClick={() => {
                const late = selected.filter((e) => dueOf(e) > 0 && e.due <= TODAY)
                late.forEach((e) => sendRelance({ tenantId: e.tenantId, level: Math.min(3, e.relanceLevel + 1), date: TODAY, subject: relanceLevels[Math.min(2, e.relanceLevel)].label, amount: dueOf(e), channel: 'E-mail' }))
                toast({ title: `${late.length} relances envoyées`, description: 'Simulation' })
                setSel([])
              }}
              className="flex h-9 items-center gap-2 rounded-full px-3 text-[14px] font-semibold hover:bg-white/10"
            >
              <Send size={15} /> Relancer
            </button>
            <button onClick={() => setSel([])} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10">
              <X size={16} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

export function Impayes() {
  const echeances = useStore((s) => s.echeances)
  const tenants = useStore((s) => s.tenants)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const nav = useNavigate()
  const [relance, setRelance] = useState<string | null>(null)
  // Règlement reçu hors relevé (chèque, espèces, virement vu par le locataire) : « déclaré » jusqu'au prochain relevé
  const [pay, setPay] = useState<Echeance | null>(null)
  const oldest = (tenantId: string) => echeances.filter((e) => e.tenantId === tenantId && e.due <= TODAY && dueOf(e) > 0).sort((a, b) => a.due.localeCompare(b.due))[0] ?? null
  const files = useMemo(() => {
    const ids = [...new Set(echeances.filter((e) => e.due <= TODAY && statusOf(e) === 'retard').map((e) => e.tenantId))]
    return ids
      .map((id) => {
        const es = echeances.filter((e) => e.tenantId === id && e.due <= TODAY && dueOf(e) > 0)
        return { t: tenants.find((x) => x.id === id)!, total: es.reduce((a, e) => a + dueOf(e), 0), n: es.length, level: Math.max(0, ...es.map((e) => e.relanceLevel)) }
      })
      .sort((a, b) => b.total - a.total)
  }, [echeances, tenants])
  const place = (lotId: string) => {
    const l = lots.find((x) => x.id === lotId)!
    return `${buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}`
  }
  const rules = useStore((s) => s.relanceRules)
  const relances = useStore((s) => s.relances)
  const runAuto = useStore((s) => s.runAutoRelances)
  const toast = useStore((s) => s.toast)
  // Les règles de l'agence s'appliquent seules : chaque ouverture rattrape ce qui serait arrivé à échéance
  useEffect(() => {
    const n = runAuto()
    if (n) toast({ title: `${n} relance${n > 1 ? 's' : ''} envoyée${n > 1 ? 's' : ''} automatiquement`, description: 'Selon les règles de l’agence · PDF joints' })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const coverage = statementCoverage(useStore((s) => s.bankStatements), useStore((s) => s.statementFrequency))
  const states = files.map((f) => ({ ...f, st: relanceState(echeances, f.t.id, rules, TODAY, coverage.coveredUntil), last: [...relances].filter((r) => r.tenantId === f.t.id).sort((a, b) => b.date.localeCompare(a.date))[0] }))
  const toValidate = states.filter((x) => x.st?.isDue && x.st.next?.mode === 'validation')
  const autoSent = relances.filter((r) => r.auto && r.date.startsWith(PERIOD)).length
  const sorted = [...toValidate, ...states.filter((x) => !toValidate.includes(x))]
  return (
    <>
      <section className="card mb-4 flex flex-wrap items-center gap-x-5 gap-y-3 p-5" data-testid="relance-rules">
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-bold">Relances automatiques · règles de l’agence</div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {rules.filter((r) => r.enabled).map((r) => (
              <span key={r.level} className={cn('inline-flex h-7 items-center rounded-full px-2.5 text-[12px] font-semibold', r.mode === 'auto' && r.channel === 'app' ? 'bg-ok-bg text-ok' : 'bg-warn-bg text-warn')}>
                J+{r.day} · {r.label} · {r.mode === 'auto' && r.channel === 'app' ? 'automatique' : r.channel === 'courrier' ? 'à valider · courrier' : 'à valider'}
              </span>
            ))}
          </div>
          <div className="mt-2 text-[13px] text-muted">
            {autoSent} relance{autoSent > 1 ? 's' : ''} partie{autoSent > 1 ? 's' : ''} seule{autoSent > 1 ? 's' : ''} ce mois-ci, avec la lettre et l’avis en PDF · {toValidate.length} à valider avant envoi · relevés couverts jusqu’au {coverage.coveredUntil ? fmtDayMonth(coverage.coveredUntil) : '—'} : aucune relance au-delà
          </div>
        </div>
        <Button size="sm" onClick={() => nav('/parametres?section=relances')}>
          Modifier les règles
        </Button>
      </section>
      {/* Une ligne par locataire : on compare d'un coup d'œil le montant dû et l'avancement des relances */}
      <section className="card overflow-hidden">
        <div className="hidden grid-cols-[minmax(0,1.6fr)_120px_minmax(0,1.4fr)_300px] gap-4 border-b border-line px-6 py-3 text-[12px] font-semibold text-muted md:grid">
          <span>Locataire</span>
          <span className="text-right">Dû</span>
          <span>Relances</span>
          <span />
        </div>
        {files.length === 0 && <div className="px-6 py-10 text-center text-[14px] text-muted">Aucun retard. Tout est encaissé.</div>}
        {sorted.map(({ t, total, n, level, st, last }) => (
          <motion.div layout key={t.id} className="grid grid-cols-1 items-center gap-4 border-b border-line px-6 py-4 last:border-0 md:grid-cols-[minmax(0,1.6fr)_120px_minmax(0,1.4fr)_300px]" data-testid="late-row">
            <div className="flex min-w-0 items-center gap-3">
              <Avatar name={`${t.firstName} ${t.lastName}`} hue={t.hue} size={40} />
              <div className="min-w-0">
                <div className="truncate text-[15px] font-semibold">
                  {t.firstName} {t.lastName}
                </div>
                <div className="truncate text-[13px] text-muted">
                  {place(t.lotId!)} · {n > 1 ? `${n} échéances` : '1 échéance'}
                </div>
                {t.lastName === 'Bellandi' && (
                  <button onClick={() => nav('/messages?id=m4')} className="text-[12px] font-semibold text-brand">
                    Échéancier demandé →
                  </button>
                )}
              </div>
            </div>
            <div className="num text-right text-[15px] font-bold text-crit">{eur(total)}</div>
            <div>
              <div className="flex gap-1">
                {relanceLevels.map((r, i) => (
                  <div key={r.level} className={cn('h-1.5 flex-1 rounded-full', i < level ? 'bg-crit' : 'bg-line')} title={r.label} />
                ))}
              </div>
              <div className="mt-1.5 text-[12px] text-muted">{last ? `${last.subject.split(' —')[0]} ${last.auto ? 'envoyé automatiquement' : 'envoyé'} le ${fmtDayMonth(last.date)}` : level ? `${relanceLevels[level - 1].label} envoyé` : 'Aucune relance'}</div>
              {st?.next && (
                <div className={cn('text-[12px] font-semibold', st.isDue && st.next.mode === 'validation' ? 'text-warn' : 'text-faint')} data-testid="next-relance">
                  {st.waitingStatement ? `${st.next.label} : en attente du relevé couvrant le ${fmtDayMonth(st.dueDate!)}` : st.isDue && st.next.mode === 'validation' ? `${st.next.label} à valider · prévue le ${fmtDayMonth(st.dueDate!)}` : `Prochaine : ${st.next.label.toLowerCase()} le ${fmtDayMonth(st.dueDate!)}${st.next.mode === 'auto' && st.next.channel === 'app' ? ' · automatique' : ' · à valider'}`}
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              {st?.next && st.isDue && st.next.mode === 'validation' ? (
                <Button variant="brand" size="sm" onClick={() => setRelance(t.id)} data-testid="validate-relance">
                  Valider : {st.next.label.toLowerCase()}
                </Button>
              ) : (
                <Button variant="ghost" size="sm" onClick={() => setRelance(t.id)} disabled={!st?.next}>
                  {st?.next ? 'Relancer maintenant' : 'Relances terminées'}
                </Button>
              )}
              <Button size="sm" onClick={() => setPay(oldest(t.id))} title="Enregistrer un règlement">
                Règlement reçu
              </Button>
              <TenantStatementButton tenantId={t.id} className="h-8 rounded-xl px-2.5 text-[13px] font-semibold text-brand hover:bg-frost">
                Relevé
              </TenantStatementButton>
            </div>
          </motion.div>
        ))}
      </section>
      <RelanceComposer tenantId={relance} onClose={() => setRelance(null)} />
      <PaymentDialog e={pay} label={pay ? `${tenants.find((x) => x.id === pay.tenantId)?.firstName ?? ''} ${tenants.find((x) => x.id === pay.tenantId)?.lastName ?? ''} · ${place(pay.lotId)}` : ''} onClose={() => setPay(null)} />
    </>
  )
}

/** Explication des loyers payés au trimestre : un avis, un virement, des mois couverts. */
function QuarterlyHowTo({ open, onClose }: { open: boolean; onClose: () => void }) {
  const months = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
  return (
    <Sheet open={open} onClose={onClose} width={720} title="Loyers payés au trimestre" subtitle="Le rythme vient du bail · un avis tous les 3 mois, des relevés mensuels">
      <div className="space-y-5">
        <div className="grid grid-cols-6 gap-1 sm:grid-cols-12">
          {months.map((m, i) => (
            <div key={m} className={cn('rounded-lg py-2 text-center text-[11.5px] font-semibold', i % 3 === 0 ? 'bg-frost text-electric' : 'bg-ok-bg text-ok')}>
              {m}
              <span className="block text-[10.5px] font-medium">{i % 3 === 0 ? `avis T${i / 3 + 1}` : 'couvert'}</span>
            </div>
          ))}
        </div>
        {[
          ['1 · Le 1er du trimestre', 'Un seul avis d’échéance couvre les 3 mois (loyer et charges × 3), envoyé en PDF au locataire.'],
          ['2 · Sur le relevé du mois', 'Un virement de 3 mois est reconnu et rapproché avec l’avis du trimestre. C’est normal, rien à corriger.'],
          ['3 · Les deux mois suivants', 'Rien n’est attendu : « Couvert par l’avis » dans Loyers du mois, pas de retard, pas de relance.'],
          ['Si le locataire paie autrement', 'Un seul mois payé sur le trimestre est repéré : vous gardez le trimestre (le solde est relancé) ou acceptez le paiement au mois pour cet avis. Un excédent est reporté sur l’avis suivant.'],
        ].map(([t, d]) => (
          <div key={t} className="rounded-2xl bg-mist p-4">
            <div className="text-[14px] font-bold">{t}</div>
            <div className="text-[13.5px] text-muted">{d}</div>
          </div>
        ))}
        <p className="text-[12px] text-faint">Reversement au propriétaire et honoraires d’un trimestre payé d’avance : règle à valider avec l’agence (tout le trimestre au mois de l’encaissement, ou mois par mois).</p>
      </div>
    </Sheet>
  )
}
