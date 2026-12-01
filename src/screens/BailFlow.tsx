import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, Check, Printer, CheckCircle2, Circle, Download, ScanLine, Send, Sparkles, X } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { TODAY } from '../data/seed'
import type { Regime } from '../data/types'
import { eur, fmtDate, pct } from '../lib/format'
import { useMe, useStore } from '../store/store'
import { regimeMeta } from '../lib/status'
import { REGIME_INFO } from '../domain/property'
import { FREQ_LABEL, INDEX_LABEL, METHOD_LABEL, NATURE_LABEL, RENEWAL_LABEL, addDays, addMonths, depositTarget, depositTopUp, generateSchedule, noticeDates, registrationAid, reviseRent, scheduleAlerts, suggestedTerms, type DepositAdjustment, type DepositRule, type ExtraLine, type Frequency, type IndexKind, type IndexMethod, type IndexationRule, type LeaseNature, type LeaseTerms, type Renewal } from '../domain/lease'
import { FROM_LEASE } from './NewProperty'
import BailLibre from './BailLibre'
import { useSheet } from '../ui/PropertySheet'
import { type MateMood, Mate, Button, Input, Select, Spinner, Status, Symbol, Wordmark, cn } from '../ui/kit'
import { LeaseDoc, type LeaseDocData } from '../ui/LeaseDoc'
import { LeasePrintPreview } from '../ui/LeasePrint'
import { USAGE_LABEL, isTaxable, usageOf, vatOf } from '../lib/vat'

const OCR = [
  { key: 'lastName', label: 'Nom', value: 'MARCHESI' },
  { key: 'firstName', label: 'Prénom', value: 'Giulia' },
  { key: 'birthDate', label: 'Née le', value: '1989-04-22' },
  { key: 'birthPlace', label: 'À', value: 'Turin' },
  { key: 'nationality', label: 'Nationalité', value: 'Italienne' },
  { key: 'docNumber', label: 'N° de pièce', value: 'DM4X721K9' },
] as const
type K = (typeof OCR)[number]['key']

const CATS: Record<'protege' | 'loi887', string[]> = {
  protege: ['1° Nationalité monégasque', '2° Étranger lié à un Monégasque (conditions de l’art. 3)', '3° / 4° « Enfant du Pays »', '5° Résidence à Monaco depuis 40 ans sans interruption', 'Après trois publications infructueuses (art. 35) : visa requis'],
  loi887: ['Ascendant ou descendant du propriétaire (ou conjoint, partenaire)', 'Nationalité monégasque', 'Domicilié à Monaco depuis 5 ans et y travaillant depuis plus de 6 mois', 'Travaillant à Monaco depuis au moins 5 ans'],
}

const CLAUSES = [
  { id: 'c1', title: 'Animaux acceptés', body: '[Clause d’exemple] La présence d’un animal domestique est admise sous réserve de n’occasionner aucun trouble.' },
  { id: 'c2', title: 'Résidence principale', body: '[Clause d’exemple] Le logement est occupé à titre de résidence principale par le locataire.' },
  { id: 'c3', title: 'Travaux soumis à accord', body: '[Clause d’exemple] Tout aménagement nécessite l’accord écrit préalable du bailleur.' },
]

const LEASE_DRAFT = 'locmate-bail-brouillon'
const STEP_NAMES = ['Bien', 'Régime', 'Parties', 'Dates et loyer', 'Indexation et dépôt', 'Frais et échéancier', 'Contrôle final']
const iso = () => new Date().toISOString()

/**
 * Nouveau bail : contrat paramétré, parties reliées, échéancier calculé, indexation et dépôt initialisés,
 * alertes créées, document prêt à être contrôlé. Les règles viennent du domaine (domain/lease), jamais de l'écran.
 */
/**
 * Garde-fou avant tout bail : le secteur doit être renseigné et disposer d'un modèle, et la fiche du bien être prête
 * (sauf renouvellement ou duplication d'un bail existant, qui reprend son contrat). Sinon, aucun document n'est généré.
 */
export default function BailFlow() {
  const [params] = useSearchParams()
  const nav = useNavigate()
  const lotParam = params.get('lot')
  const sheet = useSheet(lotParam ?? undefined)
  const canLease = useStore((s) => s.lots.some((l) => l.id === lotParam && l.ownerId))
  if (lotParam && sheet) {
    const { res, ctx } = sheet
    const fromLease = !!params.get('from')
    const blocked = res.gate === 'no_sector' || res.gate === 'no_template' || (res.gate === 'not_ready' && !fromLease) || !canLease
    if (blocked) return <LeaseGate lotId={lotParam} res={res} name={`${ctx.building.name} · ${ctx.lot.number}`} onBack={() => nav(-1)} />
  }
  return <BailFlowInner />
}

