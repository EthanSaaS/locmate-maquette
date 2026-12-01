/**
 * Fenêtre présentateur (édition MVP).
 *
 * Pendant une démo en visio, on partage uniquement l'onglet LocMate. Le présentateur ouvre une seconde fenêtre
 * (touche P dans LocMate) : le scénario, ce qu'il faut cliquer, ce qu'il faut dire. Cliquer une étape ou
 * « Suivant » change l'écran partagé. Le prospect ne voit jamais cette fenêtre.
 *
 * Liaison entre les deux fenêtres : BroadcastChannel (même origine) et, en secours, postMessage via
 * window.opener (utile quand la maquette tourne dans un cadre, comme un artefact).
 */
import { ArrowLeft, ArrowRight, CalendarDays, Check, ChevronDown, MonitorUp, RotateCcw, Timer } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useParcours } from '../domain/parcours'
import { useInstall } from '../domain/install'
import { useDrafts } from '../domain/onboarding'
import { clearProtoStorage } from '../proto'
import { MVP, PRESENTER_PATH } from '../lib/edition'
import { useStore } from '../store/store'
import { AGENCY, START_DAY, TODAY } from '../data/seed'
import { useDemoDay, type DayTarget } from '../lib/demoDay'
import { cn } from './kit'

/** day : jour de la démo à afficher pour cette étape (date, « avis » = jour d'envoi des avis du calendrier, « debut » = 15 octobre). */
type Step = { t: string; to?: string; day?: DayTarget; act: string; say: string; tip?: string }
type Scenario = { id: string; short: string; title: string; min: number; steps: Step[] }

