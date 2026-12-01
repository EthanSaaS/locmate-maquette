import { ArrowRight, Check, FileScan, FileSpreadsheet, FileText, Lock, Plus, Upload } from 'lucide-react'
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { CHAMBER_PLACEHOLDER, LOGO_SPEC } from '../data/brand'
import { PERIOD, addMonths } from '../data/seed'
import { QUESTION_COUNT, STEP_NAMES, TO_COMPLETE, questionsLeft, stepNumber, useInstall } from '../domain/install'
import { eur, fmtDate } from '../lib/format'
import { useMe, useStore } from '../store/store'
import { Button, Count, Field, Input, Mate, Select, Spinner, Status, Symbol, Wordmark, cn, type MateMood } from '../ui/kit'
import { useBalances } from './Compta'
import { CalendarFields } from '../ui/CalendarFields'
import { readLogo } from './Settings'

/**
 * Installation d'une agence : un seul parcours, une étape à l'écran (comme l'inscription de la page d'accueil).
 * Remplace l'accueil en plusieurs étapes et la reprise des données. LocMate (le nuage) dit ce qu'il fait, à la première personne.
 * Maquette : la lecture des fichiers est simulée sur les données de démonstration ; « Remplir cet écran » et
 * « Passer l'installation » sont des aides de démonstration, hors du produit.
 */
const ORDER = ['1', '2', '2b', '3a', '3b', '4a', '4b', 'q0', 'q1', 'q2', 'q3', 'q4', '5', '6a', '6b', '6c', '7']
const MISSING = ['Secteur à confirmer', 'IBAN du propriétaire', 'Dépôt de garantie', 'Date de fin du bail']
const DEMO_IBAN = 'MC58 1273 9000 7000 1111 1000 H79'
const GAP = 3600

