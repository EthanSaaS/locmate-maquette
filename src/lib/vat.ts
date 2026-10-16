/**
 * Moteur TVA centralisé — locations gérées à Monaco.
 *
 * Indépendant de l'interface : toutes les règles fiscales passent par ce fichier.
 * ⚠️ Règles par défaut à vérifier dans le Code monégasque des taxes sur le chiffre d'affaires
 * et à faire valider par un professionnel fiscal avant toute activation en production.
 *
 * Deux flux qui ne s'additionnent jamais :
 *  - la TVA sur les loyers et charges, due par le PROPRIÉTAIRE (l'agence n'est que mandataire) ;
 *  - la TVA sur les honoraires, due par l'AGENCE.
 */
import type { Echeance, Lot, LotUsage, VatConfig, VatRegime } from '../data/types'

const r2 = (n: number) => Math.round(n * 100) / 100

export const VAT_SOURCE = 'Code monégasque des taxes sur le chiffre d’affaires · règle par défaut à valider par un fiscaliste'
export const VAT_STANDARD_RATE = 20

export const USAGE_LABEL: Record<LotUsage, string> = {
  habitation: 'Habitation nue',
  meuble: 'Habitation meublée',
  professionnel: 'Local professionnel',
  parking: 'Parking',
  parahotelier: 'Hébergement para-hôtelier',
  autre: 'Autre situation',
}

export const REGIME_LABEL: Record<VatRegime, string> = {
  exonere: 'Exonéré',
  taxable: 'Taxable',
  option: 'Sur option du bailleur',
  accessoire: 'Suit la location principale',
  parahotelier: 'Régime para-hôtelier',
  a_verifier: 'À vérifier',
}

/** Règles par défaut, paramétrables : régime proposé selon l'usage du local. */
export const VAT_RULES: Record<LotUsage, { regime: VatRegime; note: string }> = {
  habitation: { regime: 'exonere', note: 'Location d’habitation nue : exonérée par défaut.' },
  meuble: { regime: 'exonere', note: 'Location meublée classique : exonérée par défaut.' },
  professionnel: { regime: 'exonere', note: 'Exonéré par défaut ; le bailleur peut opter pour la TVA (20 %).' },
  parking: { regime: 'taxable', note: 'Parking indépendant : taxable par défaut ; s’il est l’accessoire d’une location, il en suit le régime.' },
  parahotelier: { regime: 'a_verifier', note: 'Traitement spécifique : à valider par un fiscaliste.' },
  autre: { regime: 'a_verifier', note: 'Situation non standard : à valider avant tout calcul.' },
}

export const usageOf = (lot: Pick<Lot, 'usage' | 'type'>): LotUsage => lot.usage ?? (lot.type === 'Bureau' ? 'professionnel' : lot.type === 'Parking' ? 'parking' : 'habitation')

/** Régime proposé automatiquement ; jamais improvisé quand l'information manque. */
export function suggestVat(lot: Pick<Lot, 'usage' | 'type'>, mainLot?: Pick<Lot, 'usage' | 'type' | 'vat'>): VatConfig {
  const usage = usageOf(lot)
  if (usage === 'parking' && mainLot) {
    const main = mainLot.vat ?? suggestVat(mainLot)
    return { ...main, regime: 'accessoire', status: 'suggere', basis: 'Parking loué avec un logement : suit le régime de la location principale' }
  }
  const rule = VAT_RULES[usage]
  return { regime: rule.regime, rate: VAT_STANDARD_RATE, charges: 'suit_loyer', exigibilite: 'encaissement', status: rule.regime === 'a_verifier' ? 'a_verifier' : 'suggere', basis: rule.note }
}

export const vatOf = (lot: Lot): VatConfig => lot.vat ?? suggestVat(lot)

/** Régime effectif : un accessoire prend celui de son lot principal. */
export function effectiveRegime(cfg: VatConfig, lots?: Lot[]): VatRegime {
  if (cfg.regime !== 'accessoire') return cfg.regime
  const main = cfg.mainLotId && lots ? lots.find((l) => l.id === cfg.mainLotId) : undefined
  return main ? effectiveRegime(vatOf(main), lots) : 'a_verifier'
}

