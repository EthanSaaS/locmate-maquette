/**
 * Messagerie reliée aux applications locataire et propriétaire.
 * Une conversation par personne ; les relances et notifications automatiques
 * y apparaissent comme des messages, au même titre que les échanges libres.
 */
import { ed } from '../lib/edition'
import { lots, owners, tenants } from './seed'

export type MsgFrom = 'agence' | 'contact' | 'auto'
export type MsgType = 'text' | 'relance' | 'incident' | 'document' | 'info'

export interface ThreadMsg {
  id: string
  from: MsgFrom
  text: string
  at: string // libellé horaire
  date: string // AAAA-MM-JJ
  type?: MsgType
  /** doc : nom affiché de la pièce jointe ; image : aperçu d'une photo jointe (data URL, en mémoire) ; size : taille lisible. */
  meta?: { ticketId?: string; amount?: number; level?: number; doc?: string; image?: string; size?: string; subject?: string; attachments?: { name: string; kind: 'relance' | 'avis'; echeanceId?: string }[] }
}

export interface Thread {
  id: string
  kind: 'locataire' | 'proprietaire'
  personId: string
  lotId?: string
  unread: number
  messages: ThreadMsg[]
}

export interface RelanceRule {
  level: number
  day: number
  label: string
  channel: 'app' | 'courrier'
  mode: 'auto' | 'validation'
  enabled: boolean
}

export const relanceRules: RelanceRule[] = [
  { level: 1, day: 5, label: 'Rappel amiable', channel: 'app', mode: 'auto', enabled: true },
  { level: 2, day: 15, label: 'Relance formelle', channel: 'app', mode: 'validation', enabled: true },
  { level: 3, day: 30, label: 'Mise en demeure', channel: 'courrier', mode: 'validation', enabled: true },
]

const tOf = (lotId: string) => tenants.find((t) => t.lotId === lotId)!
let n = 0
const m = (from: MsgFrom, text: string, date: string, at: string, type: MsgType = 'text', meta?: ThreadMsg['meta']): ThreadMsg => ({ id: `tm${++n}`, from, text, date, at, type, meta })

function tenantThread(lotId: string, msgs: ThreadMsg[], unread = 0): Thread {
  const t = tOf(lotId)
  return { id: `th-${t.id}`, kind: 'locataire', personId: t.id, lotId, unread, messages: msgs }
}

const bel = tOf('mirabel-3B')
const pel = tOf('cap-2A')
const lin = tOf('helios-5B')
const aub = tOf('cap-4A')
const aur = tOf('aurore-1A')
const aurOwner = lots.find((l) => l.id === 'aurore-1A')!.ownerId
const heroOwner = lots.find((l) => l.id === 'helios-5B')!.ownerId