export const SCENARIOS: Scenario[] = [
  {
    id: 'avant',
    short: 'Avant',
    title: 'Avant de commencer',
    min: 1,
    steps: [
      { t: 'Préparer les écrans', act: 'LocMate ouvert, touche P : cette fenêtre s’ouvre. Partager uniquement l’onglet LocMate, pas l’écran entier. Couper les notifications du Mac.', say: '—', tip: 'Le point vert en haut confirme que l’écran partagé répond.' },
      { t: 'Remettre la démo à zéro', to: '/', act: 'Bouton « Réinitialiser » en bas de cette fenêtre, si la maquette a déjà servi.', say: '—' },
      { t: 'La question d’ouverture', act: 'Avant de montrer quoi que ce soit, écouter. Noter les deux ou trois irritants : ils décident de l’ordre des scénarios.', say: '« Combien de lots gérez-vous, et avec quels outils aujourd’hui ? Qu’est-ce qui vous prend le plus de temps chaque mois ? »' },
    ],
  },
  {
    id: 'installation',
    short: 'Installation',
    title: 'L’installation de l’agence, en 7 étapes',
    min: 3,
    steps: [
      { t: 'Bienvenue', to: '/installation', act: 'L’installation s’ouvre à l’étape 1. Cliquer « Commencer ».', say: '« Le premier jour, LocMate vous accueille et vous guide : une étape à l’écran, sept en tout. »', tip: 'Facultatif : à montrer si le prospect demande comment on démarre.' },
      { t: 'Votre agence et votre portefeuille', act: 'À chaque écran : « Remplir cet écran » (barre Démonstration, en bas), puis « Continuer ».', say: '« Vous donnez le nom de l’agence, votre logo, puis vos fichiers actuels. LocMate les lit, range les immeubles et les lots, et vous pose seulement les questions utiles. »' },
      { t: 'Ouvrir LocMate', act: '« Passer l’installation » (barre Démonstration) pour arriver sur la carte.', say: '« À la fin, votre portefeuille est sur la carte. Ce qui reste à compléter vous attend sur la page d’accueil, rien ne presse. »' },
    ],
  },
  {
    id: 'carte',
    short: 'Carte',
    title: 'Tout votre parc en un coup d’œil',
    min: 4,
    steps: [
      { t: 'L’accueil du matin', to: '/', act: 'Laisser l’accueil : la journée à gauche, Monaco à droite.', say: '« Chaque matin, vous ouvrez LocMate et vous voyez votre journée : ce qu’il y a à faire et le solde du compte mandant. Plus besoin d’ouvrir trois fichiers pour savoir où on en est. »' },
      { t: 'Du quartier au logement', act: 'Cliquer « Monte-Carlo », puis « Résidence Hélios », puis le lot 5B.', say: '« Votre portefeuille est rangé comme Monaco : quartier, immeuble, étage, logement. Ce qui demande une action ressort en couleur. »' },
      { t: 'Les filtres', act: 'Barre du bas : « Retards », puis « À louer », puis « Tout ».', say: '« Un clic, et vous voyez où sont les impayés ou les logements vides. »' },
      { t: 'La fiche du bien', to: '/biens/helios-5B', act: 'Montrer « Pour le propriétaire en octobre », puis ouvrir « Comment ce montant est-il calculé ? ».', say: '« Tout le logement sur une page : bail, propriétaire, locataire. Et le net reversé, 3 135 €, expliqué ligne par ligne : loyer, honoraires, facture du plombier. Le propriétaire qui appelle a sa réponse en dix secondes. »' },
      { t: 'La comptabilité du logement', to: '/biens/helios-5B?tab=paiements', act: 'Onglet « Comptabilité » : le bail en une ligne, les mouvements, les factures.', say: '« Chaque loyer et chaque facture sont déjà rattachés au bon logement. Rien à ressaisir dans un autre logiciel. »' },
    ],
  },
  {
    id: 'finances',
    short: 'Finances',
    title: 'Le relevé bancaire traité en quelques minutes',
    min: 6,
    steps: [
      { t: 'Où en est le mois', to: '/argent', act: 'Montrer les 4 chiffres, puis la frise « Octobre · où en est le mois ».', say: '« Encaissé, impayés, à reverser, appels de fonds. Et la frise vous dit à quelle étape du mois vous êtes. »' },
      { t: 'Importer le relevé', act: 'Cliquer « Importer le relevé », puis « Utiliser le relevé de démonstration ».', say: '« Le relevé du 13 octobre vient d’arriver : 112 lignes. LocMate en reconnaît 108 tout seul. Il ne reste que quelques éléments à regarder. »', tip: 'Si on demande : on importe le fichier de la banque (CSV, CAMT.053, MT940). La connexion directe viendra banque par banque.' },
      { t: 'Valider ce qui est sûr', act: 'Dans « Ce qui demande votre attention » : « Prêt à valider », un clic.', say: '« Ce qui est sûr se valide en un clic : les loyers sont rapprochés, la comptabilité suit. »' },
      { t: 'Le cas douteux', act: '« À traiter » › « Traiter » : MARTIN IMMOBILIER. Choisir, puis « Rapprocher ».', say: '« Quand LocMate hésite, il le dit : loyer ou dépôt de garantie ? Vous tranchez, il s’en souvient la fois suivante. »' },
      { t: 'Retards et relances', to: '/argent?vue=loyers&sous=impayes', act: 'Montrer les locataires en retard et ouvrir une relance avec son PDF.', say: '« Les retards, le montant, la relance déjà rédigée selon vos règles. Plus de liste tenue à la main. »' },
      { t: 'Les reversements', to: '/argent?vue=proprietaires&sous=reversements', act: 'Montrer les reversements prêts.', say: '« Les reversements aux propriétaires sont calculés : vous les saisissez dans votre banque. LocMate n’exécute aucun virement. »' },
      { t: 'Rapprochement du mois', to: '/argent?vue=mois&sous=cloture', act: 'Montrer « Valider le rapprochement ».', say: '« Pas de mois figé : le relevé lettre la comptabilité. Ce qui n’est pas lettré reste ouvert, en alerte, et sera lettré au relevé suivant avec son libellé. »' },
    ],
  },
  {
    id: 'mois',
    short: 'Le mois',
    title: 'Le mois de l’agence : indexations, avis, assurances',
    min: 6,
    steps: [
      { t: 'Le 15 octobre : ce que LocMate a préparé', to: '/', day: 'debut', act: 'Laisser l’accueil. Montrer « Préparé par LocMate · à valider », puis « Votre calendrier du mois ».', say: '« Vous n’avez rien à surveiller : LocMate lit vos baux et vous présente, le jour venu, ce qui est à faire. Les révisions de loyer, les attestations d’assurance, et les dates de votre calendrier du mois, comme les reversements. »', tip: 'En bas de cette fenêtre, « Jour de la démo » avance la date : les données restent les mêmes. Sans liaison, touche J sur l’écran partagé.' },
      { t: 'Les indexations', act: 'Cliquer « Révisions de loyer à vérifier ». Montrer une carte : indice IRL, nouveau loyer, dépôt de garantie. Cliquer « Valider ».', say: '« À la date anniversaire, LocMate lit l’indice publié et calcule le nouveau loyer. Le dépôt de garantie est indexé aussi : le complément sera appelé une fois, sur l’avis suivant. Vous vérifiez, vous validez. »', tip: 'Le courrier de révision part par e-mail ; l’avis suivant porte une ligne « Complément du dépôt de garantie ».' },
      { t: 'L’attestation d’assurance annuelle', act: 'Fermer, puis « Attestations d’assurance à demander ». Ouvrir « L’e-mail envoyé », puis « Demander les 3 attestations par e-mail ».', say: '« Chaque année, l’attestation du locataire expire. LocMate le voit un mois avant : ici une expirée, deux qui arrivent. Un clic, la demande part avec votre modèle. Sans réponse : un rappel le jour de l’expiration, puis une relance. »' },
      { t: 'Le jour des avis d’échéance', to: '/', day: 'avis', act: 'La date avance au jour d’envoi des avis (en haut de l’accueil). Cliquer « Avis d’échéance de novembre ».', say: '« Le jour que vous avez choisi, les avis du mois suivant sont prêts, au jour près, avec le loyer révisé. Les révisions du mois sont en tête, pour être validées avant l’envoi. »' },
      { t: 'Contrôler et télécharger les avis', act: '« Voir l’avis de novembre » sur une révision, puis « Tout valider », puis « Télécharger les … avis ».', say: '« Un PDF par avis, au nom du locataire et du lot. Vous les téléchargez en une fois et vous les envoyez comme aujourd’hui. »', tip: 'MVP : les avis se téléchargent (un PDF par avis, un .zip pour tout), ils ne partent pas depuis LocMate.' },
      { t: 'Votre calendrier du mois', to: '/parametres?section=calendrier', act: 'Montrer les quatre dates, puis « Ce mois-ci » à droite.', say: '« Vous fixez vos dates une fois : avis, reversements, rapprochements. LocMate vous alerte le jour venu, puis tant que ce n’est pas fait. »' },
      { t: 'Le 31 octobre : fin du mois', to: '/', day: '2026-10-31', act: 'Montrer « Votre calendrier du mois » : le rapprochement d’octobre est prévu aujourd’hui, ce qui n’est pas fait passe en rouge.', say: '« Fin du mois : le rapprochement est prévu aujourd’hui. Ce qui est resté en suspens est en rouge : rien ne se perd. »' },
      { t: 'La frise du mois', to: '/argent', act: 'Montrer « Octobre · où en est le mois ».', say: '« Dans les finances, la même chronologie : ce qui est fait, ce qui est en retard, et où vous en êtes. »', tip: 'Au 31, les loyers non rapprochés depuis le relevé du 13 octobre comptent en impayés : « le relevé à importer » est l’étape suivante.' },
      { t: 'Revenir au 15 octobre', to: '/', day: 'debut', act: 'La date revient au jour de départ pour la suite de la démo.', say: '—' },
    ],
  },
  {
    id: 'nouveau-bien',
    short: 'Nouveau bien',
    title: 'Un bien sous gestion en deux écrans',
    min: 4,
    steps: [
      { t: 'Ajouter un bien', to: '/nouveau-bien', act: 'Choisir « Saisie manuelle » (ou « À partir du bail » pour montrer la lecture du bail).', say: '« Un propriétaire vous confie un bien : soit vous déposez le bail en cours et LocMate remplit la fiche, soit quatre informations suffisent. »' },
      { t: 'Les quatre informations', act: '« Remplir pour tester » (en haut à droite), montrer les propriétaires, puis « Continuer ».', say: '« Adresse, type, secteur, propriétaires. Si le propriétaire existe déjà, LocMate le retrouve. La fiche se complète ensuite, à votre rythme. »' },
      { t: 'Le mandat de gestion', act: '« Créer le mandat » : le mandat se rédige à droite. Montrer la durée et les honoraires, puis « Envoyer le mandat pour signature ».', say: '« Le mandat est rédigé avec votre modèle, déjà rempli : mandants, bien, honoraires, durée. Vous relisez, vous envoyez. Ou vous importez le mandat déjà signé. »' },
      { t: 'Bien enregistré', act: '« Revenir à la carte ».', say: '« Le bien est créé avec son mandat : il est sur la carte et prêt à être loué. »' },
    ],
  },
  {
    id: 'parcours',
    short: 'Parcours locatif',
    title: 'Du candidat aux clés, sans ressaisie',
    min: 8,
    steps: [
      { t: 'Un logement à louer', to: '/?focus=cap-7B', act: 'Le panneau du Cap Fleuri 7B s’ouvre à droite : cliquer « Lancer » (Lancer un parcours locatif).', say: '« Le 7B au Cap Fleuri est vide depuis septembre. Le propriétaire a retenu un candidat : on lance le parcours. Cinq étapes, à gauche, du candidat aux clés. »' },
      { t: 'Le candidat', to: '/parcours-locatif?lot=cap-7B', act: '« Remplir pour tester », montrer la fiche et les pièces, puis « Continuer ».', say: '« La fiche du candidat et ses pièces, au même endroit. Vous vérifiez, vous ne retapez rien ensuite. »', tip: 'Données fictives de démonstration.' },
      { t: 'L’engagement de location', act: '« Conditions de l’engagement » : « Remplir pour tester », « Continuer ». Montrer le document, puis « Envoyer l’engagement pour signature » et « Continuer ».', say: '« L’engagement se rédige tout seul avec les conditions saisies : loyer de 10 500 €, dépôt, date limite. Il part à la signature. »' },
      { t: 'La rédaction du bail', act: '« Durée et loyer », « Dépôt et indexation », « Options » : « Continuer » à chaque page, puis « Contrôler le bail ».', say: '« Le bail reprend tout ce qu’on a saisi. Durée, loyer, dépôt, indexation, options : personne ne retape le nom, l’adresse ou le loyer. »' },
      { t: 'Tout est prêt', act: 'Montrer le bail prérempli (« Agrandir »), puis « Envoyer le bail pour signature » et « Continuer ».', say: '« On relit le bail complet, rédigé avec votre modèle. On l’envoie à la signature. »' },
      { t: 'Bail signé, avant l’entrée', act: '« Enregistrer le bien comme loué », puis la liste d’avant l’entrée, et « Clôturer le parcours ».', say: '« Assurance, contrat SMEG, enregistrement, état des lieux : tout est suivi. Le logement passe loué sur la carte, avec son bail. »' },
    ],
  },
  {
    id: 'modeles',
    short: 'Modèles',
    title: 'Vos modèles de documents, modifiables comme dans Word',
    min: 2,
    steps: [
      { t: 'La banque de modèles', to: '/banque-de-modeles', act: 'Montrer les modèles : mandat, engagement, baux du secteur libre, de la loi n° 1.235 et de la loi n° 887.', say: '« Vos mandats, engagements et baux sont vos modèles : vous changez le texte comme dans Word, vous gardez plusieurs versions et vous choisissez laquelle utiliser. »' },
      { t: 'Ouvrir un modèle', act: 'Ouvrir le mandat de gestion, ajouter le logo de l’agence en le glissant dans le cadre prévu.', say: '« Votre logo, votre texte : chaque document généré dans LocMate part de là. »' },
    ],
  },
  {
    id: 'messages',
    short: 'Messages',
    title: 'La suite : les échanges au même endroit',
    min: 2,
    steps: [
      { t: 'Les échanges', to: '/messages', act: 'Montrer le bandeau « Messagerie · à venir », puis la liste : Anna Lindqvist demande sa quittance de septembre.', say: '« Ce qui sera possible demain : les échanges avec locataires et propriétaires dans LocMate, plutôt que dans WhatsApp et Outlook. »', tip: 'Aperçu : présenter comme la vision, pas comme livré.' },
      { t: 'La réponse suggérée', act: 'Montrer la réponse suggérée sous la conversation d’Anna Lindqvist.', say: '« LocMate prépare la réponse avec le bon document. L’agence relit et envoie. »' },
      { t: 'Le dossier à côté', act: 'Ouvrir Lorenzo Bellandi : il demande à payer en trois fois. Colonne de droite : solde dû, bail, dépôt.', say: '« Pendant l’échange, le dossier est sous vos yeux : ce qu’il doit, son bail, son dépôt. Vous répondez en connaissance de cause. »' },
    ],
  },
  {
    id: 'fin',
    short: 'Conclure',
    title: 'Conclure',
    min: 2,
    steps: [
      { t: 'Retour à la carte', to: '/', act: 'Revenir à l’accueil.', say: '« Voilà le cœur de LocMate : la carte, les finances, la mise sous gestion d’un bien et le parcours locatif, avec vos propres modèles. »' },
      { t: 'La question qui conclut', act: 'Poser la question, puis se taire.', say: '« Qu’est-ce qui vous ferait gagner le plus de temps dès le premier mois ? »', tip: 'Proposer la suite : reprise de leurs données (baux, fichier Excel) et une date de démarrage.' },
    ],
  },
]

