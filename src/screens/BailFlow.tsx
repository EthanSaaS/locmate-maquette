import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, Check, Printer, CheckCircle2, Circle, Download, ScanLine, Send, Sparkles, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { TODAY, addMonths } from '../data/seed'
import type { Regime } from '../data/types'
import { eur, fmtDate, pct } from '../lib/format'
import { useStore } from '../store/store'
import { Button, Input, Spinner, Status, Symbol, Wordmark, cn } from '../ui/kit'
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

export default function BailFlow() {
  const [params] = useSearchParams()
  const nav = useNavigate()
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const owners = useStore((s) => s.owners)
  const mandates = useStore((s) => s.mandates)
  const createLease = useStore((s) => s.createLease)
  const updateOwner = useStore((s) => s.updateOwner)
  const toast = useStore((s) => s.toast)

  const available = lots.filter((l) => l.status === 'vacant' || l.status === 'preavis' || l.status === 'travaux' || l.status === 'preparation')
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const [lotId, setLotId] = useState(params.get('lot') ?? 'cap-7B')
  const lot = lots.find((l) => l.id === lotId)!
  const building = buildings.find((b) => b.id === lot.buildingId)!
  const owner = owners.find((o) => o.id === lot.ownerId)!
  const mandate = mandates.find((m) => m.ownerId === owner.id)!
  const [regime, setRegime] = useState<Regime | null>(null)
  const [cat, setCat] = useState('')
  const suggested = lot.regime ?? building.regime
  const [scan, setScan] = useState<'idle' | 'scan' | 'read' | 'done'>('idle')
  const [ocr, setOcr] = useState<Partial<Record<K, string>>>({})
  const [ok, setOk] = useState(false)
  const [email, setEmail] = useState('')
  const [rent, setRent] = useState(lot.rent)
  const [charges, setCharges] = useState(lot.charges)
  const [months, setMonths] = useState(36)
  // Repris de la fiche du bien (visite) : rien n'est ressaisi
  const depositOf = (l: typeof lot) => (l.details?.deposit && l.rent ? Math.min(3, Math.max(1, Math.round(l.details.deposit / l.rent))) : 3)
  const startOf = (l: typeof lot) => (l.details?.availability && l.details.availability > TODAY ? l.details.availability : '2026-11-01')
  const [depositM, setDepositM] = useState(depositOf(lot))
  const [start, setStart] = useState(startOf(lot))
  const [reviewed, setReviewed] = useState(false)
  const [clauses, setClauses] = useState<string[]>([])
  const [send, setSend] = useState<'idle' | 'run' | 'done'>('idle')
  const [print, setPrint] = useState(false)
  const vatOn = useStore((s) => s.features.tva)
  const [sendStep, setSendStep] = useState(0)
  const [ref, setRef] = useState('')
  // Secteurs protégés : l'offre doit avoir été publiée au Journal de Monaco avant tout contrat (à confirmer juridiquement)
  const insertion = useStore((s) => s.obligations.filter((o) => o.lotId === lotId && o.kind === 'insertion_jdm').sort((a, b) => Number(b.status === 'fait') - Number(a.status === 'fait'))[0])
  const confirmInsertion = useStore((s) => s.confirmInsertion)
  const [jdm, setJdm] = useState({ date: '', ref: '', attest: false })
  const published = insertion?.status === 'fait'

  useEffect(() => {
    if (regime && regime !== 'libre') setMonths(72)
    else if (months === 72) setMonths(36)
    if (regime === 'protege' && depositM > 3) setDepositM(3)
  }, [regime])
  useEffect(() => {
    setRent(lot.rent)
    setCharges(lot.charges)
    setDepositM(depositOf(lot))
    setStart(startOf(lot))
    setRegime(null)
  }, [lotId])

  const deposit = rent * depositM
  // Vérification des champs obligatoires avant l'envoi
  const missing = [
    !owner.address || owner.address === 'À compléter' ? 'Adresse du propriétaire' : '',
    !owner.iban || owner.iban === 'À compléter' ? 'IBAN du propriétaire (versement des loyers)' : '',
    !lot.surface ? 'Surface du logement' : '',
    !rent ? 'Loyer' : '',
  ].filter(Boolean)
  const fee = Math.round(((mandate.base === 'cc_encaisse' ? rent + charges : rent) * mandate.rate) / 100)
  const valid = [true, !!regime && (regime === 'libre' || (!!cat && published)), ok && /.+@.+\..+/.test(email), rent > 0 && !!start, true]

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
  const sendLease = () => {
    setSend('run')
    ;[1, 2, 3].forEach((s) => setTimeout(() => setSendStep(s), 650 * s))
    setTimeout(() => {
      const id = createLease({
        lotId,
        regime: regime!,
        tenant: { civility: 'Mme', firstName: ocr.firstName!, lastName: 'Marchesi', email, phone: '+377 6 00 00 00 00', birthDate: ocr.birthDate!, birthPlace: ocr.birthPlace!, nationality: ocr.nationality!, profession: '—', employer: '—' },
        start,
        months,
        rent,
        charges,
        deposit,
        paymentDay: 1,
        indexation: regime === 'protege' ? 'aucune' : 'annuelle',
      })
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
    deposit: step >= 3 ? deposit : undefined,
    paymentDay: step >= 3 ? 1 : undefined,
    clauses: CLAUSES.filter((c) => clauses.includes(c.id)),
  }
  const doc = <LeaseDoc d={docData} />

  if (send === 'done')
    return (
      <div className="luminous flex min-h-full flex-col items-center justify-center px-5 py-16 text-center">
        <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }} className="btn-brand relative flex h-20 w-20 items-center justify-center rounded-full text-white">
          <motion.span className="absolute inset-0 rounded-full border-2 border-brand" initial={{ scale: 1, opacity: 0.6 }} animate={{ scale: 1.9, opacity: 0 }} transition={{ duration: 1.3, repeat: 1 }} />
          <Check size={36} strokeWidth={2.5} />
        </motion.div>
        <h1 className="mt-8 text-[36px] font-bold tracking-[-0.03em]">Bail envoyé pour signature.</h1>
        <p className="mt-3 max-w-md text-[16px] leading-relaxed text-muted">
          Giulia Marchesi et {owner.name} reçoivent le contrat {ref}. LocMate vous prévient à chaque signature et prépare déjà l’état des lieux.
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
          <Symbol size={30} />
          <Wordmark className="text-[18px]" />
        </div>
        <div className="flex flex-1 justify-center gap-1.5">
          {[0, 1, 2, 3, 4].map((i) => (
            <motion.span key={i} className={cn('h-1 rounded-full', i <= step ? 'bg-brand' : 'bg-ice')} animate={{ width: i === step ? 36 : 16 }} />
          ))}
        </div>
        <span className="hidden text-[13px] font-medium text-faint sm:block">{step + 1} / 5</span>
        <button onClick={() => nav(-1)} className="flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-white">
          <X size={19} />
        </button>
      </header>

      <div className="mx-auto grid w-full max-w-[1280px] flex-1 gap-10 px-6 pb-12 md:px-10 lg:grid-cols-[minmax(0,520px)_1fr]">
        <div className="flex flex-col pt-6 lg:pt-14">
          <AnimatePresence mode="wait" custom={dir}>
            <motion.div key={step} initial={{ opacity: 0, x: dir * 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: dir * -14 }} transition={{ duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }}>
              {step === 0 && (
                <Q eyebrow="Nouveau bail" title="Quel bien souhaitez-vous louer ?">
                  <div className="space-y-2.5">
                    {available.map((l) => {
                      const b = buildings.find((x) => x.id === l.buildingId)!
                      const on = l.id === lotId
                      return (
                        <button key={l.id} onClick={() => setLotId(l.id)} className={cn('flex w-full items-center gap-4 rounded-[18px] border bg-white p-4 text-left transition-all', on ? 'border-brand shadow-[0_0_0_4px_rgba(31,107,255,0.12)]' : 'border-line hover:border-[#c3d6fb]')}>
                          <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2', on ? 'border-brand bg-brand' : 'border-line-strong')}>{on && <span className="h-2 w-2 rounded-full bg-white" />}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[15px] font-semibold">
                              {b.name} · {l.number}
                            </span>
                            <span className="block text-[13px] text-muted">
                              {b.quartier} · {l.type} · {l.surface} m²
                            </span>
                          </span>
                          <span className="num text-[14.5px] font-semibold">{eur(l.rent)}</span>
                        </button>
                      )
                    })}
                  </div>
                  <Auto>
                    Propriétaire <b>{owner.name}</b> et mandat <b>{mandate.ref}</b> repris automatiquement.
                  </Auto>
                </Q>
              )}

              {step === 1 && (
                <Q eyebrow="Cadre juridique" title="Quel régime s’applique ?">
                  <div className="space-y-3">
                    {(
                      [
                        ['libre', 'Secteur libre', 'Loyer et conditions fixés entre les parties.'],
                        ['protege', 'Loi n° 1.235 · secteur protégé', 'Locaux achevés avant le 1er septembre 1947, loués aux personnes protégées.'],
                        ['loi887', 'Loi n° 887', 'Locaux des 1re et 2e catégories : locataires éligibles, bail de 6 ans.'],
                      ] as const
                    ).map(([v, t, d]) => {
                      const on = regime === v
                      return (
                        <button key={v} onClick={() => (setRegime(v), setCat(''))} className={cn('w-full rounded-[20px] border bg-white p-5 text-left transition-all', on ? 'border-brand shadow-[0_0_0_4px_rgba(31,107,255,0.12)]' : 'border-line hover:border-[#c3d6fb]')}>
                          <div className="flex items-center gap-3">
                            <span className="text-[17px] font-bold">{t}</span>
                            {suggested === v && <Status tone={lot.regimeCheck?.status === 'confirme' ? 'ok' : 'brand'}>{lot.regimeCheck?.status === 'confirme' ? 'Confirmé pour ce lot' : 'Suggéré'}</Status>}
                          </div>
                          <div className="mt-1 text-[14px] text-muted">{d}</div>
                        </button>
                      )
                    })}
                  </div>
                  {regime && regime !== 'libre' && (
                    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="card mt-5 p-5">
                      <div className="text-[14px] font-bold">Éligibilité du locataire</div>
                      <div className="mt-1 text-[12.5px] text-muted">{regime === 'protege' ? 'Catégories et ordre de priorité · loi n° 1.235, art. 3 · attestation d’inscription (AM n° 2000-609, art. 1er)' : 'Personnes pouvant louer · loi n° 887, art. 3'}</div>
                      <div className="mt-3 space-y-1.5">
                        {CATS[regime].map((c) => (
                          <label key={c} className={cn('flex cursor-pointer items-start gap-2.5 rounded-xl px-3 py-2 text-[13.5px]', cat === c ? 'bg-frost text-ink' : 'text-body hover:bg-mist')}>
                            <input type="radio" checked={cat === c} onChange={() => setCat(c)} className="mt-0.5 accent-[#1f6bff]" />
                            {c}
                          </label>
                        ))}
                      </div>
                      {cat && (
                        <div className="mt-3 flex items-center gap-2 rounded-xl bg-mist px-3 py-2 text-[12.5px] text-body">
                          <Check size={14} className="text-ok" /> Pièce justificative jointe au dossier (démo) · contrôle par le gestionnaire
                        </div>
                      )}
                      <div className="mt-3 text-[11.5px] text-faint">Référentiel à valider juridiquement. LocMate trace le choix, il ne décide pas de l’éligibilité.</div>
                    </motion.div>
                  )}
                  {regime && regime !== 'libre' && (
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
                          <div className="mt-1 text-[12.5px] text-muted">L’offre de location doit être publiée pour que les personnes prioritaires puissent postuler. Le bail ne peut pas être préparé tant que la publication n’est pas validée.</div>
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
                      <div className="mt-2 text-[11.5px] text-faint">Étape et délais à confirmer juridiquement.</div>
                    </motion.div>
                  )}
                  <Auto>
                    {lot.regimeCheck?.status === 'confirme' ? (
                      <>
                        Régime <b>confirmé</b> pour ce lot par {lot.regimeCheck.by} le {fmtDate(lot.regimeCheck.at!)}.
                      </>
                    ) : (
                      <>
                        {building.name} a été achevé en <b>{building.built}</b> : LocMate suggère un régime, à confirmer.
                      </>
                    )}
                  </Auto>
                </Q>
              )}

              {step === 2 && (
                <Q eyebrow="Le locataire" title="Qui sera le locataire ?" sub="Déposez sa pièce d’identité : LocMate lit les informations, vous vérifiez.">
                  {scan === 'idle' ? (
                    <button onClick={runScan} className="group flex w-full flex-col items-center rounded-[22px] border-2 border-dashed border-ice bg-white/70 px-6 py-12 transition hover:border-brand hover:bg-white">
                      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-frost text-brand transition group-hover:scale-105">
                        <ScanLine size={24} />
                      </span>
                      <span className="mt-4 text-[16px] font-semibold">Déposer la pièce d’identité</span>
                      <span className="mt-1 text-[13.5px] text-muted">Démo : une pièce fictive est utilisée</span>
                    </button>
                  ) : (
                    <div className="space-y-4">
                      <IdCard scan={scan} ocr={ocr} />
                      <div className="card overflow-hidden">
                        <div className="flex items-center justify-between border-b border-line px-5 py-3">
                          <span className="flex items-center gap-2 text-[13.5px] font-semibold">
                            {scan === 'done' ? <CheckCircle2 size={16} className="text-brand" /> : <Spinner className="text-brand" />}
                            {scan === 'scan' ? 'Lecture du document…' : scan === 'read' ? 'Extraction des informations…' : ok ? 'Informations validées' : 'Vérifiez les informations'}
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
                              {ocr[f.key] ? (
                                <motion.div initial={{ opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }} className="text-[14.5px] font-semibold">
                                  {f.key === 'birthDate' ? fmtDate(ocr[f.key]!, 'long') : ocr[f.key]}
                                </motion.div>
                              ) : (
                                <div className="mt-1.5 h-3.5 w-24 animate-pulse rounded bg-frost" />
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                      {ok && (
                        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
                          <label className="mb-2 flex items-center justify-between text-[13px] font-semibold text-body">
                            E-mail du locataire
                            {!email && (
                              <button onClick={() => setEmail('giulia.marchesi@exemple.com')} className="font-medium text-brand">
                                Remplir l’exemple
                              </button>
                            )}
                          </label>
                          <Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nom@exemple.com" />
                        </motion.div>
                      )}
                    </div>
                  )}
                </Q>
              )}

              {step === 3 && (
                <Q eyebrow="Conditions" title="Quelles conditions ?" sub="Pré-remplies à partir du bien. Modifiez si besoin.">
                  <div className="grid grid-cols-2 gap-4">
                    <Lbl t="Loyer mensuel">
                      <Input type="number" value={rent} onChange={(e) => setRent(+e.target.value)} suffix="€" />
                    </Lbl>
                    <Lbl t="Charges mensuelles">
                      <Input type="number" value={charges} onChange={(e) => setCharges(+e.target.value)} suffix="€" />
                    </Lbl>
                    <Lbl t="Date d’entrée" className="col-span-2">
                      <Input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
                    </Lbl>
                  </div>
                  {vatOn && (
                    <div className="flex items-center gap-2 rounded-2xl bg-mist px-4 py-3 text-[13px] text-body">
                      <span className="font-semibold">TVA</span>
                      <span className="text-muted">·</span>
                      {isTaxable(vatOf(lot)) ? `${vatOf(lot).rate} % en sus du loyer` : `Exonérée · ${USAGE_LABEL[usageOf(lot)].toLowerCase()}`}
                      <span className="ml-auto text-[12px] text-faint">Modifiable dans la fiche du bien</span>
                    </div>
                  )}
                  <Choice t="Durée" value={months} set={setMonths} opts={regime && regime !== 'libre' ? [72] : [12, 24, 36]} fmt={(v) => `${v / 12} an${v > 12 ? 's' : ''}`} />
                  {regime && regime !== 'libre' && <p className="-mt-2 text-[12px] text-muted">Six ans · {regime === 'protege' ? 'loi n° 1.235, art. 11' : 'loi n° 887, art. 3'} (paramètre du référentiel).</p>}
                  <Choice t="Dépôt de garantie" value={depositM} set={setDepositM} opts={[1, 2, 3]} fmt={(v) => `${v} mois`} />
                  {regime === 'protege' && <p className="-mt-2 text-[12px] text-muted">Maximum trois mois de loyer principal · loi n° 1.235, art. 21.</p>}
                  <div className="glass mt-6 rounded-[20px] p-5 text-[14px]">
                    <div className="flex justify-between">
                      <span className="text-muted">Dépôt de garantie</span>
                      <span className="num font-semibold">{eur(deposit)}</span>
                    </div>
                    <div className="mt-2 flex justify-between">
                      <span className="text-muted">Honoraires ({pct(mandate.rate, mandate.rate % 1 ? 1 : 0)})</span>
                      <span className="num font-semibold">{eur(fee)} / mois</span>
                    </div>
                    <div className="mt-2 flex justify-between">
                      <span className="text-muted">Honoraires de location (agence, 10 % du loyer annuel)</span>
                      <span className="num font-semibold">{eur(rent * 12 * 0.1)} HT</span>
                    </div>
                    <div className="mt-3 flex justify-between border-t border-line pt-3">
                      <span className="font-semibold">Pour le propriétaire</span>
                      <span className="num font-bold text-brand">{eur(rent - fee)} / mois</span>
                    </div>
                  </div>
                </Q>
              )}

              {step === 4 && (
                <Q eyebrow="Dernière étape" title={missing.length ? 'Encore quelques informations.' : 'Prêt pour votre relecture.'}>
                  {missing.length > 0 && (
                    <div className="mb-5 rounded-2xl bg-warn-bg px-4 py-3 text-[14px] text-body">
                      <b>À compléter avant l’envoi :</b> {missing.join(' · ')}
                      {(owner.address === 'À compléter' || owner.iban === 'À compléter') && (
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          {owner.address === 'À compléter' && <OwnerField placeholder="Adresse du propriétaire" onSave={(x) => updateOwner(owner.id, { address: x })} />}
                          {owner.iban === 'À compléter' && <OwnerField placeholder="IBAN du propriétaire" onSave={(x) => updateOwner(owner.id, { iban: x.toUpperCase() })} />}
                        </div>
                      )}
                    </div>
                  )}
                  <div className="space-y-2.5">
                    {[
                      'Identités vérifiées',
                      ...(missing.length ? [] : ['Tous les champs obligatoires sont renseignés']),
                      regime === 'libre' ? `Régime : secteur libre` : `Éligibilité tracée : ${cat}`,
                      ...(regime === 'protege' ? ['Rappel : déclaration à la Direction de l’Habitat sous 8 jours (AM n° 2000-609, art. 3, à valider), à effectuer par l’agence'] : []),
                      ...(regime === 'loi887' ? ['Clause de résiliation annuelle par le locataire ajoutée (loi n° 887, art. 3)'] : []),
                      'Pièce d’identité valide à la date d’entrée',
                    ].map((c) => (
                      <div key={c} className="flex items-center gap-3 text-[15px] text-body">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-frost text-brand">
                          <Check size={14} strokeWidth={3} />
                        </span>
                        {c}
                      </div>
                    ))}
                  </div>
                  <div className="mt-8 mb-3 text-[13px] font-semibold text-body">Ajouter une clause (facultatif)</div>
                  <div className="flex flex-wrap gap-2">
                    {CLAUSES.map((c) => {
                      const on = clauses.includes(c.id)
                      return (
                        <button key={c.id} onClick={() => setClauses(on ? clauses.filter((x) => x !== c.id) : [...clauses, c.id])} className={cn('inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-[13.5px] font-semibold transition', on ? 'border-brand bg-frost text-electric' : 'border-line bg-white text-body hover:border-line-strong')}>
                          {on && <Check size={14} strokeWidth={3} />}
                          {c.title}
                        </button>
                      )
                    })}
                  </div>
                  {send === 'run' && (
                    <div className="mt-8 space-y-3">
                      {['Création du PDF définitif', 'Envoi à Giulia Marchesi', `Envoi à ${owner.name}`].map((s, i) => (
                        <div key={s} className={cn('flex items-center gap-3 text-[15px] transition-opacity', sendStep >= i ? 'opacity-100' : 'opacity-35')}>
                          {sendStep > i ? <CheckCircle2 size={18} className="text-brand" /> : sendStep === i ? <Spinner className="text-brand" /> : <Circle size={18} className="text-faint" />}
                          {s}
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="mt-10 flex flex-wrap gap-3">
                    <label className="flex w-full cursor-pointer items-start gap-3 rounded-2xl border border-line bg-white p-4 text-[14px]">
                      <input type="checkbox" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} className="mt-1 accent-[#1f6bff]" />
                      <span>
                        <b>J’ai relu et validé ce contrat.</b>
                        <span className="block text-[12.5px] text-muted">Aucun contrat n’est proposé à la signature sans validation de l’agence.</span>
                      </span>
                    </label>
                    <Button variant="brand" size="lg" icon={<Send size={17} />} loading={send === 'run'} disabled={!!missing.length || !reviewed} onClick={sendLease}>
                      Envoyer pour signature
                    </Button>
                    <Button size="lg" icon={<Download size={17} />} disabled={send === 'run'} onClick={() => toast({ title: 'PDF téléchargé', description: 'Simulation' })}>
                      PDF
                    </Button>
                  </div>
                  <p className="mt-5 text-[12.5px] text-faint">Signature électronique simulée. Modèle de bail fictif, à valider par un professionnel du droit monégasque.</p>
                </Q>
              )}
            </motion.div>
          </AnimatePresence>

          {step < 4 && (
            <div className="mt-10 flex items-center justify-between">
              <button onClick={() => (step === 0 ? nav(-1) : go(step - 1))} className="flex items-center gap-1.5 text-[14.5px] font-medium text-muted hover:text-ink">
                <ArrowLeft size={16} /> Retour
              </button>
              <Button variant="dark" size="lg" iconRight={<ArrowRight size={17} />} disabled={!valid[step]} onClick={() => go(step + 1)}>
                Continuer
              </Button>
            </div>
          )}
          {step === 4 && send === 'idle' && (
            <button onClick={() => go(3)} className="mt-6 flex items-center gap-1.5 text-[14.5px] font-medium text-muted hover:text-ink">
              <ArrowLeft size={16} /> Retour
            </button>
          )}
        </div>

        <div className="hidden lg:block">
          <div className="sticky top-6 pt-6">
            <div className="mb-4 flex items-center justify-center gap-3 text-[13px] font-semibold text-brand">
              <span className="flex items-center gap-2"><Sparkles size={14} /> Le contrat se rédige pendant que vous répondez</span>
              <button onClick={() => setPrint(true)} className="flex items-center gap-1.5 rounded-full border border-line-strong bg-white px-3 py-1 text-[12.5px] text-ink hover:border-brand/40 hover:text-brand">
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

function Q({ eyebrow, title, sub, children }: { eyebrow: string; title: string; sub?: string; children: ReactNode }) {
  return (
    <div>
      <div className="text-[13.5px] font-semibold text-brand">{eyebrow}</div>
      <h1 className="mt-2 text-[34px] leading-[1.1] font-bold tracking-[-0.03em] md:text-[38px]">{title}</h1>
      {sub && <p className="mt-3 text-[15.5px] leading-relaxed text-muted">{sub}</p>}
      <div className="mt-8">{children}</div>
    </div>
  )
}
function Auto({ children }: { children: ReactNode }) {
  return (
    <div className="mt-5 flex items-start gap-2.5 text-[13.5px] leading-relaxed text-body [&_b]:font-semibold [&_b]:text-ink">
      <Sparkles size={15} className="mt-0.5 shrink-0 text-brand" />
      <span>{children}</span>
    </div>
  )
}
function Lbl({ t, children, className }: { t: string; children: ReactNode; className?: string }) {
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
          <button key={o} onClick={() => set(o)} className={cn('h-12 rounded-2xl border text-[14.5px] font-semibold transition', value === o ? 'border-brand bg-frost text-electric' : 'border-line bg-white text-body hover:border-line-strong')}>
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
    <div className="relative mx-auto aspect-[1.586] w-full overflow-hidden rounded-[18px] bg-gradient-to-br from-[#f2f6ff] via-white to-[#e9f1ff] p-5 text-navy shadow-[0_20px_50px_-24px_rgba(10,79,224,0.4)] ring-1 ring-line select-none">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-[9px] font-bold tracking-[0.18em]">PIÈCE D’IDENTITÉ</div>
          <div className="text-[8px] tracking-[0.12em] text-muted">SPÉCIMEN DE DÉMONSTRATION</div>
        </div>
        <H k="docNumber" className="font-mono text-[11px] font-semibold">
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
            <div><H k="birthDate" className="text-[11px] font-semibold text-navy">22.04.1989</H></div>
          </div>
          <div>
            À
            <div><H k="birthPlace" className="text-[11px] font-semibold text-navy">Turin</H></div>
          </div>
          <div className="col-span-2">
            NATIONALITÉ
            <div><H k="nationality" className="text-[11px] font-semibold text-navy">Italienne</H></div>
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
