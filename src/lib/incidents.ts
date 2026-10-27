import type { Provider, Ticket } from '../data/extra'
import type { Building, Lot, Tenant } from '../data/types'
import { TODAY, addDays } from '../data/seed'
import { CSS, agencyLogoHtml, esc, madeByHtml } from '../ui/LeasePrint'
import { eur, fmtDate } from './format'

export type Actor = 'Agence' | 'Propriétaire' | 'Prestataire' | 'Locataire'
export interface NextAction {
  label: string
  who: Actor
  due?: string
}

/** Seuil de validation par l'agence sans accord préalable du propriétaire (démonstration, à paramétrer par mandat). */
export const OWNER_THRESHOLD = 500

export const chosenQuote = (t: Ticket) => (t.chosen !== undefined ? t.quotes?.[t.chosen] : undefined)

/** Prochaine action, qui doit agir et pour quand : déduits de l'état de l'incident. */
export function nextAction(t: Ticket): NextAction | null {
  const fast = t.urgency === 'urgent'
  if (t.handledBy === 'assurance' && t.stage !== 'termine') return { label: 'Géré par l’assurance : le locataire confirme la résolution', who: 'Locataire' }
  if (t.slotProposal?.status === 'proposee' && !['programme', 'en_cours', 'resolu', 'termine'].includes(t.stage)) return { label: 'Répondre au créneau proposé par l’artisan', who: 'Agence', due: TODAY }
  switch (t.stage) {
    case 'nouveau':
      return { label: 'Prendre en charge le signalement', who: 'Agence', due: fast ? TODAY : addDays(t.reported, 1) }
    case 'qualifier':
      return { label: 'Qualifier : catégorie, urgence, accès au logement', who: 'Agence', due: fast ? TODAY : addDays(t.reported, 2) }
    case 'pris':
      return { label: 'Choisir un prestataire ou demander des devis', who: 'Agence', due: addDays(TODAY, fast ? 0 : 2) }
    case 'devis': {
      const received = (t.quotes ?? []).filter((q) => q.status !== 'refuse')
      if (!received.length) return { label: 'Recevoir le devis du prestataire', who: 'Prestataire', due: addDays(TODAY, 3) }
      return { label: received.length > 1 ? 'Comparer les devis et en retenir un' : 'Retenir le devis ou en demander un autre', who: 'Agence', due: addDays(TODAY, 1) }
    }
    case 'validation':
      if (t.approval?.status === 'acceptee') return { label: 'Programmer l’intervention', who: 'Agence', due: addDays(TODAY, 1) }
      if (t.approval?.status === 'refusee') return { label: 'Proposer un autre devis au propriétaire', who: 'Agence', due: addDays(TODAY, 2) }
      return { label: 'Valider ou refuser le devis', who: 'Propriétaire', due: addDays(t.approval?.requestedAt ?? TODAY, 3) }
    case 'programme':
      return { label: `Intervenir le ${t.intervention ? fmtDate(t.intervention.date) : '—'}${t.intervention ? ` à ${t.intervention.time.replace(':', ' h ')}` : ''}`, who: 'Prestataire', due: t.intervention?.date }
    case 'en_cours':
      return { label: 'Terminer les travaux et confirmer', who: 'Prestataire', due: addDays(TODAY, 1) }
    case 'resolu':
      if (t.artisanReport) return { label: t.artisanReport.invoice ? 'Valider la clôture : facture de l’artisan reçue' : 'Valider la fin des travaux signalée par l’artisan', who: 'Agence', due: addDays(TODAY, 2) }
      return t.invoice ? { label: 'Clôturer l’incident', who: 'Agence' } : { label: 'Enregistrer la facture finale', who: 'Agence', due: addDays(TODAY, 7) }
    default:
      return null
  }
}

