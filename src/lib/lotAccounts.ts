import { eur } from './format'
/**
 * Comptabilité par lot : le compte de chaque bien, mois par mois, rattaché à son bail.
 * Une seule source pour Finances → Biens, la fiche du bien, l'espace propriétaire et les PDF.
 * Le propriétaire n'est qu'un regroupement de ses lots.
 */
import { useMemo } from 'react'
import type { FundCall, SupplierInvoice } from '../data/accounting'
import { PERIOD } from '../data/seed'
import type { Building, Echeance, Lease, Lot, Owner, Tenant } from '../data/types'
import { useStore } from '../store/store'
import { coveredName, dueOf, lotStatement, monthName, r2, receiptsOf, totalOf, expenseLabel } from './finance'
import { lotAccountCode, useLedger, type Entry } from './ledger'
import { deMonth } from './corrections'
import { useStatementInput } from './selectors'

/** Mouvement lisible du compte du lot (ce que voient l'agence, le propriétaire et le comptable). */
export interface LotMove {
  date: string
  label: string
  kind: 'loyer' | 'honoraires' | 'charge' | 'reversement' | 'appel' | 'depot' | 'autre'
  /** + crédite le lot (ce qui revient au propriétaire), − le débite */
  amount: number
  piece?: string
  /** Qui supporte / qui paie, pour les charges */
  detail?: string
  /** Charge du lot qu'on peut corriger ou annuler (lib/corrections.ts) */
  expenseId?: string
  /** Ligne corrigée ou annulée par une correction : elle reste affichée, barrée */
  struck?: boolean
  /** Ligne passée par une correction */
  correctionId?: string
}

export interface LotAccount {
  lot: Lot
  building?: Building
  owner?: Owner
  lease?: Lease
  tenant?: Tenant
  period: string
  echeance?: Echeance
  called: number
  collected: number
  unpaid: number
  fees: number
  charges: number
  reversed: number
  callsPaid: number
  /** Appels de fonds en cours (à valider + envoyés) */
  toCall: number
  calls: FundCall[]
  invoices: SupplierInvoice[]
  deposit: number
  /** Provisions sur charges encaissées et conservées par l'agence (charges de copropriété), hors reversement */
  chargesKept: number
  /** Disponible pour le lot : encaissé − honoraires − charges − reversé + appels réglés */
  available: number
  /** Solde comptable du compte 467 du lot (grand livre) */
  ledgerBalance: number
  entries: Entry[]
  moves: LotMove[]
}