export default function Installation({ gate }: { gate?: boolean }) {
  const nav = useNavigate()
  const me = useMe()
  const s = useStore()
  const bal = useBalances()
  const { i, set, reset } = useInstall()
  const first = me.name.split(' ')[0]
  const agencyName = i.agency.name || s.agency.name
  // À la connexion : un parcours terminé ou passé repart de zéro ; un parcours en cours propose de reprendre
  const [resume, setResume] = useState(() => !!gate && i.started && !i.done && !i.skipped && i.step !== '1')
  useEffect(() => {
    if (gate && (i.done || i.skipped)) reset()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const e = ORDER.includes(i.step) ? i.step : '1'
  const n = stepNumber(e)
  const go = (step: string) => set({ step })

  const active = s.leases.filter((l) => l.status === 'actif' || l.status === 'preavis')
  const counts = { owners: s.owners.length, buildings: s.buildings.length, lots: s.lots.length, leases: active.length, tenants: s.tenants.filter((t) => t.lotId).length }
  const place = (lotId?: string | null) => {
    const l = s.lots.find((x) => x.id === lotId)
    return l ? `${s.buildings.find((b) => b.id === l.buildingId)?.name ?? ''} · ${l.number}` : ''
  }
  const rows = useMemo(() => {
    let k = 0
    return s.lots.map((l, idx) => {
      const b = s.buildings.find((x) => x.id === l.buildingId)
      const o = s.owners.find((x) => x.id === l.ownerId)
      const t = s.tenants.find((x) => x.id === l.tenantId)
      const miss = idx % 13 === 4 && k < TO_COMPLETE ? MISSING[k++ % MISSING.length] : ''
      return { id: l.id, bien: `${b?.name ?? ''} · ${l.number}`, quartier: b?.quartier ?? '', owner: o?.name ?? '—', tenant: t ? `${t.firstName} ${t.lastName}` : 'Vacant', rent: l.rent, miss }
    })
  }, [s.lots, s.buildings, s.owners, s.tenants])
  const toComplete = rows.filter((r) => r.miss && !i.fixed.includes(r.id))
  const ends = useMemo(
    () =>
      [-1, -2].map((k) => {
        const d = new Date(addMonths(`${PERIOD}-01`, k + 1) + 'T12:00:00')
        d.setDate(0)
        return d.toISOString().slice(0, 10)
      }),
    [],
  )
  const bascule = i.bascule || ends[0]

  // Questions posées après la lecture (une par écran)
  const dup = s.owners.find((o) => o.name.startsWith('SCI ')) ?? s.owners[0]
  const tens = s.tenants.filter((t) => t.lotId)
  const tA = tens[1] ?? tens[0]
  const tB = tens[5] ?? tens[0]
  const leaseA = active.find((l) => l.tenantId === tA?.id)
  const mask = (iban?: string) => `${(iban || DEMO_IBAN).slice(0, 19)}…`
  const QS: { title: string; sub: string; list?: [string, string][]; compare?: string[][]; note?: string; opts: string[] }[] = [
    { title: 'Votre colonne « RIB » contient des IBAN. Je les range dans « IBAN » ?', sub: 'Fichier « Liste propriétaires 2026.xlsx ». Voici les trois premières valeurs.', list: s.owners.slice(0, 3).map((o) => [o.name, mask(o.iban)]), opts: ['Oui, ce sont des IBAN', 'Non, choisir un autre champ', 'Ne pas reprendre cette colonne'], note: 'Je m’en souviendrai pour vos prochains fichiers.' },
    { title: 'Vos honoraires de la colonne « Hono. % » sont-ils hors taxes ou TTC ?', sub: 'Fichier « Liste propriétaires 2026.xlsx ». La colonne contient des taux, sans autre précision.', opts: ['Hors taxes', 'TTC', 'Ne pas reprendre cette colonne'] },
    {
      title: 'Est-ce le même propriétaire ?',
      sub: 'Deux lignes de votre fichier se ressemblent beaucoup.',
      compare: [
        ['', 'Ligne 4', 'Ligne 17'],
        ['Nom', dup?.name ?? '', (dup?.name ?? '').replace('SCI ', 'S.C.I. ')],
        ['Adresse', dup?.address ?? '', dup?.address ?? ''],
        ['IBAN', mask(dup?.iban), mask(dup?.iban)],
      ],
      note: 'Même adresse et même IBAN : seule l’écriture du nom change.',
      opts: ['Oui, c’est le même : réunir ses biens sur une seule fiche', 'Non, ce sont deux propriétaires différents'],
    },
    {
      title: 'Est-ce le même locataire ?',
      sub: 'Je le trouve dans votre tableau des baux et dans un bail en PDF.',
      compare: [
        ['', 'Baux en cours.xlsx', 'Bail en PDF'],
        ['Nom', `${(tA?.lastName ?? '').toUpperCase()} ${tA?.firstName ?? ''}`, `${tA?.firstName ?? ''} ${tA?.lastName ?? ''}`],
        ['Bien', place(tA?.lotId), place(tA?.lotId)],
        ['Loyer', leaseA ? eur(leaseA.rent) : '—', leaseA ? eur(leaseA.rent) : '—'],
      ],
      opts: ['Oui, c’est le même', 'Non, ce sont deux locataires'],
    },
    { title: 'À quel bien rattacher ce bail ?', sub: `Le bail de ${tB?.firstName ?? ''} ${tB?.lastName ?? ''} ne correspond à aucun bien de vos tableaux.`, opts: [`${place(tB?.lotId)} (même adresse)`, 'Créer un nouveau bien à partir du bail', 'Le laisser de côté pour l’instant'] },
  ]
  const qi = e.startsWith('q') ? +e.slice(1) : -1
  const qLeft = questionsLeft(i)

  // Lecture simulée des fichiers
  const [phase, setPhase] = useState(0)
  useEffect(() => {
    if (e !== '4a' || resume) return
    setPhase(0)
    const t = [1, 2, 3].map((p) => setTimeout(() => setPhase(p), p * 1500))
    const end = setTimeout(() => set({ read: true, step: '4b' }), 6200)
    return () => (t.forEach(clearTimeout), clearTimeout(end))
  }, [e, resume]) // eslint-disable-line react-hooks/exhaustive-deps

  // Navigation
  const next = () => {
    if (e === '1') return set({ started: true, step: '2', agency: { ...i.agency, name: i.agency.name || s.agency.name } })
    if (e === '3b') return go(i.files ? (i.read ? '4b' : '4a') : '6a')
    if (e === '4b') return go(qLeft ? `q${[0, 1, 2, 3, 4].find((k) => !i.answers[k]) ?? 0}` : '5')
    if (qi >= 0) return go(`q${[0, 1, 2, 3, 4].find((k) => k > qi && !i.answers[k]) ?? -1}`.replace('q-1', '5'))
    if (e === '6c') return set({ soldesOk: true, step: '7' })
    go(ORDER[Math.min(ORDER.length - 1, ORDER.indexOf(e) + 1)])
  }
  const back = () => {
    if (e === '4b' || e === 'q0') return go(e === 'q0' ? '4b' : '3b')
    if (e === '5') return go('4b')
    if (e === '6a' && !i.files) return go('3b')
    go(ORDER[Math.max(0, ORDER.indexOf(e) - 1)])
  }
  const open = (patch: object) => {
    set(patch)
    useStore.setState({ migrated: true, onboarded: true })
    nav('/')
  }
  const later = () => open(e === '4a' ? { read: true, step: '4b' } : {})
  const finish = () => {
    const a = i.agency
    s.updateAgency({ ...(a.name && { name: a.name }), ...(a.legal && { legal: a.legal }), ...(a.address && { address: a.address }), ...(a.rci && { rci: a.rci }), ...(a.carte && { carte: a.carte }), ...(a.phone && { phone: a.phone }), ...(a.email && { email: a.email }) })
    open({ done: true })
  }
  const canNext = e === '2' ? !!i.agency.name.trim() : e === '3a' ? i.ways.length > 0 : e === '3b' ? i.files || i.ways.includes('manual') : e === '4a' ? false : qi >= 0 ? !!i.answers[qi] : e === '6c' ? i.soldes === 'ok' : true
  const skipTo: Record<string, string> = { '2': '2b', '2b': '3a', '6a': '7', '6b': '7', '6c': '7' }
  const optional = e in skipTo || qi >= 0

  // Démonstration : remplir l'écran courant
  const [scan, setScan] = useState(false)
  const [logoError, setLogoError] = useState('')
  const fillAgency = () => set({ rci: true, agency: { name: agencyName, legal: `${agencyName} SARL`, address: '7 boulevard des Moulins, 98000 Monaco', rci: '21 S 08412 (démo)', carte: 'T 2021-047 (démo)', phone: i.agency.phone || '+377 93 00 00 00', email: i.agency.email || 'contact@maison-albane.mc' } })
  const readRci = () => (setScan(true), setTimeout(() => (setScan(false), fillAgency()), 1400))
  const fills: Record<string, () => void> = {
    '2': fillAgency,
    '2b': () => (set({ logo: true }), s.updateAgency({ chamberLogo: CHAMBER_PLACEHOLDER })),
    '3a': () => set({ ways: ['files', 'pdf'] }),
    '3b': () => set({ files: true }),
    '5': () => set({ fixed: rows.filter((r) => r.miss).map((r) => r.id) }),
    '6a': () => set({ bascule: ends[0], iban: DEMO_IBAN }),
    '6b': () => set({ rate: '6', day: '1', rhythm: 'mensuel', avis: '20' }),
    '6c': () => set({ soldes: i.soldes === 'none' ? 'gap' : 'ok' }),
  }
  const fill = qi >= 0 ? () => set({ answers: { ...i.answers, [qi]: QS[qi].opts[0] } }) : fills[e]
  // Mouvements : le nuage saute et les champs s'illuminent un instant quand on remplit ; sens de l'entrée selon qu'on avance ou qu'on recule
  const [flash, setFlash] = useState(false)
  const [pulse, setPulse] = useState(0)
  const doFill = () => (fill?.(), setPulse((x) => x + 1), setFlash(true), setTimeout(() => setFlash(false), 1100))
  const prevStep = useRef(e)
  const dir = ORDER.indexOf(e) >= ORDER.indexOf(prevStep.current) ? 1 : -1
  useEffect(() => {
    prevStep.current = e
  }, [e])
  const demo = (
    <div className="flex flex-wrap items-center justify-center gap-2 text-[13px]" data-testid="install-demo">
      <span className="rounded-full bg-mist px-3 py-1.5 font-semibold text-body">Démonstration</span>
      {(qi >= 0 || e in fills) && !resume && (
        <button onClick={doFill} className="rounded-full border border-line bg-white px-3.5 py-1.5 font-semibold text-brand transition active:scale-95 hover:bg-frost" data-testid="install-fill">
          Remplir cet écran
        </button>
      )}
      <button onClick={() => open({ skipped: true, started: true })} className="rounded-full bg-navy px-3.5 py-1.5 font-semibold text-white hover:bg-navy-2" data-testid="install-skip">
        Passer l’installation
      </button>
    </div>
  )

  // ── Reprise après une pause ────────────────────────────────────
  if (resume)
    return (
      <Frame full stepKey="resume" dir={1} flash={false} pulse={0} n={n} demo={demo} onLater={later} foot={<Button variant="brand" size="lg" className="h-14 px-7 text-[17px]" iconRight={<ArrowRight size={18} />} onClick={() => (e === '4a' && set({ read: true, step: '4b' }), setResume(false))} data-testid="install-next">Reprendre</Button>}>
        <Mate width={210} mood="content" />
        <h1 className="mt-8 !block !text-[76px] !leading-[0.98]">Bon retour, {first}.</h1>
        <p className="!mt-5 max-w-[620px] !text-[20px]">
          Nous en étions à l’étape {n} : {STEP_NAMES[n - 1].toLowerCase()}. {i.files && n >= 4 ? 'J’ai fini de lire vos fichiers : tout est rangé.' : 'J’ai tout gardé.'}
        </p>
        <div className="mt-8 w-full max-w-[520px] divide-y divide-line rounded-[22px] bg-white px-6 py-1.5 text-left text-[15px] shadow-[0_30px_70px_-30px_rgba(10,20,48,0.45)]">
          {STEP_NAMES.slice(1, n).map((label, k) => (
            <Done key={label} label={label} detail={k + 2 === n ? 'On reprend ici' : 'Terminé'} current={k + 2 === n} />
          ))}
        </div>
      </Frame>
    )

  const set2 = (k: keyof typeof i.agency) => (ev: React.ChangeEvent<HTMLInputElement>) => set({ agency: { ...i.agency, [k]: ev.target.value } })
  const pickLogo = (key: 'logo' | 'chamberLogo') => async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const f = ev.target.files?.[0]
    ev.target.value = ''
    if (!f) return
    const r = await readLogo(f)
    if (!r.ok) return setLogoError(r.error)
    setLogoError('')
    s.updateAgency({ [key]: r.src })
    if (key === 'logo') set({ logo: true })
  }
  const logos = [i.logo ? s.agency.logo : undefined, s.agency.chamberLogo]
  // Soldes de départ de démonstration : trois fichiers dont la somme égale le relevé du compte mandant
  const owed = Math.round(bal.bank * 0.16 * 100) / 100
  const soldLines = [
    { k: 'Soldes des propriétaires', sub: 'Soldes_proprietaires.xlsx', v: owed },
    { k: 'Dépôts de garantie détenus', sub: 'Depots_garantie.xlsx', v: Math.round((bal.bank - owed - 8940) * 100) / 100 - (i.soldes === 'gap' ? GAP : 0) },
    { k: 'Factures à payer', sub: 'Factures_a_payer.xlsx', v: 8940 },
  ]
  const soldTotal = soldLines.reduce((a, l) => a + l.v, 0)

  return (
    <Frame
      stepKey={e}
      dir={dir}
      flash={flash}
      pulse={pulse}
      n={n}
      full={e === '1' || e === '7'}
      wide={e === '5'}
      demo={demo}
      onLater={i.started ? later : undefined}
      foot={
        e === '1' ? (
          <Button variant="brand" size="lg" className="h-14 px-7 text-[17px]" iconRight={<ArrowRight size={18} />} onClick={next} data-testid="install-next">C’est parti</Button>
        ) : e === '7' ? (
          <Button variant="brand" size="lg" className="h-14 px-7 text-[17px]" iconRight={<ArrowRight size={18} />} onClick={finish} data-testid="install-next">Ouvrir LocMate</Button>
        ) : (
          <>
            <Back onClick={back} />
            <div className="flex items-center gap-2">
              {(optional || e === '4a') && e !== '7' && (
                <button onClick={() => (e === '4a' ? later() : go(qi >= 0 ? '5' : skipTo[e]))} className="h-12 rounded-xl px-4 text-[15px] font-semibold whitespace-nowrap text-muted hover:bg-mist hover:text-ink">
                  {e === '4a' ? 'Revenir plus tard' : 'Plus tard'}
                </button>
              )}
              <Button variant="brand" size="lg" iconRight={<ArrowRight size={17} />} onClick={e === '7' ? finish : next} disabled={!canNext} data-testid="install-next">
                {e === '3b' && i.files ? 'Lancer la lecture' : e === '4b' ? (qLeft ? `Répondre ${qLeft > 1 ? `aux ${qLeft} questions` : 'à la question'}` : 'Continuer') : e === '5' ? 'Valider mon portefeuille' : e === '6c' ? 'Valider mes soldes de départ' : e === '7' ? 'Ouvrir LocMate' : 'Continuer'}
              </Button>
            </div>
          </>
        )
      }
    >
      {e === '1' && (
        <>
          <Mate width={210} mood="content" />
          <h1 className="mt-8 !block !text-[76px] !leading-[0.98]">Bienvenue chez vous, {first}.</h1>
          <p className="!mt-5 max-w-[620px] !text-[20px]">Je suis LocMate. Je vais installer {agencyName} avec vous, une étape à la fois.</p>
          <ol className="mt-9 w-full max-w-[560px] divide-y divide-line rounded-[22px] bg-white px-6 py-1.5 text-left shadow-[0_30px_70px_-30px_rgba(10,20,48,0.45)]">
            {[
              ['Votre agence', 'Deux minutes : je lis votre extrait RCI et je remplis le reste.'],
              ['Votre portefeuille', 'Vous m’envoyez vos fichiers et vos baux comme ils sont. Je les lis et je les range.'],
              ['Vos finances', 'On fixe ensemble le point de départ de vos comptes.'],
            ].map(([t, d], k) => (
              <li key={t} className="flex items-start gap-4 py-3.5">
                <span className="num mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-frost text-[13px] font-bold text-electric">{k + 1}</span>
                <span>
                  <span className="block text-[15.5px] font-semibold">{t}</span>
                  <span className="block text-[14px] leading-snug text-muted">{d}</span>
                </span>
              </li>
            ))}
          </ol>
          <p className="mt-6 max-w-[560px] text-[14.5px] leading-relaxed font-medium text-ink/80">Environ 20 minutes, en une ou plusieurs fois. Vous pouvez vous arrêter quand vous voulez : je garde tout. Et vous pourrez ouvrir LocMate avant d’avoir tout terminé.</p>
        </>
      )}

      {e === '2' && (
        <>
          <Says mood={i.rci ? 'content' : 'regarde'}>{i.rci ? 'J’ai rempli ce que j’ai lu dans votre extrait. Un coup d’œil, et on continue.' : 'Déposez votre extrait RCI : je remplis le reste.'}</Says>
          <H>Parlez-moi de votre agence.</H>
          <Sub>Ces informations figurent sur vos baux, vos quittances et vos relevés propriétaires.</Sub>
          {i.rci ? (
            <div className="mt-6 flex items-center gap-3 rounded-2xl border border-line px-4 py-3">
              <FileText size={20} className="shrink-0 text-ok" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14.5px] font-semibold">extrait_rci.pdf</div>
                <div className="text-[13px] text-muted">4 informations lues · à vérifier ci-dessous</div>
              </div>
              <button onClick={readRci} className="text-[13.5px] font-semibold text-brand">Remplacer</button>
            </div>
          ) : (
            <button onClick={readRci} disabled={scan} className="mt-6 flex w-full items-center gap-4 rounded-2xl border-2 border-dashed border-brand/35 px-5 py-4 text-left hover:border-brand" data-testid="install-rci">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-frost text-brand">{scan ? <Spinner /> : <FileScan size={19} />}</span>
              <span>
                <span className="block text-[15px] font-semibold">{scan ? 'Je lis votre extrait…' : 'Déposer votre extrait RCI'}</span>
                <span className="block text-[13px] text-muted">Raison sociale, adresse et numéros sont lus pour vous · démo : extrait_rci.pdf</span>
              </span>
            </button>
          )}
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <Field label="Nom de l’agence"><Input value={i.agency.name} onChange={set2('name')} /></Field>
            <Field label={<Read on={i.rci}>Raison sociale</Read>}><Input value={i.agency.legal} onChange={set2('legal')} /></Field>
            <Field label={<Read on={i.rci}>Adresse du siège</Read>} className="md:col-span-2"><Input value={i.agency.address} onChange={set2('address')} placeholder="Numéro, rue, 98000 Monaco" /></Field>
            <Field label={<Read on={i.rci}>N° d’immatriculation (RCI)</Read>}><Input value={i.agency.rci} onChange={set2('rci')} /></Field>
            <Field label={<Read on={i.rci}>Carte professionnelle</Read>}><Input value={i.agency.carte} onChange={set2('carte')} /></Field>
            <Field label="Téléphone"><Input value={i.agency.phone} onChange={set2('phone')} placeholder="+377 …" /></Field>
            <Field label="E-mail vu par vos clients"><Input value={i.agency.email} onChange={set2('email')} placeholder="contact@votre-agence.mc" /></Field>
          </div>
        </>
      )}

      {e === '2b' && (
        <>
          <Says mood={i.logo ? 'content' : 'regarde'}>{i.logo ? 'Votre logo est au bon format : il sera net sur vos baux, vos quittances et vos relevés.' : 'Importez votre logo : je vérifie qu’il sera net sur vos documents.'}</Says>
          <H>Vos documents, à vos couleurs.</H>
          <Sub>Votre logo figure en haut de tous vos documents. Si vous êtes membre de la Chambre Immobilière Monégasque, ajoutez aussi le sien.</Sub>
          <div className="mt-6 grid gap-5 md:grid-cols-2">
            {(
              [
                ['logo', 'Logo de votre agence', 'Sur tous vos documents'],
                ['chamberLogo', 'Logo de la Chambre immobilière', 'Facultatif · sur vos baux'],
              ] as const
            ).map(([key, label, hint], k) => (
              <div key={key}>
                <div className="text-[14.5px] font-semibold">{label}</div>
                <div className="mt-2 flex h-[104px] items-center justify-center rounded-2xl border border-dashed border-line-strong bg-mist p-4">{logos[k] ? <img src={logos[k]} alt={label} className="max-h-full max-w-full object-contain" /> : <span className="text-[13px] text-faint">Aucun logo</span>}</div>
                <div className="mt-2 flex items-center gap-3 text-[13px]">
                  <span className="min-w-0 flex-1 truncate text-muted">{hint}</span>
                  <label className="cursor-pointer font-semibold text-brand">
                    {logos[k] ? 'Remplacer' : 'Importer'}
                    <input type="file" accept={LOGO_SPEC.accept} className="hidden" onChange={pickLogo(key)} />
                  </label>
                  {logos[k] && <button onClick={() => (key === 'logo' ? set({ logo: false }) : s.updateAgency({ chamberLogo: undefined }))} className="font-semibold text-muted">Retirer</button>}
                </div>
              </div>
            ))}
          </div>
          {logoError && <div className="mt-3 rounded-xl bg-crit-bg px-3 py-2 text-[13px] text-crit">{logoError}</div>}
          <div className="mt-6 text-[12px] font-bold tracking-[0.06em] text-faint uppercase">Aperçu sur un bail</div>
          <div className="mt-2 rounded-2xl border border-line px-10 py-5">
            <div className="flex h-12 items-center justify-center gap-8">
              {logos.map((src, k) => src && <img key={k} src={src} alt="" className="h-12 max-w-[40%] object-contain" />)}
              {!logos[0] && !logos[1] && <span className="text-[13px] text-faint">Votre logo apparaîtra ici</span>}
            </div>
            <div className="mt-3 border-b border-[#14264f] pb-1.5 text-center font-serif text-[15px] font-bold tracking-[0.12em] text-[#14264f]">BAIL À LOYER</div>
            <div className="mt-2.5 space-y-1.5"><div className="h-1.5 rounded bg-mist" /><div className="h-1.5 w-4/5 rounded bg-mist" /></div>
          </div>
          <p className="mt-4 text-[13px] leading-relaxed text-muted">Format attendu : {LOGO_SPEC.label}. Si votre fichier ne convient pas, je vous dis pourquoi. Sans logo de la Chambre, le vôtre est centré seul.</p>
        </>
      )}

      {e === '3a' && (
        <>
          <Says mood="regarde">Ne remettez rien en forme : envoyez-moi vos fichiers comme ils sont.</Says>
          <H>Comment voulez-vous m’apporter votre portefeuille ?</H>
          <Sub>Choisissez une ou plusieurs façons. Vous pourrez en ajouter d’autres à tout moment.</Sub>
          <div className="mt-7 grid gap-2.5">
            {(
              [
                ['files', <FileSpreadsheet key="f" size={19} />, 'Mes fichiers Excel ou CSV', 'Vos tableaux tels quels, ou l’export de votre ancien logiciel. Un ou plusieurs fichiers.'],
                ['pdf', <FileText key="p" size={19} />, 'Mes baux en PDF', 'Déposez-les tous d’un coup : je lis chaque bail et je crée le bien, le propriétaire et le locataire.'],
                ['manual', <Plus key="m" size={19} />, 'Je crée mes biens à la main', 'Le plus simple pour quelques biens. Quatre informations par bien.'],
              ] as const
            ).map(([k, icon, title, detail]) => (
              <Choice key={k} on={i.ways.includes(k)} icon={icon} title={title} detail={detail} onClick={() => set({ ways: i.ways.includes(k) ? i.ways.filter((x) => x !== k) : [...i.ways, k] })} />
            ))}
          </div>
        </>
      )}

      {e === '3b' && (
        <>
          <Says mood={i.files ? 'content' : 'regarde'}>{i.files ? 'Bien reçu. 4 tableaux et 37 baux : j’ai de quoi travailler.' : i.ways.some((w) => w !== 'manual') ? 'Je suis prêt : envoyez-moi tout d’un coup.' : 'Très bien : on créera vos biens ensemble, un par un.'}</Says>
          <H>{i.ways.some((w) => w !== 'manual') || i.files ? 'Déposez tout ce que vous avez.' : 'Vos biens, un par un.'}</H>
          <Sub>{i.ways.some((w) => w !== 'manual') || i.files ? 'Dans le désordre, en plusieurs fois, peu importe : je reconnais chaque fichier.' : 'Quatre informations suffisent pour créer un bien. Vous pourrez aussi déposer des fichiers plus tard.'}</Sub>
          {(i.ways.some((w) => w !== 'manual') || i.files) && (
            <button onClick={() => set({ files: true })} className="mt-6 flex w-full items-center gap-4 rounded-2xl border-2 border-dashed border-brand/35 px-5 py-5 text-left hover:border-brand" data-testid="install-drop">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-frost text-brand"><Upload size={19} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold">{i.files ? 'Glissez d’autres fichiers ici' : 'Glissez vos fichiers ici'}</span>
                <span className="block text-[13px] text-muted">Excel, CSV ou PDF · plusieurs fichiers à la fois{i.files ? '' : ' · démo : un clic dépose les fichiers d’exemple'}</span>
              </span>
              <span className="rounded-xl border border-line px-3 py-1.5 text-[13px] font-semibold">Parcourir</span>
            </button>
          )}
          {i.files && (
            <>
              <div className="mt-5 text-[12px] font-bold tracking-[0.06em] text-faint uppercase">Reçu · 41 fichiers</div>
              <div className="mt-2 divide-y divide-line border-y border-line">
                {[
                  ['Liste propriétaires 2026.xlsx', `${counts.owners + 1} lignes`, 'Propriétaires'],
                  ['Lots par immeuble.xlsx', `${counts.lots} lignes`, 'Immeubles et biens'],
                  ['Baux en cours.xlsx', `${counts.leases} lignes`, 'Locataires et baux'],
                  ['Etat_impayes.xlsx', '14 lignes', 'Loyers en retard'],
                ].map(([f, l, w]) => (
                  <div key={f} className="flex items-center gap-3 py-2.5 text-[14.5px]">
                    <FileSpreadsheet size={18} className="shrink-0 text-ok" />
                    <span className="min-w-0 flex-1 truncate font-semibold">{f}</span>
                    <span className="num text-[13px] text-muted">{l}</span>
                    <span className="w-[150px] text-right text-[13px] text-body">{w}</span>
                  </div>
                ))}
                <div className="flex items-center gap-3 py-2.5 text-[14.5px]">
                  <FileText size={18} className="shrink-0 text-brand" />
                  <span className="min-w-0 flex-1 truncate font-semibold">37 baux en PDF</span>
                  <span className="w-[150px] text-right text-[13px] text-body">Baux signés</span>
                </div>
              </div>
              <button onClick={() => set({ files: false, read: false, answers: {} })} className="mt-3 text-[13.5px] font-semibold text-muted hover:text-ink">Tout retirer</button>
            </>
          )}
          {i.ways.includes('manual') && <p className="mt-5 text-[14px] leading-relaxed text-muted">Pour créer un bien à la main : « + Nouveau », puis « Bien », dès l’ouverture de LocMate. Je vous le rappellerai sur votre page d’accueil.</p>}
        </>
      )}

      {e === '4a' && (
        <>
          <Says mood="concentre">Je m’occupe d’organiser vos informations.</Says>
          <H>Je lis, je range, je recoupe.</H>
          <Sub>Rien n’entre dans votre espace sans que vous l’ayez vu.</Sub>
          <div className="mt-7 divide-y divide-line border-y border-line">
            <Work state={phase > 0 ? 'done' : 'run'} title="Lecture de vos 4 tableaux" detail={phase > 0 ? `${counts.owners} propriétaires, ${counts.buildings} immeubles, ${counts.lots} biens reconnus` : 'Liste propriétaires 2026.xlsx'} />
            <Work state={phase > 1 ? 'done' : phase === 1 ? 'run' : 'wait'} title="Lecture de vos 37 baux" detail={phase > 1 ? '37 baux lus' : phase === 1 ? 'Un bail après l’autre' : 'Chaque bail donne un bien, un propriétaire, un locataire'} />
            <Work state={phase > 2 ? 'done' : phase === 2 ? 'run' : 'wait'} title="Qui possède quoi, qui loue quoi" detail="Je relie les propriétaires, les biens, les locataires et les baux" />
            <Work state={phase === 3 ? 'run' : 'wait'} title="Doublons et informations manquantes" detail="Je vous poserai seulement les questions utiles" />
          </div>
          <div className="mt-6 grid grid-cols-4 gap-4">
            <Num v={phase > 0 ? counts.owners : 0} l="propriétaires" />
            <Num v={phase > 0 ? counts.buildings : 0} l="immeubles" />
            <Num v={phase > 0 ? counts.lots : 0} l="biens" />
            <Num v={phase > 1 ? counts.leases : phase === 1 ? Math.round(counts.leases * 0.6) : 0} l="baux" pending={phase < 2} />
          </div>
          <p className="mt-6 text-[14px] leading-relaxed text-muted">Vous pouvez fermer cette page : je continue, et je vous retrouve ici.</p>
        </>
      )}

      {e === '4b' && (
        <>
          <Says mood="content">J’ai tout lu. Voici ce que j’ai trouvé.</Says>
          <H>Votre portefeuille prend forme !</H>
          <div className="mt-6 grid grid-cols-5 gap-4 border-y border-line py-5">
            <Num v={counts.owners} l="propriétaires" />
            <Num v={counts.buildings} l="immeubles" />
            <Num v={counts.lots} l="biens" />
            <Num v={counts.leases} l="baux en cours" />
            <Num v={counts.tenants} l="locataires" />
          </div>
          <div className="mt-6 text-[16px] font-bold">{qLeft ? `Il me reste ${qLeft} question${qLeft > 1 ? 's' : ''} pour vous` : 'Vous avez répondu à toutes mes questions'}</div>
          <div className="mt-2 divide-y divide-line border-y border-line text-[14.5px]">
            <Ask n={2} ok={!!i.answers[0] && !!i.answers[1]} title="Deux colonnes dont je ne suis pas sûr" detail="« RIB » et « Hono. % » dans votre fichier des propriétaires" />
            <Ask n={2} ok={!!i.answers[2] && !!i.answers[3]} title="Deux doublons probables" detail="Un propriétaire saisi deux fois, un locataire présent dans deux fichiers" />
            <Ask n={1} ok={!!i.answers[4]} title="Un bail sans bien" detail="Un bail en PDF ne correspond à aucun bien de vos tableaux" />
          </div>
          {toComplete.length > 0 && (
            <div className="mt-4 flex items-start gap-3 text-[14px] leading-relaxed text-muted">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-warn" />
              <span><b className="font-semibold text-ink">{toComplete.length} biens ont une information manquante.</b> Rien d’urgent : vous les compléterez à l’étape suivante, ou plus tard depuis vos biens.</span>
            </div>
          )}
        </>
      )}

      {qi >= 0 && (
        <>
          <Over>Question {qi + 1} sur {QUESTION_COUNT} <span className="ml-2 inline-flex gap-1 align-middle">{QS.map((_, x) => <span key={x} className={cn('h-1.5 w-5 rounded-full', x <= qi ? 'bg-ink' : 'bg-white/70')} />)}</span></Over>
          <Says mood="regarde">Une réponse, et je range la suite tout seul.</Says>
          <H>{QS[qi].title}</H>
          <Sub>{QS[qi].sub}</Sub>
          {QS[qi].list && (
            <div className="mt-5 divide-y divide-line rounded-2xl bg-mist px-4">
              {QS[qi].list!.map(([a, b]) => (
                <div key={a} className="flex items-center justify-between gap-4 py-2.5 text-[14px]"><span className="truncate text-body">{a}</span><span className="num font-semibold">{b}</span></div>
              ))}
            </div>
          )}
          {QS[qi].compare && (
            <div className="mt-6 grid grid-cols-[110px_1fr_1fr] gap-x-5 border-y border-line text-[14px]">
              {QS[qi].compare!.map(([k, a, b], r) => (
                <div key={k || 'h'} className={cn('col-span-3 grid grid-cols-subgrid items-center py-2.5', r > 0 && 'border-t border-line', r === 0 && 'text-[12px] font-bold tracking-[0.06em] text-faint uppercase')}>
                  <span className="text-muted">{k}</span>
                  <span className={cn('truncate', r > 0 && 'font-semibold')}>{a}</span>
                  <span className={cn('truncate', r > 0 && 'font-semibold', r > 0 && a !== b && 'text-warn')}>{b}</span>
                </div>
              ))}
            </div>
          )}
          {QS[qi].note && QS[qi].compare && <p className="mt-3 text-[13.5px] text-muted">{QS[qi].note}</p>}
          <div className="mt-6 grid gap-2.5">
            {QS[qi].opts.map((o) => <Radio key={o} on={i.answers[qi] === o} title={o} onClick={() => set({ answers: { ...i.answers, [qi]: o } })} />)}
          </div>
          {QS[qi].note && !QS[qi].compare && <p className="mt-4 text-[13.5px] text-muted">{QS[qi].note}</p>}
        </>
      )}

      {e === '5' && <Recap rows={rows} fixed={i.fixed} onFix={(id) => set({ fixed: [...i.fixed, id] })} counts={counts} />}

      {e === '6a' && (
        <>
          <SubStep k={1} />
          <Says mood="regarde">Une seule date à choisir : tout part de là.</Says>
          <H>À partir de quand LocMate tient-il vos comptes ?</H>
          <Sub>Choisissez une fin de mois, juste après vos reversements aux propriétaires. C’est votre date de bascule.</Sub>
          <div className="mt-7 grid gap-2.5">
            {ends.map((d) => <Radio key={d} on={i.bascule === d} title={`Le ${fmtDate(d, 'long')}`} detail={`${new Date(addMonths(d, 1) + 'T12:00:00').toLocaleDateString('fr-FR', { month: 'long' }).replace(/^./, (c) => c.toUpperCase())} sera votre premier mois dans LocMate`} onClick={() => set({ bascule: d })} />)}
          </div>
          <div className="mt-6"><Field label="IBAN de votre compte mandant" hint="Le compte dédié aux fonds de vos propriétaires. LocMate n’y accède pas : il lit les relevés que vous importez."><Input value={i.iban} onChange={(ev) => set({ iban: ev.target.value })} placeholder="MC58 …" /></Field></div>
        </>
      )}

      {e === '6b' && (
        <>
          <SubStep k={2} />
          <Says mood="content">Ce sont vos réglages de départ : rien n’est figé.</Says>
          <H>Vos habitudes de gestion.</H>
          <Sub>Je les applique par défaut. Vous pourrez les changer bien par bien, mandat par mandat, et votre calendrier dans les paramètres.</Sub>
          <div className="mt-7 grid gap-5 md:grid-cols-2">
            <Field label="Honoraires de gestion" hint="% des loyers encaissés"><Input value={i.rate} onChange={(ev) => set({ rate: ev.target.value })} suffix="%" /></Field>
            <Field label="Les loyers sont dus"><Select value={i.day} onChange={(ev) => set({ day: ev.target.value })}><option value="1">Le 1er du mois</option><option value="5">Le 5 du mois</option><option value="10">Le 10 du mois</option></Select></Field>
            <Field label="Relevé envoyé aux propriétaires"><Select value={i.rhythm} onChange={(ev) => set({ rhythm: ev.target.value })}><option value="mensuel">Chaque mois</option><option value="trimestriel">Chaque trimestre</option></Select></Field>
            <Field label="Avis d’échéance préparés" hint="Avant le début de la période"><Input value={i.avis} onChange={(ev) => set({ avis: ev.target.value })} suffix="jours" /></Field>
          </div>
          <div className="mt-8 text-[15px] font-bold">Votre calendrier du mois</div>
          <p className="mt-1 mb-4 text-[13.5px] text-muted">Je vous préviens le jour venu, puis tant que ce n’est pas fait.</p>
          <CalendarFields value={i.cal} onChange={(p) => (set({ cal: { ...i.cal, ...p } }), s.setMonthCalendar(p))} />
        </>
      )}

      {e === '6c' && (
        <>
          <SubStep k={3} />
          <Says mood={i.soldes === 'ok' ? 'content' : i.soldes === 'gap' ? 'surpris' : 'regarde'}>{i.soldes === 'ok' ? 'Vos soldes et votre relevé tombent juste, à l’euro près.' : i.soldes === 'gap' ? `Il manque ${eur(GAP)}. J’ai trouvé pourquoi.` : 'Envoyez-moi vos soldes et votre relevé : je vérifie que tout tombe juste.'}</Says>
          <H>Fixons votre point de départ.</H>
          <Sub>Je ne reprends pas votre historique : seulement ce qui est dû, détenu ou à payer au {fmtDate(bascule, 'long')}.</Sub>
          {i.soldes === 'none' ? (
            <button onClick={() => set({ soldes: 'gap' })} className="mt-6 flex w-full items-center gap-4 rounded-2xl border-2 border-dashed border-brand/35 px-5 py-5 text-left hover:border-brand" data-testid="install-soldes">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-frost text-brand"><Upload size={19} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold">Déposez vos soldes et le relevé de votre compte mandant</span>
                <span className="block text-[13px] text-muted">Soldes des propriétaires, dépôts de garantie, factures à payer, relevé bancaire · démo : un clic dépose les fichiers d’exemple</span>
              </span>
            </button>
          ) : (
            <>
              <div className="mt-6 divide-y divide-line border-y border-line text-[14.5px]">
                {soldLines.map((l) => (
                  <div key={l.k} className="flex items-baseline justify-between gap-4 py-2.5"><span>{l.k}<span className="ml-2 text-[12.5px] text-faint">{l.sub}</span></span><span className="num font-semibold">{eur(l.v, true)}</span></div>
                ))}
                <div className="flex items-baseline justify-between gap-4 py-2.5 font-bold"><span>Total de ce que vous détenez</span><span className="num">{eur(soldTotal, true)}</span></div>
                <div className="flex items-baseline justify-between gap-4 py-2.5"><span>Relevé de votre compte mandant</span><span className="num font-semibold">{eur(bal.bank, true)}</span></div>
                <div className={cn('flex items-baseline justify-between gap-4 py-2.5 font-bold', i.soldes === 'ok' ? 'text-ok' : 'text-crit')}><span>Écart</span><span className="num">{eur(Math.round((bal.bank - soldTotal) * 100) / 100, true)}</span></div>
              </div>
              {i.soldes === 'gap' ? (
                <div className="mt-4 rounded-2xl border border-warn/40 px-5 py-4">
                  <div className="text-[14.5px] font-semibold">C’est exactement le montant d’un dépôt de garantie.</div>
                  <div className="mt-0.5 text-[13.5px] text-muted">Le bail est dans vos fichiers, mais son dépôt n’est pas dans votre fichier des dépôts.</div>
                  <button onClick={() => set({ soldes: 'ok' })} className="mt-3 h-9 rounded-xl bg-navy px-3.5 text-[13px] font-semibold text-white" data-testid="install-gap-fix">Ajouter ce dépôt de {eur(GAP)}</button>
                </div>
              ) : (
                <p className="mt-4 text-[13.5px] leading-relaxed text-muted">Les loyers en retard sont repris à part, pour vos relances : ils ne sont pas sur le compte, donc pas dans ce total.</p>
              )}
            </>
          )}
          <div className="mt-4 flex items-start gap-3 rounded-2xl bg-mist px-4 py-3 text-[13.5px] leading-relaxed text-body">
            <Lock size={15} className="mt-0.5 shrink-0 text-muted" />
            <span>Tant que vos soldes de départ ne sont pas validés, les reversements restent fermés. Tout le reste de LocMate est ouvert.</span>
          </div>
        </>
      )}

      {e === '7' && (
        <>
          <Mate width={210} mood="clin" />
          <h1 className="mt-8 !block !text-[76px] !leading-[0.98]">Bienvenue chez vous !</h1>
          <p className="!mt-5 max-w-[620px] !text-[20px]">{agencyName} est installée. Votre portefeuille vous attend sur la carte.</p>
          <div className="mt-9 w-full max-w-[580px] divide-y divide-line rounded-[22px] bg-white px-6 py-1.5 text-left text-[15px] shadow-[0_30px_70px_-30px_rgba(10,20,48,0.45)]">
            <Done label="Votre agence" detail={i.agency.legal || agencyName} />
            <Done label="Votre portefeuille" detail={i.files ? `${counts.lots} biens, ${counts.owners} propriétaires, ${counts.leases} baux` : 'À créer depuis « + Nouveau »'} later={!i.files} />
            <Done label="Vos finances" detail={i.soldesOk ? `Soldes de départ validés au ${fmtDate(bascule, 'long')}` : 'Soldes de départ à valider : les reversements restent fermés'} later={!i.soldesOk} />
            {(qLeft > 0 || (i.files && toComplete.length > 0)) && <Done label="Pour plus tard" detail={[qLeft > 0 && `${qLeft} question${qLeft > 1 ? 's' : ''}`, i.files && toComplete.length > 0 && `${toComplete.length} biens à compléter`].filter(Boolean).join(' · ')} later />}
          </div>
          <p className="mt-6 max-w-[560px] text-[14.5px] leading-relaxed font-medium text-ink/80">Ce qui reste à faire vous attend sur votre page d’accueil. Rien ne presse. Pour cette démonstration, l’espace s’ouvre avec un portefeuille fictif.</p>
        </>
      )}
    </Frame>
  )

}

