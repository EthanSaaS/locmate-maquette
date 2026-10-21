import { motion } from 'motion/react'
import { ArrowRight, Check, Minus, X } from 'lucide-react'
import { INCLUDED_LOTS, PLANS, PLAN_ORDER, PRICING, perLot, priceFor, type PlanId } from '../lib/access'
import { useStore } from '../store/store'
import { Button, Symbol, Wordmark, cn } from '../ui/kit'

/** Première page : les trois offres, leur prix selon la taille du portefeuille, puis la souscription. */
const money = (n: number) => `${n.toLocaleString('fr-FR', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })} €`
const money2 = (n: number) => `${n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`

/** Lecture comparée : quelle offre couvre quoi (présence réelle dans le produit). */
const COMPARE: { label: string; plans: PlanId[] }[] = [
  { label: 'Carte, immeubles, étages et logements', plans: ['centraliser', 'automatiser', 'connecter'] },
  { label: 'Loyers, charges, quittances et comptabilité locative', plans: ['centraliser', 'automatiser', 'connecter'] },
  { label: 'Import des relevés bancaires et rapprochement', plans: ['centraliser', 'automatiser', 'connecter'] },
  { label: 'Documents et import des baux existants', plans: ['centraliser', 'automatiser', 'connecter'] },
  { label: 'Génération assistée des baux monégasques', plans: ['automatiser', 'connecter'] },
  { label: 'Portails et application locataire, propriétaire', plans: ['automatiser', 'connecter'] },
  { label: 'Incidents avec photos, messagerie, notifications', plans: ['automatiser', 'connecter'] },
  { label: 'Relances automatisées', plans: ['automatiser', 'connecter'] },
  { label: 'États des lieux et visites sur téléphone', plans: ['automatiser', 'connecter'] },
  { label: 'Portail artisan : devis, dates, comptes rendus, factures', plans: ['connecter'] },
  { label: 'Validation des devis par les propriétaires', plans: ['connecter'] },
  { label: 'Dossiers sinistres et espace assureur', plans: ['connecter'] },
  { label: 'Espace et exports pour le cabinet comptable', plans: ['connecter'] },
  { label: 'Portefeuilles et tâches par collaborateur', plans: ['connecter'] },
]

