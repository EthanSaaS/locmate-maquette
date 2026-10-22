/**
 * Documents financiers et comptables (HTML A4 imprimable en PDF), tenus par lot.
 * Les comptables et commissaires aux comptes lisent par bien ; le propriétaire n'est qu'un regroupement.
 * Modèles de démonstration : plan de comptes et présentations à valider avec l'expert-comptable de l'agence.
 */
import type { BankLine, FundCall, SupplierInvoice } from '../data/accounting'
import { BEARER_LABEL, FUNDS_LABEL, FUND_REASON, MATCH_LABEL } from '../data/accounting'
import { PERIOD, TODAY } from '../data/seed'
import type { AgencyProfile } from '../data/team'
import type { Owner } from '../data/types'
import { eur, fmtDate, monthLabel } from './format'
import type { Entry } from './ledger'
import { JOURNALS } from './ledger'
import type { LotAccount } from './lotAccounts'
import { CSS, MARK, esc } from '../ui/LeasePrint'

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
const month = monthLabel(PERIOD)
const lotTitle = (a: LotAccount) => `${a.building?.name ?? ''} · lot ${a.lot.number}`

function page(title: string, ref: string, agency: AgencyProfile, body: string, note = 'Document de démonstration · présentation à valider avec l’expert-comptable') {
  const head = `<div class="head"><div class="agency">${MARK}<div><b>${esc(agency.legal)}</b><br>${esc(agency.address)}<br>${esc(agency.carte)}</div></div><div class="ref">${esc(title)}<br>${esc(ref)}<br>Édité le ${esc(fmtDate(TODAY, 'long'))}</div></div>`
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${esc(title)}</title><link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700&display=swap" rel="stylesheet"><style>${CSS}${XCSS}</style></head><body><div class="bar"><button onclick="window.print()">Imprimer ou enregistrer en PDF</button></div><div class="sheet">${head}${body}<div class="foot">${esc(title)} · ${esc(agency.name)} · ${esc(note)}</div></div><script>try{if(window.frameElement)document.querySelector('.bar').remove()}catch(e){}</script></body></html>`
}

// ── 1. Relevé de compte d'un lot ──
export function lotStatementHtml(a: LotAccount, agency: AgencyProfile) {
  const rows = a.moves.map((m) => `<tr><td>${esc(fmtDate(m.date))}</td><td>${esc(m.label)}${m.detail ? `<div class="muted">${esc(m.detail)}</div>` : ''}</td><td>${esc(m.piece ?? '')}</td><td class="n ${m.amount < 0 ? 'neg' : 'pos'}">${n2(m.amount)}</td></tr>`).join('')
  const body = `<div class="title"><div class="k">Compte du lot · ${esc(month)}</div><h1>${esc(lotTitle(a))}</h1><div class="r">${esc(a.building?.address ?? '')}, 98000 Monaco · ${esc(a.lot.type)} · ${a.lot.surface} m²</div></div>
<section><table class="money"><tr><td>Propriétaire</td><td>${esc(a.owner?.name ?? '')}</td></tr><tr><td>Bail</td><td>${a.lease && a.tenant ? `${esc(a.tenant.firstName)} ${esc(a.tenant.lastName)} · du ${esc(fmtDate(a.lease.start))} au ${esc(fmtDate(a.lease.end))} (réf. ${esc(a.lease.ref)})` : 'Aucun bail en cours (lot vacant)'}</td></tr><tr><td>Dépôt de garantie détenu</td><td>${n2(a.deposit)}</td></tr></table></section>
<div class="kpis"><div><span>Encaissé</span><b>${n2(a.collected)}</b></div><div><span>Honoraires et charges</span><b>${n2(-(a.fees + a.charges))}</b></div><div><span>Reversé</span><b>${n2(-a.reversed)}</b></div><div><span>Disponible</span><b class="${a.available < 0 ? 'neg' : ''}">${n2(a.available)}</b></div></div>
<section><h2>Mouvements du mois</h2><table class="t"><tr><th>Date</th><th>Libellé</th><th>Pièce</th><th class="n">Montant</th></tr>${rows || '<tr><td colspan="4" class="muted">Aucun mouvement</td></tr>'}<tr class="tot"><td colspan="3">Disponible pour le lot</td><td class="n">${n2(a.available)}</td></tr></table>
${a.unpaid ? `<p class="neg">Loyer restant dû par le locataire : ${n2(a.unpaid)}</p>` : ''}${a.toCall ? `<p>Appels de fonds en cours : <b>${n2(a.toCall)}</b></p>` : ''}</section>`
  return page('Relevé de compte du lot', `${lotTitle(a)} · ${month}`, agency, body)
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
  const body = `<div class="title"><div class="k">Grand livre · ${esc(month)}</div><h1>Grand livre détaillé par lot</h1><div class="r">Journaux : ${Object.entries(JOURNALS).map(([k, v]) => `${k} ${v}`).join(' · ')}</div></div>${parts}`
  return page('Grand livre par lot', month, agency, body)
}

