import { AnimatePresence, motion } from 'motion/react'
import { Check, Play, X } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PLANS, type PlanId } from '../lib/access'
import { useMe, useStore } from '../store/store'
import { cn } from './kit'

/**
 * Mode démonstration : trois parcours commerciaux réellement cliquables, sur les vraies pages.
 * Réservé à un administrateur ; change l'offre de l'agence le temps de la démo, sans toucher aux données.
 */
type Step = { t: string; d: string; to: string }
const SCENARIOS: { plan: PlanId; title: string; steps: Step[] }[] = [
  {
    plan: 'essential',
    title: 'Gérer son patrimoine',
    steps: [
      { t: 'La carte', d: 'Tout le portefeuille, colorié selon ce qui demande une action.', to: '/' },
      { t: 'Ouvrir un immeuble', d: 'Le Port Lumière, étage par étage, avec ses parties communes.', to: '/immeubles/b-port' },
      { t: 'Le dossier d’un logement', d: 'Lot 4B : bail, loyer partiel, documents, historique.', to: '/biens/port-4B' },
      { t: 'La comptabilité', d: 'Relevé propriétaire recalculé, contrôles, corrections tracées.', to: '/argent?vue=calculs' },
      { t: 'Importer un relevé', d: 'Rapprochement des virements à partir du fichier de la banque.', to: '/argent' },
    ],
  },
  {
    plan: 'automate',
    title: 'Un incident, de bout en bout',
    steps: [
      { t: 'Le locataire déclare', d: 'Dans son portail : « Un problème dans le logement ? », catégorie, photo.', to: '/app-locataire' },
      { t: 'L’agence le reçoit', d: 'L’incident arrive dans Interventions, sur la carte et dans la fiche du logement.', to: '/interventions' },
      { t: 'Devis et validation', d: 'Ouvrez « Chaudière en panne » : devis reçus, demandez la validation du propriétaire.', to: '/interventions?id=i2' },
      { t: 'Le propriétaire valide', d: 'Dans son espace, il voit le devis et répond.', to: '/espace/o4' },
      { t: 'Relance d’un loyer', d: 'Lot 4B : paiement partiel détecté, relance préparée, suivi.', to: '/biens/port-4B' },
    ],
  },
  {
    plan: 'performance',
    title: 'Du prospect au bien géré',
    steps: [
      { t: 'Le prospect', d: 'M. Lindgren, un 4 pièces au Royal Charlotte (Monte-Carlo) : la visite est prévue aujourd’hui.', to: '/growth?p=pr5' },
      { t: 'La visite sur téléphone', d: 'Lot 9A, photos, état, loyer envisagé : 4 étapes, enregistrées au fil de l’eau.', to: '/visite/nouvelle?prospect=pr5' },
      { t: 'Fiche PDF et proposition', d: 'En fin de visite : « Préparer la proposition », pré-remplie avec la visite.', to: '/growth?p=pr5' },
      { t: 'Mandat signé → portefeuille', d: 'Préparez le mandat, importez le scan signé, puis « Ajouter au portefeuille de gestion ».', to: '/growth?p=pr5' },
      { t: 'Le bien sur la carte', d: 'Le Royal Charlotte, 9e étage : le lot 9A est géré, prêt pour le bail.', to: '/immeubles/b-charlotte' },
      { t: 'L’équipe', d: 'Mon espace, boîte commune, portefeuilles.', to: '/equipe' },
    ],
  },
]

export function DemoGuide() {
  const nav = useNavigate()
  const me = useMe()
  const loggedIn = useStore((s) => s.loggedIn)
  const onboarded = useStore((s) => s.onboarded)
  const setPlan = useStore((s) => s.setPlan)
  const plan = useStore((s) => s.agency.plan)
  const aurOwner = useStore((s) => s.lots.find((l) => l.id === 'aurore-1A')?.ownerId)
  const [open, setOpen] = useState(false)
  const [sc, setSc] = useState(0)
  const [done, setDone] = useState<string[]>([])
  if (!loggedIn || !onboarded || me.role !== 'admin') return null
  const s = SCENARIOS[sc]
  const go = (st: Step, i: number) => {
    if (plan !== s.plan) setPlan(s.plan)
    setDone((d) => [...new Set([...d, `${sc}-${i}`])])
    nav(st.to === '/espace/o4' && aurOwner ? `/espace/${aurOwner}` : st.to)
  }
  return (
    <>
      <button onClick={() => setOpen(!open)} className="fixed bottom-5 left-5 z-[80] flex h-11 items-center gap-2 rounded-full bg-navy px-4 text-[13.5px] font-semibold text-white shadow-[0_14px_30px_-12px_rgba(11,21,48,0.6)]">
        <Play size={14} /> Démo
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} className="fixed bottom-20 left-5 z-[80] w-[360px] max-w-[calc(100vw-40px)] rounded-[24px] bg-white p-5 shadow-[0_30px_80px_-20px_rgba(11,21,48,0.45)] ring-1 ring-line">
            <div className="flex items-center justify-between">
              <div className="text-[15px] font-bold">Parcours de démonstration</div>
              <button onClick={() => setOpen(false)} className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-mist">
                <X size={16} />
              </button>
            </div>
            <div className="mt-3 flex gap-1 rounded-full bg-mist p-1">
              {SCENARIOS.map((x, i) => (
                <button key={x.plan} onClick={() => setSc(i)} className={cn('flex-1 rounded-full py-1.5 text-[12px] font-semibold', sc === i ? 'bg-navy text-white' : 'text-body')}>
                  {PLANS[x.plan].label}
                </button>
              ))}
            </div>
            <div className="mt-4 text-[13px] font-semibold text-brand">{s.title}</div>
            <div className="mt-2 space-y-1.5">
              {s.steps.map((st, i) => {
                const ok = done.includes(`${sc}-${i}`)
                return (
                  <button key={st.t} onClick={() => go(st, i)} className="flex w-full items-start gap-3 rounded-2xl px-2.5 py-2 text-left hover:bg-mist">
                    <span className={cn('mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11.5px] font-bold', ok ? 'bg-brand text-white' : 'bg-frost text-brand')}>{ok ? <Check size={12} strokeWidth={3} /> : i + 1}</span>
                    <span>
                      <span className="block text-[13.5px] font-semibold">{st.t}</span>
                      <span className="block text-[12px] leading-snug text-muted">{st.d}</span>
                    </span>
                  </button>
                )
              })}
            </div>
            <p className="mt-3 text-[11.5px] text-faint">Données fictives. Signatures, paiements, e-mails et banque sont simulés et signalés comme tels.</p>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
