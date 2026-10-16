import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Database, FileSpreadsheet, Scale, Sparkles, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { eur } from '../lib/format'
import { Button, Select, Spinner, Symbol, Wordmark, cn } from '../ui/kit'
import { useStore } from '../store/store'

const FILES = [
  ['export_proprietaires.csv', 'Propriétaires', 22],
  ['export_locataires.csv', 'Locataires', 93],
  ['immeubles_lots.xlsx', 'Immeubles et biens', 102],
  ['baux.csv', 'Baux et loyers', 93],
  ['soldes_ouverture.xlsx', 'Soldes d’ouverture', 116],
] as const

const ISSUES = [
  ['2 propriétaires en double', '« SCI Ondine » et « S.C.I. Ondine » ont le même IBAN', 'Fusionner'],
  ['1 IBAN incorrect', 'Propriétaire R. Montero · clé de contrôle invalide', 'Corriger'],
  ['1 bien sans propriétaire', 'Le Port Lumière · lot 8B', 'Attribuer'],
  ['3 baux sans date de fin', 'Calculée à partir de la date d’effet et de la durée', 'Accepter'],
  ['3 lots sans régime', 'Immeubles achevés avant 1947 · régime à confirmer lot par lot', 'Plus tard'],
]

export default function Import() {
  const nav = useNavigate()
  const toast = useStore((s) => s.toast)
  const [step, setStep] = useState(0)
  const [src, setSrc] = useState('lockimmo')
  const [up, setUp] = useState(0)
  const [map, setMap] = useState('')
  const [fixed, setFixed] = useState<number[]>([])
  const [bal, setBal] = useState(false)
  const [okCpa, setOkCpa] = useState(false)
  const [done, setDone] = useState(false)
  const [understood, setUnderstood] = useState(false)
  const buildings = useStore((st) => st.buildings)
  const lots = useStore((st) => st.lots)
  const leases = useStore((st) => st.leases)
  const owners = useStore((st) => st.owners)
  const quartierCounts = (() => {
    const m = new Map<string, number>()
    buildings.forEach((b) => m.set(b.quartier, (m.get(b.quartier) ?? 0) + 1))
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  })()

  useEffect(() => {
    if (step === 3 && !understood) setTimeout(() => setUnderstood(true), 2600)
    if (step === 1 && up === 0) FILES.forEach((_, i) => setTimeout(() => setUp((u) => Math.max(u, i + 1)), 450 + i * 420))
    if (step === 5 && !bal) setTimeout(() => setBal(true), 1500)
  }, [step])

  const valid = [true, up === FILES.length, !!map, understood, fixed.length === ISSUES.length, bal && okCpa]

  if (done)
    return (
      <div className="luminous flex min-h-full flex-col items-center justify-center px-5 text-center">
        <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }}>
          <Symbol size={150} />
        </motion.div>
        <h1 className="mt-6 text-[38px] font-bold tracking-[-0.03em]">Bienvenue sur LocMate.</h1>
        <p className="mt-3 max-w-md text-[16px] text-muted">{lots.length} biens dans {buildings.length} immeubles, {leases.length} baux et {owners.length} propriétaires repris sans ressaisie. Vous démarrez le 1er janvier 2027.</p>
        <Button variant="brand" size="lg" className="mt-10" iconRight={<ArrowRight size={17} />} onClick={() => nav('/')}>
          Voir mon portefeuille sur la carte
        </Button>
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
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <motion.span key={i} className={cn('h-1 rounded-full', i <= step ? 'bg-brand' : 'bg-ice')} animate={{ width: i === step ? 36 : 16 }} />
          ))}
        </div>
        <button onClick={() => nav(-1)} className="flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-white">
          <X size={19} />
        </button>
      </header>

      <div className="mx-auto w-full max-w-[600px] flex-1 px-6 pt-8 pb-16 md:pt-16">
        <AnimatePresence mode="wait">
          <motion.div key={step} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -14 }} transition={{ duration: 0.25 }}>
            {step === 0 && (
              <Q eyebrow="Reprise de vos données" title="D’où viennent vos données ?" sub="Pas de ressaisie : LocMate lit vos exports et reprend tout.">
                <div className="space-y-3">
                  {[
                    ['lockimmo', 'LOCKimmo', 'Exports standards reconnus automatiquement', <Database size={19} />],
                    ['excel', 'Excel ou CSV', 'Vos tableaux de suivi, quel que soit leur format', <FileSpreadsheet size={19} />],
                    ['autre', 'Autre logiciel', 'Tout export tabulaire : colonnes associées une fois, mémorisées ensuite', <Sparkles size={19} />],
                  ].map(([v, t, d, ic]) => (
                    <button key={v as string} onClick={() => setSrc(v as string)} className={cn('flex w-full items-center gap-4 rounded-[20px] border bg-white p-5 text-left transition', src === v ? 'border-brand shadow-[0_0_0_4px_rgba(31,107,255,0.12)]' : 'border-line hover:border-[#c3d6fb]')}>
                      <span className={cn('flex h-11 w-11 items-center justify-center rounded-2xl', src === v ? 'btn-brand text-white' : 'bg-frost text-brand')}>{ic}</span>
                      <span>
                        <span className="block text-[16px] font-bold">{t}</span>
                        <span className="block text-[13.5px] text-muted">{d}</span>
                      </span>
                    </button>
                  ))}
                </div>
                <p className="mt-5 text-[13.5px] text-muted">Démarrage au 1er janvier 2027 : seuls les soldes au 31 décembre sont repris, l’historique reste consultable dans votre ancien logiciel.</p>
              </Q>
            )}
            {step === 1 && (
              <Q eyebrow="Fichiers" title="Déposez vos exports." sub="Démo : cinq fichiers fictifs sont chargés pour vous.">
                <div className="space-y-2.5">
                  {FILES.map(([n, t, rows], i) => (
                    <motion.div key={n} initial={{ opacity: 0, y: 6 }} animate={{ opacity: up >= i ? 1 : 0.35, y: 0 }} className="flex items-center gap-4 rounded-[18px] border border-line bg-white px-5 py-4">
                      <FileSpreadsheet size={19} className={up > i ? 'text-brand' : 'text-faint'} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14.5px] font-semibold">{t}</span>
                        <span className="block truncate font-mono text-[12px] text-faint">
                          {n} · {rows} lignes
                        </span>
                      </span>
                      {up > i ? <CheckCircle2 size={19} className="text-brand" /> : <Spinner className="text-faint" />}
                    </motion.div>
                  ))}
                </div>
              </Q>
            )}
            {step === 2 && (
              <Q eyebrow="Correspondance" title="LocMate a presque tout reconnu." sub="27 colonnes sur 28 ont été associées automatiquement. Une seule question :">
                <div className="card p-6">
                  <div className="text-[13px] text-muted">La colonne</div>
                  <div className="mt-1 font-mono text-[17px] font-semibold">CODE_MDT</div>
                  <div className="mt-1 text-[13px] text-faint">Exemples : M-0101, M-0108, M-0115</div>
                  <div className="mt-5 mb-2 text-[13px] font-semibold text-body">correspond à</div>
                  <Select value={map} onChange={(e) => setMap(e.target.value)}>
                    <option value="">Choisir…</option>
                    <option value="mandat">Référence du mandat de gestion</option>
                    <option value="lot">Numéro de lot</option>
                    <option value="ignore">Ignorer cette colonne</option>
                  </Select>
                  {map === 'mandat' && <p className="mt-3 flex items-center gap-1.5 text-[13px] text-brand"><Sparkles size={14} /> Mémorisé pour vos prochains imports.</p>}
                </div>
              </Q>
            )}
            {step === 3 && (
              <Q eyebrow="Compréhension" title={understood ? 'Voici ce que LocMate a compris.' : 'LocMate lit votre portefeuille…'} sub="Vos données brutes deviennent un portefeuille structuré : immeubles, lots, mandats, baux.">
                <div className="space-y-2.5">
                  {[
                    [`${buildings.length} immeubles reconnus`, `${lots.length} lots regroupés par adresse : « 17 bd des Moulins » → Résidence Hélios, 6 lots`],
                    [`${quartierCounts.length} quartiers déduits des adresses`, quartierCounts.map(([q, n]) => `${q} ${n}`).join(' · ')],
                    [`${buildings.filter((b) => b.regime === 'protege').length} immeubles achevés avant 1947`, 'Régime proposé lot par lot (loi n° 1.235, loi n° 887 ou secteur libre), confirmé ensuite par le gestionnaire'],
                    [`${owners.length} propriétaires et leurs mandats`, 'Taux d’honoraires repris : de 5 % à 8 %, assiettes et frais compris'],
                    [`${leases.length} baux rattachés à leurs lots`, 'Loyers, charges, dépôts, échéances et dates de fin'],
                  ].map(([t, d], i) => (
                    <motion.div key={t} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 + i * 0.4 }} className="flex items-start gap-4 rounded-[18px] border border-line bg-white px-5 py-4">
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-frost text-brand">
                        <Check size={14} strokeWidth={3} />
                      </span>
                      <span>
                        <span className="block text-[15px] font-semibold">{t}</span>
                        <span className="block text-[13px] text-muted">{d}</span>
                      </span>
                    </motion.div>
                  ))}
                </div>
                {!understood && (
                  <div className="mt-5 flex items-center gap-2 text-[13.5px] text-muted">
                    <Spinner className="text-brand" /> Analyse en cours…
                  </div>
                )}
              </Q>
            )}
            {step === 4 && (
              <Q eyebrow="Vérification" title={fixed.length === ISSUES.length ? 'Tout est propre.' : `${ISSUES.length - fixed.length} points à vérifier.`} sub="LocMate a contrôlé chaque ligne. Voici ce qui mérite votre regard.">
                <div className="space-y-2.5">
                  {ISSUES.map(([t, d, a], i) => {
                    const ok = fixed.includes(i)
                    return (
                      <motion.div layout key={t} className={cn('flex items-center gap-4 rounded-[18px] border bg-white px-5 py-4 transition', ok ? 'border-ok/25' : 'border-line')}>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[14.5px] font-semibold">{t}</span>
                          <span className="block text-[13px] text-muted">{d}</span>
                        </span>
                        {ok ? (
                          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-ok-bg text-ok">
                            <Check size={16} strokeWidth={3} />
                          </span>
                        ) : (
                          <Button size="sm" onClick={() => setFixed([...fixed, i])}>
                            {a}
                          </Button>
                        )}
                      </motion.div>
                    )
                  })}
                </div>
                <div className="mt-5 rounded-[18px] bg-mist p-5">
                  <div className="grid grid-cols-3 gap-3 text-center">
                    {[
                      ['Lignes lues', '1 284'],
                      ['Importées', `${1284 - ISSUES.length + fixed.length}`],
                      ['À vérifier', `${ISSUES.length - fixed.length}`],
                    ].map(([k, v]) => (
                      <div key={k}>
                        <div className="num text-[20px] font-bold tracking-[-0.02em]">{v}</div>
                        <div className="text-[12px] text-muted">{k}</div>
                      </div>
                    ))}
                  </div>
                  <button onClick={() => toast({ title: 'Rapport d’import téléchargé', description: 'CSV · fichier, ligne, colonne, valeur lue, anomalie, action · simulation' })} className="mt-4 flex w-full items-center justify-center gap-1.5 text-[13px] font-semibold text-brand">
                    Télécharger le rapport d’erreurs (CSV)
                  </button>
                </div>
              </Q>
            )}
            {step === 5 && (
              <Q eyebrow="Soldes d’ouverture" title={bal ? 'Vos soldes sont équilibrés.' : 'Contrôle des soldes…'} sub="Trésorerie = comptes propriétaires + dépôts de garantie − impayés locataires.">
                <div className="card divide-y divide-line">
                  {[
                    ['Comptes propriétaires', 412380],
                    ['Dépôts de garantie', 878470],
                    ['Impayés locataires', -6200],
                    ['Trésorerie du compte mandant', 1284650],
                  ].map(([k, v], i) => (
                    <div key={k as string} className={cn('flex justify-between px-5 py-4 text-[14.5px]', i === 3 && 'font-bold')}>
                      <span>{k}</span>
                      <span className="num">{eur(v as number, true)}</span>
                    </div>
                  ))}
                </div>
                <div className={cn('mt-4 flex items-center gap-3 rounded-[18px] px-5 py-4 text-[14.5px] font-semibold transition-colors', bal ? 'bg-ok-bg text-ok' : 'bg-white text-muted')}>
                  {bal ? <Scale size={19} /> : <Spinner className="text-brand" />}
                  {bal ? 'Écart : 0,00 €' : 'Vérification en cours…'}
                </div>
                {bal && (
                  <label className="mt-6 flex cursor-pointer items-start gap-3 text-[14.5px] text-body">
                    <input type="checkbox" checked={okCpa} onChange={(e) => setOkCpa(e.target.checked)} className="mt-1 h-4 w-4 accent-[#1f6bff]" />
                    Ces soldes ont été validés par notre expert-comptable.
                  </label>
                )}
              </Q>
            )}
          </motion.div>
        </AnimatePresence>
        <div className="mt-10 flex items-center justify-between">
          <button onClick={() => (step === 0 ? nav(-1) : setStep(step - 1))} className="flex items-center gap-1.5 text-[14.5px] font-medium text-muted hover:text-ink">
            <ArrowLeft size={16} /> Retour
          </button>
          <Button variant={step === 5 ? 'brand' : 'dark'} size="lg" iconRight={<ArrowRight size={17} />} disabled={!valid[step]} onClick={() => (step === 5 ? setDone(true) : setStep(step + 1))}>
            {step === 5 ? 'Activer LocMate' : 'Continuer'}
          </Button>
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
