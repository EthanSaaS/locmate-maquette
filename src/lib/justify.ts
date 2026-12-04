/**
 * Justification du compte mandant : ce que la banque devrait détenir, poste par poste,
 * comparé au solde du dernier relevé importé. Une seule formule, utilisée partout.
 */
import type { BankLine, BankStatement, SupplierInvoice } from '../data/accounting'
import { PERIOD } from '../data/seed'
import type { Echeance, Lease, Owner, Reversement } from '../data/types'
import { monthName, ownerStatement, r2, type StatementInput } from './finance'

export interface JustifyInput {
  input: StatementInput
  owners: Owner[]
  leases: Lease[]
  echeances: Echeance[]
  reversements: Reversement[]
  invoices: SupplierInvoice[]
  lines: BankLine[]
  statements: BankStatement[]
}

export function justify(d: JustifyInput) {
  const sts = d.owners.map((o) => ({ o, st: ownerStatement(d.input, o.id, PERIOD), rev: d.reversements.find((r) => r.ownerId === o.id) }))
  // Dû aux propriétaires = solde calculé, moins ce qui a déjà été viré (ou transmis) sur la période
  const owners = r2(sts.reduce((a, x) => a + x.st.net - (x.rev?.status === 'vire' || x.rev?.status === 'en_cours' ? x.rev.amountSent ?? x.st.net : 0), 0))
  const activeLeases = d.leases.filter((l) => l.status === 'actif' || l.status === 'preavis')
  const deposits = r2(activeLeases.reduce((a, l) => a + l.deposit, 0))
  const fees = r2(sts.reduce((a, x) => a + x.st.commission + x.st.fees, 0))
  const charges = r2(sts.reduce((a, x) => a + x.st.chargesKept, 0))
  const transit = r2(d.reversements.filter((r) => r.status === 'en_cours').reduce((a, r) => a + (r.amountSent ?? 0), 0))
  const toPay = r2(d.invoices.filter((i) => i.funds === 'mandant' && i.status !== 'payee').reduce((a, i) => a + i.ttc - i.paid, 0))
  const mandant = d.lines.filter((l) => l.accountId === 'ba-mandant')
  const suspense = r2(mandant.filter((l) => l.status !== 'identifie' || l.match?.kind === 'attente').reduce((a, l) => a + l.amount, 0))
  const other = r2(mandant.filter((l) => l.status === 'identifie' && ['depot', 'frais_bancaires', 'honoraires', 'remboursement', 'avance', 'appel_fonds'].includes(l.match?.kind ?? '')).reduce((a, l) => a + l.amount, 0))
  const declared = r2(d.echeances.reduce((a, e) => a + e.payments.filter((p) => p.confirmed === false).reduce((x, p) => x + p.amount, 0), 0))
  const expected = r2(owners + deposits + fees + charges + transit + toPay + suspense + other - declared)
  const last = [...d.statements].filter((s) => s.accountId === 'ba-mandant').sort((a, b) => b.periodEnd.localeCompare(a.periodEnd))[0]
  const bank = last?.closing ?? 0
  const lines: { k: string; v: number; sub: string }[] = [
    { k: 'Comptes des lots · à reverser aux propriétaires', v: owners, sub: `${d.input.lots.length} lots · ${sts.length} propriétaires` },
    { k: 'Virements transmis, pas encore débités', v: transit, sub: 'En attente du prochain relevé' },
    { k: 'Dépôts de garantie détenus', v: deposits, sub: `${activeLeases.length} dépôts, jamais reversés` },
    { k: 'Honoraires de gestion à virer à l’agence', v: fees, sub: 'Mis en évidence par le solde des 467 · la facture est créée au virement' },
    { k: 'Provisions sur charges', v: charges, sub: 'Pour la régularisation annuelle' },
    { k: 'Factures fournisseurs à payer', v: toPay, sub: 'Réglées depuis le compte mandant' },
    { k: 'Mouvements à identifier', v: suspense, sub: 'En alerte, sans écriture, jusqu’à leur affectation par l’agence' },
    { k: 'Autres mouvements identifiés', v: other, sub: 'Dépôts reçus, loyers payés d’avance, appels de fonds réglés, honoraires virés, frais bancaires, remboursements' },
    { k: 'Paiements déclarés, pas encore sur relevé', v: -declared, sub: 'Comptés chez le locataire, pas encore en banque' },
  ]
  // Le mois en cours n'est justifiable qu'une fois son relevé importé : avant, aucun écart n'est calculé
  const pending = !last || last.periodEnd < `${PERIOD}-01`
  const month = monthName(PERIOD).split(' ')[0]
  const waiting = pending ? `en attente du relevé ${/^[aeiouyàâéèêh]/i.test(month) ? `d’${month}` : `de ${month}`}` : ''
  return { pending, waiting, owners, deposits, fees, charges, transit, toPay, suspense, declared, expected, bank, gap: pending ? 0 : r2(bank - expected), last, lines: lines.filter((l) => Math.abs(l.v) > 0.004), nDeposits: activeLeases.length }
}
