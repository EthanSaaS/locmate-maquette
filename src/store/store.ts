import { create } from 'zustand'
import { DEFAULT_CALENDAR, type MonthCalendar } from '../data/calendar'
import * as seed from '../data/seed'
import * as extra from '../data/extra'
import { DEMO_AGENCY_LOGO } from '../data/brand'
import { relanceState } from '../lib/relances'
import { statementCoverage } from '../lib/statements'
import { DEFAULT_TEMPLATES, ctxOf, ownerVars, relanceTemplateId, render as renderTemplate, tenantVars } from '../lib/templates'
import { relanceAttachments } from '../lib/relanceDocs'
import * as acc_ from '../data/accounting'
import { seedAccounting, fingerprint, type AccountantAccess, type AccountantQuestion, type FeeTransfer, type VatReturn, type BankAccount, type BankLine, type BankStatement, type Closure, type Match, type MatchRule, type ReviewValidation, type StatementFormat, type SupplierInvoice, type FundCall } from '../data/accounting'
import { propose, demoStatement } from '../lib/reconcile'
import { allocateOldestFirst, feeInvoiceNumber, lotStatement, ownerStatement, monthName, r2 } from '../lib/finance'
import { correctionLine, correctionErrors, deName, excessOf, isValidated, postingPeriod, reassignLegs, reassignPayments, reasonMissing } from '../lib/corrections'
import { justify } from '../lib/justify'
import type { Ticket, Message, Provider, Notif, TicketStage, ArtisanLink, Party, DayPart, Quote, InsuranceClaim, InsurerFollow } from '../data/extra'
import { TICKET_STAGE } from '../data/extra'
import type { Quartier, TransferOrder } from '../data/types'
import * as th from '../data/threads'
import type { Thread, ThreadMsg, RelanceRule } from '../data/threads'
import * as rem from '../data/reminders'
import type { ReminderRule } from '../data/reminders'
import { initialAppointments, type Appointment } from '../data/appointments'
import { ROLES, initialTeam, type AgencyProfile, type Member, type Perm, type Role } from '../data/team'
import * as edl from '../data/edl'
import type { LeaseTerms } from '../domain/lease'
import { DEFAULT_PARAMS, type ContractParams, type LeaseContractRecord } from '../contracts/libre'
import type { AuditEntry } from '../domain/property'
import { DEFAULT_SECTOR_CONFIG, annexLabels, lotTypeOf, migrateSheet, sectorOf, type BuildingInfo, type PropertySheet, type Sector, type SectorConfig, type SheetKind } from '../domain/sheet'
import { withBuildingInfo, withSheets } from '../data/sheetSeed'
import { OLD_LEASE, OLD_TENANT } from '../data/depositSeed'
import { refundOf, type DepositSettlement } from '../lib/deposits'
import type { InvoiceSplit } from '../lib/allocation'
import * as obl from '../data/obligations'
import type { Obligation } from '../data/obligations'
import type { Edl } from '../data/edl'
import { DEMO_MODE, check, planHas, type FeatureKey, type PlanId } from '../lib/access'
import { initialProspects, initialVisits, type Visit, type GrowthDoc, type Interaction, type Prospect, type Simulation, type Origin } from '../data/growth'
import { responsibleFor, type Absence } from '../lib/team'
import { MVP } from '../lib/edition'
import type {
  Doc,
  Echeance,
  HistoryEvent,
  Lease,
  Lot,
  Mandate,
  Operation,
  Owner,
  Payment,
  Relance,
  Reversement,
  Tenant,
  Building,
  Expense,
  Correction,
  OpeningBalance,
  Regime,
  VatConfig,
} from '../data/types'

export interface Toast {
  id: number
  title: string
  description?: string
  tone?: 'default' | 'success' | 'warning'
  action?: { label: string; to: string }
}

export interface Automation {
  id: string
  label: string
  description: string
  enabled: boolean
  schedule: string
  lastRun: string
  mode: 'auto' | 'validation'
}

const initialAutomations: Automation[] = [
  { id: 'a1', label: 'Génération des avis d’échéance', description: 'Crée et envoie les avis d’échéance de chaque bail selon sa date de paiement.', enabled: true, schedule: 'Le 25 de chaque mois · 06:00', lastRun: '25 sept. · 91 avis', mode: 'auto' },
  { id: 'a2', label: 'Rapprochement à l’import du relevé', description: 'À chaque relevé bancaire importé, associe les virements aux échéances ouvertes (référence, montant, émetteur). Les cas douteux vous sont soumis.', enabled: true, schedule: 'À chaque import de relevé', lastRun: '14 oct. · 16 règlements', mode: 'auto' },
  { id: 'a3', label: 'Détection des retards', description: 'Signale toute échéance non soldée 5 jours après sa date d’exigibilité.', enabled: true, schedule: 'Chaque jour · 07:15', lastRun: "Aujourd'hui · 4 retards", mode: 'auto' },
  { id: 'a4', label: 'Préparation des relances', description: 'Prépare un brouillon de relance adapté au niveau de retard. Rien n’est envoyé sans votre validation.', enabled: true, schedule: 'Chaque jour · 07:20', lastRun: "Aujourd'hui · 4 brouillons", mode: 'validation' },
  { id: 'a5', label: 'Calcul des commissions', description: 'Applique les règles de chaque mandat aux sommes encaissées.', enabled: true, schedule: 'À chaque encaissement', lastRun: "Aujourd'hui · 09:42", mode: 'auto' },
  { id: 'a6', label: 'Préparation des reversements', description: 'Prépare les virements propriétaires à la date prévue par le mandat. Validation requise.', enabled: true, schedule: 'Le 10 et le 20 du mois', lastRun: '10 oct. · 6 virements', mode: 'validation' },
  { id: 'a7', label: 'Quittances automatiques', description: 'Génère la quittance dès qu’une échéance est intégralement réglée.', enabled: true, schedule: 'À chaque règlement complet', lastRun: "Aujourd'hui · 2 quittances", mode: 'auto' },
  { id: 'a8', label: 'Alertes assurance & documents', description: 'Surveille les attestations d’assurance et les pièces manquantes, relance 30 jours avant expiration.', enabled: true, schedule: 'Chaque lundi', lastRun: '13 oct. · 2 alertes', mode: 'auto' },
  { id: 'a9', label: 'Comptes-rendus de gestion', description: 'Produit les comptes-rendus trimestriels des propriétaires, prêts à relire et envoyer.', enabled: false, schedule: 'Le 5 du mois suivant le trimestre', lastRun: '5 oct. · 5 comptes-rendus', mode: 'validation' },
]

/** Copie locale des brouillons d'état des lieux : reprise après une interruption (réseau, appel, batterie). */
const EDL_KEY = 'locmate-edl-brouillons'
export const edlDrafts = {
  all(): Edl[] {
    try {
      return JSON.parse(localStorage.getItem(EDL_KEY) ?? '[]') as Edl[]
    } catch {
      return []
    }
  },
  put(e: Edl) {
    try {
      localStorage.setItem(EDL_KEY, JSON.stringify([e, ...edlDrafts.all().filter((x) => x.id !== e.id)].slice(0, 6)))
      return true
    } catch {
      // Stockage plein (photos lourdes) : le brouillon reste dans l'application, sans copie locale
      return false
    }
  },
  drop(id: string) {
    try {
      localStorage.setItem(EDL_KEY, JSON.stringify(edlDrafts.all().filter((x) => x.id !== id)))
    } catch {
      /* rien */
    }
  },
}

const freshBase = () => ({
  buildings: withBuildingInfo(structuredClone(seed.buildings) as Building[]),
  lots: withSheets(structuredClone(seed.lots) as Lot[], seed.leases as Lease[]),
  owners: structuredClone(seed.owners) as Owner[],
  mandates: structuredClone(seed.mandates) as Mandate[],
  tenants: structuredClone([...seed.tenants, OLD_TENANT]) as Tenant[],
  leases: structuredClone([...seed.leases, { ...OLD_LEASE, ownerId: seed.lots.find((l) => l.id === OLD_LEASE.lotId)?.ownerId ?? '' }]) as Lease[],
  echeances: structuredClone(seed.echeances) as Echeance[],
  expenses: structuredClone(seed.expenses) as Expense[],
  operations: structuredClone(seed.operations) as Operation[],
  documents: [{ id: 'doc-edl-cap4a', name: 'État des lieux d’entrée — Greco', kind: 'État des lieux', lotId: 'cap-4A', tenantId: 't7', ownerId: 'o9', leaseId: 'l7', date: '2024-12-01', size: '2,9 Mo', status: 'signe', edlId: 'edl-cap4a-entree' }, ...structuredClone(seed.documents)] as Doc[],
  obligations: structuredClone(obl.initialObligations) as Obligation[],
  // Brouillons repris depuis le téléphone (interruption, rechargement)
  edls: [...edlDrafts.all().filter((d) => d.status !== 'signe'), ...edl.initialEdls().map((e) => ({ ...e, ownerName: seed.owners.find((o) => o.id === e.ownerId)?.name ?? '' }))] as Edl[],
  events: structuredClone(seed.events) as HistoryEvent[],
  relances: structuredClone(seed.relances) as Relance[],
  reversements: structuredClone(seed.reversements) as Reversement[],
  automations: structuredClone(initialAutomations),
  tickets: structuredClone(extra.tickets) as Ticket[],
  providers: structuredClone(extra.providers) as Provider[],
  artisanLinks: [] as ArtisanLink[],
  notifications: structuredClone(extra.initialNotifs) as Notif[],
  messages: structuredClone(extra.messages) as Message[],
  bankFeed: [] as BankTx[],
  lastStatement: { date: '2026-10-14', file: 'releve_14-10-2026.xml', ops: 18, matched: 16 } as StatementImport,
  team: structuredClone(initialTeam) as Member[],
  meId: 'u1',
  agency: {
    logo: DEMO_AGENCY_LOGO,
    name: seed.AGENCY.name,
    legal: seed.AGENCY.legal,
    form: 'SARL',
    address: seed.AGENCY.address,
    phone: '+377 93 00 00 00',
    email: 'contact@maison-albane.mc',
    carte: seed.AGENCY.carte,
    rci: 'RCI 18 S 00000 (démo)',
    manager: 'Mme Camille Rinaldi',
    bank: 'Banque démo Monaco',
    mandantIban: 'MC58 0000 0000 0000 0000 0000 000',
    guarantee: 'Garantie financière · organisme démo',
    plan: 'automatiser',
  } as AgencyProfile,
  threads: structuredClone(th.threads) as Thread[],
  relanceRules: structuredClone(th.relanceRules) as RelanceRule[],
  reminderRules: structuredClone(rem.reminderRules) as ReminderRule[],
  corrections: structuredClone(seed.corrections) as Correction[],
  openingBalances: structuredClone(seed.openingBalances) as OpeningBalance[],
})

/**
 * Rien ne se fait à la même date pour tous : au reversement d'un propriétaire, sa facture d'honoraires se crée (ses honoraires
 * sont alors connus). Les relevés de gestion se font en bloc au début du mois suivant, pour les propriétaires déjà reversés.
 */
function reversementDocs(ownerId: string, ownerName: string, fees: number, date: string, number: string): Doc[] {
  return [
    { id: `hon-${seed.PERIOD}-${ownerId}`, name: `Facture d’honoraires ${number} — ${ownerName} · ${r2(fees).toLocaleString('fr-FR', { minimumFractionDigits: 2 })} € TTC`, kind: 'Facture', ownerId, date, size: '96 Ko', status: 'genere' },
  ]
}

/** Dépense saisie après la validation du relevé de son mois : elle passe au relevé suivant. */
const lateStatement = (s: { statementsGenerated: Record<string, string> }, ownerId: string, date: string) =>
  s.statementsGenerated[`${ownerId}-${date.slice(0, 7)}`] ? seed.addMonths(`${date.slice(0, 7)}-01`, 1).slice(0, 7) : undefined

const fresh = () => {
  const base = freshBase()
  const input = { lots: base.lots, echeances: base.echeances, expenses: base.expenses, mandates: base.mandates, leases: base.leases, reversements: base.reversements, corrections: base.corrections }
  const acc = seedAccounting({ echeances: base.echeances, tenants: base.tenants, expenses: base.expenses, owners: base.owners, reversements: base.reversements, input })
  base.reversements.forEach((r) => {
    if (r.status === 'en_cours') {
      Object.assign(r, { amountSent: ownerStatement(input, r.ownerId, seed.PERIOD).net, approvedAt: '2026-10-12', transmittedAt: '2026-10-13', feeInvoiceAt: '2026-10-13', orderId: 'OV-2026-10-13-1' })
      const o = base.owners.find((x) => x.id === r.ownerId)
      if (o) {
        const st = ownerStatement(input, r.ownerId, seed.PERIOD)
        base.documents.unshift(...reversementDocs(o.id, o.name, st.commission + st.fees, '2026-10-13', feeInvoiceNumber(seed.PERIOD, base.owners, o.id)))
      }
    }
  })
  const seededStatements: Record<string, string> = {}
  base.reversements.forEach((r) => {
    if (!['pret', 'en_cours', 'vire'].includes(r.status)) return
    seededStatements[`${r.ownerId}-${seed.PERIOD}`] = '2026-10-12'
    if (r.feeInvoiceAt) return
    r.feeInvoiceAt = '2026-10-12'
    const o = base.owners.find((x) => x.id === r.ownerId)
    const st = ownerStatement(input, r.ownerId, seed.PERIOD)
    if (o) base.documents.unshift(...reversementDocs(o.id, o.name, st.commission + st.fees, '2026-10-12', feeInvoiceNumber(seed.PERIOD, base.owners, o.id)))
  })
  const seededOrder = base.reversements.filter((r) => r.orderId === 'OV-2026-10-13-1')
  const orders: TransferOrder[] = seededOrder.length
    ? [{ id: 'OV-2026-10-13-1', number: 'OV-2026-10-13-1', date: '2026-10-13', period: seed.PERIOD, status: 'transmis' as const, transmittedAt: '2026-10-13', rows: seededOrder.map((r) => { const o = base.owners.find((x) => x.id === r.ownerId)!; return { ownerId: o.id, name: o.name, iban: o.iban, amount: r.amountSent ?? 0 } }), total: r2(seededOrder.reduce((a, r) => a + (r.amountSent ?? 0), 0)) }]
    : []
  // Appels de fonds de démonstration : une avance de l'agence à valider, une autre envoyée (réglée par le prochain relevé),
  // et un lot vacant sans fonds pour régler sa facture
  const fundCalls: FundCall[] = []
  const unpaid = acc.invoices.filter((i) => i.status === 'a_payer' && i.payer === 'proprietaire' && i.lotId)
  unpaid.slice(0, 2).forEach((inv, k) => {
    Object.assign(inv, { funds: 'agence', status: 'payee', paid: inv.ttc, history: [...inv.history, { date: inv.date, by: 'Camille Rinaldi', label: 'Réglée par l’agence (avance à rembourser par le propriétaire)' }] })
    const lot = base.lots.find((l) => l.id === inv.lotId)!
    fundCalls.push({ id: `af${k + 1}`, ref: `AF-2026-10-00${k + 1}`, ownerId: lot.ownerId, lotId: lot.id, invoiceId: inv.id, amount: inv.ttc, reason: 'avance_agence', label: `${inv.category} · ${inv.supplier}`, status: k === 0 ? 'envoye' : 'a_valider', createdAt: inv.date, sentAt: k === 0 ? '2026-10-08' : undefined })
  })
  const cap7 = base.lots.find((l) => l.id === 'cap-7B')
  if (cap7) {
    const inv7: SupplierInvoice = { id: 'fa-cap7b-peinture', supplier: 'Peinture Riviera Démo', number: 'F-2026-0477', date: '2026-10-09', due: '2026-10-30', ht: 533.33, vat: 106.67, ttc: 640, category: 'Peinture et remise en état', lotId: 'cap-7B', ownerId: cap7.ownerId, payer: 'proprietaire', funds: 'mandant', status: 'a_payer', paid: 0, file: 'facture_peinture_riviera_demo_F2026-0477.pdf', source: 'import', createdAt: '2026-10-09', history: [{ date: '2026-10-09', by: 'Camille Rinaldi', label: 'Facture importée · remise en état avant remise en location' }] }
    acc.invoices.push(inv7)
    fundCalls.push({ id: 'af3', ref: 'AF-2026-10-003', ownerId: cap7.ownerId, lotId: 'cap-7B', invoiceId: inv7.id, amount: 640, reason: 'fonds_insuffisants', label: 'Peinture et remise en état · Peinture Riviera Démo', status: 'a_valider', createdAt: '2026-10-09' })
  }
  // Reprise : le solde du relevé du 13 octobre est celui que la comptabilité justifie (écart nul au départ)
  const j = justify({ input, owners: base.owners, leases: base.leases, echeances: base.echeances, reversements: base.reversements, invoices: acc.invoices, lines: acc.lines, statements: acc.statements })
  const oct = acc.statements[1]
  const sumOct = acc.lines.reduce((a, l) => a + l.amount, 0)
  oct.closing = j.expected
  oct.opening = Math.round((j.expected - sumOct) * 100) / 100
  acc.statements[0].closing = oct.opening
  acc.statements[0].opening = Math.round((oct.opening - 126_480) * 100) / 100
  return {
    ...base,
    // Démo : le relevé du 1er au 13 octobre est arrivé mais pas encore importé. L'agence l'importe depuis l'accueil
    // des Finances ; LocMate le lit, rapproche, et « Ce qui demande votre attention » en découle.
    lastStatement: { date: acc.statements[0].periodEnd, file: acc.statements[0].file, ops: acc.statements[0].lines, matched: acc.statements[0].lines } as StatementImport,
    pendingStatement: { statement: oct, lines: acc.lines } as { statement: BankStatement; lines: BankLine[] } | null,
    bankAccounts: structuredClone(acc_.bankAccounts) as BankAccount[],
    bankStatements: [acc.statements[0]],
    statementFrequency: 'hebdomadaire' as import('../lib/statements').StatementFrequency,
    messageTemplates: structuredClone(DEFAULT_TEMPLATES) as import('../lib/templates').MessageTemplate[],
    bankLines: [] as BankLine[],
    invoices: acc.invoices,
    fundCalls,
    matchRules: [] as MatchRule[],
    reviewValidations: [] as ReviewValidation[],
    closures: [] as Closure[],
    carriedSeen: [] as string[],
    // Démo (15 octobre) : avis le 20, donc la semaine d'alerte des révisions de loyer est en cours
    monthCalendar: { ...DEFAULT_CALENDAR, avisDay: 20 } as MonthCalendar,
    calendarDone: {} as Record<string, { at: string; by: string }>,
    feeTransfers: [] as FeeTransfer[],
    transferOrders: orders,
    statementsGenerated: seededStatements,
    statementAttachments: {} as Record<string, string[]>,
    quittancesDone: {} as Record<string, string>,
    accountants: [{ token: 'cab-demo-7f3k', cabinet: 'Cabinet Comptable Démo Monaco', name: 'Sophie Marchetti', email: 'contact@cabinet-demo.mc', software: 'acd', createdAt: '2026-09-01', createdBy: 'Camille Rinaldi', status: 'actif', lastAccess: '2026-10-05', downloads: [{ date: '2026-10-05', label: 'Pack septembre 2026 (ACD)' }] }] as AccountantAccess[],
    accountantQuestions: [{ id: 'aq1', text: 'Pouvez-vous me transmettre la facture du diagnostic humidité (Expertise Bâtiment Démo) ? Elle n’apparaît pas dans les pièces.', ref: 'Expertise Bâtiment Démo', date: '2026-10-06', by: 'Sophie Marchetti', status: 'ouverte' }] as AccountantQuestion[],
    vatReturns: [] as VatReturn[],
  }
}


export interface StatementImport {
  date: string
  file: string
  ops: number
  matched: number
}

export interface BankTx {
  id: string
  time: string
  label: string
  amount: number
  tenantId: string
  lotId: string
  status: 'matched' | 'manual'
}

/** Fiche minimale d'un nouveau bien : le reste se complète dans la fiche. */
export interface NewPropertyInput {
  sector: Sector
  kind: SheetKind
  address: string
  quartier: Quartier
  buildingId?: string
  buildingName: string
  built?: number
  number?: string
  floor?: number
  ownerId?: string
  status?: Lot['status']
  rooms?: number
  surface?: number
  /** Informations supplémentaires lues dans un bail importé. */
  sheet?: Partial<PropertySheet>
  rent?: number
  charges?: number
}

export interface LeaseDraft {
  lotId: string
  regime: Regime
  tenant: Omit<Tenant, 'id' | 'lotId' | 'hue' | 'insuranceExpiry'>
  start: string
  months: number
  rent: number
  charges: number
  deposit: number
  paymentDay: number
  indexation: 'aucune' | 'annuelle'
  /** Parcours « Nouveau bail » : règles complètes, statut initial, bail différé ou de remplacement. */
  terms?: LeaseTerms
  status?: Lease['status']
  /** Contrat généré depuis le modèle versionné (secteur libre). */
  contract?: LeaseContractRecord
  /** Renouvellement : le locataire existe déjà, il n'est pas recréé. */
  existingTenantId?: string
  /** Adresse actuelle du preneur (« Demeurant »). */
  tenantAddress?: string
}

type Data = ReturnType<typeof fresh>

export type Feature = 'tva' | 'immeuble'
export interface Task {
  id: string
  title: string
  kind: 'prospect' | 'incident' | 'bail' | 'impaye' | 'mandat' | 'autre'
  assigneeId: string
  due: string
  done: boolean
  link?: string
  source: 'workflow' | 'manuel'
  description?: string
  priority?: 'haute' | 'normale'
  /** « En cours » quand quelqu'un s'en occupe ; « Terminé » = done. */
  started?: boolean
}
export interface AssignmentLog {
  id: string
  date: string
  label: string
  by: string
}
export type InboxStatus = 'a_traiter' | 'pris' | 'termine'
export interface Workflow {
  id: string
  label: string
  description: string
  enabled: boolean
  /** Gestion (espace Équipe) ou développement commercial (Growth). */
  area: 'gestion' | 'growth'
}
export interface AutomationEvent {
  id: string
  date: string
  label: string
  channel: 'Dans LocMate' | 'Simulation (aucun envoi externe)'
}
/** Incident ou document des parties communes : rattaché à l'immeuble, jamais à un logement. */
export interface CommonItem {
  id: string
  buildingId: string
  kind: 'incident' | 'document'
  area: 'Hall et circulations' | 'Ascenseur' | 'Toiture et façade' | 'Sous-sol et parkings' | 'Syndic et assemblées'
  title: string
  date: string
  status?: 'ouvert' | 'en_cours' | 'termine'
  note?: string
}
export interface VatLogEntry {
  id: string
  date: string
  actor: string
  lotId: string
  label: string
  reason: string
}

