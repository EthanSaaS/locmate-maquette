import { AnimatePresence, motion } from 'motion/react'
import { Check, Play, X } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PLANS, PLAN_ORDER, type PlanId } from '../lib/access'
import { useMe, useStore } from '../store/store'
import { cn } from './kit'

/**
 * Mode démonstration : des scénarios rangés par offre (Centraliser, Automatiser, Connecter), sur les vraies pages.
 * Réservé à un administrateur ; bascule l'offre de l'agence le temps du scénario, sans toucher aux données.
 */
type Step = { t: string; d: string; to: string }
const SCENARIOS: { id: string; plan: PlanId; short: string; title: string; steps: Step[] }[] = [
  {
    id: 'centraliser',
    plan: 'centraliser',
    short: 'Retrouver',
    title: 'Tout retrouver au même endroit',
    steps: [
      { t: 'La carte du portefeuille', d: 'Quartier, immeuble, étage, logement : ce qui demande une action ressort en couleur.', to: '/' },
      { t: 'La fiche d’un immeuble', d: 'Façade étage par étage, parties communes, documents.', to: '/immeubles/b-helios' },
      { t: 'La fiche d’un logement', d: 'Bail, loyers, documents, historique. Pas de portail ni de messagerie dans cette offre.', to: '/biens/helios-5B' },
      { t: 'L’accueil des finances', d: 'Trois chiffres et la liste de ce qu’il faut faire, dans l’ordre.', to: '/argent' },
      { t: 'Importer un relevé', d: 'Opérations → « Importer un relevé » : paiements reconnus, doublons écartés, propositions de classement à valider.', to: '/argent?vue=operations' },
    ],
  },
  {
    id: 'argent',
    plan: 'centraliser',
    short: 'Finances',
    title: 'Finances et comptabilité · tout le processus',
    steps: [
      { t: 'Importer le relevé', d: 'Accueil : le relevé au 13 oct. est arrivé. « Importer le relevé » puis « Utiliser le relevé de démonstration » : LocMate lit 112 lignes et en reconnaît 108 seul.', to: '/argent' },
      { t: 'Ce qui demande votre attention', d: 'Ce qui découle du relevé : prêt à valider, à traiter dans Opérations, en attente d’un tiers. Rien ne bloque. Une fois tout traité, le tableau de bord remonte.', to: '/argent' },
      { t: 'Tout valider', d: '« Prêt à valider » : un clic rapproche les correspondances sûres. Opérations et comptabilité se mettent à jour.', to: '/argent' },
      { t: 'Traiter, une par une', d: '« À traiter » › Traiter : le panneau de MARTIN IMMOBILIER s’ouvre (loyer ou dépôt ?). Rapprocher, puis « Suivante ». « Joindre » ouvre la facture sans justificatif.', to: '/argent' },
      { t: 'Opérations, le registre', d: 'Toutes les lignes du relevé, factures et paiements attendus. En haut : lignes rapprochées et écart à 0 €.', to: '/argent?vue=operations' },
      { t: 'Le détail d’une opération', d: 'Cliquer une ligne : étapes, libellé de la banque, rapprochements proposés, compte d’attente, écritures repliées.', to: '/argent?vue=operations&filtre=atraiter' },
      { t: 'Factures', d: 'Déposer plusieurs factures à la fois : LocMate lit le fournisseur, le montant, propose le bien et la répartition.', to: '/argent?vue=operations&voir=factures' },
      { t: 'Par bien', d: 'Le compte de chaque lot : encaissé, charges, à appeler, disponible pour le propriétaire.', to: '/argent?vue=operations&voir=biens' },
      { t: 'Relevés et règles', d: 'Les relevés importés (suite vérifiée) et les règles apprises en cochant « Mémoriser ».', to: '/argent?vue=operations&voir=releves' },
      { t: 'La fréquence des relevés', d: 'Paramètres › Relances : chaque jour, semaine ou mois. Choisir « Chaque jour » : l’accueil affiche « Relevé à importer ». Aucune relance au-delà de la date couverte.', to: '/parametres?section=relances' },
      { t: 'La comptabilité dans la fiche du bien', d: 'Hélios 5B › Comptabilité : le bail en une ligne, mouvements, écritures par journal, factures, appels de fonds.', to: '/biens/helios-5B?tab=paiements' },
      { t: 'Loyers et rythme du bail', d: 'Loyers du mois : mensuel ou trimestriel, mois couverts, un seul mois payé repéré. Lien « Comment sont gérés les loyers trimestriels ? ».', to: '/argent?vue=loyers' },
      { t: 'Le compte d’un locataire', d: 'Recherche des Finances : taper « Bellandi ». Extrait de compte, rythme, dépôt, relances, rappel en un clic.', to: '/argent?vue=loyers' },
      { t: 'Relances, appels de fonds, dépôts, charges', d: 'Les sous-onglets de Loyers : retards et relances avec PDF, appels de fonds, dépôts à rendre, régularisation annuelle.', to: '/argent?vue=loyers&sous=impayes' },
      { t: 'Propriétaires', d: 'Reversements prêts à saisir dans votre banque (aucun virement exécuté), puis relevés de gestion (CRG).', to: '/argent?vue=proprietaires&sous=reversements' },
      { t: 'Fin de mois', d: 'Contrôles, honoraires par mandat, TVA, documents pour le comptable.', to: '/argent?vue=mois&sous=honoraires' },
      { t: 'Rapprochement du mois', d: 'Pas de mois figé : on valide le rapprochement, ce qui n’est pas lettré reste ouvert, en alerte, jusqu’au relevé suivant.', to: '/argent?vue=mois&sous=cloture' },
      { t: 'Le bilan du mois', d: 'L’accueil affiche le bilan d’octobre : chiffres définitifs, trois mois, reporté, documents. « Rouvrir (démo) » pour rejouer.', to: '/argent' },
    ],
  },

  {
    id: 'fuite',
    plan: 'automatiser',
    short: 'Fuite',
    title: 'Une fuite d’eau, sans appels inutiles',
    steps: [
      { t: 'La locataire signale', d: 'Anna Lindqvist (Hélios 5B) : « Signaler un problème », fuite, photos.', to: '/app-locataire' },
      { t: 'L’agence est prévenue', d: 'L’incident arrive dans Incidents avec la prochaine action.', to: '/interventions' },
      { t: 'Devis et rendez-vous', d: 'Enregistrer le devis reçu de l’artisan, fixer le rendez-vous : la locataire suit chaque étape.', to: '/interventions' },
      { t: 'Le propriétaire est informé', d: 'Dans son espace : l’incident, son avancement, ses documents.', to: '/espace/o1' },
      { t: 'Tout est tracé sur le bien', d: 'Historique technique : entreprises, devis, factures, problèmes récurrents.', to: '/biens/helios-5B?tab=incidents' },
    ],
  },
  {
    id: 'edl',
    plan: 'automatiser',
    short: 'État des lieux',
    title: 'Sortie d’un locataire, du logement aux échéances',
    steps: [
      { t: 'État des lieux de sortie', d: 'Cap Fleuri 4A : l’entrée de décembre 2024 est retrouvée, photos et observations pièce par pièce.', to: '/edl/nouveau?kind=sortie&lot=cap-4A' },
      { t: 'Comparer, signer, archiver', d: 'Un toucher par élément, photo avant/après, signatures au doigt, PDF dans la fiche du bien.', to: '/edl/nouveau?kind=sortie&lot=cap-4A' },
      { t: 'Enregistrer le départ', d: 'Le locataire est retiré, le logement passe à louer. Loi n° 887 : déclaration sous 8 jours.', to: '/biens/cap-4A' },
      { t: 'Les échéances', d: 'Déclaration à la Direction de l’Habitat et insertion au Journal de Monaco, avec leur date limite.', to: '/argent?vue=echeances' },
      { t: 'Remettre en location', d: 'Palais Mirabel 2C (loi n° 1.235) : le bail attend la validation de l’insertion au Journal de Monaco.', to: '/bail?lot=mirabel-2C' },
    ],
  },
  {
    id: 'visite',
    plan: 'automatiser',
    short: 'Terrain',
    title: 'Première visite et inspection d’incident',
    steps: [
      { t: 'Nouvelle mission', d: 'Depuis le téléphone : état des lieux, inspection d’incident, première visite ou visite commerciale.', to: '/visite/nouvelle' },
      { t: 'Première visite', d: 'Caractéristiques, conditions confirmées ou à valider, points forts, documents à obtenir.', to: '/visite/nouvelle?mission=mise_en_location' },
      { t: 'Le bien sur la carte', d: 'Après « Terminer et créer la fiche du bien » : statut En préparation.', to: '@lastLotMap' },
      { t: 'Inspection d’un incident', d: 'Sur place : photos, gravité, zones, suite à donner, enregistrés dans l’incident.', to: '/visite/nouvelle?mission=incident' },
    ],
  },
  {
    id: 'bail',
    plan: 'automatiser',
    short: 'Bail',
    title: 'Proposition et bail sans ressaisie',
    steps: [
      { t: 'La fiche du bien créé', d: 'Tout ce qui a été saisi pendant la visite est déjà là.', to: '@lastLot' },
      { t: 'Proposition de location', d: '« Préparer une proposition de location » : PDF prêt, conditions à confirmer.', to: '@lastLot' },
      { t: 'Le contrat de bail', d: 'Régime, pièce d’identité du locataire, champs manquants vérifiés, relecture obligatoire.', to: '@lastLease' },
    ],
  },
  {
    id: 'mobile',
    plan: 'automatiser',
    short: 'Mobile',
    title: 'Une application, trois interfaces',
    steps: [
      { t: 'Démo des notifications', d: 'Agence, locataire, propriétaire : écran verrouillé et centre de notifications.', to: '/demo-mobile' },
      { t: 'Interface agence', d: 'La même carte, les incidents à faire avancer, nouvelle visite.', to: '/mobile' },
      { t: 'Interface locataire', d: 'Signaler, suivre sa demande, ses quittances.', to: '/app-locataire' },
      { t: 'Interface propriétaire', d: 'Loyers, reversements, documents, incidents.', to: '/espace/o1' },
    ],
  },
  {
    id: 'artisan',
    plan: 'connecter',
    short: 'Artisan',
    title: 'L’artisan dépose devis, date et facture',
    steps: [
      { t: 'Prendre en charge', d: 'Incident « Volet roulant bloqué » : « Envoyer à un artisan ».', to: '/interventions?id=i3' },
      { t: 'Le portail de l’artisan', d: 'Ordre d’intervention, devis ligne par ligne (HT, TVA, TTC), sans compte.', to: '@lastLink' },
      { t: 'Créneaux croisés', d: 'L’artisan choisit parmi les disponibilités données par la locataire.', to: '@lastLink' },
      { t: 'Accepter et confirmer', d: 'Dans LocMate : « Accepter le devis », puis « Confirmer le rendez-vous ».', to: '/interventions?id=i3' },
      { t: 'Le propriétaire valide', d: 'Au-delà du seuil du mandat, le devis attend sa décision dans son espace.', to: '/espace/o1' },
      { t: 'Fin des travaux', d: 'Photos avant/après, bon signé par l’occupant, facture jointe.', to: '@lastLink' },
      { t: 'Clôture', d: 'Facture préremplie, imputation, comptabilité et historique du bien à jour.', to: '/interventions?id=i3' },
    ],
  },
  {
    id: 'assurance',
    plan: 'connecter',
    short: 'Assurance',
    title: 'Un sinistre suivi avec l’assureur',
    steps: [
      { t: 'Déclarer le sinistre', d: 'Infiltration à l’Hélios 6B : « Déclarer à l’assurance » (assurance du locataire).', to: '/interventions?id=i1' },
      { t: 'L’espace assureur', d: 'Numéro de sinistre, expert, estimation, décision et franchise, indemnisation.', to: '@lastClaim' },
      { t: 'Retour dans LocMate', d: 'Le dossier assurance se met à jour dans l’incident ; l’estimation peut servir de devis.', to: '/interventions?id=i1' },
    ],
  },
  {
    id: 'cabinet',
    plan: 'connecter',
    short: 'Équipe',
    title: 'Exports comptables et équipe',
    steps: [
      { t: 'Coordination des interventions', d: 'Tableau de bord : à vous de jouer, en attente des autres, délais.', to: '/interventions' },
      { t: 'Exports pour le comptable', d: 'Fichiers d’écritures au format ACD, Quadra, Sage, Pennylane, Dext, FEC ou Excel.', to: '/argent?vue=mois&sous=documents' },
      { t: 'Portefeuilles et tâches', d: 'Mon espace, boîte commune, portefeuilles par collaborateur.', to: '/equipe' },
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
      <button onClick={() => setOpen(!open)} className="fixed bottom-5 left-5 z-[80] flex h-11 items-center gap-2 rounded-full bg-navy px-4 text-[14px] font-semibold text-white shadow-[0_14px_30px_-12px_rgba(11,21,48,0.6)]">
        <Play size={14} /> Démo
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} className="fixed bottom-20 left-5 z-[80] w-[360px] max-w-[calc(100vw-40px)] rounded-[28px] bg-white p-5 shadow-[0_30px_80px_-20px_rgba(11,21,48,0.45)] ring-1 ring-line">
            <div className="flex items-center justify-between">
              <div className="text-[15px] font-bold">Parcours de démonstration</div>
              <button onClick={() => setOpen(false)} className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-mist">
                <X size={16} />
              </button>
            </div>
            <div className="mt-3 space-y-1.5" data-testid="demo-plans">
              {PLAN_ORDER.map((p) => (
                <div key={p} className={cn('flex items-center gap-2 rounded-2xl p-1', plan === p ? 'bg-frost/70' : 'bg-mist')}>
                  <span className="w-[82px] shrink-0 pl-2 text-[12px] font-bold text-muted">{PLANS[p].label}</span>
                  <div className="flex flex-1 flex-wrap gap-1">
                    {SCENARIOS.map((x, i) =>
                      x.plan !== p ? null : (
                        <button key={x.id} onClick={() => setSc(i)} className={cn('rounded-lg px-2.5 py-1 text-[12px] font-semibold', sc === i ? 'bg-navy text-white' : 'bg-white text-body')}>
                          {x.short}
                        </button>
                      ),
                    )}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold text-brand">{s.title}</span>
              <span className="shrink-0 rounded-full bg-frost px-2 py-0.5 text-[10.5px] font-bold text-electric">{PLANS[s.plan].label}</span>
            </div>
            {s.id === 'artisan' && !lastLink && <div className="mt-2 rounded-xl bg-warn-bg px-3 py-2 text-[12px] text-body">Commencez par l’étape 1 : le lien généré sera ouvert aux étapes suivantes.</div>}
            {s.id === 'bail' && !lastLot && <div className="mt-2 rounded-xl bg-warn-bg px-3 py-2 text-[12px] text-body">Faites d’abord le scénario « Visite » : le bien créé pendant la visite sera repris ici.</div>}
            <div className="mt-2 max-h-[46vh] space-y-1.5 overflow-y-auto pr-1" data-testid="demo-steps">
              {s.steps.map((st, i) => {
                const ok = done.includes(`${sc}-${i}`)
                return (
                  <button key={st.t} onClick={() => go(st, i)} className="flex w-full items-start gap-3 rounded-2xl px-2.5 py-2 text-left hover:bg-mist">
                    <span className={cn('mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-bold', ok ? 'bg-brand text-white' : 'bg-frost text-brand')}>{ok ? <Check size={12} strokeWidth={3} /> : i + 1}</span>
                    <span>
                      <span className="block text-[14px] font-semibold">{st.t}</span>
                      <span className="block text-[12px] leading-snug text-muted">{st.d}</span>
                    </span>
                  </button>
                )
              })}
            </div>
            <p className="mt-3 text-[12px] text-faint">Données fictives. Signatures, paiements, e-mails et banque sont simulés et signalés comme tels.</p>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
