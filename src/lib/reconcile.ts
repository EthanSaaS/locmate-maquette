/**
 * Rapprochement bancaire : propose une affectation pour chaque ligne de relevé importé.
 * Règle d'or : on ne force jamais une correspondance incertaine.
 *  - Identifié : correspondance unique et non ambiguë (montant + payeur, ou règle mémorisée fiable).
 *  - À vérifier : une proposition existe mais doit être confirmée.
 *  - Non identifié : aucune correspondance suffisamment fiable.
 */
import type { FundCall } from '../data/accounting'
import type { BankLine, FeeTransfer, Match, MatchRule, SupplierInvoice } from '../data/accounting'
import { fingerprint, norm } from '../data/accounting'
import type { Echeance, Owner, Reversement, Tenant } from '../data/types'
import { dueOf, totalOf } from './finance'

export interface ReconcileState {
  echeances: Echeance[]
  tenants: Tenant[]
  owners: Owner[]
  invoices: SupplierInvoice[]
  reversements: Reversement[]
  rules: MatchRule[]
  feeTransfers?: FeeTransfer[]
  fundCalls?: FundCall[]
}

export interface Proposal {
  status: BankLine['status']
  match?: Match
  suggestion?: Match & { reason?: string }
  reason: string
}

const has = (label: string, word?: string) => !!word && word.length > 2 && norm(label).split(' ').includes(norm(word))

export function propose(line: Pick<BankLine, 'label' | 'amount' | 'date'>, s: ReconcileState, opts: { ocr?: boolean } = {}): Proposal {
  const p = proposeRaw(line, s)
  // Relevé scanné : lecture OCR, vérification renforcée. Rien n'est validé automatiquement.
  if (opts.ocr && p.status === 'identifie') return { status: 'a_verifier', suggestion: { ...p.match!, reason: `${p.reason} · lecture OCR à confirmer` }, reason: `${p.reason} · lecture OCR à confirmer` }
  return p
}