// ── 3. Balance des comptes de lots ──
export function balanceLotsHtml(accounts: LotAccount[], agency: AgencyProfile) {
  const sum = (k: keyof LotAccount) => accounts.reduce((s, a) => s + (a[k] as number), 0)
  const rows = accounts.map((a) => `<tr><td>${esc(lotTitle(a))}</td><td>${esc(a.owner?.name ?? '')}</td><td class="n">${n2(a.collected)}</td><td class="n">${n2(a.fees)}</td><td class="n">${n2(a.charges)}</td><td class="n">${n2(a.reversed)}</td><td class="n">${n2(a.callsPaid)}</td><td class="n ${a.available < 0 ? 'neg' : ''}">${n2(a.available)}</td><td class="n">${n2(a.deposit)}</td></tr>`).join('')
  const body = `<div class="title"><div class="k">Balance · ${esc(month)}</div><h1>Balance des comptes de lots</h1><div class="r">${accounts.length} lots · somme des disponibles = dû aux propriétaires</div></div>
<table class="t"><tr><th>Lot</th><th>Propriétaire</th><th class="n">Encaissé</th><th class="n">Honoraires</th><th class="n">Charges</th><th class="n">Reversé</th><th class="n">Appels réglés</th><th class="n">Disponible</th><th class="n">Dépôt</th></tr>${rows}<tr class="tot"><td colspan="2">Total</td><td class="n">${n2(sum('collected'))}</td><td class="n">${n2(sum('fees'))}</td><td class="n">${n2(sum('charges'))}</td><td class="n">${n2(sum('reversed'))}</td><td class="n">${n2(sum('callsPaid'))}</td><td class="n">${n2(sum('available'))}</td><td class="n">${n2(sum('deposit'))}</td></tr></table>`
  return page('Balance des comptes de lots', month, agency, body)
}

// ── 4. Appels de fonds du mois ──
export function fundCallsHtml(calls: FundCall[], accounts: LotAccount[], owners: Owner[], invoices: SupplierInvoice[], agency: AgencyProfile) {
  const list = calls.filter((c) => c.status !== 'annule')
  const byOwner = [...new Set(list.map((c) => c.ownerId))]
  const recap = `<table class="t"><tr><th>Réf.</th><th>Propriétaire</th><th>Lot</th><th>Objet</th><th>Statut</th><th class="n">Montant</th></tr>${list.map((c) => { const a = accounts.find((x) => x.lot.id === c.lotId); return `<tr><td>${esc(c.ref)}</td><td>${esc(owners.find((o) => o.id === c.ownerId)?.name ?? '')}</td><td>${a ? esc(lotTitle(a)) : ''}</td><td>${esc(c.label)}<div class="muted">${esc(FUND_REASON[c.reason])}</div></td><td>${c.status === 'regle' ? `<span class="ok">Réglé le ${esc(fmtDate(c.paidAt ?? ''))}</span>` : c.status === 'envoye' ? `Envoyé le ${esc(fmtDate(c.sentAt ?? ''))}` : 'À valider'}</td><td class="n">${n2(c.amount)}</td></tr>` }).join('')}<tr class="tot"><td colspan="5">Total des appels de ${esc(month)}</td><td class="n">${n2(list.reduce((s, c) => s + c.amount, 0))}</td></tr></table>`
  const letters = byOwner
    .map((oid) => {
      const o = owners.find((x) => x.id === oid)
      const cs = list.filter((c) => c.ownerId === oid && c.status !== 'regle')
      if (!cs.length) return ''
      return `<div class="pb"></div><div class="title"><div class="k">Appel de fonds</div><h1>${esc(o?.name ?? '')}</h1><div class="r">${esc(o?.address ?? '')}</div></div>
<p>Madame, Monsieur,</p><p>Pour la gestion de votre bien, nous vous remercions de bien vouloir verser la somme de <b>${n2(cs.reduce((s, c) => s + c.amount, 0))}</b> sur le compte mandant de l’agence, en indiquant la référence de l’appel.</p>
<table class="t"><tr><th>Réf.</th><th>Lot</th><th>Objet</th><th>Facture</th><th class="n">Montant</th></tr>${cs.map((c) => { const a = accounts.find((x) => x.lot.id === c.lotId); const inv = invoices.find((i) => i.id === c.invoiceId); return `<tr><td><b>${esc(c.ref)}</b></td><td>${a ? esc(lotTitle(a)) : ''}</td><td>${esc(c.label)}<div class="muted">${esc(FUND_REASON[c.reason])}</div></td><td>${inv ? `${esc(inv.number)} · ${esc(fmtDate(inv.date))}<div class="muted">Réglée par : ${esc(FUNDS_LABEL[inv.funds])} · supportée par : ${esc(BEARER_LABEL[inv.payer])}</div>` : ''}</td><td class="n">${n2(c.amount)}</td></tr>` }).join('')}</table>
<table class="money"><tr><td>Bénéficiaire</td><td>${esc(agency.legal)} · compte mandant</td></tr><tr><td>IBAN</td><td>${esc(agency.mandantIban)}</td></tr><tr><td>Banque</td><td>${esc(agency.bank)}</td></tr></table><p class="muted">Le règlement sera rapproché automatiquement à réception du relevé bancaire. Les factures correspondantes sont disponibles dans votre espace.</p>`
    })
    .join('')
  const body = `<div class="title"><div class="k">${esc(month)}</div><h1>Appels de fonds de l’agence</h1><div class="r">${list.length} appel${list.length > 1 ? 's' : ''} · ${byOwner.length} propriétaire${byOwner.length > 1 ? 's' : ''}</div></div>${recap}${letters}`
  return page('Appels de fonds', month, agency, body)
}