const CH = 'locmate-presentateur'
/** Ce que l'écran partagé renvoie de son calendrier du mois, pour libeller les jours dans le présentateur. */
type Cal = { day: string; avisDay: number; tiersDay: number; bankDay: number }
type Msg = { src: 'locmate'; k: 'go'; to: string } | { src: 'locmate'; k: 'day'; to: DayTarget } | { src: 'locmate'; k: 'reset' } | { src: 'locmate'; k: 'hello' } | { src: 'locmate'; k: 'here'; path: string; cal?: Cal }
const channel = () => {
  try {
    return new BroadcastChannel(CH)
  } catch {
    return null
  }
}

/** Rôle de cet onglet pendant la démo : écran partagé (LocMate) ou présentateur (le script). */
export type DemoRole = 'ecran' | 'presentateur'
const ROLE_KEY = 'locmate-demo-role'
export const getRole = (): DemoRole | null => {
  try {
    return (sessionStorage.getItem(ROLE_KEY) as DemoRole | null) ?? null
  } catch {
    return null
  }
}
export const saveRole = (r: DemoRole | null) => {
  try {
    if (r) sessionStorage.setItem(ROLE_KEY, r)
    else sessionStorage.removeItem(ROLE_KEY)
  } catch {
    /* stockage indisponible : le rôle vaut le temps de la page */
  }
}

