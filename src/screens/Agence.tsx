import { motion } from 'motion/react'
import { FileText } from 'lucide-react'
import { useMemo, useState } from 'react'
import { r2 } from '../lib/finance'
import { eur, fmtDate } from '../lib/format'
import { useMetrics } from '../lib/selectors'
import { useStore } from '../store/store'
import { Avatar, Button, Status, cn } from '../ui/kit'

/** Barème d'exemple, entièrement paramétrable par l'agence. */
export const DEFAULT_SCALE = {
  locationRate: 10, // % du loyer annuel hors charges, HT
  tenantShare: 50, // % des honoraires de location payés par le locataire
  forfait: 450, // rédaction du bail + état des lieux, HT, par nouveau bail
  worksRate: 3, // % HT du montant des travaux suivis
  worksThreshold: 1500, // seuil de travaux à partir duquel on facture le suivi
  negotiatorRate: 30, // % des honoraires de location HT reversés au négociateur
  technicalRate: 10, // % des honoraires de travaux reversés au gestionnaire technique
}

export function useAgencyRevenue(override?: typeof DEFAULT_SCALE) {
  const stored = useStore((s) => s.agencyScale)
  const scale = override ?? stored
  const m = useMetrics()
  const leases = useStore((s) => s.leases)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const tenants = useStore((s) => s.tenants)
  const tickets = useStore((s) => s.tickets)
  const expenses = useStore((s) => s.expenses)
  const invoices = useStore((s) => s.invoices)
  return useMemo(() => {
    const vat = 1.2
    const gestionTTC = r2(m.statements.reduce((a, s) => a + s.st.commission + s.st.fees, 0))
    const gestionHT = r2(gestionTTC / vat)
    const newLeases = leases.filter((l) => l.status === 'brouillon' || l.status === 'signature').map((l) => {
      const lot = lots.find((x) => x.id === l.lotId)!
      const b = buildings.find((x) => x.id === lot.buildingId)!
      const t = tenants.find((x) => x.id === l.tenantId)!
      const fee = r2((l.rent * 12 * scale.locationRate) / 100)
      return { l, place: `${b.name} · ${lot.number}`, tenant: `${t.firstName} ${t.lastName}`, fee, tenantPart: r2((fee * scale.tenantShare) / 100), ownerPart: r2((fee * (100 - scale.tenantShare)) / 100), forfait: scale.forfait }
    })
    const locationHT = r2(newLeases.reduce((a, x) => a + x.fee, 0))
    const forfaitsHT = r2(newLeases.length * scale.forfait)
    const works = tickets
      .map((t) => ({ t, amount: t.cost ?? t.quotes?.[t.chosen ?? 0]?.amount ?? 0 }))
      .filter((x) => x.amount >= scale.worksThreshold)
      .map((x) => {
        const lot = lots.find((l) => l.id === x.t.lotId)!
        const b = buildings.find((bb) => bb.id === lot.buildingId)!
        return { ...x, place: `${b.name} · ${lot.number}`, fee: r2((x.amount * scale.worksRate) / 100) }
      })
    const worksHT = r2(works.reduce((a, w) => a + w.fee, 0))
    const totalHT = r2(gestionHT + locationHT + forfaitsHT + worksHT)
    const team = [
      { name: 'Hugo Fabre', role: 'Négociateur · gestionnaire', hue: 28, base: locationHT, rate: scale.negotiatorRate, label: 'des honoraires de location' },
      { name: 'Marco Aliprandi', role: 'Gestionnaire technique', hue: 140, base: worksHT, rate: scale.technicalRate, label: 'des honoraires de suivi de travaux' },
    ].map((p) => ({ ...p, amount: r2((p.base * p.rate) / 100) }))
    const agencyCosts = r2(expenses.filter((x) => x.nature === 'agence').reduce((a, x) => a + x.amount, 0))
    const agencyCostsHT = r2(invoices.filter((i) => i.payer === 'agence' && i.date.startsWith('2026-10')).reduce((a, i) => a + i.ht, 0))
    const commissions = r2(team.reduce((a, p) => a + p.amount, 0))
    return { scale, commissions, agencyCostsHT, margin: r2(totalHT - commissions - agencyCostsHT), gestionTTC, gestionHT, newLeases, locationHT, forfaitsHT, works, worksHT, totalHT, vat: r2(totalHT * 0.2), team, agencyCosts, net: r2(totalHT - team.reduce((a, p) => a + p.amount, 0) - agencyCosts) }
  }, [m.statements, leases, lots, buildings, tenants, tickets, scale, expenses, invoices])
}

