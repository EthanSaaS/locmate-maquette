/**
 * Données financières et comptables : relevés importés, lignes bancaires, factures fournisseurs,
 * règles de correspondance et contrôles de révision.
 * Aucune connexion bancaire : tout part des relevés déposés par l'agence (PDF, CSV, Excel, PDF scanné).
 * Toutes les données ci-dessous sont fictives (démonstration).
 */
import type { Echeance, Expense, Owner, Reversement, Tenant } from './types'
import { lotStatement, ownerStatement, type StatementInput } from '../lib/finance'
import { PERIOD, addDays } from './seed'

export type StatementFormat = 'pdf' | 'csv' | 'excel' | 'pdf_scan'
export const FORMAT_LABEL: Record<StatementFormat, string> = { pdf: 'PDF bancaire', csv: 'CSV', excel: 'Excel', pdf_scan: 'PDF scanné (lecture OCR)' }

export interface BankAccount {
  id: string
  name: string
  bank: string
  iban: string
  /** Compte mandant (fonds de tiers) ou compte propre de l'agence : jamais mélangés. */
  kind: 'mandant' | 'agence'
}

export interface BankStatement {
  id: string
  accountId: string
  file: string
  format: StatementFormat
  periodStart: string
  periodEnd: string
  opening: number
  closing: number
  importedAt: string
  importedBy: string
  lines: number
  duplicates: number
}

export type MatchKind = 'loyer' | 'avance' | 'facture' | 'reversement' | 'frais_bancaires' | 'honoraires' | 'depot' | 'remboursement' | 'appel_fonds' | 'attente'
export const MATCH_LABEL: Record<MatchKind, string> = {
  loyer: 'Loyer et charges',
  avance: 'Loyer payé d’avance',
  facture: 'Règlement de facture',
  reversement: 'Reversement propriétaire',
  frais_bancaires: 'Frais bancaires',
  honoraires: 'Honoraires transférés à l’agence',
  depot: 'Dépôt de garantie',
  remboursement: 'Remboursement',
  appel_fonds: 'Règlement d’un appel de fonds',
  attente: 'À identifier (alerte)',
}

export interface Match {
  kind: MatchKind
  echeanceId?: string
  tenantId?: string
  invoiceId?: string
  ownerId?: string
  fundCallId?: string
  /** Mois concerné (AAAA-MM), pour un loyer payé d'avance */
  period?: string
  note?: string
}

export type LineStatus = 'identifie' | 'a_verifier' | 'non_identifie'
export const LINE_STATUS: Record<LineStatus, { label: string; tone: 'ok' | 'warn' | 'crit' }> = {
  identifie: { label: 'Identifié', tone: 'ok' },
  a_verifier: { label: 'À vérifier', tone: 'warn' },
  non_identifie: { label: 'Non identifié', tone: 'crit' },
}

export interface BankLine {
  id: string
  statementId: string
  accountId: string
  date: string
  label: string
  amount: number
  ref?: string
  status: LineStatus
  match?: Match
  /** Proposition de LocMate, jamais appliquée sans confirmation quand elle est incertaine. */
  suggestion?: Match & { reason?: string; /** LocMate hésite : la décision revient au gestionnaire (« À décider » sur l'accueil). */ doubt?: boolean; /** Autres explications possibles, proposées à côté. */ alternatives?: Match[] }
  /** Empreinte pour refuser les doublons d'un relevé à l'autre. */
  fingerprint: string
  history: { date: string; by: string; label: string }[]
}

export type InvoiceStatus = 'a_verifier' | 'a_payer' | 'partiel' | 'payee' | 'anomalie'
export const INVOICE_STATUS: Record<InvoiceStatus, { label: string; tone: 'ok' | 'warn' | 'crit' | 'brand' | 'neutral' }> = {
  a_verifier: { label: 'À vérifier', tone: 'warn' },
  a_payer: { label: 'À payer', tone: 'brand' },
  partiel: { label: 'Partiellement payée', tone: 'warn' },
  payee: { label: 'Payée', tone: 'ok' },
  anomalie: { label: 'En anomalie', tone: 'crit' },
}

export interface SupplierInvoice {
  id: string
  supplier: string
  providerId?: string
  number: string
  date: string
  due?: string
  ht: number
  vat: number
  ttc: number
  category: string
  lotId?: string
  ownerId?: string
  /** Qui supporte la dépense. */
  payer: 'proprietaire' | 'recuperable' | 'agence'
  /** Qui la règle tout de suite : le compte du lot (fonds mandant), une avance de l'agence, ou le propriétaire lui-même. */
  funds: 'mandant' | 'agence' | 'proprietaire'
  status: InvoiceStatus
  paid: number
  file?: string
  source: 'import' | 'incident' | 'reprise'
  ticketId?: string
  expenseId?: string
  /** Facture commune à l'immeuble : répartie entre les lots (tantièmes, surface ou parts égales). */
  split?: import('../lib/allocation').InvoiceSplit
  createdAt: string
  history: { date: string; by: string; label: string }[]
}