/** Personnalisation de la démo : la personne qui regarde, son agence, son logo. Gardée pour cet onglet. */
export type Perso = { person: string; agency: string; logo?: string }
const PERSO_KEY = 'locmate-demo-perso'
export const getPerso = (): Perso | null => {
  try {
    return JSON.parse(sessionStorage.getItem(PERSO_KEY) ?? 'null')
  } catch {
    return null
  }
}
let persoMem: Perso | null = null
export function applyPerso(p: Perso | null = persoMem ?? getPerso()) {
  if (!p) return
  persoMem = p
  try {
    sessionStorage.setItem(PERSO_KEY, JSON.stringify(p))
  } catch {
    /* gardé en mémoire pour la page */
  }
  const s = useStore.getState()
  const person = p.person.trim()
  const agency = p.agency.trim()
  // Les documents (engagement, bail, PDF) lisent aussi le nom de l'agence dans AGENCY
  if (agency) Object.assign(AGENCY, { name: agency, legal: agency })
  useStore.setState({
    agency: { ...s.agency, ...(agency ? { name: agency, legal: agency } : {}), ...(p.logo ? { logo: p.logo } : {}), ...(person ? { manager: person } : {}) },
    team: person ? s.team.map((m) => (m.id === s.meId ? { ...m, name: person } : m)) : s.team,
  })
}

/** Ouvre la fenêtre présentateur. Dans un cadre (artefact claude.ai), les fenêtres sont bloquées : on explique quoi faire. */
let popup: Window | null = null
const framed = () => {
  try {
    return window.self !== window.top
  } catch {
    return true
  }
}
export function openPresenter() {
  if (!framed()) {
    const url = `${location.origin}${location.pathname}${location.search}#${PRESENTER_PATH}`
    popup = window.open(url, 'locmate-presentateur', 'popup,width=560,height=940')
    popup?.focus()
    if (popup) return
  }
  useStore.getState().toast({ title: 'Fenêtre présentateur', description: 'Ouvrez ce même lien dans un second onglet ou une seconde fenêtre, puis choisissez « Présentateur ».' })
}