interface State extends Data {
  /** Fonctions en essai, désactivables dans Paramètres sans toucher au code. */
  features: Record<Feature, boolean>
  setFeature: (f: Feature, on: boolean) => void
  vatLog: VatLogEntry[]
  setVat: (lotId: string, cfg: VatConfig, reason: string, label: string) => void
  prospects: Prospect[]
  addProspect: (p: Omit<Prospect, 'id' | 'createdAt' | 'interactions' | 'documents'>) => string
  updateProspect: (id: string, patch: Partial<Prospect>, log?: Omit<Interaction, 'date' | 'by'>) => void
  convertProspect: (id: string, data: { name: string; email: string; phone: string; address: string; kind: 'personne' | 'societe'; rate: number; units: string[]; rent: number; lot?: { type: string; surface?: number; rooms?: number; floor?: number; charges?: number }; newBuilding?: { name: string; address: string; quartier: Quartier; floors: number } }) => { ownerId: string; lots: string[]; existing: boolean; buildingId?: string }
  updateTask: (id: string, patch: Partial<Task>) => void
  lotManager: Record<string, string>
  setLotManager: (lotId: string, memberId: string) => void
  buildingBackup: Record<string, string>
  setBuildingBackup: (buildingId: string, memberId: string) => void
  absences: Absence[]
  addAbsence: (a: Omit<Absence, 'id'>) => void
  removeAbsence: (id: string) => void
  assignmentLog: AssignmentLog[]
  transferPortfolio: (fromId: string, toId: string, opts: { tasks: boolean; incidents: boolean }) => { buildings: number; lots: number; tasks: number; incidents: number }
  assignTicket: (ticketId: string, memberId: string) => void
  inbox: Record<string, { status: InboxStatus; assigneeId?: string }>
  setInbox: (key: string, patch: { status?: InboxStatus; assigneeId?: string }) => void
  proposalAlertDays: number
  setProposalAlertDays: (n: number) => void
  addDeal: (prospectId: string, d: Omit<GrowthDoc, 'id'>) => string
  updateDeal: (prospectId: string, dealId: string, patch: Partial<GrowthDoc>) => void
  visits: Visit[]
  saveVisit: (v: Visit) => void
  submitLead: (f: { name: string; email?: string; phone?: string; quartier: Quartier; propertyType: string; surface?: number; rent?: number; message?: string; origin: Origin; simulation?: Simulation }) => string
  growthGoal: { mandats: number; lots: number }
  setGrowthGoal: (g: { mandats: number; lots: number }) => void
  tasks: Task[]
  /** Planning : rendez-vous saisis par l'agence. Le reste du planning est calculé (interventions, tâches, échéances). */
  appointments: Appointment[]
  addAppointment: (a: Omit<Appointment, 'id' | 'status' | 'log'>, notify?: boolean) => string
  updateAppointment: (id: string, patch: Partial<Appointment>, log?: string) => void
  /** Le locataire confirme sa présence, ou demande un autre moment, depuis son application. */
  tenantAnswerAppointment: (id: string, ok: boolean) => void
  /** Le locataire n'est plus disponible pour l'intervention prévue : l'agence est prévenue, il redonne ses disponibilités. */
  tenantReschedule: (ticketId: string) => void
  /** Le locataire accepte (ou refuse) le créneau proposé par l'artisan : l'agence est prévenue. */
  tenantAnswerSlot: (ticketId: string, ok: boolean) => void
  addTask: (t: Omit<Task, 'id' | 'done'>) => void
  toggleTask: (id: string) => void
  workflows: Workflow[]
  toggleWorkflow: (id: string) => void
  buildingManager: Record<string, string>
  setBuildingManager: (buildingId: string, memberId: string) => void
  automationLog: AutomationEvent[]
  logAutomation: (label: string, channel?: AutomationEvent['channel']) => void
  commonItems: CommonItem[]
  addCommonItem: (c: Omit<CommonItem, 'id'>) => void
  loggedIn: boolean
  login: () => void
  logout: () => void
  authView: 'landing' | 'login' | 'signup'
  setAuthView: (v: 'landing' | 'login' | 'signup') => void
  /** Choix fait sur la page d'accueil (offre + nombre de lots du simulateur), repris dans la souscription et l'onboarding. */
  offer: { plan: PlanId; lots: number }
  setOffer: (o: Partial<{ plan: PlanId; lots: number }>) => void
  onboarded: boolean
  /** Reprise des données faite (sinon, l'écran de reprise s'ouvre après la connexion). */
  migrated: boolean
  /** Incidents terminés retirés du téléphone (toujours visibles au bureau et dans l'historique du bien). */
  archivedTickets: string[]
  archiveTicket: (id: string, archived: boolean) => void
  completeMigration: () => void
  completeOnboarding: (a: Partial<AgencyProfile>, invites: { name: string; email: string; role: Role }[]) => void
  startSignup: (a: Partial<AgencyProfile>, me: { name: string; email: string }) => void
  switchUser: (id: string) => void
  /** Démonstration uniquement : change l'offre de l'agence (réservé à un administrateur). */
  setPlan: (p: PlanId) => void
  inviteMember: (m: { name: string; email: string; role: Role }) => void
  setMemberRole: (id: string, role: Role) => void
  removeMember: (id: string) => void
  importStatement: () => { ops: number; matched: number; duplicates: number; manual: number }
  // ── Finances et comptabilité : une seule source de vérité ──
  bankAccounts: BankAccount[]
  bankStatements: BankStatement[]
  /** Fréquence à laquelle l'agence importe ses relevés (réglage) : prévoit le prochain import. */
  statementFrequency: import('../lib/statements').StatementFrequency
  setStatementFrequency: (f: import('../lib/statements').StatementFrequency) => void
  /** Modèles de messages de l'agence (variables remplies à l'envoi). */
  messageTemplates: import('../lib/templates').MessageTemplate[]
  setTemplate: (id: import('../lib/templates').TemplateId, text: string) => void
  resetTemplate: (id: import('../lib/templates').TemplateId) => void
  /** Texte d'un modèle rempli pour un destinataire. */
  fillTemplate: (id: import('../lib/templates').TemplateId, vars: Record<string, string>) => string
  bankLines: BankLine[]
  /** Démo : relevé arrivé, pas encore importé (importé depuis l'accueil des Finances). */
  pendingStatement: { statement: BankStatement; lines: BankLine[] } | null
  importPendingStatement: () => { identified: number; toCheck: number; unidentified: number; duplicates: number; confirmed: number; /** Relevé enregistré : son aperçu ligne par ligne reste consultable après l'import. */ statementId: string; /** Solde final lu sur le relevé. */ closing: number; /** Solde final du relevé − solde calculé par LocMate (dernier solde connu + opérations nouvelles). 0 : le relevé est lu en entier. */ balanceGap: number } | null
  invoices: SupplierInvoice[]
  matchRules: MatchRule[]
  reviewValidations: ReviewValidation[]
  closures: Closure[]
  /** Loyers d'un mois précédent reçus ce mois-ci, déjà pris en compte par l'agence (alerte de l'onglet Loyers). */
  carriedSeen: string[]
  seeCarried: (keys: string[]) => void
  /** Calendrier du mois de l'agence (avis, reversements, rapprochements), réglé à l'installation et dans les paramètres. */
  monthCalendar: MonthCalendar
  setMonthCalendar: (patch: Partial<MonthCalendar>) => void
  /** Étapes du calendrier marquées faites à la main (avis envoyés, rapprochement bancaire) : clé « kind-période ». */
  calendarDone: Record<string, { at: string; by: string }>
  markCalendarDone: (key: string) => void
  /** Lit un relevé déposé (lecture simulée dans la maquette) et prépare l'aperçu, sans rien enregistrer. */
  previewStatement: (accountId: string, format: StatementFormat, file: string) => StatementPreview
  /** Enregistre le relevé confirmé et lance le rapprochement. */
  commitStatement: (p: StatementPreview) => { identified: number; toCheck: number; unidentified: number; duplicates: number; confirmed: number; /** Relevé enregistré : son aperçu ligne par ligne reste consultable après l'import. */ statementId: string; /** Solde final lu sur le relevé. */ closing: number; /** Solde final du relevé − solde calculé par LocMate (dernier solde connu + opérations nouvelles). 0 : le relevé est lu en entier. */ balanceGap: number }
  /** Associe (ou dissocie) une ligne bancaire ; la correction est tracée, l'effet précédent annulé. */
  /** `reason` : motif, obligatoire pour corriger une ligne déjà rapprochée (lib/corrections.ts). */
  resolveLine: (lineId: string, match: Match | null, opts?: { remember?: string; reason?: string }) => void
  deleteRule: (id: string) => void
  /** Facture fournisseur : un événement unique qui alimente le bien, la dette, le compte propriétaire et les écritures. */
  fundCalls: FundCall[]
  /** Valide et envoie les appels de fonds préparés (PDF et notification au propriétaire). */
  sendFundCalls: (ids: string[], template?: string) => void
  cancelFundCall: (id: string) => void
  addInvoice: (i: Omit<SupplierInvoice, 'id' | 'createdAt' | 'history' | 'paid' | 'status' | 'expenseId'> & { status?: SupplierInvoice['status']; callAmount?: number }) => string
  updateInvoice: (id: string, patch: Partial<SupplierInvoice>, log?: string) => void
  approveReversements: (ownerIds: string[]) => void
  /** L'agence a saisi le virement dans sa banque : en attente de confirmation par le prochain relevé. */
  /*
   * RÈGLE (produit réel) — virements aux propriétaires : on génère d'abord le document « Ordre de virements » (reversements
   * approuvés par la validation du relevé, pas encore dans un ordre), l'agence le fait signer et le remet à la banque, PUIS elle
   * clique sur « Transmis à la banque » pour cet ordre. Plusieurs ordres peuvent attendre leur transmission, chacun avec son
   * bouton : aucun propriétaire n'est bloqué par un autre. Un ordre non transmis peut être annulé.
   * Chaque virement transmis est confirmé par le relevé bancaire suivant.
   */
  generateTransferOrder: (ownerIds: string[]) => string | undefined
  transmitTransferOrder: (orderId: string) => void
  cancelTransferOrder: (orderId: string) => void
  /** Génère puis transmet en une fois (application mobile de l'agence). */
  transmitReversements: (ownerIds: string[]) => string | undefined
  transferOrders: TransferOrder[]
  /** Relevés de gestion générés (clé « propriétaire-période » → date) : l'agence a vérifié, joint ses factures puis cliqué sur Générer. */
  statementsGenerated: Record<string, string>
  /** Documents (factures) joints à un relevé de gestion, par clé « propriétaire-période ». */
  statementAttachments: Record<string, string[]>
  /** Quittances déjà téléchargées (échéance → date) : celles qui restent sont « prêtes à envoyer ». */
  quittancesDone: Record<string, string>
  generateStatements: (ownerIds: string[], period: string) => void
  attachToStatement: (key: string, docId: string) => void
  detachFromStatement: (key: string, docId: string) => void
  markQuittancesDone: (ids: string[]) => void
  validateCheck: (key: string, period: string, note?: string) => void
  /** Barème de l'agence (honoraires de location, forfaits, travaux, commissions) : une seule source pour revenus et TVA. */
  agencyScale: { locationRate: number; tenantShare: number; forfait: number; worksRate: number; worksThreshold: number; negotiatorRate: number; technicalRate: number }
  setAgencyScale: (patch: Partial<State['agencyScale']>) => void
  /** Paramètres du modèle de bail (secteur libre), modifiables sans redéploiement. */
  contractParams: ContractParams
  setContractParams: (patch: Partial<ContractParams>) => void
  updateAgency: (patch: Partial<AgencyProfile>) => void
  /** Tâches de bail traitées (échéance, indexation, avis d'échéance, assurance) : clé → qui, quand, décision. */
  leaseTasksDone: Record<string, { at: string; by: string; note?: string }>
  markLeaseTask: (key: string, note?: string) => void
  /** Délai d'envoi des avis d'échéance avant chaque période. */
  avisLeadDays: number
  setAvisLeadDays: (n: number) => void
  /** Envoi des avis d'échéance au locataire via l'app (messagerie), puis tâche traitée. */
  sendAvis: (items: { key: string; tenantId: string; lotId: string; text: string; amount: number; file?: string }[]) => void
  /** Indexation validée : nouveau loyer, historique du bail, courrier au locataire via l'app. */
  applyIndexation: (p: { key: string; leaseId: string; date: string; oldRent: number; newRent: number; refValue: number; indexValue: number; letter: string; oldDeposit?: number; newDeposit?: number }) => void
  /** Avis du mois (proposition C) : révisions validées dans le panneau des avis, annulables tant que les avis ne sont pas partis. */
  revisionsValidated: Record<string, { leaseId: string; date: string; oldRent: number; newRent: number; applied: number; refValue: number; indexValue: number; byHand: boolean; at: string; before: { lease: Lease; lotRent: number } }>
  /** Révision vérifiée puis validée : le nouveau loyer (et le dépôt) s'appliquent au bail, sans courrier : elle figure sur l'avis d'échéance. */
  validateRevision: (p: { key: string; leaseId: string; date: string; oldRent: number; newRent: number; applied: number; refValue: number; indexValue: number; byHand: boolean; oldDeposit?: number; newDeposit?: number }) => void
  cancelRevision: (key: string) => void
  /** Avis d'échéance téléchargés (clé de tâche → date). */
  avisDownloaded: Record<string, string>
  markAvisDownloaded: (keys: string[]) => void
  /** Tous les avis du mois téléchargés : tâches traitées, complément de dépôt appelé avec l'avis. */
  finishAvis: (items: { key: string; lotId: string }[]) => void
  accountants: AccountantAccess[]
  accountantQuestions: AccountantQuestion[]
  inviteAccountant: (a: { cabinet: string; name: string; email: string; software: string }) => string
  revokeAccountant: (token: string) => void
  accountantSeen: (token: string, download?: string) => void
  askAgency: (q: { text: string; ref?: string; by: string }) => void
  answerAccountant: (id: string, answer: string) => void
  feeTransfers: FeeTransfer[]
  /** L'agence a saisi dans sa banque le virement de ses honoraires (compte mandant → compte agence). */
  transmitFees: (period: string, amount: number) => void
  vatReturns: VatReturn[]
  validateVat: (r: Omit<VatReturn, 'status' | 'validatedAt' | 'by'>) => void
  declareVat: (period: string) => void
  addExpense: (e: Omit<Expense, 'id'>) => void
  liveStep: number
  receiveNext: () => BankTx | null
  updateTicket: (id: string, patch: Partial<Ticket>, log?: string) => void
  addTicket: (t: Ticket) => void
  /** Change l'étape d'un incident, journalise et prévient les bonnes personnes. */
  setTicketStage: (id: string, stage: TicketStage, patch?: Partial<Ticket>, log?: string) => void
  addProvider: (p: Omit<Provider, 'id'>) => string
  updateProvider: (id: string, patch: Partial<Provider>) => void
  /** Portail artisan : lien sécurisé sans compte, rattaché à un incident et à un prestataire. */
  createArtisanLink: (ticketId: string, providerId: string, share: ArtisanLink['share']) => string
  revokeArtisanLink: (token: string) => void
  artisanOpen: (token: string) => void
  artisanQuote: (token: string, q: { amount: number; delay: string; file: string; notes?: string; lines?: Quote['lines'] }) => void
  /** Fil d'échanges de l'incident : chacun ne voit que ce qui lui est adressé. */
  postIncidentMessage: (ticketId: string, from: Party, to: Party | 'tous', text: string) => void
  setTenantSlots: (ticketId: string, slots: { date: string; part: DayPart }[]) => void
  /** Envoie l'incident à un artisan : lien sécurisé, message, étape « devis », locataire prévenu. */
  sendToArtisan: (ticketId: string, providerId: string, share: ArtisanLink['share'], message?: string) => string
  /** Déclare l'incident à l'assurance : dossier sinistre et lien sécurisé pour l'assureur. */
  declareInsurance: (ticketId: string, insurerId: string, holder: InsuranceClaim['holder'], policy?: string) => string
  /** L'assurance gère la résolution : l'agence passe en simple suivi. */
  followByInsurer: (ticketId: string, f: { holder: InsuranceClaim['holder']; insurer?: string; claimNumber?: string; message?: string }) => void
  /** Le locataire indique depuis son application que le problème est résolu : l'incident se clôture. */
  tenantResolvedFollow: (ticketId: string, note?: string) => void
  /** Clôture manuelle par l'agence, avec les justificatifs (ou ajout de justificatifs après une clôture par le locataire). */
  closeFollow: (ticketId: string, c: { summary?: string; claimNumber?: string; docs: NonNullable<InsurerFollow['docs']>; expense?: { amount: number; payer: 'proprietaire' | 'recuperable' | 'agence'; supplier: string } }) => void
  /** Mise à jour du dossier sinistre (par l'agence ou par l'assureur depuis son portail). */
  updateClaim: (ticketId: string, patch: Partial<InsuranceClaim>, log: string, by: 'agence' | 'assurance') => void
  /** L'agence fixe elle-même le rendez-vous, parmi les disponibilités du locataire. */
  bookSlot: (ticketId: string, providerId: string, date: string, time: string, instructions?: string) => void
  artisanSlot: (token: string, p: { date: string; time: string; note?: string }) => void
  artisanDone: (token: string, r: { note?: string; photos: number; invoice?: { amount: number; file: string } }) => void
  /** L'agence confirme le créneau proposé : l'intervention est programmée et les bonnes personnes prévenues. */
  answerSlot: (ticketId: string, ok: boolean) => void
  notify: (n: Omit<Notif, 'id' | 'at' | 'read'>) => void
  readNotif: (id: string) => void
  readAllNotifs: (role: Notif['role'], to?: string) => void
  /** Démonstration : dernière notification à afficher sur l'écran verrouillé. */
  lockNotif: Notif | null
  setLockNotif: (n: Notif | null) => void
  /** Crée le bien depuis une visite terminée (immeuble existant ou nouveau, propriétaire sans doublon). */
  createPropertyFromVisit: (v: Visit, owner: { name: string; email?: string; phone?: string }) => { lotId: string; buildingId: string; ownerId: string }
  readMessage: (id: string) => void
  postMessage: (personId: string, kind: 'locataire' | 'proprietaire', msg: Omit<ThreadMsg, 'id'>) => void
  readThread: (id: string) => void
  toggleRule: (level: number, patch: Partial<RelanceRule>) => void
  setReminderRule: (id: string, patch: Partial<ReminderRule>) => void
  archiveMessage: (id: string) => void
  done: string[]
  markDone: (id: string) => void
  toasts: Toast[]
  cmdOpen: boolean
  tenantDrawer: string | null
  theme: 'light' | 'dark'
  sidebarCollapsed: boolean
  toast: (t: Omit<Toast, 'id'>) => void
  dismissToast: (id: number) => void
  setCmdOpen: (v: boolean) => void
  openTenant: (id: string | null) => void
  toggleTheme: () => void
  toggleSidebar: () => void
  recordPayment: (echeanceId: string, p: Payment) => void
  sendRelance: (r: Omit<Relance, 'id'> & { text?: string }) => void
  /** Applique les règles de relance de l'agence : envoie seules les étapes en mode automatique arrivées à échéance. */
  runAutoRelances: () => number
  createLease: (d: LeaseDraft) => string
  /** Parcours « Nouveau propriétaire » sans quitter la création du bien. */
  addOwner: (o: { name: string; kind: 'personne' | 'societe'; email?: string; phone?: string; address?: string; rate?: number }) => string
  /** Parcours « Nouveau bien » : fiche minimale (secteur, type, immeuble, adresse), complétée ensuite dans la fiche. */
  createProperty: (d: NewPropertyInput) => string
  /** Configuration de la fiche par secteur (champs obligatoires, facultatifs, masqués ; modèle de bail ; règles à définir). */
  sectorConfig: SectorConfig
  setSectorConfig: (c: SectorConfig) => void
  resetSectorConfig: () => void
  /**
   * Toute modification de la fiche du bien passe ici (sauvegarde immédiate) : champs de la fiche, champs du lot, immeuble.
   * Les modifications importantes (secteur, propriétaire, loyer de référence) sont historisées.
   */
  editProperty: (lotId: string, p: { sheet?: Partial<PropertySheet>; lot?: Partial<Pick<Lot, 'number' | 'floor' | 'surface' | 'rooms' | 'status' | 'view' | 'ownerId' | 'regime'>>; building?: Partial<Pick<Building, 'name' | 'syndic'>>; info?: Partial<BuildingInfo> }) => void
  /** Duplication d'une fiche pour un lot voisin du même immeuble : seul ce qui diffère est à modifier. */
  duplicateProperty: (lotId: string, p: { number: string; floor: number; lotCopro?: string }) => string
  /** Modification sensible d'un bail : motif obligatoire, ancienne et nouvelle valeur au journal, version incrémentée. */
  updateLeaseTerms: (leaseId: string, patch: Partial<LeaseTerms>, audit: { action: string; field?: string; before?: string; after?: string; reason?: string }) => boolean
  validateLease: (leaseId: string) => void
  signLease: (leaseId: string) => void
  setReversementStatus: (ownerIds: string[], status: Reversement['status']) => void
  updateLot: (id: string, patch: Partial<Lot>) => void
  updateOwner: (id: string, patch: Partial<Owner>) => void
  /** Coordonnées du locataire modifiées depuis sa fiche. */
  updateTenant: (id: string, patch: Partial<Tenant>) => void
  addLot: (l: Omit<Lot, 'id' | 'seed'>) => string
  addBuilding: (b: Omit<Building, 'id' | 'hue'>) => string
  updateLease: (id: string, patch: Partial<Lease>) => void
  closedPeriods: string[]
  closePeriod: (p: string, entries?: number) => void
  /** Démonstration uniquement : rouvre une période clôturée pour rejouer le parcours. */
  reopenPeriod: (p: string) => void
  /** Règlement hors rythme du bail : garder l'avis (relancer le solde) ou accepter le paiement au mois pour cet avis. */
  setArrangement: (echeanceId: string, kind: 'garder' | 'mensuel_accepte', note?: string) => void
  /** Exercices clôturés : écritures verrouillées, à-nouveaux repris sur l'exercice suivant. */
  closedYears: string[]
  closeYear: (year: string) => void
  /** Dépôts de garantie : décomptes de restitution (fin de bail). */
  depositSettlements: DepositSettlement[]
  saveDepositSettlement: (d: DepositSettlement) => void
  /** Décompte envoyé au locataire (application) et au propriétaire ; document archivé dans le bien. */
  sendDepositSettlement: (id: string) => void
  /** Restitution faite par l'agence dans sa banque (LocMate n'exécute rien) : confirmée ensuite par le relevé. */
  markDepositRefunded: (id: string, date: string) => void
  addLease: (l: Omit<Lease, 'id' | 'ref'>) => string
  newLotId: string | null
  addTenant: (t: Omit<Tenant, 'id' | 'hue'>) => string
  updateOperation: (id: string, patch: Partial<Operation>) => void
  toggleStep: (opId: string, idx: number) => void
  updateMandate: (id: string, patch: Partial<Mandate>) => void
  toggleAutomation: (id: string) => void
  addEvent: (e: Omit<HistoryEvent, 'id'>) => void
  addDocument: (d: Omit<Doc, 'id'>) => void
  // ── Fin de location et obligations légales (secteurs protégés) ──
  obligations: Obligation[]
  /** Départ du locataire : bail terminé, logement vacant (à louer), obligations créées selon le régime. */
  recordDeparture: (lotId: string, date: string) => { created: number }
  completeObligation: (id: string, d: { date: string; ref?: string }) => void
  /** Avant tout contrat en loi n° 1.235 ou n° 887 : l'insertion au Journal de Monaco doit être validée. */
  confirmInsertion: (lotId: string, d: { date: string; ref?: string }) => void
  // ── États des lieux (téléphone) ──
  edls: Edl[]
  /** Brouillon enregistré à chaque saisie (et copié sur le téléphone pour la reprise). */
  saveEdl: (e: Edl) => void
  /** Signature : verrouille, archive le document dans la fiche du bien, au bail et au locataire. */
  signEdl: (id: string, signatures: Edl['signatures']) => void
  /** Anomalies retenues par l'agent → incidents (aucun incident créé sans sa validation). */
  edlIncidents: (id: string, picks: { roomId: string; itemId: string }[]) => number
  discardEdl: (id: string) => void
  /** Constat sur place enregistré dans l'incident existant. */
  recordInspection: (ticketId: string, i: import('../data/extra').Inspection) => void
  addCorrection: (c: Omit<Correction, 'id' | 'date' | 'author'>) => void
  /**
   * Corriger une opération passée (règles : lib/corrections.ts). Chaque action exige un motif et renvoie l'id de la
   * correction, ou null si elle est refusée. Mois validé : rien n'est modifié dans ce mois, la correction passe au suivant.
   */
  reassignRent: (lineId: string, echeanceId: string, reason: string) => string | null
  correctExpense: (expenseId: string, change: { amount: number } | { cancel: true }, reason: string) => string | null
  addLotEntry: (e: { lotId: string; kind: 'frais' | 'locataire'; label: string; amount: number; reason: string }) => string | null
  refundExcess: (echeanceId: string, reason: string) => void
  cancelTransfer: (ownerId: string, reason: string) => void
  reverseCorrection: (id: string, reason: string) => void
  checkOpening: (id: string) => void
  resetDemo: () => void
}

/**
 * Facture commune à l'immeuble : une dépense sur le compte de chaque lot (sa part), et un appel de fonds préparé
 * pour chaque lot dont le solde ne couvre pas sa part (jamais envoyé sans validation).
 */
function addSplitInvoice(get: () => State, set: (fn: (s: State) => Partial<State>) => void, i: Omit<SupplierInvoice, 'id' | 'createdAt' | 'history' | 'paid' | 'status' | 'expenseId'> & { status?: SupplierInvoice['status']; split: InvoiceSplit }, id: string, by: string) {
  const parts = i.split.parts.map((p) => ({ ...p, expenseId: `x${++uid}` }))
  set((s) => ({
    expenses: [...s.expenses, ...parts.map((p) => ({ id: p.expenseId!, lotId: p.lotId, ownerId: p.ownerId, label: `${i.category} · ${i.supplier} (quote-part)`, supplier: i.supplier, amount: p.amount, date: i.date, nature: i.payer, offAccount: i.funds === 'proprietaire' || undefined, statementPeriod: lateStatement(s, p.ownerId, i.date) }))],
    invoices: [{ ...i, lotId: undefined, ownerId: undefined, split: { ...i.split, parts }, id, status: i.status ?? 'a_payer', paid: i.status === 'payee' ? i.ttc : 0, createdAt: seed.TODAY, history: [{ date: seed.TODAY, by, label: `Facture commune répartie sur ${parts.length} lots (${i.split.method === 'tantiemes' ? 'tantièmes' : i.split.method === 'surface' ? 'surface' : 'parts égales'})` }] }, ...s.invoices],
  }))
  if (i.payer !== 'agence' && i.funds !== 'proprietaire') {
    const now = get()
    const input = { lots: now.lots, echeances: now.echeances, expenses: now.expenses, mandates: now.mandates, leases: now.leases, reversements: now.reversements, corrections: now.corrections }
    let n = now.fundCalls.length
    const calls = parts.flatMap((p) => {
      const lot = now.lots.find((l) => l.id === p.lotId)
      if (!lot) return []
      const available = Math.max(0, lotStatement(input, lot, seed.PERIOD).net + p.amount)
      const amount = i.funds === 'agence' ? p.amount : Math.round((p.amount - available) * 100) / 100
      return amount > 0.009 ? [{ id: `af${++uid}`, ref: `AF-${seed.PERIOD}-${String(++n).padStart(3, '0')}`, ownerId: p.ownerId, lotId: p.lotId, invoiceId: id, amount, reason: (i.funds === 'agence' ? 'avance_agence' : 'fonds_insuffisants') as FundCall['reason'], label: `${i.category} · ${i.supplier} (quote-part)`, status: 'a_valider' as const, createdAt: seed.TODAY }] : []
    })
    if (calls.length) set((s) => ({ fundCalls: [...s.fundCalls, ...calls] }))
  }
  return id
}

let toastId = 0
let uid = 1000
const demoFiles = new Map<string, ReturnType<typeof demoStatement>>()

