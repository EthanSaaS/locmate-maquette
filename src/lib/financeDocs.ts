/**
 * Documents financiers et comptables (HTML A4 imprimable en PDF), tenus par lot.
 * Les comptables et commissaires aux comptes lisent par bien ; le propriétaire n'est qu'un regroupement.
 * Modèles de démonstration : plan de comptes et présentations à valider avec l'expert-comptable de l'agence.
 */
import type { BankLine, BankStatement, FundCall, SupplierInvoice } from '../data/accounting'
import { BEARER_LABEL, FUNDS_LABEL, FUND_REASON, MATCH_LABEL } from '../data/accounting'
import { PERIOD, TODAY } from '../data/seed'
import type { AgencyProfile } from '../data/team'
import type { Building, Echeance, Lease, Lot, Owner, Tenant } from '../data/types'
import type { AccountRow } from './tenantAccount'
import { SOURCE_LABEL, refundOf, type DepositSettlement } from './deposits'
import type { MonthLot, MonthRow, OwnerYearLot, PeriodLot, ownerQuarter, ownerYear, yearEnd } from './annual'
import { eur, fmtDate, monthLabel } from './format'
import { euroWords } from './words'
import type { Entry } from './ledger'
import { addMonths } from '../domain/lease'
import { nextRevision, rulesOf, type Done } from './leaseTasks'
import { JOURNALS } from './ledger'
import type { LotAccount } from './lotAccounts'
import { CSS, agencyLogoHtml, esc, madeByHtml } from '../ui/LeasePrint'

const XCSS = `
table.t{width:100%;border-collapse:collapse;font-size:8.6pt;margin:4px 0 12px}
table.t th{text-align:left;font-size:7.4pt;color:#7a8599;text-transform:uppercase;letter-spacing:.04em;border-bottom:1px solid #dfe4ec;padding:5px 6px;white-space:nowrap}
table.t td{border-bottom:1px solid #eef1f5;padding:5px 6px;vertical-align:top}
table.t td.n,table.t th.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
table.t tr.tot td{font-weight:700;border-top:1.5px solid #0b1530;border-bottom:none}
table.t tr.sub td{background:#f5f7fb;font-weight:600}
.lot{page-break-inside:avoid;margin-top:14px}
.lot h3{font-size:10.5pt;margin:0 0 2px}
.muted{color:#7a8599}.neg{color:#b42318}.pos{color:#0f7a4a}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:8px 0 14px}
.kpis div{border:1px solid #e3e7ee;border-radius:10px;padding:8px 10px}.kpis b{display:block;font-size:12pt}.kpis span{font-size:7.6pt;color:#7a8599}
.pb{page-break-before:always}
.ok{display:inline-block;padding:1px 7px;border-radius:99px;font-size:7.6pt;font-weight:700;background:#e7f7ef;color:#0f7a4a}
.ko{display:inline-block;padding:1px 7px;border-radius:99px;font-size:7.6pt;font-weight:700;background:#fde8e8;color:#b42318}
`
const n2 = (n: number) => (Math.abs(n) < 0.005 ? '—' : eur(n, true))
/** Mois affiché (suit le sélecteur de mois des Finances). */
const monthNow = () => monthLabel(PERIOD)
const lotTitle = (a: LotAccount) => `${a.building?.name ?? ''} · lot ${a.lot.number}`

function page(title: string, ref: string, agency: AgencyProfile, body: string | string[], note = 'Document de démonstration · présentation à valider avec l’expert-comptable', css = '', edited = TODAY) {
  const head = `<div class="head"><div class="agency">${agencyLogoHtml()}<div><b>${esc(agency.legal)}</b><br>${esc(agency.address)}<br>${esc(agency.carte)}</div></div><div class="ref">${esc(title)}<br>${esc(ref)}<br>Édité le ${esc(edited === TODAY ? fmtDate(edited, 'long') : dayLong(edited))}</div></div>`
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${esc(title)}</title><link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700&display=swap" rel="stylesheet"><style>${CSS}${XCSS}${css}</style></head><body><div class="bar"><button onclick="window.print()">Imprimer ou enregistrer en PDF</button></div>${(Array.isArray(body) ? body : [body]).map((b, i, all) => `<div class="sheet">${head}${b}${i === all.length - 1 ? `<div class="foot">${esc(title)} · ${esc(agency.name)} · ${esc(note)}</div>${madeByHtml()}` : ''}</div>`).join('')}<script>try{if(window.frameElement)document.querySelector('.bar').remove()}catch(e){}</script></body></html>`
}

// ── 1. Relevé de compte d'un lot ──
export function lotStatementHtml(a: LotAccount, agency: AgencyProfile) {
  const rows = a.moves.map((m) => `<tr><td>${esc(fmtDate(m.date))}</td><td>${esc(m.label)}${m.detail ? `<div class="muted">${esc(m.detail)}</div>` : ''}</td><td>${esc(m.piece ?? '')}</td><td class="n ${m.amount < 0 ? 'neg' : 'pos'}">${n2(m.amount)}</td></tr>`).join('')
  const body = `<div class="title"><div class="k">Compte du lot · ${esc(monthNow())}</div><h1>${esc(lotTitle(a))}</h1><div class="r">${esc(a.building?.address ?? '')}, 98000 Monaco · ${esc(a.lot.type)} · ${a.lot.surface} m²</div></div>
<section><table class="money"><tr><td>Propriétaire</td><td>${esc(a.owner?.name ?? '')}</td></tr><tr><td>Bail</td><td>${a.lease && a.tenant ? `${esc(a.tenant.firstName)} ${esc(a.tenant.lastName)} · du ${esc(fmtDate(a.lease.start))} au ${esc(fmtDate(a.lease.end))} (réf. ${esc(a.lease.ref)})` : 'Aucun bail en cours (lot vacant)'}</td></tr><tr><td>Dépôt de garantie détenu</td><td>${n2(a.deposit)}</td></tr></table></section>
<div class="kpis"><div><span>Encaissé</span><b>${n2(a.collected)}</b></div><div><span>Honoraires et charges</span><b>${n2(-(a.fees + a.charges))}</b></div><div><span>Reversé</span><b>${n2(-a.reversed)}</b></div><div><span>Disponible</span><b class="${a.available < 0 ? 'neg' : ''}">${n2(a.available)}</b></div></div>
<section><h2>Mouvements du mois</h2><table class="t"><tr><th>Date</th><th>Libellé</th><th>Pièce</th><th class="n">Montant</th></tr>${rows || '<tr><td colspan="4" class="muted">Aucun mouvement</td></tr>'}<tr class="tot"><td colspan="3">Disponible pour le lot</td><td class="n">${n2(a.available)}</td></tr></table>
${a.unpaid ? `<p class="neg">Loyer restant dû par le locataire : ${n2(a.unpaid)}</p>` : ''}${a.toCall ? `<p>Appels de fonds en cours : <b>${n2(a.toCall)}</b></p>` : ''}</section>`
  return page('Relevé de compte du lot', `${lotTitle(a)} · ${monthNow()}`, agency, body)
}

// ── 2. Grand livre détaillé par lot ──
export function grandLivreLotsHtml(accounts: LotAccount[], agency: AgencyProfile) {
  const parts = accounts
    .filter((a) => a.entries.length)
    .map((a) => {
      const es = [...a.entries].sort((x, y) => x.date.localeCompare(y.date) || x.account.localeCompare(y.account))
      const d = es.reduce((s, e) => s + e.debit, 0)
      const c = es.reduce((s, e) => s + e.credit, 0)
      return `<div class="lot"><h3>${esc(lotTitle(a))} <span class="muted" style="font-weight:400">· ${esc(a.owner?.name ?? '')}${a.lease ? ` · bail ${esc(a.lease.ref)}` : ' · vacant'}</span></h3><table class="t"><tr><th>Date</th><th>Jnl</th><th>Pièce</th><th>Compte</th><th>Libellé</th><th class="n">Débit</th><th class="n">Crédit</th></tr>${es.map((e) => `<tr><td>${esc(fmtDate(e.date))}</td><td>${esc(e.j)}</td><td>${esc(e.piece)}</td><td>${esc(e.account)}</td><td>${esc(e.label)}</td><td class="n">${n2(e.debit)}</td><td class="n">${n2(e.credit)}</td></tr>`).join('')}<tr class="tot"><td colspan="5">Total du lot · solde du compte 467 : ${n2(a.ledgerBalance)}</td><td class="n">${n2(d)}</td><td class="n">${n2(c)}</td></tr></table></div>`
    })
    .join('')
  const body = `<div class="title"><div class="k">Grand livre · ${esc(monthNow())}</div><h1>Grand livre détaillé par lot</h1><div class="r">Comptabilité de gestion · journaux BQ (banque) et OD · un seul compte 467 par lot, uniquement les mouvements d’argent réels</div></div>${parts}`
  return page('Grand livre par lot', monthNow(), agency, body)
}

// ── 3. Balance des comptes de lots ──
export function balanceLotsHtml(accounts: LotAccount[], agency: AgencyProfile) {
  const sum = (k: keyof LotAccount) => accounts.reduce((s, a) => s + (a[k] as number), 0)
  const rows = accounts.map((a) => `<tr><td>${esc(lotTitle(a))}</td><td>${esc(a.owner?.name ?? '')}</td><td class="n">${n2(a.collected)}</td><td class="n">${n2(a.fees)}</td><td class="n">${n2(a.charges)}</td><td class="n">${n2(a.reversed)}</td><td class="n">${n2(a.callsPaid)}</td><td class="n ${a.available < 0 ? 'neg' : ''}">${n2(a.available)}</td><td class="n">${n2(a.deposit)}</td></tr>`).join('')
  const body = `<div class="title"><div class="k">Balance · ${esc(monthNow())}</div><h1>Balance des comptes de lots</h1><div class="r">${accounts.length} lots · somme des disponibles = dû aux propriétaires</div></div>
<table class="t"><tr><th>Lot</th><th>Propriétaire</th><th class="n">Encaissé</th><th class="n">Honoraires</th><th class="n">Charges</th><th class="n">Reversé</th><th class="n">Appels réglés</th><th class="n">Disponible</th><th class="n">Dépôt</th></tr>${rows}<tr class="tot"><td colspan="2">Total</td><td class="n">${n2(sum('collected'))}</td><td class="n">${n2(sum('fees'))}</td><td class="n">${n2(sum('charges'))}</td><td class="n">${n2(sum('reversed'))}</td><td class="n">${n2(sum('callsPaid'))}</td><td class="n">${n2(sum('available'))}</td><td class="n">${n2(sum('deposit'))}</td></tr></table>`
  return page('Balance des comptes de lots', monthNow(), agency, body)
}

// ── 4. Appels de fonds du mois ──
export function fundCallsHtml(calls: FundCall[], accounts: LotAccount[], owners: Owner[], invoices: SupplierInvoice[], agency: AgencyProfile) {
  const list = calls.filter((c) => c.status !== 'annule')
  const letters = list.filter((c) => c.status !== 'regle').map((c) => fundCallLetter(c, accounts, owners, invoices, agency))
  // Un seul appel : la lettre au propriétaire, sans le récapitulatif interne de l'agence
  if (list.length === 1 && letters.length === 1) return page('Appel de fonds', list[0].ref, agency, letters, 'document de démonstration', DOC_CSS)
  const sum = (xs: FundCall[]) => xs.reduce((a, c) => a + c.amount, 0)
  const plural = (n: number) => `${n} appel${n > 1 ? 's' : ''}`
  const groups = [
    { t: 'À valider · rien n’est envoyé sans vous', xs: list.filter((c) => c.status === 'a_valider') },
    { t: 'Envoyés · en attente du versement', xs: list.filter((c) => c.status === 'envoye') },
    { t: 'Réglés ce mois', xs: list.filter((c) => c.status === 'regle') },
  ]
  const owners_ = new Set(list.map((c) => c.ownerId)).size
  const fig = (lab: string, xs: FundCall[], sub: string, muted = false) => `<div><div class="lab">${esc(lab)}</div><div class="big" style="font-size:20pt${muted || !xs.length ? ';color:#5b6578' : ''}">${eur(sum(xs), true)}</div><div class="sm">${esc(sub)}</div></div>`
  const sent = groups[1].xs
  const lastSent = sent.map((c) => c.sentAt ?? '').sort().at(-1)
  const recap = `<div class="top" style="grid-template-columns:1fr"><div><div class="k">Document interne · agence</div><h1>Appels de fonds · ${esc(monthNow())}</h1><div class="r">${plural(list.length)} · ${owners_} propriétaire${owners_ > 1 ? 's' : ''} · préparés par LocMate à partir des factures</div></div></div>
<div class="hero" style="grid-template-columns:1fr 1fr 1fr">${fig('À valider', groups[0].xs, plural(groups[0].xs.length))}${fig('Envoyés · en attente', sent, `${plural(sent.length)}${lastSent ? ` · envoyé le ${fmtDate(lastSent, 'long').replace(/ \d{4}$/, '')}` : ''}`)}${fig('Réglés ce mois', groups[2].xs, groups[2].xs.length ? plural(groups[2].xs.length) : 'aucun versement reçu', true)}</div>
<h2 class="s">Le détail</h2><table class="t"><tr><th>Réf.</th><th>Propriétaire · bien</th><th>Facture</th><th>Motif</th><th class="n">Montant</th></tr>${groups.map((g) => `<tr class="sub"><td colspan="4">${esc(g.t)}</td><td class="n">${g.xs.length ? eur(sum(g.xs), true) : '—'}</td></tr>${g.xs.map((c) => { const a = accounts.find((x) => x.lot.id === c.lotId); const inv = invoices.find((i) => i.id === c.invoiceId); return `<tr><td style="white-space:nowrap">${esc(c.ref)}</td><td>${esc(owners.find((o) => o.id === c.ownerId)?.name ?? '')}<div class="muted">${a ? esc(lotTitle(a)) : ''}</div></td><td>${inv ? `${esc(inv.number)} · ${esc(inv.supplier)}` : '—'}</td><td>${esc(FUND_SHORT[c.reason])}</td><td class="n">${eur(c.amount, true)}</td></tr>` }).join('') || '<tr><td colspan="5" class="muted">Aucun</td></tr>'}`).join('')}<tr class="tot"><td colspan="4">Total des appels ${esc(deM(monthNow()))}</td><td class="n">${eur(sum(list), true)}</td></tr></table>
<p class="note">Ce récapitulatif reste à l’agence : il n’est jamais envoyé au propriétaire. ${letters.length ? `Les lettres aux propriétaires suivent, une par appel.` : ''}</p>`
  return page('Appels de fonds', monthNow(), agency, [recap, ...letters], 'document de démonstration', DOC_CSS)
}
const FUND_SHORT: Record<FundCall['reason'], string> = { avance_agence: 'Avance de l’agence', fonds_insuffisants: 'Solde du bien insuffisant', travaux: 'Provision pour travaux' }