function proposeRaw(line: Pick<BankLine, 'label' | 'amount' | 'date'>, s: ReconcileState): Proposal {
  const L = norm(line.label)
  // 1. Règles mémorisées par l'agence
  const rule = s.rules.find((r) => L.includes(norm(r.pattern)))
  if (rule) return { status: 'identifie', match: rule.match, reason: `Règle mémorisée : « ${rule.label} »` }

  // Versement d'un propriétaire en réponse à un appel de fonds (référence ou nom + montant)
  if (line.amount > 0) {
    const calls = (s.fundCalls ?? []).filter((c) => c.status === 'envoye' && Math.abs(c.amount - line.amount) < 0.01)
    const byRef = calls.find((c) => L.includes(norm(c.ref)))
    if (byRef) return { status: 'identifie', match: { kind: 'appel_fonds', fundCallId: byRef.id, ownerId: byRef.ownerId }, reason: 'Référence et montant de l’appel de fonds' }
    const byName = calls.filter((c) => has(line.label, s.owners.find((o) => o.id === c.ownerId)?.name.split(' ').pop()))
    if (byName.length === 1) return { status: 'identifie', match: { kind: 'appel_fonds', fundCallId: byName[0].id, ownerId: byName[0].ownerId }, reason: 'Propriétaire et montant de l’appel de fonds' }
    if (calls.length === 1) return { status: 'a_verifier', suggestion: { kind: 'appel_fonds', fundCallId: calls[0].id, ownerId: calls[0].ownerId }, reason: 'Montant identique à un appel de fonds envoyé' }
  }

  if (line.amount > 0) {
    const open = s.echeances.filter((e) => dueOf(e) > 0 || e.payments.some((p) => p.confirmed === false))
    const byName = (e: Echeance) => {
      const t = s.tenants.find((x) => x.id === e.tenantId)
      return t && has(L, t.lastName)
    }
    // Paiement déclaré à la main, en attente : le relevé le confirme (aucun double comptage)
    const declared = s.echeances.find((e) => byName(e) && e.payments.some((p) => p.confirmed === false && Math.abs(p.amount - line.amount) < 0.01))
    if (declared) return { status: 'identifie', match: { kind: 'loyer', echeanceId: declared.id, tenantId: declared.tenantId, note: 'confirme-declare' }, reason: 'Confirme un paiement déclaré (même locataire, même montant)' }
    const named = open.filter(byName)
    const exact = named.filter((e) => Math.abs(dueOf(e) - line.amount) < 0.01)
    if (exact.length === 1) return { status: 'identifie', match: { kind: 'loyer', echeanceId: exact[0].id, tenantId: exact[0].tenantId }, reason: 'Nom du payeur et montant attendu' }
    // Plusieurs échéances soldées d'un coup
    if (named.length > 1 && Math.abs(named.reduce((a, e) => a + dueOf(e), 0) - line.amount) < 0.01) return { status: 'a_verifier', suggestion: { kind: 'loyer', echeanceId: named[0].id, tenantId: named[0].tenantId, note: 'plusieurs échéances' }, reason: 'Le montant couvre plusieurs échéances du même locataire' }
    // Homonymes : on propose, on ne force pas
    if (exact.length > 1) return { status: 'a_verifier', suggestion: { kind: 'loyer', echeanceId: exact[0].id, tenantId: exact[0].tenantId }, reason: `${exact.length} locataires portent ce nom avec ce montant` }
    if (named.length === 1) return { status: 'a_verifier', suggestion: { kind: 'loyer', echeanceId: named[0].id, tenantId: named[0].tenantId, note: line.amount < dueOf(named[0]) ? 'paiement partiel' : 'trop-perçu' }, reason: line.amount < dueOf(named[0]) ? 'Payeur reconnu, paiement partiel' : 'Payeur reconnu, montant supérieur au dû' }
    if (named.length > 1) return { status: 'a_verifier', suggestion: { kind: 'loyer', echeanceId: named[0].id, tenantId: named[0].tenantId, note: 'homonymes' }, reason: `${named.length} locataires portent ce nom : à confirmer` }
    const sameAmount = open.filter((e) => Math.abs(dueOf(e) - line.amount) < 0.01)
    if (sameAmount.length === 1) return { status: 'a_verifier', suggestion: { kind: 'loyer', echeanceId: sameAmount[0].id, tenantId: sameAmount[0].tenantId }, reason: 'Seul montant attendu identique, payeur non reconnu' }
    return { status: 'non_identifie', reason: 'Aucune correspondance fiable' }
  }

  const amount = -line.amount
  const inv = s.invoices.filter((i) => (i.status === 'a_payer' || i.status === 'partiel') && i.funds === 'mandant' && Math.abs(i.ttc - i.paid - amount) < 0.01)
  const invNamed = inv.filter((i) => norm(i.supplier).split(' ').some((w) => w.length > 3 && L.includes(w)) || L.includes(norm(i.number)))
  if (invNamed.length === 1) return { status: 'identifie', match: { kind: 'facture', invoiceId: invNamed[0].id }, reason: 'Fournisseur et montant de la facture' }
  if (inv.length === 1) return { status: 'a_verifier', suggestion: { kind: 'facture', invoiceId: inv[0].id }, reason: 'Montant identique à une facture à payer' }
  const rev = s.reversements.filter((r) => r.status === 'en_cours' && r.amountSent !== undefined && Math.abs(r.amountSent - amount) < 0.01)
  const revNamed = rev.filter((r) => {
    const o = s.owners.find((x) => x.id === r.ownerId)
    return o && norm(o.name).split(' ').some((w) => w.length > 3 && L.includes(w))
  })
  if (revNamed.length === 1) return { status: 'identifie', match: { kind: 'reversement', ownerId: revNamed[0].ownerId }, reason: 'Virement transmis : bénéficiaire et montant' }
  if (rev.length === 1) return { status: 'a_verifier', suggestion: { kind: 'reversement', ownerId: rev[0].ownerId }, reason: 'Montant d’un virement transmis' }
  const fee = (s.feeTransfers ?? []).find((f) => f.status === 'transmis' && Math.abs(f.amount - amount) < 0.01)
  if (fee && /honoraires|agence|interne/.test(L)) return { status: 'identifie', match: { kind: 'honoraires' }, reason: 'Transfert d’honoraires transmis : même montant' }
  if (fee) return { status: 'a_verifier', suggestion: { kind: 'honoraires' }, reason: 'Montant d’un transfert d’honoraires transmis' }
  if (/frais|commission|cotisation|agios/.test(L)) return { status: 'a_verifier', suggestion: { kind: 'frais_bancaires', reason: 'Libellé de frais bancaires' }, reason: 'Libellé de frais bancaires' }
  if (/honoraires/.test(L)) return { status: 'a_verifier', suggestion: { kind: 'honoraires', reason: 'Libellé « honoraires »' }, reason: 'Libellé « honoraires »' }
  return { status: 'non_identifie', reason: 'Aucune correspondance fiable' }
}