export const FUNDS_LABEL: Record<SupplierInvoice['funds'], string> = { mandant: 'Compte du lot (fonds mandant)', agence: 'Avance de l’agence', proprietaire: 'À part, hors compte du lot' }
export const BEARER_LABEL: Record<SupplierInvoice['payer'], string> = { proprietaire: 'Propriétaire', recuperable: 'Locataire (charges récupérables)', agence: 'Agence' }

/**
 * Appel de fonds : demande au propriétaire de couvrir une dépense de son lot
 * (avance de l'agence à rembourser, ou solde du lot insuffisant). Préparé par LocMate, validé par l'agence,
 * réglé quand le relevé bancaire montre le versement du propriétaire.
 */
export interface FundCall {
  id: string
  ref: string
  ownerId: string
  lotId: string
  invoiceId?: string
  amount: number
  reason: 'avance_agence' | 'fonds_insuffisants' | 'travaux'
  label: string
  status: 'a_valider' | 'envoye' | 'regle' | 'annule'
  createdAt: string
  sentAt?: string
  paidAt?: string
  bankLineId?: string
}
export const FUND_CALL_STATUS: Record<FundCall['status'], { label: string; tone: 'ok' | 'warn' | 'brand' | 'neutral' }> = {
  a_valider: { label: 'À valider', tone: 'warn' },
  envoye: { label: 'Envoyé · en attente', tone: 'brand' },
  regle: { label: 'Réglé', tone: 'ok' },
  annule: { label: 'Annulé', tone: 'neutral' },
}
export const FUND_REASON: Record<FundCall['reason'], string> = { avance_agence: 'Remboursement d’une avance de l’agence', fonds_insuffisants: 'Solde du lot insuffisant pour régler la facture', travaux: 'Provision pour travaux' }

/** Règle mémorisée après une correction : appliquée aux imports suivants, toujours modifiable. */
export interface MatchRule {
  id: string
  pattern: string
  match: Match
  label: string
  createdAt: string
  by: string
  uses: number
}

export interface ReviewValidation {
  key: string
  period: string
  by: string
  at: string
  note?: string
}

/** Transfert des honoraires du compte mandant vers le compte de l'agence : saisi par l'agence dans sa banque, confirmé par relevé. */
export interface FeeTransfer {
  id: string
  period: string
  amount: number
  status: 'transmis' | 'confirme'
  at: string
  by: string
  confirmedAt?: string
}

/** TVA de l'agence pour une période : calculée par LocMate, validée puis déclarée par l'agence. */
export interface VatReturn {
  period: string
  collected: number
  deductible: number
  net: number
  status: 'validee' | 'declaree'
  validatedAt: string
  by: string
  declaredAt?: string
}

/** Accès du cabinet comptable : lien sécurisé, lecture et export uniquement. */
export interface AccountantAccess {
  token: string
  cabinet: string
  name: string
  email: string
  software: string
  createdAt: string
  createdBy: string
  status: 'actif' | 'revoque'
  lastAccess?: string
  downloads: { date: string; label: string }[]
}
export interface AccountantQuestion {
  id: string
  text: string
  ref?: string
  date: string
  by: string
  status: 'ouverte' | 'repondue'
  answer?: string
  answeredBy?: string
}

export interface Closure {
  period: string
  at: string
  by: string
  entries: number
}

/** Catégories de dépenses. Le traitement « récupérable » est un paramètre de l'agence, à valider : jamais déduit automatiquement. */
export const CATEGORIES = ['Plomberie', 'Chauffage et climatisation', 'Électricité', 'Serrurerie', 'Menuiserie', 'Entretien courant', 'Ascenseur', 'Énergie (parties communes)', 'Travaux', 'Frais de copropriété', 'Autre']
export const CATEGORY_DEFAULT_PAYER: Record<string, SupplierInvoice['payer']> = {
  'Entretien courant': 'recuperable',
  'Énergie (parties communes)': 'recuperable',
  Ascenseur: 'recuperable',
}

export const norm = (x: string) => x.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
export const fingerprint = (date: string, amount: number, label: string) => `${date}|${amount.toFixed(2)}|${norm(label)}`

export const bankAccounts: BankAccount[] = [
  { id: 'ba-mandant', name: 'Compte mandant', bank: 'Banque démo Monaco', iban: 'MC58 •••• 0000', kind: 'mandant' },
  { id: 'ba-agence', name: 'Compte de l’agence', bank: 'Banque démo Monaco', iban: 'MC58 •••• 1111', kind: 'agence' },
]