/** Premier écran de l'édition MVP : chaque onglet choisit son rôle. */
export function StartChooser({ onPick }: { onPick: (r: DemoRole) => void }) {
  const saved = getPerso()
  const [person, setPerson] = useState(saved?.person ?? '')
  const [agency, setAgency] = useState(saved?.agency ?? '')
  const [logo, setLogo] = useState<string | undefined>(saved?.logo)
  const readLogo = (f?: File) => {
    if (!f) return
    const r = new FileReader()
    r.onload = () => setLogo(String(r.result))
    r.readAsDataURL(f)
  }
  const [onboarding, setOnboarding] = useState<boolean | 'login'>(true)
  const choose = (r: DemoRole) => {
    if (r === 'ecran' && (person.trim() || agency.trim() || logo)) applyPerso({ person, agency, logo })
    if (r === 'ecran' && onboarding) startInstallation()
    // « La connexion » : l'écran partagé s'ouvre sur la page de connexion, puis l'installation
    if (r === 'ecran' && onboarding === 'login') useStore.setState({ loggedIn: false, authView: 'login' })
    onPick(r)
  }
  const field = 'mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-[14px] outline-none focus:border-brand'
  const rows: { r: DemoRole; t: string; d: string }[] = [
    { r: 'ecran', t: 'Écran partagé', d: 'LocMate, tel que le voit le prospect. C’est cet onglet que vous partagez dans la visio.' },
    { r: 'presentateur', t: 'Présentateur', d: 'Le script : quoi cliquer, quoi dire. Il reste sur votre écran et pilote l’écran partagé.' },
  ]
  return (
    <div className="flex h-full items-center justify-center bg-mist p-6">
      <div className="w-full max-w-[560px] rounded-[28px] bg-white p-7 ring-1 ring-line shadow-[0_30px_80px_-30px_rgba(11,21,48,0.35)]">
        <div className="text-[12px] font-bold tracking-[0.08em] text-muted">LOCMATE · MAQUETTE DE DÉMONSTRATION</div>
        <h1 className="mt-2 text-[24px] font-extrabold tracking-[-0.02em]">Que doit afficher cet onglet ?</h1>
        <p className="mt-1 text-[14px] text-muted">Ouvrez ce même lien deux fois : un onglet pour chaque rôle.</p>
        <div className="mt-5 border-t border-line">
          {rows.map((x, i) => (
            <button key={x.r} onClick={() => choose(x.r)} className="flex w-full items-center gap-4 border-b border-line px-2 py-4 text-left hover:bg-mist" data-testid={`role-${x.r}`}>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-navy text-[13px] font-bold text-white">{i + 1}</span>
              <span className="flex-1">
                <span className="block text-[16px] font-semibold">{x.t}</span>
                <span className="block text-[13px] leading-snug text-muted">{x.d}</span>
              </span>
              <ArrowRight size={16} className="text-faint" />
            </button>
          ))}
        </div>
        <div className="mt-5" data-testid="perso">
          <div className="text-[12px] font-bold tracking-[0.06em] text-muted">PERSONNALISER CETTE DÉMO · FACULTATIF</div>
          <p className="mt-0.5 text-[12.5px] text-faint">À remplir avant de choisir « Écran partagé ». Vide : Camille Rinaldi, Maison Albane.</p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <label className="text-[13px] font-semibold">
              Personne qui regarde
              <input value={person} onChange={(e) => setPerson(e.target.value)} placeholder="Ex. Sophie Martin" className={field} data-testid="perso-person" />
            </label>
            <label className="text-[13px] font-semibold">
              Agence
              <input value={agency} onChange={(e) => setAgency(e.target.value)} placeholder="Ex. Riviera Immobilier" className={field} data-testid="perso-agency" />
            </label>
          </div>
          <div className="mt-3 flex items-center gap-3">
            <label className="flex h-10 cursor-pointer items-center rounded-xl border border-line px-3 text-[13px] font-semibold hover:bg-mist">
              {logo ? 'Changer le logo' : 'Ajouter le logo de l’agence'}
              <input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" className="hidden" onChange={(e) => readLogo(e.target.files?.[0])} data-testid="perso-logo" />
            </label>
            {logo && (
              <>
                <img src={logo} alt="Logo de l’agence" className="h-9 max-w-[160px] object-contain" />
                <button onClick={() => setLogo(undefined)} className="text-[12.5px] font-semibold text-muted hover:text-ink">
                  Retirer
                </button>
              </>
            )}
          </div>
        </div>
        <div className="mt-5" data-testid="start-with">
          <div className="text-[12px] font-bold tracking-[0.06em] text-muted">L’ÉCRAN PARTAGÉ COMMENCE PAR</div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {(
              [
                ['login', 'La connexion', 'Connexion, puis l’onboarding et LocMate'],
                [true, 'L’installation de l’agence', 'L’onboarding en 7 étapes, puis LocMate'],
                [false, 'LocMate directement', 'La carte, sans passer par l’onboarding'],
              ] as const
            ).map(([v, t, d]) => (
              <button key={t} onClick={() => setOnboarding(v)} aria-pressed={onboarding === v} className={cn('rounded-xl border px-3 py-2.5 text-left', onboarding === v ? 'border-navy bg-mist' : 'border-line hover:bg-mist')} data-testid={v === 'login' ? 'start-login' : v ? 'start-onboarding' : 'start-app'}>
                <span className="block text-[13.5px] font-semibold">{t}</span>
                <span className="block text-[12px] leading-snug text-muted">{d}</span>
              </button>
            ))}
          </div>
        </div>
        <ol className="mt-5 space-y-1 text-[13px] text-body">
          <li>1. Un onglet : « Écran partagé ». Un autre onglet ou une autre fenêtre : « Présentateur ».</li>
          <li>2. Dans la visio, partagez uniquement l’onglet « Écran partagé ».</li>
          <li>3. Le point vert du présentateur confirme la liaison. S’il reste rouge, le script reste valable : cliquez vous-même dans LocMate.</li>
        </ol>
      </div>
    </div>
  )
}

