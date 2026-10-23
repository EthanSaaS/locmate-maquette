import { AnimatePresence, motion } from 'motion/react'
import { ChevronRight, Search } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMetrics } from '../lib/selectors'
import { useStore } from '../store/store'
import { Pills, Seg } from '../ui/kit'
import { MonthEnd, type MonthTab } from './ComptaHub'
import { Regularisation } from './ComptaPlus'
import { ObligationsPanel } from '../ui/Departure'
import { FundCallsView } from './FinanceLots'
import { Echeances, Impayes } from './Encaissements'
import { Reversements } from './Finances'
import { Moteur } from './Moteur'
import { FinanceHome } from './FinanceHome'
import { Operations, type OpState } from './Operations'

/**
 * Finances, pensé pour l'agent gestionnaire : cinq entrées, chacune répond à une question.
 * Accueil (où en est l'argent, que faire) · Opérations (tout est-il classé ?) · Loyers (qui a payé ?)
 * · Propriétaires (combien reverser ?) · Fin de mois (contrôler, clôturer, exporter pour le comptable).
 * La banque n'est qu'un bandeau des Opérations ; la comptabilité se fait seule, en arrière-plan.
 */
type Vue = 'accueil' | 'operations' | 'loyers' | 'proprietaires' | 'mois'
type Nav = { vue: Vue; sous?: string; voir?: string; filtre?: string }

/** Anciennes adresses (notifications, liens internes, favoris) → nouvelle organisation. */
const OLD_COMPTA: Record<string, Nav> = {
  operations: { vue: 'operations' },
  flux: { vue: 'operations' },
  releves: { vue: 'operations' },
  controles: { vue: 'mois', sous: 'controles' },
  honoraires: { vue: 'mois', sous: 'honoraires' },
  tva: { vue: 'mois', sous: 'tva' },
  cloture: { vue: 'mois', sous: 'cloture' },
  documents: { vue: 'mois', sous: 'documents' },
  exports: { vue: 'mois', sous: 'documents' },
  charges: { vue: 'loyers', sous: 'charges' },
  comptes: { vue: 'mois', sous: 'documents' },
  journal: { vue: 'mois', sous: 'documents' },
  loyers: { vue: 'loyers' },
}
export function financeNav(p: URLSearchParams): Nav {
  const v = p.get('vue') ?? 'accueil'
  const sous = p.get('sous') ?? undefined
  const voir = p.get('voir') ?? undefined
  const filtre = p.get('filtre') ?? undefined
  const espace = p.get('espace')
  switch (v) {
    case 'essentiel':
      return { vue: 'accueil' }
    case 'biens':
      return { vue: 'operations', voir: 'biens' }
    case 'impayes':
    case 'echeances':
    case 'appels':
      return { vue: 'loyers', sous: v }
    case 'encaissements':
      return { vue: 'loyers', sous }
    case 'agence':
      return { vue: 'mois', sous: 'honoraires' }
    case 'reversements':
      return { vue: 'proprietaires', sous: 'reversements' }
    case 'calculs':
      return { vue: 'proprietaires', sous: 'releves' }
    case 'flux':
      return { vue: 'operations' }
    case 'compta': {
      if (espace === 'flux') return { vue: 'operations' }
      if (espace === 'controles') return { vue: 'mois', sous: 'controles' }
      const key = voir === 'exports' || voir === 'documents' || voir === 'releves' || voir === 'journal' || voir === 'charges' ? voir : (sous ?? (espace === 'comptes' ? 'comptes' : 'controles'))
      return OLD_COMPTA[key] ?? { vue: 'mois', sous: 'controles' }
    }
    default:
      return { vue: (['accueil', 'operations', 'loyers', 'proprietaires', 'mois'].includes(v) ? v : 'accueil') as Vue, sous, voir, filtre }
  }
}
const navParams = (n: Nav & { lot?: string }) => (n.vue === 'accueil' ? {} : Object.fromEntries(Object.entries({ vue: n.vue, sous: n.sous, voir: n.voir, filtre: n.filtre, lot: n.lot }).filter(([, x]) => x)) as Record<string, string>)

