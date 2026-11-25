/**
 * TVA nette de la période, pour chacun des deux redevables (jamais additionnés) :
 *  - l'agence : TVA collectée sur ses honoraires − TVA déductible sur ses propres frais ;
 *  - chaque propriétaire de locaux taxables : TVA sur les loyers − TVA sur les dépenses qui lui sont imputées.
 * Mêmes sources que les revenus de l'agence, les relevés et la comptabilité : aucun chiffre recalculé ailleurs.
 * Taux et régimes : paramètres à valider par un fiscaliste (Code monégasque des taxes sur le chiffre d'affaires).
 */
import { useMemo } from 'react'
import { PERIOD } from '../data/seed'
import { useAgencyRevenue } from '../screens/Agence'
import { useStore } from '../store/store'
import { r2 } from './finance'
import { effectiveRegime, isTaxable, vatOf, vatSummary } from './vat'

export const AGENCY_VAT_RATE = 20

export function useVatReturn() {
  const rev = useAgencyRevenue()
  const lots = useStore((s) => s.lots)
  const owners = useStore((s) => s.owners)
  const echeances = useStore((s) => s.echeances)
  const invoices = useStore((s) => s.invoices)
  const returns = useStore((s) => s.vatReturns)
  return useMemo(() => {
    const inPeriod = (d: string) => d.startsWith(PERIOD)
    // Agence
    const gestionVat = r2(rev.gestionTTC - rev.gestionHT)
    const otherHT = r2(rev.locationHT + rev.forfaitsHT + rev.worksHT)
    const otherVat = r2((otherHT * AGENCY_VAT_RATE) / 100)
    const collectedSources = [
      { label: 'Honoraires de gestion (mandats)', base: rev.gestionHT, vat: gestionVat },
      { label: 'Honoraires de location', base: rev.locationHT, vat: r2((rev.locationHT * AGENCY_VAT_RATE) / 100) },
      { label: 'Frais de bail (rédaction, états des lieux)', base: rev.forfaitsHT, vat: r2((rev.forfaitsHT * AGENCY_VAT_RATE) / 100) },
      { label: 'Suivi de travaux', base: rev.worksHT, vat: r2((rev.worksHT * AGENCY_VAT_RATE) / 100) },
    ].filter((x) => x.base > 0)
    const deductibleInvoices = invoices.filter((i) => i.payer === 'agence' && i.status !== 'a_verifier' && inPeriod(i.date))
    const collected = r2(gestionVat + otherVat)
    const deductible = r2(deductibleInvoices.reduce((a, i) => a + i.vat, 0))
    const agency = { collected, deductible, net: r2(collected - deductible), collectedSources, deductibleInvoices, missingVat: deductibleInvoices.filter((i) => !i.vat) }

    // Propriétaires
    const byOwner = owners
      .map((o) => {
        const mine = lots.filter((l) => l.ownerId === o.id)
        const sum = vatSummary(mine, echeances, PERIOD, lots)
        const taxable = sum.rows.filter((r) => !r.line.exempt)
        const inv = invoices.filter((i) => i.ownerId === o.id && i.payer === 'proprietaire' && i.vat > 0 && inPeriod(i.date) && mine.some((l) => l.id === i.lotId && isTaxable(vatOf(l), lots)))
        const ded = r2(inv.reduce((a, i) => a + i.vat, 0))
        return { owner: o, taxable, collected: sum.due, invoiced: sum.invoiced, base: sum.taxableHT, deductible: ded, invoices: inv, net: r2(sum.due - ded) }
      })
      .filter((x) => x.taxable.length > 0)

    const issues = [
      ...lots.filter((l) => vatOf(l).status === 'a_verifier' || effectiveRegime(vatOf(l), lots) === 'a_verifier').map((l) => ({ kind: 'regime' as const, lotId: l.id, text: 'Régime de TVA à vérifier' })),
      ...byOwner.filter((x) => !x.owner.vatNumber).map((x) => ({ kind: 'numero' as const, ownerId: x.owner.id, text: `${x.owner.name} : numéro de TVA non renseigné` })),
      ...agency.missingVat.map((i) => ({ kind: 'facture' as const, invoiceId: i.id, text: `Facture ${i.supplier} : TVA non lue, à reprendre de la facture` })),
    ]
    const current = returns.find((r) => r.period === PERIOD)
    // Le montant validé reste figé : s'il diffère du calcul actuel, une nouvelle validation est proposée
    const changed = !!current && Math.abs(current.net - agency.net) > 0.01
    return { agency, byOwner, issues, current, changed, ownersNet: r2(byOwner.reduce((a, x) => a + x.net, 0)), history: [...returns].sort((a, b) => b.period.localeCompare(a.period)) }
  }, [rev, lots, owners, echeances, invoices, returns])
}