const KEYWORDS: [RegExp, Ticket['category']][] = [
  [/fuite|eau|évier|evier|robinet|wc|toilette|siphon|ballon|canalisation|douche/i, 'Plomberie'],
  [/chauffage|radiateur|chaudi|thermostat/i, 'Chauffage'],
  [/clim/i, 'Climatisation'],
  [/électri|electri|prise|courant|disjonct|lumi/i, 'Électricité'],
  [/serrure|clé|cle |porte d|verrou|badge/i, 'Serrurerie'],
  [/four|lave-|frigo|réfrig|plaque|hotte/i, 'Électroménager'],
  [/volet|fenêtre|fenetre|placard|menuis/i, 'Menuiserie'],
]
export const guessCategory = (text: string) => KEYWORDS.find(([re]) => re.test(text))?.[1]

export interface Suggestion {
  key: string
  title: string
  detail: string
  apply?: { label: string; patch: Partial<Ticket>; log: string }
  to?: string
}

/** Une ou deux suggestions crédibles, toujours soumises à validation humaine. */
export function suggestions(t: Ticket, all: Ticket[], providers: Provider[], lots: Lot[]): Suggestion[] {
  const out: Suggestion[] = []
  if (t.stage === 'termine') return out
  const g = guessCategory(`${t.title} ${t.description}`)
  if (g && g !== t.category && (t.stage === 'nouveau' || t.stage === 'qualifier')) out.push({ key: 'cat', title: `Catégorie probable : ${g}`, detail: 'Déduite du signalement du locataire.', apply: { label: 'Appliquer', patch: { category: g }, log: `Catégorie corrigée : ${g} (suggestion validée)` } })
  const lot = lots.find((l) => l.id === t.lotId)
  const sameBuilding = (x: Ticket) => lots.find((l) => l.id === x.lotId)?.buildingId === lot?.buildingId
  const past = all.filter((x) => x.id !== t.id && x.stage === 'termine' && x.category === (g ?? t.category) && (x.lotId === t.lotId || sameBuilding(x)))
  const prev = past.find((x) => x.lotId === t.lotId) ?? past[0]
  const pvId = prev?.intervention?.providerId ?? prev?.quotes?.[prev.chosen ?? 0]?.providerId
  const pv = providers.find((p) => p.id === pvId)
  if (prev && pv && !t.intervention?.providerId && !t.quotes?.length) {
    out.push({ key: 'pv', title: `${pv.company} est déjà intervenu${prev.lotId === t.lotId ? ' dans ce logement' : ' dans l’immeuble'}`, detail: `${prev.title} · ${fmtDate(prev.reported)}${prev.invoice ? ` · ${eur(prev.invoice.amount)}` : ''}${prev.resolution ? ` · ${prev.resolution}` : ''}`, apply: { label: 'Proposer ce prestataire', patch: { intervention: { providerId: pv.id, technician: pv.contact, date: addDays(TODAY, 1), time: '09:00' } }, log: `Prestataire proposé : ${pv.company} (déjà intervenu, suggestion validée)` } })
  } else if (prev && ['nouveau', 'qualifier', 'pris', 'devis'].includes(t.stage)) {
    out.push({ key: 'sim', title: 'Incident similaire déjà traité', detail: `${prev.title} · ${fmtDate(prev.reported)}${prev.resolution ? ` · ${prev.resolution}` : ''}` })
  }
  return out.slice(0, 2)
}

export interface SheetData {
  t: Ticket
  lot: Lot
  building: Building
  tenant?: Tenant
  provider?: Provider
  agencyName: string
  agencyPhone: string
  manager?: string
}