export interface StatementPreview {
  accountId: string
  format: StatementFormat
  file: string
  periodStart: string
  periodEnd: string
  opening: number
  closing: number
  lines: { date: string; label: string; amount: number; fingerprint: string; duplicate: boolean; proposal?: ReturnType<typeof propose> }[]
  overlapWith?: string
  gapAfter?: string
  balanceOk: boolean
  alreadyImported: boolean
}
const describe = (m: Match) => {
  const st = useStore.getState()
  if (m.tenantId) {
    const t = st.tenants.find((x) => x.id === m.tenantId)
    return t ? ` · ${t.firstName} ${t.lastName}` : ''
  }
  if (m.ownerId) return ` · ${st.owners.find((o) => o.id === m.ownerId)?.name ?? ''}`
  if (m.invoiceId) {
    const i = st.invoices.find((x) => x.id === m.invoiceId)
    return i ? ` · ${i.supplier} ${i.number}` : ''
  }
  return ''
}
/** Effets métier d'une ligne bancaire validée : une seule saisie, tout se met à jour. */
function applyMatch(lineId: string) {
  const st = useStore.getState()
  const l = st.bankLines.find((x) => x.id === lineId)
  const m = l?.match
  if (!l || !m) return
  if (m.kind === 'loyer') {
    let e = st.echeances.find((x) => x.id === m.echeanceId)
    if (!e && m.tenantId) e = st.echeances.filter((x) => x.tenantId === m.tenantId && x.payments.reduce((a, p) => a + p.amount, 0) < x.rent + x.charges + (x.vat ?? 0)).sort((a, b) => a.due.localeCompare(b.due))[0]
    if (!e) return
    const decl = e.payments.find((p) => p.confirmed === false && Math.abs(p.amount - l.amount) < 0.01)
    if (decl) {
      useStore.setState((s) => ({ echeances: s.echeances.map((x) => (x.id === e!.id ? { ...x, payments: x.payments.map((p) => (p === decl ? { ...p, confirmed: true, bankLineId: l.id } : p)) } : x)), bankLines: s.bankLines.map((x) => (x.id === l.id ? { ...x, match: { ...m, echeanceId: e!.id, tenantId: e!.tenantId, note: 'confirme-declare' } } : x)) }))
      st.addEvent({ date: l.date, lotId: e.lotId, tenantId: e.tenantId, kind: 'paiement', label: `Paiement déclaré confirmé par le relevé — ${l.amount.toLocaleString('fr-FR')} €`, actor: 'LocMate' })
    } else {
      // Le paiement solde d'abord le mois le plus ancien encore ouvert du locataire, puis les suivants
      const parts = allocateOldestFirst(st.echeances, e.tenantId, l.amount, e.id)
      useStore.setState((s) => ({ bankLines: s.bankLines.map((x) => (x.id === l.id ? { ...x, match: { ...m, echeanceId: parts[0]?.echeanceId ?? e!.id, tenantId: e!.tenantId } } : x)) }))
      parts.forEach((p) => st.recordPayment(p.echeanceId, { amount: p.amount, date: l.date, mode: 'Virement', confirmed: true, bankLineId: l.id }))
    }
  }
  if (m.kind === 'appel_fonds' && m.fundCallId) {
    const c = st.fundCalls.find((x) => x.id === m.fundCallId)
    if (!c) return
    useStore.setState((s) => ({ fundCalls: s.fundCalls.map((x) => (x.id === c.id ? { ...x, status: 'regle', paidAt: l.date, bankLineId: l.id } : x)) }))
    st.addEvent({ date: l.date, lotId: c.lotId, ownerId: c.ownerId, kind: 'paiement', label: `Appel de fonds ${c.ref} réglé par le propriétaire · ${l.amount.toLocaleString('fr-FR')} €`, actor: 'LocMate' })
    return
  }
  if (m.kind === 'facture' && m.invoiceId) {
    const i = st.invoices.find((x) => x.id === m.invoiceId)
    if (!i) return
    const paid = Math.round((i.paid - l.amount) * 100) / 100
    st.updateInvoice(i.id, { paid, status: paid >= i.ttc - 0.01 ? 'payee' : 'partiel' }, `Règlement rapproché du relevé · ${(-l.amount).toLocaleString('fr-FR')} €`)
  }
  if (m.kind === 'appel_fonds' && m.fundCallId) useStore.setState((s) => ({ fundCalls: s.fundCalls.map((x) => (x.id === m.fundCallId ? { ...x, status: 'envoye', paidAt: undefined, bankLineId: undefined } : x)) }))
  if (m.kind === 'reversement' && m.ownerId) useStore.setState((s) => ({ reversements: s.reversements.map((r) => (r.ownerId === m.ownerId ? { ...r, status: 'vire', confirmedAt: l.date } : r)) }))
  if (m.kind === 'honoraires') useStore.setState((s) => ({ feeTransfers: s.feeTransfers.map((f) => (f.status === 'transmis' && Math.abs(f.amount + l.amount) < 0.01 ? { ...f, status: 'confirme', confirmedAt: l.date } : f)) }))
}
function revertMatch(l: BankLine) {
  const m = l.match!
  if (m.kind === 'loyer')
    useStore.setState((s) => ({
      echeances: s.echeances.map((e) => ({ ...e, payments: m.note === 'confirme-declare' ? e.payments.map((p) => (p.bankLineId === l.id ? { ...p, confirmed: false, bankLineId: undefined } : p)) : e.payments.filter((p) => p.bankLineId !== l.id) })),
    }))
  if (m.kind === 'facture' && m.invoiceId) {
    const i = useStore.getState().invoices.find((x) => x.id === m.invoiceId)
    if (i) {
      const paid = Math.max(0, Math.round((i.paid + l.amount) * 100) / 100)
      useStore.getState().updateInvoice(i.id, { paid, status: paid <= 0 ? 'a_payer' : 'partiel' }, 'Rapprochement annulé')
    }
  }
  if (m.kind === 'reversement' && m.ownerId) useStore.setState((s) => ({ reversements: s.reversements.map((r) => (r.ownerId === m.ownerId ? { ...r, status: 'en_cours', confirmedAt: undefined } : r)) }))
}
/** Ligne rangée dans un mois validé (pour le propriétaire du lot touché) : elle ne se corrige plus sur place. */
export function lineLocked(l: BankLine) {
  const st = useStore.getState()
  const e = st.echeances.find((x) => x.payments.some((p) => p.bankLineId === l.id))
  const ownerId = st.lots.find((x) => x.id === e?.lotId)?.ownerId ?? l.match?.ownerId
  return isValidated(st, ownerId, l.date.slice(0, 7))
}
const meName = (s: { team: Member[]; meId: string }) => s.team.find((m) => m.id === s.meId)?.name ?? 'Camille Rinaldi'
const placeOf = (s: { lots: Lot[]; buildings: { id: string; name: string }[] }, lotId?: string) => {
  const l = s.lots.find((x) => x.id === lotId)
  return l ? `${s.buildings.find((b) => b.id === l.buildingId)?.name ?? ''} · ${l.number}` : ''
}

function rememberUse(lines: BankLine[]) {
  const rules = useStore.getState().matchRules
  if (!rules.length) return
  useStore.setState({ matchRules: rules.map((r) => ({ ...r, uses: r.uses + lines.filter((l) => acc_.norm(l.label).includes(acc_.norm(r.pattern))).length })) })
}