export default function Landing() {
  const offer = useStore((s) => s.offer)
  const setOffer = useStore((s) => s.setOffer)
  const setAuthView = useStore((s) => s.setAuthView)
  const lots = offer.lots
  const setLots = (n: number) => setOffer({ lots: Math.max(1, Math.min(300, Math.round(n) || 1)) })
  const choose = (plan: PlanId) => {
    setOffer({ plan })
    setAuthView('signup')
  }
  const goOffers = () => document.getElementById('offres')?.scrollIntoView({ behavior: 'smooth' })

  return (
    <div className="luminous min-h-full">
      <header className="sticky top-0 z-20 border-b border-white/60 bg-white/70 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1180px] items-center justify-between px-4 md:px-6">
          <span className="flex items-center gap-2.5">
            <Symbol size={30} />
            <Wordmark className="text-[19px]" />
          </span>
          <nav className="flex items-center gap-2 md:gap-5">
            <button onClick={goOffers} className="rounded-full px-3 py-2 text-[14px] font-semibold text-body hover:text-ink">
              Offres
            </button>
            <Button size="sm" onClick={() => setAuthView('login')}>
              Se connecter
            </Button>
          </nav>
        </div>
      </header>

      {/* Hero + simulateur */}
      <section className="mx-auto max-w-[1180px] px-4 pt-12 pb-6 md:px-6 md:pt-16">
        <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_1fr]">
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <div className="text-[13px] font-semibold tracking-wide text-brand uppercase">Gestion locative · Monaco</div>
            <h1 className="mt-3 text-[36px] leading-[1.08] font-bold tracking-[-0.035em] md:text-[50px]">
              Moins de recherches, moins d’appels, moins de relances.
            </h1>
            <p className="mt-5 max-w-[540px] text-[16.5px] leading-relaxed text-body">
              LocMate réunit vos biens, vos loyers et votre comptabilité, répond à vos locataires et propriétaires à votre place, et fait avancer les devis et interventions avec les artisans.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Button variant="brand" size="lg" iconRight={<ArrowRight size={17} />} onClick={goOffers}>
                Voir les offres
              </Button>
              <button onClick={() => setAuthView('login')} className="text-[14px] font-semibold text-muted hover:text-ink">
                Déjà client ? Se connecter
              </button>
            </div>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55, delay: 0.08 }} className="glass rounded-[28px] p-6 md:p-7" data-testid="simulator">
            <div className="flex items-end justify-between gap-4">
              <div>
                <div className="text-[13px] font-semibold text-muted">Combien de lots gérez-vous ?</div>
                <div className="mt-1 flex items-baseline gap-2">
                  <input
                    type="number"
                    min={1}
                    max={300}
                    value={lots}
                    onChange={(e) => setLots(+e.target.value)}
                    aria-label="Nombre de lots"
                    className="num w-[92px] rounded-xl border border-line bg-white px-3 py-1.5 text-[28px] font-bold tracking-[-0.03em] outline-none focus:border-brand"
                  />
                  <span className="text-[15px] font-semibold text-muted">lots</span>
                </div>
              </div>
            </div>
            <input type="range" min={1} max={300} value={lots} onChange={(e) => setLots(+e.target.value)} aria-label="Curseur du nombre de lots" className="mt-5 w-full accent-[#1f6bff]" />
            <div className="mt-1 flex justify-between text-[11.5px] text-faint">
              <span>1</span>
              <span>100</span>
              <span>200</span>
              <span>300</span>
            </div>
            <div className="mt-5 space-y-2">
              {PLAN_ORDER.map((k) => (
                <button key={k} onClick={() => choose(k)} className={cn('flex w-full items-center gap-3 rounded-2xl border bg-white px-4 py-3 text-left transition hover:border-brand', k === 'automatiser' ? 'border-brand/50 shadow-[0_0_0_3px_rgba(31,107,255,0.10)]' : 'border-line')}>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-[14.5px] font-bold">
                      {PLANS[k].label}
                      {k === 'automatiser' && <span className="rounded-full bg-frost px-2 py-0.5 text-[10.5px] font-bold whitespace-nowrap text-electric"><span className="hidden sm:inline">Notre recommandation</span><span className="sm:hidden">Recommandé</span></span>}
                    </span>
                    <span className="block text-[12.5px] text-muted">{PLANS[k].tagline}</span>
                  </span>
                  <span className="text-right">
                    <span className="num block text-[18px] font-bold tracking-[-0.02em]" data-testid={`price-${k}`}>
                      {money(priceFor(k, lots))} <span className="text-[11.5px] font-medium text-muted">HT/mois</span>
                    </span>
                    <span className="num block text-[12px] text-muted">soit {money2(perLot(k, lots))} par lot</span>
                  </span>
                </button>
              ))}
            </div>
            <p className="mt-4 text-[12.5px] text-muted">
              {INCLUDED_LOTS} lots inclus. Votre tarif s’adapte à la taille de votre portefeuille.
            </p>
          </motion.div>
        </div>
      </section>

      {/* Offres détaillées */}
      <section id="offres" className="mx-auto max-w-[1180px] scroll-mt-20 px-4 py-12 md:px-6">
        <h2 className="text-[28px] font-bold tracking-[-0.03em] md:text-[34px]">Trois offres, selon ce que vous voulez arrêter de faire.</h2>
        <p className="mt-2 text-[15px] text-muted">
          Prix pour <b className="text-ink">{lots} lots</b>, hors taxes, par mois. Chaque offre comprend la précédente.
        </p>
        <div className="mt-8 grid gap-5 lg:grid-cols-3">
          {PLAN_ORDER.map((k) => (
            <PlanCard key={k} plan={k} lots={lots} onChoose={() => choose(k)} />
          ))}
        </div>
      </section>

      {/* Comparaison */}
      <section className="mx-auto max-w-[1180px] px-4 pb-12 md:px-6">
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-[13.5px]">
              <thead>
                <tr className="border-b border-line bg-mist/60">
                  <th className="px-5 py-3.5 text-left font-semibold text-muted">Comparer</th>
                  {PLAN_ORDER.map((k) => (
                    <th key={k} className={cn('px-4 py-3.5 text-center font-bold', k === 'automatiser' && 'text-brand')}>
                      {PLANS[k].label}
                      <div className="num text-[12px] font-medium text-muted">{money(priceFor(k, lots))}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {COMPARE.map((r) => (
                  <tr key={r.label} className="border-b border-line last:border-0">
                    <td className="px-5 py-3">{r.label}</td>
                    {PLAN_ORDER.map((k) => (
                      <td key={k} className="px-4 py-3 text-center">
                        {r.plans.includes(k) ? <Check size={16} strokeWidth={3} className="mx-auto text-brand" /> : <Minus size={16} className="mx-auto text-line-strong" />}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr className="bg-mist/40">
                  <td className="px-5 py-3 text-muted">Lot supplémentaire au-delà de {INCLUDED_LOTS}</td>
                  {PLAN_ORDER.map((k) => (
                    <td key={k} className="num px-4 py-3 text-center font-semibold">
                      {money2(PRICING[k].extra)}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Appel final */}
      <section className="mx-auto max-w-[1180px] px-4 pb-16 md:px-6">
        <div className="flex flex-col items-start justify-between gap-5 rounded-[28px] bg-navy p-7 text-white md:flex-row md:items-center md:p-9">
          <div>
            <div className="text-[22px] font-bold tracking-[-0.02em] md:text-[26px]">Automatiser, pour {lots} lots : {money(priceFor('automatiser', lots))} HT par mois.</div>
            <div className="mt-1 text-[14px] text-white/70">Vos locataires et propriétaires suivent leurs demandes sans vous appeler. Vous gardez les décisions.</div>
          </div>
          <Button variant="brand" size="lg" iconRight={<ArrowRight size={17} />} onClick={() => choose('automatiser')}>
            Choisir Automatiser
          </Button>
        </div>
        <p className="mt-6 text-center text-[12px] text-faint">Maquette de démonstration · tarifs indicatifs hors taxes · aucun paiement n’est réalisé.</p>
      </section>
    </div>
  )
}

function PlanCard({ plan, lots, onChoose }: { plan: PlanId; lots: number; onChoose: () => void }) {
  const p = PLANS[plan]
  const reco = plan === 'automatiser'
  return (
    <div data-testid={`card-${plan}`} className={cn('relative flex flex-col rounded-[26px] border bg-white p-6 md:p-7', reco ? 'border-brand shadow-[0_0_0_4px_rgba(31,107,255,0.12),var(--shadow-card)] lg:-mt-3 lg:mb-3' : 'border-line shadow-[var(--shadow-card)]')}>
      {reco && <span className="btn-brand absolute -top-3 left-6 rounded-full px-3 py-1 text-[11.5px] font-bold text-white">Notre recommandation</span>}
      <div className="text-[13px] font-semibold text-muted">{p.tagline}</div>
      <div className="mt-1 text-[24px] font-bold tracking-[-0.02em]">{p.label}</div>
      <div className="mt-3 flex items-baseline gap-1.5">
        <span className="num text-[34px] font-bold tracking-[-0.035em]">{money(priceFor(plan, lots))}</span>
        <span className="text-[13px] text-muted">HT / mois</span>
      </div>
      <div className="num text-[12.5px] text-muted">
        {lots} lots · soit {money2(perLot(plan, lots))} par lot
      </div>
      <p className="mt-5 text-[15px] leading-snug font-semibold text-ink">{p.hook}</p>
      <div className="mt-3 space-y-2 text-[13.5px] leading-relaxed text-body">
        {p.description.map((d) => (
          <p key={d}>{d}</p>
        ))}
      </div>

      <div className="mt-6 text-[12px] font-bold tracking-wide text-muted uppercase">Ce que vous n’avez plus à faire</div>
      <ul className="mt-2.5 space-y-2">
        {p.noMore.map((t) => (
          <li key={t} className="flex gap-2.5 text-[13.5px] leading-snug">
            <span className="mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-crit-bg text-crit">
              <X size={11} strokeWidth={3} />
            </span>
            {t}
          </li>
        ))}
      </ul>

      <div className="mt-6 text-[12px] font-bold tracking-wide text-muted uppercase">Ce que vous obtenez</div>
      {p.includesPrevious && <div className="mt-2.5 rounded-xl bg-frost/60 px-3 py-2 text-[13px] font-semibold text-electric">Tout ce qui est inclus dans {PLANS[p.includesPrevious].label}, plus :</div>}
      <ul className="mt-2.5 space-y-2">
        {p.gets.map((t) => (
          <li key={t} className="flex gap-2.5 text-[13.5px] leading-snug">
            <Check size={15} strokeWidth={3} className="mt-0.5 shrink-0 text-brand" />
            {t}
          </li>
        ))}
      </ul>

      {p.notIncluded && <p className="mt-4 text-[12.5px] text-faint">{p.notIncluded}</p>}
      <p className="mt-6 flex-1 text-[14px] leading-snug font-semibold text-ink">{p.benefit}</p>
      <Button variant={reco ? 'brand' : 'secondary'} size="lg" className="mt-6 w-full" iconRight={<ArrowRight size={17} />} onClick={onChoose}>
        Choisir {p.label}
      </Button>
    </div>
  )
}