export function useLotAccounts() {
  const input = useStatementInput()
  const ledger = useLedger()
  const buildings = useStore((s) => s.buildings)
  const owners = useStore((s) => s.owners)
  const tenants = useStore((s) => s.tenants)
  const invoices = useStore((s) => s.invoices)
  const fundCalls = useStore((s) => s.fundCalls)
  const settlements = useStore((s) => s.depositSettlements)
  const bankLines = useStore((s) => s.bankLines)
  return useMemo(() => {
    const st = (l: Lot) => lotStatement(input, l, PERIOD)
    const nets = new Map(input.lots.map((l) => [l.id, Math.max(0, st(l).net)]))
    const all: LotAccount[] = input.lots.map((lot) => {
      const s = st(lot)
      const owner = owners.find((o) => o.id === lot.ownerId)
      const lease = input.leases.find((x) => x.id === lot.leaseId)
      const tenant = tenants.find((t) => t.id === lot.tenantId)
      const e = input.echeances.find((x) => x.lotId === lot.id && x.period === PERIOD)
      // Part du reversement du propriétaire qui revient à ce lot (au prorata des nets)
      const rev = input.reversements.find((r) => r.ownerId === lot.ownerId && (r.status === 'vire' || r.status === 'en_cours'))
      const ownerLots = input.lots.filter((x) => x.ownerId === lot.ownerId)
      const totalNet = ownerLots.reduce((a, x) => a + (nets.get(x.id) ?? 0), 0)
      const reversed = rev && totalNet ? r2(((rev.amountSent ?? 0) * (nets.get(lot.id) ?? 0)) / totalNet) : 0
      const calls = fundCalls.filter((c) => c.lotId === lot.id && c.status !== 'annule')
      const callsPaid = r2(calls.filter((c) => c.status === 'regle').reduce((a, c) => a + c.amount, 0))
      const toCall = r2(calls.filter((c) => c.status === 'a_valider' || c.status === 'envoye').reduce((a, c) => a + c.amount, 0))
      const invs = invoices.filter((i) => i.lotId === lot.id || i.split?.parts.some((p) => p.lotId === lot.id))
      // Charges du propriétaire déjà dans le relevé (dépenses) + factures du lot réglées par le compte mandant ou l'agence hors relevé
      const extra = r2(invs.filter((i) => !i.expenseId && !i.split && i.payer === 'proprietaire' && i.funds !== 'proprietaire').reduce((a, i) => a + i.ttc, 0))
      // Retenues sur dépôt de garantie affectées au lot (réparations, régularisation) : reviennent au compte du lot
      const fromDeposit = settlements.filter((d) => d.lotId === lot.id && d.status !== 'brouillon').flatMap((d) => d.deductions.filter((x) => x.source !== 'loyers' && x.amount > 0).map((x) => ({ d, x })))
      const depositIn = r2(fromDeposit.reduce((a, { x }) => a + x.amount, 0))
      // Charges nettes : à la charge du propriétaire, plus les avances faites pour le locataire non encore remboursées
      const charges = r2(s.expenses.reduce((a, x) => a + x.amount, 0) + extra - s.advancesNet)
      const fees = r2(s.commission + s.fees.reduce((a, f) => a + f.amount, 0))
      const available = r2(s.net - extra - reversed + callsPaid + depositIn)
      const entries = ledger.entries.filter((x) => x.lotId === lot.id)
      const code = lotAccountCode(lot.id)
      const ledgerBalance = r2(entries.filter((x) => x.account === code).reduce((a, x) => a + x.credit - x.debit, 0))
      const moves: LotMove[] = []
      // Encaissements du mois : loyers arrivés ce mois-ci, y compris un loyer d'un mois précédent payé en retard
      const who = tenant ? `${tenant.firstName} ${tenant.lastName}` : 'locataire'
      const corr = (id?: string) => (input.corrections ?? []).find((c) => c.id === id)
      const why = (id?: string) => {
        const c = corr(id)
        return c ? `Correction · ${c.author} · motif : ${c.reason}` : undefined
      }
      receiptsOf(input.echeances, lot.id, PERIOD).forEach(({ e: x, p, late }) =>
        p.correctionId
          ? moves.push({ date: p.date, label: p.amount < 0 ? `${corr(p.correctionId)?.label ?? 'Correction'} · retiré de ce lot` : corr(p.correctionId)?.label ?? 'Correction', kind: 'loyer', amount: p.amount, detail: why(p.correctionId), correctionId: p.correctionId })
          : moves.push({ date: p.date, label: late ? `Loyer ${coveredName(x.period, x.months)} reçu en ${monthName(PERIOD).split(' ')[0]} · ${who}` : `Loyer ${coveredName(x.period, x.months)} encaissé · ${who}${p.confirmed === false ? ' (déclaré, à confirmer par relevé)' : ''}`, kind: 'loyer', amount: p.amount }))
      // Loyer d'un mois à venir payé d'avance : au compte du lot, avec ce libellé
      bankLines.filter((l) => l.status === 'identifie' && l.match?.kind === 'avance' && l.match.tenantId === lot.tenantId).forEach((l) => moves.push({ date: l.date, label: `Loyer ${l.match?.period ? monthName(l.match.period) : ''} payé d’avance · ${who}`, kind: 'loyer', amount: l.amount, detail: 'Reste au compte du lot jusqu’à son échéance' }))
      if (fees) moves.push({ date: '2026-10-15', label: `Honoraires de gestion · ${String(s.rate).replace('.', ',')} % · virés à l’agence avec leur facture`, kind: 'honoraires', amount: -fees })
      s.expenses.forEach((x) => moves.push({ date: x.date, label: expenseLabel(x), kind: 'charge', amount: -x.amount, detail: x.correctionId ? why(x.correctionId) : x.correctedBy ? `${corr(x.correctedBy)?.nature === 'annulation_ligne' ? 'Annulée' : 'Corrigée'} le ${corr(x.correctedBy)?.date.slice(8, 10)}/${corr(x.correctedBy)?.date.slice(5, 7)} · voir la correction` : 'À votre charge · déduite du net', expenseId: x.id, struck: !!x.correctedBy, correctionId: x.correctionId }))
      s.advances.forEach((x) => moves.push({ date: x.date, label: `${expenseLabel(x)} · à la charge du locataire`, kind: 'charge', amount: -x.amount, detail: x.reimbursedAt ? 'Avancée pour le locataire, remboursée' : 'Avancée pour le locataire · à rembourser par lui' }))
      s.aside.forEach((x) => moves.push({ date: x.date, label: `${expenseLabel(x)} · ${eur(x.amount, true)} réglés à part`, kind: 'charge', amount: 0, detail: `${x.nature === 'recuperable' ? 'À la charge du locataire' : 'À votre charge'} · réglée directement, sans effet sur votre net` }))
      s.reimbursed.forEach((x) => moves.push({ date: x.reimbursedAt!, label: `${x.label} · remboursé par le locataire`, kind: 'charge', amount: x.amount, detail: 'À la charge du locataire · vous revient' }))
      // Corrections faites ce mois-ci sur un mois validé : elles vont au relevé suivant, mais se voient dès maintenant
      const later = (sp?: string) => !!sp && sp !== PERIOD
      input.expenses.filter((x) => x.lotId === lot.id && x.correctionId && x.date.startsWith(PERIOD) && later(x.statementPeriod)).forEach((x) => moves.push({ date: x.date, label: x.label, kind: 'charge', amount: -x.amount, detail: `Sur le relevé ${deMonth(x.statementPeriod!)} · ${why(x.correctionId)}`, correctionId: x.correctionId }))
      input.echeances.filter((x) => x.lotId === lot.id).forEach((x) => x.payments.filter((p) => p.correctionId && p.date.startsWith(PERIOD) && later(p.statementPeriod)).forEach((p) => moves.push({ date: p.date, label: p.amount < 0 ? `${corr(p.correctionId)?.label ?? 'Correction'} · retiré de ce lot` : corr(p.correctionId)?.label ?? 'Correction', kind: 'loyer', amount: p.amount, detail: `Sur le relevé ${deMonth(p.statementPeriod!)} · ${why(p.correctionId)}`, correctionId: p.correctionId })))
      fromDeposit.forEach(({ d, x }) => moves.push({ date: d.sentAt ?? d.departure, label: `Retenue sur dépôt de garantie · ${x.label}`, kind: 'depot', amount: x.amount }))
      invs.filter((i) => !i.expenseId && !i.split && i.payer === 'proprietaire' && i.funds !== 'proprietaire').forEach((i) => moves.push({ date: i.date, label: `${i.category} · ${i.supplier}`, kind: 'charge', amount: -i.ttc, piece: i.number, detail: i.funds === 'agence' ? 'Avancée par l’agence' : 'À régler depuis le compte du lot' }))
      calls.filter((c) => c.status === 'regle').forEach((c) => moves.push({ date: c.paidAt ?? c.createdAt, label: `Appel de fonds ${c.ref} réglé par le propriétaire`, kind: 'appel', amount: c.amount }))
      if (reversed) moves.push({ date: rev?.transmittedAt ?? rev?.approvedAt ?? '2026-10-13', label: `Reversement au propriétaire${rev?.status === 'en_cours' ? ' (transmis, débit attendu)' : ''}`, kind: 'reversement', amount: -reversed })
      moves.sort((a, b) => b.date.localeCompare(a.date))
      return {
        lot,
        building: buildings.find((b) => b.id === lot.buildingId),
        owner,
        lease,
        tenant,
        period: PERIOD,
        echeance: e,
        called: e ? totalOf(e) : 0,
        collected: s.collected,
        unpaid: e ? Math.max(0, dueOf(e)) : 0,
        fees,
        charges,
        reversed,
        callsPaid,
        toCall,
        calls,
        invoices: invs,
        chargesKept: s.chargesPart,
        deposit: lease && (lease.status === 'actif' || lease.status === 'preavis') ? lease.deposit : 0,
        available,
        ledgerBalance,
        entries,
        moves,
      }
    })
    const byLot = (id?: string) => all.find((a) => a.lot.id === id)
    const byOwner = (id?: string) => all.filter((a) => a.lot.ownerId === id)
    return { all, byLot, byOwner }
  }, [input, ledger.entries, buildings, owners, tenants, invoices, fundCalls, settlements, bankLines])
}

export const lotName = (a: Pick<LotAccount, 'lot' | 'building'>) => `${a.building?.name ?? ''} · ${a.lot.number}`