/**
 * Reprise de l'existant : le relevé du 1er au 13 octobre a déjà été importé et rapproché.
 * On reconstitue ses lignes à partir des paiements, factures et reversements de la démonstration.
 */
export function seedAccounting(d: { echeances: Echeance[]; tenants: Tenant[]; expenses: Expense[]; owners: Owner[]; reversements: Reversement[]; input: StatementInput }) {
  const lines: BankLine[] = []
  const st = 'st-2026-10a'
  let n = 0
  const add = (l: Omit<BankLine, 'id' | 'statementId' | 'accountId' | 'fingerprint' | 'history'> & { history?: BankLine['history'] }) => {
    const line: BankLine = { ...l, id: `bl${++n}`, statementId: st, accountId: 'ba-mandant', fingerprint: fingerprint(l.date, l.amount, l.label), history: l.history ?? [{ date: '2026-10-14', by: 'LocMate', label: l.status === 'identifie' ? 'Rapproché automatiquement à l’import' : 'Proposition à confirmer' }] }
    lines.push(line)
    return line
  }
  for (const e of d.echeances) {
    // Loyers d'octobre, et loyers d'un mois précédent arrivés en octobre (payés en retard)
    if (e.period !== PERIOD && !e.payments.some((p) => p.date.startsWith(PERIOD))) continue
    e.payments.forEach((p) => {
      if (p.date > '2026-10-13' || (e.period !== PERIOD && !p.date.startsWith(PERIOD))) return
      const t = d.tenants.find((x) => x.id === e.tenantId)
      const prefix = p.mode === 'Prélèvement' ? 'PRLV SEPA' : p.mode === 'Chèque' ? 'REMISE CHQ' : 'VIR SEPA'
      const month = ['JANV', 'FEVR', 'MARS', 'AVR', 'MAI', 'JUIN', 'JUIL', 'AOUT', 'SEPT', 'OCT', 'NOV', 'DEC'][Number(e.period.slice(5, 7)) - 1]
      const line = add({ date: p.date, label: `${prefix} ${t?.lastName.toUpperCase()} ${t?.firstName.charAt(0)}. LOYER ${month}`, amount: p.amount, status: 'identifie', match: { kind: 'loyer', echeanceId: e.id, tenantId: e.tenantId } })
      p.bankLineId = line.id
      p.confirmed = true
    })
  }
  const invoices: SupplierInvoice[] = d.expenses.map((x, i) => {
    const paid = i % 2 === 0
    const inv: SupplierInvoice = {
      id: `fa-${x.id}`,
      supplier: x.supplier,
      number: `F-2026-${String(410 + i).padStart(4, '0')}`,
      date: x.date,
      due: x.date.slice(0, 8) + '30',
      ht: Math.round((x.amount / 1.2) * 100) / 100,
      vat: Math.round((x.amount - x.amount / 1.2) * 100) / 100,
      ttc: x.amount,
      category: /plomb|canalis|mitigeur/i.test(x.label) ? 'Plomberie' : /chaudi|ballon|thermo/i.test(x.label) ? 'Chauffage et climatisation' : /électri|hotte/i.test(x.label) ? 'Électricité' : /serrure/i.test(x.label) ? 'Serrurerie' : /volet|parquet|peinture/i.test(x.label) ? 'Travaux' : 'Autre',
      lotId: x.lotId,
      ownerId: x.ownerId,
      payer: x.nature,
      funds: 'mandant',
      status: paid ? 'payee' : 'a_payer',
      paid: paid ? x.amount : 0,
      file: i === 3 ? undefined : `facture_${x.supplier.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${x.id}.pdf`,
      source: 'reprise',
      expenseId: x.id,
      createdAt: x.date,
      history: [{ date: x.date, by: 'Camille Rinaldi', label: 'Facture enregistrée' }],
    }
    if (paid && x.date <= '2026-10-12') add({ date: x.date.slice(0, 8) + String(Math.min(13, +x.date.slice(8) + 1)).padStart(2, '0'), label: `VIR SEPA ${x.supplier.toUpperCase()} ${inv.number}`, amount: -x.amount, status: 'identifie', match: { kind: 'facture', invoiceId: inv.id } })
    else if (paid) inv.status = 'a_payer', (inv.paid = 0)
    return inv
  })
  d.reversements.forEach((r) => {
    if (r.status !== 'vire') return
    const o = d.owners.find((x) => x.id === r.ownerId)!
    const net = ownerStatement(d.input, r.ownerId, PERIOD).net
    r.amountSent = net
    r.confirmedAt = '2026-10-10'
    add({ date: '2026-10-10', label: `VIR SEPA ${o.name.toUpperCase()} REVERSEMENT SEPT`, amount: -net, status: 'identifie', match: { kind: 'reversement', ownerId: r.ownerId } })
  })
  // Honoraires de gestion de septembre virés au compte de l'agence : ce virement crée la facture de l'agence
  {
    const sept = Math.round(d.input.lots.reduce((a, l) => a + lotStatement(d.input, l, '2026-09').commission, 0) * 100) / 100
    if (sept > 0) add({ date: '2026-10-10', label: 'VIR AGENCE HONORAIRES DE GESTION SEPT', amount: -sept, status: 'identifie', match: { kind: 'honoraires', period: '2026-09' } })
  }
  // Loyer de novembre payé d'avance : inscrit au compte du lot avec le libellé « payé d'avance »
  {
    const e = d.echeances.find((x) => x.period === PERIOD && x.lotId === 'aurore-5A' && x.payments.length) ?? d.echeances.find((x) => x.period === PERIOD && (x.months ?? 1) === 1 && x.payments.length && !x.vat && x.lotId !== 'helios-5B')
    const t = e && d.tenants.find((x) => x.id === e.tenantId)
    if (e && t) add({ date: '2026-10-12', label: `VIR SEPA ${t.lastName.toUpperCase()} ${t.firstName.charAt(0)}. LOYER NOV`, amount: Math.round((e.rent + e.charges) * 100) / 100, status: 'identifie', match: { kind: 'avance', tenantId: t.id, period: '2026-11' } })
  }
  // Restes à traiter du dernier import : jamais forcés
  add({ date: '2026-10-09', label: 'VIR INST M ROSSI', amount: 850, status: 'a_verifier', suggestion: { kind: 'depot', note: 'Complément de dépôt de garantie ?', reason: 'Montant rond, payeur déjà connu comme candidat', doubt: true, alternatives: [{ kind: 'remboursement', note: 'Remboursement d’un trop-perçu' }] }, history: [{ date: '2026-10-14', by: 'LocMate', label: 'Proposition faite, à confirmer' }] })
  // Un tiers paie un loyer : le libellé cite le lot, mais un dépôt du même montant est aussi possible
  const martin = d.echeances.find((e) => e.period === PERIOD && e.payments.length === 0 && e.due <= '2026-10-13')
  if (martin) {
    const num = martin.lotId.split('-').pop()?.toUpperCase() ?? ''
    add({ date: '2026-10-13', label: `VIR SEPA MARTIN IMMOBILIER REF ${num} OCT`, amount: Math.round((martin.rent + martin.charges + (martin.vat ?? 0)) * 100) / 100, status: 'a_verifier', suggestion: { kind: 'loyer', echeanceId: martin.id, tenantId: martin.tenantId, doubt: true, reason: `« ${num} » dans le libellé · montant du loyer attendu`, alternatives: [{ kind: 'depot', note: 'Dépôt de garantie d’un nouveau bail' }] }, history: [{ date: '2026-10-14', by: 'LocMate', label: 'Deux explications possibles, à choisir' }] })
  }
  add({ date: '2026-10-11', label: 'VIR SEPA SCI LES PINS REF 7781', amount: 2400, status: 'non_identifie', history: [{ date: '2026-10-14', by: 'LocMate', label: 'Aucune correspondance fiable' }] })
  add({ date: '2026-10-13', label: 'FRAIS TENUE DE COMPTE OCT', amount: -24.6, status: 'a_verifier', suggestion: { kind: 'frais_bancaires', reason: 'Libellé « frais » de la banque' }, history: [{ date: '2026-10-14', by: 'LocMate', label: 'Proposition faite, à confirmer' }] })
  lines.sort((a, b) => a.date.localeCompare(b.date))
  const sum = lines.reduce((a, l) => a + l.amount, 0)
  const opening = 2_640_000
  const statements: BankStatement[] = [
    { id: 'st-2026-09', accountId: 'ba-mandant', file: 'releve_mandant_septembre.pdf', format: 'pdf', periodStart: '2026-09-01', periodEnd: lines[0] ? addDays(lines[0].date, -1) : '2026-09-30', opening: 2_512_300, closing: opening, importedAt: '2026-10-02', importedBy: 'Camille Rinaldi', lines: 141, duplicates: 0 },
    { id: st, accountId: 'ba-mandant', file: 'releve_mandant_01-13oct.csv', format: 'csv', periodStart: lines[0]?.date ?? '2026-10-01', periodEnd: '2026-10-13', opening, closing: Math.round((opening + sum) * 100) / 100, importedAt: '2026-10-14', importedBy: 'Camille Rinaldi', lines: lines.length, duplicates: 0 },
  ]
  return { lines, invoices, statements }
}