/**
 * Relevé de démonstration (14-15 octobre), construit à partir de l'état réel de la maquette
 * pour que chaque cas de rapprochement soit visible. Les opérations sont fictives.
 */
export function demoStatement(s: ReconcileState & { lastLines: BankLine[] }) {
  const out: { date: string; label: string; amount: number }[] = []
  const tenant = (lotId: string) => {
    const e = s.echeances.find((x) => x.lotId === lotId && x.period === '2026-10')
    const t = s.tenants.find((x) => x.id === e?.tenantId)
    return e && t ? { e, t } : null
  }
  // Loyers attendus, payeur reconnu
  for (const lot of ['cap-2A', 'helios-4A']) {
    const x = tenant(lot)
    if (x && dueOf(x.e) > 0) out.push({ date: '2026-10-14', label: `VIR SEPA ${x.t.lastName.toUpperCase()} ${x.t.firstName.charAt(0)}. LOYER OCT`, amount: dueOf(x.e) })
  }
  // Paiements déclarés à la main, confirmés par le relevé
  s.echeances.forEach((e) =>
    e.payments.forEach((p) => {
      if (p.confirmed !== false) return
      const t = s.tenants.find((x) => x.id === e.tenantId)!
      out.push({ date: '2026-10-15', label: `VIR SEPA ${t.lastName.toUpperCase()} ${t.firstName.charAt(0)}.`, amount: p.amount })
    }),
  )
  // Paiement partiel d'un locataire en retard
  const late = s.echeances.find((e) => e.period === '2026-10' && dueOf(e) > 1000 && e.payments.length === 0 && !['cap-2A', 'helios-4A'].includes(e.lotId))
  if (late) {
    const t = s.tenants.find((x) => x.id === late.tenantId)!
    out.push({ date: '2026-10-15', label: `VIR ${t.lastName.toUpperCase()} ACOMPTE`, amount: Math.round(totalOf(late) * 0.5) })
  }
  // Mouvement inconnu
  out.push({ date: '2026-10-15', label: 'VIR SEPA MONACO EVENTS SAM REF 2210', amount: 1250 })
  // Règlement d'une facture à payer
  // Règlement d'une facture à payer (jamais celle d'un lot en attente de fonds du propriétaire)
  const inv = s.invoices.find((i) => i.status === 'a_payer' && i.funds === 'mandant' && !(s.fundCalls ?? []).some((c) => c.invoiceId === i.id && c.status !== 'regle'))
  // Versements des propriétaires en réponse aux appels de fonds envoyés
  ;(s.fundCalls ?? []).filter((c) => c.status === 'envoye').forEach((c) => {
    const o = s.owners.find((x) => x.id === c.ownerId)
    out.push({ date: '2026-10-15', label: `VIR SEPA ${(o?.name ?? '').toUpperCase()} ${c.ref}`, amount: c.amount })
  })
  if (inv) out.push({ date: '2026-10-15', label: `VIR SEPA ${inv.supplier.toUpperCase()} ${inv.number}`, amount: -(inv.ttc - inv.paid) })
  // Débit d'un reversement transmis
  s.reversements.filter((r) => r.status === 'en_cours' && r.amountSent).forEach((r) => {
    const o = s.owners.find((x) => x.id === r.ownerId)!
    out.push({ date: '2026-10-15', label: `VIR SEPA ${o.name.toUpperCase()} REVERSEMENT OCT`, amount: -r.amountSent! })
  })
  ;(s.feeTransfers ?? []).filter((f) => f.status === 'transmis').forEach((f) => out.push({ date: '2026-10-15', label: 'VIR INTERNE HONORAIRES GESTION OCT VERS COMPTE AGENCE', amount: -f.amount }))
  out.push({ date: '2026-10-15', label: 'COMMISSION VIREMENTS SEPA', amount: -18.5 })
  // Chevauchement : la dernière ligne du relevé précédent figure aussi dans celui-ci
  const prev = [...s.lastLines].sort((a, b) => b.date.localeCompare(a.date))[0]
  if (prev) out.unshift({ date: prev.date, label: prev.label, amount: prev.amount })
  return out.map((l) => ({ ...l, fingerprint: fingerprint(l.date, l.amount, l.label) }))
}
