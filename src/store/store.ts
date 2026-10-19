import { create } from 'zustand'
import * as seed from '../data/seed'
import * as extra from '../data/extra'
import type { Candidate, Ticket, Message } from '../data/extra'
import * as th from '../data/threads'
import * as legal from '../data/legal'
import type { ItemState } from '../data/legal'
import type { Thread, ThreadMsg, RelanceRule } from '../data/threads'
import { ROLES, initialTeam, type AgencyProfile, type Member, type Perm, type Role } from '../data/team'
import { check, type FeatureKey, type PlanId } from '../lib/access'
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

const fresh = () => ({
  buildings: structuredClone(seed.buildings) as Building[],
  lots: structuredClone(seed.lots) as Lot[],
  owners: structuredClone(seed.owners) as Owner[],
  mandates: structuredClone(seed.mandates) as Mandate[],
  tenants: structuredClone([...seed.tenants]) as Tenant[],
  leases: structuredClone(seed.leases) as Lease[],
  echeances: structuredClone(seed.echeances) as Echeance[],
  expenses: structuredClone(seed.expenses) as Expense[],
  operations: structuredClone(seed.operations) as Operation[],
  documents: structuredClone(seed.documents) as Doc[],
  events: structuredClone(seed.events) as HistoryEvent[],
  relances: structuredClone(seed.relances) as Relance[],
  reversements: structuredClone(seed.reversements) as Reversement[],
  automations: structuredClone(initialAutomations),
  candidates: structuredClone(extra.candidates) as Candidate[],
  tickets: structuredClone(extra.tickets) as Ticket[],
  messages: structuredClone(extra.messages) as Message[],
  bankFeed: [] as BankTx[],
  lastStatement: { date: '2026-10-14', file: 'releve_14-10-2026.xml', ops: 18, matched: 16 } as StatementImport,
  team: structuredClone(initialTeam) as Member[],
  meId: 'u1',
  agency: {
    name: seed.AGENCY.name,
    legal: seed.AGENCY.legal,
    form: 'SARL',
    address: seed.AGENCY.address,
    phone: '+377 93 00 00 00',
    email: 'contact@maison-albane.mc',
    carte: seed.AGENCY.carte,
    rci: 'RCI 18 S 00000 (démo)',
    bank: 'Banque démo Monaco',
    mandantIban: 'MC58 0000 0000 0000 0000 0000 000',
    guarantee: 'Garantie financière · organisme démo',
    plan: 'performance',
  } as AgencyProfile,
  threads: structuredClone(th.threads) as Thread[],
  relanceRules: structuredClone(th.relanceRules) as RelanceRule[],
  corrections: structuredClone(seed.corrections) as Correction[],
  openingBalances: structuredClone(seed.openingBalances) as OpeningBalance[],
  compliance: { ...legal.seedStates(seed.leases, seed.lots), ...legal.DEMO_STATES } as Record<string, ItemState>,
  ruleParams: {} as Record<string, number>,
  legalLog: [
    { id: 'lg0', date: '2026-05-04', actor: 'Camille Rinaldi', label: 'Régimes confirmés pour 113 lots après la reprise LOCKimmo', ref: 'Import' },
    { id: 'lg1', date: '2026-09-28', actor: 'Camille Rinaldi', label: 'Déclaration de vacance tracée · La Mirabelle 2C', ref: 'mirabel-2C' },
  ] as LegalLogEntry[],
})

export interface LegalLogEntry {
  id: string
  date: string
  actor: string
  label: string
  ref?: string
  detail?: string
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
}

type Data = ReturnType<typeof fresh>

