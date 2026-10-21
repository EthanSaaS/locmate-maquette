import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, Check, CreditCard, Landmark, Lock, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { INCLUDED_LOTS, PLANS, PLAN_ORDER, perLot, priceFor, type PlanId } from '../lib/access'
import { useStore } from '../store/store'
import { Button, Field, Input, Symbol, Wordmark, cn } from '../ui/kit'

type PlanKey = PlanId

const money = (n: number) => `${n.toLocaleString('fr-FR', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })} €`

/**
 * Souscription d'une nouvelle agence : offre (lots repris du simulateur) → agence → récapitulatif (aucun paiement réel)
 * → configuration propre à l'offre (Onboarding) → accès au produit.
 */
export default function Signup() {
  const setAuthView = useStore((s) => s.setAuthView)
  const startSignup = useStore((s) => s.startSignup)
  const [step, setStep] = useState(0)
  const offer = useStore((s) => s.offer)
  const setOffer = useStore((s) => s.setOffer)
  const plan: PlanKey = offer.plan
  const setPlan = (k: PlanKey) => setOffer({ plan: k })
  const lots = offer.lots
  const price = priceFor(plan, lots)
  const [first, setFirst] = useState('')
  const [last, setLast] = useState('')
  const [email, setEmail] = useState('')
  const [agency, setAgency] = useState('')
  const [pwd, setPwd] = useState('')
  const [cgu, setCgu] = useState(false)
  const [method, setMethod] = useState<'sepa' | 'carte'>('sepa')
  const [paying, setPaying] = useState(false)
  const p = PLANS[plan]
  const okAccount = first.trim() && last.trim() && /.+@.+\..+/.test(email) && agency.trim() && pwd.length >= 8 && cgu

  const demoFill = () => {
    setFirst('Sophie')
    setLast('Lambert')
    setEmail('sophie.lambert@riviera-gestion.mc')
    setAgency('Riviera Gestion')
    setPwd('••••••••••')
    setCgu(true)
  }

  return (
    <div className="luminous relative min-h-full px-5 py-10">
      <div className="mx-auto flex max-w-[1080px] items-center justify-between">
        <span className="flex items-center gap-2.5">
          <Symbol size={34} />
          <Wordmark className="text-[20px]" />
        </span>
        <button onClick={() => setAuthView('landing')} className="flex items-center gap-1.5 text-[14px] font-medium text-muted hover:text-ink">
          <ArrowLeft size={15} /> Retour aux offres
        </button>
        <button onClick={() => setAuthView('login')} className="hidden text-[14px] font-medium text-muted hover:text-ink md:block">
          Déjà client ? <b className="text-brand">Se connecter</b>
        </button>
      </div>

      <div className="mx-auto mt-10 grid max-w-[1080px] gap-8 lg:grid-cols-[1fr_380px]">
        <div className="card p-8 md:p-10">
          <Steps step={step} />
          <AnimatePresence mode="wait">
            <motion.div key={step} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.25 }}>
              {step === 0 && (
                <>
                  <h1 className="mt-8 text-[30px] font-bold tracking-[-0.03em]">Choisissez votre offre</h1>
                  <p className="mt-2 text-[15px] text-muted">Prix mensuels hors taxes pour votre portefeuille. Vos données restent les mêmes si vous changez d’offre.</p>
                  <div className="mt-5 flex flex-wrap items-center gap-4 rounded-2xl bg-mist px-5 py-4">
                    <label className="text-[13.5px] font-semibold" htmlFor="lots">Lots gérés</label>
                    <input id="lots" type="range" min={1} max={300} value={lots} onChange={(e) => setOffer({ lots: +e.target.value })} className="min-w-[160px] flex-1 accent-[#1f6bff]" />
                    <input type="number" min={1} max={300} value={lots} onChange={(e) => setOffer({ lots: Math.max(1, Math.min(300, +e.target.value || 1)) })} aria-label="Nombre de lots" className="num w-20 rounded-xl border border-line bg-white px-3 py-1.5 text-[15px] font-bold outline-none focus:border-brand" />
                    <span className="w-full text-[12px] text-muted">{INCLUDED_LOTS} lots inclus. Votre tarif s’adapte à la taille de votre portefeuille.</span>
                  </div>
                  <div className="mt-7 grid gap-3 lg:grid-cols-3">
                    {PLAN_ORDER.map((k) => {
                      const on = plan === k
                      return (
                        <button key={k} onClick={() => setPlan(k)} className={cn('relative rounded-[22px] border bg-white p-6 text-left transition', on ? 'border-brand shadow-[0_0_0_4px_rgba(31,107,255,0.12)]' : 'border-line hover:border-line-strong')}>
                          {k === 'automatiser' && <span className="absolute top-4 right-4 rounded-full bg-frost px-2.5 py-1 text-[11px] font-bold text-electric">Notre recommandation</span>}
                          <div className="text-[15px] font-semibold text-muted">{PLANS[k].label}</div>
                          <div className="mt-2 flex items-baseline gap-1">
                            <span className="num text-[30px] font-bold tracking-[-0.03em]">{money(priceFor(k, lots))}</span>
                            <span className="text-[13px] text-muted">HT / mois</span>
                          </div>
                          <div className="num text-[12px] text-muted">soit {perLot(k, lots).toFixed(2).replace('.', ',')} € par lot</div>
                          <div className="mt-1 min-h-[40px] text-[13px] leading-snug text-body">{PLANS[k].promise}</div>
                          <div className="mt-4 space-y-2">
                            {PLANS[k].highlights.map((f) => (
                              <div key={f} className="flex items-center gap-2 text-[13.5px]">
                                <Check size={14} strokeWidth={3} className="shrink-0 text-brand" /> {f}
                              </div>
                            ))}
                          </div>
                        </button>
                      )
                    })}
                  </div>
                  <Button variant="brand" size="lg" className="mt-6" iconRight={<ArrowRight size={17} />} onClick={() => setStep(1)}>
                    Continuer avec {p.label}
                  </Button>
                </>
              )}

              {step === 1 && (
                <>
                  <div className="mt-8 flex items-end justify-between gap-4">
                    <div>
                      <h1 className="text-[30px] font-bold tracking-[-0.03em]">Créez votre compte</h1>
                      <p className="mt-2 text-[15px] text-muted">Vous serez l’administrateur de l’agence et pourrez inviter votre équipe ensuite.</p>
                    </div>
                    <button onClick={demoFill} className="shrink-0 text-[13px] font-semibold text-brand">
                      Remplir (démo)
                    </button>
                  </div>
                  <div className="mt-7 grid gap-4 md:grid-cols-2">
                    <Field label="Prénom">
                      <Input value={first} onChange={(e) => setFirst(e.target.value)} />
                    </Field>
                    <Field label="Nom">
                      <Input value={last} onChange={(e) => setLast(e.target.value)} />
                    </Field>
                    <Field label="Adresse e-mail professionnelle" className="md:col-span-2">
                      <Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="prenom.nom@votre-agence.mc" />
                    </Field>
                    <Field label="Nom de l’agence">
                      <Input value={agency} onChange={(e) => setAgency(e.target.value)} placeholder="Ex. Riviera Gestion" />
                    </Field>
                    <Field label="Mot de passe" hint="8 caractères minimum">
                      <Input type="password" value={pwd} onChange={(e) => setPwd(e.target.value)} />
                    </Field>
                  </div>
                  <label className="mt-5 flex cursor-pointer items-start gap-3 text-[13.5px] text-body">
                    <input type="checkbox" checked={cgu} onChange={(e) => setCgu(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#1f6bff]" />
                    J’accepte les conditions générales et la politique de confidentialité (documents de démonstration).
                  </label>
                  <Nav onBack={() => setStep(0)} onNext={() => setStep(2)} disabled={!okAccount} />
                </>
              )}

              {step === 2 && (
                <>
                  <h1 className="mt-8 text-[30px] font-bold tracking-[-0.03em]">Récapitulatif de l’abonnement</h1>
                  <p className="mt-2 text-[15px] text-muted">
                    {p.label} · {lots} lots · <b className="text-ink">{money(price)} HT / mois</b>. Moyen de règlement indicatif : aucun paiement réel dans cette maquette.
                  </p>
                  <div className="mt-7 grid gap-3 md:grid-cols-2">
                    {(
                      [
                        ['sepa', 'Prélèvement SEPA', 'Recommandé pour les entreprises', <Landmark key="l" size={18} />],
                        ['carte', 'Carte bancaire', 'Visa, Mastercard', <CreditCard key="c" size={18} />],
                      ] as const
                    ).map(([k, t, d, icon]) => (
                      <button key={k} onClick={() => setMethod(k)} className={cn('flex items-center gap-3 rounded-2xl border bg-white p-4 text-left transition', method === k ? 'border-brand shadow-[0_0_0_4px_rgba(31,107,255,0.12)]' : 'border-line')}>
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-frost text-brand">{icon}</span>
                        <span>
                          <span className="block text-[14.5px] font-semibold">{t}</span>
                          <span className="block text-[12.5px] text-muted">{d}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                  <div className="mt-5 grid gap-4 md:grid-cols-2">
                    <Field label="Titulaire">
                      <Input value={agency ? `${agency} SARL` : ''} readOnly />
                    </Field>
                    <Field label={method === 'sepa' ? 'IBAN' : 'Numéro de carte'} hint="Donnée fictive de démonstration">
                      <Input value={method === 'sepa' ? 'MC00 0000 0000 0000 0000 DÉMO' : '0000 0000 0000 DÉMO'} readOnly />
                    </Field>
                  </div>
                  <div className="mt-5 flex items-center gap-2 text-[12.5px] text-muted">
                    <Lock size={13} /> Simulation : rien n’est débité ni enregistré.
                  </div>
                  <Nav
                    onBack={() => setStep(1)}
                    onNext={() => {
                      setPaying(true)
                      setTimeout(() => (setPaying(false), setStep(3)), 1200)
                    }}
                    label="Valider l’abonnement"
                    loading={paying}
                  />
                </>
              )}

              {step === 3 && (
                <div className="py-6 text-center">
                  <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }} className="btn-brand mx-auto mt-6 flex h-20 w-20 items-center justify-center rounded-full text-white">
                    <Check size={36} strokeWidth={2.5} />
                  </motion.div>
                  <h1 className="mt-7 text-[32px] font-bold tracking-[-0.03em]">Bienvenue chez LocMate, {first || 'Sophie'}.</h1>
                  <p className="mx-auto mt-3 max-w-md text-[15.5px] leading-relaxed text-muted">
                    Votre abonnement {p.label} pour {lots} lots est enregistré. Une confirmation est envoyée à {email || 'votre adresse'}. Prenons dix minutes pour configurer {agency || 'votre agence'}.
                  </p>
                  <Button variant="brand" size="lg" className="mt-8" iconRight={<ArrowRight size={17} />} onClick={() => startSignup({ name: agency || 'Riviera Gestion', legal: `${agency || 'Riviera Gestion'} SARL`, plan, lots }, { name: `${first || 'Sophie'} ${last || 'Lambert'}`, email: email || 'sophie.lambert@riviera-gestion.mc' })}>
                    Configurer mon espace
                  </Button>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        <aside className="h-fit rounded-[22px] bg-navy p-7 text-white">
          <div className="text-[13px] text-white/60">Votre formule</div>
          <div className="mt-1 text-[24px] font-bold">{p.label}</div>
          <div className="num mt-1 text-[15px] text-white/80">
            {money(price)} HT / mois · {lots} lots
          </div>
          <div className="num text-[12.5px] text-white/55">soit {perLot(plan, lots).toFixed(2).replace('.', ',')} € par lot</div>
          <div className="mt-2 text-[13.5px] text-white/70">{p.promise}</div>
          <div className="mt-6 space-y-2.5">
            {p.highlights.map((f) => (
              <div key={f} className="flex items-center gap-2.5 text-[13.5px] text-white/85">
                <Check size={14} strokeWidth={3} className="shrink-0 text-[#9fd0ff]" /> {f}
              </div>
            ))}
          </div>
          <div className="mt-7 rounded-2xl bg-white/10 p-4 text-[13px] leading-relaxed text-white/75">
            <ShieldCheck size={16} className="mb-2 text-[#9fd0ff]" />
            Reprise de vos données accompagnée : un conseiller vous aide à importer biens, baux et soldes depuis votre logiciel actuel.
          </div>
        </aside>
      </div>
    </div>
  )
}

function Steps({ step }: { step: number }) {
  return (
    <div className="flex items-center gap-2">
      {['Offre', 'Agence', 'Récapitulatif', 'Configuration'].map((s, i) => (
        <div key={s} className="flex items-center gap-2">
          <span className={cn('flex h-7 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold', i < step ? 'bg-frost text-brand' : i === step ? 'bg-navy text-white' : 'bg-mist text-faint')}>
            {i < step && <Check size={12} strokeWidth={3} />}
            {s}
          </span>
          {i < 3 && <span className="h-px w-4 bg-line-strong" />}
        </div>
      ))}
    </div>
  )
}

function Nav({ onBack, onNext, disabled, label = 'Continuer', loading }: { onBack: () => void; onNext: () => void; disabled?: boolean; label?: string; loading?: boolean }) {
  return (
    <div className="mt-8 flex items-center gap-3">
      <Button variant="ghost" icon={<ArrowLeft size={16} />} onClick={onBack}>
        Retour
      </Button>
      <Button variant="brand" size="lg" disabled={disabled} loading={loading} iconRight={!loading && <ArrowRight size={17} />} onClick={onNext}>
        {label}
      </Button>
    </div>
  )
}
