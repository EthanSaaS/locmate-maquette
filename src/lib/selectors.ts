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
    // Relevés de gestion : au début du mois suivant, prêts pour les propriétaires déjà reversés ; pour les autres, le loyer n'est pas encaissé
    const lastDay = new Date(Number(PERIOD.slice(0, 4)), Number(PERIOD.slice(5, 7)), 0).getDate()
    const monthOver = TODAY >= `${PERIOD}-${String(lastDay).padStart(2, '0')}`
    const releveReady = monthOver ? statements.filter((s) => ['en_cours', 'vire'].includes(s.rev.status) && !generated[`${s.owner.id}-${PERIOD}`]).length : 0
    // Quittances prêtes : loyers identifiés au relevé bancaire (échéance réglée en totalité), pas encore téléchargées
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