// ── 5. Récapitulatif des honoraires de gestion ──
export function feesRecapHtml(accounts: LotAccount[], agency: AgencyProfile, vatRate = 20) {
  const rows = accounts.filter((a) => a.fees).map((a) => { const ht = a.fees / (1 + vatRate / 100); return `<tr><td>${esc(lotTitle(a))}</td><td>${esc(a.owner?.name ?? '')}</td><td class="n">${n2(a.collected)}</td><td class="n">${n2(ht)}</td><td class="n">${n2(a.fees - ht)}</td><td class="n">${n2(a.fees)}</td></tr>` }).join('')
  const t = accounts.reduce((s, a) => s + a.fees, 0)
  const body = `<div class="title"><div class="k">${esc(month)}</div><h1>Honoraires de gestion</h1><div class="r">Par lot · base : sommes encaissées, selon chaque mandat</div></div><table class="t"><tr><th>Lot</th><th>Propriétaire</th><th class="n">Encaissé</th><th class="n">HT</th><th class="n">TVA</th><th class="n">TTC</th></tr>${rows}<tr class="tot"><td colspan="3">Total</td><td class="n">${n2(t / (1 + vatRate / 100))}</td><td class="n">${n2(t - t / (1 + vatRate / 100))}</td><td class="n">${n2(t)}</td></tr></table>`
  return page('Récapitulatif des honoraires de gestion', month, agency, body)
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
  const body = `<div class="title"><div class="k">${esc(month)}</div><h1>État de rapprochement bancaire</h1><div class="r">Compte mandant · relevé du ${esc(j.last ? fmtDate(j.last.periodEnd) : '')} (${esc(j.last?.file ?? '')})</div></div>
<table class="t"><tr><th>Poste</th><th>Détail</th><th class="n">Montant</th></tr>${j.lines.map((l) => `<tr><td>${esc(l.k)}</td><td class="muted">${esc(l.sub)}</td><td class="n">${n2(l.v)}</td></tr>`).join('')}<tr class="sub"><td colspan="2">Solde attendu (comptabilité)</td><td class="n">${n2(j.expected)}</td></tr><tr class="sub"><td colspan="2">Solde du relevé bancaire</td><td class="n">${n2(j.bank)}</td></tr><tr class="tot"><td colspan="2">Écart ${Math.abs(j.gap) < 0.01 ? '<span class="ok">nul</span>' : '<span class="ko">à justifier</span>'}</td><td class="n">${n2(j.gap)}</td></tr></table>
<section><h2>Mouvements restant à affecter (${pending.length})</h2><table class="t"><tr><th>Date</th><th>Libellé</th><th>Statut</th><th class="n">Montant</th></tr>${pending.map((l) => `<tr><td>${esc(fmtDate(l.date))}</td><td>${esc(l.label)}</td><td>${l.status === 'a_verifier' ? 'À vérifier' : 'Non identifié'}</td><td class="n">${n2(l.amount)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Aucun</td></tr>'}</table></section>`
  return page('État de rapprochement bancaire', month, agency, body)
}

// ── 7. Dossier pour le commissaire aux comptes ──
export function cacDossierHtml(d: { accounts: LotAccount[]; j: JustifyLike; lines: BankLine[]; invoices: SupplierInvoice[]; calls: FundCall[]; entries: Entry[]; balanced: boolean; checks: { label: string; ok: boolean }[] }, agency: AgencyProfile) {
  const totalAvail = d.accounts.reduce((s, a) => s + a.available, 0)
  const deposits = d.accounts.filter((a) => a.deposit)
  const enc = d.lines.filter((l) => l.status === 'identifie' && l.match?.kind === 'loyer')
  const missing = d.invoices.filter((i) => !i.file)
  const body = `<div class="title"><div class="k">${esc(month)}</div><h1>Dossier de contrôle · commissaire aux comptes</h1><div class="r">Fonds détenus pour le compte de tiers · comptabilité tenue par lot</div></div>
<section><h2>1. Synthèse et concordance</h2><div class="kpis"><div><span>Solde bancaire mandant</span><b>${n2(d.j.bank)}</b></div><div><span>Solde attendu</span><b>${n2(d.j.expected)}</b></div><div><span>Écart</span><b class="${Math.abs(d.j.gap) < 0.01 ? 'pos' : 'neg'}">${n2(d.j.gap)}</b></div><div><span>Écritures</span><b>${d.balanced ? 'Équilibrées' : 'Déséquilibrées'}</b></div></div>
<table class="t"><tr><th>Contrôle</th><th>Résultat</th></tr>${d.checks.map((c) => `<tr><td>${esc(c.label)}</td><td>${c.ok ? '<span class="ok">Conforme</span>' : '<span class="ko">À traiter</span>'}</td></tr>`).join('')}</table></section>
<section><h2>2. Justification du compte mandant</h2><table class="t"><tr><th>Poste</th><th>Détail</th><th class="n">Montant</th></tr>${d.j.lines.map((l) => `<tr><td>${esc(l.k)}</td><td class="muted">${esc(l.sub)}</td><td class="n">${n2(l.v)}</td></tr>`).join('')}<tr class="tot"><td colspan="2">Total justifié</td><td class="n">${n2(d.j.expected)}</td></tr></table></section>
<section class="pb"><h2>3. Soldes des comptes de lots</h2><p class="muted">${d.accounts.length} lots · total des disponibles : ${n2(totalAvail)}</p><table class="t"><tr><th>Lot</th><th>Propriétaire</th><th>Bail</th><th class="n">Disponible</th><th class="n">Solde 467</th></tr>${d.accounts.map((a) => `<tr><td>${esc(lotTitle(a))}</td><td>${esc(a.owner?.name ?? '')}</td><td>${a.lease ? esc(a.lease.ref) : 'Vacant'}</td><td class="n">${n2(a.available)}</td><td class="n">${n2(a.ledgerBalance)}</td></tr>`).join('')}</table></section>
<section class="pb"><h2>4. Dépôts de garantie détenus</h2><table class="t"><tr><th>Lot</th><th>Locataire</th><th>Bail</th><th class="n">Dépôt</th></tr>${deposits.map((a) => `<tr><td>${esc(lotTitle(a))}</td><td>${a.tenant ? `${esc(a.tenant.firstName)} ${esc(a.tenant.lastName)}` : ''}</td><td>${a.lease ? esc(a.lease.ref) : ''}</td><td class="n">${n2(a.deposit)}</td></tr>`).join('')}<tr class="tot"><td colspan="3">Total (jamais reversé, restitué en fin de bail)</td><td class="n">${n2(deposits.reduce((s, a) => s + a.deposit, 0))}</td></tr></table></section>
<section><h2>5. Encaissements rapprochés du relevé</h2><table class="t"><tr><th>Date</th><th>Libellé bancaire</th><th>Affectation</th><th class="n">Montant</th></tr>${enc.map((l) => `<tr><td>${esc(fmtDate(l.date))}</td><td>${esc(l.label)}</td><td>${esc(MATCH_LABEL[l.match!.kind])}</td><td class="n">${n2(l.amount)}</td></tr>`).join('')}</table></section>
<section class="pb"><h2>6. Factures et pièces justificatives</h2><p class="muted">${d.invoices.length} factures · ${missing.length} pièce${missing.length > 1 ? 's' : ''} manquante${missing.length > 1 ? 's' : ''}</p><table class="t"><tr><th>Date</th><th>Fournisseur</th><th>N°</th><th>Lot</th><th>Réglée par</th><th>Supportée par</th><th>Pièce</th><th class="n">TTC</th></tr>${d.invoices.map((i) => { const a = d.accounts.find((x) => x.lot.id === i.lotId); return `<tr><td>${esc(fmtDate(i.date))}</td><td>${esc(i.supplier)}</td><td>${esc(i.number)}</td><td>${a ? esc(lotTitle(a)) : '—'}</td><td>${esc(FUNDS_LABEL[i.funds])}</td><td>${esc(BEARER_LABEL[i.payer])}</td><td>${i.file ? 'Jointe' : '<span class="ko">Manquante</span>'}</td><td class="n">${n2(i.ttc)}</td></tr>` }).join('')}</table></section>
<section><h2>7. Appels de fonds</h2><table class="t"><tr><th>Réf.</th><th>Lot</th><th>Objet</th><th>Statut</th><th class="n">Montant</th></tr>${d.calls.filter((c) => c.status !== 'annule').map((c) => { const a = d.accounts.find((x) => x.lot.id === c.lotId); return `<tr><td>${esc(c.ref)}</td><td>${a ? esc(lotTitle(a)) : ''}</td><td>${esc(c.label)}</td><td>${c.status === 'regle' ? 'Réglé' : c.status === 'envoye' ? 'Envoyé' : 'À valider'}</td><td class="n">${n2(c.amount)}</td></tr>` }).join('')}</table></section>
<section><h2>8. Attestation</h2><p>Le gestionnaire atteste que les soldes ci-dessus sont issus de la comptabilité tenue par lot, rapprochée du relevé bancaire du compte mandant, et que les dépôts de garantie sont conservés sur ce compte.</p><p class="muted">Signature et cachet de l’agence : ____________________ · Procédure et contenu à valider avec le commissaire aux comptes (règles applicables à Monaco).</p></section>`
  return page('Dossier de contrôle (CAC)', month, agency, body)
}

// ── 8. Relevé propriétaire multi-biens, détaillé par bien ──
export function ownerMultiHtml(owner: Owner, accounts: LotAccount[], agency: AgencyProfile) {
  const sum = (k: keyof LotAccount) => accounts.reduce((s, a) => s + (a[k] as number), 0)
  const body = `<div class="title"><div class="k">Relevé de gestion · ${esc(month)}</div><h1>${esc(owner.name)}</h1><div class="r">${accounts.length} bien${accounts.length > 1 ? 's' : ''} en gestion</div></div>
<div class="kpis"><div><span>Encaissé</span><b>${n2(sum('collected'))}</b></div><div><span>Honoraires</span><b>${n2(-sum('fees'))}</b></div><div><span>Charges</span><b>${n2(-sum('charges'))}</b></div><div><span>Disponible</span><b>${n2(sum('available'))}</b></div></div>
<table class="t"><tr><th>Bien</th><th class="n">Encaissé</th><th class="n">Honoraires</th><th class="n">Charges</th><th class="n">Reversé</th><th class="n">Disponible</th></tr>${accounts.map((a) => `<tr><td>${esc(lotTitle(a))}</td><td class="n">${n2(a.collected)}</td><td class="n">${n2(a.fees)}</td><td class="n">${n2(a.charges)}</td><td class="n">${n2(a.reversed)}</td><td class="n">${n2(a.available)}</td></tr>`).join('')}<tr class="tot"><td>Total</td><td class="n">${n2(sum('collected'))}</td><td class="n">${n2(sum('fees'))}</td><td class="n">${n2(sum('charges'))}</td><td class="n">${n2(sum('reversed'))}</td><td class="n">${n2(sum('available'))}</td></tr></table>
${accounts.map((a) => `<div class="lot"><h3>${esc(lotTitle(a))}</h3><table class="t"><tr><th>Date</th><th>Opération</th><th class="n">Montant</th></tr>${a.moves.map((m) => `<tr><td>${esc(fmtDate(m.date))}</td><td>${esc(m.label)}</td><td class="n ${m.amount < 0 ? 'neg' : 'pos'}">${n2(m.amount)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">Aucune opération</td></tr>'}</table></div>`).join('')}`
  return page('Relevé de gestion', `${owner.name} · ${month}`, agency, body, 'Document de démonstration')
}
