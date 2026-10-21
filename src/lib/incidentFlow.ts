/**
 * Lecture simple d'un incident : 4 étapes en langage clair, une phrase de situation,
 * qui doit agir, et UNE action principale. Les 9 étapes détaillées restent en coulisses
 * (traçabilité, notifications), mais l'utilisateur n'a jamais à les manipuler.
 */
import type { Ticket } from '../data/extra'
import { OWNER_THRESHOLD, chosenQuote } from './incidents'
import { eur, fmtDate } from './format'

export const PHASES = ['Problème', 'Devis', 'Intervention', 'Terminé'] as const
export type Waiting = 'vous' | 'artisan' | 'proprietaire' | 'locataire' | null

export const phaseOf = (t: Ticket) => (['nouveau', 'qualifier', 'pris'].includes(t.stage) ? 0 : ['devis', 'validation'].includes(t.stage) ? 1 : ['programme', 'en_cours'].includes(t.stage) ? 2 : 3)

export type ActionKey =
  | 'take'
  | 'send'
  | 'book'
  | 'addQuote'
  | 'accept'
  | 'compare'
  | 'remindArtisan'
  | 'remindOwner'
  | 'confirmSlot'
  | 'reschedule'
  | 'done'
  | 'close'
  | 'insure'

export interface Situation {
  title: string
  detail?: string
  waiting: Waiting
  primary?: { key: ActionKey; label: string }
  secondary: { key: ActionKey; label: string }[]
}

const when = (d: string, h: string) => `${fmtDate(d, 'long').replace(/ \d{4}$/, '')} à ${h.replace(':', ' h ')}`