// ── Récapitulatif du portefeuille ────────────────────────────────
type Row = { id: string; bien: string; quartier: string; owner: string; tenant: string; rent: number; miss: string }
function Recap({ rows, fixed, onFix, counts }: { rows: Row[]; fixed: string[]; onFix: (id: string) => void; counts: { owners: number; lots: number; leases: number; tenants: number } }) {
  const s = useStore()
  const [tab, setTab] = useState<'biens' | 'owners' | 'tenants' | 'leases'>('biens')
  const [only, setOnly] = useState(false)
  const [q, setQ] = useState('')
  const [more, setMore] = useState(9)
  const [openId, setOpenId] = useState<string | null>(null)
  const left = rows.filter((r) => r.miss && !fixed.includes(r.id))
  const match = (...v: string[]) => !q.trim() || v.some((x) => x.toLowerCase().includes(q.trim().toLowerCase()))
  const place = (lotId?: string | null) => rows.find((r) => r.id === lotId)?.bien ?? '—'
  const biens = rows.filter((r) => (!only || (r.miss && !fixed.includes(r.id))) && match(r.bien, r.owner, r.tenant))
  const simple: [string, string, string][] =
    tab === 'owners'
      ? s.owners.filter((o) => match(o.name)).map((o) => [o.name, o.email, `${s.lots.filter((l) => l.ownerId === o.id).length} bien(s)`])
      : tab === 'tenants'
        ? s.tenants.filter((t) => t.lotId && match(`${t.firstName} ${t.lastName}`)).map((t) => [`${t.firstName} ${t.lastName}`, place(t.lotId), ''])
        : s.leases.filter((l) => (l.status === 'actif' || l.status === 'preavis') && match(l.ref, place(l.lotId))).map((l) => [l.ref, place(l.lotId), `${eur(l.rent)} · fin le ${fmtDate(l.end)}`])
  const total = tab === 'biens' ? biens.length : simple.length
  const cols = 'grid-cols-[minmax(0,1.5fr)_minmax(0,1.3fr)_minmax(0,1.2fr)_110px_190px]'
  return (
    <>
      <Says mood="content">Tout est rangé. Vérifiez, corrigez ce que vous voulez, puis validez.</Says>
      <H>Voici votre portefeuille.</H>
      <div className="mt-6 flex flex-wrap items-center gap-x-7 gap-y-3 border-b border-line">
        {(
          [
            ['biens', 'Biens', counts.lots],
            ['owners', 'Propriétaires', counts.owners],
            ['tenants', 'Locataires', counts.tenants],
            ['leases', 'Baux', counts.leases],
          ] as const
        ).map(([k, l, v]) => (
          <button key={k} onClick={() => (setTab(k), setMore(9))} className={cn('-mb-px flex items-baseline gap-2 border-b-2 pb-3 text-[15px] font-semibold', tab === k ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink')}>
            {l} <span className="num text-[13px] font-medium text-faint">{v}</span>
          </button>
        ))}
        <span className="ml-auto flex items-center gap-2 pb-3">
          {tab === 'biens' && left.length > 0 && <button onClick={() => setOnly(!only)} className={cn('h-8 rounded-full px-3 text-[13px] font-semibold', only ? 'bg-navy text-white' : 'bg-warn-bg text-warn')} data-testid="install-tocomplete">À compléter · {left.length}</button>}
          <input value={q} onChange={(ev) => setQ(ev.target.value)} placeholder="Rechercher un bien, un nom…" className="h-8 w-[220px] rounded-full border border-line px-3 text-[13px] outline-none placeholder:text-faint focus:border-brand" />
        </span>
      </div>
      {tab === 'biens' ? (
        <>
          <div className={cn('grid gap-x-5 border-b border-line py-2.5 text-[12px] font-bold tracking-[0.06em] text-faint uppercase', cols)}>
            <span>Bien</span><span>Propriétaire</span><span>Locataire</span><span className="text-right">Loyer</span><span>État</span>
          </div>
          {biens.slice(0, more).map((r) => {
            const miss = r.miss && !fixed.includes(r.id)
            return (
              <div key={r.id}>
                <div role={miss ? 'button' : undefined} onClick={() => miss && setOpenId(openId === r.id ? null : r.id)} className={cn('grid items-center gap-x-5 border-b border-[#f1f3f8] py-2.5 text-[14px]', cols, miss && 'cursor-pointer hover:bg-mist/60')}>
                  <span className="min-w-0"><span className="block truncate font-semibold">{r.bien}</span><span className="block truncate text-[12.5px] text-muted">{r.quartier}</span></span>
                  <span className="truncate">{r.owner}</span>
                  <span className={cn('truncate', r.tenant === 'Vacant' && 'text-muted')}>{r.tenant}</span>
                  <span className="num text-right font-semibold">{eur(r.rent)}</span>
                  <span>{miss ? <Status tone="warn">{r.miss}</Status> : <Status tone="ok">Complet</Status>}</span>
                </div>
                {openId === r.id && miss && (
                  <div className="my-2 flex items-end gap-4 rounded-2xl bg-frost px-5 py-4">
                    <Mate width={50} mood="regarde" className="mb-1" />
                    <div className="min-w-0 flex-1">
                      <div className="text-[14.5px] font-semibold">Je n’ai pas trouvé cette information dans vos fichiers : {r.miss.toLowerCase()}.</div>
                      <div className="mt-2 max-w-[340px]">
                        {r.miss.startsWith('Secteur') ? (
                          <Select defaultValue=""><option value="">Choisir le secteur</option><option>Secteur libre</option><option>Loi n° 1.235</option><option>Loi n° 887</option></Select>
                        ) : (
                          <Input placeholder={r.miss.startsWith('IBAN') ? 'MC58 …' : r.miss.startsWith('Dépôt') ? 'Montant du dépôt' : 'Date de fin du bail'} />
                        )}
                      </div>
                    </div>
                    <button onClick={() => setOpenId(null)} className="h-10 px-3 text-[14px] font-semibold text-muted">Plus tard</button>
                    <Button variant="dark" onClick={() => (onFix(r.id), setOpenId(null))}>Enregistrer</Button>
                  </div>
                )}
              </div>
            )
          })}
        </>
      ) : (
        simple.slice(0, more).map(([a, b, c]) => (
          <div key={a + b} className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1.3fr)_minmax(0,1fr)] items-center gap-x-5 border-b border-[#f1f3f8] py-2.5 text-[14px]">
            <span className="truncate font-semibold">{a}</span><span className="truncate text-body">{b}</span><span className="num truncate text-right text-muted">{c}</span>
          </div>
        ))
      )}
      <div className="flex items-center justify-between pt-3 text-[13.5px] text-muted">
        <span>{Math.min(more, total)} sur {total}{total > more && <> · <button onClick={() => setMore(more + 20)} className="font-semibold text-brand">Voir la suite</button></>}</span>
        <span>{left.length > 0 ? 'Un clic sur une ligne à compléter pour la corriger. Vous pourrez aussi le faire plus tard depuis Biens.' : 'Tout est complet.'}</span>
      </div>
    </>
  )
}

// ── Cadre : une étape à l'écran ──────────────────────────────────
type Slots = { mate: HTMLElement | null; title: HTMLElement | null; says: HTMLElement | null; over: HTMLElement | null; wide: boolean; stepKey: string; pulse: number }
const SlotsCtx = createContext<Slots>({ mate: null, title: null, says: null, over: null, wide: false, stepKey: '', pulse: 0 })
/**
 * Même mise en page que la connexion : le ciel à gauche (LocMate, la question, ce qu'il dit, l'avancement),
 * la saisie à droite. `full` : le ciel prend tout l'écran (bienvenue, retour, arrivée).
 */
function Frame({ stepKey, dir, flash, pulse, n, wide, full, children, foot, demo, onLater, saved = 'Enregistré' }: { stepKey: string; dir: 1 | -1; flash: boolean; pulse: number; n: number; wide?: boolean; full?: boolean; children: ReactNode; foot: ReactNode; demo: ReactNode; onLater?: () => void; saved?: string }) {
  const [mate, setMate] = useState<HTMLElement | null>(null)
  const [title, setTitle] = useState<HTMLElement | null>(null)
  const [says, setSays] = useState<HTMLElement | null>(null)
  const [over, setOver] = useState<HTMLElement | null>(null)
  // Pas de logo en haut : le nuage de LocMate suffit (choix du 2026-11-30)
  const logo = <span className="h-6" aria-hidden="true" />
  const laterBtn = onLater && (
    <span className="flex items-center gap-4">
      <span className={cn('hidden items-center gap-1.5 text-[13px] sm:flex', full ? 'font-semibold text-ink/75' : 'text-muted')}><Check size={14} strokeWidth={2.6} className={full ? '' : 'text-ok'} /> {saved}</span>
      <button onClick={onLater} className={cn('h-9 rounded-full px-4 text-[13.5px] font-semibold text-ink', full ? 'bg-white/85 hover:bg-white' : 'border border-line hover:bg-mist')} data-testid="install-later">Reprendre plus tard</button>
    </span>
  )
  if (full)
    return (
      <div className="luminous lp-login flex min-h-full flex-col px-6 py-10 lg:px-14" data-testid="installation">
        <div className="flex items-center justify-between">{logo}{laterBtn}</div>
        <div className="my-auto flex flex-col items-center py-8 text-center">
          <div key={stepKey} className="onb-in flex flex-col items-center">{children}</div>
          <div className="mt-8">{foot}</div>
        </div>
        {demo}
      </div>
    )
  return (
    <div className={cn('grid min-h-full grid-cols-1 bg-white', wide ? 'lg:grid-cols-[0.5fr_1.5fr]' : 'lg:grid-cols-[1fr_1.15fr]')} data-testid="installation">
      <div className={cn('luminous lp-login relative flex min-h-full flex-col justify-between gap-8 overflow-hidden p-7 max-lg:!min-h-0', wide ? 'lg:p-10' : 'lg:p-14')}>
        {logo}
        <div>
          <div ref={setOver} />
          <div ref={setMate} />
          <div ref={setTitle} />
          <div ref={setSays} />
        </div>
        <div>
          <div className="num text-[13px] font-semibold tracking-[0.04em] text-ink/75 uppercase">Étape {n} sur 7 · {STEP_NAMES[n - 1]}</div>
          <div className="mt-2.5 flex gap-1.5">{STEP_NAMES.map((x, k) => <span key={x} className={cn('h-1.5 flex-1 rounded-full transition-colors duration-500', k < n ? 'bg-ink' : 'bg-white/70')} />)}</div>
        </div>
      </div>
      <div className="flex min-h-full flex-col max-lg:min-h-0">
        <div className={cn('flex justify-end pt-8', wide ? 'px-8 lg:px-10' : 'px-7 lg:px-16')}>{laterBtn || <span className="h-9" />}</div>
        <div className={cn('my-auto w-full self-center py-8', wide ? 'px-8 lg:px-10' : 'max-w-[720px] px-7 lg:px-16')}>
          <SlotsCtx.Provider value={{ mate, title, says, over, wide: !!wide, stepKey, pulse }}>
            <div key={stepKey} data-dir={dir} className={cn('onb-step', flash && 'onb-filled')}>{children}</div>
          </SlotsCtx.Provider>
        </div>
        <div className={cn('flex items-center justify-between gap-4 border-t border-line py-4', wide ? 'px-8 lg:px-10' : 'px-7 lg:px-16')}>{foot}</div>
        <div className="pb-4">{demo}</div>
      </div>
    </div>
  )
}
const Back = ({ onClick }: { onClick: () => void }) => <button onClick={onClick} className="h-12 rounded-xl px-3.5 text-[15.5px] font-semibold text-ink underline decoration-[#b9c3d6] underline-offset-4 hover:bg-mist">Retour</button>
/** La question de l'étape : en grand, dans le ciel. */
function H({ children }: { children: ReactNode }) {
  const { title, wide, stepKey } = useContext(SlotsCtx)
  return title ? createPortal(<h1 key={stepKey} className={cn('onb-in mt-7 !block text-balance', wide ? '!text-[38px] !leading-[1.04]' : '!text-[52px] !leading-[1.02]')}>{children}</h1>, title) : null
}
const Sub = ({ children }: { children: ReactNode }) => <p className="text-[17px] leading-relaxed text-muted">{children}</p>
/** Ce que LocMate dit : le nuage en grand au-dessus de la question, sa phrase en dessous, sans bulle. */
function Says({ mood, children }: { mood: MateMood; children: ReactNode }) {
  const { mate, says, wide, stepKey, pulse } = useContext(SlotsCtx)
  return (
    <>
      {mate && createPortal(<span key={`${stepKey}-${pulse}`} className="onb-hop inline-block"><Mate width={wide ? 120 : 170} mood={mood} /></span>, mate)}
      {says && createPortal(<p key={stepKey} style={{ animationDelay: '0.08s' }} className={cn('onb-in max-w-[520px] font-medium text-ink/85', wide ? 'mt-4 text-[16px] leading-snug' : 'mt-5 text-[20px] leading-snug')}>{children}</p>, says)}
    </>
  )
}
/** Repère au-dessus du nuage (question 2 sur 5, sous-étape des finances). */
function Over({ children }: { children: ReactNode }) {
  const { over } = useContext(SlotsCtx)
  return over ? createPortal(<div className="num mb-5 text-[13px] font-bold tracking-[0.06em] text-ink/75 uppercase">{children}</div>, over) : null
}
const Read = ({ on, children }: { on: boolean; children: ReactNode }) => <span className="flex items-center gap-2">{children}{on && <span className="text-[11.5px] font-semibold text-electric">lu dans votre extrait</span>}</span>
const SubStep = ({ k }: { k: number }) => <Over>Vos finances · {k} sur 3</Over>

function Choice({ on, icon, title, detail, onClick }: { on?: boolean; icon: ReactNode; title: string; detail: string; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-pressed={!!on} className={cn('flex items-center gap-4 rounded-[14px] border-[1.5px] px-4 py-3.5 text-left transition active:scale-[0.985]', on ? 'border-brand bg-[#f2f6ff] shadow-[inset_0_0_0_1px_#1f6bff]' : 'border-[#d5dce8] bg-white hover:border-[#9fb0cb]')}>
      <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', on ? 'bg-brand text-white' : 'bg-frost text-brand')}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-semibold">{title}</span>
        <span className="block text-[13.5px] leading-snug text-muted">{detail}</span>
      </span>
      <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] border-[1.5px]', on ? 'border-brand bg-brand text-white' : 'border-[#b4bfd1]')}>{on && <Check size={14} strokeWidth={3.2} className="onb-pop" />}</span>
    </button>
  )
}
function Radio({ on, title, detail, onClick }: { on?: boolean; title: string; detail?: string; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-pressed={!!on} className={cn('flex min-h-[60px] items-center gap-4 rounded-[14px] border-[1.5px] px-[18px] py-2.5 text-left transition active:scale-[0.985]', on ? 'border-brand bg-[#f2f6ff] shadow-[inset_0_0_0_1px_#1f6bff]' : 'border-[#d5dce8] bg-white hover:border-[#9fb0cb]')}>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-semibold">{title}</span>
        {detail && <span className="block text-[13.5px] text-muted">{detail}</span>}
      </span>
      <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-[1.5px]', on ? 'border-brand bg-brand text-white' : 'border-[#b4bfd1]')}>{on && <Check size={14} strokeWidth={3.2} className="onb-pop" />}</span>
    </button>
  )
}
function Work({ state, title, detail }: { state: 'done' | 'run' | 'wait'; title: string; detail: string }) {
  return (
    <div className="flex items-center gap-4 py-3.5">
      <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-full', state === 'done' ? 'bg-ok text-white' : state === 'run' ? 'bg-frost text-brand' : 'bg-mist text-faint')}>{state === 'done' ? <Check size={14} strokeWidth={3} /> : state === 'run' ? <Spinner /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}</span>
      <span className="min-w-0 flex-1">
        <span className={cn('block text-[15.5px] font-semibold', state === 'wait' && 'text-muted')}>{title}</span>
        <span className="block truncate text-[13.5px] text-muted">{detail}</span>
      </span>
      <span className="text-[13px] font-semibold text-muted">{state === 'done' ? 'Terminé' : state === 'run' ? 'En cours' : 'Ensuite'}</span>
    </div>
  )
}
const Num = ({ v, l, pending }: { v: number; l: string; pending?: boolean }) => (
  <div>
    <div className={cn('text-[34px] leading-none font-bold tracking-[-0.03em]', pending && 'text-brand')}><Count value={v} format={(x) => String(Math.round(x))} /></div>
    <div className="mt-1.5 text-[13.5px] text-muted">{l}</div>
  </div>
)
const Ask = ({ n, ok, title, detail }: { n: number; ok: boolean; title: string; detail: string }) => (
  <div className="flex items-center gap-4 py-3">
    <span className={cn('num flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full px-1.5 text-[12px] font-bold text-white', ok ? 'bg-ok' : 'bg-navy')}>{ok ? <Check size={13} strokeWidth={3} /> : n}</span>
    <span className="min-w-0 flex-1"><span className="block font-semibold">{title}</span><span className="block truncate text-[13.5px] text-muted">{detail}</span></span>
  </div>
)
const Done = ({ label, detail, later, current }: { label: string; detail: string; later?: boolean; current?: boolean }) => (
  <div className="flex items-center gap-3.5 py-3">
    <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full', later ? 'bg-mist text-faint' : current ? 'bg-frost text-brand' : 'bg-ok text-white')}>{later || current ? <span className="h-1.5 w-1.5 rounded-full bg-current" /> : <Check size={13} strokeWidth={3} />}</span>
    <span className="w-[170px] shrink-0 font-semibold">{label}</span>
    <span className="min-w-0 flex-1 truncate text-muted">{detail}</span>
  </div>
)