export type Feature = 'tva' | 'immeuble'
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
  commonItems: CommonItem[]
  addCommonItem: (c: Omit<CommonItem, 'id'>) => void
  loggedIn: boolean
  login: () => void
  logout: () => void
  authView: 'login' | 'signup'
  setAuthView: (v: 'login' | 'signup') => void
  onboarded: boolean
  completeOnboarding: (a: Partial<AgencyProfile>, invites: { name: string; email: string; role: Role }[]) => void
  startSignup: (a: Partial<AgencyProfile>, me: { name: string; email: string }) => void
  switchUser: (id: string) => void
  /** Démonstration uniquement : change l'offre de l'agence (réservé à un administrateur). */
  setPlan: (p: PlanId) => void
  inviteMember: (m: { name: string; email: string; role: Role }) => void
  setMemberRole: (id: string, role: Role) => void
  removeMember: (id: string) => void
  importStatement: () => { ops: number; matched: number; duplicates: number; manual: number }
  addExpense: (e: Omit<Expense, 'id'>) => void
  liveStep: number
  receiveNext: () => BankTx | null
  updateCandidate: (id: string, patch: Partial<Candidate>) => void
  updateTicket: (id: string, patch: Partial<Ticket>, log?: string) => void
  addTicket: (t: Ticket) => void
  readMessage: (id: string) => void
  postMessage: (personId: string, kind: 'locataire' | 'proprietaire', msg: Omit<ThreadMsg, 'id'>) => void
  readThread: (id: string) => void
  toggleRule: (level: number, patch: Partial<RelanceRule>) => void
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
  createLease: (d: LeaseDraft) => string
  validateLease: (leaseId: string) => void
  signLease: (leaseId: string) => void
  setReversementStatus: (ownerIds: string[], status: Reversement['status']) => void
  updateLot: (id: string, patch: Partial<Lot>) => void
  addLot: (l: Omit<Lot, 'id' | 'seed'>) => string
  addBuilding: (b: Omit<Building, 'id' | 'hue'>) => string
  updateLease: (id: string, patch: Partial<Lease>) => void
  closedPeriods: string[]
  closePeriod: (p: string) => void
  addLease: (l: Omit<Lease, 'id' | 'ref'>) => string
  newLotId: string | null
  addTenant: (t: Omit<Tenant, 'id' | 'hue'>) => string
  updateOperation: (id: string, patch: Partial<Operation>) => void
  toggleStep: (opId: string, idx: number) => void
  updateMandate: (id: string, patch: Partial<Mandate>) => void
  toggleAutomation: (id: string) => void
  addEvent: (e: Omit<HistoryEvent, 'id'>) => void
  addDocument: (d: Omit<Doc, 'id'>) => void
  confirmRegime: (lotId: string, regime: Regime, basis: string) => void
  logLegal: (label: string, ref?: string, detail?: string) => void
  setCompliance: (key: string, state: ItemState, label: string, ref?: string) => void
  setRuleParam: (key: string, value: number, reason: string, label: string) => void
  addCorrection: (c: Omit<Correction, 'id' | 'date' | 'author'>) => void
  reverseCorrection: (id: string, reason: string) => void
  checkOpening: (id: string) => void
  resetDemo: () => void
}

let toastId = 0
let uid = 1000