export const threads: Thread[] = [
  tenantThread(
    'mirabel-3B',
    [
      m('auto', ed('Bonjour, votre avis d’échéance de septembre (1 350 €) est disponible dans l’application.', 'Bonjour, voici votre avis d’échéance de septembre (1 350 €).'), '2026-08-25', '25 août', 'document', { doc: 'Avis d’échéance septembre' }),
      m('auto', `Bonjour M. ${bel.lastName}, sauf erreur de notre part, le loyer de septembre (1 350 €) n’a pas encore été réglé. Merci de procéder au règlement dès que possible, ou de nous contacter en cas de difficulté.`, '2026-09-06', '6 sept.', 'relance', { level: 1, amount: 1350 }),
      m('contact', 'Bonjour, désolé pour le retard. J’ai eu une période difficile avec mon restaurant. Est-ce que je pourrais payer en trois fois ?', '2026-10-14', 'Hier · 19:12'),
    ],
    1,
  ),
  tenantThread(
    'cap-2A',
    [
      m('contact', 'Prise électrique qui chauffe · cuisine. Odeur de brûlé : oui. Photo jointe.', '2026-10-15', '08:15', 'incident', { ticketId: 'i4' }),
      m('contact', 'Je n’ose plus utiliser la prise. Pouvez-vous envoyer quelqu’un ?', '2026-10-15', '08:16'),
    ],
    2,
  ),
  tenantThread(
    'helios-5B',
    [
      m('auto', 'Votre quittance d’août est disponible.', '2026-09-03', '3 sept.', 'document', { doc: 'Quittance août 2026' }),
      m('agence', 'Bonjour Madame, le plombier passera demain matin pour le mitigeur. Bonne journée !', '2026-10-03', '3 oct.'),
      m('contact', 'Parfait, merci beaucoup.', '2026-10-03', '3 oct.'),
      m('contact', 'Bonjour, pourriez-vous m’envoyer ma quittance de septembre ? J’en ai besoin pour un dossier bancaire.', '2026-10-15', '07:58'),
    ],
    1,
  ),
  tenantThread(
    'cap-4A',
    [
      m('agence', 'Bonjour Madame, nous avons bien reçu votre préavis. Votre départ est enregistré au 30 novembre.', '2026-08-31', '31 août'),
      m('contact', 'Bonjour, quand pourrions-nous faire l’état des lieux de sortie ?', '2026-10-14', 'Hier · 11:40'),
    ],
    0,
  ),
  tenantThread(
    'aurore-1A',
    [
      m('contact', 'Plus d’eau chaude ni de chauffage depuis ce matin.', '2026-10-06', '6 oct.', 'incident', { ticketId: 'i2' }),
      m('agence', 'Bonjour, un chauffagiste passe aujourd’hui pour le diagnostic. Nous vous déposons un chauffage d’appoint.', '2026-10-06', '6 oct.'),
      m('agence', 'Les devis sont arrivés, nous attendons l’accord de la propriétaire. Nous revenons vers vous très vite.', '2026-10-10', '10 oct.'),
      m('contact', 'Merci pour le suivi !', '2026-10-10', '10 oct.'),
    ],
    0,
  ),
  ...['helios-9B', 'port-7A', 'charles-5C'].map((lotId) =>
    tenantThread(lotId, [m('auto', ed('Bonjour, votre avis d’échéance d’octobre est disponible dans l’application.', 'Bonjour, voici votre avis d’échéance d’octobre.'), '2026-09-25', '25 sept.', 'document', { doc: 'Avis d’échéance octobre' })]),
  ),
  {
    id: `th-${aurOwner}`,
    kind: 'proprietaire',
    personId: aurOwner,
    unread: 1,
    messages: [
      m('agence', 'Bonjour, la chaudière de la Villa Aurore est hors service. Nous avons reçu 3 devis, le moins cher est de 5 980 € TTC (intervention sous 3 jours). Pouvez-vous nous donner votre accord ?', '2026-10-10', '10 oct.'),
      m('contact', 'Bonjour, lequel me conseillez-vous ? Je veux que ce soit réglé vite pour la locataire.', '2026-10-15', '09:42'),
    ],
  },
  {
    id: `th-${heroOwner}`,
    kind: 'proprietaire',
    personId: heroOwner,
    unread: 0,
    messages: [
      m('auto', 'Votre relevé de gestion de septembre est disponible : 3 255 € versés.', '2026-09-20', '20 sept.', 'document', { doc: 'Relevé septembre 2026' }),
      m('contact', 'Merci, tout est clair.', '2026-09-21', '21 sept.'),
    ],
  },
]

// Ordre de lecture : les plus récents d'abord
threads.sort((a, b) => (b.messages[b.messages.length - 1].date + b.unread).localeCompare(a.messages[a.messages.length - 1].date + a.unread))

export const templates = [
  { id: 'q', label: 'Envoyer la quittance', text: ed('Bonjour, vous trouverez votre quittance dans l’application, rubrique Documents. Bonne journée !', 'Bonjour, vous trouverez votre quittance en pièce jointe. Bonne journée !') },
  { id: 'edl', label: 'Proposer un état des lieux', text: 'Bonjour, nous vous proposons l’état des lieux le samedi 30 novembre à 10 h. Merci de nous confirmer ce créneau.' },
  { id: 'rdv', label: 'Confirmer un passage d’artisan', text: 'Bonjour, l’artisan passera demain entre 8 h et 12 h. Merci de prévoir un accès au logement.' },
  { id: 'eau', label: 'Coupure d’eau dans l’immeuble', text: 'Bonjour, une coupure d’eau est programmée jeudi 23 octobre de 9 h à 11 h pour des travaux dans l’immeuble.' },
  { id: 'ass', label: 'Demander l’attestation d’assurance', text: ed('Bonjour, merci de déposer votre nouvelle attestation d’assurance habitation dans l’application, rubrique Documents.', 'Bonjour, merci de nous envoyer votre nouvelle attestation d’assurance habitation.') },
]

export const _refs = { lots, owners, pel, lin, aub, aur }