/** Lettre d'appel de fonds au propriétaire (modèle validé sur le canvas) : pourquoi, combien, avant quand, comment régler, la facture. */
function fundCallLetter(c: FundCall, accounts: LotAccount[], owners: Owner[], invoices: SupplierInvoice[], agency: AgencyProfile) {
  const a = accounts.find((x) => x.lot.id === c.lotId)
  const o = owners.find((x) => x.id === c.ownerId)
  const inv = invoices.find((i) => i.id === c.invoiceId)
  const name = o?.name ?? ''
  const dear = o?.kind === 'societe' ? 'Madame, Monsieur' : /^Mme\b/.test(name) ? 'Madame' : /^M\.\s/.test(name) ? 'Monsieur' : 'Madame, Monsieur'
  const place = a ? `${a.building?.name ?? ''} (lot ${a.lot.number})` : ''
  const where = a ? lotTitle(a) : ''
  const work = inv ? (inv.category && inv.category !== 'Autre' ? inv.category : inv.supplier) : c.label
  const lower = work.charAt(0).toLowerCase() + work.slice(1)
  const paidOn = inv?.history.find((h) => /réglée|payée/i.test(h.label))?.date ?? inv?.date
  const vacant = a ? !a.lease || a.lot.status === 'vacant' : false
  const t = {
    avance_agence: { h1: 'Remboursement d’une facture avancée', why: `Pour votre bien ${place}, notre agence a réglé à votre place la facture ci-dessous, afin que l’entreprise soit payée à temps. Nous vous remercions de bien vouloir nous rembourser ce montant.`, lab: 'À nous rembourser', sm: paidOn ? `Facture déjà payée par l’agence le ${dayLong(paidOn)}.` : '' },
    fonds_insuffisants: { h1: 'Facture à régler pour votre bien', why: `Le compte de votre bien ${place} ne permet pas de régler la facture ci-dessous${vacant ? ' : le logement étant vide, aucun loyer n’est encaissé ce mois-ci' : ''}. Nous vous remercions de bien vouloir verser ce montant pour que nous puissions payer l’entreprise.`, lab: inv?.due ? `À verser avant le ${dayLong(inv.due)}` : 'À verser', sm: inv?.due ? 'Date à laquelle l’entreprise doit être payée.' : '' },
    travaux: { h1: 'Provision pour travaux', why: `Des travaux sont prévus pour votre bien ${place}. Nous vous remercions de bien vouloir verser la provision ci-dessous, qui sera conservée sur le compte de votre bien jusqu’au paiement de l’entreprise.`, lab: 'À verser', sm: '' },
  }[c.reason]
  const rows = inv
    ? `<tr><td>Facture ${esc(inv.number)} du ${esc(fmtDate(inv.date))}<span class="src">${esc(inv.supplier)}${work !== inv.supplier ? ` · ${esc(lower)}` : ''}</span></td><td>${eur(inv.ht, true)} HT</td></tr>${inv.vat ? `<tr><td>TVA</td><td>${eur(inv.vat, true)}</td></tr>` : ''}${Math.abs(inv.ttc - c.amount) > 0.01 ? `<tr><td>Déjà couvert par le compte du bien</td><td>− ${eur(inv.ttc - c.amount, true)}</td></tr>` : ''}`
    : `<tr><td>${esc(c.label)}</td><td>${eur(c.amount, true)}</td></tr>`
  const top = `<div class="top"><div><div class="k">Appel de fonds · ${esc(c.ref)}</div><h1>${esc(t.h1)}</h1><div class="r">${esc(where)}${a?.building?.address ? ` · ${esc(a.building.address)}` : ''}</div></div><div class="addr"><b>${esc(name)}</b><br>${esc(o?.address ?? '')}</div></div>`
  const hero = `<div class="hero"><div><div class="lab">${esc(t.lab)}</div><div class="big">${eur(c.amount, true)}</div><div class="sm">${t.sm ? `${esc(t.sm)}<br>` : ''}Par virement, référence <b>${esc(c.ref)}</b>.</div></div><table class="money" style="margin:0">${rows}<tr class="t"><td>Montant à verser</td><td>${eur(c.amount, true)}</td></tr></table></div>`
  const pay = `<div class="pay"><h2>Comment régler</h2><div><div class="l">Virement sur le compte mandant</div><div class="v">${esc(agency.mandantIban)}</div><div class="x">${esc([agency.bank, agency.legal].filter(Boolean).join(' · '))}</div></div><div><div class="l">Référence à indiquer</div><div class="refv">${esc(c.ref)}</div><div class="x">pour que votre versement soit reconnu</div></div></div>`
  const fac: [string, string][] = inv
    ? [['Entreprise', inv.supplier], ...(work !== inv.supplier ? [[c.reason === 'avance_agence' ? 'Intervention' : 'Travaux', work] as [string, string]] : []), ['Facture', `n° ${inv.number} du ${dayLong(inv.date)}`], ...(c.reason === 'avance_agence' ? [['Payée par', `l’agence${paidOn ? `, le ${dayLong(paidOn)}` : ''}`] as [string, string]] : inv.due ? [['À payer à l’entreprise', `avant le ${dayLong(inv.due)}, dès réception de votre versement`] as [string, string]] : []), ['À la charge de', 'vous, propriétaire']]
    : []
  const facture = fac.length ? `<h2 class="s">La facture</h2><table class="money loc">${fac.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>` : ''
  const sig = `<div class="sig2">Nous vous prions d’agréer nos salutations distinguées.<b>${esc([agency.manager, agency.legal].filter(Boolean).join(' · '))}</b></div>`
  const note = `<p class="note">Votre versement est reconnu sur notre relevé bancaire grâce à la référence, puis apparaît sur votre prochain relevé de gestion.${inv?.file ? ' La facture est jointe à ce courrier.' : ''}${agency.phone || agency.email ? ` Une question ? ${esc([agency.phone, agency.email].filter(Boolean).join(' · '))}` : ''}</p>`
  return `${top}<div class="lettre"><p>${esc(dear)},</p><p>${esc(t.why)}</p></div>${hero}${pay}${facture}${sig}${note}`
}

// ── 5. Récapitulatif des honoraires de gestion ──
export function feesRecapHtml(accounts: LotAccount[], agency: AgencyProfile, vatRate = 20) {
  const rows = accounts.filter((a) => a.fees).map((a) => { const ht = a.fees / (1 + vatRate / 100); return `<tr><td>${esc(lotTitle(a))}</td><td>${esc(a.owner?.name ?? '')}</td><td class="n">${n2(a.collected)}</td><td class="n">${n2(ht)}</td><td class="n">${n2(a.fees - ht)}</td><td class="n">${n2(a.fees)}</td></tr>` }).join('')
  const t = accounts.reduce((s, a) => s + a.fees, 0)
  const body = `<div class="title"><div class="k">${esc(monthNow())}</div><h1>Honoraires de gestion</h1><div class="r">Par lot · base : sommes encaissées, selon chaque mandat</div></div><table class="t"><tr><th>Lot</th><th>Propriétaire</th><th class="n">Encaissé</th><th class="n">HT</th><th class="n">TVA</th><th class="n">TTC</th></tr>${rows}<tr class="tot"><td colspan="3">Total</td><td class="n">${n2(t / (1 + vatRate / 100))}</td><td class="n">${n2(t - t / (1 + vatRate / 100))}</td><td class="n">${n2(t)}</td></tr></table>`
  return page('Récapitulatif des honoraires de gestion', monthNow(), agency, body)
}

/** Facture des honoraires de gestion du mois (modèle validé sur le canvas) : le total encaissé en vert en tête, une ligne par mandat, total en bas. */
export function feesInvoiceHtml(rows: { owner: string; mandate: string; lots: number; ttc: number; vatRate?: number; invoice?: string }[], agency: AgencyProfile, p: { number: string; period: string; issued: string; kind?: 'facture' | 'recap'; provisional?: string }) {
  const recap = p.kind === 'recap'
  const list = rows.filter((r) => r.ttc > 0.004).sort((a, b) => b.ttc - a.ttc)
  const htOf = (r: { ttc: number; vatRate?: number }) => Math.round((r.ttc / (1 + (r.vatRate ?? 20) / 100)) * 100) / 100
  const T = list.reduce((a, r) => a + r.ttc, 0)
  const TH = Math.round((T / 1.2) * 100) / 100
  const TV = T - TH
  const G = 'style="color:#0f7a4a"'
  const top = `<div class="top" style="grid-template-columns:1fr"><div><div class="k">${recap ? 'Récapitulatif' : 'Facture'} n° ${esc(p.number)}</div><h1>${recap ? 'Honoraires de gestion du mois' : 'Facture d’honoraires de gestion'} · ${esc(monthLabel(p.period))}</h1><div class="r">${recap ? 'Total des factures d’honoraires émises au reversement de chaque propriétaire' : 'Taux du mandat sur les loyers encaissés · prélevés sur le compte mandant'}</div></div></div>`
  const hero = `<div class="hero"><div><div class="lab">${recap ? 'Honoraires facturés' : 'Honoraires de gestion'}</div><div class="big okv">${eur(T, true)}</div><div class="sm">${recap ? `${list.length} facture${list.length > 1 ? 's' : ''} émise${list.length > 1 ? 's' : ''} · à virer du compte mandant vers le compte de l’agence, par lots, au fil des reversements.` : `${list.length} mandat${list.length > 1 ? 's' : ''} · prélevés sur le compte mandant le ${esc(dayLong(p.issued))}.`}</div></div><table class="money" style="margin:0"><tr><td>Total HT</td><td>${eur(TH, true)}</td></tr><tr><td>TVA 20 %</td><td>${eur(TV, true)}</td></tr><tr class="t okv"><td>Total TTC</td><td>${eur(T, true)}</td></tr></table></div>`
  const tb = `<table class="t c"><tr><th>Propriétaire</th><th>${recap ? 'Facture' : 'Mandat'}</th><th class="n">Biens</th><th class="n">HT</th><th class="n">TVA</th><th class="n">TTC</th></tr>${list.map((r) => { const h = htOf(r); return `<tr><td>${esc(r.owner)}</td><td class="muted">${esc(recap ? r.invoice ?? '' : r.mandate)}</td><td class="n">${r.lots}</td><td class="n">${eur(h, true)}</td><td class="n">${eur(r.ttc - h, true)}</td><td class="n">${eur(r.ttc, true)}</td></tr>` }).join('')}<tr class="tot"><td colspan="3">${recap ? `Total des factures émises · ${list.length}` : `Total des honoraires encaissés · ${list.length} mandats`}</td><td class="n" ${G}>${eur(TH, true)}</td><td class="n">${eur(TV, true)}</td><td class="n" ${G}>${eur(T, true)}</td></tr></table>`
  const ment = `<p class="ment">${esc([agency.legal, agency.address, agency.rci, agency.carte].filter(Boolean).join(' · '))} · N° de TVA : [à compléter].${recap ? '' : ' Facture acquittée par prélèvement sur le compte mandant.'}</p>`
  const prov = p.provisional ? `<p class="ment"><b>Provisoire.</b> ${esc(p.provisional)}</p>` : ''
  const body = `${top}${hero}<h2 class="s">${recap ? 'Les factures du mois' : 'Le détail par mandat'}</h2>${tb}${prov}${ment}`
  return page(`${recap ? 'Récapitulatif' : 'Facture'} n° ${p.number}`, '', agency, body, 'document de démonstration · mentions à valider', DOC_CSS, p.issued).replace(/<div class="ref">([^<]*)<br><br>/, '<div class="ref">$1<br>').replace('Édité le', recap ? 'Édité le' : 'Émise le')
}

/** Relevé et factures en un seul PDF : une page par facture jointe, à la suite du relevé. */
export function withStatementAnnexes(html: string, names: string[]) {
  if (!names.length) return html
  const pages = names.map((n, i) => `<section class="sheet" style="break-before:page;page-break-before:always;margin:24px auto;max-width:794px;min-height:1000px;background:#fff;padding:56px;box-sizing:border-box;font-size:10pt;color:#1c2433"><div style="font-size:8.5pt;letter-spacing:.12em;text-transform:uppercase;color:#5b6578;font-weight:600">Pièce jointe ${i + 1} sur ${names.length}</div><h2 style="margin:6px 0 18px;font-size:15pt">${esc(n)}</h2><div style="border:1px dashed #b9c2d3;border-radius:8px;height:760px;display:flex;align-items:center;justify-content:center;color:#5b6578;text-align:center;padding:24px">La facture déposée est reproduite ici.<br>Démonstration : aucun fichier réel n’est joint.</div></section>`).join('')
  return html.includes('</body>') ? html.replace('</body>', `${pages}</body>`) : html + pages
}

