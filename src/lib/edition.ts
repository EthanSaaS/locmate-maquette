/**
 * Édition de la maquette.
 * « mvp » (VITE_EDITION=mvp, `npm run build:mvp`) : version pour les démos en direct du MVP.
 * Navigation réduite à Carte, Finances, Messages (aperçu), fiche du bien et parcours locatif,
 * connexion directe, et fenêtre présentateur (touche P) qui pilote l'écran partagé.
 */
export const MVP = import.meta.env?.VITE_EDITION === 'mvp'

/** Texte ou valeur selon l'édition : `ed(complet, mvp)`. */
export const ed = <T,>(full: T, mvp: T): T => (MVP ? mvp : full)

/** Route de la fenêtre présentateur (ouverte dans une seconde fenêtre, jamais partagée). */
export const PRESENTER_PATH = '/presentateur'

/** Édition MVP : les incidents sont retirés, donc aussi les conversations qui en parlent (signalements, devis, artisans). */
const INCIDENT_TEXT = /devis|chaudi[eè]re|plombier|chauffagiste|électricien|intervention/i
type MsgLike = { type?: string; text: string }
export function mvpThreads<T extends { messages: MsgLike[] }>(threads: T[]): T[] {
  if (!MVP) return threads
  return threads
    .filter((t) => !t.messages.some((m) => m.type === 'incident' || (m.type !== 'document' && /devis|chaudi[eè]re/i.test(m.text))))
    .map((t) => ({ ...t, messages: t.messages.filter((m) => !INCIDENT_TEXT.test(m.text)) }))
    .filter((t) => t.messages.length > 0)
}
