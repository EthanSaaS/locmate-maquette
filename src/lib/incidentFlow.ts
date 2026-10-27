/**
 * Lecture simple d'un incident : 4 étapes en langage clair, une phrase de situation,
 * qui doit agir, et UNE action principale. Les 9 étapes détaillées restent en coulisses
 * (traçabilité, notifications), mais l'utilisateur n'a jamais à les manipuler.
 */
import { HOLDER_LABEL, type Ticket } from '../data/extra'
import { TODAY, daysBetween } from '../data/seed'
import { OWNER_THRESHOLD, chosenQuote } from './incidents'
import { eur, fmtDate } from './format'

export const PHASES = ['Problème', 'Devis', 'Intervention', 'Terminé'] as const
/** Incident géré par l'assurance : l'agence ne fait que suivre, 3 étapes. */
export const FOLLOW_PHASES = ['Signalé', 'Suivi assurance', 'Résolu'] as const
export const phasesOf = (t: Ticket): readonly string[] => (t.handledBy === 'assurance' ? FOLLOW_PHASES : PHASES)
export const phaseIndex = (t: Ticket) => (t.handledBy === 'assurance' ? (t.stage === 'termine' ? 2 : 1) : phaseOf(t))
export type Waiting = 'vous' | 'artisan' | 'proprietaire' | 'locataire' | 'assurance' | null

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
  | 'byInsurer'
  | 'closeFollow'
  | 'askTenant'
  | 'takeBack'

export interface Situation {
  title: string
  detail?: string
  waiting: Waiting
  primary?: { key: ActionKey; label: string }
  secondary: { key: ActionKey; label: string }[]
}

const when = (d: string, h: string) => `${fmtDate(d, 'long').replace(/ \d{4}$/, '')} à ${h.replace(':', ' h ')}`

/** Capacités de l'offre : sans elles, l'agence fait elle-même ce que l'artisan, le propriétaire ou l'assureur feraient en ligne. */
export interface IncidentCaps {
  artisanPortal: boolean
  ownerApproval: boolean
  insurance: boolean
}
const ALL_CAPS: IncidentCaps = { artisanPortal: true, ownerApproval: true, insurance: true }

export function situation(t: Ticket, ctx: { artisanName?: string; hasLink: boolean; caps?: IncidentCaps }): Situation {
  return baseSituation(t, ctx, ctx.caps ?? ALL_CAPS)
}