export const useStore = create<State>((set, get) => ({
  ...fresh(),
  features: { tva: true, immeuble: true },
  setFeature: (f, on) => set((s) => ({ features: { ...s.features, [f]: on } })),
  vatLog: [
    { id: 'vl1', date: '2024-01-03', actor: 'Camille Rinaldi', lotId: 'port-RDC', label: 'Option pour la TVA enregistrée (20 %)', reason: 'Lettre d’option du bailleur du 12 décembre 2023' },
  ],
  prospects: structuredClone(initialProspects) as Prospect[],
  addProspect: (p) => {
    const id = `pr${++uid}`
    const by = get().team.find((m) => m.id === get().meId)?.name ?? 'Camille Rinaldi'
    set((s) => ({ prospects: [{ ...p, id, createdAt: seed.TODAY, interactions: [{ date: seed.TODAY, kind: 'note', text: 'Prospect créé', by }], documents: [] }, ...s.prospects] }))
    return id
  },
  updateProspect: (id, patch, log) => {
    const by = get().team.find((m) => m.id === get().meId)?.name ?? 'Camille Rinaldi'
    set((s) => ({ prospects: s.prospects.map((p) => (p.id === id ? { ...p, ...patch, ...(log ? { interactions: [...p.interactions, { ...log, date: seed.TODAY, by }], lastContact: log.kind === 'note' ? p.lastContact : seed.TODAY } : {}) } : p)) }))
  },
  convertProspect: (id, d) => {
    const st = get()
    const p = st.prospects.find((x) => x.id === id)!
    const by = st.team.find((m) => m.id === st.meId)?.name ?? 'Camille Rinaldi'
    // Pas de doublon : on rattache à un propriétaire existant (même e-mail ou même nom)
    const norm = (x: string) => x.trim().toLowerCase()
    const found = st.owners.find((o) => (d.email && norm(o.email) === norm(d.email)) || norm(o.name) === norm(d.name))
    let ownerId = found?.id ?? ''
    if (!found) {
      ownerId = `o-new${++uid}`
      const mandateId = `m-new${uid}`
      set((s) => ({
        owners: [...s.owners, { id: ownerId, kind: d.kind, name: d.name, email: d.email, phone: d.phone, address: d.address, nationality: '—', iban: 'À compléter', mandateId, since: seed.TODAY, hue: (uid * 53) % 360, portal: false, origin: `LocMate Growth · ${p.name}` }],
        mandates: [...s.mandates, { id: mandateId, ref: `MG-2026-${String(uid).padStart(3, '0')}`, ownerId, signedAt: seed.TODAY, rate: d.rate, base: 'hc_encaisse', fees: [], exceptions: [], reversementDay: 10, vat: 20 }],
        reversements: [...s.reversements, { ownerId, period: seed.PERIOD, status: 'a_verifier', previousBalance: 0, adjustments: [] }],
      }))
    }
    const lots: string[] = []
    // Immeuble : celui de la fiche, sinon un immeuble existant de même nom, sinon création (sans doublon)
    const norm2 = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '')
    let buildingId = p.buildingId
    if (!buildingId && d.newBuilding) {
      const same = get().buildings.find((b) => norm2(b.name) === norm2(d.newBuilding!.name))
      buildingId = same?.id ?? get().addBuilding({ name: d.newBuilding.name, address: d.newBuilding.address, quartier: d.newBuilding.quartier, built: 2000, floors: Math.max(d.newBuilding.floors, 1), perFloor: 3, regime: 'libre', syndic: 'À renseigner' })
    }
    if (buildingId) {
      const lt = (d.lot?.type ?? '3 pièces') as Lot['type']
      for (const u of d.units) {
        if (get().lots.some((l) => l.buildingId === buildingId && l.number === u)) continue
        const lid = get().addLot({ buildingId, number: u, floor: d.lot?.floor ?? (parseInt(u) || 0), type: lt, rooms: d.lot?.rooms ?? 3, surface: d.lot?.surface ?? 80, ownerId, tenantId: null, leaseId: null, rent: d.rent, charges: d.lot?.charges ?? 0, status: 'vacant', annexes: [], view: 'Ville', vacantSince: seed.TODAY, regime: 'libre', regimeCheck: { status: 'suggere', basis: 'Bien issu de LocMate Growth : régime à confirmer' } })
        lots.push(lid)
        get().addEvent({ date: seed.TODAY, lotId: lid, ownerId, kind: 'systeme', label: `Lot intégré au portefeuille depuis LocMate Growth (${p.name}) · bail en cours à saisir si le logement est occupé`, actor: by })
      }
    }
    set((s) => ({ prospects: s.prospects.map((x) => (x.id === id ? { ...x, stage: 'signe', convertedOwnerId: ownerId, interactions: [...x.interactions, { date: seed.TODAY, kind: 'note', text: `Dossier de gestion créé : ${found ? 'propriétaire existant rattaché' : 'nouveau propriétaire'}, ${lots.length} lot(s)`, by }] } : x)) }))
    get().addTask({ title: `Intégrer le nouveau mandat : ${d.name}`, kind: 'mandat', assigneeId: p.assigneeId, due: seed.addDays(seed.TODAY, 3), link: `/proprietaires/${ownerId}`, source: 'workflow' })
    if (buildingId && buildingId !== p.buildingId) set((s) => ({ prospects: s.prospects.map((x) => (x.id === id ? { ...x, buildingId } : x)) }))
    return { ownerId, lots, existing: !!found, buildingId }
  },
  updateTask: (id, patch) => set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) })),
  lotManager: { 'port-RDC': 'u1', 'port-P12': 'u1', 'helios-9B': 'u1' } as Record<string, string>,
  setLotManager: (lotId, memberId) => {
    const by = get().team.find((m) => m.id === get().meId)?.name ?? 'Camille Rinaldi'
    const who = get().team.find((m) => m.id === memberId)?.name ?? 'gestionnaire de l’immeuble'
    const lot = get().lots.find((l) => l.id === lotId)
    const where = lot ? `${get().buildings.find((b) => b.id === lot.buildingId)?.name ?? ''} · ${lot.number}` : lotId
    set((s) => {
      const lm = { ...s.lotManager }
      if (memberId) lm[lotId] = memberId
      else delete lm[lotId]
      return { lotManager: lm, assignmentLog: [{ id: `as${++uid}`, date: seed.TODAY, label: `${where} attribué à ${who}`, by }, ...s.assignmentLog] }
    })
  },
  buildingBackup: { 'b-helios': 'u1', 'b-port': 'u1' } as Record<string, string>,
  setBuildingBackup: (b, m) => set((s) => ({ buildingBackup: { ...s.buildingBackup, [b]: m } })),
  absences: [{ id: 'ab1', memberId: 'u2', from: '2026-10-26', to: '2026-10-30', replacementId: 'u1' }] as Absence[],
  addAbsence: (a) => {
    const st = get()
    const name = (id: string) => st.team.find((m) => m.id === id)?.name ?? ''
    set((s) => ({ absences: [...s.absences, { ...a, id: `ab${++uid}` }], assignmentLog: [{ id: `as${++uid}`, date: seed.TODAY, label: `Absence de ${name(a.memberId)} du ${a.from} au ${a.to} · remplaçant ${name(a.replacementId)}`, by: name(st.meId) }, ...s.assignmentLog] }))
  },
  removeAbsence: (id) => set((s) => ({ absences: s.absences.filter((a) => a.id !== id) })),
  assignmentLog: [{ id: 'as0', date: '2026-09-01', label: 'Portefeuilles initiaux attribués après la reprise des données', by: 'Camille Rinaldi' }] as AssignmentLog[],
  transferPortfolio: (fromId, toId, opts) => {
    const st = get()
    const name = (id: string) => st.team.find((m) => m.id === id)?.name ?? ''
    const bIds = Object.entries(st.buildingManager).filter(([, m]) => m === fromId).map(([b]) => b)
    const lIds = Object.entries(st.lotManager).filter(([, m]) => m === fromId).map(([l]) => l)
    const lotsMoved = st.lots.filter((l) => bIds.includes(l.buildingId)).length + lIds.length
    const tasks = opts.tasks ? st.tasks.filter((t) => !t.done && t.assigneeId === fromId).length : 0
    const incidents = opts.incidents ? st.tickets.filter((t) => t.stage !== 'termine' && t.assigneeId === fromId).length : 0
    set((s) => ({
      buildingManager: Object.fromEntries(Object.entries(s.buildingManager).map(([b, m]) => [b, m === fromId ? toId : m])),
      lotManager: Object.fromEntries(Object.entries(s.lotManager).map(([l, m]) => [l, m === fromId ? toId : m])),
      tasks: opts.tasks ? s.tasks.map((t) => (!t.done && t.assigneeId === fromId ? { ...t, assigneeId: toId } : t)) : s.tasks,
      tickets: opts.incidents ? s.tickets.map((t) => (t.stage !== 'termine' && t.assigneeId === fromId ? { ...t, assigneeId: toId } : t)) : s.tickets,
      assignmentLog: [{ id: `as${++uid}`, date: seed.TODAY, label: `Passation de portefeuille : ${name(fromId)} → ${name(toId)} · ${bIds.length} immeuble(s), ${lotsMoved} lot(s)${opts.tasks ? `, ${tasks} tâche(s)` : ''}${opts.incidents ? `, ${incidents} incident(s)` : ''}`, by: name(s.meId) }, ...s.assignmentLog],
    }))
    return { buildings: bIds.length, lots: lotsMoved, tasks, incidents }
  },
  assignTicket: (ticketId, memberId) => {
    const name = get().team.find((m) => m.id === memberId)?.name ?? ''
    set((s) => ({ tickets: s.tickets.map((t) => (t.id === ticketId ? { ...t, assigneeId: memberId, log: [...t.log, { date: seed.TODAY, label: `Attribué à ${name}` }] } : t)) }))
  },
  inbox: {} as Record<string, { status: InboxStatus; assigneeId?: string }>,
  setInbox: (key, patch) => set((s) => ({ inbox: { ...s.inbox, [key]: { ...(s.inbox[key] ?? { status: 'a_traiter' as InboxStatus }), ...patch } } })),
  proposalAlertDays: 7,
  setProposalAlertDays: (n) => set({ proposalAlertDays: n }),
  addDeal: (prospectId, d) => {
    const id = `dl${++uid}`
    set((s) => ({ prospects: s.prospects.map((p) => (p.id === prospectId ? { ...p, deals: [...(p.deals ?? []), { ...d, id }] } : p)) }))
    return id
  },
  updateDeal: (prospectId, dealId, patch) => set((s) => ({ prospects: s.prospects.map((p) => (p.id === prospectId ? { ...p, deals: (p.deals ?? []).map((d) => (d.id === dealId ? { ...d, ...patch } : d)) } : p)) })),
  visits: structuredClone(initialVisits) as Visit[],
  saveVisit: (v) => set((s) => ({ visits: s.visits.some((x) => x.id === v.id) ? s.visits.map((x) => (x.id === v.id ? v : x)) : [v, ...s.visits] })),
  submitLead: (f) => {
    const st = get()
    // Attribution simple : responsable commercial par défaut = administrateur de l'agence
    const assignee = st.team.find((m) => m.role === 'admin' && m.status === 'actif')?.id ?? st.meId
    const id = `pr${++uid}`
    const prospect: Prospect = {
      id, name: f.name, kind: 'personne', email: f.email, phone: f.phone, origin: f.origin, quartier: f.quartier, units: [], lots: 1, rentEstimate: f.rent ?? f.simulation?.rent ?? 0, rate: f.simulation?.rate ?? 6, assigneeId: assignee, stage: 'nouveau', priority: 'haute',
      nextAction: { kind: 'appel', date: seed.TODAY, label: 'Rappeler suite à sa demande' }, lastContact: seed.TODAY, notes: '', message: f.message, propertyType: f.propertyType, surface: f.surface, simulation: f.simulation,
      interactions: [{ date: seed.TODAY, kind: 'note', text: `Demande reçue via ${f.origin === 'Simulateur' ? 'le simulateur' : 'le formulaire'} de l’agence`, by: 'LocMate' }], documents: [], createdAt: seed.TODAY,
    }
    set((s) => ({ prospects: [prospect, ...s.prospects] }))
    get().logAutomation(`Nouvelle demande de gestion (${f.origin}) : prospect créé et attribué`)
    get().toast({ title: 'Nouvelle demande de propriétaire', description: `${f.name} · ${f.quartier} · ajouté à Growth`, action: { label: 'Voir', to: `/growth?p=${id}` } })
    return id
  },
  growthGoal: { mandats: 2, lots: 6 },
  setGrowthGoal: (g) => set({ growthGoal: g }),
  tasks: [
    { id: 'tk1', title: 'Relancer Mme Castellani sur la proposition', kind: 'prospect', assigneeId: 'u2', due: '2026-10-17', done: false, link: '/growth?p=pr1', source: 'workflow' },
    { id: 'tk2', title: 'Valider le devis chaudière avec le propriétaire', kind: 'incident', assigneeId: 'u2', due: '2026-10-14', done: false, link: '/interventions?id=i2', source: 'workflow' },
    { id: 'tk3', title: 'Préparer le renouvellement du bail Le Carré Saint-Charles 3A', kind: 'bail', assigneeId: 'u2', due: '2026-10-25', done: false, link: '/biens/charles-3A', source: 'workflow' },
    { id: 'tk4', title: 'Point impayés Résidence Hélios 9B', kind: 'impaye', assigneeId: 'u3', due: '2026-10-13', done: false, link: '/biens/helios-9B', source: 'workflow' },
    { id: 'tk5', title: 'Rendez-vous SCI Les Oliviers', kind: 'prospect', assigneeId: 'u1', due: '2026-10-21', done: false, link: '/growth?p=pr2', source: 'manuel' },
    { id: 'tk6', title: 'Contrôler le relevé de septembre', kind: 'autre', assigneeId: 'u3', due: '2026-10-10', done: true, source: 'manuel' },
  ] as Task[],
  appointments: initialAppointments.map((a) => (a.tenantId ? { ...a, tenantId: seed.lots.find((l) => l.id === a.lotId)?.tenantId ?? a.tenantId, withName: ((t) => (t ? `${t.firstName} ${t.lastName}` : a.withName))(seed.tenants.find((t) => t.id === seed.lots.find((l) => l.id === a.lotId)?.tenantId)) } : a)),
  addAppointment: (a, notify) => {
    const id = `ap${++uid}`
    const st = get()
    const by = st.team.find((m) => m.id === st.meId)?.name ?? 'Agence'
    set((s) => ({ appointments: [...s.appointments, { ...a, id, status: 'prevu', log: [{ date: seed.TODAY, label: `Rendez-vous créé par ${by}` }] }] }))
    const when = `${new Date(a.date + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} à ${a.start.replace(':', ' h ')}`
    if (notify && a.tenantId) st.notify({ role: 'locataire', to: a.tenantId, title: 'Nouveau rendez-vous', body: `${a.title} · ${when}. Confirmez votre présence dans l’application.`, tab: 'accueil' })
    if (a.assigneeId && a.assigneeId !== st.meId) st.notify({ role: 'agence', title: 'Rendez-vous attribué', body: `${a.title} · ${when}`, link: '/planning', tab: 'accueil' })
    return id
  },
  updateAppointment: (id, patch, log) =>
    set((s) => ({ appointments: s.appointments.map((a) => (a.id === id ? { ...a, ...patch, log: log ? [...a.log, { date: seed.TODAY, label: log }] : a.log } : a)) })),
  tenantAnswerAppointment: (id, ok) => {
    const st = get()
    const a = st.appointments.find((x) => x.id === id)
    if (!a) return
    st.updateAppointment(id, ok ? { tenantConfirmed: true } : { tenantConfirmed: false }, ok ? 'Le locataire a confirmé sa présence' : 'Le locataire demande un autre moment')
    st.notify({ role: 'agence', title: ok ? 'Rendez-vous confirmé par le locataire' : 'Le locataire demande un autre moment', body: `${a.title} · ${a.withName ?? ''}`, link: '/planning', tab: 'accueil' })
  },
  tenantAnswerSlot: (ticketId, ok) => {
    const st = get()
    const t = st.tickets.find((x) => x.id === ticketId)
    const p = t?.slotProposal
    if (!t || !p) return
    st.answerSlot(ticketId, ok)
    st.updateTicket(ticketId, {}, ok ? 'Le locataire a accepté le créneau dans son application' : 'Le locataire a demandé un autre créneau')
    st.notify({ role: 'agence', title: ok ? 'Créneau accepté par le locataire' : 'Le locataire demande un autre créneau', body: `${t.title} · ${new Date(p.date + 'T12:00:00').toLocaleDateString('fr-FR')} à ${p.time.replace(':', ' h ')}`, link: `/interventions?id=${ticketId}`, tab: 'accueil', ticketId })
  },
  tenantReschedule: (ticketId) => {
    const st = get()
    const t = st.tickets.find((x) => x.id === ticketId)
    if (!t) return
    st.updateTicket(ticketId, { tenantSlots: [] }, 'Le locataire n’est plus disponible au rendez-vous prévu : nouvelles disponibilités demandées')
    st.postIncidentMessage(ticketId, 'locataire', 'agence', 'Je ne serai finalement pas disponible au rendez-vous prévu. Je vous indique d’autres disponibilités.')
    st.notify({ role: 'agence', title: 'Rendez-vous à replanifier', body: `${t.title} · le locataire n’est plus disponible`, link: `/interventions?id=${ticketId}`, tab: 'accueil', ticketId })
  },
  addTask: (t) => set((s) => ({ tasks: [{ ...t, id: `tk${++uid}`, done: false }, ...s.tasks] })),
  toggleTask: (id) => set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t)) })),
  workflows: [
    { id: 'wf1', area: 'growth', label: 'Prospect sans nouvelle depuis 14 jours', description: 'Crée une tâche de relance pour le collaborateur responsable.', enabled: true },
    { id: 'wf2', area: 'gestion', label: 'Incident en attente de validation', description: 'Crée une tâche si le propriétaire n’a pas répondu sous 48 h.', enabled: true },
    { id: 'wf3', area: 'gestion', label: 'Bail arrivant à échéance', description: 'Crée une tâche 90 jours avant la fin du bail.', enabled: true },
    { id: 'wf4', area: 'gestion', label: 'Impayé nécessitant une action', description: 'Crée une tâche au comptable 10 jours après l’échéance, relance à valider.', enabled: true },
    { id: 'wf5', area: 'gestion', label: 'Nouveau mandat à intégrer', description: 'Crée la check-list d’intégration quand un mandat est signé dans Growth.', enabled: true },
  ] as Workflow[],
  toggleWorkflow: (id) => set((s) => ({ workflows: s.workflows.map((w) => (w.id === id ? { ...w, enabled: !w.enabled } : w)) })),
  // Chaque immeuble a un gestionnaire principal ; deux restent à attribuer pour la démo
  buildingManager: Object.fromEntries(seed.buildings.filter((b) => !['b-gabian', 'b-estacade'].includes(b.id)).map((b, i) => [b.id, ({ 'b-helios': 'u2', 'b-port': 'u2', 'b-charles': 'u2', 'b-cap': 'u1', 'b-mirabel': 'u1', 'b-aurore': 'u2', 'b-millo': 'u1' } as Record<string, string>)[b.id] ?? (i % 3 === 0 ? 'u1' : 'u2')])) as Record<string, string>,
  setBuildingManager: (b, m) => set((s) => ({ buildingManager: { ...s.buildingManager, [b]: m } })),
  automationLog: [
    { id: 'al1', date: '2026-10-15', label: 'Rappel amiable préparé pour 4 locataires (J+5)', channel: 'Dans LocMate' },
    { id: 'al2', date: '2026-10-15', label: 'Nouvel incident « Prise électrique qui chauffe » : alerte au gestionnaire', channel: 'Dans LocMate' },
    { id: 'al3', date: '2026-10-14', label: '3 baux arrivent à échéance sous 90 jours : tâches créées', channel: 'Dans LocMate' },
    { id: 'al4', date: '2026-10-13', label: 'E-mail de relance au locataire (aucun service d’envoi configuré)', channel: 'Simulation (aucun envoi externe)' },
  ] as AutomationEvent[],
  logAutomation: (label, channel = 'Dans LocMate') => set((s) => ({ automationLog: [{ id: `al${++uid}`, date: seed.TODAY, label, channel }, ...s.automationLog] })),
  commonItems: [
    { id: 'ci1', buildingId: 'b-helios', kind: 'incident', area: 'Ascenseur', title: 'Ascenseur à l’arrêt par intermittence', date: '2026-10-11', status: 'en_cours', note: 'Signalé au syndic · technicien prévu le 17 octobre' },
    { id: 'ci2', buildingId: 'b-helios', kind: 'document', area: 'Syndic et assemblées', title: 'Procès-verbal d’assemblée générale 2026', date: '2026-06-18' },
    { id: 'ci3', buildingId: 'b-port', kind: 'incident', area: 'Sous-sol et parkings', title: 'Éclairage du parking défaillant', date: '2026-10-13', status: 'ouvert' },
    { id: 'ci4', buildingId: 'b-port', kind: 'document', area: 'Toiture et façade', title: 'Devis ravalement de façade (syndic)', date: '2026-09-29' },
    { id: 'ci5', buildingId: 'b-port', kind: 'document', area: 'Syndic et assemblées', title: 'Règlement de copropriété', date: '2019-03-04' },
  ] as CommonItem[],
  addCommonItem: (c) => set((s) => ({ commonItems: [{ ...c, id: `ci${++uid}` }, ...s.commonItems] })),
  setVat: (lotId, cfg, reason, label) => {
    const me = get().team.find((m) => m.id === get().meId)?.name ?? 'Camille Rinaldi'
    // Le régime s'applique aux échéances futures : la TVA des échéances existantes reste figée
    set((s) => ({
      lots: s.lots.map((l) => (l.id === lotId ? { ...l, vat: { ...cfg, by: me, at: seed.TODAY } } : l)),
      vatLog: [{ id: `vl${++uid}`, date: seed.TODAY, actor: me, lotId, label, reason }, ...s.vatLog],
    }))
  },
  loggedIn: MVP,
  login: () => set({ loggedIn: true }),
  logout: () => set({ loggedIn: false, authView: 'login' }),
  authView: 'login',
  setAuthView: (v) => set({ authView: v }),
  offer: { plan: 'automatiser', lots: 80 },
  setOffer: (o) => set((s) => ({ offer: { ...s.offer, ...o } })),
  onboarded: true,
  migrated: MVP,
  archivedTickets: [],
  archiveTicket: (id, archived) => set((s) => ({ archivedTickets: archived ? [...new Set([...s.archivedTickets, id])] : s.archivedTickets.filter((x) => x !== id) })),
  completeMigration: () => set({ migrated: true }),
  startSignup: (a, me) => {
    const id = `u${++uid}`
    set((s) => ({
      agency: { ...s.agency, ...a },
      team: [{ id, name: me.name, email: me.email, role: 'admin', hue: 210, status: 'actif' }],
      meId: id,
      onboarded: false,
      loggedIn: true,
    }))
  },
  completeOnboarding: (a, invites) => {
    set((s) => ({
      agency: { ...s.agency, ...a },
      onboarded: true,
      team: [...s.team, ...invites.filter((i) => i.email && !s.team.some((m) => m.email === i.email)).map((i) => ({ ...i, id: `u${++uid}`, hue: 40 + ((uid * 47) % 300), status: 'invite' as const }))],
    }))
    Object.assign(seed.AGENCY, { name: get().agency.name, legal: get().agency.legal, address: get().agency.address, carte: get().agency.carte })
  },
  switchUser: (id) => set({ meId: id }),
  setPlan: (p) => {
    const me = get().team.find((m) => m.id === get().meId)
    if (!DEMO_MODE || me?.role !== 'admin') return
    // Les données restent intactes : seuls les accès et les actions changent
    set((s) => ({ agency: { ...s.agency, plan: p } }))
  },
  inviteMember: (m) => set((s) => ({ team: [...s.team, { ...m, id: `u${++uid}`, hue: 40 + ((uid * 47) % 300), status: 'invite' }] })),
  setMemberRole: (id, role) => set((s) => ({ team: s.team.map((m) => (m.id === id ? { ...m, role } : m)) })),
  removeMember: (id) => set((s) => ({ team: s.team.filter((m) => m.id !== id) })),
  importStatement: () => {
    const p = get().previewStatement('ba-mandant', 'csv', 'releve_mandant_14-15oct.csv')
    const res = get().commitStatement(p)
    return { ops: p.lines.length, matched: res.identified, duplicates: res.duplicates, manual: res.toCheck + res.unidentified }
  },
  previewStatement: (accountId, format, file) => {
    const st = get()
    const rs = { echeances: st.echeances, tenants: st.tenants, owners: st.owners, invoices: st.invoices, reversements: st.reversements, rules: st.matchRules, feeTransfers: st.feeTransfers, fundCalls: st.fundCalls }
    const prev = [...st.bankStatements].filter((x) => x.accountId === accountId).sort((a, b) => b.periodEnd.localeCompare(a.periodEnd))[0]
    const known = new Set(st.bankLines.map((l) => l.fingerprint))
    // Un même fichier a toujours le même contenu : le relire ne peut rien créer de plus (démo : contenu mémorisé par fichier)
    const key = `${accountId}|${file}`
    const raw = demoFiles.get(key) ?? demoStatement({ ...rs, lastLines: st.bankLines.filter((l) => l.statementId === prev?.id) })
    demoFiles.set(key, raw)
    const lines = raw.map((l) => ({ ...l, duplicate: known.has(l.fingerprint), proposal: known.has(l.fingerprint) ? undefined : propose(l, rs, { ocr: format === 'pdf_scan' }) }))
    const dates = lines.map((l) => l.date).sort()
    const periodStart = dates[0] ?? seed.TODAY
    const periodEnd = dates[dates.length - 1] ?? seed.TODAY
    const prevClosing = prev?.closing ?? 0
    // Démo : le relevé commence avant la fin du précédent ; ses opérations communes sont déjà dans le dernier solde connu
    const before = lines.filter((l) => l.duplicate).reduce((a, l) => a + l.amount, 0)
    const opening = Math.round((prevClosing - before) * 100) / 100
    const closing = Math.round((opening + lines.reduce((a, l) => a + l.amount, 0)) * 100) / 100
    const gap = prev && periodStart > seed.addDays(prev.periodEnd, 1) ? prev.periodEnd : undefined
    return { accountId, format, file, periodStart, periodEnd, opening, closing, lines, overlapWith: prev && periodStart <= prev.periodEnd ? prev.file : undefined, gapAfter: gap, balanceOk: Math.abs(closing - (prevClosing + lines.filter((l) => !l.duplicate).reduce((a, l) => a + l.amount, 0))) < 0.01, alreadyImported: lines.length > 0 && lines.every((l) => l.duplicate) }
  },
  commitStatement: (p) => {
    const st = get()
    const by = st.team.find((m) => m.id === st.meId)?.name ?? 'Camille Rinaldi'
    const id = `st-${++uid}`
    const fresh = p.lines.filter((l) => !l.duplicate)
    const lines: BankLine[] = fresh.map((l) => ({
      id: `bl${++uid}`,
      statementId: id,
      accountId: p.accountId,
      date: l.date,
      label: l.label,
      amount: l.amount,
      status: l.proposal!.status,
      match: l.proposal!.match,
      suggestion: l.proposal!.suggestion ? { ...l.proposal!.suggestion, reason: l.proposal!.reason } : undefined,
      fingerprint: l.fingerprint,
      history: [{ date: seed.TODAY, by: 'LocMate', label: l.proposal!.status === 'identifie' ? `Rapproché automatiquement · ${l.proposal!.reason}` : l.proposal!.status === 'a_verifier' ? `Proposition à confirmer · ${l.proposal!.reason}` : 'Aucune correspondance fiable' }],
    }))
    // RÈGLE (produit réel) : le solde final lu sur le relevé doit concorder avec le dernier solde connu + les opérations nouvelles
    const last = [...st.bankStatements].filter((x) => x.accountId === p.accountId).sort((a, b) => b.periodEnd.localeCompare(a.periodEnd))[0]
    const balanceGap = Math.round((p.closing - ((last?.closing ?? p.opening) + fresh.reduce((a, l) => a + l.amount, 0))) * 100) / 100
    const statement: BankStatement = { id, accountId: p.accountId, file: p.file, format: p.format, periodStart: p.periodStart, periodEnd: p.periodEnd, opening: p.opening, closing: p.closing, importedAt: seed.TODAY, importedBy: by, lines: lines.length, duplicates: p.lines.length - fresh.length }
    set((s) => ({ bankStatements: [...s.bankStatements, statement], bankLines: [...s.bankLines, ...lines], lastStatement: { date: p.periodEnd, file: p.file, ops: p.lines.length, matched: lines.filter((l) => l.status === 'identifie').length } }))
    let confirmed = 0
    lines.filter((l) => l.status === 'identifie').forEach((l) => {
      if (l.match?.note === 'confirme-declare') confirmed++
      applyMatch(l.id)
    })
    rememberUse(lines)
    return { identified: lines.filter((l) => l.status === 'identifie').length, toCheck: lines.filter((l) => l.status === 'a_verifier').length, unidentified: lines.filter((l) => l.status === 'non_identifie').length, duplicates: statement.duplicates, confirmed, statementId: id, closing: p.closing, balanceGap }
  },
  importPendingStatement: () => {
    const p = get().pendingStatement
    if (!p) return null
    const lines = p.lines
    const last = [...get().bankStatements].filter((x) => x.accountId === p.statement.accountId).sort((a, b) => b.periodEnd.localeCompare(a.periodEnd))[0]
    const balanceGap = Math.round((p.statement.closing - ((last?.closing ?? p.statement.opening) + lines.reduce((a, l) => a + l.amount, 0))) * 100) / 100
    set((s) => ({ bankStatements: [...s.bankStatements, p.statement], bankLines: [...s.bankLines, ...lines], pendingStatement: null, lastStatement: { date: p.statement.periodEnd, file: p.statement.file, ops: lines.length, matched: lines.filter((l) => l.status === 'identifie').length } }))
    return { identified: lines.filter((l) => l.status === 'identifie').length, toCheck: lines.filter((l) => l.status === 'a_verifier').length, unidentified: lines.filter((l) => l.status === 'non_identifie').length, duplicates: 0, confirmed: 0, statementId: p.statement.id, closing: p.statement.closing, balanceGap }
  },
  resolveLine: (lineId, match, opts) => {
    const st = get()
    const l = st.bankLines.find((x) => x.id === lineId)
    if (!l) return
    const by = st.team.find((m) => m.id === st.meId)?.name ?? 'Camille Rinaldi'
    // Loyer déjà rangé dans un mois validé, réaffecté à un autre avis : correction tracée, le mois validé ne bouge pas
    if (l.status === 'identifie' && l.match?.kind === 'loyer' && match?.kind === 'loyer' && match.echeanceId && opts?.reason && lineLocked(l)) {
      get().reassignRent(lineId, match.echeanceId, opts.reason)
      return
    }
    if (l.status === 'identifie' && l.match) revertMatch(l)
    const why = opts?.reason ? ` · motif : ${opts.reason}` : ''
    const label = (match ? `${l.status === 'identifie' ? 'Affectation corrigée' : 'Associé'} : ${acc_.MATCH_LABEL[match.kind]}${describe(match)}` : 'Affectation retirée') + why
    set((s) => ({ bankLines: s.bankLines.map((x) => (x.id === lineId ? { ...x, status: match ? 'identifie' : 'non_identifie', match: match ?? undefined, suggestion: match ? undefined : x.suggestion, history: [...x.history, { date: seed.TODAY, by, label }] } : x)) }))
    if (match) applyMatch(lineId)
    if (match && opts?.remember) set((s) => ({ matchRules: [...s.matchRules, { id: `rg${++uid}`, pattern: opts.remember!, match: match.kind === 'loyer' ? { kind: 'loyer', tenantId: match.tenantId } : match.kind === 'facture' ? { kind: 'attente' } : { kind: match.kind, ownerId: match.ownerId, note: match.note }, label: `${opts.remember} → ${acc_.MATCH_LABEL[match.kind]}${describe(match)}`, createdAt: seed.TODAY, by, uses: 0 }] }))
  },
  deleteRule: (id) => set((s) => ({ matchRules: s.matchRules.filter((r) => r.id !== id) })),
  addInvoice: ({ callAmount, ...i }) => {
    const st = get()
    const by = st.team.find((m) => m.id === st.meId)?.name ?? 'Camille Rinaldi'
    const xid = `x${++uid}`
    const id = `fa-${xid}`
    if (i.split) return addSplitInvoice(get, set, { ...i, split: i.split }, id, by)
    const lot = st.lots.find((l) => l.id === i.lotId)
    const ownerId = i.ownerId ?? lot?.ownerId ?? ''
    if (i.lotId) set((s) => ({ expenses: [...s.expenses, { id: xid, lotId: i.lotId!, ownerId, label: `${i.category} · ${i.supplier}`, supplier: i.supplier, amount: i.ttc, date: i.date, nature: i.payer, ticketId: i.ticketId, offAccount: i.funds === 'proprietaire' || undefined, statementPeriod: lateStatement(s, ownerId, i.date) }] }))
    set((s) => ({ invoices: [{ ...i, ownerId, id, expenseId: i.lotId ? xid : undefined, status: i.status ?? 'a_payer', paid: i.status === 'payee' ? i.ttc : 0, createdAt: seed.TODAY, history: [{ date: seed.TODAY, by, label: `Facture importée et comptabilisée${i.funds === 'agence' ? ' · avancée par l’agence' : ''}` }] }, ...s.invoices] }))
    if (i.lotId) get().addEvent({ date: seed.TODAY, lotId: i.lotId, ownerId, kind: 'travaux', label: `Facture ${i.supplier} · ${i.ttc.toLocaleString('fr-FR')} € (${i.category})`, actor: by })
    // Appel de fonds préparé (jamais envoyé sans validation) : avance de l'agence, ou solde du lot insuffisant
    if (lot && i.payer !== 'agence' && i.funds !== 'proprietaire') {
      const now = get()
      const input = { lots: now.lots, echeances: now.echeances, expenses: now.expenses, mandates: now.mandates, leases: now.leases, reversements: now.reversements, corrections: now.corrections }
      const pending = now.invoices.filter((x) => x.id !== id && x.lotId === lot.id && x.funds === 'mandant' && x.status !== 'payee').reduce((a, x) => a + x.ttc - x.paid, 0)
      const available = Math.max(0, lotStatement(input, lot, seed.PERIOD).net - pending)
      // Montant calculé à l'écran à partir du compte du lot quand il est fourni (même chiffre que celui affiché)
      const amount = callAmount ?? (i.funds === 'agence' ? i.ttc : Math.round((i.ttc - available) * 100) / 100)
      if (amount > 0.009 && (callAmount !== undefined || i.funds === 'agence' || available < i.ttc)) {
        const n = now.fundCalls.length + 1
        set((s) => ({ fundCalls: [...s.fundCalls, { id: `af${++uid}`, ref: `AF-${seed.PERIOD}-${String(n).padStart(3, '0')}`, ownerId, lotId: lot.id, invoiceId: id, amount, reason: i.funds === 'agence' ? 'avance_agence' : 'fonds_insuffisants', label: `${i.category} · ${i.supplier}`, status: 'a_valider', createdAt: seed.TODAY }] }))
      }
    }
    return id
  },
  sendFundCalls: (ids, template) => {
    const st = get()
    const by = st.team.find((m) => m.id === st.meId)?.name ?? 'Camille Rinaldi'
    const calls = st.fundCalls.filter((c) => ids.includes(c.id) && c.status === 'a_valider')
    set((s) => ({ fundCalls: s.fundCalls.map((c) => (calls.some((x) => x.id === c.id) ? { ...c, status: 'envoye' as const, sentAt: seed.TODAY } : c)) }))
    calls.forEach((c) => {
      st.addEvent({ date: seed.TODAY, lotId: c.lotId, ownerId: c.ownerId, kind: 'document', label: `Appel de fonds ${c.ref} envoyé · ${c.amount.toLocaleString('fr-FR')} € (${c.label})`, actor: by })
      st.notify({ role: 'proprietaire', to: c.ownerId, title: 'Appel de fonds', body: `${c.amount.toLocaleString('fr-FR')} € · ${c.label}`, tab: 'documents' })
      // L'appel part avec sa lettre en PDF : rangée dans les documents du propriétaire et jointe à son message
      const file = `appel-de-fonds-${c.ref}.pdf`
      get().addDocument({ name: file, kind: 'Appel de fonds', lotId: c.lotId, ownerId: c.ownerId, date: seed.TODAY, size: '110 Ko', status: 'envoye' })
      get().postMessage(c.ownerId, 'proprietaire', { from: 'agence', type: 'document', text: renderTemplate(template ?? get().messageTemplates.find((t) => t.id === 'appel-fonds')!.text, ownerVars(ctxOf(get()), { ownerId: c.ownerId, amount: c.amount, reference: c.ref, motif: c.label, lotId: c.lotId })), date: seed.TODAY, at: 'À l’instant', meta: { doc: file, size: '110 Ko', amount: c.amount, subject: `Appel de fonds ${c.ref}` } })
    })
  },
  cancelFundCall: (id) => set((s) => ({ fundCalls: s.fundCalls.map((c) => (c.id === id ? { ...c, status: 'annule' as const } : c)) })),
  /*
   * RÈGLE (produit réel) — corriger une facture : « qui la supporte » (propriétaire, locataire, agence) et « comment elle est
   * réglée » (compte du lot, avance de l'agence, ou à part) se changent à tout moment dans Opérations, par exemple quand une
   * charge d'abord prévue sur le compte du lot est finalement réglée à part. Tant que le relevé n'est pas validé, la dépense est
   * modifiée sur place. S'il est validé, il ne change plus : une régularisation (annulation puis nouvelle ligne) est portée sur
   * le relevé suivant, avec son libellé.
   */
  updateInvoice: (id, patch, log) => {
    const by = get().team.find((m) => m.id === get().meId)?.name ?? 'Camille Rinaldi'
    set((s) => {
      const old = s.invoices.find((x) => x.id === id)
      const next = old ? { ...old, ...patch } : undefined
      let expenses = s.expenses
      let expenseId = old?.expenseId
      let fundCalls = s.fundCalls
      if (old && next && (next.payer !== old.payer || next.funds !== old.funds)) {
        const ids = old.split ? old.split.parts.map((p) => p.expenseId).filter(Boolean) : old.expenseId ? [old.expenseId] : []
        const off = next.funds === 'proprietaire' || undefined
        if (!ids.length && old.lotId) {
          expenseId = `x${++uid}`
          expenses = [...expenses, { id: expenseId, lotId: old.lotId, ownerId: old.ownerId ?? '', label: `${old.category} · ${old.supplier}`, supplier: old.supplier, amount: old.ttc, date: old.date, nature: next.payer, offAccount: off, statementPeriod: lateStatement(s, old.ownerId ?? '', old.date) }]
        }
        ids.forEach((xid) => {
          const x = expenses.find((e) => e.id === xid)
          if (!x) return
          const month = x.statementPeriod ?? x.date.slice(0, 7)
          if (!s.statementsGenerated[`${x.ownerId}-${month}`]) {
            expenses = expenses.map((e) => (e.id === xid ? { ...e, nature: next.payer, offAccount: off } : e))
            return
          }
          const after = seed.addMonths(`${month}-01`, 1).slice(0, 7)
          const nid = `x${++uid}`
          expenses = [
            ...expenses.map((e) => (e.id === xid ? { ...e, id: `${xid}-solde` } : e)),
            ...(x.offAccount || x.nature === 'agence' ? [] : [{ ...x, id: `x${++uid}`, label: `Régularisation · annulation de ${x.label}`, amount: -x.amount, date: seed.TODAY, statementPeriod: after, reimbursedAt: undefined }]),
            { ...x, id: nid, label: `Régularisation · ${x.label}`, date: seed.TODAY, nature: next.payer, offAccount: off, statementPeriod: after, reimbursedAt: undefined },
          ]
          if (!old.split) expenseId = nid
        })
        // Réglée à part : l'appel de fonds préparé pour elle n'a plus lieu d'être
        if (next.funds === 'proprietaire') fundCalls = fundCalls.map((c) => (c.invoiceId === id && c.status === 'a_valider' ? { ...c, status: 'annule' as const } : c))
      }
      return {
        expenses,
        fundCalls,
        invoices: s.invoices.map((x) => (x.id === id ? { ...x, ...patch, expenseId, status: patch.funds === 'proprietaire' && x.status !== 'payee' ? ('payee' as const) : patch.funds && patch.funds !== 'proprietaire' && x.funds === 'proprietaire' ? ('a_payer' as const) : (patch.status ?? x.status), paid: patch.funds === 'proprietaire' ? x.ttc : patch.funds && x.funds === 'proprietaire' ? 0 : (patch.paid ?? x.paid), history: log ? [...x.history, { date: seed.TODAY, by, label: log }] : x.history } : x)),
      }
    })
  },
  approveReversements: (ownerIds) => set((s) => ({ reversements: s.reversements.map((r) => (ownerIds.includes(r.ownerId) ? { ...r, status: 'pret', approvedAt: seed.TODAY } : r)) })),
  generateTransferOrder: (ownerIds) => {
    const st = get()
    const input = { lots: st.lots, echeances: st.echeances, expenses: st.expenses, mandates: st.mandates, leases: st.leases, reversements: st.reversements, corrections: st.corrections }
    const targets = ownerIds.filter((id) => st.reversements.some((r) => r.ownerId === id && r.status === 'pret' && !r.orderId))
    if (!targets.length) return undefined
    const number = `OV-${seed.TODAY}-${Math.max(0, ...st.transferOrders.filter((o) => o.date === seed.TODAY).map((o) => Number(o.number.split('-').pop()))) + 1}`
    const rows = targets.map((id) => {
      const o = st.owners.find((x) => x.id === id)!
      return { ownerId: id, name: o.name, iban: o.iban, amount: ownerStatement(input, id, seed.PERIOD).net }
    })
    const order: TransferOrder = { id: number, number, date: seed.TODAY, period: seed.PERIOD, rows, total: r2(rows.reduce((a, r) => a + r.amount, 0)), status: 'genere' }
    const orderDoc: Doc = { id: `doc-${number}`, name: `Ordre de virements ${number} · ${rows.length} virement${rows.length > 1 ? 's' : ''} · ${order.total.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} €`, kind: 'Autre document', date: seed.TODAY, size: '84 Ko', status: 'genere' }
    set((s) => ({
      reversements: s.reversements.map((r) => (targets.includes(r.ownerId) ? { ...r, orderId: number, amountSent: rows.find((x) => x.ownerId === r.ownerId)!.amount } : r)),
      documents: [orderDoc, ...s.documents],
      transferOrders: [...s.transferOrders, order],
    }))
    return number
  },
  transmitTransferOrder: (orderId) => {
    const st = get()
    const order = st.transferOrders.find((o) => o.id === orderId)
    if (!order || order.status !== 'genere') return
    const input = { lots: st.lots, echeances: st.echeances, expenses: st.expenses, mandates: st.mandates, leases: st.leases, reversements: st.reversements, corrections: st.corrections }
    const docs: Doc[] = []
    order.rows.forEach((row) => {
      const o = st.owners.find((x) => x.id === row.ownerId)!
      const os = ownerStatement(input, row.ownerId, seed.PERIOD)
      if (!st.reversements.find((x) => x.ownerId === row.ownerId)?.feeInvoiceAt) docs.push(...reversementDocs(row.ownerId, o.name, os.commission + os.fees, seed.TODAY, feeInvoiceNumber(seed.PERIOD, st.owners, row.ownerId)))
    })
    const ids = order.rows.map((r) => r.ownerId)
    set((s) => ({
      reversements: s.reversements.map((r) => (ids.includes(r.ownerId) && r.orderId === orderId ? { ...r, status: 'en_cours' as const, transmittedAt: seed.TODAY, feeInvoiceAt: r.feeInvoiceAt ?? seed.TODAY } : r)),
      documents: [...docs, ...s.documents],
      transferOrders: s.transferOrders.map((o) => (o.id === orderId ? { ...o, status: 'transmis' as const, transmittedAt: seed.TODAY } : o)),
    }))
  },
  cancelTransferOrder: (orderId) =>
    set((s) => {
      const order = s.transferOrders.find((o) => o.id === orderId)
      if (!order || order.status !== 'genere') return {}
      return {
        transferOrders: s.transferOrders.filter((o) => o.id !== orderId),
        documents: s.documents.filter((d) => d.id !== `doc-${orderId}`),
        reversements: s.reversements.map((r) => (r.orderId === orderId ? { ...r, orderId: undefined, amountSent: undefined } : r)),
      }
    }),
  transmitReversements: (ownerIds) => {
    const n = get().generateTransferOrder(ownerIds)
    if (n) get().transmitTransferOrder(n)
    return n
  },
  // Valider un relevé : il ne change plus, la facture d'honoraires est émise, et le reversement est calculé (approuvé)
  generateStatements: (ownerIds, period) =>
    set((s) => {
      const fresh = ownerIds.filter((id) => !s.statementsGenerated[`${id}-${period}`])
      const input = { lots: s.lots, echeances: s.echeances, expenses: s.expenses, mandates: s.mandates, leases: s.leases, reversements: s.reversements, corrections: s.corrections }
      const docs: Doc[] = fresh.flatMap((id) => {
        const name = s.owners.find((o) => o.id === id)?.name ?? ''
        const st = ownerStatement(input, id, period)
        const crg: Doc = { id: `crg-${period}-${id}`, name: `Relevé de gestion ${monthName(period)} — ${name}`, kind: 'Compte-rendu de gestion', ownerId: id, date: seed.TODAY, size: '312 Ko', status: 'genere' }
        const needFee = period === seed.PERIOD && !s.reversements.find((r) => r.ownerId === id)?.feeInvoiceAt && st.commission + st.fees > 0.004
        return [crg, ...(needFee ? reversementDocs(id, name, st.commission + st.fees, seed.TODAY, feeInvoiceNumber(period, s.owners, id)) : [])]
      })
      return {
        statementsGenerated: { ...s.statementsGenerated, ...Object.fromEntries(fresh.map((id) => [`${id}-${period}`, seed.TODAY])) },
        reversements: period === seed.PERIOD ? s.reversements.map((r) => (fresh.includes(r.ownerId) ? { ...r, status: r.status === 'a_verifier' ? ('pret' as const) : r.status, approvedAt: r.status === 'a_verifier' ? seed.TODAY : r.approvedAt, feeInvoiceAt: r.feeInvoiceAt ?? seed.TODAY } : r)) : s.reversements,
        documents: [...docs.filter((d) => !s.documents.some((x) => x.id === d.id)), ...s.documents],
      }
    }),
  /*
   * RÈGLE (produit réel) — factures jointes à un relevé de gestion : le relevé d'un propriétaire peut recevoir une ou
   * plusieurs factures (documents « Facture » du propriétaire, hors facture d'honoraires `hon-…`). Au produit réel, les factures
   * dont la dépense est déduite du net du mois sont proposées d'office ; l'agence en ajoute ou en retire avant de générer.
   * Une fois le relevé généré : les factures sont annexées au PDF (une page par facture, à la suite du relevé) et rangées dans
   * le sous-dossier du propriétaire du .zip. La maquette garde le lien facture ↔ relevé et liste les annexes dans le PDF.
   */
  attachToStatement: (key, docId) => set((s) => ({ statementAttachments: { ...s.statementAttachments, [key]: [...new Set([...(s.statementAttachments[key] ?? []), docId])] } })),
  detachFromStatement: (key, docId) => set((s) => ({ statementAttachments: { ...s.statementAttachments, [key]: (s.statementAttachments[key] ?? []).filter((d) => d !== docId) } })),
  markQuittancesDone: (ids) => set((s) => ({ quittancesDone: { ...s.quittancesDone, ...Object.fromEntries(ids.map((i) => [i, seed.TODAY])) } })),
  inviteAccountant: (a) => {
    const by = get().team.find((m) => m.id === get().meId)?.name ?? 'Camille Rinaldi'
    const token = `cab-${Math.random().toString(36).slice(2, 8)}`
    set((s) => ({ accountants: [{ ...a, token, createdAt: seed.TODAY, createdBy: by, status: 'actif', downloads: [] }, ...s.accountants] }))
    return token
  },
  revokeAccountant: (token) => set((s) => ({ accountants: s.accountants.map((a) => (a.token === token ? { ...a, status: 'revoque' } : a)) })),
  accountantSeen: (token, download) => set((s) => ({ accountants: s.accountants.map((a) => (a.token === token ? { ...a, lastAccess: seed.TODAY, downloads: download ? [{ date: seed.TODAY, label: download }, ...a.downloads] : a.downloads } : a)) })),
  askAgency: (q) => {
    set((s) => ({ accountantQuestions: [{ id: `aq${++uid}`, ...q, date: seed.TODAY, status: 'ouverte' }, ...s.accountantQuestions] }))
    get().notify({ role: 'agence', feature: 'accountant_portal', title: 'Question du cabinet comptable', body: q.text.slice(0, 90), link: '/argent?vue=compta&espace=controles', tab: 'argent' })
  },
  answerAccountant: (id, answer) => {
    const by = get().team.find((m) => m.id === get().meId)?.name ?? 'Camille Rinaldi'
    set((s) => ({ accountantQuestions: s.accountantQuestions.map((q) => (q.id === id ? { ...q, status: 'repondue', answer, answeredBy: by } : q)) }))
  },
  agencyScale: { locationRate: 10, tenantShare: 50, forfait: 450, worksRate: 3, worksThreshold: 1500, negotiatorRate: 30, technicalRate: 10 },
  setAgencyScale: (patch) => set((s) => ({ agencyScale: { ...s.agencyScale, ...patch } })),
  contractParams: { ...DEFAULT_PARAMS },
  setContractParams: (patch) => set((s) => ({ contractParams: { ...s.contractParams, ...patch } })),
  updateAgency: (patch) => set((s) => ({ agency: { ...s.agency, ...patch } })),
  leaseTasksDone: {},
  markLeaseTask: (key, note) => set((s) => ({ leaseTasksDone: { ...s.leaseTasksDone, [key]: { at: new Date().toISOString(), by: s.team.find((m) => m.id === s.meId)?.name ?? 'Camille Rinaldi', note } } })),
  avisLeadDays: 20,
  setAvisLeadDays: (n) => set({ avisLeadDays: Math.max(1, Math.min(60, n)) }),
  sendAvis: (items) => {
    // Le complément de dépôt indexé part avec cet avis : il n'est plus appelé ensuite
    const lotIds = new Set(items.map((it) => it.lotId))
    set((s) => ({
      leases: s.leases.map((l) =>
        lotIds.has(l.lotId) && l.depositTopUp?.status === 'a_appeler'
          ? { ...l, depositTopUp: { ...l.depositTopUp, status: 'appele' as const }, terms: l.terms ? { ...l.terms, depositHistory: l.terms.depositHistory.map((d) => (d.status === 'a_appeler' && d.label === 'Indexation du dépôt de garantie' ? { ...d, status: 'recu' as const } : d)) } : l.terms }
          : l,
      ),
    }))
    for (const it of items) {
      // L'avis part en document PDF dans l'application du locataire, avec un court message d'accompagnement
      get().postMessage(it.tenantId, 'locataire', { from: 'agence', type: 'document', text: it.text, date: seed.TODAY, at: 'À l’instant', meta: { amount: it.amount, doc: it.file ?? 'Avis d’échéance.pdf' } })
      get().addDocument({ name: (it.file ?? 'Avis d’échéance.pdf').replace(/\.pdf$/, ''), kind: 'Avis d’échéance', lotId: it.lotId, tenantId: it.tenantId, date: seed.TODAY, size: '120 Ko', status: 'envoye' })
      get().markLeaseTask(it.key, 'Avis envoyé via l’app')
    }
    if (items.length) get().addEvent({ date: seed.TODAY, lotId: items[0].lotId, kind: 'bail', label: `${items.length} avis d’échéance envoyé${items.length > 1 ? 's' : ''} via l’app`, actor: get().team.find((m) => m.id === get().meId)?.name ?? 'Camille Rinaldi' })
  },
  applyIndexation: (p) => {
    const st = get()
    const by = st.team.find((m) => m.id === st.meId)?.name ?? 'Camille Rinaldi'
    const l = st.leases.find((x) => x.id === p.leaseId)!
    set((s) => ({
      leases: s.leases.map((x) => {
        if (x.id !== p.leaseId) return x
        const terms = x.terms
          ? {
              ...x.terms,
              indexation: { ...x.terms.indexation, refValue: p.indexValue, history: [...x.terms.indexation.history, { date: p.date, status: 'appliquee' as const, oldRent: p.oldRent, newRent: p.newRent, indexValue: p.indexValue, by }] },
              audit: [...x.terms.audit, { at: new Date().toISOString(), by, action: p.letter ? 'Indexation appliquée et envoyée au locataire' : 'Révision validée · figure sur l’avis d’échéance', field: 'loyer', before: String(p.oldRent), after: String(p.newRent) }],
              // Dépôt de garantie indexé comme le loyer : complément à appeler (ou trop-perçu), tracé
              depositHistory:
                p.newDeposit !== undefined && p.oldDeposit !== undefined && Math.abs(p.newDeposit - p.oldDeposit) > 0.005
                  ? [...x.terms.depositHistory, { date: p.date, label: 'Indexation du dépôt de garantie', target: p.newDeposit, held: p.oldDeposit, toCall: Math.round((p.newDeposit - p.oldDeposit) * 100) / 100, status: p.newDeposit > p.oldDeposit ? ('a_appeler' as const) : ('ajustement_du' as const), reason: `Même variation que le loyer (${p.oldRent} → ${p.newRent})`, by }]
                  : x.terms.depositHistory,
            }
          : undefined
        // Tous les baux, y compris ceux repris sans conditions détaillées, gardent le complément de dépôt à appeler
        const topUp = p.newDeposit !== undefined && p.oldDeposit !== undefined && Math.abs(p.newDeposit - p.oldDeposit) > 0.005 ? { date: p.date, oldDeposit: p.oldDeposit, newDeposit: p.newDeposit, amount: Math.round((p.newDeposit - p.oldDeposit) * 100) / 100, status: (p.newDeposit > p.oldDeposit ? 'a_appeler' : 'a_rembourser') as 'a_appeler' | 'a_rembourser' } : x.depositTopUp
        return { ...x, rent: p.newRent, ...(p.newDeposit !== undefined && { deposit: p.newDeposit }), depositTopUp: topUp, terms, lastIndexation: { date: p.date, oldRent: p.oldRent, newRent: p.newRent, refValue: p.refValue, indexValue: p.indexValue } }
      }),
      lots: s.lots.map((x) => (x.id === l.lotId ? { ...x, rent: p.newRent } : x)),
    }))
    // Sans courrier (proposition C) : la révision figure sur le prochain avis d'échéance
    if (p.letter) get().postMessage(l.tenantId, 'locataire', { from: 'agence', type: 'info', text: p.letter, date: seed.TODAY, at: 'À l’instant', meta: { amount: p.newRent, doc: 'Révision annuelle du loyer' } })
    get().markLeaseTask(p.key, `Indexation appliquée : ${p.oldRent} → ${p.newRent}`)
    get().addEvent({ date: seed.TODAY, lotId: l.lotId, tenantId: l.tenantId, kind: 'bail', label: `Loyer indexé au ${p.date} : ${p.oldRent} € → ${p.newRent} €${p.newDeposit !== undefined && p.oldDeposit !== undefined && p.newDeposit !== p.oldDeposit ? ` · dépôt de garantie ${p.oldDeposit} € → ${p.newDeposit} €` : ''}${p.letter ? ' (courrier envoyé via l’app)' : ' (révision validée, figure sur l’avis d’échéance)'}`, actor: by })
  },
  revisionsValidated: {},
  validateRevision: (p) => {
    const st = get()
    const lease = st.leases.find((x) => x.id === p.leaseId)!
    const lotRent = st.lots.find((x) => x.id === lease.lotId)?.rent ?? lease.rent
    get().applyIndexation({ key: p.key, leaseId: p.leaseId, date: p.date, oldRent: p.oldRent, newRent: p.newRent, refValue: p.refValue, indexValue: p.indexValue, letter: '', oldDeposit: p.oldDeposit, newDeposit: p.newDeposit })
    set((s) => ({ revisionsValidated: { ...s.revisionsValidated, [p.key]: { leaseId: p.leaseId, date: p.date, oldRent: p.oldRent, newRent: p.newRent, applied: p.applied, refValue: p.refValue, indexValue: p.indexValue, byHand: p.byHand, at: seed.TODAY, before: { lease, lotRent } } } }))
  },
  cancelRevision: (key) => {
    const v = get().revisionsValidated[key]
    if (!v) return
    set((s) => {
      const { [key]: _v, ...rest } = s.revisionsValidated
      const { [key]: _d, ...done } = s.leaseTasksDone
      return { revisionsValidated: rest, leaseTasksDone: done, leases: s.leases.map((x) => (x.id === v.leaseId ? v.before.lease : x)), lots: s.lots.map((x) => (x.id === v.before.lease.lotId ? { ...x, rent: v.before.lotRent } : x)) }
    })
  },
  avisDownloaded: {},
  markAvisDownloaded: (keys) => set((s) => ({ avisDownloaded: { ...s.avisDownloaded, ...Object.fromEntries(keys.map((k) => [k, seed.TODAY])) } })),
  finishAvis: (items) => {
    if (!items.length) return
    const lotIds = new Set(items.map((it) => it.lotId))
    set((s) => ({
      leases: s.leases.map((l) =>
        lotIds.has(l.lotId) && l.depositTopUp?.status === 'a_appeler'
          ? { ...l, depositTopUp: { ...l.depositTopUp, status: 'appele' as const }, terms: l.terms ? { ...l.terms, depositHistory: l.terms.depositHistory.map((d) => (d.status === 'a_appeler' && d.label === 'Indexation du dépôt de garantie' ? { ...d, status: 'recu' as const } : d)) } : l.terms }
          : l,
      ),
    }))
    for (const it of items) get().markLeaseTask(it.key, 'Avis téléchargé')
    get().addEvent({ date: seed.TODAY, lotId: items[0].lotId, kind: 'bail', label: `${items.length} avis d’échéance téléchargés (un PDF par avis)`, actor: get().team.find((m) => m.id === get().meId)?.name ?? 'Camille Rinaldi' })
  },
  transmitFees: (period, amount) => {
    const by = get().team.find((m) => m.id === get().meId)?.name ?? 'Camille Rinaldi'
    set((s) => ({ feeTransfers: [...s.feeTransfers, { id: `ft${++uid}`, period, amount: Math.round(amount * 100) / 100, status: 'transmis', at: seed.TODAY, by }] }))
  },
  validateVat: (r) => {
    const by = get().team.find((m) => m.id === get().meId)?.name ?? 'Camille Rinaldi'
    set((s) => ({ vatReturns: [...s.vatReturns.filter((v) => v.period !== r.period), { ...r, status: 'validee', validatedAt: seed.TODAY, by }] }))
    get().validateCheck('tva', r.period, `TVA nette de l’agence validée : ${r.net.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} €`)
  },
  declareVat: (period) => set((s) => ({ vatReturns: s.vatReturns.map((v) => (v.period === period ? { ...v, status: 'declaree', declaredAt: seed.TODAY } : v)) })),
  validateCheck: (key, period, note) => {
    const by = get().team.find((m) => m.id === get().meId)?.name ?? 'Camille Rinaldi'
    set((s) => ({ reviewValidations: [...s.reviewValidations.filter((v) => !(v.key === key && v.period === period)), { key, period, by, at: seed.TODAY, note }] }))
  },
  addExpense: (e) => {
    // Une dépense saisie ailleurs (incident, photo de facture) devient aussi une facture fournisseur à payer
    const id = `x${++uid}`
    const by = get().team.find((m) => m.id === get().meId)?.name ?? 'Camille Rinaldi'
    set((s) => ({
      // Saisie après la validation du relevé de son mois : reprise sur le relevé suivant (l'écriture, elle, reste datée)
      expenses: [...s.expenses, { ...e, id, statementPeriod: s.statementsGenerated[`${e.ownerId}-${e.date.slice(0, 7)}`] ? seed.addMonths(`${e.date.slice(0, 7)}-01`, 1).slice(0, 7) : e.statementPeriod }],
      invoices: [{ id: `fa-${id}`, supplier: e.supplier, number: 'À compléter', date: e.date, ht: e.amount, vat: 0, ttc: e.amount, category: e.ticketId ? 'Intervention' : 'Autre', lotId: e.lotId, ownerId: e.ownerId, payer: e.nature, funds: 'mandant', status: 'a_payer', paid: 0, source: e.ticketId ? 'incident' : 'import', ticketId: e.ticketId, expenseId: id, createdAt: seed.TODAY, history: [{ date: seed.TODAY, by, label: e.ticketId ? 'Créée à la clôture de l’incident · numéro et TVA à reprendre de la facture' : 'Créée depuis une photo de facture' }] }, ...s.invoices],
    }))
  },
  liveStep: 0,
  receiveNext: () => {
    const st = get()
    const next = extra.bankQueue[st.liveStep]
    if (!next) return null
    const e = st.echeances.find((x) => x.lotId === next.lotId && x.period === seed.PERIOD)
    if (!e) return null
    const amount = e.rent + e.charges - e.payments.reduce((a, p) => a + p.amount, 0)
    const t = st.tenants.find((x) => x.id === e.tenantId)!
    const now = new Date()
    const tx: BankTx = { id: `tx${++uid}`, time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`, label: `VIR SEPA ${t.lastName.toUpperCase()} ${t.firstName.charAt(0)}. LOYER OCT`, amount, tenantId: t.id, lotId: e.lotId, status: 'matched' }
    set((s) => ({ liveStep: s.liveStep + 1, bankFeed: [tx, ...s.bankFeed] }))
    get().recordPayment(e.id, { amount, date: seed.TODAY, mode: 'Virement' })
    return tx
  },
  updateTicket: (id, patch, log) =>
    set((s) => ({ tickets: s.tickets.map((t) => (t.id === id ? { ...t, ...patch, log: log ? [...t.log, { date: seed.TODAY, label: log }] : t.log } : t)) })),
  addTicket: (t) => {
    // Attribution automatique au responsable du logement (ou à son remplaçant pendant une absence)
    const st = get()
    const r = t.assigneeId ? { memberId: t.assigneeId } : responsibleFor(st, t.lotId, seed.TODAY)
    const name = (id?: string) => st.team.find((m) => m.id === id)?.name
    const log = r.memberId ? [...t.log, { date: seed.TODAY, label: `Attribué automatiquement à ${name(r.memberId)}${'replacing' in r && r.replacing ? ` (remplace ${name(r.replacing)})` : ''}` }] : t.log
    set((s) => ({ tickets: [{ ...t, assigneeId: r.memberId || undefined, log }, ...s.tickets] }))
    const lot = st.lots.find((l) => l.id === t.lotId)
    const b = st.buildings.find((x) => x.id === lot?.buildingId)
    get().notify({ role: 'agence', title: t.urgency === 'urgent' ? 'Incident urgent signalé' : 'Nouvel incident signalé', body: `${t.title} · ${b?.name ?? ''} ${lot?.number ?? ''}`.trim(), link: `/interventions?id=${t.id}`, tab: 'accueil', ticketId: t.id })
    if (t.reportedBy === 'Locataire' && lot?.tenantId) get().notify({ role: 'locataire', to: lot.tenantId, title: 'Demande bien reçue', body: `Votre agence a reçu votre signalement « ${t.title} ».`, tab: 'demandes', ticketId: t.id })
  },
  setTicketStage: (id, stage, patch, log) => {
    const st = get()
    const t = st.tickets.find((x) => x.id === id)
    if (!t) return
    const lot = st.lots.find((l) => l.id === t.lotId)
    const label = log ?? `Statut : ${TICKET_STAGE[stage].agency}`
    st.updateTicket(id, { ...patch, stage }, label)
    const next = { ...t, ...patch }
    const iv = next.intervention
    const pv = st.providers.find((p) => p.id === iv?.providerId)
    const when = iv ? `${new Date(iv.date + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} à ${iv.time.replace(':', ' h ')}` : ''
    const tenant = lot?.tenantId ?? undefined
    const owner = lot?.ownerId
    const q = next.chosen !== undefined ? next.quotes?.[next.chosen] : undefined
    const n = get().notify
    if ((stage === 'qualifier' || stage === 'pris') && t.stage === 'nouveau' && tenant) n({ role: 'locataire', to: tenant, title: 'Demande prise en charge', body: `Votre agence s’occupe de « ${t.title} ».`, tab: 'demandes', ticketId: id })
    if (stage === 'validation' && owner && q) n({ role: 'proprietaire', to: owner, title: 'Un devis attend votre validation', body: `${q.supplier} · ${q.amount.toLocaleString('fr-FR')} € pour « ${t.title} »`, tab: 'accueil', ticketId: id })
    if (stage === 'programme' && iv) {
      if (tenant) n({ role: 'locataire', to: tenant, title: 'Intervention programmée', body: `${pv?.company ?? 'Un prestataire'} passera ${when}.`, tab: 'demandes', ticketId: id })
      if (owner) n({ role: 'proprietaire', to: owner, title: 'Intervention programmée', body: `« ${t.title} » · ${when}`, tab: 'accueil', ticketId: id })
    }
    if (stage === 'resolu') {
      if (tenant) n({ role: 'locataire', to: tenant, title: 'Intervention terminée', body: `Le problème « ${t.title} » est indiqué comme résolu. Dites-nous si tout va bien.`, tab: 'demandes', ticketId: id })
      if (owner) n({ role: 'proprietaire', to: owner, title: 'Intervention terminée', body: `« ${t.title} » est résolu.`, tab: 'accueil', ticketId: id })
    }
    if (stage === 'termine' && owner && next.invoice && next.invoice.payer !== 'agence') n({ role: 'proprietaire', to: owner, title: 'Facture ajoutée à votre relevé', body: `${next.invoice.amount.toLocaleString('fr-FR')} € · ${t.title}`, tab: 'accueil', ticketId: id })
  },
  updateProvider: (id, patch) => set((s) => ({ providers: s.providers.map((p) => (p.id === id ? { ...p, ...patch } : p)) })),
  createArtisanLink: (ticketId, providerId, share) => {
    const st = get()
    const token = `${ticketId}-${Math.random().toString(36).slice(2, 8)}`
    const by = st.team.find((m) => m.id === st.meId)?.name ?? 'Agence'
    set((s) => ({ artisanLinks: [{ token, ticketId, providerId, agencyId: 'maison-albane', createdAt: seed.TODAY, expiresAt: seed.addDays(seed.TODAY, 30), createdBy: by, status: 'actif', share }, ...s.artisanLinks.map((l) => (l.ticketId === ticketId && l.providerId === providerId && l.status === 'actif' ? { ...l, status: 'revoque' as const } : l))] }))
    const pv = st.providers.find((p) => p.id === providerId)
    st.updateTicket(ticketId, {}, `Lien d’intervention envoyé à ${pv?.company}${share.accessCode ? ' · code d’accès autorisé' : ''}${share.tenantContact ? ' · contact du locataire autorisé' : ''}`)
    return token
  },
  revokeArtisanLink: (token) => {
    const l = get().artisanLinks.find((x) => x.token === token)
    set((s) => ({ artisanLinks: s.artisanLinks.map((x) => (x.token === token ? { ...x, status: 'revoque' } : x)) }))
    if (l) get().updateTicket(l.ticketId, {}, 'Lien d’intervention désactivé')
  },
  artisanOpen: (token) => {
    const l = get().artisanLinks.find((x) => x.token === token)
    if (!l || l.openedAt) return
    set((s) => ({ artisanLinks: s.artisanLinks.map((x) => (x.token === token ? { ...x, openedAt: seed.TODAY } : x)) }))
    get().updateTicket(l.ticketId, {}, `Lien ouvert par ${get().providers.find((p) => p.id === l.providerId)?.company}`)
  },
  artisanQuote: (token, q) => {
    const st = get()
    const l = st.artisanLinks.find((x) => x.token === token)
    const t = st.tickets.find((x) => x.id === l?.ticketId)
    if (!l || !t) return
    const pv = st.providers.find((p) => p.id === l.providerId)!
    const quotes = [...(t.quotes ?? []), { supplier: pv.company, providerId: pv.id, amount: q.amount, delay: q.delay, file: q.file, notes: q.notes, lines: q.lines, date: seed.TODAY, status: 'recu' as const, source: 'portail' as const }]
    const keep = t.stage === 'validation' && t.approval?.status === 'demandee'
    st.setTicketStage(t.id, keep ? 'validation' : ['programme', 'en_cours', 'resolu', 'termine'].includes(t.stage) ? t.stage : 'devis', { quotes, chosen: t.chosen !== undefined && t.quotes?.[t.chosen]?.status !== 'refuse' ? t.chosen : quotes.length - 1, files: [...(t.files ?? []), { name: q.file, kind: 'devis', date: seed.TODAY }] }, `Devis déposé par ${pv.company} via son lien : ${q.amount.toLocaleString('fr-FR')} €`)
    st.addEvent({ date: seed.TODAY, lotId: t.lotId, kind: 'travaux', label: `Devis ${pv.company} · ${q.amount.toLocaleString('fr-FR')} € (${t.title})`, actor: pv.company })
    st.notify({ role: 'agence', feature: 'artisan_portal', title: 'Devis reçu de l’artisan', body: `${pv.company} · ${q.amount.toLocaleString('fr-FR')} € · ${t.title}`, link: `/interventions?id=${t.id}&tab=artisan`, tab: 'accueil', ticketId: t.id })
  },
  postIncidentMessage: (ticketId, from, to, text) => {
    const st = get()
    const t = st.tickets.find((x) => x.id === ticketId)
    if (!t) return
    const now = new Date()
    const at = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    st.updateTicket(ticketId, { thread: [...(t.thread ?? []), { id: `im${++uid}`, from, to, text, date: seed.TODAY, at, seq: t.log.length }] })
    const lot = st.lots.find((l) => l.id === t.lotId)
    if (from !== 'agence') st.notify({ role: 'agence', title: from === 'locataire' ? 'Message du locataire' : 'Message de l’artisan', body: `${t.title} · « ${text.slice(0, 70)} »`, link: `/interventions?id=${t.id}`, tab: 'accueil', ticketId: t.id })
    if (from !== 'locataire' && (to === 'locataire' || to === 'tous') && lot?.tenantId) st.notify({ role: 'locataire', to: lot.tenantId, title: 'Nouveau message sur votre demande', body: text.slice(0, 90), tab: 'demandes', ticketId: t.id })
  },
  setTenantSlots: (ticketId, slots) => {
    const st = get()
    const t = st.tickets.find((x) => x.id === ticketId)
    if (!t) return
    st.updateTicket(ticketId, { tenantSlots: slots }, `Disponibilités du locataire : ${slots.length} créneau(x)`)
    st.notify({ role: 'agence', title: 'Disponibilités du locataire reçues', body: `${t.title} · ${slots.length} créneau(x) proposé(s)`, link: `/interventions?id=${t.id}`, tab: 'accueil', ticketId: t.id })
  },
  sendToArtisan: (ticketId, providerId, share, message) => {
    const st = get()
    const t = st.tickets.find((x) => x.id === ticketId)!
    const pv = st.providers.find((p) => p.id === providerId)
    const token = st.createArtisanLink(ticketId, providerId, share)
    get().postIncidentMessage(ticketId, 'agence', 'artisan', message?.trim() || `Bonjour, nous vous confions cette intervention. Merci de nous transmettre votre devis et de choisir un créneau parmi les disponibilités du locataire.`)
    get().updateTicket(ticketId, {}, `Lien envoyé par SMS et e-mail à ${pv?.company} (envoi simulé)`)
    if (['nouveau', 'qualifier', 'pris'].includes(t.stage)) get().setTicketStage(ticketId, 'devis', undefined, `Intervention confiée à ${pv?.company} : devis et créneau demandés`)
    const lot = st.lots.find((l) => l.id === t.lotId)
    if (lot?.tenantId) get().notify({ role: 'locataire', to: lot.tenantId, title: 'Un artisan a été contacté', body: `${pv?.company} va vous proposer un rendez-vous parmi vos disponibilités.`, tab: 'demandes', ticketId })
    return token
  },
  declareInsurance: (ticketId, insurerId, holder, policy) => {
    const st = get()
    const t = st.tickets.find((x) => x.id === ticketId)!
    const ins = extra.insurers.find((i) => i.id === insurerId)
    const token = `sin-${ticketId}-${Math.random().toString(36).slice(2, 7)}`
    const docs: InsuranceClaim['docs'] = [{ name: `declaration_sinistre_${ticketId}.pdf`, kind: 'constat', date: seed.TODAY, from: 'agence' }, ...Array.from({ length: t.photos ?? 0 }, (_, i) => ({ name: `photo_${i + 1}.jpg`, kind: 'photo' as const, date: t.reported, from: 'agence' as const })), ...(t.quotes ?? []).filter((q) => q.status !== 'refuse').map((q) => ({ name: q.file ?? `devis_${q.supplier}.pdf`, kind: 'devis' as const, date: q.date ?? seed.TODAY, from: 'agence' as const }))]
    st.updateTicket(ticketId, { insurance: { token, insurerId, holder, policy, status: 'declare', createdAt: seed.TODAY, docs } }, `Sinistre déclaré à ${ins?.name} (assurance ${holder === 'locataire' ? 'du locataire' : holder === 'proprietaire' ? 'du propriétaire' : 'de l’immeuble'}) · lien sécurisé envoyé (simulé)`)
    get().postIncidentMessage(ticketId, 'agence', 'assurance', `Bonjour, nous vous déclarons ce sinistre pour le compte de notre ${holder === 'locataire' ? 'locataire' : 'mandant'}. Vous trouverez le descriptif, les photos et les devis dans ce dossier.`)
    const lot = st.lots.find((l) => l.id === t.lotId)
    if (holder === 'locataire' && lot?.tenantId) get().notify({ role: 'locataire', to: lot.tenantId, title: 'Votre assurance a été prévenue', body: `${ins?.name} a reçu le dossier « ${t.title} ».`, tab: 'demandes', ticketId })
    return token
  },
  followByInsurer: (ticketId, f) => {
    const st = get()
    const t = st.tickets.find((x) => x.id === ticketId)
    if (!t) return
    const lot = st.lots.find((l) => l.id === t.lotId)
    const holder = extra.HOLDER_LABEL[f.holder].toLowerCase()
    st.updateTicket(ticketId, { stage: t.stage === 'nouveau' || t.stage === 'qualifier' ? 'pris' : t.stage, handledBy: 'assurance', insurerFollow: { holder: f.holder, insurer: f.insurer, claimNumber: f.claimNumber, since: seed.TODAY } }, `Géré par l’${holder}${f.insurer ? ` (${f.insurer})` : ''} · l’agence suit la résolution`)
    if (f.message) get().postIncidentMessage(ticketId, 'agence', 'locataire', f.message)
    if (lot?.ownerId) get().notify({ role: 'proprietaire', to: lot.ownerId, title: 'Incident géré par l’assurance', body: `« ${t.title} » · ${extra.HOLDER_LABEL[f.holder]}. Votre agence suit la résolution.`, tab: 'accueil', ticketId })
  },
  tenantResolvedFollow: (ticketId, note) => {
    const st = get()
    const t = st.tickets.find((x) => x.id === ticketId)
    if (!t || !t.insurerFollow) return
    const lot = st.lots.find((l) => l.id === t.lotId)
    const b = st.buildings.find((x) => x.id === lot?.buildingId)
    st.updateTicket(ticketId, { stage: 'termine', insurerFollow: { ...t.insurerFollow, closedBy: 'locataire', closedAt: seed.TODAY, summary: note } }, `Le locataire indique que le problème est résolu${note ? ` : « ${note} »` : ''} · incident clôturé`)
    st.addEvent({ date: seed.TODAY, lotId: t.lotId, kind: 'travaux', label: `${t.title} · résolu (géré par l’assurance)`, actor: 'Locataire' })
    st.notify({ role: 'agence', title: 'Incident clôturé par le locataire', body: `${t.title} · ${b?.name ?? ''} ${lot?.number ?? ''} · géré par l’assurance. Ajoutez la facture ou les justificatifs si besoin.`.trim(), link: `/interventions?id=${t.id}`, tab: 'accueil', ticketId })
    if (lot?.ownerId) st.notify({ role: 'proprietaire', to: lot.ownerId, title: 'Incident résolu', body: `« ${t.title} » est résolu (géré par l’assurance).`, tab: 'accueil', ticketId })
  },
  closeFollow: (ticketId, c) => {
    const st = get()
    const t = st.tickets.find((x) => x.id === ticketId)
    if (!t || !t.insurerFollow) return
    const lot = st.lots.find((l) => l.id === t.lotId)!
    const already = t.stage === 'termine'
    const f = t.insurerFollow
    const next: InsurerFollow = { ...f, claimNumber: c.claimNumber || f.claimNumber, closedBy: f.closedBy ?? 'agence', closedAt: f.closedAt ?? seed.TODAY, summary: f.closedBy === 'locataire' ? f.summary : c.summary || f.summary, docs: [...(f.docs ?? []), ...c.docs] }
    const files = [...(t.files ?? []), ...c.docs.map((d) => ({ name: d.name, kind: d.kind === 'facture' ? ('facture' as const) : ('autre' as const), date: d.date }))]
    if (c.expense) st.addExpense({ lotId: t.lotId, ownerId: lot.ownerId, label: t.title, supplier: c.expense.supplier, amount: c.expense.amount, date: seed.TODAY, nature: c.expense.payer, ticketId })
    const what = [c.docs.length ? `${c.docs.length} justificatif${c.docs.length > 1 ? 's' : ''}` : '', c.expense ? `dépense ${c.expense.amount.toLocaleString('fr-FR')} €` : ''].filter(Boolean).join(' · ')
    st.updateTicket(ticketId, { stage: 'termine', insurerFollow: next, files, ...(c.expense ? { cost: c.expense.amount } : {}) }, already ? `Dossier complété${what ? ` · ${what}` : ''}` : `Clôturé par l’agence (géré par l’assurance)${what ? ` · ${what}` : ''}${c.summary ? ` · ${c.summary}` : ''}`)
    if (!already) {
      st.addEvent({ date: seed.TODAY, lotId: t.lotId, kind: 'travaux', label: `${t.title} · clôturé (géré par l’assurance)`, actor: 'Agence' })
      if (lot.tenantId) st.notify({ role: 'locataire', to: lot.tenantId, title: 'Demande clôturée', body: `Votre agence a clôturé « ${t.title} ».`, tab: 'demandes', ticketId })
    }
  },
  updateClaim: (ticketId, patch, log, by) => {
    const st = get()
    const t = st.tickets.find((x) => x.id === ticketId)
    if (!t?.insurance) return
    st.updateTicket(ticketId, { insurance: { ...t.insurance, ...patch } }, log)
    if (by === 'assurance') st.notify({ role: 'agence', feature: 'insurance_claims', title: 'Mise à jour de l’assurance', body: `${t.title} · ${log}`, link: `/interventions?id=${ticketId}`, tab: 'accueil', ticketId })
  },
  bookSlot: (ticketId, providerId, date, time, instructions) => {
    const st = get()
    const t = st.tickets.find((x) => x.id === ticketId)!
    const pv = st.providers.find((p) => p.id === providerId)
    const tenant = st.tenants.find((x) => x.id === st.lots.find((l) => l.id === t.lotId)?.tenantId)
    const link = st.artisanLinks.find((l) => l.ticketId === ticketId && l.providerId === providerId && l.status === 'actif')
    const rescheduled = t.stage === 'programme' || t.stage === 'en_cours'
    st.setTicketStage(ticketId, 'programme', { slotProposal: t.slotProposal ? { ...t.slotProposal, status: t.slotProposal.date === date && t.slotProposal.time === time ? 'acceptee' : 'refusee' } : undefined, intervention: { providerId, technician: pv?.contact, date, time, onSite: tenant ? `${tenant.firstName} ${tenant.lastName} (locataire)` : undefined, instructions, shareAccess: link?.share.accessCode, postponed: rescheduled ? (t.intervention?.postponed ?? 0) + 1 : t.intervention?.postponed } }, `${rescheduled ? 'Rendez-vous déplacé' : 'Rendez-vous confirmé'} : ${pv?.company} · ${new Date(date + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} à ${time.replace(':', ' h ')} · artisan prévenu sur son lien`)
  },
  artisanSlot: (token, p) => {
    const st = get()
    const l = st.artisanLinks.find((x) => x.token === token)
    const t = st.tickets.find((x) => x.id === l?.ticketId)
    if (!l || !t) return
    const pv = st.providers.find((x) => x.id === l.providerId)!
    const when = `${new Date(p.date + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} à ${p.time.replace(':', ' h ')}`
    st.updateTicket(t.id, { slotProposal: { providerId: pv.id, date: p.date, time: p.time, note: p.note, status: 'proposee', at: seed.TODAY } }, `Créneau proposé par ${pv.company} : ${when}`)
    st.notify({ role: 'agence', feature: 'artisan_portal', title: 'Créneau proposé par l’artisan', body: `${pv.company} · ${when} · ${t.title}`, link: `/interventions?id=${t.id}&tab=artisan`, tab: 'accueil', ticketId: t.id })
  },
  artisanDone: (token, r) => {
    const st = get()
    const l = st.artisanLinks.find((x) => x.token === token)
    const t = st.tickets.find((x) => x.id === l?.ticketId)
    if (!l || !t) return
    const pv = st.providers.find((x) => x.id === l.providerId)!
    const files = [...(t.files ?? []), ...Array.from({ length: r.photos }, (_, i) => ({ name: `fin_travaux_${i + 1}.jpg`, kind: 'photo' as const, date: seed.TODAY })), ...(r.invoice ? [{ name: r.invoice.file, kind: 'facture' as const, date: seed.TODAY }] : [])]
    st.setTicketStage(t.id, 'resolu', { artisanReport: { providerId: pv.id, date: seed.TODAY, note: r.note, photos: r.photos, invoice: r.invoice }, resolution: r.note || t.resolution, files }, `Fin des travaux signalée par ${pv.company} via son lien · ${r.photos} photo(s)${r.invoice ? ` · facture ${r.invoice.amount.toLocaleString('fr-FR')} €` : ''}`)
    st.notify({ role: 'agence', feature: 'artisan_portal', title: 'Travaux terminés · clôture à valider', body: `${pv.company}${r.invoice ? ` · facture ${r.invoice.amount.toLocaleString('fr-FR')} €` : ''} · ${t.title}`, link: `/interventions?id=${t.id}`, tab: 'accueil', ticketId: t.id })
  },
  answerSlot: (ticketId, ok) => {
    const st = get()
    const t = st.tickets.find((x) => x.id === ticketId)
    const p = t?.slotProposal
    if (!t || !p) return
    const pv = st.providers.find((x) => x.id === p.providerId)
    if (!ok) {
      st.updateTicket(ticketId, { slotProposal: { ...p, status: 'refusee' } }, `Créneau de ${pv?.company} refusé · un autre créneau est demandé`)
      return
    }
    const tenant = st.tenants.find((x) => x.id === st.lots.find((l) => l.id === t.lotId)?.tenantId)
    const link = st.artisanLinks.find((l) => l.ticketId === ticketId && l.providerId === p.providerId && l.status === 'actif')
    st.setTicketStage(ticketId, 'programme', { slotProposal: { ...p, status: 'acceptee' }, intervention: { providerId: p.providerId, technician: pv?.contact, date: p.date, time: p.time, onSite: tenant ? `${tenant.firstName} ${tenant.lastName} (locataire)` : undefined, instructions: p.note, shareAccess: link?.share.accessCode } }, `Créneau confirmé : ${pv?.company} · ${new Date(p.date + 'T12:00:00').toLocaleDateString('fr-FR')} à ${p.time.replace(':', ' h ')} · artisan prévenu sur son lien (SMS simulé)`)
  },
  addProvider: (p) => {
    const id = `pv${++uid}`
    set((s) => ({ providers: [...s.providers, { ...p, id }] }))
    return id
  },
  notify: (n) => {
    const full: Notif = { ...n, id: `n${++uid}`, at: 'À l’instant', read: false }
    set((s) => ({ notifications: [full, ...s.notifications], lockNotif: full }))
  },
  readNotif: (id) => set((s) => ({ notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)) })),
  readAllNotifs: (role, to) => set((s) => ({ notifications: s.notifications.map((n) => (n.role === role && (!to || !n.to || n.to === to) ? { ...n, read: true } : n)) })),
  lockNotif: null,
  setLockNotif: (n) => set({ lockNotif: n }),
  createPropertyFromVisit: (v, o) => {
    const st = get()
    const by = st.team.find((m) => m.id === st.meId)?.name ?? 'Camille Rinaldi'
    const norm = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9@.]/g, '')
    // Propriétaire : pas de doublon (même e-mail ou même nom)
    const found = st.owners.find((x) => (o.email && norm(x.email) === norm(o.email)) || norm(x.name) === norm(o.name))
    let ownerId = found?.id ?? ''
    if (!found) {
      ownerId = `o-new${++uid}`
      const mandateId = `m-new${uid}`
      set((s) => ({
        owners: [...s.owners, { id: ownerId, kind: 'personne', name: o.name, email: o.email ?? '', phone: o.phone ?? '', address: 'À compléter', nationality: '—', iban: 'À compléter', mandateId, since: seed.TODAY, hue: (uid * 53) % 360, portal: false, origin: 'Créé depuis une visite' }],
        mandates: [...s.mandates, { id: mandateId, ref: `MG-2026-${String(uid).padStart(3, '0')}`, ownerId, signedAt: seed.TODAY, rate: v.rate || 6, base: 'hc_encaisse', fees: [], exceptions: [], reversementDay: 10, vat: 20 }],
        reversements: [...s.reversements, { ownerId, period: seed.PERIOD, status: 'a_verifier', previousBalance: 0, adjustments: [] }],
      }))
    }
    const P = v.property
    let buildingId = P.buildingId
    if (!buildingId) {
      const same = get().buildings.find((b) => norm(b.name) === norm(P.buildingName))
      buildingId = same?.id ?? get().addBuilding({ name: P.buildingName, address: P.address, quartier: P.quartier, built: 2000, floors: Math.max((P.floor ?? 0) + 1, 4), perFloor: 3, regime: 'libre', syndic: 'À renseigner' })
    }
    const existing = get().lots.find((l) => l.buildingId === buildingId && l.number === P.unit)
    const FIN_LABEL = { rent: 'Loyer', charges: 'Charges', deposit: 'Dépôt de garantie', rate: 'Honoraires', leaseType: 'Type de bail', availability: 'Disponibilité' } as const
    const toValidate = (Object.entries(v.fin ?? {}) as [keyof typeof FIN_LABEL, string][]).filter(([, st]) => st !== 'confirme').map(([k]) => FIN_LABEL[k])
    const details = { bedrooms: P.bedrooms, bathrooms: P.bathrooms, toilets: P.toilets, kitchen: P.kitchen, furnished: P.furnished, condition: v.condition, equipments: v.equipments, deposit: v.deposit, availability: v.availability, notes: v.notesPublic, visitId: v.id, photos: v.photos.length, highlights: v.highlights, docsMissing: v.docsMissing, chargesKind: v.chargesKind, leaseType: v.leaseType, leaseDuration: v.leaseDuration, conditions: v.conditions, works: v.works || undefined, toValidate, buildingInfo: P.buildingInfo }
    const type = (P.type && /pi[eè]ces|Studio/i.test(P.type) ? P.type : `${P.rooms ?? 3} pièces`) as Lot['type']
    const lotId = existing?.id ?? get().addLot({ buildingId, number: P.unit, floor: P.floor ?? (parseInt(P.unit) || 0), type, rooms: P.rooms ?? 3, surface: P.surface ?? 80, ownerId, tenantId: null, leaseId: null, rent: v.rent ?? 0, charges: v.charges ?? 0, status: 'preparation', annexes: P.annexes ?? [], view: 'Ville', vacantSince: seed.TODAY, regime: P.regime ?? 'libre', regimeCheck: { status: 'suggere', basis: 'Bien créé depuis une visite : régime à confirmer' }, details })
    if (existing) get().updateLot(existing.id, { status: existing.tenantId ? existing.status : 'preparation', details, rent: v.rent ?? existing.rent, charges: v.charges ?? existing.charges })
    get().addEvent({ date: seed.TODAY, lotId, ownerId, kind: 'systeme', label: `Fiche du bien créée depuis la visite du ${new Date(v.date + 'T12:00:00').toLocaleDateString('fr-FR')} · ${v.photos.length} photo(s)`, actor: by })
    get().addDocument({ lotId, ownerId, kind: 'Fiche de visite', name: `Fiche de visite · ${P.buildingName} ${P.unit}`, date: seed.TODAY, size: '1 Mo', status: 'genere' })
    set((s) => ({ visits: s.visits.map((x) => (x.id === v.id ? { ...x, lotId } : x)) }))
    get().notify({ role: 'agence', title: 'Fiche du bien créée', body: `${P.buildingName} ${P.unit} est visible sur la carte · En préparation`, link: `/biens/${lotId}`, tab: 'carte' })
    return { lotId, buildingId, ownerId }
  },
  postMessage: (personId, kind, msg) =>
    set((s) => {
      const id = `th-${personId}`
      const full = { ...msg, id: `tm${++uid}` }
      const exists = s.threads.find((t) => t.id === id)
      const lotId = kind === 'locataire' ? s.tenants.find((t) => t.id === personId)?.lotId ?? undefined : undefined
      const next = exists
        ? s.threads.map((t) => (t.id === id ? { ...t, messages: [...t.messages, full], unread: msg.from === 'contact' ? t.unread + 1 : t.unread } : t))
        : [...s.threads, { id, kind, personId, lotId, unread: msg.from === 'contact' ? 1 : 0, messages: [full] }]
      const moved = next.find((t) => t.id === id)!
      return { threads: [moved, ...next.filter((t) => t.id !== id)] }
    }),
  readThread: (id) => set((s) => ({ threads: s.threads.map((t) => (t.id === id ? { ...t, unread: 0 } : t)) })),
  setReminderRule: (id, patch) => set((s) => ({ reminderRules: s.reminderRules.map((r) => (r.id === id ? { ...r, ...patch } : r)) })),
  toggleRule: (level, patch) => set((s) => ({ relanceRules: s.relanceRules.map((r) => (r.level === level ? { ...r, ...patch } : r)) })),
  readMessage: (id) => set((s) => ({ messages: s.messages.map((m) => (m.id === id ? { ...m, unread: false } : m)) })),
  archiveMessage: (id) => set((s) => ({ messages: s.messages.filter((m) => m.id !== id) })),
  done: [],
  markDone: (id) => set((s) => ({ done: [...s.done, id] })),
  toasts: [],
  cmdOpen: false,
  tenantDrawer: null,
  theme: (() => {
    const t = document.documentElement.dataset.theme
    if (t === 'dark' || t === 'light') return t
    try {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
    } catch {
      return 'light'
    }
  })(),
  sidebarCollapsed: false,

  toast: (t) => {
    const id = ++toastId
    set((s) => ({ toasts: [...s.toasts, { ...t, id }] }))
    setTimeout(() => get().dismissToast(id), 4800)
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  setCmdOpen: (v) => set({ cmdOpen: v }),
  openTenant: (id) => set({ tenantDrawer: id }),
  toggleTheme: () => {
    const next = get().theme === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    try {
      localStorage.setItem('locmate-theme', next)
    } catch {}
    set({ theme: next })
  },
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),

  recordPayment: (echeanceId, p) => {
    const e = get().echeances.find((x) => x.id === echeanceId)
    if (!e) return
    set((s) => ({
      echeances: s.echeances.map((x) => (x.id === echeanceId ? { ...x, payments: [...x.payments, { ...p, confirmed: p.confirmed ?? false }] } : x)),
    }))
    get().addEvent({ date: p.date, lotId: e.lotId, tenantId: e.tenantId, kind: 'paiement', label: p.confirmed ? `Encaissement confirmé par relevé — ${p.amount.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} €` : `Règlement déclaré — ${p.amount.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} € (${p.mode.toLowerCase()}) · à confirmer au prochain relevé`, actor: p.confirmed ? 'LocMate' : 'Camille Rinaldi' })
    get().notify({ role: 'locataire', to: e.tenantId, title: 'Paiement enregistré', body: `Votre règlement de ${p.amount.toLocaleString('fr-FR')} € a bien été pris en compte.`, tab: 'accueil' })
  },

  runAutoRelances: () => {
    const st = get()
    let sent = 0
    const ids = [...new Set(st.echeances.filter((e) => e.due <= seed.TODAY && e.payments.reduce((a, p) => a + p.amount, 0) < e.rent + e.charges).map((e) => e.tenantId))]
    for (const id of ids) {
      const r = relanceState(get().echeances, id, get().relanceRules, seed.TODAY, statementCoverage(get().bankStatements, get().statementFrequency).coveredUntil)
      if (!r?.isDue || !r.next || r.next.mode !== 'auto' || r.next.channel !== 'app') continue
      const text = get().fillTemplate(relanceTemplateId(r.next.level), tenantVars(ctxOf(get()), id, { amount: r.owed }))
      get().sendRelance({ tenantId: id, level: r.next.level, date: seed.TODAY, subject: r.next.label, amount: r.owed, channel: 'E-mail', auto: true, text })
      sent++
    }
    return sent
  },
  sendRelance: (r) => {
    // Garde-fou : jamais de relance si le locataire ne doit plus rien (paiement déjà enregistré)
    const owed = get().echeances.filter((e) => e.tenantId === r.tenantId && e.due <= seed.TODAY).reduce((a, e) => a + Math.max(0, e.rent + e.charges - e.payments.reduce((x, p) => x + p.amount, 0)), 0)
    if (owed <= 0) {
      get().toast({ title: 'Relance non envoyée', description: 'Ce locataire est à jour : un paiement couvre déjà son échéance.' })
      return
    }
    set((s) => ({
      relances: [...s.relances, { tenantId: r.tenantId, level: r.level, date: r.date, subject: r.subject, amount: r.amount, channel: r.channel, auto: r.auto, id: `r${++uid}` }],
      echeances: s.echeances.map((e) =>
        e.tenantId === r.tenantId && e.payments.reduce((a, p) => a + p.amount, 0) < e.rent + e.charges && e.due <= seed.TODAY
          ? { ...e, relanceLevel: Math.max(e.relanceLevel, r.level) }
          : e,
      ),
    }))
    const t = get().tenants.find((x) => x.id === r.tenantId)
    // La relance part avec sa lettre en PDF et l'avis d'échéance de chaque période impayée, rangés dans les documents du locataire
    const attachments = relanceAttachments(get(), r.tenantId, r.subject, r.date)
    const docs = get().documents
    attachments.forEach((a) => {
      const e = a.echeanceId ? get().echeances.find((x) => x.id === a.echeanceId) : undefined
      if (a.kind === 'avis' && docs.some((d) => d.tenantId === r.tenantId && d.name === a.name)) return
      get().addDocument({ name: a.name, kind: a.kind === 'avis' ? 'Avis d’échéance' : 'Relance', lotId: e?.lotId ?? t?.lotId ?? '', tenantId: r.tenantId, date: r.date, size: a.kind === 'avis' ? '120 Ko' : '95 Ko', status: 'envoye' })
    })
    get().addEvent({ date: r.date, lotId: t?.lotId ?? undefined, tenantId: r.tenantId, kind: 'relance', label: `${r.subject} — envoyée par ${r.channel.toLowerCase()} · ${attachments.length} PDF joint${attachments.length > 1 ? 's' : ''}`, actor: r.auto ? 'LocMate · règle automatique' : 'Camille Rinaldi' })
    if (r.channel !== 'Courrier') get().postMessage(r.tenantId, 'locataire', { from: 'agence', type: 'relance', text: r.text ?? `${r.subject} : ${r.amount.toLocaleString('fr-FR')} € restent dus. Merci de régulariser dès que possible.`, date: seed.TODAY, at: 'À l’instant', meta: { level: r.level, amount: r.amount, subject: r.subject, attachments } })
  },

  createLease: (d) => {
    const tenantId = d.existingTenantId ?? `t${++uid}`
    const leaseId = `l${++uid}`
    const lot = get().lots.find((l) => l.id === d.lotId)!
    // Bail paramétré : dernier jour inclus (36 mois au 15/10/2026 → 14/10/2029), comme l'échéancier
    const end = d.terms ? seed.addDays(seed.addMonths(d.start, d.months), -1) : seed.addMonths(d.start, d.months)
    const ref = `BL-2026-${String(uid).padStart(4, '0')}`
    const prev = d.existingTenantId ? get().tenants.find((t) => t.id === d.existingTenantId) : undefined
    const tenant: Tenant = { ...(prev ?? {}), ...d.tenant, id: tenantId, lotId: d.lotId, hue: prev?.hue ?? 160, insuranceExpiry: prev?.insuranceExpiry ?? seed.addMonths(d.start, 12), address: d.tenantAddress ?? prev?.address }
    const lease: Lease = {
      id: leaseId,
      ref,
      lotId: d.lotId,
      tenantId,
      ownerId: lot.ownerId,
      regime: d.regime,
      start: d.start,
      end,
      months: d.months,
      rent: d.rent,
      charges: d.charges,
      deposit: d.deposit,
      paymentDay: d.paymentDay,
      indexation: d.indexation,
      status: d.status ?? 'signature',
      contract: d.contract,
      terms: d.terms ? { ...d.terms, audit: [...d.terms.audit, { at: new Date().toISOString(), by: get().team.find((m) => m.id === get().meId)?.name ?? 'Camille Rinaldi', action: d.status === 'a_controler' ? 'Bail créé · à contrôler' : 'Bail contrôlé et envoyé pour signature' }] } : undefined,
    }
    // Bail futur (date différée) : le bien garde son bail en cours jusqu'à l'activation
    const deferred = !!d.terms?.deferred
    set((s) => ({
      tenants: [...s.tenants.filter((t) => t.id !== tenantId), { ...tenant, insuranceExpiry: d.terms?.insuranceExpiry ?? tenant.insuranceExpiry, lotId: deferred || prev ? (prev?.lotId ?? null) : d.lotId }],
      leases: [...s.leases, lease],
      lots: deferred ? s.lots : s.lots.map((l) => (l.id === d.lotId ? { ...l, status: 'signature', tenantId, leaseId, rent: d.rent, charges: d.charges } : l)),
      documents: [{ id: `d${++uid}`, name: `Bail ${ref} — ${tenant.lastName || tenant.firstName}`, kind: 'Bail', lotId: d.lotId, ownerId: lot.ownerId, tenantId, leaseId, date: seed.TODAY, size: d.contract ? '8 pages · .docx' : '248 Ko', status: d.contract && d.status === 'a_controler' ? 'a_valider' : d.contract ? 'genere' : 'envoye' }, ...s.documents],
    }))
    get().addEvent({ date: seed.TODAY, lotId: d.lotId, tenantId, ownerId: lot.ownerId, kind: 'bail', label: `Bail ${ref} généré et envoyé pour signature électronique`, actor: 'Camille Rinaldi' })
    return leaseId
  },

  validateLease: (leaseId) => {
    const l = get().leases.find((x) => x.id === leaseId)!
    set((s) => ({
      leases: s.leases.map((x) => (x.id === leaseId ? { ...x, status: 'signature', terms: x.terms ? { ...x.terms, audit: [...x.terms.audit, { at: new Date().toISOString(), by: s.team.find((m) => m.id === s.meId)?.name ?? 'Camille Rinaldi', action: 'Bail contrôlé et envoyé pour signature' }], validatedBy: s.team.find((m) => m.id === s.meId)?.name, validatedAt: new Date().toISOString() } : undefined } : x)),
      documents: s.documents.map((d) => (d.name.includes(l.ref) ? { ...d, status: 'envoye' } : d)),
    }))
    get().addEvent({ date: seed.TODAY, lotId: l.lotId, tenantId: l.tenantId, kind: 'bail', label: `Bail ${l.ref} validé et envoyé pour signature`, actor: 'Camille Rinaldi' })
  },

  signLease: (leaseId) => {
    const l = get().leases.find((x) => x.id === leaseId)!
    const by = get().team.find((m) => m.id === get().meId)?.name ?? 'Camille Rinaldi'
    // Activation : échéancier validé, dépôt initial à appeler, version 1 ; un bail remplacé est clôturé (historique conservé)
    const terms = l.terms
      ? {
          ...l.terms,
          schedule: l.terms.schedule.map((x) => ({ ...x, status: 'validee' as const })),
          depositHistory: l.terms.depositHistory.length ? l.terms.depositHistory : [{ date: l.start, label: 'Dépôt de garantie initial', target: l.deposit, held: 0, toCall: l.deposit, status: 'a_appeler' as const, by }],
          audit: [...l.terms.audit, { at: new Date().toISOString(), by, action: 'Bail signé et activé' }],
          version: 1,
        }
      : undefined
    const replaced = l.terms?.replacesLeaseId
    set((s) => ({
      leases: s.leases.map((x) => (x.id === leaseId ? { ...x, status: 'actif', terms } : x.id === replaced ? { ...x, status: 'termine', end: seed.addDays(l.start, -1) } : x)),
      lots: s.lots.map((x) => (x.id === l.lotId ? { ...x, status: 'loue', tenantId: l.tenantId, leaseId: l.id } : x)),
      tenants: s.tenants.map((t) => (t.id === l.tenantId ? { ...t, lotId: l.lotId } : t)),
      documents: s.documents.map((d) => (d.name.includes(l.ref) ? { ...d, status: 'signe' } : d)),
    }))
    get().addEvent({ date: seed.TODAY, lotId: l.lotId, tenantId: l.tenantId, kind: 'bail', label: `Bail ${l.ref} signé par toutes les parties`, actor: 'Signature électronique' })
  },

  addOwner: (o) => {
    const id = `o-new${++uid}`
    const mandateId = `m-new${uid}`
    set((s) => ({
      owners: [...s.owners, { id, kind: o.kind, name: o.name, email: o.email ?? '', phone: o.phone ?? '', address: o.address || 'À compléter', nationality: '—', iban: 'À compléter', mandateId, since: seed.TODAY, hue: (uid * 53) % 360, portal: false, origin: 'Créé depuis la fiche d’un bien' }],
      mandates: [...s.mandates, { id: mandateId, ref: `MG-2026-${String(uid).padStart(3, '0')}`, ownerId: id, signedAt: seed.TODAY, rate: o.rate ?? 6, base: 'hc_encaisse', fees: [], exceptions: [], reversementDay: 10, vat: 20 }],
      reversements: [...s.reversements, { ownerId: id, period: seed.PERIOD, status: 'a_verifier', previousBalance: 0, adjustments: [] }],
    }))
    return id
  },
  createProperty: (d) => {
    const st = get()
    const by = st.team.find((m) => m.id === st.meId)?.name ?? 'Camille Rinaldi'
    const at = new Date().toISOString()
    const buildingId = d.buildingId ?? st.addBuilding({ name: d.buildingName.trim(), address: d.address.trim(), quartier: d.quartier, built: d.built ?? 2000, floors: Math.max(d.floor ?? 1, 4), perFloor: 2, regime: d.sector, syndic: 'À renseigner' })
    const here = st.lots.filter((l) => l.buildingId === buildingId)
    // Numéro non saisi : numéro provisoire, signalé « à confirmer » dans la fiche
    const number = d.number?.trim().toUpperCase() || `L${here.length + 1}`
    const rooms = d.rooms ?? (d.kind === 'studio' ? 1 : d.kind === 'parking' || d.kind === 'cave' ? 1 : 3)
    const sheet: PropertySheet = { kind: d.kind, ...(d.number?.trim() ? {} : { numberProvisional: true }), agency: true, ...d.sheet, history: [{ at, by, action: 'Création de la fiche', field: 'Secteur', after: DEFAULT_SECTOR_CONFIG.sectors[d.sector].name }] }
    const status = d.status ?? 'vacant'
    const lotId = st.addLot({ buildingId, number, floor: d.floor ?? 0, type: lotTypeOf(d.kind, rooms), rooms, surface: d.surface ?? 0, ownerId: d.ownerId ?? '', tenantId: null, leaseId: null, rent: d.rent ?? (sheet.finance?.annuel ? Math.round(sheet.finance.annuel / 12) : 0), charges: d.charges ?? 0, status, annexes: annexLabels(sheet, []), view: 'Ville', vacantSince: status === 'vacant' ? seed.TODAY : undefined, regime: d.sector, regimeCheck: { status: 'confirme', basis: 'Choisi à la création de la fiche', by, at: seed.TODAY }, sheet })
    if (d.sheet?.migratedFrom) st.addDocument({ name: d.sheet.migratedFrom, kind: 'Bail', docType: 'ancien_bail', lotId, ownerId: d.ownerId, date: seed.TODAY, size: '1,2 Mo', status: 'recu' })
    st.addEvent({ date: seed.TODAY, lotId, ownerId: d.ownerId || undefined, kind: 'systeme', label: `Fiche du bien créée · ${number} · ${DEFAULT_SECTOR_CONFIG.sectors[d.sector].name}`, actor: by })
    return lotId
  },
  sectorConfig: structuredClone(DEFAULT_SECTOR_CONFIG),
  setSectorConfig: (c) => set({ sectorConfig: c }),
  resetSectorConfig: () => set({ sectorConfig: structuredClone(DEFAULT_SECTOR_CONFIG) }),
  editProperty: (lotId, p) => {
    const st = get()
    const lot = st.lots.find((l) => l.id === lotId)
    if (!lot) return
    const by = st.team.find((m) => m.id === st.meId)?.name ?? 'Camille Rinaldi'
    const at = new Date().toISOString()
    const prev = lot.sheet ?? {}
    const sheet: PropertySheet = { ...prev, ...p.sheet, ...(p.sheet?.finance ? { finance: { ...prev.finance, ...p.sheet.finance } } : {}) }
    const log: AuditEntry[] = []
    const cfg = st.sectorConfig
    const b = st.buildings.find((x) => x.id === lot.buildingId)
    if (p.lot?.regime !== undefined && p.lot.regime !== lot.regime) {
      const was = sectorOf(lot, b)
      const now = p.lot.regime === 'libre' || p.lot.regime === 'protege' || p.lot.regime === 'loi887' ? p.lot.regime : null
      log.push({ at, by, action: 'Secteur modifié', field: 'Secteur', before: was ? cfg.sectors[was].name : 'À compléter', after: now ? cfg.sectors[now].name : 'À compléter' })
    }
    if (p.lot?.ownerId !== undefined && p.lot.ownerId !== lot.ownerId) log.push({ at, by, action: 'Propriétaire modifié', field: 'Propriétaire', before: st.owners.find((o) => o.id === lot.ownerId)?.name ?? '—', after: st.owners.find((o) => o.id === p.lot!.ownerId)?.name ?? '—' })
    if (p.sheet?.finance && 'annuel' in p.sheet.finance && p.sheet.finance.annuel !== prev.finance?.annuel) log.push({ at, by, action: 'Loyer de référence modifié', field: 'Loyer annuel', before: prev.finance?.annuel ? `${prev.finance.annuel} €` : '—', after: p.sheet.finance.annuel ? `${p.sheet.finance.annuel} €` : '—' })
    if (log.length) sheet.history = [...(prev.history ?? []), ...log]
    if (p.lot?.number) sheet.numberProvisional = undefined
    const patch: Partial<Lot> = { ...p.lot, sheet }
    if (p.lot?.regime) patch.regimeCheck = { status: 'confirme', basis: 'Secteur choisi dans la fiche du bien', by, at: seed.TODAY }
    if (p.sheet && ('hasCave' in p.sheet || 'cave' in p.sheet || 'hasParking' in p.sheet || 'parking' in p.sheet)) patch.annexes = annexLabels(sheet, lot.annexes)
    if (p.sheet?.kind || p.lot?.rooms) patch.type = lotTypeOf(sheet.kind, p.lot?.rooms ?? lot.rooms)
    // Bien sans bail : le loyer affiché suit le loyer de référence de la fiche
    if (!lot.leaseId && p.sheet?.finance && ('annuel' in p.sheet.finance || 'chargesAnnuelles' in p.sheet.finance)) Object.assign(patch, { rent: Math.round((sheet.finance?.annuel ?? 0) / 12), charges: Math.round((sheet.finance?.chargesAnnuelles ?? 0) / 12) })
    set((s) => ({
      lots: s.lots.map((l) => (l.id === lotId ? { ...l, ...patch } : l)),
      buildings: p.building || p.info ? s.buildings.map((x) => (x.id === lot.buildingId ? { ...x, ...p.building, ...(p.info ? { info: { ...x.info, ...p.info } } : {}) } : x)) : s.buildings,
    }))
    log.forEach((e) => st.addEvent({ date: seed.TODAY, lotId, ownerId: lot.ownerId || undefined, kind: 'systeme', label: `${e.action} : ${e.before} → ${e.after}`, actor: by }))
  },
  duplicateProperty: (lotId, p) => {
    const st = get()
    const src = st.lots.find((l) => l.id === lotId)!
    const by = st.team.find((m) => m.id === st.meId)?.name ?? 'Camille Rinaldi'
    const s0 = src.sheet ?? {}
    // Repris : composition, caractéristiques, équipements, conditions de référence. Propres au lot : numéros, annexes, documents, historique.
    const sheet: PropertySheet = { ...structuredClone(s0), ref: undefined, lotCopro: p.lotCopro?.trim() || undefined, numberProvisional: undefined, hasCave: undefined, cave: undefined, hasParking: undefined, parking: undefined, pno: undefined, migratedFrom: undefined, history: [{ at: new Date().toISOString(), by, action: `Fiche dupliquée depuis le lot ${src.number}` }] }
    const id = st.addLot({ buildingId: src.buildingId, number: p.number.trim().toUpperCase(), floor: p.floor, type: src.type, rooms: src.rooms, surface: src.surface, ownerId: src.ownerId, tenantId: null, leaseId: null, rent: s0.finance?.annuel ? Math.round(s0.finance.annuel / 12) : src.rent, charges: s0.finance?.chargesAnnuelles ? Math.round(s0.finance.chargesAnnuelles / 12) : src.charges, status: 'vacant', annexes: [], view: src.view, vacantSince: seed.TODAY, regime: src.regime, regimeCheck: src.regimeCheck, sheet })
    st.addEvent({ date: seed.TODAY, lotId: id, ownerId: src.ownerId || undefined, kind: 'systeme', label: `Fiche créée par duplication du lot ${src.number}`, actor: by })
    return id
  },
  updateLeaseTerms: (leaseId, patch, a) => {
    const st = get()
    const l = st.leases.find((x) => x.id === leaseId)
    if (!l?.terms) return false
    const active = l.status === 'actif' || l.status === 'preavis' || l.status === 'signature'
    // Après activation, toute modification sensible exige un motif
    if (active && !a.reason?.trim()) return false
    const by = st.team.find((m) => m.id === st.meId)?.name ?? 'Camille Rinaldi'
    set((s) => ({ leases: s.leases.map((x) => (x.id === leaseId && x.terms ? { ...x, terms: { ...x.terms, ...patch, audit: [...x.terms.audit, { at: new Date().toISOString(), by, ...a }], version: x.terms.version + (active ? 1 : 0) } } : x)) }))
    return true
  },
  setReversementStatus: (ownerIds, status) =>
    set((s) => ({
      reversements: s.reversements.map((r) => (ownerIds.includes(r.ownerId) ? { ...r, status } : r)),
    })),

  updateLot: (id, patch) => set((s) => ({ lots: s.lots.map((l) => (l.id === id ? { ...l, ...patch } : l)) })),
  updateOwner: (id, patch) => set((s) => ({ owners: s.owners.map((o) => (o.id === id ? { ...o, ...patch } : o)) })),
  updateTenant: (id, patch) => set((s) => ({ tenants: s.tenants.map((t) => (t.id === id ? { ...t, ...patch } : t)) })),

  addLot: (l) => {
    const id = `new-${++uid}`
    set((s) => ({ lots: [...s.lots, { ...l, sheet: l.sheet ?? migrateSheet({ ...l, id, seed: 0 } as Lot), id, seed: uid * 7 }], newLotId: id }))
    return id
  },
  addBuilding: (b) => {
    const id = `b-new${++uid}`
    set((s) => ({ buildings: [...s.buildings, { ...b, id, hue: (uid * 37) % 360 }] }))
    return id
  },
  addLease: (l) => {
    const id = `l${++uid}`
    const ref = `BL-${l.start.slice(0, 4)}-${String(uid).padStart(4, '0')}`
    set((s) => ({ leases: [...s.leases, { ...l, id, ref }], lots: s.lots.map((x) => (x.id === l.lotId ? { ...x, leaseId: id, tenantId: l.tenantId, status: 'loue' } : x)) }))
    return id
  },
  newLotId: null,
  updateLease: (id, patch) => set((s) => ({ leases: s.leases.map((l) => (l.id === id ? { ...l, ...patch } : l)), lots: patch.rent ? s.lots.map((x) => (x.leaseId === id ? { ...x, rent: patch.rent! } : x)) : s.lots })),
  // Reprise : les rapprochements de mai à septembre ont été validés avant l'arrivée de LocMate
  closedPeriods: ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09'],
  closedYears: [],
  closeYear: (year) => {
    const st = get()
    const by = st.team.find((m) => m.id === st.meId)?.name ?? 'Camille Rinaldi'
    set((s) => ({ closedYears: [...new Set([...s.closedYears, year])], documents: [{ id: `d${++uid}`, name: `Clôture ${year} · à-nouveaux au 1er janvier ${+year + 1}`, kind: 'Document du bien' as const, date: seed.TODAY, size: '180 Ko', status: 'genere' as const }, ...s.documents] }))
    st.addEvent({ date: seed.TODAY, kind: 'systeme', label: `Exercice ${year} clôturé · à-nouveaux repris sur ${+year + 1}`, actor: by })
  },
  depositSettlements: [],
  saveDepositSettlement: (d) => set((s) => ({ depositSettlements: s.depositSettlements.some((x) => x.id === d.id) ? s.depositSettlements.map((x) => (x.id === d.id ? d : x)) : [d, ...s.depositSettlements] })),
  sendDepositSettlement: (id) => {
    const st = get()
    const d = st.depositSettlements.find((x) => x.id === id)
    if (!d) return
    const by = st.team.find((m) => m.id === st.meId)?.name ?? 'Camille Rinaldi'
    const lot = st.lots.find((l) => l.id === d.lotId)
    const b = st.buildings.find((x) => x.id === lot?.buildingId)
    const where = `${b?.name ?? ''} ${lot?.number ?? ''}`.trim()
    const refund = refundOf(d)
    const date = new Date(`${d.deadline}T12:00:00`).toLocaleDateString('fr-FR')
    set((s) => ({
      depositSettlements: s.depositSettlements.map((x) => (x.id === id ? { ...x, status: 'envoye' as const, sentAt: seed.TODAY, history: [...x.history, { date: seed.TODAY, by, label: 'Décompte envoyé au locataire et au propriétaire' }] } : x)),
      documents: [{ id: `d${++uid}`, name: `Décompte du dépôt de garantie · ${where}`, kind: 'Document du bien' as const, docType: 'depot', lotId: d.lotId, tenantId: d.tenantId, ownerId: d.ownerId, date: seed.TODAY, size: '96 Ko', status: 'envoye' as const }, ...s.documents],
    }))
    get().postMessage(d.tenantId, 'locataire', { from: 'agence', type: 'info', text: refund >= 0 ? `Voici le décompte de votre dépôt de garantie (${where}) : ${refund.toLocaleString('fr-FR')} € vous seront restitués au plus tard le ${date}. Le détail est dans « Mon compte ».` : `Voici le décompte de votre dépôt de garantie (${where}) : les retenues dépassent le dépôt, il reste ${(-refund).toLocaleString('fr-FR')} € à régler. Le détail est dans « Mon compte ».`, date: seed.TODAY, at: 'À l’instant', meta: { amount: Math.abs(refund), doc: 'Décompte du dépôt de garantie' } })
    st.notify({ role: 'proprietaire', to: d.ownerId, title: 'Dépôt de garantie : décompte envoyé', body: `${where} · ${refund >= 0 ? `${refund.toLocaleString('fr-FR')} € à restituer au locataire` : 'retenues supérieures au dépôt'}`, tab: 'finances' })
    st.addEvent({ date: seed.TODAY, lotId: d.lotId, tenantId: d.tenantId, ownerId: d.ownerId, kind: 'document', label: `Décompte du dépôt de garantie envoyé · ${refund >= 0 ? `${refund.toLocaleString('fr-FR')} € à restituer` : 'reste dû par le locataire'}`, actor: by })
  },
  markDepositRefunded: (id, date) => {
    const st = get()
    const d = st.depositSettlements.find((x) => x.id === id)
    if (!d) return
    const by = st.team.find((m) => m.id === st.meId)?.name ?? 'Camille Rinaldi'
    set((s) => ({ depositSettlements: s.depositSettlements.map((x) => (x.id === id ? { ...x, status: 'restitue' as const, refundedAt: date, history: [...x.history, { date, by, label: 'Restitution saisie dans la banque de l’agence · confirmée au prochain relevé' }] } : x)) }))
    get().postMessage(d.tenantId, 'locataire', { from: 'agence', type: 'info', text: `Le virement de restitution de votre dépôt de garantie (${refundOf(d).toLocaleString('fr-FR')} €) a été effectué le ${new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR')}.`, date, at: 'À l’instant', meta: { amount: refundOf(d), doc: 'Restitution du dépôt de garantie' } })
    st.addEvent({ date, lotId: d.lotId, tenantId: d.tenantId, ownerId: d.ownerId, kind: 'document', label: `Dépôt de garantie restitué · ${refundOf(d).toLocaleString('fr-FR')} €`, actor: by })
  },
  setStatementFrequency: (f) => set({ statementFrequency: f }),
  setTemplate: (id, text) => set((s) => ({ messageTemplates: s.messageTemplates.map((t) => (t.id === id ? { ...t, text } : t)) })),
  resetTemplate: (id) => set((s) => ({ messageTemplates: s.messageTemplates.map((t) => (t.id === id ? { ...t, text: DEFAULT_TEMPLATES.find((d) => d.id === id)!.text } : t)) })),
  fillTemplate: (id, vars) => renderTemplate(get().messageTemplates.find((t) => t.id === id)?.text ?? '', vars),
  seeCarried: (keys) => set((s) => ({ carriedSeen: [...new Set([...s.carriedSeen, ...keys])] })),
  setMonthCalendar: (patch) => set((s) => ({ monthCalendar: { ...s.monthCalendar, ...patch } })),
  markCalendarDone: (key) => set((s) => ({ calendarDone: { ...s.calendarDone, [key]: { at: seed.TODAY, by: s.team.find((m) => m.id === s.meId)?.name ?? 'Agence' } } })),
  reopenPeriod: (p) => set((s) => ({ closedPeriods: s.closedPeriods.filter((x) => x !== p), closures: s.closures.filter((c) => c.period !== p) })),
  setArrangement: (id, kind, note) =>
    set((s) => ({ echeances: s.echeances.map((e) => (e.id === id ? { ...e, arrangement: { kind, at: seed.TODAY, by: s.team.find((m) => m.id === s.meId)?.name ?? 'Camille Rinaldi', note } } : e)) })),
  closePeriod: (p, entries) => set((s) => ({ closedPeriods: [...s.closedPeriods, p], closures: [...s.closures, { period: p, at: seed.TODAY, by: s.team.find((m) => m.id === s.meId)?.name ?? 'Camille Rinaldi', entries: entries ?? 0 }] })),

  addTenant: (t) => {
    const id = `t${++uid}`
    set((s) => ({ tenants: [...s.tenants, { ...t, id, hue: (uid * 37) % 360 }] }))
    return id
  },

  updateOperation: (id, patch) => set((s) => ({ operations: s.operations.map((o) => (o.id === id ? { ...o, ...patch } : o)) })),

  toggleStep: (opId, idx) =>
    set((s) => ({
      operations: s.operations.map((o) =>
        o.id === opId && o.steps ? { ...o, steps: o.steps.map((st, i) => (i === idx ? { ...st, done: !st.done } : st)) } : o,
      ),
    })),

  updateMandate: (id, patch) => set((s) => ({ mandates: s.mandates.map((m) => (m.id === id ? { ...m, ...patch } : m)) })),

  toggleAutomation: (id) => set((s) => ({ automations: s.automations.map((a) => (a.id === id ? { ...a, enabled: !a.enabled } : a)) })),

  addEvent: (e) => set((s) => ({ events: [...s.events, { ...e, id: `ev${++uid}` }] })),
  addDocument: (d) => set((s) => ({ documents: [{ ...d, id: `d${++uid}` }, ...s.documents] })),
  recordDeparture: (lotId, date) => {
    const st = get()
    const lot = st.lots.find((l) => l.id === lotId)
    if (!lot || !lot.tenantId) return { created: 0 }
    const b = st.buildings.find((x) => x.id === lot.buildingId)
    const tenant = st.tenants.find((t) => t.id === lot.tenantId)
    const lease = st.leases.find((l) => l.id === lot.leaseId)
    const regime = lease?.regime ?? lot.regime ?? b?.regime ?? 'libre'
    const by = st.team.find((m) => m.id === st.meId)?.name ?? 'Camille Rinaldi'
    const made = obl.obligationsOnDeparture(lotId, regime, date, () => `obl${++uid}`)
    const month = date.slice(0, 7)
    set((s) => ({
      leases: s.leases.map((l) => (l.id === lot.leaseId ? { ...l, status: 'termine' as const, end: date } : l)),
      lots: s.lots.map((l) => (l.id === lotId ? { ...l, tenantId: null, leaseId: null, status: 'vacant' as const, vacantSince: date } : l)),
      tenants: s.tenants.map((t) => (t.id === lot.tenantId ? { ...t, lotId: null } : t)),
      // Plus d'appel de loyer après le mois du départ (les échéances déjà réglées restent)
      echeances: s.echeances.filter((e) => !(e.lotId === lotId && e.period > month && !e.payments.length)),
      operations: s.operations.map((o) => (o.lotId === lotId && o.kind === 'preavis' ? { ...o, status: 'termine' as const } : o)),
      obligations: [...made, ...s.obligations],
    }))
    st.addEvent({ date, lotId, tenantId: tenant?.id, ownerId: lot.ownerId, kind: 'bail', label: `Départ de ${tenant ? `${tenant.firstName} ${tenant.lastName}` : 'l’ancien locataire'} · bail terminé, logement à louer`, actor: by })
    const where = `${b?.name ?? ''} ${lot.number}`.trim()
    made.filter((o) => o.kind !== 'declaration_vacance').forEach((o) => st.notify({ role: 'agence', title: o.kind === 'declaration_vacance' ? `À faire avant le ${new Date(o.due! + 'T12:00:00').toLocaleDateString('fr-FR')} : déclaration de vacance` : 'Avant tout nouveau bail : insertion au Journal de Monaco', body: `${where} · ${obl.DECLARATION_DELAY[regime]?.law ?? ''}`, link: '/argent?vue=echeances', tab: 'argent' }))
    st.notify({ role: 'proprietaire', to: lot.ownerId, title: 'Votre logement est libéré', body: `${where} · l’agence prépare la remise en location`, tab: 'accueil' })
    return { created: made.length }
  },
  completeObligation: (id, d) => {
    const by = get().team.find((m) => m.id === get().meId)?.name ?? 'Camille Rinaldi'
    const o = get().obligations.find((x) => x.id === id)
    set((s) => ({ obligations: s.obligations.map((x) => (x.id === id ? { ...x, status: 'fait' as const, doneAt: d.date, ref: d.ref, by } : x)) }))
    if (o) get().addEvent({ date: d.date, lotId: o.lotId, kind: 'document', label: `${obl.OBLIGATION[o.kind].label} : fait${d.ref ? ` (réf. ${d.ref})` : ''}`, actor: by })
  },
  confirmInsertion: (lotId, d) => {
    const st = get()
    const o = st.obligations.find((x) => x.lotId === lotId && x.kind === 'insertion_jdm' && x.status === 'a_faire')
    if (o) return st.completeObligation(o.id, d)
    const lot = st.lots.find((l) => l.id === lotId)
    const regime = lot?.regime ?? st.buildings.find((b) => b.id === lot?.buildingId)?.regime ?? 'libre'
    const id = `obl${++uid}`
    set((s) => ({ obligations: [{ id, kind: 'insertion_jdm', lotId, regime, from: d.date, status: 'a_faire' }, ...s.obligations] }))
    get().completeObligation(id, d)
  },
  saveEdl: (e) => {
    const next = { ...e, updatedAt: new Date().toISOString() }
    set((s) => ({ edls: s.edls.some((x) => x.id === e.id) ? s.edls.map((x) => (x.id === e.id ? next : x)) : [next, ...s.edls] }))
    edlDrafts.put(next)
  },
  signEdl: (id, signatures) => {
    const st = get()
    const e = st.edls.find((x) => x.id === id)
    if (!e || e.status === 'signe') return
    const lot = st.lots.find((l) => l.id === e.lotId)
    const b = st.buildings.find((x) => x.id === lot?.buildingId)
    const docId = `doc-${e.id}`
    const label = e.kind === 'entree' ? 'État des lieux d’entrée' : 'État des lieux de sortie'
    const last = e.tenantName.split(' ').slice(-1)[0]
    const n = edl.anomalies(e).length
    set((s) => ({
      edls: s.edls.map((x) => (x.id === id ? { ...x, status: 'signe' as const, signatures, docId, updatedAt: new Date().toISOString() } : x)),
      documents: [{ id: docId, name: `${label} — ${last}`, kind: 'État des lieux' as const, lotId: e.lotId, ownerId: e.ownerId, tenantId: e.tenantId, leaseId: e.leaseId, date: seed.TODAY, size: `${(1.2 + e.rooms.reduce((a, r) => a + r.items.reduce((c, i) => c + i.photos.length, 0), 0) * 0.35).toFixed(1).replace('.', ',')} Mo`, status: 'signe' as const, edlId: e.id }, ...s.documents],
      // Opérations liées (préavis, état des lieux planifié) : étape cochée automatiquement
      operations: s.operations.map((o) => (o.lotId !== e.lotId ? o : o.kind === 'etat_des_lieux' && o.status !== 'termine' ? { ...o, status: 'termine' as const } : o.steps ? { ...o, steps: o.steps.map((x) => (/état des lieux/i.test(x.label) && (e.kind === 'sortie') === /sortie/i.test(x.label) ? { ...x, done: true } : x)) } : o)),
    }))
    edlDrafts.drop(id)
    st.addEvent({ date: seed.TODAY, lotId: e.lotId, tenantId: e.tenantId, ownerId: e.ownerId, kind: 'document', label: `${label} signé${n ? ` · ${n} anomalie${n > 1 ? 's' : ''} relevée${n > 1 ? 's' : ''}` : ''} · ${b?.name ?? ''} ${lot?.number ?? ''}`.trim(), actor: e.by })
    if (e.tenantId) st.notify({ role: 'locataire', to: e.tenantId, title: `${label} disponible`, body: 'Le document signé est dans votre espace, rubrique Documents.', tab: 'documents' })
    st.notify({ role: 'proprietaire', to: e.ownerId, title: `${label} réalisé`, body: `${b?.name ?? ''} ${lot?.number ?? ''} · document signé disponible`, tab: 'documents' })
  },
  edlIncidents: (id, picks) => {
    const st = get()
    const e = st.edls.find((x) => x.id === id)
    if (!e) return 0
    let made = 0
    const rooms = e.rooms.map((r) => ({ ...r, items: r.items.map((i) => {
      if (!picks.some((p) => p.roomId === r.id && p.itemId === i.id) || i.incidentId) return i
      const tid = `i${Date.now() % 100000}${made++}`
      st.addTicket({ id: tid, lotId: e.lotId, title: `${i.label} · ${r.name.toLowerCase()}`, category: /robinet|évier|douche|lavabo|joints|cuvette|chasse/i.test(i.label) ? 'Plomberie' : /prise|éclairage|interrupteur/i.test(i.label) ? 'Électricité' : /four|plaques|hotte|réfrigérateur/i.test(i.label) ? 'Électroménager' : /fenêtre|porte|placard|volet|menuiserie/i.test(i.label) ? 'Menuiserie' : /chauffage|climatisation/i.test(i.label) ? 'Climatisation' : 'Autre', urgency: i.state === 'hs' ? 'urgent' : 'normal', stage: 'nouveau', reportedBy: `Agence (état des lieux ${e.kind === 'entree' ? 'd’entrée' : 'de sortie'})`, reported: seed.TODAY, description: [i.state ? edl.STATE[i.state].label : '', i.note].filter(Boolean).join(' · ') || 'Anomalie relevée pendant l’état des lieux', photos: i.photos.length, log: [{ date: seed.TODAY, label: `Créé depuis l’état des lieux par ${e.by} · ${i.photos.length} photo(s)` }], files: i.photos.map((p, k) => ({ name: `edl_${r.name.toLowerCase().replace(/\s+/g, '_')}_${k + 1}.jpg`, kind: 'photo' as const, date: seed.TODAY })) })
      return { ...i, followUp: true, incidentId: tid }
    }) }))
    st.saveEdl({ ...e, rooms })
    return made
  },
  discardEdl: (id) => {
    set((s) => ({ edls: s.edls.filter((x) => x.id !== id || x.status === 'signe') }))
    edlDrafts.drop(id)
  },
  recordInspection: (ticketId, i) => {
    const st = get()
    const t = st.tickets.find((x) => x.id === ticketId)
    if (!t) return
    const sev = { faible: 'faible', moderee: 'modérée', importante: 'importante' }[i.severity]
    const label = `Constat sur place par ${i.by} · gravité ${sev}${i.urgent ? ' · urgent' : ''} · ${i.photos.length} photo(s)${i.outcome === 'resolu' ? ' · résolu sur place' : i.needsIntervention ? ' · intervention nécessaire' : ''}`
    st.updateTicket(ticketId, { inspection: i, urgency: i.urgent ? 'urgent' : t.urgency, photos: (t.photos ?? 0) + i.photos.length, files: [...(t.files ?? []), ...i.photos.map((_, k) => ({ name: `constat_${ticketId}_${k + 1}.jpg`, kind: 'photo' as const, date: seed.TODAY }))] }, label)
    if (i.outcome === 'resolu') st.setTicketStage(ticketId, 'resolu', { resolution: i.recommendations || i.observations }, 'Résolu sur place lors du constat')
    else if (t.stage === 'nouveau' || t.stage === 'qualifier') st.setTicketStage(ticketId, 'pris', undefined, 'Pris en charge après le constat sur place')
  },

  addCorrection: (c) => {
    const full: Correction = { ...c, id: `c${++uid}`, date: seed.TODAY, author: 'Camille Rinaldi' }
    set((s) => ({ corrections: [...s.corrections, full] }))
    get().addEvent({ date: seed.TODAY, ownerId: c.ownerId, lotId: c.lotId, kind: 'note', label: `Écriture corrective ${full.id} : ${c.label} (${c.amount > 0 ? '+' : ''}${c.amount} €)`, actor: 'Camille Rinaldi' })
  },
  reverseCorrection: (id, reason) => {
    const c = get().corrections.find((x) => x.id === id)!
    get().addCorrection({ period: c.period, ownerId: c.ownerId, lotId: c.lotId, label: `Annulation de « ${c.label} »`, amount: -c.amount, reason, kind: 'annulation', reversesId: id })
  },

  /*
   * RÈGLE (produit réel) : réaffecter un loyer (mauvais locataire, lot, propriétaire ou mois) dans un mois validé.
   * La ligne bancaire ne change pas. Sur l'avis d'origine, une ligne − (contre-passation) ; sur le bon avis, une ligne +.
   * Les deux portent la correction et vont au relevé suivant ; en comptabilité, une OD 467 lot d'origine → 467 bon lot.
   * Le locataire d'origine doit de nouveau son loyer ; celui du bon avis est à jour. Les honoraires suivent le loyer.
   */
  reassignRent: (lineId, echeanceId, reason) => {
    const st = get()
    const l = st.bankLines.find((x) => x.id === lineId)
    const to = st.echeances.find((x) => x.id === echeanceId)
    if (!l || !to || reasonMissing(reason)) return null
    // Où l'argent de la ligne est rangé aujourd'hui (net par avis, corrections précédentes comprises)
    const held = st.echeances.map((e) => ({ e, amount: r2(e.payments.filter((p) => p.bankLineId === l.id).reduce((a, p) => a + p.amount, 0)) })).filter((x) => x.amount > 0.004)
    if (!held.length || held.every((x) => x.e.id === to.id)) return null
    const origin = l.date.slice(0, 7)
    const toOwner = st.lots.find((x) => x.id === to.lotId)?.ownerId ?? ''
    const fromOwner = st.lots.find((x) => x.id === held[0].e.lotId)?.ownerId
    const locked = isValidated(st, fromOwner, origin) || isValidated(st, toOwner, origin)
    const { period, corrects } = postingPeriod(origin, locked, seed.TODAY.slice(0, 7))
    const id = `c${++uid}`
    const by = meName(st)
    const tn = (tid: string) => {
      const t = st.tenants.find((x) => x.id === tid)
      return t ? `${t.firstName} ${t.lastName}` : 'locataire'
    }
    const moved = held.filter((x) => x.e.id !== to.id)
    const amount = r2(moved.reduce((a, x) => a + x.amount, 0))
    const legs = moved.map((x) => reassignLegs(x.amount, { account: '467', accountName: '', lotId: x.e.lotId, ownerId: fromOwner, label: `Loyer ${monthName(x.e.period)} · ${tn(x.e.tenantId)} · ${placeOf(st, x.e.lotId)}` }, { account: '467', accountName: '', lotId: to.lotId, ownerId: toOwner, label: `Loyer ${monthName(to.period)} · ${tn(to.tenantId)} · ${placeOf(st, to.lotId)}` }))
    const merged = { before: legs.flatMap((x) => x.before), after: legs.flatMap((x) => x.after) }
    if (correctionErrors({ reason, legs: merged }).length) return null
    const label = correctionLine(corrects, `loyer ${deName(tn(moved[0].e.tenantId))} (${placeOf(st, moved[0].e.lotId)}) réaffecté à ${tn(to.tenantId)} (${placeOf(st, to.lotId)}, ${monthName(to.period)})`)
    const c: Correction = { id, date: seed.TODAY, period, corrects, ownerId: toOwner, lotId: to.lotId, label, amount, reason: reason.trim(), author: by, kind: 'correction', nature: 'reaffectation', source: { kind: 'paiement', id: l.id, label: l.label }, legs: merged }
    set((s) => ({
      corrections: [...s.corrections, c],
      echeances: s.echeances.map((e) => {
        const m = moved.find((x) => x.e.id === e.id)
        if (m) return { ...e, payments: [...e.payments, reassignPayments({ amount: m.amount, date: seed.TODAY, bankLineId: l.id, correctionId: id, statementPeriod: corrects ? period : undefined }).reverse] }
        if (e.id === to.id) return { ...e, payments: [...e.payments, reassignPayments({ amount, date: seed.TODAY, bankLineId: l.id, correctionId: id, statementPeriod: corrects ? period : undefined }).apply] }
        return e
      }),
      bankLines: s.bankLines.map((x) => (x.id === l.id ? { ...x, match: { kind: 'loyer', echeanceId: to.id, tenantId: to.tenantId }, history: [...x.history, { date: seed.TODAY, by, label: `Correction ${id} : ${label} · motif : ${reason.trim()}${corrects ? ` · mois validé, passée sur ${monthName(period)}` : ''}` }] } : x)),
    }))
    get().addEvent({ date: seed.TODAY, lotId: to.lotId, tenantId: to.tenantId, kind: 'paiement', label: `${label} · ${amount.toLocaleString('fr-FR')} €`, actor: by })
    return id
  },

  /*
   * RÈGLE (produit réel) : corriger ou annuler une charge du compte du lot. La ligne d'origine reste, barrée ; on ajoute
   * sa contre-passation (même montant, en négatif) et, pour un nouveau montant, la bonne ligne. Mois validé : ces lignes
   * vont au relevé suivant. Aucune écriture bancaire : la charge déjà payée l'a été au montant du relevé bancaire ;
   * l'écart se règle avec le fournisseur (avoir), et se verra sur une prochaine ligne du relevé.
   */
  correctExpense: (expenseId, change, reason) => {
    const st = get()
    const x = st.expenses.find((e) => e.id === expenseId)
    if (!x || x.correctedBy || x.correctionId || x.offAccount || reasonMissing(reason)) return null
    const cancel = 'cancel' in change
    const next = cancel ? 0 : r2(change.amount)
    if (!cancel && (next < 0 || Math.abs(next - x.amount) < 0.005)) return null
    const origin = x.statementPeriod ?? x.date.slice(0, 7)
    const { period, corrects } = postingPeriod(origin, isValidated(st, x.ownerId, origin), seed.TODAY.slice(0, 7))
    const id = `c${++uid}`
    const by = meName(st)
    const mention = corrects ? ` · corrige ${monthName(corrects)}` : ''
    const base = { lotId: x.lotId, ownerId: x.ownerId, supplier: x.supplier, nature: x.nature, date: seed.TODAY, statementPeriod: period !== seed.TODAY.slice(0, 7) ? period : undefined, correctionId: id }
    const lines: Expense[] = [{ ...base, id: `x${++uid}`, label: `Contre-passation · ${x.label}${mention}`, amount: -x.amount }]
    if (!cancel) lines.push({ ...base, id: `x${++uid}`, label: `${x.label} · montant corrigé${mention}`, amount: next })
    const what = cancel ? `${x.label} annulée (${x.amount.toLocaleString('fr-FR')} €)` : `${x.label} : ${x.amount.toLocaleString('fr-FR')} € → ${next.toLocaleString('fr-FR')} €`
    const c: Correction = { id, date: seed.TODAY, period, corrects, ownerId: x.ownerId, lotId: x.lotId, label: correctionLine(corrects, what), amount: r2(x.amount - next), reason: reason.trim(), author: by, kind: 'correction', nature: cancel ? 'annulation_ligne' : 'montant', source: { kind: 'depense', id: x.id, label: x.label } }
    set((s) => ({ corrections: [...s.corrections, c], expenses: [...s.expenses.map((e) => (e.id === x.id ? { ...e, correctedBy: id } : e)), ...lines] }))
    get().addEvent({ date: seed.TODAY, lotId: x.lotId, ownerId: x.ownerId, kind: 'note', label: `${c.label} · motif : ${c.reason}`, actor: by })
    return id
  },

  /*
   * RÈGLE (produit réel) : ajouter une écriture au compte du lot.
   * - frais : à la charge du propriétaire, déduits de son net ;
   * - somme rendue au locataire : à la charge du propriétaire, déduite de l'avis suivant du locataire.
   * Datée du jour ; si le mois en cours est déjà validé pour ce propriétaire, elle va au relevé suivant.
   */
  addLotEntry: ({ lotId, kind, label, amount, reason }) => {
    const st = get()
    const lot = st.lots.find((l) => l.id === lotId)
    if (!lot || amount <= 0 || !label.trim() || reasonMissing(reason)) return null
    if (kind === 'locataire' && !lot.tenantId) return null
    const cur = seed.TODAY.slice(0, 7)
    const { period, corrects } = postingPeriod(cur, isValidated(st, lot.ownerId, cur), cur)
    const id = `c${++uid}`
    const by = meName(st)
    const t = st.tenants.find((x) => x.id === lot.tenantId)
    const text = kind === 'locataire' ? `${label.trim()} · rendu à ${t?.firstName} ${t?.lastName}` : label.trim()
    const c: Correction = { id, date: seed.TODAY, period, corrects, ownerId: lot.ownerId, lotId, label: text, amount: -r2(amount), reason: reason.trim(), author: by, kind: 'correction', nature: 'ajout', ...(kind === 'locataire' ? { tenantId: lot.tenantId!, tenantAmount: r2(amount) } : {}) }
    const line: Expense = { id: `x${++uid}`, lotId, ownerId: lot.ownerId, label: text, supplier: kind === 'locataire' ? 'Rendu au locataire' : 'Agence', amount: r2(amount), date: seed.TODAY, nature: 'proprietaire', statementPeriod: period !== cur ? period : undefined, correctionId: id }
    set((s) => ({ corrections: [...s.corrections, c], expenses: [...s.expenses, line] }))
    get().addEvent({ date: seed.TODAY, lotId, ownerId: lot.ownerId, tenantId: kind === 'locataire' ? lot.tenantId ?? undefined : undefined, kind: 'note', label: `Écriture ajoutée : ${text} · ${amount.toLocaleString('fr-FR')} € · motif : ${reason.trim()}`, actor: by })
    return id
  },

  /*
   * RÈGLE (produit réel) : annuler un virement au propriétaire rejeté ou non exécuté. Aucune écriture : le reversement ne
   * s'écrit qu'au débit lu sur le relevé bancaire. Le montant redevient à reverser ; le motif reste dans l'historique.
   */
  cancelTransfer: (ownerId, reason) => {
    const st = get()
    const r = st.reversements.find((x) => x.ownerId === ownerId)
    if (!r || reasonMissing(reason)) return
    const by = meName(st)
    const c: Correction = { id: `c${++uid}`, date: seed.TODAY, period: r.period, ownerId, label: `Virement de ${(r.amountSent ?? 0).toLocaleString('fr-FR')} € annulé (rejeté ou non exécuté)`, amount: 0, reason: reason.trim(), author: by, kind: 'correction', nature: 'reversement', source: { kind: 'reversement', id: ownerId, label: 'Reversement' } }
    set((s) => ({ corrections: [...s.corrections, c], reversements: s.reversements.map((x) => (x.ownerId === ownerId ? { ...x, status: 'annule' } : x)) }))
    get().addEvent({ date: seed.TODAY, ownerId, kind: 'note', label: `${c.label} · motif : ${c.reason}`, actor: by })
  },

  /** Trop-perçu : reporté par défaut sur l'avis suivant ; l'agence peut choisir de le rembourser (virement à faire). */
  refundExcess: (echeanceId, reason) => {
    const st = get()
    const e = st.echeances.find((x) => x.id === echeanceId)
    if (!e || reasonMissing(reason)) return
    const amount = excessOf(e)
    if (amount <= 0) return
    const by = meName(st)
    set((s) => ({ echeances: s.echeances.map((x) => (x.id === e.id ? { ...x, excessRefund: { amount, at: seed.TODAY, by, reason: reason.trim() } } : x)) }))
    get().addEvent({ date: seed.TODAY, lotId: e.lotId, tenantId: e.tenantId, kind: 'paiement', label: `Trop-perçu de ${amount.toLocaleString('fr-FR')} € à rembourser au locataire (au lieu du report sur l’avis suivant) · motif : ${reason.trim()}`, actor: by })
  },
  checkOpening: (id) => set((s) => ({ openingBalances: s.openingBalances.map((o) => (o.id === id ? { ...o, checked: true } : o)) })),

  resetDemo: () => set({ ...fresh(), done: [], liveStep: 0, onboarded: true }),
}))

// Sélecteurs utilitaires
export const useMe = () => useStore((s) => s.team.find((m) => m.id === s.meId) ?? s.team[0])
/** Droit d'un rôle, combiné à l'offre de l'agence quand la fonction en dépend. */
const PERM_FEATURE: Partial<Record<Perm, FeatureKey>> = { messages: 'messaging' }
export const usePerm = (p: Perm) =>
  useStore((s) => {
    const role = (s.team.find((m) => m.id === s.meId) ?? s.team[0]).role
    const f = PERM_FEATURE[p]
    return ROLES[role].perms[p] && (!f || check(s.agency.plan, role, f) === null)
  })
/** Accès à une fonctionnalité du registre (offre × rôle). */
/** Une notification n'apparaît que si l'offre comprend la fonctionnalité dont elle provient. */
export const notifAllowed = (plan: PlanId, n: { feature?: FeatureKey; ticketId?: string }) => (!n.feature || planHas(plan, n.feature)) && (!n.ticketId || planHas(plan, 'incident_management'))
export const usePlanHas = (k: FeatureKey) => useStore((s) => planHas(s.agency.plan, k))
/** Ce que l'offre permet dans le suivi des incidents (Connecter ajoute artisans, propriétaires et assureurs). */
export const useIncidentCaps = () => {
  const artisanPortal = usePlanHas('artisan_portal')
  const ownerApproval = usePlanHas('quote_approval')
  const insurance = usePlanHas('insurance_claims')
  return { artisanPortal, ownerApproval, insurance }
}
export const useCan = (k: FeatureKey) => useStore((s) => check(s.agency.plan, (s.team.find((m) => m.id === s.meId) ?? s.team[0]).role, k) === null)
const NO_TICKETS: never[] = []
/** Incidents visibles seulement si l'offre comprend leur suivi (pas en Essential). */
export const useTickets = () => useStore((s) => (check(s.agency.plan, 'admin', 'incident_management') === null ? s.tickets : NO_TICKETS))
export const useDenial = (k: FeatureKey) => {
  const plan = useStore((s) => s.agency.plan)
  const role = useMe().role
  return check(plan, role, k)
}
export const useLot = (id?: string) => useStore((s) => s.lots.find((l) => l.id === id))
export const useBuilding = (id?: string) => useStore((s) => s.buildings.find((b) => b.id === id))
export const useOwner = (id?: string) => useStore((s) => s.owners.find((o) => o.id === id))
export const useTenant = (id?: string | null) => useStore((s) => s.tenants.find((t) => t.id === id))
