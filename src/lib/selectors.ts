import { useMemo } from 'react'
import { PERIOD, TODAY, daysBetween } from '../data/seed'
import { useStore } from '../store/store'
import { dueOf, lotStatement, ownerStatement, paidOf, statusOf, totalOf, r2 } from './finance'

export function useStatementInput() {
  const lots = useStore((s) => s.lots)
  const echeances = useStore((s) => s.echeances)
  const expenses = useStore((s) => s.expenses)
  const mandates = useStore((s) => s.mandates)
  const leases = useStore((s) => s.leases)
  const reversements = useStore((s) => s.reversements)
  const corrections = useStore((s) => s.corrections)
  return useMemo(() => ({ lots, echeances, expenses, mandates, leases, reversements, corrections }), [lots, echeances, expenses, mandates, leases, reversements, corrections])
}

export function useMetrics() {
  const input = useStatementInput()
  const owners = useStore((s) => s.owners)
  const operations = useStore((s) => s.operations)
  const tenants = useStore((s) => s.tenants)
  const documents = useStore((s) => s.documents)
  const generated = useStore((s) => s.statementsGenerated)
  const quittancesDone = useStore((s) => s.quittancesDone)
  const calendar = useStore((s) => s.monthCalendar)
  const orders = useStore((s) => s.transferOrders)
  return useMemo(() => {
    const { lots, echeances, leases, reversements } = input
    const cur = echeances.filter((e) => e.period === PERIOD)
    const occupied = lots.filter((l) => l.status === 'loue' || l.status === 'preavis').length
    const called = r2(cur.reduce((a, e) => a + totalOf(e), 0))
    const collected = r2(cur.reduce((a, e) => a + paidOf(e), 0))
    const pastDue = echeances.filter((e) => e.due <= TODAY && dueOf(e) > 0)
    const unpaid = r2(pastDue.filter((e) => statusOf(e) === 'retard' || statusOf(e) === 'partiel').reduce((a, e) => a + dueOf(e), 0))
    const lateTenants = [...new Set(cur.filter((e) => statusOf(e) === 'retard').map((e) => e.tenantId))]
    const partialCount = cur.filter((e) => statusOf(e) === 'partiel').length
    const commissions = r2(lots.reduce((a, l) => a + lotStatement(input, l, PERIOD).commission, 0))
    const statements = owners.map((o) => ({ owner: o, st: ownerStatement(input, o.id, PERIOD), rev: reversements.find((r) => r.ownerId === o.id)! }))
    const toReverse = r2(statements.filter((s) => s.rev.status !== 'vire' && s.rev.status !== 'en_cours').reduce((a, s) => a + Math.max(0, s.st.net), 0))
    const readyVirements = statements.filter((s) => s.rev.status === 'pret').length
    // Reversements encore à faire : chaque propriétaire est reversé quand ses loyers sont arrivés, pas tous à la même date
    // Reversements calculés par LocMate : relevé validé (statut approuvé) et loyer encaissé, pas encore dans un ordre
    const toOrderRows = statements.filter((s) => s.st.net > 0.004 && s.rev.status === 'pret' && !s.rev.orderId)
    const toOrderReversements = toOrderRows.length
    const toOrderAmount = r2(toOrderRows.reduce((a, s) => a + s.st.net, 0))
    const ordersToTransmit = orders.filter((o) => o.status === 'genere').length
    const pendingReversements = statements.filter((s) => s.st.net > 0.004 && !['en_cours', 'vire', 'annule'].includes(s.rev.status)).length
    /*
     * RÈGLES DES ALERTES ET DU CYCLE (produit réel) — voir aussi le document « nouvelles logiques » des développeurs.
     * 1. Alertes de calendrier : suivent les dates réglées par l'agence (avis, date des relevés, fenêtre des reversements,
     *    rapprochements, relances globales). Voir lib/monthCalendar.ts.
     * 2. Alertes de données : suivent ce que LocMate identifie dans le relevé bancaire, calcule et prépare, à la date où cela
     *    arrive, jamais à une date commune à tous. Personne n'attend que les autres aient fini.
     * Le cycle : avis d'échéance (date de l'agence) → quittance à chaque loyer reçu en entier → relevé de gestion créé
     * automatiquement à partir de la date des relevés, dès qu'un loyer du propriétaire est reçu (jamais provisoire ; mêmes
     * sommes liées au bien que sur l'avis) → l'agence joint les factures et VALIDE (facture d'honoraires émise à ce moment)
     * → reversement calculé → ordre de virements → « Transmis à la banque » → confirmation par le relevé bancaire.
     */
    /*
     * RÈGLE (produit réel) — honoraires de gestion : une facture par propriétaire, émise avec son relevé de gestion, à la
     * validation (le relevé les déduit). Le document du mois est un récapitulatif : total des factures émises, provisoire tant
     * qu'il reste des relevés à valider. Le virement des honoraires vers le compte de l'agence se fait par lots, sur ces factures.
     */
    const feesIssued = statements.filter((s) => !!s.rev.feeInvoiceAt && s.st.commission + s.st.fees > 0.004)
    const feesIssuedTTC = r2(feesIssued.reduce((a, s) => a + s.st.commission + s.st.fees, 0))
    const feesIssuedCount = feesIssued.length
    const releveFrom = `${PERIOD}-${String(calendar.releveDay ?? 1).padStart(2, '0')}`
    const releveReady = TODAY >= releveFrom ? statements.filter((s) => s.st.collected > 0.004 && !generated[`${s.owner.id}-${PERIOD}`]).length : 0
    // Quittances prêtes : échéance réglée en totalité (ce mois-ci, même pour un mois précédent), pas encore téléchargée
    const quittancesReady = echeances.filter((e) => statusOf(e) === 'paye' && (e.period === PERIOD || e.payments.some((p) => p.date.startsWith(PERIOD))) && !quittancesDone[e.id]).length
    const ending = leases.filter((l) => l.status === 'actif' && daysBetween(TODAY, l.end) <= 90 && daysBetween(TODAY, l.end) >= 0)
    const toValidate = leases.filter((l) => l.status === 'brouillon')
    const inSignature = leases.filter((l) => l.status === 'signature')
    const expiredInsurance = tenants.filter((t) => t.lotId && t.insuranceExpiry < TODAY && lots.find((l) => l.id === t.lotId)?.tenantId === t.id)
    const crg = documents.filter((d) => d.kind === 'Compte-rendu de gestion' && d.status === 'genere')
    const openOps = operations.filter((o) => o.status !== 'termine')
    return {
      lotsCount: lots.length,
      occupied,
      occupancy: occupied / lots.length,
      vacant: lots.filter((l) => l.status === 'vacant').length,
      called,
      collected,
      collectionRate: called ? collected / called : 0,
      unpaid,
      lateTenants,
      partialCount,
      commissions,
      toReverse,
      readyVirements,
      pendingReversements,
      toOrderReversements,
      toOrderAmount,
      ordersToTransmit,
      releveReady,
      feesIssuedTTC,
      feesIssuedCount,
      quittancesReady,
      statements,
      ending,
      toValidate,
      inSignature,
      expiredInsurance,
      crg,
      openOps,
      cur,
    }
  }, [input, owners, operations, tenants, documents, generated, quittancesDone, calendar.releveDay, orders])
}