// ── Ordre de virements pour la banque ──
/**
 * Document à faire signer par un responsable de l'agence puis à envoyer à la banque pour les virements aux propriétaires.
 * Un document par envoi : l'agence peut en envoyer plusieurs, sur plusieurs jours, au fil des loyers encaissés.
 */
export function transferOrderHtml(rows: { name: string; iban: string; amount: number }[], agency: AgencyProfile, p: { number: string; date: string; period: string }) {
  const T = rows.reduce((a, r) => a + r.amount, 0)
  const top = `<div class="top" style="grid-template-columns:1fr"><div><div class="k">Ordre n° ${esc(p.number)}</div><h1>Ordre de virements · compte mandant</h1><div class="r">Reversements aux propriétaires · loyers de ${esc(monthLabel(p.period))} encaissés au ${esc(dayLong(p.date))}</div></div></div>`
  const hero = `<div class="hero"><div><div class="lab">Montant total à virer</div><div class="big">${eur(T, true)}</div><div class="sm">${rows.length} virement${rows.length > 1 ? 's' : ''} depuis le compte mandant de l’agence.</div></div><table class="money" style="margin:0"><tr><td>Date de l’ordre</td><td>${esc(dayLong(p.date))}</td></tr><tr><td>Nombre de virements</td><td>${rows.length}</td></tr></table></div>`
  const tb = `<table class="t c"><tr><th>Bénéficiaire</th><th>IBAN</th><th>Libellé</th><th class="n">Montant</th></tr>${rows.map((r) => `<tr><td>${esc(r.name)}</td><td class="muted">${esc(r.iban)}</td><td class="muted">Reversement ${esc(monthLabel(p.period))}</td><td class="n">${eur(r.amount, true)}</td></tr>`).join('')}<tr class="tot"><td colspan="3">Total · ${rows.length} virement${rows.length > 1 ? 's' : ''}</td><td class="n">${eur(T, true)}</td></tr></table>`
  const sign = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-top:22px"><div style="border:1px solid #dfe5ee;border-radius:8px;padding:12px 14px;min-height:84px;font-size:9pt;color:#5b6578">Bon pour exécution · nom, qualité et signature du responsable</div><div style="border:1px solid #dfe5ee;border-radius:8px;padding:12px 14px;min-height:84px;font-size:9pt;color:#5b6578">Cachet de l’agence et date</div></div>`
  const ment = `<p class="ment">${esc([agency.legal, agency.address, agency.rci, agency.carte].filter(Boolean).join(' · '))} · LocMate n’exécute aucun virement : ce document sert à l’ordre donné à la banque.</p>`
  return page(`Ordre de virements n° ${p.number}`, '', agency, `${top}${hero}<h2 class="s">Les virements</h2>${tb}${sign}${ment}`, 'document de démonstration · à valider avec la banque', DOC_CSS, p.date)
}