export function situation(t: Ticket, ctx: { artisanName?: string; hasLink: boolean }): Situation {
  const q = chosenQuote(t)
  const live = (t.quotes ?? []).filter((x) => x.status !== 'refuse')
  const slot = t.slotProposal?.status === 'proposee' ? t.slotProposal : undefined
  const quoteOk = !q || q.status === 'valide' || t.approval?.status === 'acceptee'
  switch (t.stage) {
    case 'nouveau':
    case 'qualifier':
      return { title: t.urgency === 'urgent' ? 'Nouveau signalement urgent' : 'Nouveau signalement', detail: t.tenantSlots?.length ? `Le locataire a déjà donné ${t.tenantSlots.length} disponibilité${t.tenantSlots.length > 1 ? 's' : ''}.` : undefined, waiting: 'vous', primary: { key: 'take', label: 'Prendre en charge' }, secondary: [] }
    case 'pris':
      return { title: 'À confier à un artisan', detail: 'Il recevra un lien pour envoyer son devis et choisir un créneau parmi les disponibilités du locataire.', waiting: 'vous', primary: { key: 'send', label: 'Envoyer à un artisan' }, secondary: [{ key: 'book', label: 'Petite intervention : fixer le rendez-vous' }, { key: 'addQuote', label: 'J’ai déjà un devis' }, ...(t.insurance ? [] : [{ key: 'insure' as const, label: 'Déclarer à l’assurance' }])] }
    case 'devis':
    case 'validation': {
      if (t.approval?.status === 'demandee') return { title: 'En attente de l’accord du propriétaire', detail: q ? `${q.supplier} · ${eur(q.amount)} · demandé le ${fmtDate(t.approval.requestedAt)}` : undefined, waiting: 'proprietaire', primary: { key: 'remindOwner', label: 'Relancer le propriétaire' }, secondary: [{ key: 'compare', label: 'Voir le devis' }] }
      if (slot && quoteOk) return { title: `Créneau proposé : ${when(slot.date, slot.time)}`, detail: `${ctx.artisanName ?? 'L’artisan'} a choisi ce créneau${t.tenantSlots?.length ? ' parmi les disponibilités du locataire' : ''}.`, waiting: 'vous', primary: { key: 'confirmSlot', label: 'Confirmer le rendez-vous' }, secondary: [{ key: 'book', label: 'Choisir un autre créneau' }] }
      if (q && !quoteOk && t.approval?.status !== 'refusee') {
        const needOwner = q.amount > OWNER_THRESHOLD
        return { title: live.length > 1 ? `${live.length} devis reçus` : `Devis reçu : ${eur(q.amount)}`, detail: `${q.supplier}${q.delay ? ` · délai ${q.delay}` : ''}${needOwner ? ` · au-delà de ${eur(OWNER_THRESHOLD)}, l’accord du propriétaire est demandé` : ''}`, waiting: 'vous', primary: { key: 'accept', label: needOwner ? 'Accepter et demander l’accord du propriétaire' : `Accepter le devis (${eur(q.amount)})` }, secondary: [{ key: 'compare', label: live.length > 1 ? 'Comparer les devis' : 'Voir le détail' }] }
      }
      if (t.approval?.status === 'refusee') return { title: 'Devis refusé par le propriétaire', detail: t.approval.comment ? `« ${t.approval.comment} »` : undefined, waiting: 'vous', primary: { key: 'send', label: 'Demander un autre devis' }, secondary: [{ key: 'addQuote', label: 'Ajouter un devis reçu' }] }
      if (quoteOk && q) return { title: 'Devis accepté · en attente du créneau', detail: `${ctx.artisanName ?? q.supplier} choisit son créneau parmi les disponibilités du locataire.`, waiting: 'artisan', primary: { key: 'book', label: 'Fixer le rendez-vous moi-même' }, secondary: [{ key: 'remindArtisan', label: 'Relancer l’artisan' }] }
      return { title: `En attente du devis${ctx.artisanName ? ` de ${ctx.artisanName}` : ''}`, detail: ctx.hasLink ? 'L’artisan a reçu le lien ; vous serez prévenu dès son envoi.' : undefined, waiting: 'artisan', primary: { key: 'remindArtisan', label: 'Relancer l’artisan' }, secondary: [{ key: 'addQuote', label: 'Ajouter un devis reçu' }, { key: 'send', label: 'Solliciter un autre artisan' }] }
    }
    case 'programme':
    case 'en_cours':
      return { title: t.intervention ? `Intervention ${when(t.intervention.date, t.intervention.time)}` : 'Intervention prévue', detail: `${ctx.artisanName ?? ''}${t.intervention?.postponed ? ` · déplacée ${t.intervention.postponed} fois` : ''} · locataire et propriétaire prévenus`, waiting: 'artisan', primary: { key: 'done', label: 'Intervention terminée' }, secondary: [{ key: 'reschedule', label: 'Déplacer le rendez-vous' }] }
    case 'resolu':
      return { title: t.artisanReport ? 'Travaux terminés · facture reçue' : 'Travaux terminés', detail: t.artisanReport?.invoice ? `Facture de ${eur(t.artisanReport.invoice.amount)} jointe par l’artisan` : 'Ajoutez la facture pour clôturer.', waiting: 'vous', primary: { key: 'close', label: 'Clôturer avec la facture' }, secondary: [] }
    default:
      return { title: 'Incident clôturé', detail: t.invoice ? `Facture ${eur(t.invoice.amount)} enregistrée en comptabilité` : undefined, waiting: null, secondary: [] }
  }
}

export const WAITING_LABEL: Record<Exclude<Waiting, null>, string> = { vous: 'À vous de jouer', artisan: 'En attente de l’artisan', proprietaire: 'En attente du propriétaire', locataire: 'En attente du locataire' }

/** Créneaux à afficher : les 7 prochains jours ouvrés à partir d'une date. */
export function nextDays(from: string, n = 6) {
  const out: string[] = []
  const d = new Date(from + 'T12:00:00')
  while (out.length < n) {
    d.setDate(d.getDate() + 1)
    if (d.getDay() !== 0) out.push(d.toISOString().slice(0, 10))
  }
  return out
}