export const useStore = create<State>((set, get) => ({
  ...fresh(),
  features: { tva: true, immeuble: true },
  setFeature: (f, on) => set((s) => ({ features: { ...s.features, [f]: on } })),
  vatLog: [
    { id: 'vl1', date: '2024-01-03', actor: 'Camille Rinaldi', lotId: 'port-RDC', label: 'Option pour la TVA enregistrée (20 %)', reason: 'Lettre d’option du bailleur du 12 décembre 2023' },
  ],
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
  loggedIn: false,
  login: () => set({ loggedIn: true }),
  logout: () => set({ loggedIn: false, authView: 'login' }),
  authView: 'login',
  setAuthView: (v) => set({ authView: v }),
  onboarded: true,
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
    if (me?.role !== 'admin') return
    // Les données restent intactes : seuls les accès et les actions changent
    set((s) => ({ agency: { ...s.agency, plan: p } }))
  },
  inviteMember: (m) => set((s) => ({ team: [...s.team, { ...m, id: `u${++uid}`, hue: 40 + ((uid * 47) % 300), status: 'invite' }] })),
  setMemberRole: (id, role) => set((s) => ({ team: s.team.map((m) => (m.id === id ? { ...m, role } : m)) })),
  removeMember: (id) => set((s) => ({ team: s.team.filter((m) => m.id !== id) })),
  importStatement: () => {
    // Relevé déposé par l'agence (CAMT.053 / MT940 / CSV) : rapprochement des virements avec les échéances ouvertes
    let matched = 0
    for (const item of extra.importBatch) {
      const st = get()
      const e = st.echeances.find((x) => x.lotId === item.lotId && x.period === seed.PERIOD)
      if (!e) continue
      const amount = e.rent + e.charges - e.payments.reduce((a, p) => a + p.amount, 0)
      if (amount <= 0) continue
      const t = st.tenants.find((x) => x.id === e.tenantId)!
      const tx: BankTx = { id: `tx${++uid}`, time: 'Relevé du 15/10', label: item.label, amount, tenantId: t.id, lotId: e.lotId, status: 'matched' }
      set((s) => ({ bankFeed: [tx, ...s.bankFeed] }))
      get().recordPayment(e.id, { amount, date: seed.TODAY, mode: 'Virement' })
      matched++
    }
    const res = { ops: matched ? 18 : 18, matched, duplicates: matched ? 15 : 17, manual: 1 }
    set({ lastStatement: { date: seed.TODAY, file: 'releve_15-10-2026.xml', ops: res.ops, matched } })
    return res
  },
  addExpense: (e) => set((s) => ({ expenses: [...s.expenses, { ...e, id: `x${++uid}` }] })),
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
  updateCandidate: (id, patch) => set((s) => ({ candidates: s.candidates.map((c) => (c.id === id ? { ...c, ...patch } : c)) })),
  updateTicket: (id, patch, log) =>
    set((s) => ({ tickets: s.tickets.map((t) => (t.id === id ? { ...t, ...patch, log: log ? [...t.log, { date: seed.TODAY, label: log }] : t.log } : t)) })),
  addTicket: (t) => set((s) => ({ tickets: [t, ...s.tickets] })),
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
      echeances: s.echeances.map((x) => (x.id === echeanceId ? { ...x, payments: [...x.payments, p] } : x)),
    }))
    get().addEvent({ date: p.date, lotId: e.lotId, tenantId: e.tenantId, kind: 'paiement', label: `Règlement enregistré — ${p.amount.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} € (${p.mode.toLowerCase()})`, actor: 'Camille Rinaldi' })
  },

  sendRelance: (r) => {
    set((s) => ({
      relances: [...s.relances, { tenantId: r.tenantId, level: r.level, date: r.date, subject: r.subject, amount: r.amount, channel: r.channel, id: `r${++uid}` }],
      echeances: s.echeances.map((e) =>
        e.tenantId === r.tenantId && e.payments.reduce((a, p) => a + p.amount, 0) < e.rent + e.charges && e.due <= seed.TODAY
          ? { ...e, relanceLevel: Math.max(e.relanceLevel, r.level) }
          : e,
      ),
    }))
    const t = get().tenants.find((x) => x.id === r.tenantId)
    get().addEvent({ date: r.date, lotId: t?.lotId ?? undefined, tenantId: r.tenantId, kind: 'relance', label: `${r.subject} — envoyée par ${r.channel.toLowerCase()}`, actor: 'Camille Rinaldi' })
    if (r.channel !== 'Courrier') get().postMessage(r.tenantId, 'locataire', { from: 'agence', type: 'relance', text: r.text ?? `${r.subject} : ${r.amount.toLocaleString('fr-FR')} € restent dus. Merci de régulariser dès que possible.`, date: seed.TODAY, at: 'À l’instant', meta: { level: r.level, amount: r.amount } })
  },

  createLease: (d) => {
    const tenantId = `t${++uid}`
    const leaseId = `l${++uid}`
    const lot = get().lots.find((l) => l.id === d.lotId)!
    const end = seed.addMonths(d.start, d.months)
    const ref = `BL-2026-${String(uid).padStart(4, '0')}`
    const tenant: Tenant = { ...d.tenant, id: tenantId, lotId: d.lotId, hue: 160, insuranceExpiry: seed.addMonths(d.start, 12) }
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
      status: 'signature',
    }
    set((s) => ({
      tenants: [...s.tenants, tenant],
      leases: [...s.leases, lease],
      lots: s.lots.map((l) => (l.id === d.lotId ? { ...l, status: 'signature', tenantId, leaseId, rent: d.rent, charges: d.charges } : l)),
      documents: [{ id: `d${++uid}`, name: `Bail ${ref} — ${tenant.lastName}`, kind: 'Bail', lotId: d.lotId, ownerId: lot.ownerId, tenantId, date: seed.TODAY, size: '248 Ko', status: 'envoye' }, ...s.documents],
    }))
    get().addEvent({ date: seed.TODAY, lotId: d.lotId, tenantId, ownerId: lot.ownerId, kind: 'bail', label: `Bail ${ref} généré et envoyé pour signature électronique`, actor: 'Camille Rinaldi' })
    return leaseId
  },

  validateLease: (leaseId) => {
    const l = get().leases.find((x) => x.id === leaseId)!
    set((s) => ({
      leases: s.leases.map((x) => (x.id === leaseId ? { ...x, status: 'signature' } : x)),
      documents: s.documents.map((d) => (d.name.includes(l.ref) ? { ...d, status: 'envoye' } : d)),
    }))
    get().addEvent({ date: seed.TODAY, lotId: l.lotId, tenantId: l.tenantId, kind: 'bail', label: `Bail ${l.ref} validé et envoyé pour signature`, actor: 'Camille Rinaldi' })
  },

  signLease: (leaseId) => {
    const l = get().leases.find((x) => x.id === leaseId)!
    set((s) => ({
      leases: s.leases.map((x) => (x.id === leaseId ? { ...x, status: 'actif' } : x)),
      lots: s.lots.map((x) => (x.id === l.lotId ? { ...x, status: 'loue' } : x)),
      documents: s.documents.map((d) => (d.name.includes(l.ref) ? { ...d, status: 'signe' } : d)),
    }))
    get().addEvent({ date: seed.TODAY, lotId: l.lotId, tenantId: l.tenantId, kind: 'bail', label: `Bail ${l.ref} signé par toutes les parties`, actor: 'Signature électronique' })
  },

  setReversementStatus: (ownerIds, status) =>
    set((s) => ({
      reversements: s.reversements.map((r) => (ownerIds.includes(r.ownerId) ? { ...r, status } : r)),
    })),

  updateLot: (id, patch) => set((s) => ({ lots: s.lots.map((l) => (l.id === id ? { ...l, ...patch } : l)) })),

  addLot: (l) => {
    const id = `new-${++uid}`
    set((s) => ({ lots: [...s.lots, { ...l, id, seed: uid * 7 }], newLotId: id }))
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
  closedPeriods: [],
  closePeriod: (p) => set((s) => ({ closedPeriods: [...s.closedPeriods, p] })),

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

  confirmRegime: (lotId, regime, basis) => {
    const lot = get().lots.find((l) => l.id === lotId)!
    const before = lot.regime
    set((s) => ({
      lots: s.lots.map((l) => (l.id === lotId ? { ...l, regime, regimeCheck: { status: 'confirme', basis, by: 'Camille Rinaldi', at: seed.TODAY } } : l)),
      leases: s.leases.map((l) => (l.lotId === lotId && (l.status === 'brouillon' || l.status === 'signature') ? { ...l, regime } : l)),
    }))
    const label = before && before !== regime ? `Régime modifié : ${before} → ${regime}` : `Régime confirmé : ${regime}`
    get().logLegal(label, lotId, basis)
    get().addEvent({ date: seed.TODAY, lotId, kind: 'systeme', label, actor: 'Camille Rinaldi' })
  },
  setCompliance: (key, state, label, ref) => {
    set((s) => ({ compliance: { ...s.compliance, [key]: state } }))
    get().logLegal(label, ref, state.proof)
  },
  setRuleParam: (key, value, reason, label) => {
    set((s) => ({ ruleParams: { ...s.ruleParams, [key]: value } }))
    get().logLegal(label, key, reason)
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
  checkOpening: (id) => set((s) => ({ openingBalances: s.openingBalances.map((o) => (o.id === id ? { ...o, checked: true } : o)) })),
  logLegal: (label, ref, detail) => set((s) => ({ legalLog: [{ id: `lg${++uid}`, date: seed.TODAY, actor: 'Camille Rinaldi', label, ref, detail }, ...s.legalLog] })),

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
export const useCan = (k: FeatureKey) => useStore((s) => check(s.agency.plan, (s.team.find((m) => m.id === s.meId) ?? s.team[0]).role, k) === null)
export const useDenial = (k: FeatureKey) => {
  const plan = useStore((s) => s.agency.plan)
  const role = useMe().role
  return check(plan, role, k)
}
export const useLot = (id?: string) => useStore((s) => s.lots.find((l) => l.id === id))
export const useBuilding = (id?: string) => useStore((s) => s.buildings.find((b) => b.id === id))
export const useOwner = (id?: string) => useStore((s) => s.owners.find((o) => o.id === id))
export const useTenant = (id?: string | null) => useStore((s) => s.tenants.find((t) => t.id === id))
