import { AnimatePresence, motion } from 'motion/react'
import { Check, Play, X } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PLANS, type PlanId } from '../lib/access'
import { useMe, useStore } from '../store/store'
import { cn } from './kit'

/**
 * Mode démonstration : cinq scénarios Automate reliés entre eux, sur les vraies pages (plus le parcours Growth de l'offre Performance).
 * Réservé à un administrateur ; change l'offre de l'agence le temps de la démo, sans toucher aux données.
 */
type Step = { t: string; d: string; to: string }
const SCENARIOS: { plan: PlanId; short: string; title: string; steps: Step[] }[] = [
  {
    plan: 'automate',
    short: '1 · Fuite',
    title: 'Une fuite d’eau, de bout en bout',
    steps: [
      { t: 'La locataire signale', d: 'Anna Lindqvist (Hélios 5B) : « Signaler un problème », fuite, photos.', to: '/app-locataire' },
      { t: 'L’agence est prévenue', d: 'L’incident arrive dans Incidents, avec sa prochaine action et une suggestion basée sur l’historique.', to: '/interventions' },
      { t: 'Devis, prestataire, intervention', d: 'Ouvrez l’incident : devis, validation, fiche d’intervention (copier ou PDF).', to: '/interventions' },
      { t: 'Le propriétaire valide', d: 'Dans son application, le devis attend sa décision.', to: '/espace/o1' },
      { t: 'Tout est tracé sur le bien', d: 'Historique technique : entreprises, devis, factures, problèmes récurrents.', to: '/biens/helios-5B?tab=incidents' },
    ],
  },
  {
    plan: 'automate',
    short: '2 · Visite',
    title: 'Visiter un bien et le créer',
    steps: [
      { t: 'Nouvelle visite', d: 'Depuis le téléphone : nouveau bien, propriétaire, type de visite.', to: '/visite/nouvelle' },
      { t: 'Photos par pièce, dictée', d: 'Caractéristiques, photos rangées par pièce, observations dictées.', to: '/visite/nouvelle' },
      { t: 'Le bien sur la carte', d: 'Après « Terminer et créer la fiche du bien » : statut En préparation.', to: '@lastLotMap' },
    ],
  },
  {
    plan: 'automate',
    short: '3 · Bail',
    title: 'Proposition et bail sans ressaisie',
    steps: [
      { t: 'La fiche du bien créé', d: 'Tout ce qui a été saisi pendant la visite est déjà là.', to: '@lastLot' },
      { t: 'Proposition de location', d: '« Préparer une proposition de location » : PDF prêt, conditions à confirmer.', to: '@lastLot' },
      { t: 'Le contrat de bail', d: 'Régime, pièce d’identité du locataire, champs manquants vérifiés, relecture obligatoire.', to: '@lastLease' },
    ],
  },
  {
    plan: 'automate',
    short: '4 · Argent',
    title: 'Relevés, factures, comptabilité automatique',
    steps: [
      { t: 'L’essentiel', d: 'Encaissé, reste dû, retards, échéances, honoraires. Un paiement reçu ? « Déclarer » : confirmé au prochain relevé.', to: '/argent' },
      { t: 'Importer une facture', d: 'Comptabilité → Flux & opérations → « Importer une facture » : lue, associée au bien, comptabilisée.', to: '/argent?vue=compta' },
      { t: 'Importer un relevé', d: 'Aperçu, doublons écartés, soldes contrôlés, paiements reconnus. Le règlement de la facture est rapproché.', to: '/argent?vue=compta' },
      { t: 'Contrôles & révision', d: 'Seulement les exceptions : mouvements à identifier, pièces manquantes. Révision guidée du mois.', to: '/argent?vue=compta' },
      { t: 'Reversements', d: 'Approuver, saisir dans sa banque, confirmation automatique par le relevé suivant. Aucun virement exécuté par LocMate.', to: '/argent?vue=reversements' },
      { t: 'Relevés propriétaires', d: 'Un propriétaire, son relevé en cascade : encaissé → déductions → net. Contrôles et corrections à un clic.', to: '/argent?vue=calculs' },
      { t: 'Revenus de l’agence', d: 'Ce que l’agence a gagné, ce qu’il lui reste, et les actions du mois (facture, transfert, TVA).', to: '/argent?vue=agence' },
      { t: 'TVA', d: 'Collectée − déductible = nette, pour l’agence et pour chaque propriétaire. Vérifier, valider, déclarer.', to: '/argent?vue=compta&espace=comptes&sous=tva' },
      { t: 'Cabinet comptable', d: 'Inviter le cabinet, répondre à ses questions. Il récupère tout seul.', to: '/argent?vue=compta&espace=comptes&sous=exports' },
      { t: 'L’espace du comptable', d: 'Pack complet au format ACD, Quadra, Sage, Pennylane, Dext, FEC ou Excel.', to: '/comptable/cab-demo-7f3k' },
    ],
  },
  {
    plan: 'automate',
    short: '5 · Mobile',
    title: 'Trois applications, leurs notifications',
    steps: [
      { t: 'Démo des notifications', d: 'Agence, locataire, propriétaire : écran verrouillé et centre de notifications.', to: '/demo-mobile' },
      { t: 'Application agence', d: 'La même carte, les incidents à faire avancer, nouvelle visite.', to: '/mobile' },
      { t: 'Application locataire', d: 'Signaler, suivre sa demande, ses quittances.', to: '/app-locataire' },
      { t: 'Application propriétaire', d: 'Loyers, virements, devis à valider.', to: '/espace/o1' },
    ],
  },
  {
    plan: 'automate',
    short: '6 · Artisan',
    title: 'Incident de bout en bout, avec l’artisan',
    steps: [
      { t: 'Prendre en charge', d: 'Incident « Volet roulant bloqué » : une seule action proposée, puis « Envoyer à un artisan ».', to: '/interventions?id=i3' },
      { t: 'Le portail de l’artisan', d: 'Ordre d’intervention, devis ligne par ligne (HT, TVA, TTC), sans compte.', to: '@lastLink' },
      { t: 'Créneaux croisés', d: 'L’artisan choisit parmi les disponibilités données par la locataire.', to: '@lastLink' },
      { t: 'Accepter et confirmer', d: 'Dans LocMate : « Accepter le devis », puis « Confirmer le rendez-vous ».', to: '/interventions?id=i3' },
      { t: 'Tout le monde est prévenu', d: 'Notifications locataire et propriétaire.', to: '/demo-mobile?lot=charles-1B' },
      { t: 'Fin des travaux', d: 'Photos avant/après, bon signé par l’occupant, facture jointe.', to: '@lastLink' },
      { t: 'Clôture', d: 'Facture préremplie, imputation, comptabilité et historique du bien à jour.', to: '/interventions?id=i3' },
    ],
  },
  {
    plan: 'automate',
    short: '7 · Assurance',
    title: 'Un sinistre pris en charge par l’assurance',
    steps: [
      { t: 'Déclarer le sinistre', d: 'Infiltration à l’Hélios 6B : « Déclarer à l’assurance » (assurance du locataire).', to: '/interventions?id=i1' },
      { t: 'L’espace assureur', d: 'Numéro de sinistre, expert, estimation, décision et franchise, indemnisation.', to: '@lastClaim' },
      { t: 'Retour dans LocMate', d: 'Le dossier assurance se met à jour dans l’incident ; l’estimation peut servir de devis.', to: '/interventions?id=i1' },
    ],
  },
  {
    plan: 'performance',
    short: 'Growth',
    title: 'Offre Performance : du prospect au bien géré',
    steps: [
      { t: 'Le prospect', d: 'M. Lindgren, un 4 pièces au Royal Charlotte : visite prévue aujourd’hui.', to: '/growth?p=pr5' },
      { t: 'La visite rattachée', d: 'Lot 9A : la visite alimente la proposition et le mandat.', to: '/visite/nouvelle?prospect=pr5' },
      { t: 'Mandat signé → portefeuille', d: 'Préparez le mandat, importez le scan signé, puis ajoutez au portefeuille.', to: '/growth?p=pr5' },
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
  const lastLot = useStore((s) => s.visits.find((v) => v.lotId)?.lotId)
  const lastLink = useStore((s) => s.artisanLinks.find((l) => l.status === 'actif' && l.ticketId === 'i3')?.token)
  const lastClaim = useStore((s) => s.tickets.find((t) => t.id === 'i1')?.insurance?.token)
  const [open, setOpen] = useState(false)
  const [sc, setSc] = useState(0)
  const [done, setDone] = useState<string[]>([])
  if (!loggedIn || !onboarded || me.role !== 'admin') return null
  const s = SCENARIOS[sc]
  const go = (st: Step, i: number) => {
    if (plan !== s.plan) setPlan(s.plan)
    setDone((d) => [...new Set([...d, `${sc}-${i}`])])
    const to = st.to === '@lastClaim' ? (lastClaim ? `/assurance/${lastClaim}` : '/interventions?id=i1') : st.to === '@lastLink' ? (lastLink ? `/intervention/${lastLink}` : '/interventions?id=i3&tab=artisan') : st.to === '@lastLot' ? (lastLot ? `/biens/${lastLot}` : '/visite/nouvelle') : st.to === '@lastLotMap' ? (lastLot ? `/?focus=${lastLot}` : '/') : st.to === '@lastLease' ? `/bail${lastLot ? `?lot=${lastLot}` : ''}` : st.to
    nav(to)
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
            <div className="mt-3 grid grid-cols-3 gap-1 rounded-[16px] bg-mist p-1">
              {SCENARIOS.map((x, i) => (
                <button key={x.short} onClick={() => setSc(i)} className={cn('rounded-xl py-1.5 text-[12px] font-semibold', sc === i ? 'bg-navy text-white' : 'text-body')}>
                  {x.short}
                </button>
              ))}
            </div>
            <div className="mt-4 flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold text-brand">{s.title}</span>
              <span className="shrink-0 rounded-full bg-frost px-2 py-0.5 text-[10.5px] font-bold text-electric">{PLANS[s.plan].label}</span>
            </div>
            {sc === 5 && !lastLink && <div className="mt-2 rounded-xl bg-warn-bg px-3 py-2 text-[12px] text-body">Commencez par l’étape 1 : le lien généré sera ouvert aux étapes suivantes.</div>}
            {sc === 2 && !lastLot && <div className="mt-2 rounded-xl bg-warn-bg px-3 py-2 text-[12px] text-body">Faites d’abord le scénario 2 : le bien créé pendant la visite sera repris ici.</div>}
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