export const isTaxable = (cfg: VatConfig, lots?: Lot[]) => {
  const r = effectiveRegime(cfg, lots)
  return r === 'taxable' || r === 'option'
}

/** TVA facturée sur une échéance (loyer HT + charges si elles suivent le loyer). */
export function vatInvoiced(rent: number, charges: number, cfg: VatConfig, lots?: Lot[]) {
  if (!isTaxable(cfg, lots)) return 0
  return r2(((rent + (cfg.charges === 'suit_loyer' ? charges : 0)) * cfg.rate) / 100)
}

export interface VatLine {
  exempt: boolean
  regime: VatRegime
  rate: number
  rentHT: number
  charges: number
  chargesTaxable: boolean
  base: number
  vat: number
  ttc: number
  collected: number
  /** Part de TVA comprise dans les sommes encaissées (imputation au prorata). */
  vatCollected: number
  /** TVA potentiellement exigible : à l'encaissement = part encaissée ; d'après les débits = TVA facturée. */
  vatDue: number
  remaining: number
  check: boolean
}

export function vatLine(e: Echeance | undefined, cfg: VatConfig, lots?: Lot[]): VatLine {
  const regime = effectiveRegime(cfg, lots)
  const taxable = regime === 'taxable' || regime === 'option'
  const rentHT = e?.rent ?? 0
  const charges = e?.charges ?? 0
  const chargesTaxable = taxable && cfg.charges === 'suit_loyer'
  const vat = e?.vat ?? (e ? vatInvoiced(rentHT, charges, cfg, lots) : 0)
  const ttc = r2(rentHT + charges + vat)
  const collected = e ? r2(e.payments.reduce((a, p) => a + p.amount, 0)) : 0
  const vatCollected = ttc ? r2((vat * Math.min(collected, ttc)) / ttc) : 0
  return {
    exempt: !taxable,
    regime,
    rate: taxable ? cfg.rate : 0,
    rentHT,
    charges,
    chargesTaxable,
    base: taxable ? r2(rentHT + (chargesTaxable ? charges : 0)) : 0,
    vat,
    ttc,
    collected,
    vatCollected,
    vatDue: cfg.exigibilite === 'debits' ? vat : vatCollected,
    remaining: r2(Math.max(0, ttc - collected)),
    check: cfg.status === 'a_verifier' || regime === 'a_verifier' || regime === 'parahotelier',
  }
}

/** Avoir ou régularisation : une ligne négative, ventilée comme l'échéance d'origine. */
export function creditLine(amountHT: number, cfg: VatConfig, lots?: Lot[]) {
  const vat = isTaxable(cfg, lots) ? r2((amountHT * cfg.rate) / 100) : 0
  return { ht: -amountHT, vat: -vat, ttc: -r2(amountHT + vat) }
}

/** Synthèse TVA d'un ensemble de lots pour une période (propriétaire, immeuble ou portefeuille). */
export function vatSummary(lots: Lot[], echeances: Echeance[], period: string, allLots?: Lot[]) {
  let taxableHT = 0
  let exemptRent = 0
  let invoiced = 0
  let due = 0
  let collected = 0
  const rows: { lot: Lot; line: VatLine }[] = []
  for (const lot of lots) {
    const e = echeances.find((x) => x.lotId === lot.id && x.period === period)
    if (!e) continue
    const line = vatLine(e, vatOf(lot), allLots)
    rows.push({ lot, line })
    if (line.exempt) exemptRent += line.rentHT
    else taxableHT += line.base
    invoiced += line.vat
    due += line.vatDue
    collected += line.vatCollected
  }
  return { taxableHT: r2(taxableHT), exemptRent: r2(exemptRent), invoiced: r2(invoiced), due: r2(due), collected: r2(collected), rows }
}
