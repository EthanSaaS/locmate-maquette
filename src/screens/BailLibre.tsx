/**
 * Nouveau bail · habitation, secteur libre (modèle CIM 2025) ; dans le parcours locatif, aussi secteur protégé,
 * secteur libéralisé et bureaux, avec le contrat provisoire (contracts/provisoire.ts).
 * Sept pages : Parties → Bien → Durée → Loyer et charges → Dépôt et indexation → Options → Tout est prêt.
 * « Envoyer » crée le bail (contrat .docx rangé dans le dossier du bien et du locataire) et l'envoie par e-mail à chaque partie.
 * Tout ce que LocMate connaît déjà est prérempli ; seules les données du contrat sont demandées.
 */
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, Check, ChevronDown, Download, FileText, Maximize2, Plus, Printer, ScanLine, Sparkles, Trash2, X } from 'lucide-react'
import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { TODAY } from '../data/seed'
import { fmtDate } from '../lib/format'
import { useMe, useStore } from '../store/store'
import { Button, Input, Status, Symbol, Textarea, Wordmark, cn } from '../ui/kit'
import { HtmlPrintPreview, MARK } from '../ui/LeasePrint'
import { buildDoc, checkLease, contractTitle, defaultEnd, defaultFirstIndexation, designation, dueDates, generateDoc, PERIODS_PER_YEAR, situation, STEP_TITLES, suggestedDeposit, type Annexe, type Issue, type LibreLease, type Periodicite, type Preneur } from '../contracts/libre'
import { insertClauses, sortedClauses } from '../contracts/clauses'
import { provisionalDoc, TEXTES as PROVISOIRE, type ProvisoireKind } from '../contracts/provisoire'
import type { RenderedDoc } from '../contracts/engine'
import { contractHtml } from '../contracts/html'
import { contractDocxBlob, headLogosPng, logoPng } from '../contracts/docx'
import { monthly, monthsBetween, termsFromContract } from '../contracts/bridge'
import { DEMO_ID_CANDIDAT, DEMO_ID_CANDIDAT_SOCIETE, newOwner, newRep, ownersLabel, type OnbOwner } from '../domain/onboarding'
import { addressOf, displayName, repName, saveLotParty, useLotParties } from '../domain/party'
import { OwnerCard } from './NewProperty'
import { addDays } from '../domain/lease'
import { amountWords, fmtAmount, intWords } from '../contracts/words'
import { FROM_LEASE } from './NewProperty'
import { Auto, Lbl, Q } from './BailFlow'

// Les quatre premières pages sont celles de LocMate ; les trois dernières reprennent le prototype « Parcours locatif »
const ALL_STEPS = [...STEP_TITLES.slice(0, 4), 'Dépôt et indexation', 'Options', 'Tout est prêt'] as const
const LAST = ALL_STEPS.length - 1
const HELP = [
  'Le bailleur et l’agence sont repris de la fiche du bien. Indiquez qui prend le logement.',
  'Repris de la fiche du bien : vérifiez la désignation telle qu’elle figurera au bail.',
  'Un an par défaut, renouvelable par tacite reconduction (préavis de trois mois, fixé par le modèle).',
  'Le bail indique un loyer annuel. Saisissez les montants en chiffres : LocMate écrit les lettres.',
  'Dépôt de garantie, indexation du loyer et signature.',
  'Dernières précisions avant le contrôle du contrat.',
  'Relisez les informations importantes du bail, puis renseignez la date de signature.',
]
/** Page de chaque contrôle : la date de signature se saisit sur « Tout est prêt », le lieu sur « Dépôt et indexation ». */
const pageOf = (i: Issue, d: LibreLease) => (i.field === 'signature' && d.signature.lieu.trim() && !d.signature.date ? LAST : i.step)
const validEmail = (e?: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(e ?? '').trim())
export interface SentInfo {
  date: string
  to: { role: 'Bailleur' | 'Preneur'; name: string; email: string }[]
}