// ── 6. État de rapprochement bancaire ──
export interface JustifyLike {
  bank: number
  expected: number
  gap: number
  lines: { k: string; v: number; sub: string }[]
  last?: { periodEnd: string; file: string }
}
export function reconciliationHtml(j: JustifyLike, lines: BankLine[], agency: AgencyProfile) {
  const pending = lines.filter((l) => l.status !== 'identifie')
  const body = `<div class="title"><div class="k">${esc(monthNow())}</div><h1>État de rapprochement bancaire</h1><div class="r">Compte bancaire de gestion · relevé du ${esc(j.last ? fmtDate(j.last.periodEnd) : '')} (${esc(j.last?.file ?? '')})</div></div>
<table class="t"><tr><th>Poste</th><th>Détail</th><th class="n">Montant</th></tr>${j.lines.map((l) => `<tr><td>${esc(l.k)}</td><td class="muted">${esc(l.sub)}</td><td class="n">${n2(l.v)}</td></tr>`).join('')}<tr class="sub"><td colspan="2">Solde attendu (comptabilité)</td><td class="n">${n2(j.expected)}</td></tr><tr class="sub"><td colspan="2">Solde du relevé bancaire</td><td class="n">${n2(j.bank)}</td></tr><tr class="tot"><td colspan="2">Écart ${Math.abs(j.gap) < 0.01 ? '<span class="ok">nul</span>' : '<span class="ko">à justifier</span>'}</td><td class="n">${n2(j.gap)}</td></tr></table>
<section><h2>Lignes du relevé non lettrées, en alerte (${pending.length})</h2><p class="muted">Aucune écriture tant que l’agence ne les a pas identifiées ; elles restent ouvertes et seront lettrées au relevé suivant si besoin.</p><table class="t"><tr><th>Date</th><th>Libellé</th><th>Statut</th><th class="n">Montant</th></tr>${pending.map((l) => `<tr><td>${esc(fmtDate(l.date))}</td><td>${esc(l.label)}</td><td>${l.status === 'a_verifier' ? 'À vérifier' : 'Non identifié'}</td><td class="n">${n2(l.amount)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Aucun</td></tr>'}</table></section>`
  return page('État de rapprochement bancaire', monthNow(), agency, body)
}

// ── 6 bis. Relevé du compte bancaire de gestion (document remis au cabinet) ──
export function bankStatementHtml(st: BankStatement, lines: BankLine[], agency: AgencyProfile) {
  const ls = lines.filter((l) => l.statementId === st.id).sort((a, b) => a.date.localeCompare(b.date))
  const body = `<div class="title"><div class="k">${esc(monthNow())}</div><h1>Relevé du compte bancaire de gestion</h1><div class="r">${esc(st.file)} · du ${esc(fmtDate(st.periodStart))} au ${esc(fmtDate(st.periodEnd))}</div></div>
<table class="t"><tr><th>Date</th><th>Libellé</th><th>Lettrage</th><th class="n">Montant</th></tr><tr class="sub"><td colspan="3">Solde initial</td><td class="n">${n2(st.opening)}</td></tr>${ls.map((l) => `<tr><td>${esc(fmtDate(l.date))}</td><td>${esc(l.label)}</td><td>${l.status === 'identifie' && l.match && l.match.kind !== 'attente' ? esc(MATCH_LABEL[l.match.kind]) : '<span class="ko">à identifier</span>'}</td><td class="n ${l.amount < 0 ? 'neg' : ''}">${n2(l.amount)}</td></tr>`).join('')}<tr class="tot"><td colspan="3">Solde final</td><td class="n">${n2(st.closing)}</td></tr></table>`
  return page('Relevé du compte de gestion', `${st.periodStart} → ${st.periodEnd}`, agency, body)
}

// ── 7. Dossier pour le commissaire aux comptes ──
export function cacDossierHtml(d: { accounts: LotAccount[]; j: JustifyLike; lines: BankLine[]; invoices: SupplierInvoice[]; calls: FundCall[]; entries: Entry[]; balanced: boolean; checks: { label: string; ok: boolean }[] }, agency: AgencyProfile) {
  const totalAvail = d.accounts.reduce((s, a) => s + a.available, 0)
  const deposits = d.accounts.filter((a) => a.deposit)
  const enc = d.lines.filter((l) => l.status === 'identifie' && l.match?.kind === 'loyer')
  const missing = d.invoices.filter((i) => !i.file)
  const body = `<div class="title"><div class="k">${esc(monthNow())}</div><h1>Dossier de contrôle · commissaire aux comptes</h1><div class="r">Fonds détenus pour le compte de tiers · comptabilité tenue par lot</div></div>
<section><h2>1. Synthèse et concordance</h2><div class="kpis"><div><span>Solde bancaire mandant</span><b>${n2(d.j.bank)}</b></div><div><span>Solde attendu</span><b>${n2(d.j.expected)}</b></div><div><span>Écart</span><b class="${Math.abs(d.j.gap) < 0.01 ? 'pos' : 'neg'}">${n2(d.j.gap)}</b></div><div><span>Écritures</span><b>${d.balanced ? 'Équilibrées' : 'Déséquilibrées'}</b></div></div>
<table class="t"><tr><th>Contrôle</th><th>Résultat</th></tr>${d.checks.map((c) => `<tr><td>${esc(c.label)}</td><td>${c.ok ? '<span class="ok">Conforme</span>' : '<span class="ko">À traiter</span>'}</td></tr>`).join('')}</table></section>
<section><h2>2. Justification du compte mandant</h2><table class="t"><tr><th>Poste</th><th>Détail</th><th class="n">Montant</th></tr>${d.j.lines.map((l) => `<tr><td>${esc(l.k)}</td><td class="muted">${esc(l.sub)}</td><td class="n">${n2(l.v)}</td></tr>`).join('')}<tr class="tot"><td colspan="2">Total justifié</td><td class="n">${n2(d.j.expected)}</td></tr></table></section>
<section class="pb"><h2>3. Soldes des comptes de lots</h2><p class="muted">${d.accounts.length} lots · total des disponibles : ${n2(totalAvail)}</p><table class="t"><tr><th>Lot</th><th>Propriétaire</th><th>Bail</th><th class="n">Disponible</th><th class="n">Solde 467</th></tr>${d.accounts.map((a) => `<tr><td>${esc(lotTitle(a))}</td><td>${esc(a.owner?.name ?? '')}</td><td>${a.lease ? esc(a.lease.ref) : 'Vacant'}</td><td class="n">${n2(a.available)}</td><td class="n">${n2(a.ledgerBalance)}</td></tr>`).join('')}</table></section>
<section class="pb"><h2>4. Dépôts de garantie détenus</h2><table class="t"><tr><th>Lot</th><th>Locataire</th><th>Bail</th><th class="n">Dépôt</th></tr>${deposits.map((a) => `<tr><td>${esc(lotTitle(a))}</td><td>${a.tenant ? `${esc(a.tenant.firstName)} ${esc(a.tenant.lastName)}` : ''}</td><td>${a.lease ? esc(a.lease.ref) : ''}</td><td class="n">${n2(a.deposit)}</td></tr>`).join('')}<tr class="tot"><td colspan="3">Total (jamais reversé, restitué en fin de bail)</td><td class="n">${n2(deposits.reduce((s, a) => s + a.deposit, 0))}</td></tr></table></section>
<section><h2>5. Encaissements rapprochés du relevé</h2><table class="t"><tr><th>Date</th><th>Libellé bancaire</th><th>Affectation</th><th class="n">Montant</th></tr>${enc.map((l) => `<tr><td>${esc(fmtDate(l.date))}</td><td>${esc(l.label)}</td><td>${esc(MATCH_LABEL[l.match!.kind])}</td><td class="n">${n2(l.amount)}</td></tr>`).join('')}</table></section>
<section class="pb"><h2>6. Factures et pièces justificatives</h2><p class="muted">${d.invoices.length} factures · ${missing.length} pièce${missing.length > 1 ? 's' : ''} manquante${missing.length > 1 ? 's' : ''}</p><table class="t"><tr><th>Date</th><th>Fournisseur</th><th>N°</th><th>Lot</th><th>Réglée par</th><th>Supportée par</th><th>Pièce</th><th class="n">TTC</th></tr>${d.invoices.map((i) => { const a = d.accounts.find((x) => x.lot.id === i.lotId); return `<tr><td>${esc(fmtDate(i.date))}</td><td>${esc(i.supplier)}</td><td>${esc(i.number)}</td><td>${a ? esc(lotTitle(a)) : '—'}</td><td>${esc(FUNDS_LABEL[i.funds])}</td><td>${esc(BEARER_LABEL[i.payer])}</td><td>${i.file ? 'Jointe' : '<span class="ko">Manquante</span>'}</td><td class="n">${n2(i.ttc)}</td></tr>` }).join('')}</table></section>
<section><h2>7. Appels de fonds</h2><table class="t"><tr><th>Réf.</th><th>Lot</th><th>Objet</th><th>Statut</th><th class="n">Montant</th></tr>${d.calls.filter((c) => c.status !== 'annule').map((c) => { const a = d.accounts.find((x) => x.lot.id === c.lotId); return `<tr><td>${esc(c.ref)}</td><td>${a ? esc(lotTitle(a)) : ''}</td><td>${esc(c.label)}</td><td>${c.status === 'regle' ? 'Réglé' : c.status === 'envoye' ? 'Envoyé' : 'À valider'}</td><td class="n">${n2(c.amount)}</td></tr>` }).join('')}</table></section>
<section><h2>8. Attestation</h2><p>Le gestionnaire atteste que les soldes ci-dessus sont issus de la comptabilité tenue par lot, rapprochée du relevé bancaire du compte mandant, et que les dépôts de garantie sont conservés sur ce compte.</p><p class="muted">Signature et cachet de l’agence : ____________________ · Procédure et contenu à valider avec le commissaire aux comptes (règles applicables à Monaco).</p></section>`
  return page('Dossier de contrôle (CAC)', monthNow(), agency, body)
}

// ── 8. Relevé propriétaire multi-biens, détaillé par bien ──
export function ownerMultiHtml(owner: Owner, accounts: LotAccount[], agency: AgencyProfile) {
  const sum = (k: keyof LotAccount) => accounts.reduce((s, a) => s + (a[k] as number), 0)
  const body = `<div class="title"><div class="k">Relevé de gestion · ${esc(monthNow())}</div><h1>${esc(owner.name)}</h1><div class="r">${accounts.length} bien${accounts.length > 1 ? 's' : ''} en gestion</div></div>
<div class="kpis"><div><span>Encaissé</span><b>${n2(sum('collected'))}</b></div><div><span>Honoraires</span><b>${n2(-sum('fees'))}</b></div><div><span>Charges</span><b>${n2(-sum('charges'))}</b></div><div><span>Disponible</span><b>${n2(sum('available'))}</b></div></div>
<table class="t"><tr><th>Bien</th><th class="n">Encaissé</th><th class="n">Honoraires</th><th class="n">Charges</th><th class="n">Reversé</th><th class="n">Disponible</th></tr>${accounts.map((a) => `<tr><td>${esc(lotTitle(a))}</td><td class="n">${n2(a.collected)}</td><td class="n">${n2(a.fees)}</td><td class="n">${n2(a.charges)}</td><td class="n">${n2(a.reversed)}</td><td class="n">${n2(a.available)}</td></tr>`).join('')}<tr class="tot"><td>Total</td><td class="n">${n2(sum('collected'))}</td><td class="n">${n2(sum('fees'))}</td><td class="n">${n2(sum('charges'))}</td><td class="n">${n2(sum('reversed'))}</td><td class="n">${n2(sum('available'))}</td></tr></table>
${accounts.map((a) => `<div class="lot"><h3>${esc(lotTitle(a))}</h3><table class="t"><tr><th>Date</th><th>Opération</th><th class="n">Montant</th></tr>${a.moves.map((m) => `<tr><td>${esc(fmtDate(m.date))}</td><td>${esc(m.label)}</td><td class="n ${m.amount < 0 ? 'neg' : 'pos'}">${n2(m.amount)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">Aucune opération</td></tr>'}</table></div>`).join('')}`
  return page('Relevé de gestion', `${owner.name} · ${monthNow()}`, agency, body, 'Document de démonstration')
}

// ── Relevé de gestion envoyé au propriétaire (un bien, ou plusieurs biens détaillés) ──
// Un bien : le bien et son bail en haut, le dépôt de garantie à part, les mouvements du mois, le net à reverser en bas.
// Plusieurs biens : 1re page = récapitulatif du mois (net à reverser en bas), puis le même détail, bien par bien.
const OCSS = `
.sheet + .sheet{margin-top:24px}
@media print{.sheet + .sheet{break-before:page;margin-top:0}}
.title .r.lot{font-size:8.6pt}
table.money .src,table.t .src{display:block;margin-top:2px;font-size:7.8pt;color:#7a8599;font-weight:400}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:22px;margin-top:18px}
.cols h2{margin-top:0}
.cols table.money td{padding:6px 8px}
.box{border:1px solid #dfe5ee;border-radius:8px;padding:9px 14px;break-inside:avoid}
.box + .box{margin-top:10px}
.box .lab,.facts .l{font-size:7.4pt;letter-spacing:.08em;text-transform:uppercase;color:#7a8599;font-weight:600}
.box .date{font-size:13pt;font-weight:700;color:#0b1530;line-height:1.25}
.box .sm{font-size:8.2pt;color:#5b6578}
.depo{margin-top:18px;display:grid;grid-template-columns:1fr auto;gap:16px;align-items:center;padding:12px 16px;border:1px solid #dfe5ee;border-radius:8px;background:#fafbfd;break-inside:avoid}
.depo .lab{font-size:8.5pt;letter-spacing:.12em;text-transform:uppercase;color:#0b1530;font-weight:700}
.depo .sm{font-size:8.6pt;color:#5b6578;margin-top:3px;line-height:1.5}
.depo .amt{font-size:15pt;font-weight:700;color:#0b1530;font-variant-numeric:tabular-nums;text-align:right;white-space:nowrap}
.depo .amt span{display:block;font-size:8pt;font-weight:400;color:#7a8599}
.mv table.t td{padding:7px 6px;font-size:9.2pt}
.net{margin-top:16px;display:grid;grid-template-columns:1fr auto;gap:16px;align-items:center;padding:16px 18px;border-top:1.5px solid #0b1530;border-bottom:1px solid #edf0f5;break-inside:avoid}
.net .lab{font-size:9pt;letter-spacing:.12em;text-transform:uppercase;color:#0f7a4a;font-weight:700}
.net .sm{font-size:8.6pt;color:#5b6578;margin-top:3px}
.net .big{font-size:26pt;font-weight:700;color:#0f7a4a;letter-spacing:-.02em;font-variant-numeric:tabular-nums;line-height:1;white-space:nowrap}
.net.due .lab,.net.due .big{color:#b42318}
.bien{margin-top:20px;break-inside:avoid}
.bien .hd{display:flex;justify-content:space-between;align-items:baseline;border-bottom:1.5px solid #1f6bff;padding-bottom:4px}
.bien .hd h3{margin:0;font-size:12pt;color:#0b1530}
.bien .hd span{font-size:8.6pt;color:#5b6578}
.facts{display:grid;grid-template-columns:1.2fr 1.1fr 1fr 1fr;border-bottom:1px solid #edf0f5}
.facts div{padding:7px 10px 7px 0}
.facts .v{font-size:9.4pt;font-weight:600;color:#0b1530;line-height:1.35}
.facts .v small{display:block;font-weight:400;color:#7a8599;font-size:7.8pt}
.dg{display:flex;justify-content:space-between;gap:12px;align-items:center;margin:8px 0 2px;padding:6px 12px;border:1px solid #dfe5ee;border-radius:8px;background:#fafbfd;font-size:8.4pt;color:#5b6578}
.dg b{color:#0b1530;font-size:9.4pt;font-variant-numeric:tabular-nums;white-space:nowrap}
.bien table.t{margin:6px 0 0}
.bnet{display:flex;justify-content:space-between;align-items:baseline;padding:8px 6px;border-top:1.5px solid #0b1530}
.bnet span{font-weight:700;color:#0b1530;font-size:9.6pt}
.bnet b{font-size:12pt;color:#0f7a4a;font-variant-numeric:tabular-nums}
.bnet b.zero{color:#7a8599}.bnet b.due{color:#b42318}
table.t td.get{color:#0f7a4a}
`
/** « d’octobre », « de mai » */
const deM = (w: string) => (/^[aeiouyéèh]/i.test(w) ? `d’${w}` : `de ${w}`)
/** « 1er août 2027 » */
const dayLong = (iso: string) => fmtDate(iso, 'long').replace(/^1 /, '1er ')
const dash = (n: number) => (Math.abs(n) < 0.005 ? '—' : eur(n, true))
const tenantName = (a: LotAccount) => (a.tenant ? `${a.tenant.civility} ${a.tenant.firstName} ${a.tenant.lastName}` : '')
const lotKind = (a: LotAccount) => [a.lot.type, a.lot.surface ? `${a.lot.surface} m²` : ''].filter(Boolean).join(' · ')
const keptByAgency = (a: LotAccount) => a.lot.file?.mandate.depositHolder !== 'proprietaire'

/** Ce que l'on sait du bail : loyer, prochaine révision, fin du bail. */
function leaseInfo(a: LotAccount, done: Done) {
  const l = a.lease && (a.lease.status === 'actif' || a.lease.status === 'preavis') ? a.lease : undefined
  if (!l) return null
  const rules = rulesOf(l)
  const next = nextRevision(l, done, TODAY)
  const soon = l.end <= addMonths(TODAY, 6)
  const fq = l.frequency ?? rules.frequency
  const freq = fq === 'trimestrielle' ? 'payé par trimestre' : fq === 'annuelle' ? 'payé à l’année' : ''
  return {
    l,
    rent: l.rent,
    charges: l.charges,
    freq,
    revision: next ? { main: dayLong(next), sub: 'selon l’indice du bail' } : rules.index === 'aucune' ? { main: 'Aucune', sub: 'pas d’indexation au bail' } : { main: 'Aucune', sub: 'avant la fin du bail' },
    revisionDate: next,
    end: { main: dayLong(l.end), sub: l.status === 'preavis' ? 'préavis en cours' : soon ? 'à renouveler' : '' },
    endSoon: soon || l.status === 'preavis',
  }
}

/** Mouvements du mois tels que le propriétaire les lit : libellé principal + précision, provisions de charges visibles, loyer non reçu signalé. */
function ownerMoves(a: LotAccount) {
  type Row = { date: string; label: string; src: string; amount: number | null }
  const rows: Row[] = []
  const split = (label: string) => { const [main, ...rest] = label.split(' · '); return { main, rest: rest.join(' · ') } }
  const asc = [...a.moves].sort((x, y) => x.date.localeCompare(y.date))
  const rents = asc.filter((m) => m.kind === 'loyer')
  const who = tenantName(a)
  rents.forEach((m) => {
    const { main, rest } = split(m.label)
    const ontime = main.match(/^Loyer (\S+(?: \d{4})?(?: à \S+)?) \d{4} encaissé(.*)$/)
    const late = main.match(/^Loyer (\S+(?: \d{4})?(?: à \S+)?) \d{4} reçu en (\S+)$/)
    const label = ontime ? `Loyer et charges ${deM(ontime[1])}${ontime[2]}` : late ? `Loyer et charges ${deM(late[1])} · reçus en retard` : main
    rows.push({ date: m.date, label, src: [rest && `reçus de ${who || rest}`, m.detail].filter(Boolean).join(' · '), amount: m.amount })
  })
  if (a.chargesKept > 0.005) rows.push({ date: rents.at(-1)?.date ?? a.period + '-01', label: 'Provisions sur charges conservées', src: 'pour régler les charges de copropriété', amount: -a.chargesKept })
  asc.filter((m) => m.kind !== 'loyer').forEach((m) => {
    const { main, rest } = split(m.label)
    const pct = m.kind === 'honoraires' ? rest.match(/^([\d,]+ %)/)?.[1] : undefined
    const onAll = pct ? Math.abs((parseFloat(pct.replace(',', '.')) / 100) * a.collected + m.amount) < 0.05 : false
    const src = m.kind === 'honoraires' ? [pct ? `${pct} ${onAll ? 'des sommes encaissées' : 'du loyer encaissé, hors charges'}` : '', 'facture de l’agence'].filter(Boolean).join(' · ') : [rest, m.detail, m.piece && `pièce ${m.piece}`].filter(Boolean).join(' · ')
    rows.push({ date: m.date, label: m.kind === 'honoraires' ? main : main, src, amount: m.amount })
  })
  if (a.unpaid > 0.005) {
    const month = monthLabel(a.period).split(' ')[0]
    rows.push(a.collected > 0.005
      ? { date: '', label: `Reste dû sur le loyer ${deM(month)}`, src: 'reversé dès réception', amount: null }
      : { date: '', label: `Loyer et charges ${deM(month)} · pas encore reçus`, src: `${eur(a.unpaid, true)} attendus · reversés dès réception`, amount: null })
    if (a.collected > 0.005) rows[rows.length - 1].src = `${eur(a.unpaid, true)} · reversé dès réception`
  }
  return rows
}
const rowsTable = (rows: MonthRow[], head = 'Mouvement') => {
  const body = rows.map((r) => `<tr><td style="width:92px">${r.date ? esc(fmtDate(r.date)) : '—'}</td><td>${r.amount === null && !r.date ? `<b>${esc(r.label)}</b>` : esc(r.label)}${r.src ? `<span class="src">${esc(r.src)}</span>` : ''}</td><td class="n ${r.amount === null ? '' : r.amount < 0 ? 'neg' : 'pos'}">${r.amount === null ? '—' : n2(r.amount)}</td></tr>`).join('')
  return `<table class="t"><tr><th>Date</th><th>${head}</th><th class="n">Montant</th></tr>${body || '<tr><td colspan="3" class="muted">Aucun mouvement ce mois-ci</td></tr>'}</table>`
}
const movesTable = (a: LotAccount, head = 'Mouvement') => rowsTable(ownerMoves(a), head)

/** Une période de relevé : le mois (reversement à venir) ou un trimestre / une année (somme des relevés mensuels). */
interface StatementView {
  /** Report du mois précédent et corrections du propriétaire (compris dans le montant reversé). */
  carry?: number
  kicker: string
  /** « octobre », « du 3e trimestre 2026 », « de l’année 2026 » */
  label: string
  /** Mensuel : reste à reverser. Période : net revenant au propriétaire sur la période (déjà reversé chaque mois). */
  monthly: boolean
  provisional?: string
  closing?: string
  /** Remplace la phrase sous le net (relevé d'un mois passé : déjà reversé). */
  netText?: string
}
interface LotView { a: LotAccount; collected: number; chargesKept: number; fees: number; charges: number; net: number; unpaid: number; reversed: number; moves: string; movesTitle: string }

function monthlyView(a: LotAccount): LotView {
  return { a, collected: a.collected, chargesKept: a.chargesKept, fees: a.fees, charges: a.charges, net: a.available, unpaid: a.unpaid, reversed: a.reversed, moves: movesTable(a), movesTitle: `Mouvements ${deM(monthLabel(a.period).split(' ')[0])}` }
}
function periodView(a: LotAccount, d: PeriodLot | undefined, title: string): LotView {
  const p = d ?? { months: [], works: [], collected: 0, chargesKept: 0, fees: 0, expenses: 0, net: 0, unpaid: 0 }
  const hasWorks = p.expenses > 0.005
  const rows = p.months.map((m) => `<tr><td>${esc(monthLabel(m.period))}${m.note ? `<span class="src">${esc(m.note)}</span>` : ''}</td><td class="n">${dash(m.collected)}</td><td class="n">${dash(-m.chargesKept)}</td><td class="n">${dash(-m.fees)}</td>${hasWorks ? `<td class="n">${dash(-m.expenses)}</td>` : ''}<td class="n ${m.net > 0.005 ? 'get' : m.net < -0.005 ? 'neg' : ''}">${dash(m.net)}</td></tr>`).join('')
  const works = p.works.length ? `<table class="t" style="margin-top:8px"><tr><th style="width:92px">Date</th><th>Charges et travaux à votre charge</th><th class="n">Montant</th></tr>${p.works.map((w) => `<tr><td>${esc(fmtDate(w.date))}</td><td>${esc(w.label)}<span class="src">${esc(w.supplier)}</span></td><td class="n neg">${n2(-w.amount)}</td></tr>`).join('')}</table>` : ''
  const unpaid = p.unpaid > 0.005 ? `<p class="muted" style="font-size:8.2pt;text-align:left;margin:6px 0 0">Loyers de la période restant dus : <b>${eur(p.unpaid, true)}</b> · reversés dès réception.</p>` : ''
  const moves = `<table class="t"><tr><th>Mois</th><th class="n">Encaissé</th><th class="n">Provisions de charges</th><th class="n">Honoraires</th>${hasWorks ? '<th class="n">Charges et travaux</th>' : ''}<th class="n">Net</th></tr>${rows || `<tr><td colspan="${hasWorks ? 6 : 5}" class="muted">Aucun mois échu</td></tr>`}</table>${works}${unpaid}`
  return { a, collected: p.collected, chargesKept: p.chargesKept, fees: p.fees, charges: p.expenses, net: p.net, unpaid: p.unpaid, reversed: 0, moves, movesTitle: title }
}
const netLabel = (n: number, v: StatementView, reversed: number) => (n < -0.005 ? 'Solde à couvrir' : !v.monthly ? 'Net revenant au propriétaire' : reversed > 0.005 ? 'Reste à vous reverser' : 'Net à vous reverser')
const netSub = (n: number, v: StatementView, count = 1) =>
  v.netText && n >= -0.005 ? esc(v.netText)
  : n < -0.005 ? 'Les dépenses dépassent les loyers reçus : un appel de fonds vous est adressé séparément.'
  : v.monthly ? `Votre reversement ${esc(v.label)}${count > 1 ? ` pour vos ${count} biens` : ''}, prêt à être viré sur votre compte.`
  : `Total ${esc(v.label)}${count > 1 ? ` pour vos ${count} biens` : ''}, reversé au fil des relevés mensuels.`

function oneLotBody(x: LotView, owner: Owner, done: Done, v: StatementView) {
  const a = x.a
  const info = leaseInfo(a, done)
  const loc = info
    ? `<table class="money"><tr><td>Adresse</td><td>${esc(a.building?.address ?? '')}</td></tr><tr><td>Locataire</td><td>${esc(tenantName(a))}</td></tr><tr><td>Loyer mensuel</td><td>${eur(info.rent, true)}</td></tr><tr><td>Provisions sur charges</td><td>${eur(info.charges, true)}${info.freq ? `<span class="src">${esc(info.freq)}</span>` : ''}</td></tr><tr><td>Bail</td><td>${esc(info.l.ref)}</td></tr></table>`
    : `<table class="money"><tr><td>Adresse</td><td>${esc(a.building?.address ?? '')}</td></tr><tr><td>Locataire</td><td>Aucun · bien vacant</td></tr></table>`
  const coming = info
    ? `<div class="box"><div class="lab">Prochaine révision du loyer</div><div class="date">${esc(info.revision.main)}</div><div class="sm">${esc(info.revision.sub)}</div></div><div class="box"><div class="lab">Fin du bail</div><div class="date">${esc(info.end.main)}</div><div class="sm">${esc(info.end.sub || `Bail en cours depuis le ${dayLong(info.l.start)}.`)}</div></div>`
    : '<div class="box"><div class="lab">Relocation</div><div class="sm">Nous vous tenons informé des visites et des candidatures.</div></div>'
  const dep = a.deposit > 0.005
    ? `<div class="depo"><div><div class="lab">Dépôt de garantie · ${keptByAgency(a) ? 'conservé par l’agence' : 'conservé par vous'}</div><div class="sm">Versé par ${esc(tenantName(a) || 'le locataire')} à son entrée${info ? `, le ${esc(dayLong(info.l.start))}` : ''}. Il appartient au locataire et lui est restitué à son départ. ${keptByAgency(a) ? 'Nous le gardons sur le compte mandant : il ne fait pas partie de votre reversement.' : 'Il ne transite pas par votre reversement.'}</div></div><div class="amt">${eur(a.deposit, true)}${info && info.rent ? `<span>${String(Math.round((a.deposit / info.rent) * 10) / 10).replace('.', ',')} mois de loyer</span>` : ''}</div></div>`
    : ''
  return `<div class="title"><div class="k">${esc(v.kicker)}</div><h1>${esc(owner.name)}</h1><div class="r lot">${esc(lotTitle(a))}${lotKind(a) ? ` · ${esc(lotKind(a))}` : ''}</div></div>
${v.provisional ? `<p class="muted" style="text-align:center;font-size:8.4pt;margin:6px 0 0">${esc(v.provisional)}</p>` : ''}
<div class="cols"><div><h2>Votre location</h2>${loc}</div><div><h2>À venir</h2>${coming}</div></div>
${dep}
<div class="mv"><h2 style="margin-top:20px">${esc(x.movesTitle)}</h2>${x.moves}</div>
${v.carry ? `<table class="money" style="margin-top:14px"><tr><td>Report du mois précédent et corrections</td><td>${eur(v.carry, true)}</td></tr></table>` : ''}
<div class="net${x.net + (v.carry ?? 0) < -0.005 ? ' due' : ''}"><div><div class="lab">${netLabel(x.net + (v.carry ?? 0), v, x.reversed)}</div><div class="sm">${netSub(x.net + (v.carry ?? 0), v)}</div></div><div class="big">${eur(Math.abs(x.net + (v.carry ?? 0)), true)}</div></div>
${v.closing ? `<p class="muted" style="font-size:8pt;text-align:left;margin-top:10px">${esc(v.closing)}</p>` : ''}`
}

function lotBlock(x: LotView, done: Done) {
  const a = x.a
  const info = leaseInfo(a, done)
  const facts = info
    ? [['Locataire', esc(tenantName(a))], ['Loyer mensuel', `${eur(info.rent, true)}<small>+ ${eur(info.charges, true)} de charges${info.freq ? ` · ${esc(info.freq)}` : ''}</small>`], ['Prochaine révision', `${esc(info.revision.main)}<small>${esc(info.revision.sub)}</small>`], ['Fin du bail', `${esc(info.end.main)}${info.end.sub ? `<small>${esc(info.end.sub)}</small>` : ''}`]]
    : [['Locataire', 'Aucun<small>bien vacant</small>'], ['Loyer mensuel', '—'], ['Prochaine révision', '—'], ['Fin du bail', '—']]
  const dep = a.deposit > 0.005 ? `<div class="dg"><span>Dépôt de garantie ${keptByAgency(a) ? 'conservé par l’agence' : 'conservé par vous'}${info ? ` · versé le ${esc(dayLong(info.l.start))}` : ''} · hors reversement</span><b>${eur(a.deposit, true)}</b></div>` : ''
  const cls = x.net < -0.005 ? 'due' : Math.abs(x.net) < 0.005 ? 'zero' : ''
  return `<div class="bien"><div class="hd"><h3>${esc(lotTitle(a))}</h3><span>${esc(lotKind(a))}</span></div>
<div class="facts">${facts.map(([l, val]) => `<div><div class="l">${l}</div><div class="v">${val}</div></div>`).join('')}</div>${dep}
${x.moves}
<div class="bnet"><span>${x.net < -0.005 ? 'Solde à couvrir pour ce bien' : 'Net pour ce bien'}</span><b class="${cls}">${x.net < -0.005 ? '−' : ''}${eur(Math.abs(x.net), true)}</b></div></div>`
}

function recapBody(owner: Owner, views: LotView[], done: Done, v: StatementView) {
  const sum = (f: (x: LotView) => number) => views.reduce((s, x) => s + f(x), 0)
  const hasCharges = views.some((x) => x.charges > 0.005)
  const total = sum((x) => x.net) + (v.carry ?? 0)
  const rows = views.map((x) => `<tr><td>${esc(lotTitle(x.a))}</td><td class="n">${dash(x.collected)}</td><td class="n">${dash(-x.chargesKept)}</td><td class="n">${dash(-x.fees)}</td>${hasCharges ? `<td class="n">${dash(-x.charges)}</td>` : ''}<td class="n ${x.net > 0.005 ? 'get' : x.net < -0.005 ? 'neg' : ''}">${dash(x.net)}</td></tr>`).join('')
  const infos = views.map((x) => ({ a: x.a, i: leaseInfo(x.a, done) }))
  const unpaid = views.filter((x) => x.unpaid > 0.005)
  const ending = infos.filter((x) => x.i?.endSoon)
  const revs = infos.filter((x) => x.i?.revisionDate && x.i.revisionDate <= addMonths(TODAY, 12)).sort((x, y) => x.i!.revisionDate!.localeCompare(y.i!.revisionDate!))
  const follow = [
    unpaid.length && `<tr><td>Loyers restant dus<span class="src">${esc(unpaid.map((x) => `${x.a.building?.name ?? lotTitle(x.a)} ${eur(x.unpaid, true)}`).join(' · '))} · reversés dès réception</span></td><td>${eur(sum((x) => x.unpaid), true)}</td></tr>`,
    ...ending.map((x) => `<tr><td>${x.i!.l.status === 'preavis' ? 'Préavis en cours' : 'Bail à renouveler'}<span class="src">${esc(lotTitle(x.a))}</span></td><td>${esc(x.i!.end.main)}</td></tr>`),
    ...revs.map((x) => `<tr><td>Révision du loyer<span class="src">${esc(lotTitle(x.a))} · selon l’indice du bail</span></td><td>${esc(x.i!.revision.main)}</td></tr>`),
  ].filter(Boolean).join('')
  const deps = views.filter((x) => x.a.deposit > 0.005 && keptByAgency(x.a))
  return `<div class="title"><div class="k">${esc(v.kicker)}</div><h1>${esc(owner.name)}</h1><div class="r">${views.length} biens en gestion · récapitulatif</div></div>
${v.provisional ? `<p class="muted" style="text-align:center;font-size:8.4pt;margin:6px 0 0">${esc(v.provisional)}</p>` : ''}
<h2 style="margin-top:20px">Ce qui revient à chaque bien</h2>
<table class="t"><tr><th>Bien</th><th class="n">Encaissé</th><th class="n">Provisions de charges</th><th class="n">Honoraires</th>${hasCharges ? '<th class="n">Charges et travaux</th>' : ''}<th class="n">Net</th></tr>${rows}
${v.carry ? `<tr><td>Report du mois précédent et corrections</td><td class="n"></td><td class="n"></td><td class="n"></td>${hasCharges ? '<td class="n"></td>' : ''}<td class="n">${dash(v.carry)}</td></tr>` : ''}
<tr class="tot"><td>Total</td><td class="n">${dash(sum((x) => x.collected))}</td><td class="n">${dash(-sum((x) => x.chargesKept))}</td><td class="n">${dash(-sum((x) => x.fees))}</td>${hasCharges ? `<td class="n">${dash(-sum((x) => x.charges))}</td>` : ''}<td class="n ${total > 0.005 ? 'get' : ''}">${dash(total)}</td></tr></table>
<p class="muted" style="font-size:8pt;text-align:left">Le détail de chaque bien (bail, dépôt de garantie, ${v.monthly || v.netText ? 'mouvements' : 'mois par mois'}) suit, un bien après l’autre.</p>
${follow ? `<h2 style="margin-top:18px">À suivre</h2><table class="money">${follow}</table>` : ''}
${deps.length ? `<div class="depo"><div><div class="lab">Dépôts de garantie · conservés par l’agence</div><div class="sm">Versés par ${deps.length > 1 ? `vos ${deps.length} locataires` : 'votre locataire'} à leur entrée. Ils leur appartiennent : nous les gardons sur le compte mandant et les restituons à leur départ. Ils ne font pas partie de votre reversement.</div></div><div class="amt">${eur(sum((x) => (keptByAgency(x.a) ? x.a.deposit : 0)), true)}<span>${deps.length} dépôt${deps.length > 1 ? 's' : ''}</span></div></div>` : ''}
<div class="net${total < -0.005 ? ' due' : ''}" style="margin-top:22px"><div><div class="lab">${netLabel(total, v, sum((x) => x.reversed))}</div><div class="sm">${netSub(total, v, views.length)}</div></div><div class="big">${eur(Math.abs(total), true)}</div></div>
${v.closing ? `<p class="muted" style="font-size:8pt;text-align:left;margin-top:10px">${esc(v.closing)}</p>` : ''}`
}

function statementDoc(owner: Owner, views: LotView[], agency: AgencyProfile, done: Done, v: StatementView, ref: string) {
  const title = 'Relevé de gestion'
  if (views.length <= 1) {
    const body = views[0] ? oneLotBody(views[0], owner, done, v) : '<p class="muted">Aucun bien en gestion.</p>'
    return page(title, ref, agency, body, 'Document de démonstration', OCSS)
  }
  const detail = `<div class="title" style="margin:16px 0 0"><div class="k">${esc(v.kicker)} · le détail, bien par bien</div></div>${views.map((x) => lotBlock(x, done)).join('')}`
  return page(title, ref, agency, [recapBody(owner, views, done, v), detail], 'Document de démonstration', OCSS)
}

/** Relevé de gestion mensuel du propriétaire : un bien sur une page, ou récapitulatif puis détail par bien. */
export function ownerStatementHtml(owner: Owner, accounts: LotAccount[], agency: AgencyProfile, done: Done = {}, carry = 0) {
  const month = monthLabel(accounts[0]?.period ?? PERIOD)
  return statementDoc(owner, accounts.map(monthlyView), agency, done, { kicker: `Relevé de gestion · ${month}`, label: deM(month.split(' ')[0]), monthly: true, carry }, `${owner.name} · ${month}`)
}

/** Relevé de gestion d'un mois passé (sélecteur de mois) : même présentation que le relevé du mois en cours. */
export function ownerMonthStatementHtml(owner: Owner, accounts: LotAccount[], detail: Map<string, MonthLot>, period: string, agency: AgencyProfile, done: Done = {}) {
  const month = monthLabel(period)
  const m = month.split(' ')[0]
  const views: LotView[] = accounts.map((a) => {
    const d = detail.get(a.lot.id) ?? { collected: 0, chargesKept: 0, fees: 0, expenses: 0, net: 0, unpaid: 0, rows: [] }
    return { a, collected: d.collected, chargesKept: d.chargesKept, fees: d.fees, charges: d.expenses, net: d.net, unpaid: d.unpaid, reversed: 0, moves: rowsTable(d.rows), movesTitle: `Mouvements ${deM(m)}` }
  })
  const v: StatementView = { kicker: `Relevé de gestion · ${month}`, label: deM(m), monthly: false, netText: `Votre reversement ${deM(m)}${accounts.length > 1 ? ` pour vos ${accounts.length} biens` : ''}, viré sur votre compte avec ce relevé.` }
  return statementDoc(owner, views, agency, done, v, `${owner.name} · ${month}`)
}

/** Relevé de gestion trimestriel ou annuel : même présentation, mouvements regroupés mois par mois. */
export function ownerPeriodStatementHtml(owner: Owner, accounts: LotAccount[], detail: Map<string, PeriodLot>, p: { kind: 'trimestre' | 'annee'; label: string; months: string[]; complete: boolean }, agency: AgencyProfile, done: Done = {}) {
  const range = p.months.length ? (p.months.length === 1 ? monthLabel(p.months[0]) : `${monthLabel(p.months[0]).split(' ')[0]} à ${monthLabel(p.months.at(-1)!)}`) : 'aucun mois échu'
  const v: StatementView = {
    kicker: `Relevé de gestion · ${p.label}`,
    label: p.kind === 'annee' ? `de l’année ${p.label.replace(/\D+/g, '')}` : `du ${p.label}`,
    monthly: false,
    provisional: p.complete ? undefined : `${p.kind === 'annee' ? 'Année' : 'Trimestre'} en cours · relevé provisoire, mois compris : ${range}`,
    closing: p.kind === 'annee' ? 'Ce relevé additionne vos relevés mensuels et sert de base à vos déclarations ; leur traitement fiscal (notamment pour un résident fiscal français) est à valider avec votre conseiller. Les dépôts de garantie ne sont pas des revenus.' : undefined,
  }
  return statementDoc(owner, accounts.map((a) => periodView(a, detail.get(a.lot.id), p.kind === 'annee' ? 'Mois par mois' : 'Mois par mois')), agency, done, v, `${owner.name} · ${p.label}`)
}

// ── Relevé de compte du locataire ─────────────────────────────────
export function tenantStatementHtml(d: { tenant: Tenant; where: string; rows: AccountRow[]; deposit?: { held: number; status?: string } }, agency: AgencyProfile) {
  const bal = d.rows.at(-1)?.balance ?? 0
  const body = `<h1>Relevé de compte locataire</h1><p class="muted">${esc(`${d.tenant.civility} ${d.tenant.firstName} ${d.tenant.lastName}`)} · ${esc(d.where)}</p>
  <div class="kpis"><div><span>Total appelé</span><b>${eur(d.rows.reduce((a, r) => a + r.debit, 0), true)}</b></div><div><span>Total réglé</span><b>${eur(d.rows.reduce((a, r) => a + r.credit, 0), true)}</b></div><div><span>Solde au ${esc(fmtDate(TODAY))}</span><b class="${bal > 0.009 ? 'neg' : 'pos'}">${bal > 0.009 ? `${eur(bal, true)} dû` : bal < -0.009 ? `${eur(-bal, true)} en votre faveur` : 'À jour'}</b></div><div><span>Dépôt de garantie</span><b>${d.deposit ? eur(d.deposit.held, true) : '—'}</b>${d.deposit?.status ? `<span>${esc(d.deposit.status)}</span>` : ''}</div></div>
  <table class="t"><tr><th>Date</th><th>Libellé</th><th class="n">Débit</th><th class="n">Crédit</th><th class="n">Solde</th></tr>${d.rows.map((r) => `<tr><td>${esc(fmtDate(r.date))}</td><td>${esc(r.label)}${r.note ? `<br><span class="muted">${esc(r.note)}</span>` : ''}</td><td class="n">${n2(r.debit)}</td><td class="n">${n2(r.credit)}</td><td class="n">${eur(r.balance, true)}</td></tr>`).join('')}<tr class="tot"><td colspan="4">Solde</td><td class="n">${eur(bal, true)}</td></tr></table>
  <p class="muted">Les règlements « déclarés » sont pris en compte dès leur saisie et confirmés au prochain relevé bancaire.</p>`
  return page('Relevé de compte locataire', `${d.tenant.lastName.toUpperCase()} · ${d.where}`, agency, body, 'Document de démonstration')
}

// ── Quittance de loyer (échéance réglée en totalité) ──────────────
// Modèle validé sur le canvas « Avis d’échéance et quittances » : période payée en titre, montant reçu en vert,
// phrase de quittance encadrée (montant en lettres), votre location, « Fait à Monaco » et « Pour le propriétaire ».
const DOC_CSS = `
.top{display:grid;grid-template-columns:1fr 250px;gap:24px;align-items:start;margin:16px 0 0}
.top .k{font-size:8.5pt;letter-spacing:.14em;text-transform:uppercase;color:#5b6578;font-weight:600}
.top h1{margin:4px 0 2px;font-size:19pt;letter-spacing:-.01em;color:#0b1530;line-height:1.2}
.top .r{font-size:9pt;color:#5b6578}
.addr{font-size:9.5pt;line-height:1.5;color:#1c2433;padding-top:2px}
.addr b{color:#0b1530}
.hero{display:grid;grid-template-columns:1fr 1.3fr;gap:24px;align-items:center;margin:14px 0 0;padding:12px 0 12px;border-top:1.5px solid #0b1530;border-bottom:1px solid #dfe5ee}
.hero .lab{font-size:8.5pt;letter-spacing:.12em;text-transform:uppercase;color:#5b6578;font-weight:600}
.hero .big{font-size:28pt;font-weight:700;color:#1446d8;letter-spacing:-.02em;font-variant-numeric:tabular-nums;line-height:1.15;margin:4px 0 4px}
.hero .big.okv{color:#0f7a4a}
.hero .sm{font-size:8.5pt;color:#5b6578;line-height:1.45}
.hero .sm b{color:#0b1530}
table.money td{font-variant-numeric:tabular-nums}
table.money tr.t td{color:#1446d8}
table.money tr.t.okv td{color:#0f7a4a}
table.money tr.due td{color:#b42318}
.paid{display:inline-block;margin-top:2px;font-size:8.5pt;font-weight:700;color:#0f7a4a;letter-spacing:.02em}
.pay{display:grid;grid-template-columns:1fr 1fr;gap:6px 24px;margin:12px 0 0;padding:10px 14px;border:1px solid #dfe5ee;border-radius:8px;background:#fafbfd;font-size:9pt}
.pay h2{grid-column:1/-1;margin:0 0 2px}
.pay .l{font-size:7.6pt;text-transform:uppercase;letter-spacing:.08em;color:#5b6578;font-weight:600}
.pay .v{font-variant-numeric:tabular-nums}
.pay .refv{font-size:11pt;font-weight:700;color:#0b1530;letter-spacing:.02em}
.pay .x{font-size:8.4pt;color:#5b6578}
.rev{margin:12px 0 0;border:1.5px solid #1f6bff;border-radius:10px;padding:12px 14px 8px;background:#f3f7ff}
.rev h3{margin:0;font-size:10.5pt;color:#0b1530}
.rev .nr{display:grid;grid-template-columns:auto auto 1fr;gap:36px;align-items:end;margin:8px 0 10px;font-variant-numeric:tabular-nums}
.rev .old{font-size:14pt;color:#5b6578;font-weight:600}
.rev .new{line-height:1.1;font-size:24pt;font-weight:700;color:#0b1530;letter-spacing:-.02em}
.rev .per{font-size:9pt;color:#5b6578;font-weight:400}
.rev .chip{text-align:right;font-size:9.5pt;font-weight:700;color:#1446d8;line-height:1.3}
.rev table.t{margin:0 0 4px}
.rev table.t td{border-bottom:1px solid #dde6f7}
.rev table.t tr.tot td{border-top:1.5px solid #0b1530}
.rev .exp{font-size:7.8pt;color:#5b6578;margin:4px 0 0;text-align:left}
.pro{margin:10px 0 0;font-size:8.6pt;color:#1c2433;text-align:left}
h2.s{margin:12px 0 4px}
table.money.loc{font-size:9pt;margin:0}
table.money.loc td{padding:4px 10px}
table.money.loc td:last-child{font-weight:500;color:#1c2433;white-space:normal;text-align:right}
.note{margin:12px 0 0;font-size:8pt;color:#5b6578;text-align:left}
.acte{margin:16px 0 0;padding:12px 16px;border:1px solid #dfe5ee;border-radius:8px;background:#fafbfd;font-size:9.6pt;line-height:1.65;text-align:left;color:#1c2433}
.acte b{color:#0b1530}
.lettre{margin:14px 0 0;font-size:9.8pt;line-height:1.6;text-align:left}
.lettre p{text-align:left;margin:0 0 6px}
.sig2{margin:14px 0 0;font-size:9.5pt;text-align:left}
.sig2 b{display:block;margin-top:8px;color:#0b1530}
.t.c{font-size:8.4pt}
.t.c td{padding:2px 6px;white-space:nowrap;line-height:1.35}
.ment{margin:12px 0 0;font-size:7.8pt;color:#5b6578;line-height:1.5;text-align:left}
table.money tr.t.okv td:first-child{color:#0b1530}
.sig{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin:16px 0 0;font-size:9pt;color:#5b6578}
.sig b{display:block;color:#0b1530;font-size:9.5pt}
.sig .box{border-top:1px solid #dfe5ee;padding-top:8px}
`
/** Logement et bail affichés en bas des avis et des quittances. */
export interface DocLease {
  ref: string
  start: string
  end: string
  rent: number
  charges: number
  /** Mois couverts par une échéance (3 = loyer payé au trimestre). */
  months?: number
}
export interface DocLot {
  kind: string
  annexes?: string[]
  address: string
}
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const mName = (iso: string) => MONTHS[Number(iso.slice(5, 7)) - 1]
const lastOfMonth = (period: string) => {
  const [y, m] = period.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
}
const lotPlace = (where: string) => where.replace(/ · (?!lot )([^·]+)$/, ' · lot $1')
const fullAddress = (a: string) => (/monaco/i.test(a) ? a : `${a}, 98000 Monaco`)
const lotLine = (l: DocLot) => `${l.kind}${l.annexes?.length ? ` · ${l.annexes.map((a) => a.charAt(0).toLowerCase() + a.slice(1)).join(', ')}` : ''}`
const docTop = (kicker: string, h1: string, where: string, ref: string, name: string, address: string) =>
  `<div class="top"><div><div class="k">${esc(kicker)}</div><h1>${esc(h1)}</h1><div class="r">${esc(lotPlace(where))} · bail ${esc(ref)}</div></div><div class="addr"><b>${esc(name)}</b><br>${esc(lotPlace(where))}<br>${esc(fullAddress(address))}</div></div>`
const locTable = (rows: [string, string][]) => `<h2 class="s">Votre location</h2><table class="money loc">${rows.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</table>`

export function quittanceHtml(d: { tenant: Tenant; ownerName: string; where: string; period: string; rent: number; charges: number; vat?: number; payments: { date: string; amount: number; mode?: string }[]; lease?: DocLease; lot?: DocLot }, agency: AgencyProfile) {
  const total = d.rent + d.charges + (d.vat ?? 0)
  const months = d.lease?.months ?? 1
  const name = `${d.tenant.civility} ${d.tenant.firstName} ${d.tenant.lastName}`
  const ref = d.lease?.ref ?? ''
  const pay = d.payments[d.payments.length - 1]
  const from = `${d.period}-01`
  const lastPeriod = months > 1 ? addMonths(from, months - 1).slice(0, 7) : d.period
  const to = lastOfMonth(lastPeriod)
  const year = d.period.slice(0, 4)
  const h1 = months > 1 ? `Loyer du trimestre · ${mName(from)} à ${mName(to)} ${year}` : `Loyer ${deM(mName(from))} ${year}`
  const rows = months > 1
    ? [[`Loyer · ${months} mois × ${eur(d.rent / months, true)}`, d.rent], [`Provision sur charges · ${months} mois × ${eur(d.charges / months, true)}`, d.charges]]
    : [[`Loyer ${deM(mName(from))}`, d.rent], ['Provision sur charges', d.charges]]
  if (d.vat) rows.push(['TVA', d.vat])
  const hero = `<div class="hero"><div><div class="lab">Reçu le ${esc(dayLong(pay?.date ?? TODAY))}</div><div class="big okv">${eur(total, true)}</div><div class="paid">Réglé en totalité</div><div class="sm">${d.payments.length > 1 ? `En ${d.payments.length} versements : ${d.payments.map((p) => `${eur(p.amount, true)} le ${esc(fmtDate(p.date))}`).join(', ')}.` : `${esc(pay?.mode ?? 'Virement')} sur le compte mandant de l’agence.`}</div></div><table class="money" style="margin:0">${rows.map(([a, b]) => `<tr><td>${esc(String(a))}</td><td>${eur(Number(b), true)}</td></tr>`).join('')}<tr class="t okv"><td>Total reçu</td><td>${eur(total, true)}</td></tr></table></div>`
  const address = d.lot?.address ?? ''
  const acte = `<div class="acte">${esc(agency.legal)}, pour le compte de ${esc(d.ownerName)}, propriétaire, reconnaît avoir reçu de <b>${esc(name)}</b> la somme de <b>${eur(total, true)}</b> (${esc(euroWords(total))}) au titre du loyer et des charges du logement situé ${esc(lotPlace(d.where))}${address ? `, ${esc(address)}` : ''}, pour la période <b>du ${esc(dayLong(from))} au ${esc(dayLong(to))}</b>, et lui en donne quittance, sous réserve de tous ses droits.</div>`
  const loc: [string, string][] = []
  if (d.lot) loc.push(['Logement', lotLine(d.lot)])
  if (d.lease) loc.push(['Bail', `du ${dayLong(d.lease.start)} au ${dayLong(d.lease.end)}`], ['Loyer prévu au bail', `${eur(d.lease.rent, true)} + ${eur(d.lease.charges, true)} de charges par mois${months > 1 ? ' · payé par trimestre' : ''}`])
  const sig = `<div class="sig"><div class="box">Fait à Monaco, le ${esc(dayLong(pay?.date ?? TODAY))}</div><div class="box"><b>Pour le propriétaire</b>${esc(agency.legal)}${agency.manager ? ` · ${esc(agency.manager)}` : ''}</div></div>`
  const note = `<p class="note">Document à conserver : il prouve le paiement de cette période.${agency.phone || agency.email ? ` Une question ? ${esc([agency.phone, agency.email].filter(Boolean).join(' · '))}` : ''}</p>`
  const body = `${docTop('Quittance de loyer', h1, d.where, ref, name, address)}${hero}${acte}${loc.length ? locTable(loc) : ''}${sig}${note}`
  return page('Quittance de loyer', ref ? `Bail ${ref}` : `${d.tenant.lastName.toUpperCase()} · ${monthLabel(d.period)}`, agency, body, 'document de démonstration · mentions à valider', DOC_CSS, pay?.date ?? TODAY)
}

// ── Décompte de restitution du dépôt de garantie ──────────────────
// Modèle validé sur le canvas : lettre au locataire à sa nouvelle adresse, montant restitué en vert avec la date limite,
// calcul dépôt − retenues, détail des retenues avec leur justificatif, remboursement, votre location. Le délai « à confirmer »
// reste dans la fenêtre de l'agence : il n'est pas imprimé.
const PROOF: Record<DepositSettlement['deductions'][number]['source'], (s: DepositSettlement) => string> = {
  edl: (s) => `État des lieux de sortie du ${fmtDate(s.departure)}`,
  charges: () => 'Décompte des charges',
  loyers: () => 'Compte locataire · loyers et charges restant dus',
  autre: () => '—',
}
export function depositSettlementHtml(s: DepositSettlement, tenant: Tenant | undefined, where: string, agency: AgencyProfile, ctx: { lease?: DocLease; lot?: DocLot } = {}) {
  const refund = refundOf(s)
  const ded = s.deductions.filter((d) => d.amount > 0.004)
  const total = ded.reduce((a, d) => a + d.amount, 0)
  const name = tenant ? `${tenant.civility} ${tenant.firstName} ${tenant.lastName}` : 'Le locataire'
  const dear = tenant?.civility === 'Mme' ? 'Madame' : tenant?.civility === 'M.' ? 'Monsieur' : 'Madame, Monsieur'
  const ref = ctx.lease?.ref ?? ''
  const place = lotPlace(where).replace(/ · (lot [^·]+)$/, ', $1,')
  const top = `<div class="top"><div><div class="k">Décompte du dépôt de garantie</div><h1>Votre dépôt de garantie</h1><div class="r">${esc(lotPlace(where))}${ref ? ` · bail ${esc(ref)}` : ''}</div></div><div class="addr"><b>${esc(name)}</b>${tenant?.address ? `<br>${esc(tenant.address)}` : ''}</div></div>`
  const intro = `La location de votre logement ${esc(place)} a pris fin le ${esc(dayLong(s.departure))}. Voici le décompte de votre dépôt de garantie, établi en comparant l’état des lieux de sortie à celui d’entrée.${ded.length ? '' : ' Aucune retenue n’est faite : nous vous restituons la totalité de votre dépôt.'}`
  const rows = `<tr><td>Dépôt versé à l’entrée${ctx.lease ? `<span class="src">le ${esc(dayLong(ctx.lease.start))}</span>` : ''}</td><td>${eur(s.held, true)}</td></tr>${ded.length ? `<tr class="due"><td>Retenues<span class="src">${ded.length} retenue${ded.length > 1 ? 's' : ''}, détaillée${ded.length > 1 ? 's' : ''} ci-dessous</span></td><td>− ${eur(total, true)}</td></tr>` : '<tr><td>Retenues</td><td>aucune</td></tr>'}${refund >= 0 ? `<tr class="t okv"><td>À vous restituer</td><td>${eur(refund, true)}</td></tr>` : `<tr class="t due"><td>Reste à votre charge</td><td>${eur(-refund, true)}</td></tr>`}`
  const when = s.status === 'restitue' && s.refundedAt ? `Restitué le <b>${esc(dayLong(s.refundedAt))}</b>, par virement sur votre compte bancaire.` : `Au plus tard le <b>${esc(dayLong(s.deadline))}</b>, par virement sur votre compte bancaire.`
  const hero = refund >= 0
    ? `<div class="hero"><div><div class="lab">À vous restituer</div><div class="big okv">${eur(refund, true)}</div><div class="sm">${when}</div></div><table class="money" style="margin:0">${rows}</table></div>`
    : `<div class="hero"><div><div class="lab">Reste à votre charge</div><div class="big" style="color:#b42318">${eur(-refund, true)}</div><div class="sm">Les retenues dépassent le dépôt de garantie.${ref ? `<br>Par virement, référence <b>${esc(ref)}</b>.` : ''}</div></div><table class="money" style="margin:0">${rows}</table></div>`
  const detail = ded.length ? `<h2 class="s">Le détail des retenues</h2><table class="t"><tr><th>Retenue</th><th>Justificatif</th><th class="n">Montant</th></tr>${ded.map((d) => `<tr><td>${esc(d.label)}</td><td>${esc(PROOF[d.source](s))}</td><td class="n">${eur(d.amount, true)}</td></tr>`).join('')}<tr class="tot"><td colspan="2">Total des retenues</td><td class="n">${eur(total, true)}</td></tr></table>` : ''
  const pay = refund >= 0
    ? `<div class="pay"><h2>Votre remboursement</h2><div><div class="l">Virement</div><div class="v" style="font-weight:400">sur votre compte bancaire</div></div><div><div class="l">Votre RIB</div><div class="v" style="font-weight:400">à nous transmettre si ce n’est pas déjà fait</div></div></div>`
    : `<div class="pay"><h2>Comment régler</h2><div><div class="l">Virement sur le compte mandant</div><div class="v">${esc(agency.mandantIban)}</div><div class="x">${esc([agency.bank, agency.legal].filter(Boolean).join(' · '))}</div></div><div><div class="l">Référence à indiquer</div><div class="refv">${esc(ref)}</div></div></div>`
  const loc: [string, string][] = [['Logement', `${lotPlace(where)}${ctx.lot ? ` · ${ctx.lot.kind}` : ''}`]]
  if (ctx.lease) loc.push(['Bail', `du ${dayLong(ctx.lease.start)} au ${dayLong(ctx.lease.end)}`])
  loc.push(['Remise des clés', dayLong(s.departure)])
  const sig = `<div class="sig2">Nous vous prions d’agréer nos salutations distinguées.<b>${esc([agency.manager, agency.legal].filter(Boolean).join(' · '))}</b></div>`
  const note = `<p class="note">${ded.length ? 'Justificatifs joints à ce courrier. ' : ''}${agency.phone || agency.email ? `Une question ? ${esc([agency.phone, agency.email].filter(Boolean).join(' · '))}` : ''}</p>`
  const body = `${top}<div class="lettre"><p>${esc(dear)},</p><p>${intro}</p></div>${hero}${detail}${pay}${locTable(loc)}${sig}${note}`
  return page('Décompte du dépôt de garantie', ref ? `Bail ${ref}` : `${tenant?.lastName.toUpperCase() ?? ''} · ${where}`, agency, body, 'document de démonstration · règles à valider', DOC_CSS)
}

// ── Récapitulatif annuel du propriétaire ──────────────────────────
export function ownerYearHtml(owner: Owner, y: ReturnType<typeof ownerYear>, where: (l: OwnerYearLot) => string, agency: AgencyProfile) {
  const months = y.periods.length ? `${monthLabel(y.periods[0])} à ${monthLabel(y.periods.at(-1)!)}` : '—'
  const body = `<h1>Récapitulatif annuel ${esc(y.year)}</h1><p class="muted">${esc(owner.name)} · période disponible : ${esc(months)}</p>
  <div class="kpis"><div><span>Loyers encaissés</span><b>${eur(y.totals.rents, true)}</b></div><div><span>Honoraires de gestion</span><b>${eur(y.totals.fees, true)}</b></div><div><span>Charges et travaux</span><b>${eur(y.totals.expenses, true)}</b></div><div><span>Net revenant au propriétaire</span><b class="pos">${eur(y.totals.net, true)}</b></div></div>
  <table class="t"><tr><th>Bien</th><th class="n">Loyers</th><th class="n">Provisions de charges</th><th class="n">Honoraires</th><th class="n">Charges et travaux</th><th class="n">Net</th><th class="n">Dépôt détenu</th></tr>${y.lots.map((l) => `<tr><td>${esc(where(l))}</td><td class="n">${n2(l.rents)}</td><td class="n">${n2(l.chargesCollected)}</td><td class="n">${n2(l.fees)}</td><td class="n">${n2(l.expenses)}</td><td class="n">${n2(l.net)}</td><td class="n">${n2(l.deposit)}</td></tr>`).join('')}<tr class="tot"><td>Total</td><td class="n">${n2(y.totals.rents)}</td><td class="n">${n2(y.totals.chargesCollected)}</td><td class="n">${n2(y.totals.fees)}</td><td class="n">${n2(y.totals.expenses)}</td><td class="n">${n2(y.totals.net)}</td><td class="n">${n2(y.totals.deposit)}</td></tr></table>
  ${y.totals.repairsFromDeposit ? `<p>Retenues sur dépôts de garantie affectées aux réparations : <b>${eur(y.totals.repairsFromDeposit, true)}</b>.</p>` : ''}
  <p class="muted">Les dépôts de garantie ne sont pas des revenus : ils sont détenus pour le compte des locataires. Ce récapitulatif sert de base à vos déclarations ; leur traitement fiscal (notamment pour un résident fiscal français) est à valider avec votre conseiller.</p>`
  return page(`Récapitulatif annuel ${y.year}`, owner.name, agency, body, 'Document de démonstration · traitement fiscal à valider')
}

// ── Relevé de gestion trimestriel du propriétaire ─────────────────
export function ownerQuarterHtml(owner: Owner, y: ReturnType<typeof ownerQuarter>, where: (l: OwnerYearLot) => string, agency: AgencyProfile) {
  const title = `Relevé de gestion · ${y.quarter.label}`
  const months = y.periods.length ? y.periods.map((p) => monthLabel(p)).join(', ') : 'aucun mois échu'
  const body = `<h1>${esc(title)}</h1><p class="muted">${esc(owner.name)} · mois compris : ${esc(months)}${y.complete ? '' : ' · trimestre en cours, relevé provisoire'}</p>
  <div class="kpis"><div><span>Loyers encaissés</span><b>${eur(y.totals.rents, true)}</b></div><div><span>Honoraires de gestion</span><b>${eur(y.totals.fees, true)}</b></div><div><span>Charges et travaux</span><b>${eur(y.totals.expenses, true)}</b></div><div><span>Net revenant au propriétaire</span><b class="pos">${eur(y.totals.net, true)}</b></div></div>
  <table class="t"><tr><th>Bien</th><th class="n">Loyers</th><th class="n">Provisions de charges</th><th class="n">Honoraires</th><th class="n">Charges et travaux</th><th class="n">Net</th><th class="n">Dépôt détenu</th></tr>${y.lots.map((l) => `<tr><td>${esc(where(l))}</td><td class="n">${n2(l.rents)}</td><td class="n">${n2(l.chargesCollected)}</td><td class="n">${n2(l.fees)}</td><td class="n">${n2(l.expenses)}</td><td class="n">${n2(l.net)}</td><td class="n">${n2(l.deposit)}</td></tr>`).join('')}<tr class="tot"><td>Total</td><td class="n">${n2(y.totals.rents)}</td><td class="n">${n2(y.totals.chargesCollected)}</td><td class="n">${n2(y.totals.fees)}</td><td class="n">${n2(y.totals.expenses)}</td><td class="n">${n2(y.totals.net)}</td><td class="n">${n2(y.totals.deposit)}</td></tr></table>
  ${y.totals.repairsFromDeposit ? `<p>Retenues sur dépôts de garantie affectées aux réparations : <b>${eur(y.totals.repairsFromDeposit, true)}</b>.</p>` : ''}
  <p class="muted">Ce relevé additionne les relevés mensuels du trimestre, calculés de la même façon. Les dépôts de garantie ne sont pas des revenus : ils sont détenus pour le compte des locataires.</p>`
  return page(title, owner.name, agency, body, 'Document de démonstration')
}

// ── Clôture annuelle : à-nouveaux ─────────────────────────────────
export function yearEndHtml(year: string, y: ReturnType<typeof yearEnd>, lotName: (lot: OwnerYearLot['lot']) => string, agency: AgencyProfile) {
  const next = String(+year + 1)
  const body = `<h1>Clôture de l’exercice ${esc(year)} · à-nouveaux au 1er janvier ${esc(next)}</h1>
  <div class="kpis"><div><span>Comptes des lots</span><b>${eur(y.lotsTotal, true)}</b></div><div><span>Dépôts de garantie détenus</span><b>${eur(y.deposits, true)}</b></div><div><span>Locataires débiteurs</span><b>${eur(y.tenantsTotal, true)}</b></div><div><span>Fournisseurs à payer</span><b>${eur(y.suppliersTotal, true)}</b></div></div>
  <h3>Comptes des lots</h3><table class="t"><tr><th>Lot</th><th class="n">Solde repris</th></tr>${y.lots.map((x) => `<tr><td>${esc(lotName(x.lot))}</td><td class="n">${eur(x.available, true)}</td></tr>`).join('')}</table>
  <h3>Locataires débiteurs</h3><table class="t"><tr><th>Locataire</th><th class="n">Solde dû</th></tr>${y.tenants.map((t) => `<tr><td>${esc(t.name)}</td><td class="n">${eur(t.amount, true)}</td></tr>`).join('') || '<tr><td colspan="2" class="muted">Aucun</td></tr>'}</table>
  <h3>Fournisseurs à payer</h3><table class="t"><tr><th>Fournisseur</th><th class="n">Reste à payer</th></tr>${y.suppliers.map((s) => `<tr><td>${esc(s.name)} · ${esc(s.number)}</td><td class="n">${eur(s.amount, true)}</td></tr>`).join('') || '<tr><td colspan="2" class="muted">Aucun</td></tr>'}</table>
  <p>Compte d’attente (mouvements non affectés) : <b>${eur(y.suspense, true)}</b>${Math.abs(y.suspense) > 0.009 ? ' · à régulariser avant la clôture' : ''}.</p>`
  return page(`Clôture ${year}`, `À-nouveaux ${next}`, agency, body)
}

// ── Avis d'échéance (PDF envoyé au locataire) ─────────────────────
// Modèle validé sur le canvas « Avis d’échéance et quittances » : mois en titre, adresse du locataire, montant à régler
// en grand avec la date limite et le calcul à côté (reste dû antérieur en rouge), comment régler, votre location.
export interface AvisDoc {
  ref: string
  tenant: { civility: string; firstName: string; lastName: string } | undefined
  where: string
  address: string
  periodFrom: string
  periodTo: string
  due: string
  parts: { from: string; to: string; days: number; rent: number; charges: number; note?: string }[]
  periodDays: number
  prorata: boolean
  rent: number
  charges: number
  vat: number
  vatRate?: number
  total: number
  iban: string
  /** Première échéance après une indexation : ancien et nouveau loyer (seul le taux appliqué est affiché). */
  revision?: { date: string; oldRent: number; newRent: number; refValue: number; indexValue: number; index: string; refPeriod?: string }
  lease?: DocLease
  lot?: DocLot
  owner?: string
  nextRevision?: string | null
  /** Loyers des mois précédents restant dus, ajoutés au total à régler. */
  unpaid?: { amount: number; detail: string }
  /** Une phrase sur le compte du locataire (« à jour : loyer d’octobre reçu le 4 octobre »). */
  account?: string
  /** Dépôt de garantie indexé avec le loyer : complément appelé avec cet avis (déjà compris dans `total`). */
  deposit?: { amount: number; oldDeposit: number; newDeposit: number }
  /** Sommes à la charge du locataire (réglées par l'agence), appelées avec cet avis ; déjà comprises dans `total`. */
  extras?: { label: string; date: string; amount: number }[]
  /** Sommes reportées en faveur du locataire (trop-perçu, somme rendue) : déjà déduites de `total` (lib/corrections.ts). */
  credits?: { label: string; amount: number }[]
  /** Après un prorata : montant des échéances suivantes. */
  nextFull?: { from: string; rent: number; charges: number }
}
const pct2 = (x: number) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(2).replace('.', ',')} %`
export function avisHtml(d: AvisDoc, agency: AgencyProfile) {
  const name = d.tenant ? `${d.tenant.civility} ${d.tenant.firstName} ${d.tenant.lastName}` : 'Le locataire'
  const months = Math.max(1, Math.round((Date.parse(d.periodTo) - Date.parse(d.periodFrom)) / 86400000 / 28))
  const year = d.periodTo.slice(0, 4)
  const h1 = d.prorata
    ? `Premier loyer · du ${dayLong(d.periodFrom).replace(` ${d.periodFrom.slice(0, 4)}`, '')} au ${dayLong(d.periodTo)}`
    : months > 1 ? `Loyer du trimestre · ${mName(d.periodFrom)} à ${mName(d.periodTo)} ${year}` : `Loyer ${deM(mName(d.periodFrom))} ${year}`
  const unpaid = d.unpaid && d.unpaid.amount > 0.004 ? d.unpaid : undefined
  const total = d.total + (unpaid?.amount ?? 0)
  const rows: string[] = []
  if (d.prorata) {
    for (const p of d.parts) {
      const mr = d.lease?.rent ?? (p.rent * d.periodDays) / p.days
      const mc = d.lease?.charges ?? (p.charges * d.periodDays) / p.days
      rows.push(`<tr><td>Loyer · ${eur(mr, true)} × ${p.days} / ${d.periodDays} jours</td><td>${eur(p.rent, true)}</td></tr>`, `<tr><td>Provision sur charges · ${eur(mc, true)} × ${p.days} / ${d.periodDays} jours</td><td>${eur(p.charges, true)}</td></tr>`)
    }
  } else {
    const what = months > 1 ? `· ${months} mois` : mName(d.periodFrom)
    rows.push(`<tr><td>${d.revision ? 'Nouveau loyer' : 'Loyer'} ${months > 1 ? what : deM(what)}</td><td>${eur(d.rent, true)}</td></tr>`, `<tr><td>Provision sur charges</td><td>${eur(d.charges, true)}</td></tr>`)
  }
  if (d.vat) rows.push(`<tr><td>TVA${d.vatRate ? ` · ${d.vatRate} %` : ''}</td><td>${eur(d.vat, true)}</td></tr>`)
  ;(d.extras ?? []).forEach((x) => rows.push(`<tr><td>${esc(x.label)}<span class="src">à votre charge · réglé le ${esc(dayLong(x.date))}</span></td><td>${eur(x.amount, true)}</td></tr>`))
  ;(d.credits ?? []).forEach((x) => rows.push(`<tr><td>${esc(x.label)}<span class="src">en votre faveur · déduit du total</span></td><td>− ${eur(x.amount, true)}</td></tr>`))
  if (d.deposit) rows.push(`<tr><td>Complément du dépôt de garantie<span class="src">indexé comme le loyer · ${eur(d.deposit.oldDeposit, true)} → ${eur(d.deposit.newDeposit, true)}</span></td><td>${eur(d.deposit.amount, true)}</td></tr>`)
  if (unpaid) rows.push(`<tr class="due"><td>Reste dû des mois précédents<span class="src">${esc(unpaid.detail)}</span></td><td>${eur(unpaid.amount, true)}</td></tr>`)
  rows.push(`<tr class="t"><td>Total à régler</td><td>${eur(total, true)}</td></tr>`)
  const sub = unpaid ? 'Montant de ce mois et reste dû des mois précédents.' : d.account ?? (d.prorata ? 'Premier avis de votre bail : seuls les jours occupés sont comptés.' : '')
  const hero = `<div class="hero"><div><div class="lab">À régler avant le ${esc(dayLong(d.due))}</div><div class="big">${eur(total, true)}</div><div class="sm">${sub ? `${esc(sub)}<br>` : ''}Par virement, référence <b>${esc(d.ref)}</b>.</div></div><table class="money" style="margin:0">${rows.join('')}</table></div>`
  const r = d.revision
  const rev = r
    ? `<div class="rev"><h3>Révision annuelle de votre loyer au ${esc(dayLong(r.date))}</h3>
<div class="nr"><div><div class="per">Jusqu’au ${esc(dayLong(addDaysIso(r.date, -1)))}</div><div class="old">${eur(r.oldRent, true)}</div></div><div><div class="per">À partir du ${esc(dayLong(r.date))}</div><div class="new">${eur(r.newRent, true)}</div></div><div class="chip">+ ${eur(r.newRent - r.oldRent, true)} par mois<br><span class="per">hors charges</span></div></div>
<table class="t"><tr><td>Loyer avant révision</td><td class="n">${eur(r.oldRent, true)}</td></tr><tr><td>Révision annuelle prévue au bail</td><td class="n">${pct2(r.newRent / r.oldRent - 1)}</td></tr><tr class="tot"><td>Nouveau loyer mensuel</td><td class="n">${eur(r.newRent, true)}</td></tr></table>
<p class="exp">Le nouveau loyer s’applique à partir de ce mois. Les charges ne changent pas.${d.deposit ? ` Le dépôt de garantie est indexé de la même façon : ${eur(d.deposit.oldDeposit, true)} → ${eur(d.deposit.newDeposit, true)}, le complément est appelé une seule fois, avec cet avis.` : ''}</p></div>`
    : ''
  const nf = d.prorata && d.nextFull ? `<p class="pro">Vous entrez dans le logement le ${esc(dayLong(d.periodFrom))}. À partir du ${esc(dayLong(d.nextFull.from))} : <b>${eur(d.nextFull.rent + d.nextFull.charges, true)} par mois</b> (${eur(d.nextFull.rent, true)} de loyer et ${eur(d.nextFull.charges, true)} de provision sur charges), à régler le 1er de chaque mois.</p>` : ''
  const pay = `<div class="pay"><h2>Comment régler</h2><div><div class="l">Virement sur le compte mandant</div><div class="v">${esc(d.iban)}</div><div class="x">${esc([agency.bank, agency.legal].filter(Boolean).join(' · '))}</div></div><div><div class="l">Référence à indiquer</div><div class="refv">${esc(d.ref)}</div><div class="x">pour que votre paiement soit reconnu</div></div></div>`
  const loc: [string, string][] = []
  if (d.lot) loc.push(['Logement', lotLine(d.lot)])
  if (d.owner && !r) loc.push(['Bailleur', `${d.owner} · gestion confiée à ${agency.name}`])
  if (d.lease) loc.push(['Bail', `du ${dayLong(d.lease.start)} au ${dayLong(d.lease.end)}`])
  if (d.lease && !r) loc.push(['Loyer prévu au bail', `${eur(d.lease.rent, true)} + ${eur(d.lease.charges, true)} de charges par mois${(d.lease.months ?? 1) > 1 ? ' · payé par trimestre' : ''}`])
  if (d.nextRevision) loc.push(['Prochaine révision du loyer', dayLong(d.nextRevision)])
  const note = `<p class="note">Cet avis ne vaut pas quittance : la quittance vous est envoyée dès réception de votre paiement.${agency.phone || agency.email ? ` Une question ? ${esc([agency.phone, agency.email].filter(Boolean).join(' · '))}` : ''}</p>`
  const body = `${docTop('Avis d’échéance', h1, d.where, d.ref, name, d.address)}${rev}${hero}${nf}${pay}${loc.length ? locTable(loc) : ''}${note}`
  return page('Avis d’échéance', `Bail ${d.ref}`, agency, body, 'document de démonstration', DOC_CSS)
}
const addDaysIso = (iso: string, n: number) => new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10)

const joinFr = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} et ${xs[xs.length - 1]}`)
/** Logement, bail, reste dû et situation du compte d'un locataire, pour l'avis et la quittance. */
export function docContext(c: { echeances: Echeance[]; owners: Owner[]; lots: Lot[]; buildings: Building[]; done?: Done }, l: Lease, periodFrom?: string) {
  const lot = c.lots.find((x) => x.id === l.lotId)
  const b = c.buildings.find((x) => x.id === lot?.buildingId)
  const months = rulesOf(l).frequency === 'trimestrielle' ? 3 : 1
  const lease: DocLease = { ref: l.ref, start: l.start, end: l.end, rent: l.rent, charges: l.charges, months }
  const docLot: DocLot | undefined = lot ? { kind: [lot.type, lot.surface ? `${lot.surface} m²` : ''].filter(Boolean).join(' · '), annexes: lot.annexes, address: b?.address ?? '' } : undefined
  const owner = c.owners.find((o) => o.id === lot?.ownerId)?.name
  const paidOf = (e: Echeance) => e.payments.reduce((a, p) => a + p.amount, 0)
  const dueOf = (e: Echeance) => e.rent + e.charges + (e.vat ?? 0)
  const mine = c.echeances.filter((e) => e.tenantId === l.tenantId).sort((a, b2) => a.due.localeCompare(b2.due))
  const open = mine.filter((e) => e.due <= TODAY && (!periodFrom || e.due < periodFrom) && dueOf(e) - paidOf(e) > 0.004)
  const amount = open.reduce((a, e) => a + dueOf(e) - paidOf(e), 0)
  const label = (e: Echeance) => ((e.months ?? 1) > 1 ? `${mName(`${e.period}-01`)} à ${mName(addMonths(`${e.period}-01`, (e.months ?? 1) - 1))}` : mName(`${e.period}-01`))
  let detail = ''
  if (open.length === 1) {
    const e = open[0]
    detail = `${label(e)} ${e.period.slice(0, 4)}${paidOf(e) > 0.004 ? ` : ${eur(paidOf(e), true)} reçus sur ${eur(dueOf(e), true)}` : ''}`
  } else if (open.length > 1) {
    const same = open.every((e) => Math.abs(dueOf(e) - paidOf(e) - (dueOf(open[0]) - paidOf(open[0]))) < 0.01)
    detail = `${joinFr(open.map(label))} ${open[open.length - 1].period.slice(0, 4)}${same ? ` · ${eur(dueOf(open[0]) - paidOf(open[0]), true)} chacun` : ''}`
  }
  const last = [...mine].reverse().find((e) => e.due <= TODAY && e.payments.length && dueOf(e) - paidOf(e) <= 0.004)
  const account = !open.length && last ? `Votre compte est à jour : loyer ${deM(label(last))} reçu le ${dayLong(last.payments[last.payments.length - 1].date).replace(/ \d{4}$/, '')}.` : undefined
  return { lease, lot: docLot, owner, nextRevision: nextRevision(l, c.done ?? {}, TODAY), unpaid: amount > 0.004 ? { amount: r2d(amount), detail } : undefined, account }
}
const r2d = (n: number) => Math.round(n * 100) / 100

/** Page de document réutilisable (en-tête agence, styles, mention LocMate). */
export const docPage = page