/** Texte prêt à coller dans un e-mail ou un SMS au prestataire. Le code d'accès n'y figure que si l'agence l'a autorisé. */
export function interventionText(d: SheetData) {
  const iv = d.t.intervention
  const floor = d.lot.floor === 0 ? 'rez-de-chaussée' : `${d.lot.floor}e étage`
  const lines = [
    `Intervention · ${d.t.title}`,
    `${d.building.name}, ${d.building.address}, 98000 Monaco`,
    `Appartement ${d.lot.number} · ${floor}`,
    iv ? `Rendez-vous : ${fmtDate(iv.date, 'long')} à ${iv.time.replace(':', ' h ')}` : '',
    iv?.onSite ? `Sur place : ${iv.onSite}` : d.tenant ? `Sur place : ${d.tenant.firstName} ${d.tenant.lastName}${d.tenant.phone ? ` · ${d.tenant.phone}` : ''}` : '',
    iv?.shareAccess && d.building.access?.digicode ? `Code d’accès : ${d.building.access.digicode}` : '',
    iv?.shareAccess && d.building.access?.notes ? `Accès : ${d.building.access.notes}` : '',
    `Problème : ${d.t.description}`,
    iv?.instructions ? `Consignes : ${iv.instructions}` : '',
    `Contact agence : ${d.manager ? `${d.manager}, ` : ''}${d.agencyName} · ${d.agencyPhone}`,
  ]
  return lines.filter(Boolean).join('\n')
}

export function interventionHtml(d: SheetData) {
  const iv = d.t.intervention
  const row = (k: string, v?: string) => (v ? `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>` : '')
  const floor = d.lot.floor === 0 ? 'Rez-de-chaussée' : `${d.lot.floor}e étage`
  const body = `<div class="head"><div class="agency">${agencyLogoHtml()}<div><b>${esc(d.agencyName)}</b><br>${esc(d.agencyPhone)}</div></div><div class="ref">Fiche d’intervention<br>Réf. ${esc(d.t.id.toUpperCase())}<br>Éditée le ${esc(fmtDate(TODAY, 'long'))}</div></div>
<div class="title"><div class="k">Fiche d’intervention</div><h1>${esc(d.t.title)}</h1><div class="r">${esc(d.t.category)}${d.t.urgency === 'urgent' ? ' · urgent' : ''}</div></div>
<section><h2>Prestataire</h2><table class="money">${row('Entreprise', d.provider?.company)}${row('Technicien', iv?.technician)}${row('Téléphone', d.provider?.phone)}${row('E-mail', d.provider?.email)}</table></section>
<section><h2>Rendez-vous</h2><table class="money">${row('Date', iv ? fmtDate(iv.date, 'long') : 'À convenir')}${row('Heure', iv?.time.replace(':', ' h '))}${row('Contact sur place', iv?.onSite ?? (d.tenant ? `${d.tenant.firstName} ${d.tenant.lastName}` : undefined))}${row('Téléphone sur place', d.tenant?.phone)}</table></section>
<section><h2>Adresse et accès</h2><table class="money">${row('Immeuble', d.building.name)}${row('Adresse', `${d.building.address}, 98000 Monaco`)}${row('Étage', floor)}${row('Appartement', d.lot.number)}${iv?.shareAccess ? row('Code d’accès', d.building.access?.digicode) + row('Consignes d’accès', d.building.access?.notes) : row('Code d’accès', 'Communiqué par l’agence le jour du rendez-vous')}</table></section>
<section><h2>Problème signalé</h2><p>${esc(d.t.description)}</p>${d.t.photos ? `<p style="font-size:8.5pt;color:#7a8599">${d.t.photos} photo(s) transmise(s) par le locataire, disponibles dans LocMate.</p>` : ''}${iv?.instructions ? `<p><span class="v">Consignes :</span> ${esc(iv.instructions)}</p>` : ''}</section>
<section class="keep"><h2>Compte rendu du technicien</h2><p class="blank" style="display:block;height:70px;border:1px dashed #cdd5e1;border-radius:8px"></p><div class="sign"><div><b>Technicien</b>Date, heure de fin et signature</div><div><b>Occupant</b>Signature</div></div></section>
<div class="foot">Fiche d’intervention · ${esc(d.agencyName)} · document de démonstration · à transmettre uniquement au prestataire mandaté</div>`
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Fiche d’intervention ${esc(d.t.id)}</title><link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700&display=swap" rel="stylesheet"><style>${CSS}</style></head><body><div class="bar"><button onclick="window.print()">Imprimer</button></div><div class="sheet">${body}${madeByHtml()}</div><script>try{if(window.frameElement)document.querySelector('.bar').remove()}catch(e){}</script></body></html>`
}