/** Preneur du contrat ⇄ fiche partie commune (personne, ou société et son représentant). */
export function preneurToParty(p: Preneur): OnbOwner {
  if (p.party) return { ...newOwner(), ...p.party, email: p.email ?? p.party.email ?? '', tel: p.telephone ?? p.party.tel ?? '' }
  const a = p.adresse.match(/^(\d+\s?\w?)\s+(.+?),\s*(\d{5})\s+(.+)$/)
  const base: OnbOwner = { ...newOwner(), part: '', email: p.email ?? '', tel: p.telephone ?? '' }
  if (p.morale) return { ...base, type: 'societe', denom: p.raisonSociale ?? '', siege: p.adresse, rep: newRep() }
  return { ...base, type: 'personne', civ: p.civilite === 'Mme' ? 'Madame' : p.civilite === 'M.' ? 'Monsieur' : '', prenom: p.prenom, nom: p.nom, ne: p.naissanceDate, lieu: p.naissanceLieu, nat: p.nationalite, ...(a ? { adrNum: a[1], adrVoie: a[2], adrCp: a[3], adrVille: a[4] } : { adrVoie: p.adresse }) }
}
export function partyToPreneur(o: OnbOwner): Preneur {
  const soc = o.type === 'societe'
  return {
    civilite: soc ? '' : o.civ === 'Madame' ? 'Mme' : o.civ === 'Monsieur' ? 'M.' : '',
    prenom: soc ? '' : o.prenom,
    nom: soc ? '' : o.nom,
    naissanceDate: soc ? '' : o.ne,
    naissanceLieu: soc ? '' : o.lieu,
    nationalite: soc ? '' : o.nat,
    adresse: addressOf(o),
    morale: soc,
    raisonSociale: soc ? o.denom : undefined,
    email: o.email,
    telephone: o.tel,
    party: o,
  }
}
const blankPreneur = (): Preneur => ({ civilite: '', prenom: '', nom: '', naissanceDate: '', naissanceLieu: '', nationalite: '', adresse: '' })
const annexFrom = (label: string | undefined, bloc: string, etage: number): Annexe | null => (label ? { numero: /(\d+[A-Z]?)/i.exec(label)?.[1] ?? '', lot: '', etage, bloc } : null)
const suggestQuarter = (start: string) => {
  // Suggestion : dernier trimestre généralement publié à la date d'effet (deux trimestres avant)
  const q = Math.floor((+start.slice(5, 7) - 1) / 3) + 1 - 2
  return q > 0 ? { trimestre: q, annee: +start.slice(0, 4) } : { trimestre: q + 4, annee: +start.slice(0, 4) - 1 }
}
const firstOfNextMonth = (iso: string) => {
  const y = +iso.slice(0, 4)
  const m = +iso.slice(5, 7)
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`
}

export default function BailLibre({ lotId, fromLeaseId, mode, importing, replacesLeaseId, deferred, onBack, provisional, initialPreneurs, parcours }: {
  lotId: string
  fromLeaseId?: string
  mode?: 'renew' | 'dup'
  importing?: boolean
  replacesLeaseId?: string
  deferred?: boolean
  onBack: () => void
  /** Bail sans modèle validé (1.235, 887, bureau) : contrat provisoire du prototype. */
  provisional?: ProvisoireKind
  /** Preneurs repris des candidats du parcours locatif. */
  initialPreneurs?: Preneur[]
  /** Dans le parcours locatif : « Revenir plus tard », envoi déjà fait, suite du parcours. */
  parcours?: { sent?: SentInfo & { leaseId: string }; onSent: (s: SentInfo & { leaseId: string }) => void; onContinue: () => void; onLater: () => void }
}) {
  const nav = useNavigate()
  const lot = useStore((s) => s.lots.find((l) => l.id === lotId))!
  const building = useStore((s) => s.buildings.find((b) => b.id === lot.buildingId))!
  const owner = useStore((s) => s.owners.find((o) => o.id === lot.ownerId))!
  const agency = useStore((s) => s.agency)
  const params = useStore((s) => s.contractParams)
  const fromLease = useStore((s) => s.leases.find((l) => l.id === fromLeaseId))
  const fromTenant = useStore((s) => s.tenants.find((t) => t.id === fromLease?.tenantId))
  const createLease = useStore((s) => s.createLease)
  const editProperty = useStore((s) => s.editProperty)
  const updateAgency = useStore((s) => s.updateAgency)
  const toast = useStore((s) => s.toast)
  const me = useMe()
  const authorized = me.role === 'admin' || me.role === 'gestionnaire'
  const draftKey = `locmate-bail-libre-${lotId}`
  const renewing = !!fromLease && mode !== 'dup'

  const initial = (): LibreLease => {
    // Source unique : la fiche du bien (désignation, état, conditions financières de référence, indexation)
    const sh = lot.sheet ?? {}
    const fi = sh.finance ?? {}
    const det = lot.details ?? {}
    const bloc = sh.bloc ?? ''
    const bedrooms = det.bedrooms ?? Math.max(lot.rooms - 1, 0)
    const compo = sh.composition ?? ['entrée', 'séjour', 'cuisine', bedrooms ? `${intWords(bedrooms)} chambre${bedrooms > 1 ? 's' : ''}` : '', 'salle de bains', 'WC'].filter(Boolean).join(', ')
    const start = det.availability && det.availability > TODAY ? det.availability : firstOfNextMonth(TODAY)
    const periodicite: Periodicite = fi.periodicite ?? 'trimestre'
    const n = PERIODS_PER_YEAR[periodicite]
    const base: LibreLease = {
      templateId: 'CIM-2025',
      agence: { avec: sh.agency !== false, nom: agency.name, adresse: agency.address, rci: agency.rci.replace(/^RCI\s*/i, '').replace(/\s*\(démo\)$/, ''), gerant: agency.manager ?? '' },
      bailleur: owner.name,
      preneurs: initialPreneurs?.length ? structuredClone(initialPreneurs) : [blankPreneur()],
      bien: {
        immeubleNom: building.name,
        immeubleRue: building.address.replace(/,?\s*98000\s*Monaco$/i, ''),
        pieces: lot.rooms,
        numero: lot.number,
        lot: sh.lotCopro ?? '',
        etage: lot.floor,
        bloc,
        composition: compo,
        cave: sh.hasCave === false ? null : (sh.cave ?? annexFrom(lot.annexes.find((a) => /cave/i.test(a)), bloc, -1)),
        parking: sh.hasParking === false ? null : (sh.parking ?? annexFrom(lot.annexes.find((a) => /parking|box/i.test(a)), bloc, -2)),
        etat: sh.etat ?? 'bon',
        clause21: true,
      },
      debut: start,
      fin: defaultEnd(start),
      loyer: { annuel: fi.annuel ?? lot.rent * 12, mode: fi.mode ?? 'hors_charges', periodicite, jour: fi.jour ?? 1, paiement: fi.paiement ?? 'virement' },
      charges: { mode: fi.chargesMode ?? 'provisions', parPeriode: fi.chargesParPeriode ?? Math.round((lot.charges * 12) / n), annuelles: fi.chargesAnnuelles ?? lot.charges * 12 },
      depot: { montant: fi.depot ?? 0, destinataire: fi.depotDest ?? 'agence' },
      indexation: { indice: fi.indice === 'ICC' ? 'ICC' : 'IRL', ...(fi.trimestre && fi.annee ? { trimestre: fi.trimestre, annee: fi.annee } : suggestQuarter(start)), valeur: fi.valeur ?? 0, premiere: fi.premiere && fi.premiere > start ? fi.premiere : defaultFirstIndexation(start), plancher: params.plancherParDefaut },
      electromenager: { present: sh.appliances?.present ?? true, etat: sh.appliances?.etat ?? 'bon' },
      signature: { lieu: 'Monaco', date: TODAY, exemplaires: 3 },
      clauses: [],
      note: '',
    }
    if (importing) {
      base.preneurs = [{ civilite: 'Mme', prenom: FROM_LEASE.tenant.firstName, nom: FROM_LEASE.tenant.lastName, naissanceDate: '', naissanceLieu: '', nationalite: '', adresse: '', email: FROM_LEASE.tenant.email }]
      base.debut = FROM_LEASE.start
      base.fin = defaultEnd(FROM_LEASE.start)
      base.loyer.annuel = FROM_LEASE.rent * 12
      base.charges = { mode: 'provisions', parPeriode: FROM_LEASE.charges * 3, annuelles: FROM_LEASE.charges * 12 }
      base.depot.montant = FROM_LEASE.deposit
      base.indexation.premiere = defaultFirstIndexation(FROM_LEASE.start)
    }
    if (fromLease) {
      const prev = fromLease.contract?.data
      const src = prev ? structuredClone(prev) : null
      if (src) Object.assign(base, { ...src, agence: base.agence, signature: base.signature, templateId: base.templateId })
      if (renewing) {
        if (!src && fromTenant) base.preneurs = [{ civilite: fromTenant.civility, prenom: fromTenant.firstName, nom: fromTenant.lastName, naissanceDate: fromTenant.birthDate, naissanceLieu: fromTenant.birthPlace, nationalite: fromTenant.nationality, adresse: fromTenant.address ?? '', email: fromTenant.email, telephone: fromTenant.phone }]
        // Le preneur demeure désormais dans le logement loué
        const here = `${building.name}, ${building.address}`
        base.preneurs = base.preneurs.map((p) => ({ ...p, adresse: here }))
        base.debut = addDays(fromLease.end, 1)
        if (!src) base.loyer.annuel = fromLease.rent * 12
      } else base.preneurs = [blankPreneur()]
      base.fin = defaultEnd(base.debut)
      base.indexation.premiere = defaultFirstIndexation(base.debut)
    }
    base.depot.montant = base.depot.montant || suggestedDeposit(base, params)
    return base
  }

  const [data, setData] = useState<LibreLease>(initial)
  const [step, setStep] = useState<number>(parcours?.sent ? LAST : renewing ? 2 : 0)
  const [dir, setDir] = useState(1)
  const [blocked, setBlocked] = useState<number | null>(null)
  const [draft, setDraft] = useState<{ data: LibreLease; step: number; at: string } | null>(null)
  const [others, setOthers] = useState({ insurance: '', fee: 10 })
  const [print, setPrint] = useState<'off' | 'preview' | 'final'>('off')
  const [done, setDone] = useState<{ ref: string; status: string; leaseId: string } | null>(null)
  const [sent, setSent] = useState<(SentInfo & { leaseId: string }) | null>(parcours?.sent ?? null)
  const [busy, setBusy] = useState(false)
  const [sendError, setSendError] = useState<string[] | null>(null)
  const kicker = parcours ? 'Parcours locatif · Bail' : 'Nouveau bail'
  const [finished, setFinished] = useState(false)
  // Clause personnalisée en cours : 0 = fermée, 1 = numéro d'article, 2 = texte
  const [cl, setCl] = useState<{ stage: 0 | 1 | 2; art: string; txt: string }>({ stage: 0, art: '', txt: '' })
  // Bailleurs destinataires de l'envoi : propriétaires du bien (fiche), adresse e-mail modifiable
  const co = lot.sheet?.coOwners ?? []
  const bailleurNames = co.length > 1 ? co.map((c) => ownersLabel([c])) : [data.bailleur]
  const [bEmails, setBEmails] = useState<string[]>(() => bailleurNames.map((_, i) => (i === 0 ? owner?.email ?? '' : '')))
  // Bailleurs : fiches propriétaires du bien (source unique) ; la désignation au contrat suit leur nom
  const parties = useLotParties(lot)
  const partiesName = parties.map((p) => displayName(p.identity)).filter(Boolean).join(' et ')
  useEffect(() => {
    if (partiesName && partiesName !== data.bailleur) set((d) => void (d.bailleur = partiesName))
  }, [partiesName]) // eslint-disable-line react-hooks/exhaustive-deps

  // Brouillon : proposé à la reprise (repris d'office dans le parcours locatif), puis enregistré à chaque modification
  useEffect(() => {
    try {
      const raw = localStorage.getItem(draftKey)
      if (raw && !fromLeaseId && !importing) {
        const d = JSON.parse(raw)
        if (parcours) {
          setData({ ...d.data, clauses: d.data.clauses ?? [] })
          if (!parcours.sent) setStep(d.step)
        } else setDraft(d)
      }
    } catch {
      /* stockage indisponible */
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (draft || done) return
    try {
      localStorage.setItem(draftKey, JSON.stringify({ data, step, at: new Date().toISOString() }))
    } catch {
      /* rien */
    }
  }, [data, step]) // eslint-disable-line react-hooks/exhaustive-deps

  const set = (patch: (d: LibreLease) => void) =>
    setData((d) => {
      const n = structuredClone(d)
      patch(n)
      return n
    })
  const issues = useMemo(() => checkLease(data, params), [data, params])
  const errorsOf = (s: number) => issues.filter((i) => pageOf(i, data) === s && i.level === 'error')
  const errFor = (field: string) => (blocked !== null ? issues.find((i) => i.field === field && i.level === 'error' && blocked === pageOf(i, data))?.message : undefined)
  // Contrat affiché : modèle CIM 2025 (secteur libre) avec les clauses personnalisées, ou contrat provisoire
  const docOf = (d: LibreLease): RenderedDoc => (provisional ? provisionalDoc(d, provisional, { bailleurs: bailleurNames, plancherPct: params.plancherPct }) : insertClauses(buildDoc(d, params), d.clauses))
  const deferredData = useDeferredValue(data)
  const previewHtml = useMemo(() => contractHtml(docOf(deferredData), { draft: true }), [deferredData, params]) // eslint-disable-line react-hooks/exhaustive-deps
  const m = monthly(data)
  const perYear = PERIODS_PER_YEAR[data.loyer.periodicite]
  const modelName = provisional ? PROVISOIRE.modele[provisional] : 'modèle CIM 2025'
  const sectorWord = provisional === 'protege' ? 'secteur protégé' : provisional === 'loi887' ? 'secteur libéralisé' : provisional === 'bureau' ? 'bureau' : 'secteur libre'

  /** Démo : remplit les champs encore vides avec des valeurs fictives plausibles ; ce qui est déjà saisi est gardé. */
  const fillDemo = () => {
    parties.forEach((p, i) => {
      const x = { ...p.identity }
      if (x.type === 'societe' && !repName(x.rep)) x.rep = { civ: 'Monsieur', nom: 'Gallo', prenom: 'Thomas', ne: '1969-05-12', lieu: 'Monaco', nat: 'monégasque', qualite: 'Gérant' }
      if (x.type === 'personne') (x.ne ||= '1965-04-08'), (x.lieu ||= 'Monaco'), (x.nat ||= 'monégasque')
      saveLotParty(lot, i, x)
    })
    const mail = (a: string, b: string) => `${a}.${b}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z.]+/g, '') + '@exemple.com'
    set((d) => {
      if (!d.bailleur.trim()) d.bailleur = bailleurNames[0] || 'Propriétaire de démonstration'
      d.preneurs.forEach((pr, i) => {
        if (pr.morale) {
          if (!pr.raisonSociale?.trim()) pr.raisonSociale = 'Atlas Conseil SAM'
          const x = preneurToParty(pr)
          if (!repName(x.rep)) Object.assign(pr, partyToPreneur({ ...x, ...DEMO_ID_CANDIDAT_SOCIETE[0], denom: x.denom || 'Atlas Conseil SAM', siege: x.siege || pr.adresse || DEMO_ID_CANDIDAT_SOCIETE[0].siege! }))
        } else {
          if (!pr.civilite) pr.civilite = i ? 'M.' : (DEMO_ID.civilite as Preneur['civilite'])
          if (!pr.prenom.trim() || !pr.nom.trim()) Object.assign(pr, i ? { prenom: 'Marco', nom: 'Bellini' } : { prenom: DEMO_ID.prenom, nom: DEMO_ID.nom })
          if (!pr.naissanceDate) pr.naissanceDate = DEMO_ID.naissanceDate!
          if (!pr.naissanceLieu.trim()) pr.naissanceLieu = DEMO_ID.naissanceLieu!
          if (!pr.nationalite.trim()) pr.nationalite = DEMO_ID.nationalite!
        }
        if (!pr.adresse.trim()) pr.adresse = '18 rue de la République, 69002 Lyon'
        if (!validEmail(pr.email)) pr.email = mail(pr.morale ? 'contact' : pr.prenom || 'preneur', pr.morale ? (pr.raisonSociale ?? 'societe').split(' ')[0] : pr.nom || String(i + 1))
        if (!pr.telephone?.trim()) pr.telephone = '+377 6 40 12 34 56'
      })
      const b = d.bien
      if (!b.immeubleNom.trim()) b.immeubleNom = 'Le Mirabeau'
      if (!b.immeubleRue.trim()) b.immeubleRue = 'avenue Princesse Grace'
      if (!(b.pieces > 0)) b.pieces = 3
      if (!b.numero.trim()) b.numero = '3B'
      if (!b.lot.trim()) b.lot = '87'
      if (b.etage === null || Number.isNaN(b.etage)) b.etage = 3
      if (!b.composition.trim()) b.composition = 'entrée, séjour, cuisine, deux chambres, salle de bains, WC'
      if (!b.etat) b.etat = 'bon'
      for (const a of [b.cave, b.parking]) if (a) (a.numero ||= '12'), (a.lot ||= '204')
      if (!d.debut) {
        const n = new Date(`${TODAY}T12:00:00`)
        d.debut = new Date(Date.UTC(n.getFullYear(), n.getMonth() + 1, 1)).toISOString().slice(0, 10)
      }
      if (!d.fin || d.fin <= d.debut) d.fin = defaultEnd(d.debut)
      if (!(d.loyer.annuel > 0)) d.loyer.annuel = 36000
      if (!(d.loyer.jour >= 1 && d.loyer.jour <= 28)) d.loyer.jour = 1
      if (!d.loyer.paiement) d.loyer.paiement = 'virement'
      if (!(d.charges.parPeriode > 0)) d.charges.parPeriode = (3600 / PERIODS_PER_YEAR[d.loyer.periodicite]) | 0
      if (!(d.charges.annuelles > 0)) d.charges.annuelles = 3600
      if (!(d.depot.montant > 0)) d.depot.montant = suggestedDeposit(d, params)
      if (d.depot.destinataire === 'agence' && !d.agence.avec) d.depot.destinataire = 'bailleur'
      if (!d.indexation.indice) d.indexation.indice = 'IRL'
      if (!(d.indexation.trimestre >= 1 && d.indexation.trimestre <= 4)) d.indexation.trimestre = 2
      if (!(d.indexation.annee > 1990)) d.indexation.annee = 2026
      if (!(d.indexation.valeur > 0)) d.indexation.valeur = 145.17
      if (!d.indexation.premiere) d.indexation.premiere = defaultFirstIndexation(d.debut)
      if (!d.signature.lieu.trim()) d.signature.lieu = 'Monaco'
      if (!d.signature.date) d.signature.date = TODAY
      if (!d.signature.exemplaires) d.signature.exemplaires = 2 + d.preneurs.length - 1
    })
    setBEmails((x) => x.map((e, i) => (validEmail(e) ? e : mail('bailleur', String(i + 1)))))
    setBlocked(null)
    toast({ title: 'Données de démonstration ajoutées', description: 'Seuls les champs vides ont été remplis · vous pouvez tout modifier' })
  }

  const go = (to: number) => {
    setDir(to > step ? 1 : -1)
    setBlocked(null)
    setStep(to)
    window.scrollTo({ top: 0 })
  }
  const next = (force = false) => {
    if (!force && errorsOf(step).length) return setBlocked(step)
    go(step + 1)
  }
  const fix = (i: Issue) => {
    const pg = pageOf(i, data)
    go(pg)
    setBlocked(pg)
    setTimeout(() => {
      const el = document.getElementById(`f-${i.field}`)
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      ;(el?.querySelector('input,select,textarea,button') as HTMLElement | null)?.focus()
    }, 380)
  }

  const downloadDocx = async (ref: string) => {
    const blob = await contractDocxBlob(docOf(data), await logoPng(MARK, 96), await headLogosPng([useStore.getState().agency.logo, useStore.getState().agency.chamberLogo]))
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `bail-${ref.toLowerCase()}-${data.bien.immeubleNom.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.docx`
    a.click()
  }

  // Destinataires de l'envoi : chaque bailleur et chaque preneur
  const recipients = [
    ...bailleurNames.map((name, i) => ({ role: 'Bailleur' as const, name, email: bEmails[i] ?? '', set: (v: string) => setBEmails((x) => x.map((y, j) => (j === i ? v : y))) })),
    ...data.preneurs.map((p, i) => ({ role: 'Preneur' as const, name: p.morale ? p.raisonSociale ?? '' : designation(p), email: p.email ?? '', set: (v: string) => set((d) => void (d.preneurs[i].email = v)) })),
  ]
  const sendNeeds = [
    ...issues.filter((i) => i.level === 'error').map((i) => i.message),
    ...(provisional ? [] : generateDoc(data, params).problems),
    ...(!data.signature.date ? ['date de signature'] : []),
    ...recipients.filter((r) => !validEmail(r.email)).map((r) => `e-mail ${r.role === 'Bailleur' ? 'du bailleur' : 'du preneur'}${r.name.trim() ? ` ${r.name.trim()}` : ''}`),
  ]
  const uniqueNeeds = [...new Set(sendNeeds)]

  /** « Envoyer » : crée le bail dans LocMate, range le contrat, puis l'envoie par e-mail à chaque partie (envoi simulé en démo). */
  const send = () => {
    // Échec visible : on dit ce qui empêche l'envoi, en rouge, plutôt que de griser le bouton
    if (uniqueNeeds.length) return setSendError(uniqueNeeds)
    setSendError(null)
    setBusy(true)
    const status = authorized ? 'signature' : 'a_controler'
    const first = data.preneurs[0]
    const doc = docOf(data)
    const contract = { templateId: provisional ? doc.templateId : data.templateId, version: doc.version, data: structuredClone(data), params: { ...params }, generatedAt: new Date().toISOString(), by: me.name }
    const id = createLease({
      lotId,
      regime: provisional === 'protege' || provisional === 'loi887' ? provisional : 'libre',
      tenant: { civility: first.civilite || 'M.', firstName: first.morale ? (first.raisonSociale ?? '') : first.prenom, lastName: first.morale ? '' : first.nom, email: first.email ?? '', phone: first.telephone ?? '—', birthDate: first.naissanceDate, birthPlace: first.naissanceLieu, nationality: first.nationalite, profession: '—', employer: '—' },
      start: data.debut,
      months: monthsBetween(data.debut, data.fin),
      rent: m.rent,
      charges: m.charges,
      deposit: data.depot.montant,
      paymentDay: data.loyer.jour,
      indexation: 'annuelle',
      terms: { ...termsFromContract(data, params, { by: me.name, ownerIds: [owner.id], insuranceExpiry: others.insurance || undefined, locationRate: others.fee, replacesLeaseId: replacesLeaseId ?? (renewing ? fromLease?.id : undefined) }), deferred },
      status,
      contract,
      existingTenantId: renewing ? fromLease?.tenantId : undefined,
      tenantAddress: first.adresse,
    })
    // Fin exacte du contrat et données du bien saisies une seule fois : reportées dans la fiche
    useStore.setState((s) => ({ leases: s.leases.map((l) => (l.id === id ? { ...l, end: data.fin } : l)) }))
    // Ce qui a été précisé pendant le bail revient dans la fiche du bien (saisi une seule fois)
    editProperty(lotId, { sheet: { lotCopro: data.bien.lot, composition: data.bien.composition, bloc: data.bien.bloc, hasCave: !!data.bien.cave, cave: data.bien.cave ?? undefined, hasParking: !!data.bien.parking, parking: data.bien.parking ?? undefined, etat: data.bien.etat || undefined } })
    if (!agency.manager && data.agence.gerant) updateAgency({ manager: data.agence.gerant })
    const ref = useStore.getState().leases.find((l) => l.id === id)!.ref
    const to = recipients.map((r) => ({ role: r.role, name: r.name, email: r.email.trim() }))
    useStore.getState().addEvent({ date: TODAY, lotId, ownerId: owner.id, kind: 'bail', label: `Bail ${ref} envoyé par e-mail à ${to.map((x) => `${x.name} (${x.email})`).join(', ')}`, actor: me.name })
    const info = { date: TODAY, to, leaseId: id }
    setSent(info)
    parcours?.onSent(info)
    setDone({ ref, status, leaseId: id })
    setBusy(false)
    toast({ title: 'Bail envoyé', description: `Un e-mail est parti à chaque partie (${to.length}).` })
  }

  if (done && !parcours && finished)
    return (
      <div className="luminous flex min-h-full flex-col items-center justify-center px-5 py-16 text-center" data-testid="libre-done">
        <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }} className="btn-brand flex h-20 w-20 items-center justify-center rounded-full text-white">
          <Check size={36} strokeWidth={2.5} />
        </motion.div>
        <h1 className="mt-8 text-[32px] font-extrabold tracking-[-0.035em]">{done.status === 'signature' ? 'Bail envoyé aux parties.' : 'Bail envoyé, à contrôler.'}</h1>
        <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-muted">
          Le contrat {done.ref} ({modelName}) est enregistré dans le dossier du bien et du locataire, avec les données saisies pour le réimprimer ou le renouveler.
          {done.status !== 'signature' && ' Un administrateur ou un gestionnaire doit le valider avant signature.'}
        </p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <Button size="lg" icon={<Printer size={17} />} onClick={() => setPrint('final')}>
            Imprimer le contrat
          </Button>
          <Button size="lg" icon={<Download size={17} />} onClick={() => downloadDocx(done.ref)}>
            Télécharger le .docx
          </Button>
          <Button variant="brand" size="lg" iconRight={<ArrowRight size={17} />} onClick={() => nav(`/biens/${lotId}`)}>
            Voir le bien
          </Button>
        </div>
        <HtmlPrintPreview open={print !== 'off'} html={contractHtml(docOf(data))} name={`bail-${done.ref}.html`} title={`Bail ${done.ref} · ${contractTitle(data)}`} sub={`Format A4 · ${modelName}`} onClose={() => setPrint('off')} extra={<Button variant="secondary" icon={<Download size={16} />} onClick={() => downloadDocx(done.ref)}><span className="hidden sm:inline">Word (.docx)</span></Button>} />
      </div>
    )

  const errorCount = issues.filter((i) => i.level === 'error').length

  return (
    <div className="luminous flex min-h-full flex-col" data-testid="bail-libre">
      <header className="flex h-20 shrink-0 items-center gap-4 px-5 md:px-10">
        <div className="flex items-center gap-2.5">
          <Symbol size={30} />
          <Wordmark className="hidden text-[17px] sm:block" />
        </div>
        <div className="flex flex-1 justify-center gap-1.5">
          {ALL_STEPS.map((t, i) => (
            <button key={t} onClick={() => go(i)} title={t} className="py-2">
              <span className={cn('block h-1 w-11 rounded-full', i < step ? 'bg-[#0f7a4a]' : i === step ? 'bg-brand' : 'bg-[#e6eaf2]')} />
            </button>
          ))}
        </div>
        <span className="hidden text-[13px] font-medium text-faint sm:block">
          {step + 1} / {ALL_STEPS.length} · brouillon enregistré
        </span>
        <Button size="sm" variant="ghost" icon={<Sparkles size={14} />} onClick={fillDemo} data-testid="bail-demo-fill">
          Remplir pour tester
        </Button>
        {parcours && (
          <Button size="sm" onClick={parcours.onLater} data-testid="bail-later">
            Revenir plus tard
          </Button>
        )}
        <button onClick={onBack} aria-label="Fermer" className="flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-white">
          <X size={19} />
        </button>
      </header>

      <div className="mx-auto grid w-full max-w-[1280px] flex-1 gap-10 px-4 pb-12 sm:px-6 md:px-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col pt-4 lg:pt-10">
          {draft && (
            <div className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl border border-brand/30 bg-white/85 px-4 py-3 text-[14px]" data-testid="libre-draft">
              <span className="min-w-0 flex-1">
                Un brouillon de bail pour ce bien existe ({fmtDate(draft.at.slice(0, 10))}).
              </span>
              <Button size="sm" variant="brand" onClick={() => (setData(draft.data), setStep(draft.step), setDraft(null))}>
                Reprendre
              </Button>
              <Button size="sm" onClick={() => setDraft(null)}>
                Recommencer
              </Button>
            </div>
          )}
          {renewing && step === 2 && (
            <div className="mb-6 rounded-2xl bg-frost px-4 py-3 text-[14px] text-electric">
              Renouvellement du bail {fromLease!.ref} : parties, bien et conditions sont repris. Vérifiez les dates, le loyer et l’indice de base.
            </div>
          )}
          <AnimatePresence mode="wait" custom={dir}>
            <motion.div key={step} initial={{ opacity: 0, x: dir * 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: dir * -14 }} transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}>
              {step === 0 && (
                <Q eyebrow={`${kicker} · secteur libre · ${STEP_TITLES[0]}`} title="Qui signe le bail ?" sub={HELP[0]}>
                  <div className="card p-4" id="f-bailleur">
                    {parties.length ? (
                      <div className="space-y-3" data-testid="bail-bailleurs">
                        {parties.map((p, i) => (
                          <OwnerCard key={i} o={p.identity} i={i} n={parties.length} kind="bailleur" showPart={parties.length > 1} onChange={(x) => saveLotParty(lot, i, { ...p.identity, ...x })} />
                        ))}
                        <p className="text-[12px] text-muted">Repris de la fiche du bien et de celles des propriétaires : une modification ici les met à jour.</p>
                      </div>
                    ) : (
                      <>
                        <div className="text-[12px] font-semibold tracking-wide text-faint uppercase">Le bailleur</div>
                        <Input className="mt-2" value={data.bailleur} onChange={(e) => set((d) => void (d.bailleur = e.target.value))} aria-label="Bailleur" />
                      </>
                    )}
                    <Err m={errFor('bailleur')} />
                    <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-[14px]" id="f-agence">
                      <input type="checkbox" checked={data.agence.avec} onChange={(e) => set((d) => void ((d.agence.avec = e.target.checked), !e.target.checked && (d.depot.destinataire = 'bailleur')))} className="mt-1 accent-[#1f6bff]" />
                      <span>
                        <b>Représenté par l’agence</b>
                        <span className="block text-[13px] text-muted">Décochez si le bailleur signe seul : toutes les mentions de l’agence disparaissent du contrat.</span>
                      </span>
                    </label>
                    {data.agence.avec && (
                      <div className="mt-3 rounded-2xl bg-mist px-4 py-3 text-[14px]">
                        <div className="font-semibold">{data.agence.nom}</div>
                        <div className="text-muted">
                          {data.agence.adresse} · RCI {data.agence.rci || '—'}
                        </div>
                        <div className="mt-2 grid grid-cols-2 gap-2">
                          <Mini label="N° RCI" value={data.agence.rci} onChange={(v) => set((d) => void (d.agence.rci = v))} />
                          <Mini label="Gérant en exercice" value={data.agence.gerant} placeholder="Ex. Mme Camille Rinaldi" onChange={(v) => set((d) => void (d.agence.gerant = v))} onBlur={(v) => v && updateAgency({ manager: v })} />
                        </div>
                        <Err m={errFor('agence')} />
                      </div>
                    )}
                  </div>

                  <div className="mt-6 space-y-4">
                    {data.preneurs.map((p, i) => (
                      <div key={i} id={`f-preneur-${i}-nom`}>
                        <OwnerCard
                          o={preneurToParty(p)}
                          i={i}
                          n={data.preneurs.length}
                          kind="cand"
                          title={data.preneurs.length > 1 ? `Preneur ${i + 1}` : 'Le preneur'}
                          onChange={(x) => set((d) => void (d.preneurs[i] = partyToPreneur({ ...preneurToParty(d.preneurs[i]), ...x })))}
                          onDel={() => set((d) => void d.preneurs.splice(i, 1))}
                          onRead={() => set((d) => void (d.preneurs[i] = partyToPreneur({ ...preneurToParty(d.preneurs[i]), ...(d.preneurs[i].morale ? DEMO_ID_CANDIDAT_SOCIETE[0] : DEMO_ID_CANDIDAT[i % 2]) })))}
                        />
                        {[`preneur-${i}-nom`, `preneur-${i}-raison`, `preneur-${i}-civilite`, `preneur-${i}-naissance`, `preneur-${i}-lieu`, `preneur-${i}-nationalite`, `preneur-${i}-adresse`].map((f) => errFor(f) && <Err key={f} m={errFor(f)} />)}
                      </div>
                    ))}
                  </div>
                  {data.preneurs.length < 4 && (
                    <button onClick={() => set((d) => void d.preneurs.push(blankPreneur()))} className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[14px] font-semibold text-body hover:border-brand/40" data-testid="add-preneur">
                      <Plus size={15} /> Ajouter un preneur
                    </button>
                  )}
                  {data.preneurs.length > 1 && <Auto>Plusieurs preneurs : le contrat les rend <b>conjointement et solidairement</b> responsables et accorde le texte au pluriel.</Auto>}
                </Q>
              )}

              {step === 1 && (
                <Q eyebrow={`${kicker} · ${STEP_TITLES[1]}`} title="Quel logement est loué ?" sub={HELP[1]}>
                  {lot.sheet?.furnished && <div className="mb-3 rounded-2xl bg-warn-bg px-4 py-3 text-[13px]">La fiche indique un logement <b>meublé</b> : le modèle CIM 2025 ne comporte pas de clause propre au meublé. À vérifier avant signature (point à valider juridiquement).</div>}
                  <div className="grid grid-cols-2 gap-3">
                    <F id="immeuble" label="Immeuble" err={errFor('immeuble')}>
                      <Input value={data.bien.immeubleNom} onChange={(e) => set((d) => void (d.bien.immeubleNom = e.target.value))} />
                    </F>
                    <F id="rue" label="Rue" err={errFor('rue')}>
                      <Input value={data.bien.immeubleRue} onChange={(e) => set((d) => void (d.bien.immeubleRue = e.target.value))} />
                    </F>
                    <F id="pieces" label="Nombre de pièces" err={errFor('pieces')}>
                      <Input type="number" min={1} value={data.bien.pieces || ''} onChange={(e) => set((d) => void (d.bien.pieces = +e.target.value))} />
                    </F>
                    <F id="numero" label="N° de l’appartement" err={errFor('numero')}>
                      <Input value={data.bien.numero} onChange={(e) => set((d) => void (d.bien.numero = e.target.value))} />
                    </F>
                    <F id="lot" label="N° de lot (copropriété)" err={errFor('lot')} help="Figure dans l’acte de propriété ou le règlement de copropriété.">
                      <Input value={data.bien.lot} onChange={(e) => set((d) => void (d.bien.lot = e.target.value))} placeholder="Ex. 142" aria-label="Numéro de lot" />
                    </F>
                    <div className="grid grid-cols-2 gap-2">
                      <F id="etage" label="Étage" err={errFor('etage')} help="0 = rez-de-chaussée">
                        <Input type="number" value={data.bien.etage ?? ''} onChange={(e) => set((d) => void (d.bien.etage = e.target.value === '' ? null : +e.target.value))} />
                      </F>
                      <F id="bloc" label="Bloc" help="Si l’immeuble en a">
                        <Input value={data.bien.bloc} onChange={(e) => set((d) => void (d.bien.bloc = e.target.value.toUpperCase()))} />
                      </F>
                    </div>
                  </div>
                  <F id="composition" label="Composée comme suit" err={errFor('composition')} className="mt-3">
                    <Textarea rows={2} value={data.bien.composition} onChange={(e) => set((d) => void (d.bien.composition = e.target.value))} aria-label="Composition" />
                  </F>
                  <p className="mt-1 text-[13px] text-muted">
                    Au bail : « Appartement de {data.bien.pieces === 1 ? '1 pièce' : `${data.bien.pieces || '…'} pièces`}, portant le numéro {data.bien.numero || '…'} (lot {data.bien.lot || '…'}) situé au {situation(data.bien.etage, data.bien.bloc) || '…'} ».
                  </p>

                  {(['cave', 'parking'] as const).map((k) => (
                    <AnnexBox key={k} k={k} a={data.bien[k]} err={errFor(k)} onToggle={(on) => set((d) => void (d.bien[k] = on ? { numero: '', lot: '', etage: k === 'cave' ? -1 : -2, bloc: d.bien.bloc } : null))} onChange={(fn) => set((d) => d.bien[k] && fn(d.bien[k]!))} />
                  ))}

                  <div className="mt-6 text-[13px] font-semibold text-body" id="f-etat">
                    État du logement à l’entrée
                  </div>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <Opt on={data.bien.etat === 'neuf'} onClick={() => set((d) => void (d.bien.etat = 'neuf'))} t="État neuf" d="Rendu dans le même état, sans vétusté" />
                    <Opt on={data.bien.etat === 'bon'} onClick={() => set((d) => void (d.bien.etat = 'bon'))} t="Bon état" d="Avec les imperfections notées à l’état des lieux" />
                  </div>
                  <Err m={errFor('etat')} />
                </Q>
              )}

              {step === 2 && (
                <Q eyebrow={`${kicker} · ${STEP_TITLES[2]}`} title="Pour combien de temps ?" sub={HELP[2]}>
                  <div className="grid grid-cols-2 gap-3">
                    <F id="debut" label="Début du bail" err={errFor('debut')}>
                      <Input type="date" value={data.debut} onChange={(e) => set((d) => void ((d.debut = e.target.value), (d.fin = defaultEnd(e.target.value)), (d.indexation.premiere = defaultFirstIndexation(e.target.value))))} aria-label="Début du bail" />
                    </F>
                    <F id="fin" label="Fin du bail" err={errFor('fin')} help="Un an par défaut">
                      <Input type="date" value={data.fin} onChange={(e) => set((d) => void (d.fin = e.target.value))} aria-label="Fin du bail" />
                    </F>
                  </div>
                  <Auto>
                    Au bail : du <b>{data.debut ? fmtDate(data.debut, 'long') : '…'}</b> au <b>{data.fin ? fmtDate(data.fin, 'long') : '…'}</b>, puis reconduction tacite d’un an ; congé possible trois mois avant chaque échéance par lettre recommandée.
                  </Auto>
                </Q>
              )}

              {step === 3 && (
                <Q eyebrow={`${kicker} · ${STEP_TITLES[3]}`} title="Combien, et comment payer ?" sub={HELP[3]}>
                  <div className="grid grid-cols-2 gap-3" id="f-loyer">
                    <F label="Loyer annuel" err={errFor('loyer')}>
                      <Input type="number" min={0} step="0.01" value={data.loyer.annuel || ''} onChange={(e) => set((d) => void (d.loyer.annuel = +e.target.value))} suffix="€" aria-label="Loyer annuel" />
                    </F>
                    <F label="Soit par mois">
                      <Input type="number" min={0} step="0.01" value={data.loyer.annuel ? Math.round((data.loyer.annuel / 12) * 100) / 100 : ''} onChange={(e) => set((d) => void (d.loyer.annuel = Math.round(+e.target.value * 12 * 100) / 100))} suffix="€" aria-label="Loyer mensuel" />
                    </F>
                  </div>
                  <Words x={data.loyer.annuel} />
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <Opt on={data.loyer.mode === 'hors_charges'} onClick={() => set((d) => void (d.loyer.mode = 'hors_charges'))} t="Hors charges" d="Les charges s’ajoutent au loyer" />
                    <Opt on={data.loyer.mode === 'charges_comprises'} onClick={() => set((d) => void (d.loyer.mode = 'charges_comprises'))} t="Charges comprises" d="Aucune charge en sus" />
                  </div>

                  <div className="mt-6 text-[13px] font-semibold text-body">Le loyer est payé</div>
                  <div className="mt-2 grid grid-cols-3 gap-2" data-testid="periodicite">
                    {(['mois', 'trimestre', 'annee'] as Periodicite[]).map((p) => (
                      <Opt key={p} on={data.loyer.periodicite === p} onClick={() => set((d) => void ((d.charges.parPeriode = Math.round(((d.charges.parPeriode * PERIODS_PER_YEAR[d.loyer.periodicite]) / PERIODS_PER_YEAR[p]) * 100) / 100), (d.loyer.periodicite = p)))} t={{ mois: 'Chaque mois', trimestre: 'Chaque trimestre', annee: 'Chaque année' }[p]} />
                    ))}
                  </div>
                  <div className="mt-3 grid grid-cols-[110px_1fr] items-end gap-3">
                    <F id="jour" label="Jour" err={errFor('jour')}>
                      <Input type="number" min={1} max={28} value={data.loyer.jour || ''} onChange={(e) => set((d) => void (d.loyer.jour = +e.target.value))} aria-label="Jour de paiement" />
                    </F>
                    <p className="pb-3 text-[13px] text-muted">
                      d’avance, tous les : <b className="text-ink">{dueDates(data.debut, data.loyer.periodicite, data.loyer.jour || 1)}</b>
                    </p>
                  </div>
                  <div className="mt-4 text-[13px] font-semibold text-body" id="f-paiement">
                    Mode de paiement
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {(['virement', 'prelevement', 'cheque'] as const).map((p) => (
                      <Opt key={p} on={data.loyer.paiement === p} onClick={() => set((d) => void (d.loyer.paiement = p))} t={{ virement: 'Virement', prelevement: 'Prélèvement', cheque: 'Chèque' }[p]} />
                    ))}
                  </div>
                  <Err m={errFor('paiement')} />

                  {data.loyer.mode === 'hors_charges' && (
                    <div className="card mt-6 p-4">
                      <div className="text-[13px] font-semibold text-body">Charges</div>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <Opt on={data.charges.mode === 'provisions'} onClick={() => set((d) => void (d.charges.mode = 'provisions'))} t="Provisions" d="Avance réajustée chaque année sur les charges réelles" />
                        <Opt on={data.charges.mode === 'forfait'} onClick={() => set((d) => void (d.charges.mode = 'forfait'))} t="Forfait" d="Montant fixe, sans régularisation" />
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-3">
                        <F id="charges" label={`Montant ${{ mois: 'par mois', trimestre: 'par trimestre', annee: 'par an' }[data.loyer.periodicite]}`} err={errFor('charges')}>
                          <Input type="number" min={0} step="0.01" value={data.charges.parPeriode || ''} onChange={(e) => set((d) => void ((d.charges.parPeriode = +e.target.value), (d.charges.annuelles = Math.round(+e.target.value * PERIODS_PER_YEAR[d.loyer.periodicite] * 100) / 100)))} suffix="€" aria-label="Charges par période" />
                        </F>
                        <F id="chargesAnnuelles" label="Estimation annuelle" err={errFor('chargesAnnuelles')} help="Sert à l’enregistrement du bail">
                          <Input type="number" min={0} step="0.01" value={data.charges.annuelles || ''} onChange={(e) => set((d) => void (d.charges.annuelles = +e.target.value))} suffix="€" aria-label="Charges annuelles" />
                        </F>
                      </div>
                      <Words x={data.charges.parPeriode} />
                    </div>
                  )}
                  <Auto>
                    Soit <b>{fmtAmount((data.loyer.annuel / perYear) + (data.loyer.mode === 'hors_charges' ? data.charges.parPeriode : 0))} €</b> à chaque échéance ({fmtAmount(m.rent + m.charges)} € par mois).
                  </Auto>
                </Q>
              )}

              {step === 4 && (
                <Q eyebrow={`${kicker} · ${sectorWord} · ${ALL_STEPS[4]}`} title="Dépôt, indexation" sub={HELP[4]}>
                  <div className="card p-4" id="f-depot">
                    <div className="text-[13px] font-semibold text-body">Dépôt de garantie</div>
                    <div className="mt-2 grid grid-cols-[1fr_auto] items-end gap-3">
                      <Input type="number" min={0} step="0.01" value={data.depot.montant || ''} onChange={(e) => set((d) => void (d.depot.montant = +e.target.value))} suffix="€" aria-label="Dépôt de garantie" />
                      <Button size="sm" onClick={() => set((d) => void (d.depot.montant = suggestedDeposit(d, params)))}>
                        {intWords(params.depotMois)} mois · {fmtAmount(suggestedDeposit(data, params))} €
                      </Button>
                    </div>
                    <Words x={data.depot.montant} />
                    <IssueLine i={issues.find((x) => x.field === 'depot' && (x.level === 'warning' || blocked === 4))} />
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <Opt on={data.depot.destinataire === 'agence'} disabled={!data.agence.avec} onClick={() => set((d) => void (d.depot.destinataire = 'agence'))} t="Versé à l’agence" />
                      <Opt on={data.depot.destinataire === 'bailleur'} onClick={() => set((d) => void (d.depot.destinataire = 'bailleur'))} t="Versé au bailleur" />
                    </div>
                  </div>

                  <div className="card mt-4 p-4" id="f-indice">
                    <div className="text-[13px] font-semibold text-body">Indexation annuelle du loyer</div>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <Opt on={data.indexation.indice === 'IRL'} onClick={() => set((d) => void (d.indexation.indice = 'IRL'))} t="IRL" d="Indice de référence des loyers : le plus courant pour l’habitation" />
                      <Opt on={data.indexation.indice === 'ICC'} onClick={() => set((d) => void (d.indexation.indice = 'ICC'))} t="ICC" d="Coût de la construction : plus variable" />
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2" id="f-indiceTrimestre">
                      <F label="Trimestre">
                        <select value={data.indexation.trimestre} onChange={(e) => set((d) => void (d.indexation.trimestre = +e.target.value))} className="h-12 w-full rounded-2xl border border-line-strong bg-white px-3 text-[15px] outline-none" aria-label="Trimestre de l’indice">
                          {[1, 2, 3, 4].map((q) => (
                            <option key={q} value={q}>
                              {q === 1 ? '1er' : `${q}e`} trimestre
                            </option>
                          ))}
                        </select>
                      </F>
                      <F label="Année">
                        <Input type="number" value={data.indexation.annee || ''} onChange={(e) => set((d) => void (d.indexation.annee = +e.target.value))} aria-label="Année de l’indice" />
                      </F>
                      <F id="indiceValeur" label="Valeur" err={errFor('indiceValeur')}>
                        <Input type="number" step="0.01" value={data.indexation.valeur || ''} onChange={(e) => set((d) => void (d.indexation.valeur = +e.target.value))} placeholder="Ex. 145,17" aria-label="Valeur de l’indice" />
                      </F>
                    </div>
                    <p className="mt-1 text-[12px] text-muted">Valeur publiée par l’INSEE pour ce trimestre : LocMate n’invente aucune valeur.</p>
                    <F id="premiere" label="Première indexation" err={errFor('premiere')} className="mt-3" help="Date anniversaire par défaut">
                      <Input type="date" value={data.indexation.premiere} onChange={(e) => set((d) => void (d.indexation.premiere = e.target.value))} aria-label="Première indexation" />
                    </F>
                    <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-[14px]">
                      <input type="checkbox" checked={data.indexation.plancher} onChange={(e) => set((d) => void (d.indexation.plancher = e.target.checked))} className="mt-1 accent-[#1f6bff]" />
                      <span>
                        Plancher : l’indexation ne sera jamais inférieure à <b>{String(params.plancherPct).replace('.', ',')} %</b>
                      </span>
                    </label>
                  </div>

                  <div className="card mt-4 p-4" id="f-signature">
                    <div className="text-[13px] font-semibold text-body">Lieu et exemplaires</div>
                    <div className="mt-2 grid grid-cols-[1fr_160px] gap-2">
                      <Input value={data.signature.lieu} onChange={(e) => set((d) => void (d.signature.lieu = e.target.value))} aria-label="Lieu de signature" />
                      <select value={data.signature.exemplaires} onChange={(e) => set((d) => void (d.signature.exemplaires = +e.target.value))} className="h-12 rounded-2xl border border-line-strong bg-white px-3 text-[14px] outline-none" aria-label="Nombre d’exemplaires">
                        <option value={2}>2 exemplaires</option>
                        <option value={3}>3 exemplaires</option>
                        <option value={4}>4 exemplaires</option>
                      </select>
                    </div>
                    {blocked === 4 && !data.signature.lieu.trim() && <Err m="Indiquez le lieu de signature." />}
                  </div>

                  <Others title="Autres informations (hors contrat)">
                    <F label="Note interne (non reproduite au contrat)">
                      <Textarea rows={3} value={data.note ?? ''} onChange={(e) => set((d) => void (d.note = e.target.value))} aria-label="Note interne" />
                    </F>
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <F label="Assurance habitation : expire le" help="Pour les rappels">
                        <Input type="date" value={others.insurance} onChange={(e) => setOthers({ ...others, insurance: e.target.value })} />
                      </F>
                      <F label="Honoraires de location" help="Pour la comptabilité de l’agence">
                        <Input type="number" step="0.5" value={others.fee} onChange={(e) => setOthers({ ...others, fee: +e.target.value })} suffix="%" />
                      </F>
                    </div>
                  </Others>
                </Q>
              )}

              {step === 5 && (
                <Q eyebrow={`${kicker} · ${sectorWord} · ${ALL_STEPS[5]}`} title="Options" sub={HELP[5]}>
                  {provisional !== 'bureau' ? (
                    <div className="card space-y-3 p-4" data-testid="bail-options">
                      <div className="text-[13px] font-semibold text-body">Options du contrat</div>
                      <label className="flex cursor-pointer items-start gap-2.5 text-[14px]">
                        <input type="checkbox" checked={data.electromenager.present} onChange={(e) => set((d) => void (d.electromenager.present = e.target.checked))} className="mt-1 accent-[#1f6bff]" />
                        <span>
                          <b>Électroménager fourni</b>
                          <span className="block text-[13px] text-muted">Ajoute la clause d’entretien de l’électroménager.</span>
                        </span>
                      </label>
                      {data.electromenager.present && (
                        <div className="ml-6 grid grid-cols-2 gap-2">
                          <Opt on={data.electromenager.etat === 'parfait'} onClick={() => set((d) => void (d.electromenager.etat = 'parfait'))} t="Parfait état" />
                          <Opt on={data.electromenager.etat === 'bon'} onClick={() => set((d) => void (d.electromenager.etat = 'bon'))} t="Bon état" />
                        </div>
                      )}
                      <label className="flex cursor-pointer items-start gap-2.5 text-[14px]">
                        <input type="checkbox" checked={data.bien.clause21} onChange={(e) => set((d) => void (d.bien.clause21 = e.target.checked))} className="mt-1 accent-[#1f6bff]" />
                        <span>
                          <b>Lieux garnis de meubles (clause 2.1)</b>
                          <span className="block text-[13px] text-muted">Le preneur garnit le logement de meubles suffisants pour garantir les loyers. Décochez si la clause n’est pas pertinente.</span>
                        </span>
                      </label>
                    </div>
                  ) : (
                    <div className="rounded-2xl bg-frost px-4 py-3 text-[14px] text-electric">Aucune option standard pour ce modèle. Ajoutez au besoin une clause personnalisée.</div>
                  )}

                  <div className="mt-6 text-[13px] font-semibold text-body">Clauses personnalisées</div>
                  {sortedClauses(data.clauses).length > 0 && (
                    <div className="mt-2 space-y-2" data-testid="clause-list">
                      {sortedClauses(data.clauses).map((c) => (
                        <div key={c.i} className="flex items-start gap-3 rounded-2xl border border-line bg-white px-4 py-3">
                          <div className="min-w-0 flex-1">
                            <b className="text-[14px]">Article {c.art}</b>
                            <p className="mt-0.5 text-[13px] whitespace-pre-line text-muted">{c.txt}</p>
                          </div>
                          <button onClick={() => set((d) => void d.clauses!.splice(c.i, 1))} className="text-[13px] font-semibold text-muted hover:text-crit" aria-label={`Retirer la clause de l’article ${c.art}`}>
                            Retirer
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  {cl.stage === 1 && (
                    <div className="card mt-3 p-4" data-testid="clause-art">
                      <div className="text-[13px] font-semibold text-body">Position de la clause</div>
                      <F label="À quel article cette clause doit-elle figurer ?" className="mt-2">
                        <Input type="number" min={1} step={1} inputMode="numeric" value={cl.art} onChange={(e) => setCl({ ...cl, art: e.target.value })} placeholder="Ex. 12" aria-label="Numéro d’article" />
                      </F>
                      <p className="mt-1.5 text-[12px] text-muted">Indiquez un numéro d’article. Si l’article existe déjà, la clause est placée en dessous du texte existant.</p>
                      <div className="mt-3 flex justify-between">
                        <Button variant="ghost" onClick={() => setCl({ stage: 0, art: '', txt: '' })}>
                          Annuler
                        </Button>
                        <Button variant="brand" disabled={!(parseInt(cl.art, 10) >= 1)} onClick={() => setCl({ ...cl, art: String(parseInt(cl.art, 10)), stage: 2 })} data-testid="clause-next">
                          Continuer →
                        </Button>
                      </div>
                    </div>
                  )}
                  {cl.stage === 2 && (
                    <div className="card mt-3 p-4" data-testid="clause-txt">
                      <div className="text-[13px] font-semibold text-body">Clause personnalisée · article {cl.art}</div>
                      <F label="Texte de la clause" className="mt-2">
                        <Textarea rows={6} value={cl.txt} onChange={(e) => setCl({ ...cl, txt: e.target.value })} placeholder="Rédigez le texte de la clause" aria-label="Texte de la clause" />
                      </F>
                      <div className="mt-3 flex justify-between">
                        <Button variant="ghost" onClick={() => setCl({ stage: 0, art: '', txt: '' })}>
                          Annuler
                        </Button>
                        <Button variant="brand" disabled={!cl.txt.trim()} onClick={() => (set((d) => void (d.clauses = [...(d.clauses ?? []), { art: cl.art, txt: cl.txt.trim() }])), setCl({ stage: 0, art: '', txt: '' }))} data-testid="clause-add">
                          Ajouter la clause
                        </Button>
                      </div>
                    </div>
                  )}
                  {cl.stage === 0 && (
                    <button onClick={() => setCl({ stage: 1, art: '', txt: '' })} className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[14px] font-semibold text-body hover:border-brand/40" data-testid="clause-open">
                      <Plus size={15} /> Ajouter une clause personnalisée
                    </button>
                  )}
                </Q>
              )}

              {step === LAST && (
                <Q eyebrow={`${kicker} · ${sectorWord} · ${ALL_STEPS[LAST]}`} title="Tout est prêt" sub={HELP[LAST]}>
                  <ReadyRecap data={data} params={params} bailleurs={co.length > 1 ? co.map((c) => ({ name: ownersLabel([c]), idt: [c.ne ? `né(e) le ${fmtDate(c.ne, 'long')}` : '', c.lieu ? `à ${c.lieu}` : '', c.nat, c.forme, c.rci ? `RCI ${c.rci}` : ''].filter(Boolean).join(' · ') })) : [{ name: data.bailleur, idt: owner ? `${owner.kind === 'societe' ? 'Société' : 'Personne'}${owner.address && owner.address !== 'À compléter' ? ` · ${owner.address}` : ''}` : '' }]} bureau={provisional === 'bureau'} onEdit={go} />
                  <div className="card mt-4 p-4" id="f-signature">
                    <div className="text-[13px] font-semibold text-body">Signature</div>
                    <F label="Date de signature" help="Renseignez la date à laquelle le bail sera signé." className="mt-2">
                      <Input type="date" value={data.signature.date} onChange={(e) => set((d) => void (d.signature.date = e.target.value))} aria-label="Date de signature" />
                    </F>
                    <p className="mt-2 text-[12px] text-muted">LocMate ne lance aucune demande de signature : cette page recueille seulement la date.</p>
                  </div>
                  <div className="card mt-4 p-4" data-testid="bail-envoi">
                    <div className="flex items-center justify-between">
                      <div className="text-[13px] font-semibold text-body">Envoi du bail</div>
                      {sent && <Status tone="ok">Envoyé</Status>}
                    </div>
                    <p className="mt-1 text-[13px] text-muted">Au clic sur « Envoyer », LocMate envoie automatiquement un e-mail à chaque partie au contrat : le preneur et le bailleur.</p>
                    {sent ? (
                      <>
                        <div className="mt-3 rounded-2xl bg-ok-bg px-4 py-3 text-[14px] font-semibold text-ok">Le bail a été envoyé le {fmtDate(sent.date, 'long')}.</div>
                        <div className="mt-2 divide-y divide-line text-[14px]" data-testid="bail-sent-to">
                          {sent.to.map((x) => (
                            <div key={x.role + x.email} className="flex justify-between gap-3 py-2">
                              <span className="text-muted">{x.role}</span>
                              <span className="text-right">
                                {x.name} · {x.email}
                              </span>
                            </div>
                          ))}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="mt-3 space-y-2">
                          {recipients.map((r, i) => (
                            <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] items-center gap-3">
                              <div className="min-w-0">
                                <b className="block truncate text-[14px]">{r.name.trim() || '—'}</b>
                                <span className="text-[12px] text-muted">{r.role}</span>
                              </div>
                              <Input type="email" value={r.email} onChange={(e) => r.set(e.target.value)} placeholder="adresse e-mail" aria-label={`E-mail · ${r.role} ${r.name}`} />
                            </div>
                          ))}
                        </div>
                        <div className="mt-3 rounded-2xl bg-mist px-4 py-3 text-[13px] text-body">
                          <b>Objet :</b> {provisional ? PROVISOIRE.modele[provisional].split(' · ')[0] : 'Bail d’habitation, secteur libre'} · {data.bien.immeubleNom} · {data.bien.numero}
                          <br />
                          Bonjour, vous trouverez ci-joint le bail relatif à {data.bien.immeubleNom} · {data.bien.numero}, signé le {data.signature.date ? fmtDate(data.signature.date, 'long') : '—'}.
                        </div>
                      </>
                    )}
                  </div>
                </Q>
              )}
            </motion.div>
          </AnimatePresence>

          <div className="mt-10">
            {step < LAST && blocked === step && errorsOf(step).length > 0 && (
              <div className="mb-3 rounded-2xl bg-crit-bg px-4 py-3 text-[14px]" data-testid="step-errors">
                <b>À compléter :</b> {errorsOf(step).map((i) => i.message).join(' ')}
                <button onClick={() => next(true)} className="ml-2 font-semibold text-brand hover:underline">
                  Continuer et compléter plus tard
                </button>
              </div>
            )}
            {step === LAST && !sent && sendError && uniqueNeeds.length > 0 && (
              <div className="mb-3 rounded-2xl border border-crit/30 bg-crit-bg px-4 py-3 text-[14px] text-crit" role="alert" data-testid="send-error">
                <b>L’envoi a échoué.</b> Le bail n’a été envoyé à personne. À corriger : {uniqueNeeds.join(', ')}.
              </div>
            )}
            {step === LAST && !sent && !(sendError && uniqueNeeds.length) && uniqueNeeds.length > 0 && (
              <div className="mb-3 rounded-2xl bg-warn-bg px-4 py-3 text-[14px]" data-testid="send-needs">
                Pour continuer : <b>{uniqueNeeds.slice(0, 4).join(', ')}{uniqueNeeds.length > 4 ? ` et ${uniqueNeeds.length - 4} autre(s)` : ''}</b>
                {issues.some((i) => i.level === 'error') && (
                  <button onClick={() => fix(issues.find((i) => i.level === 'error')!)} className="ml-2 font-semibold text-brand hover:underline">
                    Corriger
                  </button>
                )}
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <button onClick={() => (step === 0 ? onBack() : go(step - 1))} className="flex items-center gap-1.5 text-[15px] font-medium text-muted hover:text-ink">
                <ArrowLeft size={16} /> Retour
              </button>
              {step < LAST ? (
                <Button variant="dark" size="lg" iconRight={<ArrowRight size={17} />} onClick={() => next()} data-testid="bail-next">
                  {step === 5 ? 'Contrôler le bail' : 'Continuer'}
                </Button>
              ) : sent ? (
                <Button variant="brand" size="lg" iconRight={<ArrowRight size={17} />} onClick={() => (parcours ? parcours.onContinue() : setFinished(true))} data-testid="bail-continue">
                  Continuer
                </Button>
              ) : (
                <Button variant="brand" size="lg" loading={busy} onClick={send} data-testid="bail-send">
                  Envoyer ✉
                </Button>
              )}
            </div>
          </div>
        </div>

        <div className="hidden lg:block">
          <div className="sticky top-6 pt-6">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-brand">
                <FileText size={14} /> Le contrat se remplit pendant que vous répondez
              </div>
              <button onClick={() => setPrint('preview')} className="flex items-center gap-1.5 rounded-full border border-line-strong bg-white px-3 py-1 text-[13px] font-semibold text-ink hover:border-brand/40 hover:text-brand">
                <Maximize2 size={13} /> Agrandir
              </button>
            </div>
            <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-[0_24px_60px_-30px_rgba(10,79,224,0.35)]">
              <iframe title="Aperçu du contrat" srcDoc={previewHtml} className="h-[calc(100vh-150px)] w-full" data-testid="libre-live" />
            </div>
          </div>
        </div>
      </div>
      <HtmlPrintPreview
        open={print !== 'off'}
        html={print === 'preview' ? contractHtml(docOf(data)) : ''}
        name="bail-brouillon.html"
        title={`Aperçu · ${contractTitle(data)}`}
        sub={errorCount ? `Brouillon · ${errorCount} information${errorCount > 1 ? 's' : ''} à compléter (surlignée${errorCount > 1 ? 's' : ''})` : `Format A4 · ${modelName} · prêt à générer`}
        onClose={() => setPrint('off')}
        extra={
          <Button variant="secondary" icon={<Download size={16} />} disabled={errorCount > 0} onClick={() => downloadDocx('brouillon')}>
            <span className="hidden sm:inline">Word (.docx)</span>
          </Button>
        }
      />
    </div>
  )
}

function F({ id, label, help, err, className, children }: { id?: string; label: string; help?: string; err?: string; className?: string; children: ReactNode }) {
  return (
    <div id={id ? `f-${id}` : undefined} className={cn('min-w-0', className)}>
      <Lbl t={label}>{children}</Lbl>
      {help && !err && <p className="mt-1 text-[12px] text-muted">{help}</p>}
      <Err m={err} />
    </div>
  )
}
function Err({ m }: { m?: string }) {
  return m ? <p className="mt-1.5 text-[13px] font-medium text-crit">{m}</p> : null
}
function IssueLine({ i }: { i?: Issue }) {
  return i ? <p className={cn('mt-1.5 text-[13px] font-medium', i.level === 'error' ? 'text-crit' : 'text-warn')}>{i.message}</p> : null
}
function Words({ x }: { x: number }) {
  return x > 0 ? (
    <p className="mt-1.5 text-[13px] text-muted">
      En lettres : <span className="font-medium text-ink">{amountWords(x)}</span>
    </p>
  ) : null
}
function Opt({ on, onClick, t, d, disabled }: { on: boolean; onClick: () => void; t: string; d?: string; disabled?: boolean }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className={cn('rounded-2xl border px-3.5 py-2.5 text-left transition disabled:opacity-40', on ? 'border-brand bg-frost shadow-[0_0_0_3px_rgba(31,107,255,0.10)]' : 'border-line bg-white hover:border-line-strong')}>
      <span className={cn('block text-[14px] font-semibold', on ? 'text-electric' : 'text-ink')}>{t}</span>
      {d && <span className="mt-0.5 block text-[12px] leading-snug text-muted">{d}</span>}
    </button>
  )
}
function Mini({ label, value, onChange, onBlur, placeholder }: { label: string; value: string; onChange: (v: string) => void; onBlur?: (v: string) => void; placeholder?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[12px] font-semibold text-muted">{label}</span>
      <input value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} onBlur={(e) => onBlur?.(e.target.value)} className="h-10 w-full rounded-xl border border-line-strong bg-white px-3 text-[14px] outline-none focus:border-brand" />
    </label>
  )
}
function Others({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="mt-4 rounded-2xl border border-dashed border-line-strong">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between px-4 py-3 text-[14px] font-semibold text-muted">
        {title}
        <ChevronDown size={16} className={cn('transition', open && 'rotate-180')} />
      </button>
      {open && <div className="px-4 pb-4">{children}</div>}
    </div>
  )
}

function AnnexBox({ k, a, err, onToggle, onChange }: { k: 'cave' | 'parking'; a: Annexe | null; err?: string; onToggle: (on: boolean) => void; onChange: (fn: (a: Annexe) => void) => void }) {
  const label = k === 'cave' ? 'Cave' : 'Parking'
  return (
    <div className="mt-4 rounded-2xl border border-line bg-white/80 p-3.5" id={`f-${k}`}>
      <label className="flex cursor-pointer items-center gap-2.5 text-[14px] font-semibold">
        <input type="checkbox" checked={!!a} onChange={(e) => onToggle(e.target.checked)} className="accent-[#1f6bff]" aria-label={`${label} louée avec l’appartement`} />
        {label} louée avec l’appartement
      </label>
      {a && (
        <div className="mt-3 grid grid-cols-4 gap-2">
          <Mini label="Numéro" value={a.numero} onChange={(v) => onChange((x) => void (x.numero = v))} />
          <Mini label="Lot" value={a.lot} onChange={(v) => onChange((x) => void (x.lot = v))} />
          <Mini label="Étage" value={a.etage === null ? '' : String(a.etage)} onChange={(v) => onChange((x) => void (x.etage = v === '' || v === '-' ? null : +v))} />
          <Mini label="Bloc" value={a.bloc} onChange={(v) => onChange((x) => void (x.bloc = v.toUpperCase()))} />
        </div>
      )}
      <Err m={err} />
    </div>
  )
}

/** Identité de démonstration lue sur une pièce d'identité fictive (aucune lecture réelle). */
const DEMO_ID: Partial<Preneur> = { civilite: 'Mme', prenom: 'Giulia', nom: 'Marchesi', naissanceDate: '1989-04-22', naissanceLieu: 'Turin', nationalite: 'Italienne' }

function PreneurCard({ i, p, count, errFor, onChange, onRemove }: { i: number; p: Preneur; count: number; errFor: (f: string) => string | undefined; onChange: (fn: (p: Preneur) => void) => void; onRemove: () => void }) {
  const [scan, setScan] = useState(false)
  const f = (k: string) => `preneur-${i}-${k}`
  return (
    <div className="card p-4" data-testid={`preneur-${i}`}>
      <div className="flex items-center justify-between gap-3">
        <div className="text-[12px] font-semibold tracking-wide text-faint uppercase">{count > 1 ? `Preneur ${i + 1}` : 'Le preneur'}</div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-full bg-mist p-0.5 text-[13px] font-semibold">
            {[
              [false, 'Personne'],
              [true, 'Société'],
            ].map(([v, t]) => (
              <button key={String(v)} type="button" onClick={() => onChange((x) => void (x.morale = v as boolean))} className={cn('rounded-full px-3 py-1', !!p.morale === v ? 'bg-white text-ink shadow-sm' : 'text-muted')}>
                {t as string}
              </button>
            ))}
          </div>
          {count > 1 && (
            <button onClick={onRemove} aria-label="Retirer ce preneur" className="flex h-8 w-8 items-center justify-center rounded-full text-faint hover:bg-crit-bg hover:text-crit">
              <Trash2 size={15} />
            </button>
          )}
        </div>
      </div>
      {p.morale ? (
        <div className="mt-3 space-y-3">
          <F id={f('raison')} label="Raison sociale" err={errFor(f('raison'))}>
            <Input value={p.raisonSociale ?? ''} onChange={(e) => onChange((x) => void (x.raisonSociale = e.target.value))} placeholder="Ex. SAM Riviera Conseil" />
          </F>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          {!p.nom && (
            <button
              type="button"
              onClick={() => {
                setScan(true)
                setTimeout(() => (onChange((x) => Object.assign(x, DEMO_ID)), setScan(false)), 1200)
              }}
              className="flex w-full items-center gap-3 rounded-2xl border-2 border-dashed border-ice bg-white/70 px-4 py-3 text-left text-[14px] hover:border-brand"
              data-testid="scan-id"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-frost text-brand">{scan ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand border-t-transparent" /> : <ScanLine size={18} />}</span>
              <span>
                <b>Lire une pièce d’identité</b>
                <span className="block text-[12px] text-muted">Démo : une pièce fictive remplit l’identité, vous vérifiez</span>
              </span>
            </button>
          )}
          <div id={`f-${f('civilite')}`}>
            <div className="flex gap-2">
              {(['Mme', 'M.'] as const).map((c) => (
                <button key={c} type="button" onClick={() => onChange((x) => void (x.civilite = c))} className={cn('h-10 rounded-full border px-4 text-[14px] font-semibold', p.civilite === c ? 'border-brand bg-frost text-electric' : 'border-line bg-white text-body')}>
                  {c === 'Mme' ? 'Madame' : 'Monsieur'}
                </button>
              ))}
            </div>
            <Err m={errFor(f('civilite'))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <F id={f('nom')} label="Prénom" err={errFor(f('nom'))}>
              <Input value={p.prenom} onChange={(e) => onChange((x) => void (x.prenom = e.target.value))} aria-label={`Prénom du preneur ${i + 1}`} />
            </F>
            <F label="Nom">
              <Input value={p.nom} onChange={(e) => onChange((x) => void (x.nom = e.target.value))} aria-label={`Nom du preneur ${i + 1}`} />
            </F>
            <F id={f('naissance')} label={p.civilite === 'Mme' ? 'Née le' : 'Né le'} err={errFor(f('naissance'))}>
              <Input type="date" value={p.naissanceDate} onChange={(e) => onChange((x) => void (x.naissanceDate = e.target.value))} aria-label={`Date de naissance du preneur ${i + 1}`} />
            </F>
            <F id={f('lieu')} label="À" err={errFor(f('lieu'))}>
              <Input value={p.naissanceLieu} onChange={(e) => onChange((x) => void (x.naissanceLieu = e.target.value))} placeholder="Ville de naissance" aria-label={`Lieu de naissance du preneur ${i + 1}`} />
            </F>
            <F id={f('nationalite')} label="Nationalité" err={errFor(f('nationalite'))} className="col-span-2">
              <Input value={p.nationalite} onChange={(e) => onChange((x) => void (x.nationalite = e.target.value))} placeholder="Ex. française" aria-label={`Nationalité du preneur ${i + 1}`} />
            </F>
          </div>
        </div>
      )}
      <F id={f('adresse')} label={p.morale ? 'Siège (« Demeurant »)' : 'Adresse actuelle (« Demeurant »)'} err={errFor(f('adresse'))} className="mt-3">
        <Input value={p.adresse} onChange={(e) => onChange((x) => void (x.adresse = e.target.value))} placeholder="Ex. 4 rue Grimaldi, 98000 Monaco" aria-label={`Adresse du preneur ${i + 1}`} />
      </F>
      <Others title="Autres informations (hors contrat)">
        <div className="grid grid-cols-2 gap-3">
          <F label="E-mail" help="Espace locataire, envoi du contrat">
            <Input value={p.email ?? ''} onChange={(e) => onChange((x) => void (x.email = e.target.value))} />
          </F>
          <F label="Téléphone">
            <Input value={p.telephone ?? ''} onChange={(e) => onChange((x) => void (x.telephone = e.target.value))} />
          </F>
        </div>
      </Others>
      {p.civilite && !p.morale && p.nom && <Status tone="ok" className="mt-3">{`${p.civilite} ${p.prenom} ${p.nom}`}</Status>}
    </div>
  )
}

/** « Tout est prêt » : récapitulatif du bail, chaque carte renvoie à sa page (« Modifier »). */
function ReadyRecap({ data, params, bailleurs, bureau, onEdit }: { data: LibreLease; params: { plancherPct: number }; bailleurs: { name: string; idt: string }[]; bureau: boolean; onEdit: (step: number) => void }) {
  const miss = <span className="rounded bg-warn-bg px-1.5 text-[12px] text-warn italic">à compléter</span>
  const E = (v: ReactNode) => (v === '' || v == null ? miss : v)
  const row = (k: string, v: ReactNode) => (
    <div key={k} className="flex justify-between gap-4 border-t border-[#f1f3f8] py-2 text-[14px] first:border-0">
      <span className="text-muted">{k}</span>
      <span className="text-right font-semibold">{v}</span>
    </div>
  )
  const card = (t: string, step: number, rows: ReactNode) => (
    <div className="card p-4" data-testid={`recap-${step}`}>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[13px] font-bold tracking-wide text-muted uppercase">{t}</span>
        <button onClick={() => onEdit(step)} className="text-[13px] font-semibold text-brand">
          Modifier
        </button>
      </div>
      {rows}
    </div>
  )
  const B = data.bien
  const adr = [B.immeubleNom.trim(), B.immeubleRue.trim()].filter(Boolean).join(' – ')
  const per = { mois: 'mois', trimestre: 'trimestre', annee: 'an' }[data.loyer.periodicite]
  const cs = sortedClauses(data.clauses)
  const desig = `${bureau ? 'Local à usage de bureau' : 'Appartement'}${B.pieces ? ` de ${B.pieces} pièce${B.pieces > 1 ? 's' : ''}` : ''}${B.numero ? `, portant le numéro ${B.numero}` : ''}${B.lot ? ` (lot ${B.lot})` : ''}${situation(B.etage, B.bloc) ? ` situé au ${situation(B.etage, B.bloc)}` : ''}`
  const echeance = data.loyer.annuel / PERIODS_PER_YEAR[data.loyer.periodicite] + (data.loyer.mode === 'hors_charges' ? data.charges.parPeriode : 0)
  return (
    <div className="space-y-3" data-testid="ready-recap">
      {card('Le bailleur', 0, <>{bailleurs.map((b) => row(b.name || '—', b.idt || ''))}{data.agence.avec ? row('Représenté par', `${data.agence.nom} · ${data.agence.gerant}`) : row('Représentation', 'Le bailleur signe seul')}</>)}
      {card(data.preneurs.length > 1 ? 'Les preneurs' : 'Le preneur', 0, data.preneurs.map((p, i) => row(`${i + 1}`, E(p.morale ? p.raisonSociale : `${designation(p)}${p.naissanceDate ? ` · né(e) le ${fmtDate(p.naissanceDate, 'long')}` : ''}${p.naissanceLieu ? ` à ${p.naissanceLieu}` : ''}${p.nationalite ? ` · ${p.nationalite}` : ''}`))))}
      {card('Le logement', 1, <>{row('Désignation', E(desig))}{row('Immeuble', E(adr ? `${adr} – MC 98000 Monaco` : ''))}{B.cave && row('Cave', `n° ${B.cave.numero}${B.cave.lot ? ` (lot ${B.cave.lot})` : ''}`)}{B.parking && row('Parking', `n° ${B.parking.numero}${B.parking.lot ? ` (lot ${B.parking.lot})` : ''}`)}</>)}
      {card('La durée', 2, <>{row('Du', E(data.debut ? fmtDate(data.debut, 'long') : ''))}{row('Au', E(data.fin ? fmtDate(data.fin, 'long') : ''))}{!bureau && row('Reconduction', 'Tacite, par périodes d’un an')}</>)}
      {card('Le loyer', 3, <>{row('Loyer annuel', E(data.loyer.annuel > 0 ? `${fmtAmount(data.loyer.annuel)} € (${fmtAmount(Math.round((data.loyer.annuel / 12) * 100) / 100)} € par mois)` : ''))}{row('Charges', data.loyer.mode === 'hors_charges' ? `${data.charges.mode === 'forfait' ? 'Forfait' : 'Provisions'} · ${fmtAmount(data.charges.parPeriode)} € par ${per}` : 'Comprises')}{row('Paiement', `${{ mois: 'Chaque mois', trimestre: 'Chaque trimestre', annee: 'Chaque année' }[data.loyer.periodicite]} · ${dueDates(data.debut, data.loyer.periodicite, data.loyer.jour || 1)} · ${{ virement: 'virement', prelevement: 'prélèvement', cheque: 'chèque', '': '—' }[data.loyer.paiement]}`)}{echeance > 0 && row('Soit', `${fmtAmount(echeance)} € à chaque échéance`)}{row('Indexation', `${data.indexation.indice || '—'}${data.indexation.plancher ? ` · plancher ${String(params.plancherPct).replace('.', ',')} %` : ''}`)}</>)}
      {card('Le dépôt de garantie', 4, <>{row('Montant', E(data.depot.montant > 0 ? `${fmtAmount(data.depot.montant)} €` : ''))}{row('Versé', data.depot.destinataire === 'agence' ? 'À l’agence' : 'Au bailleur')}</>)}
      {card('Les clauses personnalisées', 5, cs.length ? cs.map((c) => row(`Article ${c.art}`, <span className="font-normal whitespace-pre-line">{c.txt}</span>)) : <p className="mt-1 text-[13px] text-muted">Aucune clause personnalisée.</p>)}
    </div>
  )
}
