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
    // Reversements calculés par LocMate : le loyer a été encaissé par l'agence (net positif) et le propriétaire reste à valider
    const toValidateRows = statements.filter((s) => s.st.net > 0.004 && s.rev.status === 'a_verifier')
    const toValidateReversements = toValidateRows.length
    const toValidateAmount = r2(toValidateRows.reduce((a, s) => a + s.st.net, 0))
    const pendingReversements = statements.filter((s) => s.st.net > 0.004 && !['en_cours', 'vire', 'annule'].includes(s.rev.status)).length
    /*
     * RÈGLES DES ALERTES (produit réel) — deux familles, voir aussi le document « nouvelles logiques » des développeurs.
     * 1. Alertes de calendrier : suivent les dates réglées par l'agence (Paramètres › Calendrier du mois) :
     *    avis d'échéance, fenêtre des reversements, rapprochements, relances globales. Voir lib/monthCalendar.ts.
     * 2. Alertes de données : suivent ce que LocMate identifie dans le relevé bancaire importé, calcule et prépare, à la date
     *    où cela arrive, jamais à une date commune à tous :
     *    - quittances prêtes   : échéance réglée en totalité (loyer identifié au relevé), quittance pas encore téléchargée ;
     *    - reversements calculés : le loyer a été encaissé par l'agence (net du propriétaire positif), reversement à valider ;
     *    - relevés de gestion prêts : le reversement du propriétaire est transmis ou confirmé. Le loyer est donc connu et les
     *      charges sont imputées : le relevé peut se générer tout de suite, sans attendre la fin du mois. Un propriétaire dont
     *      le loyer n'est pas encaissé n'a pas de relevé prêt.
     */
    /*
     * RÈGLE (produit réel) — honoraires de gestion : une facture d'honoraires par propriétaire, créée à son reversement (ses
     * honoraires sont alors connus). Le document du mois est un récapitulatif : le total des factures déjà émises, provisoire
     * tant que des propriétaires restent à reverser, définitif quand tous le sont. Le virement des honoraires du compte mandant
     * vers le compte de l'agence se fait par lots, sur la base des factures émises, sur plusieurs jours (comme les ordres de
     * virements aux propriétaires), jamais sur un total mensuel qui compterait des propriétaires pas encore reversés.
     */
    const feesIssued = statements.filter((s) => !!s.rev.feeInvoiceAt && s.st.commission + s.st.fees > 0.004)
    const feesIssuedTTC = r2(feesIssued.reduce((a, s) => a + s.st.commission + s.st.fees, 0))
    const feesIssuedCount = feesIssued.length
    const releveReady = statements.filter((s) => ['en_cours', 'vire'].includes(s.rev.status) && !generated[`${s.owner.id}-${PERIOD}`]).length
    const quittancesReady = cur.filter((e) => statusOf(e) === 'paye' && !quittancesDone[e.id]).length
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
      toValidateReversements,
      toValidateAmount,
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
  }, [input, owners, operations, tenants, documents, generated, quittancesDone])
}