/** Rouvre l'installation de l'agence (onboarding) depuis sa première étape, avant d'entrer dans LocMate. */
export function startInstallation() {
  useInstall.getState().reset()
  useStore.setState({ migrated: false })
}

/** Remet la démo à zéro : données, parcours locatifs en cours. */
export function resetMvpDemo() {
  useStore.getState().resetDemo()
  const p = useParcours.getState()
  Object.keys(p.all).forEach((id) => p.clear(id))
  Object.values(useDrafts.getState().drafts).forEach((d) => useDrafts.getState().remove(d.id))
  clearProtoStorage()
  useDemoDay.getState().setDay('debut')
  applyPerso()
}

/** Côté LocMate (écran partagé) : écoute la fenêtre présentateur, lui signale l'écran affiché, touche P. */
export function PresenterRemote() {
  const nav = useNavigate()
  const loc = useLocation()
  const bc = useRef<BroadcastChannel | null>(null)
  const send = (m: Msg) => {
    bc.current?.postMessage(m)
    try {
      popup?.postMessage(m, '*')
    } catch {
      /* fenêtre fermée */
    }
  }
  const here = useRef('/')
  here.current = loc.pathname + loc.search
  useEffect(() => {
    bc.current = channel()
    const handle = (m: Msg) => {
      if (m?.src !== 'locmate') return
      // Pendant l'installation (onboarding), une étape du script qui vise un autre écran fait entrer dans LocMate
      if (m.k === 'go' && m.to !== '/installation' && !useStore.getState().migrated) useStore.setState({ migrated: true, onboarded: true })
      if (m.k === 'day') useDemoDay.getState().setDay(m.to)
      if (m.k === 'go') nav(m.to)
      if (m.k === 'reset') (resetMvpDemo(), nav('/'))
      if (m.k === 'hello' || m.k === 'go' || m.k === 'reset' || m.k === 'day') setTimeout(() => send({ src: 'locmate', k: 'here', path: here.current, cal: calOf() }), 50)
    }
    if (bc.current) bc.current.onmessage = (e) => handle(e.data)
    const onMsg = (e: MessageEvent) => handle(e.data)
    window.addEventListener('message', onMsg)
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'p' || e.key === 'P') openPresenter()
      // J : jour suivant de la démo (15 oct. → jour des avis → 31 oct. → 15 oct.), utile si le présentateur n'est pas relié
      if (e.key === 'j' || e.key === 'J') {
        const days = demoDays(calOf()).map((d) => d.day)
        const i = days.indexOf(TODAY)
        useDemoDay.getState().setDay(days[(i + 1) % days.length])
      }
    }
    window.addEventListener('keydown', onKey)
    return () => (bc.current?.close(), window.removeEventListener('message', onMsg), window.removeEventListener('keydown', onKey))
  }, [])
  useEffect(() => send({ src: 'locmate', k: 'here', path: here.current, cal: calOf() }), [loc.pathname, loc.search])
  return null
}

const calOf = (): Cal => {
  const c = useStore.getState().monthCalendar
  return { day: TODAY, avisDay: c.avisDay, tiersDay: c.tiersDay, bankDay: c.bankDay }
}
const MOIS = START_DAY.slice(0, 8)
const pad2 = (n: number) => String(n).padStart(2, '0')
const fmtDay = (d: string) => `${Number(d.slice(8))}${d.slice(8) === '01' ? 'er' : ''} oct.`
/** Les jours clés du mois de démonstration : aujourd'hui, le jour d'envoi des avis, la fin du mois. */
export function demoDays(c: Cal | null) {
  const out = [{ day: START_DAY, t: 'Aujourd’hui', d: 'révisions, attestations, reversements' }]
  const avis = c ? `${MOIS}${pad2(Math.min(c.avisDay, 31))}` : ''
  if (avis > START_DAY) out.push({ day: avis, t: 'Jour des avis', d: 'avis d’échéance du mois suivant' })
  const end = `${MOIS}31`
  if (end !== avis) out.push({ day: end, t: 'Fin du mois', d: c && (c.tiersDay === 0 || c.bankDay === 0) ? 'rapprochement du mois' : 'ce qui reste en retard' })
  return out
}

