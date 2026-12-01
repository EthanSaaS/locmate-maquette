/**
 * Modèles de messages de l'agence (Paramètres › Relances et automatisations › Modèles de messages).
 * Un modèle contient des variables entre accolades, remplies automatiquement pour chaque destinataire
 * au moment de l'envoi (manuel ou automatique). Le texte reste modifiable avant chaque envoi manuel.
 * Formulations d'exemple, à valider par l'agence (et par un juriste pour la mise en demeure).
 */
import { ed } from '../lib/edition'
import { TODAY, addDays } from '../data/seed'
import type { Echeance } from '../data/types'
import { dueOf } from './finance'
import { eur, fmtDate } from './format'

export type TemplateId = 'relance-1' | 'relance-2' | 'relance-3' | 'appel-fonds' | 'avis' | 'assurance'
export interface MessageTemplate {
  id: TemplateId
  label: string
  to: 'locataire' | 'proprietaire'
  /** Où il sert : affiché dans les réglages. */
  usage: string
  text: string
}

export const VARIABLES: Record<MessageTemplate['to'], { key: string; label: string }[]> = {
  locataire: [
    { key: 'civilite', label: 'Madame / Monsieur' },
    { key: 'prenom', label: 'Prénom' },
    { key: 'nom', label: 'Nom' },
    { key: 'montant', label: 'Montant dû' },
    { key: 'echeances', label: 'Mois concernés' },
    { key: 'bien', label: 'Bien' },
    { key: 'date_limite', label: 'Date limite (+8 jours)' },
    { key: 'gestionnaire', label: 'Gestionnaire' },
    { key: 'agence', label: 'Agence' },
  ],
  proprietaire: [
    { key: 'proprietaire', label: 'Propriétaire' },
    { key: 'montant', label: 'Montant' },
    { key: 'reference', label: 'Référence' },
    { key: 'motif', label: 'Motif' },
    { key: 'bien', label: 'Bien' },
    { key: 'gestionnaire', label: 'Gestionnaire' },
    { key: 'agence', label: 'Agence' },
  ],
}

export const DEFAULT_TEMPLATES: MessageTemplate[] = [
  { id: 'relance-1', label: 'Rappel amiable', to: 'locataire', usage: ed('Relance J+5 · application', 'Relance J+5 · e-mail'), text: 'Bonjour {civilite} {nom},\n\nSauf erreur de notre part, {montant} restent à régler pour {echeances} ({bien}). Merci de procéder au règlement dès que possible, ou de nous écrire ici en cas de difficulté.\n\n{gestionnaire} · {agence}' },
  { id: 'relance-2', label: 'Relance formelle', to: 'locataire', usage: ed('Relance J+15 · application', 'Relance J+15 · e-mail'), text: 'Bonjour {civilite} {nom},\n\nMalgré notre précédent rappel, {montant} restent impayés à ce jour pour {echeances} ({bien}). Merci de régulariser avant le {date_limite}. Nous restons disponibles pour convenir d’un échéancier.\n\n{gestionnaire} · {agence}' },
  { id: 'relance-3', label: 'Mise en demeure', to: 'locataire', usage: 'Relance J+30 · courrier recommandé (modèle à valider par un juriste)', text: '{civilite} {nom},\n\nNous vous mettons en demeure de régler la somme de {montant} due pour {echeances} ({bien}) avant le {date_limite}. À défaut, le bailleur pourra engager les démarches prévues au bail.\n\n{gestionnaire} · {agence}' },
  { id: 'appel-fonds', label: 'Appel de fonds', to: 'proprietaire', usage: 'Envoi d’un appel de fonds · avec la lettre en PDF', text: 'Bonjour {proprietaire},\n\nNous vous adressons l’appel de fonds {reference} de {montant} pour {motif} ({bien}). Merci d’effectuer le versement sur le compte mandant en rappelant la référence {reference}.\n\n{gestionnaire} · {agence}' },
  { id: 'avis', label: 'Avis d’échéance', to: 'locataire', usage: 'Envoi des avis d’échéance · avec l’avis en PDF', text: 'Bonjour {civilite} {nom},\n\nVotre avis d’échéance pour {echeances} est joint : {montant} à régler à l’échéance ({bien}).\n\n{agence}' },
  { id: 'assurance', label: 'Attestation d’assurance', to: 'locataire', usage: 'Demande avant l’expiration de l’attestation', text: `Bonjour {civilite} {nom},\n\nVotre attestation d’assurance habitation pour {bien} arrive à expiration. Merci de nous transmettre la nouvelle attestation ${ed('depuis votre espace', 'en réponse à cet e-mail')}.\n\n{gestionnaire} · {agence}` },
]

/** Remplace chaque {variable} connue ; une variable inconnue reste visible pour être corrigée. */
export function render(text: string, vars: Record<string, string>) {
  return text.replace(/\{([a-z_]+)\}/g, (m, k: string) => (k in vars ? vars[k] : m))
}

const MONTH = (p: string) => new Date(`${p}-01T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} et ${xs[xs.length - 1]}`)

type Ctx = {
  tenants: { id: string; civility: string; firstName: string; lastName: string; lotId: string | null }[]
  lots: { id: string; number: string; buildingId: string }[]
  buildings: { id: string; name: string }[]
  echeances: Echeance[]
  agency: { name: string }
  meName: string
}
const place = (c: Ctx, lotId?: string | null) => {
  const l = c.lots.find((x) => x.id === lotId)
  return l ? `${c.buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}` : ''
}

/** Variables d'un locataire : montant et mois impayés calculés à partir de ses échéances. */
export function tenantVars(c: Ctx, tenantId: string, opts: { amount?: number; periods?: string[] } = {}): Record<string, string> {
  const t = c.tenants.find((x) => x.id === tenantId)
  const open = c.echeances.filter((e) => e.tenantId === tenantId && e.due <= TODAY && dueOf(e) > 0)
  const periods = opts.periods ?? open.map((e) => e.period)
  return {
    civilite: t?.civility === 'Mme' ? 'Madame' : 'Monsieur',
    prenom: t?.firstName ?? '',
    nom: t?.lastName ?? '',
    montant: eur(opts.amount ?? open.reduce((a, e) => a + dueOf(e), 0), true),
    echeances: list(periods.map(MONTH)) || 'votre loyer',
    bien: place(c, t?.lotId),
    date_limite: fmtDate(addDays(TODAY, 8), 'long'),
    gestionnaire: c.meName,
    agence: c.agency.name,
  }
}

export function ownerVars(c: Ctx & { owners: { id: string; name: string }[] }, p: { ownerId: string; amount: number; reference: string; motif: string; lotId?: string }): Record<string, string> {
  return {
    proprietaire: c.owners.find((o) => o.id === p.ownerId)?.name ?? '',
    montant: eur(p.amount, true),
    reference: p.reference,
    motif: p.motif,
    bien: place(c, p.lotId),
    gestionnaire: c.meName,
    agence: c.agency.name,
  }
}

/** Contexte de remplissage à partir de l'état de l'application. */
export function ctxOf(s: Omit<Ctx, 'meName'> & { team: { id: string; name: string }[]; meId: string; owners: { id: string; name: string }[] }) {
  return { tenants: s.tenants, lots: s.lots, buildings: s.buildings, echeances: s.echeances, agency: s.agency, owners: s.owners, meName: s.team.find((m) => m.id === s.meId)?.name ?? 'Camille Rinaldi' }
}
export const relanceTemplateId = (level: number) => (`relance-${Math.min(3, Math.max(1, level))}`) as TemplateId