export function LeaseGate({ lotId, res, name, onBack, kicker = 'Nouveau bail' }: { lotId: string; res: NonNullable<ReturnType<typeof useSheet>>['res']; name: string; onBack: () => void; kicker?: string }) {
  const nav = useNavigate()
  const title = res.gate === 'no_template' ? 'Modèle de bail non disponible pour ce secteur' : res.gate === 'no_sector' ? 'Secteur à compléter' : 'La fiche du bien n’est pas encore prête'
  const sub =
    res.gate === 'no_template'
      ? `Le ${res.sectorDef?.name.toLowerCase()} (${res.sectorDef?.law}) n’a pas encore de modèle de bail dans LocMate : aucun document inadapté n’est généré. Un bail déjà signé peut être enregistré.`
      : res.gate === 'no_sector'
        ? 'Choisissez le secteur du bien dans sa fiche : il décide des informations demandées et du modèle de bail.'
        : 'Le bail reprend la fiche du bien sans ressaisie. Il manque encore :'
  return (
    <div className="luminous flex min-h-full flex-col">
      <header className="flex h-20 shrink-0 items-center gap-4 px-6 md:px-10">
        <div className="flex items-center gap-2.5">
          <Symbol size={32} beside />
          <Wordmark className="text-[17px]" />
        </div>
        <div className="flex-1" />
        <button onClick={onBack} className="flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-white" aria-label="Fermer">
          <X size={19} />
        </button>
      </header>
      <div className="mx-auto w-full max-w-[620px] flex-1 px-5 pt-10 pb-16" data-testid="lease-gate">
        <div className="text-[14px] font-semibold text-brand">{kicker} · {name}</div>
        <h1 className="mt-2 text-[32px] leading-[1.1] font-extrabold tracking-[-0.035em]">{title}</h1>
        <p className="mt-3 text-[15px] text-muted">{sub}</p>
        {res.gate !== 'no_template' && res.gate !== 'no_sector' && (
          <div className="card mt-6 divide-y divide-line px-5" data-testid="lease-gate-missing">
            {res.leaseMissing.slice(0, 10).map((i) => (
              <button key={i.id} onClick={() => nav(`/biens/${lotId}?tab=fiche`)} className="flex w-full items-center gap-3 py-3 text-left text-[14px] hover:text-brand">
                <span className={cn('h-2 w-2 shrink-0 rounded-full', i.status === 'error' ? 'bg-crit' : 'bg-warn')} />
                <span className="flex-1">{i.msg ?? i.label}</span>
              </button>
            ))}
            {res.leaseMissing.length === 0 && <div className="py-3 text-[14px]">Propriétaire à choisir dans la fiche.</div>}
          </div>
        )}
        <div className="mt-8 flex flex-wrap gap-3">
          <Button variant="brand" size="lg" onClick={() => nav(`/biens/${lotId}?tab=fiche`)}>
            {res.gate === 'no_template' ? 'Retour à la fiche du bien' : 'Compléter la fiche du bien'}
          </Button>
          {res.gate === 'no_template' && (
            <Button size="lg" onClick={() => nav('/import')}>
              Enregistrer un bail déjà signé
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

function BailFlowInner() {
  const [params] = useSearchParams()
  const nav = useNavigate()
  const lots = useStore((s) => s.lots)
  const leases = useStore((s) => s.leases)
  const buildings = useStore((s) => s.buildings)
  const owners = useStore((s) => s.owners)
  const mandates = useStore((s) => s.mandates)
  const createLease = useStore((s) => s.createLease)
  const updateOwner = useStore((s) => s.updateOwner)
  const updateLot = useStore((s) => s.updateLot)
  const toast = useStore((s) => s.toast)
  const me = useMe()
  const importing = params.get('import') === '1'

  // Biens libres d'abord ; un bien occupé reste sélectionnable (remplacement ou bail futur)
  const choices = [...lots].filter((l) => l.status !== 'hors_gestion' && l.ownerId).sort((a, b) => Number(!!b.tenantId === false) - Number(!!a.tenantId === false)).slice(0, 40)
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const [lotId, setLotId] = useState(params.get('lot') ?? 'cap-7B')
  const lot = lots.find((l) => l.id === lotId)!
  // Bien choisi dans la liste : même garde-fou que depuis la fiche
  const sel = useSheet(lotId)
  const selBlocked = !!sel && !params.get('from') && (sel.res.gate === 'no_sector' || sel.res.gate === 'no_template' || sel.res.gate === 'not_ready')
  const building = buildings.find((b) => b.id === lot.buildingId)!
  const owner = owners.find((o) => o.id === lot.ownerId)!
  const mandate = mandates.find((m) => m.ownerId === owner.id)!
  const activeLease = leases.find((x) => x.id === lot.leaseId && (x.status === 'actif' || x.status === 'preavis' || x.status === 'signature'))
  const [occupied, setOccupied] = useState<'' | 'remplacement' | 'differe'>('')
  // Secteur libre (habitation) : parcours guidé sur le modèle CIM 2025
  // Décidé au choix du bien : un régime confirmé pendant l'envoi ne doit pas changer d'écran en cours de route
  const [libreGo, setLibreGo] = useState((!!params.get('lot') && !activeLease) || !!params.get('from'))
  const inherited: Regime = lot.regime ?? building.regime
  const libre = useMemo(() => inherited === 'libre' && lot.type !== 'Bureau' && lot.type !== 'Parking', [lotId]) // eslint-disable-line react-hooks/exhaustive-deps
  const [regime, setRegime] = useState<Regime>(inherited)
  const [regimeOk, setRegimeOk] = useState(lot.regimeCheck?.status === 'confirme')
  const [nature, setNature] = useState<LeaseNature>(lot.type === 'Bureau' ? 'bureau_commercial' : lot.type === 'Parking' ? 'parking_cave' : 'habitation')
  const [cat, setCat] = useState('')
  const [habitat, setHabitat] = useState({ model: true, visaNumber: '', visaDate: '', copies: 3 })
  const [scan, setScan] = useState<'idle' | 'scan' | 'read' | 'done'>(importing ? 'done' : 'idle')
  const [ocr, setOcr] = useState<Partial<Record<K, string>>>(importing ? { lastName: FROM_LEASE.tenant.lastName.toUpperCase(), firstName: FROM_LEASE.tenant.firstName, birthDate: '1985-06-12', birthPlace: 'Lyon', nationality: 'Française', docNumber: 'FR85DEMO' } : {})
  const [ok, setOk] = useState(importing)
  const [email, setEmail] = useState(importing ? FROM_LEASE.tenant.email : '')
  const [phone, setPhone] = useState('')
  const [iban, setIban] = useState('')
  const [currentAddress, setCurrentAddress] = useState('')
  const [coTenants, setCoTenants] = useState<{ name: string; email?: string }[]>([])
  const [guarantors, setGuarantors] = useState<LeaseTerms['parties']['guarantors']>([])
  const [coOwners, setCoOwners] = useState<string[]>([])
  const [insuranceExpiry, setInsuranceExpiry] = useState('')
  const [residenceCard, setResidenceCard] = useState('')
  // Dates, loyer, fréquence
  const sug0 = suggestedTerms(inherited, nature, lot.details?.availability && lot.details.availability > TODAY ? lot.details.availability : '2026-11-01')
  const [start, setStart] = useState(importing ? FROM_LEASE.start : lot.details?.availability && lot.details.availability > TODAY ? lot.details.availability : '2026-11-01')
  const [months, setMonths] = useState(importing ? FROM_LEASE.months : sug0.months)
  const [renewal, setRenewal] = useState<Renewal>('tacite')
  const [noticeTenant, setNoticeTenant] = useState(3)
  const [noticeOwner, setNoticeOwner] = useState(3)
  const [alertLead, setAlertLead] = useState(1)
  const [rent, setRent] = useState(importing ? FROM_LEASE.rent : lot.rent)
  const [charges, setCharges] = useState(importing ? FROM_LEASE.charges : lot.charges)
  const [frequency, setFrequency] = useState<Frequency>('mensuelle')
  const [switchTo, setSwitchTo] = useState<{ on: boolean; from: string; frequency: Frequency }>({ on: false, from: '', frequency: 'trimestrielle' })
  const [extras, setExtras] = useState<ExtraLine[]>([])
  const [extra, setExtra] = useState({ label: '', amount: 0, imputation: 'locataire' as ExtraLine['imputation'], justification: '' })
  // Indexation
  const [ix, setIx] = useState<IndexationRule>({ kind: sug0.indexKind, method: 'meme_trimestre', refPeriod: '', refValue: undefined, floorPct: sug0.floorPct, firstRevision: sug0.firstRevision, frequencyMonths: 12, history: [] })
  const [simIndex, setSimIndex] = useState<number | undefined>(undefined)
  const [showCalc, setShowCalc] = useState(false)
  const [manual, setManual] = useState<{ open: boolean; rent: number; reason: string }>({ open: false, rent: 0, reason: '' })
  // Dépôt
  const [dep, setDep] = useState<DepositRule>({ months: importing ? Math.round(FROM_LEASE.deposit / FROM_LEASE.rent) : sug0.depositMonths, base: regime === 'protege' ? 'loyer' : sug0.depositBase, holder: lot.file?.mandate.depositHolder ?? 'agence', readjust: true })
  const [depException, setDepException] = useState<{ status: '' | 'reporte' | 'non_applique'; reason: string }>({ status: '', reason: '' })
  // Frais
  const [fees, setFees] = useState({ locationRate: 10, redaction: 0, vatRate: 20, registrationRate: sug0.registrationRate as number | null, stamps: 0 })
  const [audit, setAudit] = useState<LeaseTerms['audit']>([])
  const [reviewed, setReviewed] = useState(false)
  const [clauses, setClauses] = useState<string[]>([])
  const [send, setSend] = useState<'idle' | 'run' | 'done'>('idle')
  const [print, setPrint] = useState(false)
  const vatOn = useStore((s) => s.features.tva)
  const [sendStep, setSendStep] = useState(0)
  const [ref, setRef] = useState('')
  const [finalStatus, setFinalStatus] = useState<'signature' | 'a_controler'>('signature')
  const insertion = useStore((s) => s.obligations.filter((o) => o.lotId === lotId && o.kind === 'insertion_jdm').sort((a, b) => Number(b.status === 'fait') - Number(a.status === 'fait'))[0])
  const confirmInsertion = useStore((s) => s.confirmInsertion)
  const [jdm, setJdm] = useState({ date: '', ref: '', attest: false })
  const published = insertion?.status === 'fait'

  // Changement de bien : on reprend propriétaire, régime, conditions connues
  useEffect(() => {
    if (importing) return
    const r = lot.regime ?? building.regime
    setRegime(r)
    setRegimeOk(lot.regimeCheck?.status === 'confirme')
    setRent(lot.rent)
    setCharges(lot.charges)
    setOccupied('')
    setDep((d) => ({ ...d, holder: lot.file?.mandate.depositHolder ?? 'agence' }))
  }, [lotId]) // eslint-disable-line react-hooks/exhaustive-deps
  // Date d'effet modifiée : la première révision suit (anniversaire), sauf saisie manuelle ultérieure
  useEffect(() => {
    if (start) setIx((x) => ({ ...x, firstRevision: addMonths(start, 12) }))
  }, [start])
  // Régime ou nature changés : nouvelles suggestions (jamais imposées)
  useEffect(() => {
    const sg = suggestedTerms(regime, nature, start)
    setMonths((m) => (importing ? m : sg.months))
    setIx((x) => ({ ...x, kind: sg.indexKind, floorPct: sg.floorPct, firstRevision: sg.firstRevision }))
    setFees((f) => ({ ...f, registrationRate: sg.registrationRate }))
    if (regime === 'protege') setDep((d) => ({ ...d, base: 'loyer' }))
  }, [regime, nature]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Calculs du domaine ──
  // Dernier jour inclus : un bail de 36 mois au 15/10/2026 finit le 14/10/2029
  const end = addDays(addMonths(start, months), -1)
  const effectiveStart = occupied === 'remplacement' && activeLease && start <= TODAY ? start : start
  const freqChanges = switchTo.on && switchTo.from ? [{ from: switchTo.from, frequency: switchTo.frequency }] : []
  const revision = ix.kind !== 'aucune' && ix.refValue && simIndex ? reviseRent({ rent, refIndex: ix.refValue, newIndex: simIndex, method: ix.method, floorPct: ix.floorPct, capPct: ix.capPct }) : null
  const revisedRent = manual.open && manual.rent > 0 && manual.reason.trim() ? manual.rent : revision && revision.ok ? revision.newRent : ix.floorPct !== undefined && ix.kind !== 'aucune' ? Math.round(rent * (1 + ix.floorPct / 100) * 100) / 100 : undefined
  const rentChanges = revisedRent && ix.firstRevision < end ? [{ from: ix.firstRevision, rent: revisedRent, note: 'Loyer révisé' }] : []
  const schedule = useMemo(() => generateSchedule({ start: effectiveStart, end, rent, charges, frequency, frequencyChanges: freqChanges, rentChanges, extraLines: extras, count: 24 }), [effectiveStart, end, rent, charges, frequency, switchTo.on, switchTo.from, switchTo.frequency, revisedRent, ix.firstRevision, extras]) // eslint-disable-line react-hooks/exhaustive-deps
  const target = depositTarget(dep, rent, charges)
  const targetAfter = revisedRent ? depositTarget(dep, revisedRent, charges) : undefined
  const topUp = targetAfter !== undefined && dep.readjust ? depositTopUp(targetAfter, target) : 0
  const regAid = registrationAid(rent, charges, fees.registrationRate)
  const locationFee = Math.round(rent * 12 * (fees.locationRate / 100) * 100) / 100
  const alerts = scheduleAlerts({ start, end, regime, terms: { indexation: ix, noticeTenantMonths: noticeTenant, noticeOwnerMonths: noticeOwner, alertLeadMonths: alertLead, renewal, insuranceExpiry: insuranceExpiry || undefined, residenceCardExpiry: residenceCard || undefined, frequencyChanges: freqChanges, frequency } })
  const nd = noticeDates(end, Math.max(noticeTenant, noticeOwner), alertLead)
  const nextAlert = alerts.find((a) => a.date >= TODAY)
  const fee = Math.round(((mandate.base === 'cc_encaisse' ? rent + charges : rent) * mandate.rate) / 100)
  const regimeBlocks = REGIME_INFO[regime].blocksLease || (!regimeOk && regime !== inherited ? false : !regimeOk && (regime === 'a_confirmer' || regime === 'autre'))
  const authorized = me.role === 'admin' || me.role === 'gestionnaire'
  const tenantName = ocr.lastName ? `${ocr.firstName ?? ''} ${ocr.lastName.charAt(0)}${ocr.lastName.slice(1).toLowerCase()}`.trim() : ''

  const missing = [
    !owner.address || owner.address === 'À compléter' ? 'Adresse du propriétaire' : '',
    !owner.iban || owner.iban === 'À compléter' ? 'IBAN du propriétaire (versement des loyers)' : '',
    !lot.surface && nature === 'habitation' ? 'Surface du logement' : '',
    !rent ? 'Loyer' : '',
    ix.kind !== 'aucune' && !ix.refValue ? 'Valeur de l’indice de référence (saisie vérifiée)' : '',
    regime === 'protege' && habitat.model && !habitat.visaNumber ? 'Visa de l’Habitat (n°) : à saisir dès réception' : '',
  ].filter(Boolean)
  const blockingMissing = missing.filter((m) => !m.startsWith('Visa'))
  const valid = [
    (!activeLease || occupied !== '') && !selBlocked,
    regime !== 'a_confirmer' && (regime === 'libre' || regime === 'autre' || nature !== 'habitation' || ((regime === 'protege' || regime === 'loi887') && !!cat && published)),
    ok && /.+@.+\..+/.test(email),
    rent > 0 && !!start && months > 0 && (!switchTo.on || !!switchTo.from),
    (ix.kind === 'aucune' || (!!ix.firstRevision && ix.frequencyMonths > 0)) && dep.months >= 0 && (!depException.status || !!depException.reason.trim()),
    true,
    true,
  ]

  // Brouillon autosauvegardé (reprise après interruption)
  useEffect(() => {
    try {
      localStorage.setItem(LEASE_DRAFT, JSON.stringify({ lotId, step, regime, nature, start, months, rent, charges, frequency, ix, dep, at: iso() }))
    } catch {
      /* stockage indisponible */
    }
  }, [lotId, step, regime, nature, start, months, rent, charges, frequency, ix, dep])

  const log = (action: string, field?: string, before?: string, after?: string, reason?: string) => setAudit((a) => [...a, { at: iso(), by: me.name, action, field, before, after, reason }])
  const go = (to: number) => {
    setDir(to > step ? 1 : -1)
    setStep(to)
  }
  const runScan = () => {
    setScan('scan')
    setOcr({})
    setOk(false)
    setTimeout(() => {
      setScan('read')
      OCR.forEach((f, i) => setTimeout(() => setOcr((o) => ({ ...o, [f.key]: f.value })), 200 + i * 240))
      setTimeout(() => setScan('done'), 200 + OCR.length * 240 + 150)
    }, 1600)
  }
  const terms = (): LeaseTerms => ({
    nature,
    renewal,
    noticeTenantMonths: noticeTenant,
    noticeOwnerMonths: noticeOwner,
    alertLeadMonths: alertLead,
    frequency,
    frequencyChanges: freqChanges,
    extraLines: extras,
    indexation: { ...ix, history: revisedRent ? [{ date: ix.firstRevision, status: manual.open && manual.reason ? 'validee' : revision?.ok && revision.needsValidation ? 'a_verifier' : 'prevue', oldRent: rent, newRent: revisedRent, indexValue: simIndex, reason: manual.open ? manual.reason : undefined, by: me.name }] : [] },
    deposit: dep,
    depositHistory: [
      { date: start, label: 'Dépôt de garantie initial', target, held: 0, toCall: target, status: 'a_appeler', by: me.name },
      ...(targetAfter !== undefined && dep.readjust ? [{ date: ix.firstRevision, label: 'Réajustement à la première révision (prévision)', target: targetAfter, held: target, toCall: depException.status ? 0 : topUp, status: (depException.status || 'ajustement_du') as DepositAdjustment['status'], reason: depException.reason || undefined, by: me.name }] : []),
    ],
    fees: { locationRate: fees.locationRate, redaction: fees.redaction, vatRate: fees.vatRate, registrationRate: fees.registrationRate, registrationValidated: false, stamps: fees.stamps },
    parties: { ownerIds: [owner.id, ...coOwners], coTenants, guarantors },
    docs: [{ kind: 'Pièce d’identité', name: `Identité ${tenantName}` }, ...(insuranceExpiry ? [{ kind: 'Assurance', name: 'Attestation d’assurance', expiry: insuranceExpiry }] : []), ...(residenceCard ? [{ kind: 'Carte de séjour', name: 'Carte de séjour', expiry: residenceCard }] : [])],
    insuranceExpiry: insuranceExpiry || undefined,
    residenceCardExpiry: residenceCard || undefined,
    habitat: regime === 'protege' ? { model: habitat.model, visaNumber: habitat.visaNumber || undefined, visaDate: habitat.visaDate || undefined, copies: habitat.copies } : undefined,
    replacesLeaseId: occupied === 'remplacement' ? activeLease?.id : undefined,
    deferred: occupied === 'differe',
    schedule,
    alerts,
    audit,
    version: 0,
    validatedBy: me.name,
    validatedAt: iso(),
  })
  const sendLease = () => {
    const status = authorized && !regimeBlocks ? 'signature' : 'a_controler'
    setFinalStatus(status)
    setSend('run')
    ;[1, 2, 3].forEach((n) => setTimeout(() => setSendStep(n), 650 * n))
    setTimeout(() => {
      if (regime !== inherited || (!regimeOk && regime !== 'a_confirmer' && regime !== 'autre')) updateLot(lotId, { regime, regimeCheck: { status: 'confirme', basis: 'Confirmé à la création du bail', by: me.name, at: TODAY } })
      const id = createLease({
        lotId,
        regime,
        tenant: { civility: 'Mme', firstName: ocr.firstName ?? '', lastName: ocr.lastName ? ocr.lastName.charAt(0) + ocr.lastName.slice(1).toLowerCase() : '', email, phone: phone || '—', birthDate: ocr.birthDate ?? '', birthPlace: ocr.birthPlace ?? '', nationality: ocr.nationality ?? '', profession: '—', employer: '—' },
        start,
        months,
        rent,
        charges,
        deposit: target,
        paymentDay: 1,
        indexation: ix.kind === 'aucune' ? 'aucune' : 'annuelle',
        terms: terms(),
        status,
      })
      try {
        localStorage.removeItem(LEASE_DRAFT)
      } catch {
        /* rien */
      }
      setRef(useStore.getState().leases.find((x) => x.id === id)!.ref)
      setSend('done')
    }, 650 * 4)
  }

  const docData: LeaseDocData = {
    ref: ref || undefined,
    regime,
    lot,
    building,
    owner,
    tenant: { civility: ocr.lastName ? 'Mme' : undefined, firstName: ocr.firstName, lastName: ocr.lastName, birthDate: ocr.birthDate, birthPlace: ocr.birthPlace, nationality: ocr.nationality, docNumber: ocr.docNumber },
    start: step >= 3 ? start : undefined,
    months: step >= 3 ? months : undefined,
    rent: step >= 3 ? rent : undefined,
    charges: step >= 3 ? charges : undefined,
    deposit: step >= 4 ? target : undefined,
    paymentDay: step >= 3 ? 1 : undefined,
    clauses: CLAUSES.filter((c) => clauses.includes(c.id)),
  }
  const doc = <LeaseDoc d={docData} />
  const first = schedule[0]
  const fmtFreq = (f: Frequency) => FREQ_LABEL[f].toLowerCase()

  if (libre && libreGo)
    return <BailLibre lotId={lotId} fromLeaseId={params.get('from') ?? undefined} mode={params.get('mode') === 'dup' ? 'dup' : 'renew'} importing={importing} replacesLeaseId={occupied === 'remplacement' ? activeLease?.id : undefined} deferred={occupied === 'differe'} onBack={() => (params.get('lot') ? nav(-1) : setLibreGo(false))} />

  if (send === 'done')
    return (
      <div className="luminous flex min-h-full flex-col items-center justify-center px-5 py-16 text-center" data-testid="lease-created">
        <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }} className="btn-brand relative flex h-20 w-20 items-center justify-center rounded-full text-white">
          <motion.span className="absolute inset-0 rounded-full border-2 border-brand" initial={{ scale: 1, opacity: 0.6 }} animate={{ scale: 1.9, opacity: 0 }} transition={{ duration: 1.3, repeat: 1 }} />
          <Check size={36} strokeWidth={2.5} />
        </motion.div>
        <h1 className="mt-8 text-[32px] font-extrabold tracking-[-0.035em]">{finalStatus === 'signature' ? 'Bail contrôlé, envoyé pour signature.' : 'Bail enregistré, à contrôler.'}</h1>
        <p className="mt-3 max-w-md text-[15px] leading-relaxed text-muted">
          {finalStatus === 'signature' ? `${tenantName} et ${owner.name} reçoivent le contrat ${ref}. Il deviendra actif à la signature : l’échéancier, le dépôt et les ${alerts.length} alertes sont prêts.` : `Le contrat ${ref} attend la validation d’un utilisateur autorisé${regimeBlocks ? ' et la confirmation du régime' : ''} avant tout envoi.`}
        </p>
        <div className="mt-10 flex gap-3">
          <Button size="lg" onClick={() => nav('/')}>
            Accueil
          </Button>
          <Button size="lg" icon={<Printer size={17} />} onClick={() => setPrint(true)}>
            Imprimer le contrat
          </Button>
          <Button variant="brand" size="lg" iconRight={<ArrowRight size={17} />} onClick={() => nav(`/biens/${lotId}`)}>
            Voir le bien
          </Button>
        </div>
        <LeasePrintPreview open={print} d={docData} onClose={() => setPrint(false)} />
      </div>
    )

  return (
    <div className="luminous flex min-h-full flex-col">
      <header className="flex h-20 shrink-0 items-center gap-4 px-6 md:px-10">
        <div className="flex items-center gap-2.5">
          <Symbol size={30} beside />
          <Wordmark className="text-[17px]" />
        </div>
        <div className="flex flex-1 justify-center gap-1.5">
          {STEP_NAMES.map((_, i) => (
            <motion.span key={i} className={cn('h-1 rounded-full', i <= step ? 'bg-brand' : 'bg-ice')} animate={{ width: i === step ? 36 : 16 }} />
          ))}
        </div>
        <span className="hidden text-[13px] font-medium text-faint sm:block">
          {step + 1} / {STEP_NAMES.length} · brouillon enregistré
        </span>
        <button onClick={() => nav(-1)} className="flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-white">
          <X size={19} />
        </button>
      </header>

      <div className="mx-auto grid w-full max-w-[1280px] flex-1 gap-10 px-6 pb-12 md:px-10 lg:grid-cols-[minmax(0,540px)_1fr]">
        <div className="flex flex-col pt-6 lg:pt-14">
          <AnimatePresence mode="wait" custom={dir}>
            <motion.div key={step} initial={{ opacity: 0, x: dir * 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: dir * -14 }} transition={{ duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }}>
              {step === 0 && (
                <Q eyebrow="Nouveau bail" title="Quel bien souhaitez-vous louer ?">
                  <div className="max-h-[380px] space-y-2.5 overflow-y-auto pr-1">
                    {choices.map((l) => {
                      const b = buildings.find((x) => x.id === l.buildingId)!
                      const on = l.id === lotId
                      return (
                        <button key={l.id} onClick={() => setLotId(l.id)} className={cn('flex w-full items-center gap-4 rounded-2xl border bg-white p-4 text-left transition-all', on ? 'border-brand shadow-[0_0_0_4px_rgba(31,107,255,0.12)]' : 'border-line hover:border-[#c3d6fb]')}>
                          <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2', on ? 'border-brand bg-brand' : 'border-line-strong')}>{on && <span className="h-2 w-2 rounded-full bg-white" />}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[15px] font-semibold">
                              {b.name} · {l.number}
                            </span>
                            <span className="block text-[13px] text-muted">
                              {b.quartier} · {l.type} · {l.surface} m² · {regimeMeta[l.regime ?? b.regime].short}
                            </span>
                          </span>
                          {l.tenantId ? <Status tone="warn">Occupé</Status> : <span className="num text-[15px] font-semibold">{eur(l.rent)}</span>}
                        </button>
                      )
                    })}
                  </div>
                  {activeLease && (
                    <div className="card mt-4 p-4 ring-1 ring-warn/40" data-testid="occupied-warning">
                      <div className="text-[14px] font-bold">Ce bien a déjà un bail en cours ({activeLease.ref}, jusqu’au {fmtDate(activeLease.end)}).</div>
                      <div className="mt-2 grid gap-2 sm:grid-cols-3">
                        {(
                          [
                            ['remplacement', 'Renouvellement / remplacement', 'Le nouveau bail référence et clôt l’actuel à son activation'],
                            ['differe', 'Bail futur, date différée', 'Le bail actuel continue jusque-là'],
                          ] as const
                        ).map(([k, t, d]) => (
                          <button key={k} onClick={() => setOccupied(k)} className={cn('rounded-2xl border p-3 text-left text-[13px]', occupied === k ? 'border-brand bg-frost' : 'border-line bg-white')}>
                            <span className="block font-semibold">{t}</span>
                            <span className="block text-[12px] text-muted">{d}</span>
                          </button>
                        ))}
                        <button onClick={() => nav(-1)} className="rounded-2xl border border-line bg-white p-3 text-left text-[13px] font-semibold text-muted">
                          Annuler
                        </button>
                      </div>
                    </div>
                  )}
                  {selBlocked && sel && (
                    <div className="card mt-4 flex flex-wrap items-center gap-3 p-4 ring-1 ring-warn/40" data-testid="lease-gate-inline">
                      <span className="min-w-0 flex-1 text-[14px]">
                        <b>{sel.res.gate === 'no_template' ? 'Modèle de bail non disponible pour ce secteur.' : sel.res.gate === 'no_sector' ? 'Secteur à compléter.' : 'Fiche du bien à compléter avant le bail.'}</b>{' '}
                        <span className="text-muted">{sel.res.gate === 'not_ready' ? `${sel.res.leaseMissing.length} information${sel.res.leaseMissing.length > 1 ? 's' : ''} manque${sel.res.leaseMissing.length > 1 ? 'nt' : ''}.` : ''}</span>
                      </span>
                      <Button size="sm" onClick={() => nav(`/biens/${lotId}?tab=fiche`)}>
                        Ouvrir la fiche
                      </Button>
                    </div>
                  )}
                  <Auto>
                    Repris du bien : propriétaire <b>{owner.name}</b>, mandat <b>{mandate.ref}</b>, régime <b>{regimeMeta[inherited].short}</b>, adresse {building.address}
                    {lot.file ? <>, dépôt conservé par <b>{lot.file.mandate.depositHolder === 'agence' ? 'l’agence' : 'le propriétaire'}</b></> : null}.
                  </Auto>
                </Q>
              )}

              {step === 1 && (
                <Q eyebrow="Type de bail et régime" title="Quel cadre pour ce bail ?">
                  <div className="text-[13px] font-semibold text-body">Régime (hérité du bien)</div>
                  <div className="mt-2 space-y-2" data-testid="lease-regime">
                    {(['libre', 'protege', 'loi887', 'autre', 'a_confirmer'] as Regime[]).map((v) => {
                      const on = regime === v
                      return (
                        <button key={v} onClick={() => (setRegime(v), setCat(''), setRegimeOk(v !== 'a_confirmer'), v !== regime && log('Régime modifié à la création du bail', 'régime', regimeMeta[regime].short, regimeMeta[v].short))} className={cn('w-full rounded-2xl border bg-white px-4 py-3 text-left transition-all', on ? 'border-brand shadow-[0_0_0_4px_rgba(31,107,255,0.12)]' : 'border-line hover:border-[#c3d6fb]')}>
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="text-[15px] font-bold">{regimeMeta[v].label}</span>
                            {inherited === v && <Status tone={lot.regimeCheck?.status === 'confirme' ? 'ok' : 'brand'}>{lot.regimeCheck?.status === 'confirme' ? 'Confirmé sur le bien' : 'Repris du bien'}</Status>}
                          </span>
                          {on && <span className="mt-0.5 block text-[13px] text-muted">{REGIME_INFO[v].explain}</span>}
                        </button>
                      )
                    })}
                  </div>
                  {regime === 'a_confirmer' && <div className="mt-3 rounded-2xl bg-warn-bg px-4 py-3 text-[13px]">Choisissez le régime applicable : les règles financières du bail en dépendent.</div>}
                  {regime === 'autre' && <div className="mt-3 rounded-2xl bg-warn-bg px-4 py-3 text-[13px]">Régime « autre » : aucune règle automatique. Le bail pourra être préparé, mais restera « à contrôler » jusqu’à précision du régime.</div>}
                  <div className="mt-5 text-[13px] font-semibold text-body">Nature du bail</div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {(Object.keys(NATURE_LABEL) as LeaseNature[]).map((k) => (
                      <button key={k} onClick={() => setNature(k)} className={cn('h-11 rounded-2xl border text-[14px] font-semibold', nature === k ? 'border-brand bg-frost text-electric' : 'border-line bg-white text-body')}>
                        {NATURE_LABEL[k]}
                      </button>
                    ))}
                  </div>
                  {nature === 'bureau_commercial' && <div className="mt-3 rounded-2xl bg-mist px-4 py-3 text-[13px] text-body">Bail professionnel ou commercial : les règles habitation ne sont pas reprises (indexation, dépôt, préavis à paramétrer). Spécification dédiée à venir.</div>}
                  {(regime === 'protege' || regime === 'loi887') && nature === 'habitation' && (
                    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="card mt-5 p-5">
                      <div className="text-[14px] font-bold">Éligibilité du locataire</div>
                      <div className="mt-1 text-[13px] text-muted">{regime === 'protege' ? 'Catégories et ordre de priorité · loi n° 1.235, art. 3 · attestation d’inscription (AM n° 2000-609, art. 1er)' : 'Personnes pouvant louer · loi n° 887, art. 3 · règles distinctes du secteur protégé, à confirmer'}</div>
                      <div className="mt-3 space-y-1.5">
                        {(CATS[regime as 'protege' | 'loi887'] ?? []).map((c) => (
                          <label key={c} className={cn('flex cursor-pointer items-start gap-2.5 rounded-xl px-3 py-2 text-[14px]', cat === c ? 'bg-frost text-ink' : 'text-body hover:bg-mist')}>
                            <input type="radio" checked={cat === c} onChange={() => setCat(c)} className="mt-0.5 accent-[#1f6bff]" />
                            {c}
                          </label>
                        ))}
                      </div>
                      <div className="mt-3 text-[12px] text-faint">Référentiel à valider juridiquement. LocMate trace le choix, il ne décide pas de l’éligibilité.</div>
                    </motion.div>
                  )}
                  {regime === 'protege' && nature === 'habitation' && (
                    <div className="card mt-4 space-y-3 p-5" data-testid="habitat-workflow">
                      <div className="text-[14px] font-bold">Démarches Habitat (loi n° 1.235)</div>
                      <label className="flex items-center gap-2 text-[14px]">
                        <input type="checkbox" checked={habitat.model} onChange={(e) => setHabitat({ ...habitat, model: e.target.checked })} className="accent-[#1f6bff]" /> Bail établi sur le modèle de l’Habitat
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        <input value={habitat.visaNumber} onChange={(e) => setHabitat({ ...habitat, visaNumber: e.target.value })} placeholder="N° de visa" className="h-10 rounded-xl border border-line-strong bg-white px-3 text-[14px] outline-none" />
                        <input type="date" value={habitat.visaDate} onChange={(e) => setHabitat({ ...habitat, visaDate: e.target.value })} aria-label="Date du visa" className="h-10 rounded-xl border border-line-strong bg-white px-3 text-[14px] outline-none" />
                        <input type="number" value={habitat.copies} onChange={(e) => setHabitat({ ...habitat, copies: +e.target.value })} aria-label="Exemplaires" className="h-10 rounded-xl border border-line-strong bg-white px-3 text-[14px] outline-none" />
                      </div>
                      <div className="text-[12px] text-faint">Visa, exemplaires, règles de loyer et de révision : rappels générés, aucune démarche envoyée automatiquement. Indexation par l’indice Habitat, jamais l’ICC du secteur libre par défaut.</div>
                    </div>
                  )}
                  {(regime === 'protege' || regime === 'loi887') && nature === 'habitation' && (
                    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={cn('card mt-4 p-5', !published && 'ring-1 ring-warn/40')} data-testid="jdm-step">
                      <div className="flex items-center justify-between gap-3">
                        <div className="text-[14px] font-bold">Insertion au Journal de Monaco</div>
                        <Status tone={published ? 'ok' : 'warn'}>{published ? 'Publiée' : 'À valider avant le contrat'}</Status>
                      </div>
                      {published ? (
                        <div className="mt-1 text-[13px] text-muted">
                          Offre publiée le {fmtDate(insertion!.doneAt!)}
                          {insertion!.ref ? ` · parution ${insertion!.ref}` : ''} · validé par {insertion!.by}
                        </div>
                      ) : (
                        <>
                          <div className="mt-1 text-[13px] text-muted">L’offre de location doit être publiée pour que les personnes prioritaires puissent postuler. Le bail ne peut pas être préparé tant que la publication n’est pas validée.</div>
                          <div className="mt-3 grid gap-2 sm:grid-cols-2">
                            <input type="date" value={jdm.date} max={TODAY} onChange={(e) => setJdm({ ...jdm, date: e.target.value })} aria-label="Date de parution" className="h-11 rounded-xl border border-line-strong bg-white px-3 text-[14px] outline-none" />
                            <input value={jdm.ref} onChange={(e) => setJdm({ ...jdm, ref: e.target.value })} placeholder="N° de parution (facultatif)" className="h-11 rounded-xl border border-line-strong bg-white px-3 text-[14px] outline-none" />
                          </div>
                          <label className="mt-2 flex items-start gap-2 text-[13px]">
                            <input type="checkbox" checked={jdm.attest} onChange={(e) => setJdm({ ...jdm, attest: e.target.checked })} className="mt-0.5 accent-[#1f6bff]" />
                            Je confirme que l’annonce a bien été publiée au Journal de Monaco.
                          </label>
                          <Button className="mt-3" size="sm" disabled={!jdm.date || !jdm.attest} onClick={() => (confirmInsertion(lotId, { date: jdm.date, ref: jdm.ref.trim() || undefined }), toast({ title: 'Publication validée', description: 'Échéance « insertion » marquée comme faite' }))}>
                            Valider la publication
                          </Button>
                        </>
                      )}
                      <div className="mt-2 text-[12px] text-faint">Étape et délais à confirmer juridiquement.</div>
                    </motion.div>
                  )}
                </Q>
              )}

              {step === 2 && (
                <Q mate="regarde" eyebrow="Parties au bail" title="Qui signe ce bail ?" sub="Le propriétaire est repris du bien. Déposez la pièce d’identité du locataire : LocMate lit, vous vérifiez.">
                  <div className="mb-4 rounded-2xl bg-white/80 px-4 py-3 text-[14px]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-muted">Propriétaire(s) :</span> <b>{owner.name}</b>
                      {coOwners.map((id) => (
                        <b key={id}>· {owners.find((o) => o.id === id)?.name}</b>
                      ))}
                    </div>
                    <select value="" onChange={(e) => e.target.value && setCoOwners([...coOwners, e.target.value])} className="mt-2 h-9 rounded-full border border-line bg-white px-3 text-[13px] outline-none" aria-label="Ajouter un copropriétaire">
                      <option value="">+ Ajouter un propriétaire (indivision, société…)</option>
                      {owners.filter((o) => o.id !== owner.id && !coOwners.includes(o.id)).slice(0, 30).map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  {scan === 'idle' ? (
                    <button onClick={runScan} className="group flex w-full flex-col items-center rounded-2xl border-2 border-dashed border-ice bg-white/70 px-6 py-10 transition hover:border-brand hover:bg-white">
                      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-frost text-brand transition group-hover:scale-105">
                        <ScanLine size={24} />
                      </span>
                      <span className="mt-4 text-[15px] font-semibold">Déposer la pièce d’identité du locataire</span>
                      <span className="mt-1 text-[14px] text-muted">Démo : une pièce fictive est utilisée</span>
                    </button>
                  ) : (
                    <div className="space-y-4">
                      {!importing && <IdCard scan={scan} ocr={ocr} />}
                      <div className="card overflow-hidden">
                        <div className="flex items-center justify-between border-b border-line px-5 py-3">
                          <span className="flex items-center gap-2 text-[14px] font-semibold">
                            <Mate width={40} mood={scan === 'done' ? 'content' : 'regarde'} />
                            {importing ? 'Locataire repris du bail importé' : scan === 'scan' ? 'Lecture du document…' : scan === 'read' ? 'Extraction des informations…' : ok ? 'Informations validées' : 'Vérifiez les informations'}
                          </span>
                          {scan === 'done' && !ok && (
                            <Button size="sm" variant="brand" onClick={() => setOk(true)}>
                              Tout est correct
                            </Button>
                          )}
                          {ok && <Status tone="ok">Validé</Status>}
                        </div>
                        <div className="grid grid-cols-2">
                          {OCR.map((f) => (
                            <div key={f.key} className="border-b border-line px-5 py-3 odd:border-r">
                              <div className="text-[12px] text-faint">{f.label}</div>
                              {ocr[f.key] ? <div className="text-[15px] font-semibold">{f.key === 'birthDate' ? fmtDate(ocr[f.key]!, 'long') : ocr[f.key]}</div> : <div className="mt-1.5 h-3.5 w-24 animate-pulse rounded bg-frost" />}
                            </div>
                          ))}
                        </div>
                      </div>
                      {ok && (
                        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
                          <div className="grid grid-cols-2 gap-2">
                            <label className="col-span-2 block">
                              <span className="mb-1 flex items-center justify-between text-[13px] font-semibold text-body">
                                E-mail
                                {!email && (
                                  <button onClick={() => setEmail('giulia.marchesi@exemple.com')} className="font-medium text-brand">
                                    Remplir l’exemple
                                  </button>
                                )}
                              </span>
                              <Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nom@exemple.com" aria-label="E-mail du locataire" />
                            </label>
                            <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Téléphone" />
                            <Input value={iban} onChange={(e) => setIban(e.target.value)} placeholder="IBAN (si disponible)" />
                            <Input value={currentAddress} onChange={(e) => setCurrentAddress(e.target.value)} placeholder="Adresse actuelle" className="col-span-2" />
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-[13px]">
                            <label className="block">
                              <span className="mb-1 block font-semibold text-body">Assurance : expire le</span>
                              <input type="date" value={insuranceExpiry} onChange={(e) => setInsuranceExpiry(e.target.value)} className="h-10 w-full rounded-xl border border-line-strong bg-white px-3 outline-none" aria-label="Expiration assurance" />
                            </label>
                            <label className="block">
                              <span className="mb-1 block font-semibold text-body">Carte de séjour : expire le (si elle existe)</span>
                              <input type="date" value={residenceCard} onChange={(e) => setResidenceCard(e.target.value)} className="h-10 w-full rounded-xl border border-line-strong bg-white px-3 outline-none" aria-label="Expiration carte de séjour" />
                            </label>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button onClick={() => setCoTenants([...coTenants, { name: `Colocataire ${coTenants.length + 1}` }])} className="h-9 rounded-full border border-line bg-white px-3.5 text-[13px] font-semibold">
                              + Colocataire
                            </button>
                            <button onClick={() => setGuarantors([...guarantors, { name: `Garant ${guarantors.length + 1}`, kind: 'garant' }])} className="h-9 rounded-full border border-line bg-white px-3.5 text-[13px] font-semibold">
                              + Garant / caution
                            </button>
                          </div>
                          {[...coTenants.map((x, i) => ({ x, i, t: 'co' as const })), ...guarantors.map((x, i) => ({ x, i, t: 'g' as const }))].map(({ x, i, t }) => (
                            <div key={t + i} className="flex items-center gap-2">
                              <span className="w-24 text-[12px] text-muted">{t === 'co' ? 'Colocataire' : 'Garant'}</span>
                              <input value={x.name} onChange={(e) => (t === 'co' ? setCoTenants(coTenants.map((y, j) => (j === i ? { ...y, name: e.target.value } : y))) : setGuarantors(guarantors.map((y, j) => (j === i ? { ...y, name: e.target.value } : y))))} className="h-9 min-w-0 flex-1 rounded-xl border border-line-strong bg-white px-3 text-[13px] outline-none" />
                            </div>
                          ))}
                        </motion.div>
                      )}
                    </div>
                  )}
                </Q>
              )}

              {step === 3 && (
                <Q mate="clin" eyebrow="Dates, durée, loyer" title="Quand, combien, à quel rythme ?" sub="Valeurs « Suggestion LocMate » : modifiables, jamais imposées.">
                  <div className="grid grid-cols-2 gap-3">
                    <Lbl t="Date d’effet">
                      <Input type="date" value={start} onChange={(e) => setStart(e.target.value)} aria-label="Date d’effet" />
                    </Lbl>
                    <Lbl t={`Durée (mois) · suggestion ${suggestedTerms(regime, nature, start).months}`}>
                      <Input type="number" value={months} onChange={(e) => setMonths(+e.target.value)} aria-label="Durée en mois" />
                    </Lbl>
                    <Lbl t="Préavis locataire (mois)">
                      <Input type="number" value={noticeTenant} onChange={(e) => setNoticeTenant(+e.target.value)} aria-label="Préavis locataire" />
                    </Lbl>
                    <Lbl t="Préavis propriétaire (mois)">
                      <Input type="number" value={noticeOwner} onChange={(e) => setNoticeOwner(+e.target.value)} aria-label="Préavis propriétaire" />
                    </Lbl>
                  </div>
                  <div className="mt-2 text-[12px] text-muted">
                    Fin théorique le <b>{fmtDate(end)}</b> · date limite du préavis le <b>{fmtDate(nd.deadline)}</b> · alerte de décision le <b>{fmtDate(nd.alert)}</b> (
                    <input type="number" value={alertLead} onChange={(e) => setAlertLead(Math.max(0, +e.target.value))} className="w-10 rounded border border-line bg-white px-1 text-center" aria-label="Délai d’alerte" /> mois avant)
                  </div>
                  <div className="mt-4 text-[13px] font-semibold text-body">Renouvellement</div>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {(Object.keys(RENEWAL_LABEL) as Renewal[]).map((k) => (
                      <button key={k} onClick={() => setRenewal(k)} className={cn('h-11 rounded-2xl border text-[13px] font-semibold', renewal === k ? 'border-brand bg-frost text-electric' : 'border-line bg-white text-body')}>
                        {RENEWAL_LABEL[k]}
                      </button>
                    ))}
                  </div>
                  <div className="mt-5 grid grid-cols-2 gap-3">
                    <Lbl t="Loyer de base (mensuel)">
                      <Input type="number" value={rent} onChange={(e) => setRent(+e.target.value)} suffix="€" aria-label="Loyer" />
                    </Lbl>
                    <Lbl t="Provisions / charges (mensuel)">
                      <Input type="number" value={charges} onChange={(e) => setCharges(+e.target.value)} suffix="€" aria-label="Charges" />
                    </Lbl>
                  </div>
                  {vatOn && (
                    <div className="mt-3 flex items-center gap-2 rounded-2xl bg-mist px-4 py-3 text-[13px] text-body">
                      <span className="font-semibold">TVA</span>
                      <span className="text-muted">·</span>
                      {isTaxable(vatOf(lot)) ? `${vatOf(lot).rate} % en sus du loyer` : `Exonérée · ${USAGE_LABEL[usageOf(lot)].toLowerCase()}`}
                    </div>
                  )}
                  <div className="mt-4 text-[13px] font-semibold text-body">Fréquence des appels</div>
                  <div className="mt-2 grid grid-cols-4 gap-2" data-testid="frequency">
                    {(Object.keys(FREQ_LABEL) as Frequency[]).map((k) => (
                      <button key={k} onClick={() => setFrequency(k)} className={cn('h-11 rounded-2xl border text-[13px] font-semibold', frequency === k ? 'border-brand bg-frost text-electric' : 'border-line bg-white text-body')}>
                        {FREQ_LABEL[k]}
                      </button>
                    ))}
                  </div>
                  <label className="mt-3 flex items-center gap-2 text-[13px]">
                    <input type="checkbox" checked={switchTo.on} onChange={(e) => setSwitchTo({ ...switchTo, on: e.target.checked, from: switchTo.from || addMonths(start, 12) })} className="accent-[#1f6bff]" /> Changer de fréquence plus tard (ex. première année payée annuellement), sans nouveau bail
                  </label>
                  {switchTo.on && (
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px]" data-testid="frequency-switch">
                      Passer en
                      <select value={switchTo.frequency} onChange={(e) => setSwitchTo({ ...switchTo, frequency: e.target.value as Frequency })} className="h-9 rounded-xl border border-line-strong bg-white px-2 outline-none" aria-label="Nouvelle fréquence">
                        {(Object.keys(FREQ_LABEL) as Frequency[]).map((k) => (
                          <option key={k} value={k}>
                            {FREQ_LABEL[k].toLowerCase()}
                          </option>
                        ))}
                      </select>
                      à partir du
                      <input type="date" value={switchTo.from} onChange={(e) => setSwitchTo({ ...switchTo, from: e.target.value })} className="h-9 rounded-xl border border-line-strong bg-white px-2 outline-none" aria-label="Date de changement de fréquence" />
                    </div>
                  )}
                  <div className="mt-5 text-[13px] font-semibold text-body">Lignes ponctuelles refacturables (badge, réparation, débours)</div>
                  {extras.map((x) => (
                    <div key={x.id} className="mt-1.5 flex items-center justify-between rounded-xl bg-mist px-3 py-2 text-[13px]">
                      <span>
                        {x.label} · {fmtDate(x.date)} · à la charge du {x.imputation} · {x.justification}
                      </span>
                      <span className="num font-semibold">{eur(x.amount)}</span>
                    </div>
                  ))}
                  <div className="mt-2 grid grid-cols-[1fr_90px_120px] gap-2">
                    <input value={extra.label} onChange={(e) => setExtra({ ...extra, label: e.target.value })} placeholder="Libellé" className="h-10 rounded-xl border border-line-strong bg-white px-3 text-[13px] outline-none" />
                    <input type="number" value={extra.amount || ''} onChange={(e) => setExtra({ ...extra, amount: +e.target.value })} placeholder="€" className="h-10 rounded-xl border border-line-strong bg-white px-3 text-[13px] outline-none" />
                    <select value={extra.imputation} onChange={(e) => setExtra({ ...extra, imputation: e.target.value as ExtraLine['imputation'] })} className="h-10 rounded-xl border border-line-strong bg-white px-2 text-[13px] outline-none">
                      <option value="locataire">Locataire</option>
                      <option value="proprietaire">Propriétaire</option>
                    </select>
                    <input value={extra.justification} onChange={(e) => setExtra({ ...extra, justification: e.target.value })} placeholder="Justification (obligatoire)" className="col-span-2 h-10 rounded-xl border border-line-strong bg-white px-3 text-[13px] outline-none" />
                    <Button size="sm" disabled={!extra.label || !extra.amount || !extra.justification.trim()} onClick={() => (setExtras([...extras, { id: `x${Date.now()}`, label: extra.label, amount: extra.amount, date: start, imputation: extra.imputation, justification: extra.justification }]), setExtra({ label: '', amount: 0, imputation: 'locataire', justification: '' }))}>
                      Ajouter
                    </Button>
                  </div>
                </Q>
              )}

              {step === 4 && (
                <Q mate="concentre" eyebrow="Indexation et dépôt" title="Comment le loyer évolue-t-il ?" sub="Le mécanisme est celui inscrit au bail : LocMate calcule, vous décidez.">
                  <div className="grid grid-cols-2 gap-2" data-testid="index-kind">
                    {(Object.keys(INDEX_LABEL) as IndexKind[]).map((k) => (
                      <button key={k} onClick={() => setIx({ ...ix, kind: k })} className={cn('h-11 rounded-2xl border px-2 text-[13px] font-semibold', ix.kind === k ? 'border-brand bg-frost text-electric' : 'border-line bg-white text-body')}>
                        {INDEX_LABEL[k]}
                      </button>
                    ))}
                  </div>
                  {regime === 'protege' && ix.kind === 'ICC' && <div className="mt-2 rounded-xl bg-warn-bg px-3 py-2 text-[13px]">Bien en loi n° 1.235 : l’ICC du secteur libre n’est pas le mécanisme par défaut. Vérifiez la clause du bail.</div>}
                  {ix.kind !== 'aucune' && (
                    <div className="mt-4 space-y-3">
                      {ix.kind === 'PERSO' && <Input value={ix.customName ?? ''} onChange={(e) => setIx({ ...ix, customName: e.target.value })} placeholder="Nom de l’indice personnalisé" />}
                      {ix.kind === 'ICC' && (
                        <div className="grid grid-cols-2 gap-2">
                          {(Object.keys(METHOD_LABEL) as IndexMethod[]).map((k) => (
                            <button key={k} onClick={() => setIx({ ...ix, method: k })} className={cn('rounded-2xl border px-3 py-2 text-left text-[13px] font-semibold', ix.method === k ? 'border-brand bg-frost text-electric' : 'border-line bg-white text-body')}>
                              {METHOD_LABEL[k]}
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="grid grid-cols-2 gap-3">
                        <Lbl t="Trimestre / référence">
                          <Input value={ix.refPeriod} onChange={(e) => setIx({ ...ix, refPeriod: e.target.value })} placeholder="Ex. T2 2026" />
                        </Lbl>
                        <Lbl t="Valeur de référence (saisie vérifiée)">
                          <Input type="number" step="0.01" value={ix.refValue ?? ''} onChange={(e) => setIx({ ...ix, refValue: e.target.value === '' ? undefined : +e.target.value })} aria-label="Indice de référence" />
                        </Lbl>
                        <Lbl t={`Plancher contractuel %${regime === 'libre' && nature === 'habitation' ? ' · suggestion 3' : ''}`}>
                          <Input type="number" step="0.5" value={ix.floorPct ?? ''} onChange={(e) => { const v = e.target.value === '' ? undefined : +e.target.value; log('Plancher d’indexation modifié', 'plancher', ix.floorPct === undefined ? 'aucun' : `${ix.floorPct} %`, v === undefined ? 'aucun' : `${v} %`); setIx({ ...ix, floorPct: v }) }} placeholder="Aucun" aria-label="Plancher" />
                        </Lbl>
                        <Lbl t="Plafond % (facultatif)">
                          <Input type="number" step="0.5" value={ix.capPct ?? ''} onChange={(e) => setIx({ ...ix, capPct: e.target.value === '' ? undefined : +e.target.value })} placeholder="Aucun" />
                        </Lbl>
                        <Lbl t="Première révision">
                          <Input type="date" value={ix.firstRevision} onChange={(e) => setIx({ ...ix, firstRevision: e.target.value })} aria-label="Première révision" />
                        </Lbl>
                        <Lbl t="Fréquence (mois)">
                          <Input type="number" value={ix.frequencyMonths} onChange={(e) => setIx({ ...ix, frequencyMonths: Math.max(1, +e.target.value) })} />
                        </Lbl>
                      </div>
                      {ix.kind === 'HABITAT' && <div className="text-[12px] text-faint">Indice Habitat : valeur à saisir depuis une source vérifiée, LocMate n’en invente aucune.</div>}
                      <div className="rounded-2xl border border-line bg-white p-4 text-[13px]" data-testid="revision-sim">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold">Simulation de la première révision</span>
                          <input type="number" step="0.01" value={simIndex ?? ''} onChange={(e) => setSimIndex(e.target.value === '' ? undefined : +e.target.value)} placeholder="Nouvel indice" className="h-8 w-32 rounded-lg border border-line-strong px-2 outline-none" aria-label="Nouvel indice" />
                          <button onClick={() => setShowCalc(!showCalc)} className="ml-auto text-[12px] font-semibold text-brand">
                            {showCalc ? 'Masquer' : 'Voir le détail du calcul'}
                          </button>
                        </div>
                        <div className="mt-1 text-muted">
                          {revision && revision.ok ? (
                            <>
                              Au {fmtDate(ix.firstRevision)} : <b className="text-ink">{eur(revision.newRent, true)}</b> ({revision.applied >= 0 ? '+' : ''}
                              {(revision.applied * 100).toFixed(2).replace('.', ',')} %){revision.floorApplied ? ' · plancher appliqué' : ''}
                              {revision.needsValidation && <b className="text-warn"> · indice en baisse : validation humaine requise</b>}
                            </>
                          ) : ix.floorPct !== undefined ? (
                            <>Au minimum (plancher {ix.floorPct} %) : {eur(Math.round(rent * (1 + ix.floorPct / 100) * 100) / 100, true)} · saisissez les indices pour le calcul réel</>
                          ) : (
                            'Saisissez l’indice de référence et un nouvel indice pour simuler.'
                          )}
                        </div>
                        {showCalc && revision && revision.ok && (
                          <ul className="mt-2 space-y-0.5 rounded-xl bg-mist p-3 text-[12px] text-body">
                            {revision.explain.map((x) => (
                              <li key={x}>· {x}</li>
                            ))}
                            <li>· Arrondi au centime ; prorata au jour près si la révision tombe en cours de période.</li>
                          </ul>
                        )}
                        {!manual.open ? (
                          <button onClick={() => setManual({ open: true, rent: revisedRent ?? rent, reason: '' })} className="mt-2 text-[12px] font-semibold text-muted hover:text-ink">
                            Corriger manuellement le résultat
                          </button>
                        ) : (
                          <div className="mt-2 grid grid-cols-[110px_1fr_auto] gap-2" data-testid="manual-index">
                            <input type="number" value={manual.rent || ''} onChange={(e) => setManual({ ...manual, rent: +e.target.value })} className="h-9 rounded-lg border border-line-strong px-2 outline-none" aria-label="Loyer corrigé" />
                            <input value={manual.reason} onChange={(e) => setManual({ ...manual, reason: e.target.value })} placeholder="Motif (obligatoire)" className="h-9 rounded-lg border border-line-strong px-2 outline-none" aria-label="Motif de correction" />
                            <Button size="sm" disabled={!manual.reason.trim() || !manual.rent} onClick={() => (log('Indexation corrigée manuellement', 'loyer révisé', revision && revision.ok ? String(revision.newRent) : '—', String(manual.rent), manual.reason), toast({ title: 'Correction tracée au journal' }))}>
                              Tracer
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                  <div className="mt-6 text-[13px] font-semibold text-body">Dépôt de garantie</div>
                  <div className="mt-2 grid grid-cols-2 gap-3">
                    <Lbl t="Nombre de mois · suggestion 3">
                      <Input type="number" value={dep.months} onChange={(e) => setDep({ ...dep, months: Math.max(0, +e.target.value) })} aria-label="Mois de dépôt" />
                    </Lbl>
                    <Lbl t="Base">
                      <Select value={dep.base} onChange={(e) => setDep({ ...dep, base: e.target.value as DepositRule['base'] })}>
                        <option value="loyer_charges">Loyer + charges</option>
                        <option value="loyer">Loyer seul</option>
                      </Select>
                    </Lbl>
                    <Lbl t="Détenteur">
                      <Select value={dep.holder} onChange={(e) => setDep({ ...dep, holder: e.target.value as DepositRule['holder'] })}>
                        <option value="agence">Agence</option>
                        <option value="proprietaire">Propriétaire</option>
                        <option value="autre">Autre</option>
                      </Select>
                    </Lbl>
                    <label className="mt-7 flex items-center gap-2 text-[13px]">
                      <input type="checkbox" checked={dep.readjust} onChange={(e) => setDep({ ...dep, readjust: e.target.checked })} className="accent-[#1f6bff]" /> Réajuster avec le loyer
                    </label>
                  </div>
                  {regime === 'protege' && dep.months > 3 && <div className="mt-2 rounded-xl bg-warn-bg px-3 py-2 text-[13px]">Loi n° 1.235 : au plus trois mois de loyer principal (art. 21, à valider). Valeur conservée, à justifier.</div>}
                  <div className="mt-3 rounded-2xl bg-mist px-4 py-3 text-[13px]" data-testid="deposit-calc">
                    Cible : {dep.months} × ({dep.base === 'loyer' ? `loyer ${eur(rent)}` : `loyer ${eur(rent)} + charges ${eur(charges)}`}) = <b>{eur(target, true)}</b>
                    {dep.readjust && targetAfter !== undefined && (
                      <div className="mt-1">
                        À la révision : nouvelle cible {eur(targetAfter, true)} → complément à appeler <b>{eur(topUp, true)}</b> (cible − dépôt détenu)
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <select value={depException.status} onChange={(e) => setDepException({ ...depException, status: e.target.value as typeof depException.status })} className="h-8 rounded-lg border border-line-strong bg-white px-2 text-[12px] outline-none" aria-label="Exception de dépôt">
                            <option value="">Appliquer le complément</option>
                            <option value="non_applique">Hausse non appliquée</option>
                            <option value="reporte">Reportée</option>
                          </select>
                          {depException.status && <input value={depException.reason} onChange={(e) => setDepException({ ...depException, reason: e.target.value })} placeholder="Motif (obligatoire)" className="h-8 min-w-0 flex-1 rounded-lg border border-line-strong bg-white px-2 text-[12px] outline-none" aria-label="Motif exception dépôt" />}
                        </div>
                      </div>
                    )}
                  </div>
                </Q>
              )}

              {step === 5 && (
                <Q eyebrow="Frais et échéancier" title="Frais, enregistrement, premiers appels">
                  <div className="grid grid-cols-2 gap-3">
                    <Lbl t="Honoraires de location (% loyer annuel) · suggestion">
                      <Input type="number" step="0.5" value={fees.locationRate} onChange={(e) => setFees({ ...fees, locationRate: +e.target.value })} suffix="%" />
                    </Lbl>
                    <Lbl t="Frais de rédaction">
                      <Input type="number" value={fees.redaction || ''} onChange={(e) => setFees({ ...fees, redaction: +e.target.value })} suffix="€" />
                    </Lbl>
                    <Lbl t="TVA sur honoraires">
                      <Input type="number" value={fees.vatRate} onChange={(e) => setFees({ ...fees, vatRate: +e.target.value })} suffix="%" />
                    </Lbl>
                    <Lbl t="Frais / timbres manuels">
                      <Input type="number" value={fees.stamps || ''} onChange={(e) => setFees({ ...fees, stamps: +e.target.value })} suffix="€" />
                    </Lbl>
                  </div>
                  <div className="mt-3 rounded-2xl bg-mist px-4 py-3 text-[13px]" data-testid="registration">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">Aide à l’enregistrement</span>
                      <input type="number" step="0.1" value={fees.registrationRate ?? ''} onChange={(e) => setFees({ ...fees, registrationRate: e.target.value === '' ? null : +e.target.value })} placeholder="Taux %" className="h-8 w-20 rounded-lg border border-line-strong bg-white px-2 outline-none" aria-label="Taux d’enregistrement" />
                      <span className="text-muted">× (loyer + charges) × 12</span>
                      <b className="ml-auto">{regAid === null ? 'à paramétrer' : eur(regAid, true)}</b>
                    </div>
                    <div className="mt-1 text-[12px] text-faint">{regime === 'protege' ? 'Secteur protégé : régime d’enregistrement non confirmé, aucun taux proposé.' : 'Taux suggéré pour l’habitation, à valider juridiquement : non universel.'}</div>
                  </div>
                  <div className="mt-3 flex justify-between text-[14px]">
                    <span className="text-muted">Honoraires de location</span>
                    <span className="num font-semibold">
                      {eur(locationFee)} HT · {eur(Math.round(locationFee * (1 + fees.vatRate / 100) * 100) / 100)} TTC
                    </span>
                  </div>
                  {occupied === 'remplacement' && activeLease && <div className="mt-3 rounded-xl bg-frost px-3 py-2 text-[13px] text-electric">Remplace le bail {activeLease.ref} : lien conservé, l’ancien bail sera clôturé à l’activation.</div>}
                  <div className="mt-6 text-[13px] font-semibold text-body">Premiers appels ({fmtFreq(frequency)})</div>
                  <div className="mt-2 divide-y divide-line rounded-2xl border border-line bg-white" data-testid="schedule-preview">
                    {schedule.slice(0, 5).map((x, i) => (
                      <div key={i} className="px-4 py-2.5 text-[13px]">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold">
                            {fmtDate(x.parts[0].from)} → {fmtDate(x.parts[x.parts.length - 1].to)}
                            {x.prorata && <span className="ml-1.5 rounded-full bg-warn-bg px-2 py-0.5 text-[10.5px] font-bold text-warn">prorata</span>}
                          </span>
                          <span className="num font-bold">{eur(x.total, true)}</span>
                        </div>
                        {(x.prorata || x.parts.length > 1) && (
                          <div className="mt-0.5 text-[12px] text-muted">
                            {x.parts.map((pt) => `${pt.days} j / ${x.periodDays} j${pt.note ? ` (${pt.note.toLowerCase()})` : ''} : loyer ${eur(pt.rent, true)} + charges ${eur(pt.charges, true)}`).join(' · ')}
                          </div>
                        )}
                        {x.extras.length > 0 && <div className="text-[12px] text-muted">+ {x.extras.map((e) => `${e.label} ${eur(e.amount)}`).join(', ')}</div>}
                      </div>
                    ))}
                  </div>
                  <p className="mt-2 text-[12px] text-faint">Découpage au jour près : montant de la période × jours retenus / jours de la période civile.</p>
                </Q>
              )}

              {step === 6 && (
                <Q eyebrow="Contrôle final" title={blockingMissing.length ? 'Encore quelques informations.' : 'Résumé du bail, en clair.'}>
                  {missing.length > 0 && (
                    <div className="mb-4 rounded-2xl bg-warn-bg px-4 py-3 text-[14px] text-body">
                      <b>À compléter :</b> {missing.join(' · ')}
                      {(owner.address === 'À compléter' || owner.iban === 'À compléter') && (
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          {owner.address === 'À compléter' && <OwnerField placeholder="Adresse du propriétaire" onSave={(x) => updateOwner(owner.id, { address: x })} />}
                          {owner.iban === 'À compléter' && <OwnerField placeholder="IBAN du propriétaire" onSave={(x) => updateOwner(owner.id, { iban: x.toUpperCase() })} />}
                        </div>
                      )}
                    </div>
                  )}
                  <div className="space-y-2 rounded-2xl bg-white/85 p-4 text-[14px] leading-relaxed" data-testid="lease-summary">
                    {[
                      `${NATURE_LABEL[nature]} · ${regimeMeta[regime].label}${regime === 'protege' && nature === 'habitation' ? ` · modèle Habitat${habitat.visaNumber ? `, visa n° ${habitat.visaNumber}` : ', visa à saisir'}` : ''}.`,
                      `${tenantName || 'Le locataire'}${coTenants.length ? ` et ${coTenants.length} colocataire(s)` : ''} loue à ${[owner.name, ...coOwners.map((id) => owners.find((o) => o.id === id)?.name)].join(' et ')}${guarantors.length ? `, avec ${guarantors.length} garant(s)` : ''}.`,
                      `Du ${fmtDate(start)} au ${fmtDate(end)} (${months} mois), ${RENEWAL_LABEL[renewal].toLowerCase()} ; préavis ${noticeTenant} mois (locataire) et ${noticeOwner} mois (propriétaire).`,
                      `Loyer ${eur(rent)} + charges ${eur(charges)} par mois, appelés de façon ${fmtFreq(frequency)}${switchTo.on ? `, puis ${fmtFreq(switchTo.frequency)} dès le ${fmtDate(switchTo.from)}` : ''}.`,
                      ix.kind === 'aucune' ? 'Pas d’indexation.' : `Indexation ${INDEX_LABEL[ix.kind]}${ix.kind === 'ICC' ? ` (${METHOD_LABEL[ix.method].toLowerCase()})` : ''}, référence ${ix.refPeriod || '—'} = ${ix.refValue ?? '—'}, tous les ${ix.frequencyMonths} mois à partir du ${fmtDate(ix.firstRevision)}${ix.floorPct !== undefined ? `, plancher ${ix.floorPct} %` : ''}${ix.capPct !== undefined ? `, plafond ${ix.capPct} %` : ''}.`,
                      `Dépôt de garantie ${eur(target)} (${dep.months} mois de ${dep.base === 'loyer' ? 'loyer' : 'loyer + charges'}), détenu par ${dep.holder === 'agence' ? 'l’agence' : dep.holder === 'proprietaire' ? 'le propriétaire' : 'un tiers'}${dep.readjust ? ', réajusté à chaque révision' : ''}.`,
                    ].map((x) => (
                      <div key={x} className="flex gap-2">
                        <Check size={15} strokeWidth={3} className="mt-1 shrink-0 text-brand" />
                        {x}
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-2 text-[13px]" data-testid="lease-simulation">
                    {[
                      ['Prochain appel', first ? `${eur(first.total, true)} · ${fmtDate(first.parts[0].from)}` : '—'],
                      ['Première indexation', ix.kind === 'aucune' ? 'Aucune' : `${fmtDate(ix.firstRevision)}${revisedRent ? ` · ${eur(revisedRent, true)}` : ''}`],
                      ['Dépôt de garantie', eur(target, true)],
                      ['Prochaine alerte critique', nextAlert ? `${nextAlert.label} · ${fmtDate(nextAlert.date)}` : '—'],
                    ].map(([k, v]) => (
                      <div key={k} className="rounded-2xl bg-mist px-3 py-2.5">
                        <div className="text-[12px] text-muted">{k}</div>
                        <div className="font-semibold">{v}</div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 text-[13px] font-semibold text-body">Alertes créées ({alerts.length})</div>
                  <div className="mt-1.5 max-h-[150px] space-y-1 overflow-y-auto text-[13px]" data-testid="lease-alerts">
                    {alerts.map((a) => (
                      <div key={a.id} className="flex justify-between gap-3 rounded-lg bg-white/80 px-3 py-1.5">
                        <span>{a.label}</span>
                        <span className="shrink-0 text-muted">{fmtDate(a.date)}</span>
                      </div>
                    ))}
                  </div>
                  {audit.length > 0 && (
                    <>
                      <div className="mt-4 text-[13px] font-semibold text-body">Journal des corrections</div>
                      <div className="mt-1.5 space-y-1 text-[12px]" data-testid="lease-audit">
                        {audit.map((a, i) => (
                          <div key={i} className="rounded-lg bg-white/80 px-3 py-1.5">
                            <b>{a.action}</b>
                            {a.field ? ` · ${a.field} : ${a.before} → ${a.after}` : ''}
                            {a.reason ? ` · motif : ${a.reason}` : ''} · {a.by}
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                  <div className="mt-6 mb-2 text-[13px] font-semibold text-body">Clauses particulières (visibles et modifiables dans le contrat)</div>
                  <div className="flex flex-wrap gap-2">
                    {CLAUSES.map((c) => {
                      const on = clauses.includes(c.id)
                      return (
                        <button key={c.id} onClick={() => setClauses(on ? clauses.filter((x) => x !== c.id) : [...clauses, c.id])} className={cn('inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-[14px] font-semibold transition', on ? 'border-brand bg-frost text-electric' : 'border-line bg-white text-body hover:border-line-strong')}>
                          {on && <Check size={14} strokeWidth={3} />}
                          {c.title}
                        </button>
                      )
                    })}
                  </div>
                  {regimeBlocks && <div className="mt-4 rounded-2xl bg-warn-bg px-4 py-3 text-[13px]">Régime non confirmé : le bail sera enregistré « à contrôler », sans envoi pour signature.</div>}
                  {!authorized && <div className="mt-4 rounded-2xl bg-warn-bg px-4 py-3 text-[13px]">Votre rôle ne permet pas d’activer un bail : il sera enregistré « à contrôler » pour un administrateur ou un gestionnaire.</div>}
                  {send === 'run' && (
                    <div className="mt-6 space-y-3">
                      {['Échéancier, dépôt et alertes générés', finalStatus === 'signature' ? `Envoi à ${tenantName}` : 'Enregistrement « à contrôler »', finalStatus === 'signature' ? `Envoi à ${owner.name}` : 'Notification à l’agence'].map((x, i) => (
                        <div key={x} className={cn('flex items-center gap-3 text-[15px] transition-opacity', sendStep >= i ? 'opacity-100' : 'opacity-35')}>
                          {sendStep > i ? <CheckCircle2 size={18} className="text-brand" /> : sendStep === i ? <Spinner className="text-brand" /> : <Circle size={18} className="text-faint" />}
                          {x}
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="mt-8 flex flex-wrap gap-3">
                    <label className="flex w-full cursor-pointer items-start gap-3 rounded-2xl border border-line bg-white p-4 text-[14px]">
                      <input type="checkbox" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} className="mt-1 accent-[#1f6bff]" />
                      <span>
                        <b>J’ai contrôlé ce bail et ses règles.</b>
                        <span className="block text-[13px] text-muted">Aucun contrat n’est « prêt à signer » sans ce contrôle humain. Après activation, toute modification sensible sera versionnée et tracée.</span>
                      </span>
                    </label>
                    <Button variant="brand" size="lg" icon={<Send size={17} />} loading={send === 'run'} disabled={!!blockingMissing.length || !reviewed} onClick={sendLease}>
                      {authorized && !regimeBlocks ? 'Valider et envoyer pour signature' : 'Enregistrer à contrôler'}
                    </Button>
                    <Button size="lg" icon={<Download size={17} />} disabled={send === 'run'} onClick={() => setPrint(true)}>
                      Aperçu
                    </Button>
                  </div>
                  <p className="mt-5 text-[13px] text-faint">Signature électronique simulée. Modèle de bail fictif, à valider par un professionnel du droit monégasque.</p>
                </Q>
              )}
            </motion.div>
          </AnimatePresence>

          {step < 6 && (
            <div className="mt-10 flex items-center justify-between">
              <button onClick={() => (step === 0 ? nav(-1) : go(step - 1))} className="flex items-center gap-1.5 text-[15px] font-medium text-muted hover:text-ink">
                <ArrowLeft size={16} /> Retour
              </button>
              <Button variant="dark" size="lg" iconRight={<ArrowRight size={17} />} disabled={!valid[step]} onClick={() => (step === 0 && libre ? setLibreGo(true) : go(step + 1))}>
                Continuer
              </Button>
            </div>
          )}
          {step === 6 && send === 'idle' && (
            <button onClick={() => go(5)} className="mt-6 flex items-center gap-1.5 text-[15px] font-medium text-muted hover:text-ink">
              <ArrowLeft size={16} /> Retour
            </button>
          )}
        </div>

        <div className="hidden lg:block">
          <div className="sticky top-6 space-y-4 pt-6">
            {/* Ce que LocMate va générer */}
            <div className="glass rounded-2xl p-4 text-[13px]" data-testid="generates-panel">
              <div className="mb-2 flex items-center gap-2 font-semibold text-brand">
                <Mate width={40} mood="clin" /> Ce que LocMate va générer
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-white/80 px-3 py-2">
                  <div className="text-[12px] text-muted">Échéancier</div>
                  <div className="font-semibold">{schedule.length} appels {fmtFreq(frequency)}s</div>
                  {first && <div className="text-[12px] text-muted">1er : {eur(first.total)}{first.prorata ? ' (prorata)' : ''}</div>}
                </div>
                <div className="rounded-xl bg-white/80 px-3 py-2">
                  <div className="text-[12px] text-muted">Dépôt de garantie</div>
                  <div className="font-semibold">{eur(target)}</div>
                  <div className="text-[12px] text-muted">{dep.months} mois · {dep.holder === 'agence' ? 'agence' : dep.holder === 'proprietaire' ? 'propriétaire' : 'tiers'}</div>
                </div>
                <div className="rounded-xl bg-white/80 px-3 py-2">
                  <div className="text-[12px] text-muted">Prochaine indexation</div>
                  <div className="font-semibold">{ix.kind === 'aucune' ? 'Aucune' : fmtDate(ix.firstRevision)}</div>
                  <div className="text-[12px] text-muted">{ix.kind === 'aucune' ? '—' : INDEX_LABEL[ix.kind]}</div>
                </div>
                <div className="rounded-xl bg-white/80 px-3 py-2">
                  <div className="text-[12px] text-muted">Alertes</div>
                  <div className="font-semibold">{alerts.length}</div>
                  <div className="text-[12px] text-muted">préavis : {fmtDate(nd.alert)}</div>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-center gap-3 text-[13px] font-semibold text-brand">
              <span className="flex items-center gap-2">
                <Mate width={40} mood="concentre" /> Le contrat se rédige pendant que vous répondez
              </span>
              <button onClick={() => setPrint(true)} className="flex items-center gap-1.5 rounded-full border border-line-strong bg-white px-3 py-1 text-[13px] text-ink hover:border-brand/40 hover:text-brand">
                <Printer size={13} /> Imprimer
              </button>
            </div>
            <LeasePrintPreview open={print} d={docData} onClose={() => setPrint(false)} />
            <div className="origin-top scale-[0.92]">{doc}</div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function Q({ eyebrow, title, sub, children, mate }: { eyebrow: string; title: string; sub?: string; children: ReactNode; mate?: MateMood }) {
  return (
    <div>
      {mate && <div className="mb-3"><Mate width={76} mood={mate} /></div>}
      <div className="text-[14px] font-semibold text-brand">{eyebrow}</div>
      <h1 className="mt-2 text-[32px] leading-[1.1] font-extrabold tracking-[-0.035em]">{title}</h1>
      {sub && <p className="mt-3 text-[15px] leading-relaxed text-muted">{sub}</p>}
      <div className="mt-8">{children}</div>
    </div>
  )
}
export function Auto({ children }: { children: ReactNode }) {
  return (
    <div className="mt-5 flex items-start gap-2.5 text-[14px] leading-relaxed text-body [&_b]:font-semibold [&_b]:text-ink">
      <Sparkles size={15} className="mt-0.5 shrink-0 text-brand" />
      <span>{children}</span>
    </div>
  )
}
export function Lbl({ t, children, className }: { t: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn('block', className)}>
      <span className="mb-2 block text-[13px] font-semibold text-body">{t}</span>
      {children}
    </label>
  )
}
function Choice({ t, value, set, opts, fmt }: { t: string; value: number; set: (v: number) => void; opts: number[]; fmt: (v: number) => string }) {
  return (
    <div className="mt-5">
      <div className="mb-2 text-[13px] font-semibold text-body">{t}</div>
      <div className="grid grid-cols-3 gap-2">
        {opts.map((o) => (
          <button key={o} onClick={() => set(o)} className={cn('h-12 rounded-2xl border text-[15px] font-semibold transition', value === o ? 'border-brand bg-frost text-electric' : 'border-line bg-white text-body hover:border-line-strong')}>
            {fmt(o)}
          </button>
        ))}
      </div>
    </div>
  )
}

function IdCard({ scan, ocr }: { scan: string; ocr: Partial<Record<K, string>> }) {
  const H = ({ k, children, className }: { k: K; children: ReactNode; className?: string }) => (
    <span className={cn('relative inline-block', className)}>
      {children}
      {ocr[k] && <motion.span initial={{ opacity: 0, scale: 1.3 }} animate={{ opacity: scan === 'done' ? 0.5 : 1, scale: 1 }} className="absolute -inset-x-1 -inset-y-[1px] rounded-[4px] border-[1.5px] border-brand bg-brand/10" />}
    </span>
  )
  return (
    <div className="relative mx-auto aspect-[1.586] w-full overflow-hidden rounded-2xl bg-gradient-to-br from-[#f2f6ff] via-white to-[#e9f1ff] p-5 text-navy shadow-[0_20px_50px_-24px_rgba(10,79,224,0.4)] ring-1 ring-line select-none">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-[9px] font-bold tracking-[0.18em]">PIÈCE D’IDENTITÉ</div>
          <div className="text-[8px] tracking-[0.12em] text-muted">SPÉCIMEN DE DÉMONSTRATION</div>
        </div>
        <H k="docNumber" className="font-mono text-[12px] font-semibold">
          DM4X721K9
        </H>
      </div>
      <div className="mt-4 flex gap-5">
        <div className="flex h-[104px] w-[82px] shrink-0 items-end justify-center overflow-hidden rounded-xl bg-frost">
          <svg viewBox="0 0 76 96" className="h-full w-full">
            <circle cx="38" cy="36" r="16" fill="#b9d2ff" />
            <path d="M8 96c2-22 15-33 30-33s28 11 30 33" fill="#b9d2ff" />
          </svg>
        </div>
        <div className="grid flex-1 grid-cols-2 gap-x-4 gap-y-2 text-[8px] text-muted">
          <div className="col-span-2">
            NOM
            <div><H k="lastName" className="text-[13px] font-bold text-navy">MARCHESI</H></div>
          </div>
          <div className="col-span-2">
            PRÉNOM
            <div><H k="firstName" className="text-[12px] font-semibold text-navy">Giulia</H></div>
          </div>
          <div>
            NÉE LE
            <div><H k="birthDate" className="text-[12px] font-semibold text-navy">22.04.1989</H></div>
          </div>
          <div>
            À
            <div><H k="birthPlace" className="text-[12px] font-semibold text-navy">Turin</H></div>
          </div>
          <div className="col-span-2">
            NATIONALITÉ
            <div><H k="nationality" className="text-[12px] font-semibold text-navy">Italienne</H></div>
          </div>
        </div>
      </div>
      <div className="absolute inset-x-5 bottom-3 font-mono text-[8.5px] tracking-[0.12em] text-muted">IDDEMO&lt;&lt;MARCHESI&lt;&lt;GIULIA&lt;&lt;&lt;&lt;&lt;&lt;SPECIMEN</div>
      {scan === 'scan' && (
        <div className="absolute inset-x-0 top-0 h-[12%]" style={{ animation: 'scan 1.5s cubic-bezier(.4,0,.2,1) infinite' }}>
          <div className="h-full w-full bg-gradient-to-b from-transparent via-sky/30 to-transparent" />
          <div className="h-[2px] w-full bg-brand shadow-[0_0_14px_3px_rgba(31,107,255,0.55)]" />
        </div>
      )}
    </div>
  )
}

/** Complète une information manquante sans quitter le contrat : saisie une fois, reprise partout. */
function OwnerField({ placeholder, onSave }: { placeholder: string; onSave: (x: string) => void }) {
  const [v, setV] = useState('')
  return (
    <div className="flex gap-2">
      <input value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} className="h-10 min-w-0 flex-1 rounded-xl border border-line-strong bg-white px-3 text-[14px] outline-none focus:border-brand" />
      <button disabled={v.trim().length < 5} onClick={() => onSave(v.trim())} className="h-10 rounded-xl bg-navy px-3 text-[13px] font-semibold text-white disabled:opacity-40">
        OK
      </button>
    </div>
  )
}
