/**
 * Pièces jointes des relances : la lettre de relance en PDF (détail des échéances impayées)
 * et l'avis d'échéance de chaque période concernée. Générées à la demande depuis les données.
 */
import type { Echeance } from '../data/types'
import type { AgencyProfile } from '../data/team'
import { TODAY, addMonths } from '../data/seed'
import { avisHtml, docContext, docPage, type AvisDoc } from './financeDocs'
import type { Lease } from '../data/types'
import { eur, fmtDate, monthLabel } from './format'
import { esc } from '../ui/LeasePrint'

export interface RelanceAttachment {
  name: string
  kind: 'relance' | 'avis'
  echeanceId?: string
}
interface Ctx {
  echeances: Echeance[]
  tenants: { id: string; civility?: string; firstName: string; lastName: string; lotId: string | null }[]
  lots: { id: string; number: string; buildingId: string }[]
  buildings: { id: string; name: string; address: string }[]
  leases: { id: string; ref: string }[]
  agency: AgencyProfile
}

const paid = (e: Echeance) => e.payments.reduce((a, p) => a + p.amount, 0)
const called = (e: Echeance) => e.rent + e.charges + (e.vat ?? 0)
export const unpaidOf = (c: Pick<Ctx, 'echeances'>, tenantId: string, at = TODAY) => c.echeances.filter((e) => e.tenantId === tenantId && e.due <= at && called(e) - paid(e) > 0.004).sort((a, b) => a.due.localeCompare(b.due))
const lastDay = (period: string) => {
  const [y, m] = period.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
}
export const avisName = (e: Pick<Echeance, 'period'>) => `Avis d’échéance ${monthLabel(e.period)}.pdf`
export const relanceName = (subject: string, date: string) => `${subject} du ${fmtDate(date)}.pdf`.replace(/\//g, '-')

/** Pièces jointes d'une relance : la lettre, puis un avis par échéance impayée. */
export function relanceAttachments(c: Pick<Ctx, 'echeances'>, tenantId: string, subject: string, date: string): RelanceAttachment[] {
  return [{ name: relanceName(subject, date), kind: 'relance' }, ...unpaidOf(c, tenantId, date).map((e) => ({ name: avisName(e), kind: 'avis' as const, echeanceId: e.id }))]
}

function where(c: Ctx, lotId: string) {
  const l = c.lots.find((x) => x.id === lotId)
  const b = c.buildings.find((x) => x.id === l?.buildingId)
  return { where: l ? `${b?.name ?? ''} · ${l.number}` : '', address: b?.address ?? '' }
}

export function avisDocFor(c: Ctx, e: Echeance): AvisDoc {
  const t = c.tenants.find((x) => x.id === e.tenantId)
  const from = `${e.period}-01`
  const to = lastDay((e.months ?? 1) > 1 ? addMonths(from, (e.months ?? 1) - 1).slice(0, 7) : e.period)
  const days = Number(to.slice(8))
  const { where: w, address } = where(c, e.lotId)
  return {
    ref: c.leases.find((l) => l.id === e.leaseId)?.ref ?? '',
    tenant: t ? { civility: t.civility ?? '', firstName: t.firstName, lastName: t.lastName } : undefined,
    where: w,
    address,
    periodFrom: from,
    periodTo: to,
    due: e.due,
    parts: [{ from, to, days, rent: e.rent, charges: e.charges }],
    periodDays: days,
    prorata: false,
    rent: e.rent,
    charges: e.charges,
    vat: e.vat ?? 0,
    vatRate: e.vatRate,
    total: called(e),
    iban: c.agency.mandantIban,
    ...extras(c, e, from),
  }
}
/** Logement et bail sur l'avis joint (sans reste dû : chaque mois impayé a son propre avis dans la relance). */
function extras(c: Ctx, e: Echeance, from: string) {
  const full = c.leases.find((l) => l.id === e.leaseId) as Lease | undefined
  const st = c as unknown as Partial<Parameters<typeof docContext>[0]>
  if (!full?.start || !st.owners || !st.echeances) return {}
  const { lease, lot, owner, nextRevision } = docContext({ echeances: st.echeances, owners: st.owners, lots: st.lots ?? [], buildings: st.buildings ?? [], done: st.done }, full, from)
  return { lease: { ...lease, months: e.months ?? 1 }, lot, owner, nextRevision }
}

export function relanceHtml(c: Ctx, r: { tenantId: string; level: number; subject: string; text?: string; date: string }) {
  const t = c.tenants.find((x) => x.id === r.tenantId)
  const rows = unpaidOf(c, r.tenantId, r.date)
  const lotId = rows[0]?.lotId ?? t?.lotId ?? ''
  const { where: w, address } = where(c, lotId)
  const total = rows.reduce((a, e) => a + called(e) - paid(e), 0)
  const ref = c.leases.find((l) => l.id === rows[0]?.leaseId)?.ref ?? ''
  const name = t ? `${t.civility ?? ''} ${t.firstName} ${t.lastName}`.trim() : 'Le locataire'
  const rar = r.level >= 3
  const body = `<p style="margin:0 0 10px"><b>${esc(name)}</b><br>${esc(w)}<br>${esc(address)}</p>
${rar ? '<p style="font-weight:700;margin:0 0 8px">Lettre recommandée avec accusé de réception</p>' : ''}
<h2>${esc(r.subject)}</h2>
<p class="muted">Monaco, le ${esc(fmtDate(r.date, 'long'))} · bail ${esc(ref)}</p>
<p>${esc(r.text ?? `Sauf erreur de notre part, les sommes ci-dessous restent dues. Merci de régulariser dès que possible.`).replace(/\n/g, '<br>')}</p>
<table class="t"><tr><th>Période</th><th>Échéance</th><th class="n">Appelé</th><th class="n">Réglé</th><th class="n">Reste dû</th></tr>
${rows.map((e) => `<tr><td>${esc(monthLabel(e.period))}</td><td>${esc(fmtDate(e.due))}</td><td class="n">${eur(called(e), true)}</td><td class="n">${eur(paid(e), true)}</td><td class="n">${eur(called(e) - paid(e), true)}</td></tr>`).join('')}
<tr class="tot"><td colspan="4">Total restant dû au ${esc(fmtDate(r.date))}</td><td class="n">${eur(total, true)}</td></tr></table>
<p>Règlement par virement sur le compte mandant de l’agence : <b>${esc(c.agency.mandantIban)}</b>, en indiquant la référence <b>${esc(ref)}</b>.</p>
<p class="muted">Pièces jointes : ${rows.map((e) => esc(avisName(e).replace('.pdf', ''))).join(', ') || 'aucune'}.</p>
${rar ? '<p class="muted">La mise en demeure n’est valable qu’envoyée par lettre recommandée avec accusé de réception : ce PDF est à imprimer et à envoyer par la poste.</p>' : ''}`
  return docPage(r.subject, `Bail ${ref}`, c.agency, body, 'Relance · texte à valider')
}

export function attachmentHtml(c: Ctx, a: RelanceAttachment, r: { tenantId: string; level: number; subject: string; text?: string; date: string }) {
  if (a.kind === 'avis') {
    const e = c.echeances.find((x) => x.id === a.echeanceId)
    return e ? avisHtml(avisDocFor(c, e), c.agency) : ''
  }
  return relanceHtml(c, r)
}