/** Date de l'accueil (édition MVP) : un clic ouvre les jours clés du mois, pour faire apparaître les alertes du calendrier. */
export function DemoDayPicker({ label }: { label: string }) {
  const [open, setOpen] = useState(false)
  const setDay = useDemoDay((s) => s.setDay)
  const days = demoDays(calOf())
  return (
    <div className="relative" data-testid="demo-day">
      <button onClick={() => setOpen(!open)} className="flex items-center gap-1 text-[13px] font-medium text-muted hover:text-ink" title="Jour de la démo">
        {label}
        <ChevronDown size={13} className={cn('transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="absolute top-6 left-0 z-50 w-[270px] rounded-xl bg-white p-1 ring-1 ring-line shadow-[0_18px_40px_-18px_rgba(11,21,48,0.35)]">
          <div className="px-2.5 pt-1.5 pb-1 text-[11px] font-bold tracking-[0.06em] text-faint">JOUR DE LA DÉMO</div>
          {days.map((d) => (
            <button key={d.day} onClick={() => (setOpen(false), setDay(d.day))} className={cn('flex w-full flex-col rounded-lg px-2.5 py-1.5 text-left hover:bg-mist', d.day === TODAY && 'bg-mist')}>
              <span className="text-[13px] font-semibold num">
                {fmtDay(d.day)} · {d.t}
              </span>
              <span className="text-[11.5px] text-muted">{d.d}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/** La fenêtre présentateur elle-même (route /presentateur, sans connexion ni navigation). */
export function PresenterWindow({ onSwitch }: { onSwitch?: () => void } = {}) {
  const bc = useRef<BroadcastChannel | null>(null)
  const [sc, setSc] = useState(0)
  const [st, setSt] = useState(0)
  const [seen, setSeen] = useState<number>(0)
  const [path, setPath] = useState('')
  const [cal, setCal] = useState<Cal | null>(null)
  const [now, setNow] = useState(Date.now())
  const [t0, setT0] = useState<number | null>(null)
  const [done, setDone] = useState<string[]>([])
  const send = (m: Msg) => {
    bc.current?.postMessage(m)
    try {
      window.opener?.postMessage(m, '*')
    } catch {
      /* fenêtre principale fermée */
    }
  }
  useEffect(() => {
    document.title = 'LocMate · Présentateur'
    bc.current = channel()
    const handle = (m: Msg) => m?.src === 'locmate' && m.k === 'here' && (setSeen(Date.now()), setPath(m.path), m.cal && setCal(m.cal))
    if (bc.current) bc.current.onmessage = (e) => handle(e.data)
    const onMsg = (e: MessageEvent) => handle(e.data)
    window.addEventListener('message', onMsg)
    send({ src: 'locmate', k: 'hello' })
    const tick = setInterval(() => (setNow(Date.now()), send({ src: 'locmate', k: 'hello' })), 1000)
    return () => (bc.current?.close(), window.removeEventListener('message', onMsg), clearInterval(tick))
  }, [])
  const S = SCENARIOS[sc]
  const step = S.steps[st]
  const goTo = (i: number, j: number) => {
    setSc(i)
    setSt(j)
    const s = SCENARIOS[i].steps[j]
    setDone((d) => [...new Set([...d, `${i}-${j}`])])
    if (s.day) send({ src: 'locmate', k: 'day', to: s.day })
    if (s.to) send({ src: 'locmate', k: 'go', to: s.to })
    if (t0 === null && i > 0) setT0(Date.now())
  }
  const next = () => (st < S.steps.length - 1 ? goTo(sc, st + 1) : sc < SCENARIOS.length - 1 && goTo(sc + 1, 0))
  const prev = () => (st > 0 ? goTo(sc, st - 1) : sc > 0 && goTo(sc - 1, SCENARIOS[sc - 1].steps.length - 1))
  const keys = useRef({ next, prev })
  keys.current = { next, prev }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ') (e.preventDefault(), keys.current.next())
      if (e.key === 'ArrowLeft') (e.preventDefault(), keys.current.prev())
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const live = now - seen < 3500
  const elapsed = t0 ? Math.floor((now - t0) / 1000) : 0
  const total = SCENARIOS.slice(1).reduce((n, s) => n + s.min, 0)
  const last = sc === SCENARIOS.length - 1 && st === S.steps.length - 1
  return (
    <div className="flex h-full flex-col bg-white text-ink" data-testid="presenter">
      <header className="flex items-center gap-3 border-b border-line px-5 py-3">
        <span className="text-[14px] font-bold">Présentateur</span>
        <span className={cn('flex items-center gap-1.5 text-[12px] font-semibold', live ? 'text-ok' : 'text-crit')} data-testid="presenter-live">
          <span className={cn('h-2 w-2 rounded-full', live ? 'bg-ok' : 'bg-crit')} />
          {live ? 'Écran partagé connecté' : 'Écran partagé non relié'}
        </span>
        {onSwitch && (
          <button onClick={onSwitch} className="text-[12px] font-semibold text-muted hover:text-ink">
            Changer de rôle
          </button>
        )}
        <span className="ml-auto flex items-center gap-1.5 text-[13px] font-semibold text-muted num" title="Temps écoulé depuis le premier scénario">
          <Timer size={14} />
          {mmss(elapsed)} <span className="text-faint">/ {total} min</span>
        </span>
      </header>

      <nav className="flex gap-1 overflow-x-auto border-b border-line px-3 py-2 no-scrollbar">
        {SCENARIOS.map((x, i) => {
          const all = x.steps.every((_, j) => done.includes(`${i}-${j}`))
          return (
            <button key={x.id} onClick={() => goTo(i, 0)} className={cn('flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] font-semibold', i === sc ? 'bg-navy text-white' : 'text-body hover:bg-mist')}>
              {all && i !== sc ? <Check size={12} strokeWidth={3} className="text-ok" /> : i > 0 && <span className={cn('num text-[11px]', i === sc ? 'text-white/60' : 'text-faint')}>{i}</span>}
              {x.short}
            </button>
          )
        })}
      </nav>

      <main className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        <div className="text-[12px] font-bold tracking-[0.06em] text-muted uppercase">
          {S.title} · étape {st + 1} sur {S.steps.length}{sc > 0 && ` · ${S.min} min`}
        </div>
        <div className="mt-2 flex gap-1">
          {S.steps.map((_, j) => (
            <span key={j} className={cn('h-[3px] flex-1 rounded-full', j <= st ? 'bg-navy' : 'bg-line')} />
          ))}
        </div>
        <h1 className="mt-3 text-[24px] font-extrabold tracking-[-0.02em]">{step.t}</h1>

        <section className="mt-4 border-t border-line pt-3">
          <div className="text-[11.5px] font-bold tracking-[0.06em] text-muted">À FAIRE</div>
          <p className="mt-1 text-[15px] leading-snug">{step.act}</p>
          {step.to && (
            <button onClick={() => send({ src: 'locmate', k: 'go', to: step.to! })} className="mt-2 flex items-center gap-1.5 text-[12.5px] font-semibold text-brand hover:underline">
              <MonitorUp size={14} /> Afficher l’écran de l’étape
            </button>
          )}
        </section>
        {step.say !== '—' && (
          <section className="mt-4 border-t border-line pt-3">
            <div className="text-[11.5px] font-bold tracking-[0.06em] text-muted">À DIRE</div>
            <p className="mt-1 text-[19px] leading-[1.4] font-medium text-ink">{step.say}</p>
          </section>
        )}
        {step.tip && (
          <section className="mt-4 border-t border-line pt-3">
            <div className="text-[11.5px] font-bold tracking-[0.06em] text-muted">BON À SAVOIR</div>
            <p className="mt-1 text-[14px] leading-snug text-body">{step.tip}</p>
          </section>
        )}

        <section className="mt-6 border-t border-line pt-3">
          <div className="text-[11.5px] font-bold tracking-[0.06em] text-muted">ÉTAPES</div>
          <ol className="mt-1">
            {S.steps.map((s, j) => (
              <li key={s.t}>
                <button onClick={() => goTo(sc, j)} className={cn('flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-[13.5px]', j === st ? 'bg-mist font-semibold' : 'hover:bg-mist')}>
                  <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold num', done.includes(`${sc}-${j}`) ? 'bg-navy text-white' : 'bg-frost text-brand')}>{j + 1}</span>
                  <span className="flex-1">{s.t}</span>
                  {s.to && <MonitorUp size={13} className="text-faint" aria-label="Change l’écran partagé" />}
                </button>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <div className="border-t border-line px-5 py-2.5" data-testid="presenter-day">
        <div className="flex items-center gap-1.5 text-[11.5px] font-bold tracking-[0.06em] text-muted">
          <CalendarDays size={13} /> JOUR DE LA DÉMO
          <span className="ml-auto font-semibold tracking-normal text-faint normal-case">les données restent les mêmes, la date avance</span>
        </div>
        <div className="mt-1.5 grid grid-cols-3 gap-1.5">
          {demoDays(cal).map((d) => (
            <button key={d.day} onClick={() => send({ src: 'locmate', k: 'day', to: d.day })} aria-pressed={cal?.day === d.day} className={cn('rounded-lg border px-2.5 py-1.5 text-left', cal?.day === d.day ? 'border-navy bg-mist' : 'border-line hover:bg-mist')}>
              <span className="block text-[13px] font-semibold num">
                {fmtDay(d.day)} · {d.t}
              </span>
              <span className="block truncate text-[11.5px] text-muted">{d.d}</span>
            </button>
          ))}
        </div>
      </div>

      <footer className="border-t border-line px-5 py-3">
        <div className="flex items-center gap-2">
          <button onClick={prev} disabled={sc === 0 && st === 0} className="flex h-11 items-center gap-1.5 rounded-full px-4 text-[14px] font-semibold text-body hover:bg-mist disabled:opacity-40">
            <ArrowLeft size={16} /> Précédent
          </button>
          <button onClick={next} disabled={last} className="ml-auto flex h-11 items-center gap-1.5 rounded-full bg-navy px-5 text-[14px] font-semibold text-white disabled:opacity-40" data-testid="presenter-next">
            Suivant <ArrowRight size={16} />
          </button>
        </div>
        <div className="mt-2 flex items-center justify-between text-[12px] text-faint">
          <span className="truncate">Écran partagé : {path || '—'}</span>
          <button onClick={() => (send({ src: 'locmate', k: 'reset' }), setDone([]), setT0(null), setSc(0), setSt(0))} className="flex items-center gap-1 font-semibold text-muted hover:text-ink">
            <RotateCcw size={12} /> Réinitialiser
          </button>
        </div>
        <div className="mt-1 text-[11.5px] text-faint">← → ou espace pour avancer · les étapes marquées d’un écran changent ce que voit le prospect</div>
      </footer>
    </div>
  )
}

export const presenterEnabled = MVP

// Onglet « Écran partagé » rechargé : on remet la personnalisation choisie au départ
if (MVP && getRole() === 'ecran') applyPerso()