function baseSituation(t: Ticket, ctx: { artisanName?: string; hasLink: boolean }, caps: IncidentCaps): Situation {
  const q = chosenQuote(t)
  const live = (t.quotes ?? []).filter((x) => x.status !== 'refuse')
  const slot = t.slotProposal?.status === 'proposee' ? t.slotProposal : undefined
  const quoteOk = !q || q.status === 'valide' || t.approval?.status === 'acceptee'
  if (t.handledBy === 'assurance' && t.stage !== 'termine') {
    const f = t.insurerFollow
    const days = f ? daysBetween(f.since, TODAY) : 0
    return {
      title: 'Géré par l’assurance · vous suivez la résolution',
      detail: `${f ? HOLDER_LABEL[f.holder] : 'Assurance'}${f?.insurer ? ` · ${f.insurer}` : ''}${f?.claimNumber ? ` · sinistre n° ${f.claimNumber}` : ''} · ${days ? `depuis ${days} j` : 'depuis aujourd’hui'}. Le locataire indiquera dans son application quand c’est résolu : l’incident se clôturera et vous serez prévenu.`,
      waiting: 'assurance',
      primary: { key: 'closeFollow', label: 'Clôturer manuellement' },
      secondary: [{ key: 'askTenant', label: 'Demander des nouvelles au locataire' }, { key: 'takeBack', label: 'Reprendre la gestion par l’agence' }],
    }
  }
  switch (t.stage) {
    case 'nouveau':
    case 'qualifier':
      return { title: t.urgency === 'urgent' ? 'Nouveau signalement urgent' : 'Nouveau signalement', detail: t.tenantSlots?.length ? `Le locataire a déjà donné ${t.tenantSlots.length} disponibilité${t.tenantSlots.length > 1 ? 's' : ''}.` : undefined, waiting: 'vous', primary: { key: 'take', label: 'L’agence gère : prendre en charge' }, secondary: [{ key: 'byInsurer', label: 'L’assurance gère : suivre seulement' }] }
    case 'pris':
      if (!caps.artisanPortal)
        return { title: 'À confier à un artisan', detail: 'Contactez l’artisan, puis enregistrez son devis ou fixez directement le rendez-vous. Le locataire suit l’avancement dans son espace.', waiting: 'vous', primary: { key: 'addQuote', label: 'Enregistrer le devis de l’artisan' }, secondary: [{ key: 'book', label: 'Petite intervention : fixer le rendez-vous' }, { key: 'byInsurer', label: 'L’assurance gère' }] }
      return { title: 'À confier à un artisan', detail: 'Il recevra un lien pour envoyer son devis et choisir un créneau parmi les disponibilités du locataire.', waiting: 'vous', primary: { key: 'send', label: 'Envoyer à un artisan' }, secondary: [{ key: 'book', label: 'Petite intervention : fixer le rendez-vous' }, { key: 'addQuote', label: 'J’ai déjà un devis' }, ...(t.insurance || !caps.insurance ? [] : [{ key: 'insure' as const, label: 'Déclarer à l’assurance' }]), { key: 'byInsurer', label: 'L’assurance gère' }] }
    case 'devis':
    case 'validation': {
      if (t.approval?.status === 'demandee' && caps.ownerApproval) return { title: 'En attente de l’accord du propriétaire', detail: q ? `${q.supplier} · ${eur(q.amount)} · demandé le ${fmtDate(t.approval.requestedAt)}` : undefined, waiting: 'proprietaire', primary: { key: 'remindOwner', label: 'Relancer le propriétaire' }, secondary: [{ key: 'compare', label: 'Voir le devis' }] }
      if (slot && quoteOk) return { title: `Créneau proposé : ${when(slot.date, slot.time)}`, detail: `${ctx.artisanName ?? 'L’artisan'} a choisi ce créneau${t.tenantSlots?.length ? ' parmi les disponibilités du locataire' : ''}.`, waiting: 'vous', primary: { key: 'confirmSlot', label: 'Confirmer le rendez-vous' }, secondary: [{ key: 'book', label: 'Choisir un autre créneau' }] }
      if (q && !quoteOk && t.approval?.status !== 'refusee') {
        const over = q.amount > OWNER_THRESHOLD
        const needOwner = over && caps.ownerApproval
        return { title: live.length > 1 ? `${live.length} devis reçus` : `Devis reçu : ${eur(q.amount)}`, detail: `${q.supplier}${q.delay ? ` · délai ${q.delay}` : ''}${needOwner ? ` · au-delà de ${eur(OWNER_THRESHOLD)}, l’accord du propriétaire est demandé` : over ? ` · au-delà de ${eur(OWNER_THRESHOLD)}, vérifiez l’accord du propriétaire prévu au mandat` : ''}`, waiting: 'vous', primary: { key: 'accept', label: needOwner ? 'Accepter et demander l’accord du propriétaire' : `Accepter le devis (${eur(q.amount)})` }, secondary: [{ key: 'compare', label: live.length > 1 ? 'Comparer les devis' : 'Voir le détail' }] }
      }
      if (t.approval?.status === 'refusee') return { title: 'Devis refusé par le propriétaire', detail: t.approval.comment ? `« ${t.approval.comment} »` : undefined, waiting: 'vous', primary: caps.artisanPortal ? { key: 'send', label: 'Demander un autre devis' } : { key: 'addQuote', label: 'Enregistrer un autre devis' }, secondary: caps.artisanPortal ? [{ key: 'addQuote', label: 'Ajouter un devis reçu' }] : [] }
      if (quoteOk && q && !caps.artisanPortal) return { title: 'Devis accepté · fixez le rendez-vous', detail: `Convenez d’un créneau avec ${ctx.artisanName ?? q.supplier}${t.tenantSlots?.length ? ' parmi les disponibilités du locataire' : ''}.`, waiting: 'vous', primary: { key: 'book', label: 'Fixer le rendez-vous' }, secondary: [] }
      if (!caps.artisanPortal) return { title: 'En attente du devis de l’artisan', detail: 'Enregistrez le devis dès que l’artisan vous l’a transmis.', waiting: 'vous', primary: { key: 'addQuote', label: 'Enregistrer le devis' }, secondary: [{ key: 'book', label: 'Fixer le rendez-vous sans devis' }] }
      if (quoteOk && q) return { title: 'Devis accepté · en attente du créneau', detail: `${ctx.artisanName ?? q.supplier} choisit son créneau parmi les disponibilités du locataire.`, waiting: 'artisan', primary: { key: 'book', label: 'Fixer le rendez-vous moi-même' }, secondary: [{ key: 'remindArtisan', label: 'Relancer l’artisan' }] }
      return { title: `En attente du devis${ctx.artisanName ? ` de ${ctx.artisanName}` : ''}`, detail: ctx.hasLink ? 'L’artisan a reçu le lien ; vous serez prévenu dès son envoi.' : undefined, waiting: 'artisan', primary: { key: 'remindArtisan', label: 'Relancer l’artisan' }, secondary: [{ key: 'addQuote', label: 'Ajouter un devis reçu' }, { key: 'send', label: 'Solliciter un autre artisan' }] }
    }
    case 'programme':
    case 'en_cours':
      return { title: t.intervention ? `Intervention ${when(t.intervention.date, t.intervention.time)}` : 'Intervention prévue', detail: `${ctx.artisanName ?? ''}${t.intervention?.postponed ? ` · déplacée ${t.intervention.postponed} fois` : ''} · locataire et propriétaire prévenus`, waiting: 'artisan', primary: { key: 'done', label: 'Intervention terminée' }, secondary: [{ key: 'reschedule', label: 'Déplacer le rendez-vous' }] }
    case 'resolu':
      return { title: t.artisanReport ? 'Travaux terminés · facture reçue' : 'Travaux terminés', detail: t.artisanReport?.invoice ? `Facture de ${eur(t.artisanReport.invoice.amount)} jointe par l’artisan` : 'Ajoutez la facture pour clôturer.', waiting: 'vous', primary: { key: 'close', label: 'Clôturer avec la facture' }, secondary: [] }
    default:
      if (t.handledBy === 'assurance') return { title: 'Incident clôturé', detail: t.insurerFollow?.closedBy === 'locataire' ? `Le locataire a indiqué le ${fmtDate(t.insurerFollow.closedAt ?? TODAY)} que le problème est résolu.` : 'Clôturé par l’agence.', waiting: null, secondary: [] }
      return { title: 'Incident clôturé', detail: t.invoice ? `Facture ${eur(t.invoice.amount)} enregistrée en comptabilité` : undefined, waiting: null, secondary: [] }
  }
}

export const WAITING_LABEL: Record<Exclude<Waiting, null>, string> = { vous: 'À vous de jouer', artisan: 'En attente de l’artisan', proprietaire: 'En attente du propriétaire', locataire: 'En attente du locataire', assurance: 'Suivi · géré par l’assurance' }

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