export default function Argent() {
  const [params, setParams] = useSearchParams()
  const cur = financeNav(params)
  const vue = cur.vue
  const m = useMetrics()
  const fundCalls = useStore((s) => s.fundCalls)
  const callsToValidate = fundCalls.filter((c) => c.status === 'a_valider').length
  const go = (n: Nav) => setParams(navParams({ ...n, lot: n.voir === 'biens' ? (params.get('lot') ?? undefined) : undefined }), { replace: true })

  return (
    <div className="mx-auto w-full max-w-[1120px] px-5 pt-[104px] pb-20 md:px-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[34px] leading-[1.1] font-bold tracking-[-0.03em] md:text-[40px]">Finances</h1>
          <p className="mt-2 text-[15px] text-muted">Les loyers, les dépenses et l’argent des propriétaires. La comptabilité se tient toute seule.</p>
        </div>
        <FinanceSearch go={go} />
      </div>
      <div className="mb-6" data-testid="finance-nav">
        <Pills
          value={vue}
          onChange={(v) => go({ vue: v })}
          items={[
            { value: 'accueil', label: 'Accueil' },
            { value: 'operations', label: 'Opérations' },
            { value: 'loyers', label: 'Loyers', count: m.lateTenants.length + callsToValidate },
            { value: 'proprietaires', label: 'Propriétaires', count: m.readyVirements },
            { value: 'mois', label: 'Fin de mois' },
          ]}
        />
      </div>

      <motion.div key={vue} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
        {vue === 'accueil' && <FinanceHome go={(v, sous, filtre) => go({ vue: v, sous, filtre })} />}
        {vue === 'operations' && <Operations key={cur.filtre ?? 'tout'} initial={(cur.filtre as OpState) ?? 'tout'} voir={cur.voir} go={(voir) => go({ vue: 'operations', voir })} />}
        {vue === 'loyers' && (
          <>
            {(cur.sous ?? 'echeances') === 'echeances' && <ObligationsPanel />}
            <div className="mb-5">
              <Seg
                value={cur.sous === 'impayes' || cur.sous === 'appels' || cur.sous === 'charges' ? cur.sous : 'echeances'}
                onChange={(x) => go({ vue: 'loyers', sous: x })}
                items={[
                  { value: 'echeances', label: 'Loyers du mois' },
                  { value: 'impayes', label: 'Retards et relances', count: m.lateTenants.length },
                  { value: 'appels', label: 'Appels de fonds', count: callsToValidate },
                  { value: 'charges', label: 'Régularisation des charges' },
                ]}
              />
            </div>
            {cur.sous === 'impayes' ? <Impayes /> : cur.sous === 'appels' ? <FundCallsView /> : cur.sous === 'charges' ? <Regularisation /> : <Echeances />}
          </>
        )}
        {vue === 'proprietaires' && (
          <>
            <div className="mb-5">
              <Seg
                value={cur.sous === 'releves' ? 'releves' : 'reversements'}
                onChange={(x) => go({ vue: 'proprietaires', sous: x })}
                items={[
                  { value: 'reversements', label: 'Reversements', count: m.readyVirements },
                  { value: 'releves', label: 'Relevés de gestion' },
                ]}
              />
            </div>
            {cur.sous === 'releves' ? <Moteur /> : <Reversements />}
          </>
        )}
        {vue === 'mois' && <MonthEnd tab={((cur.sous as MonthTab) ?? 'controles')} go={(t) => go({ vue: 'mois', sous: t })} />}
      </motion.div>
    </div>
  )
}

/** Recherche dans Finances : mène directement au bon écran, sans connaître l'organisation. */
const DESTS: { label: string; keys: string; to: Nav }[] = [
  { label: 'Opérations à classer', keys: 'operations classer banque mouvements releve rapprochement', to: { vue: 'operations', filtre: 'atraiter' } },
  { label: 'Justificatifs manquants', keys: 'justificatif piece facture manquant', to: { vue: 'operations', filtre: 'justif' } },
  { label: 'Comptes des biens (par lot)', keys: 'biens lots compte lot solde disponible', to: { vue: 'operations', voir: 'biens' } },
  { label: 'Loyers du mois', keys: 'loyers appels quittances echeances', to: { vue: 'loyers', sous: 'echeances' } },
  { label: 'Retards et relances', keys: 'retard relance impayes locataires', to: { vue: 'loyers', sous: 'impayes' } },
  { label: 'Appels de fonds aux propriétaires', keys: 'appels de fonds avance remboursement proprietaires', to: { vue: 'loyers', sous: 'appels' } },
  { label: 'Régularisation des charges', keys: 'charges regularisation', to: { vue: 'loyers', sous: 'charges' } },
  { label: 'Obligations légales (vacance, Journal de Monaco)', keys: 'obligations habitat vacance journal monaco declaration', to: { vue: 'loyers', sous: 'echeances' } },
  { label: 'Reversements aux propriétaires', keys: 'reversements virements proprietaires', to: { vue: 'proprietaires', sous: 'reversements' } },
  { label: 'Relevés de gestion des propriétaires', keys: 'releves comptes rendus gestion proprietaires crg', to: { vue: 'proprietaires', sous: 'releves' } },
  { label: 'Honoraires de l’agence', keys: 'honoraires revenus agence commissions', to: { vue: 'mois', sous: 'honoraires' } },
  { label: 'Contrôles du mois', keys: 'controles anomalies a verifier', to: { vue: 'mois', sous: 'controles' } },
  { label: 'TVA', keys: 'tva taxe declaration collectee deductible', to: { vue: 'mois', sous: 'tva' } },
  { label: 'Clôturer le mois', keys: 'cloture mois periode', to: { vue: 'mois', sous: 'cloture' } },
  { label: 'Documents pour le comptable', keys: 'documents exports fec grand livre balance comptable cabinet', to: { vue: 'mois', sous: 'documents' } },
]
const fold = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
function FinanceSearch({ go }: { go: (n: Nav) => void }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const words = fold(q).split(/\s+/).filter(Boolean)
  const hits = words.length ? DESTS.filter((d) => words.every((w) => fold(`${d.label} ${d.keys}`).includes(w))).slice(0, 6) : []
  const pick = (d: (typeof DESTS)[number]) => (go(d.to), setQ(''), setOpen(false))
  return (
    <div className="relative w-full sm:w-[280px]" data-testid="finance-search">
      <Search size={15} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-faint" />
      <input
        value={q}
        onChange={(e) => (setQ(e.target.value), setOpen(true))}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => e.key === 'Enter' && hits[0] && pick(hits[0])}
        placeholder="Rechercher : TVA, relances, comptable…"
        className="h-10 w-full rounded-full border border-line bg-white pr-4 pl-9 text-[13.5px] outline-none focus:border-brand"
      />
      <AnimatePresence>
        {open && hits.length > 0 && (
          <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} className="absolute top-12 right-0 left-0 z-30 rounded-2xl bg-white p-1.5 shadow-[var(--shadow-float)] ring-1 ring-line">
            {hits.map((d) => (
              <button key={d.label} onMouseDown={() => pick(d)} className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13.5px] hover:bg-frost">
                {d.label}
                <ChevronRight size={14} className="text-faint" />
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

