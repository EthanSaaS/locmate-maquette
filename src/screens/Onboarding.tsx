import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, Building2, Check, FileScan, Image, Landmark, Plus, Settings2, Smartphone, Sparkles, Trash2, Upload, Users } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { ROLES, type Role } from '../data/team'
import { useMe, useStore } from '../store/store'
import { Button, Field, Input, Select, Spinner, Symbol, Wordmark, cn } from '../ui/kit'

/**
 * Accueil d'une agence qui vient de s'abonner : 5 étapes courtes, chacune passable,
 * pour que l'espace soit utilisable dès la fin.
 */
const STEPS = [
  { key: 'agence', label: 'Votre agence', icon: <Building2 size={16} /> },
  { key: 'banque', label: 'Compte mandant', icon: <Landmark size={16} /> },
  { key: 'equipe', label: 'Votre équipe', icon: <Users size={16} /> },
  { key: 'donnees', label: 'Vos données', icon: <Upload size={16} /> },
  { key: 'reglages', label: 'Vos réglages', icon: <Settings2 size={16} /> },
] as const

type Invite = { name: string; email: string; role: Role }

export default function Onboarding() {
  const me = useMe()
  const agency0 = useStore((s) => s.agency)
  const complete = useStore((s) => s.completeOnboarding)
  const toast = useStore((s) => s.toast)
  const [step, setStep] = useState(0)

  // 1 · Agence
  const [a, setA] = useState({ name: agency0.name, legal: agency0.legal, form: 'SARL', address: '', phone: '', email: '', carte: '', rci: '' })
  const [scan, setScan] = useState<'idle' | 'read' | 'done'>('idle')
  const [flash, setFlash] = useState<string[]>([])
  const [logo, setLogo] = useState(false)
  const runScan = () => {
    setScan('read')
    setTimeout(() => {
      const filled = { legal: `${a.name} SARL`, form: 'SARL', address: '7 boulevard des Moulins, 98000 Monaco', rci: 'RCI 21 S 08412 (démo)', carte: 'Carte professionnelle n° T 2021-047 (démo)' }
      setA((x) => ({ ...x, ...filled }))
      setFlash(Object.keys(filled))
      setScan('done')
      setTimeout(() => setFlash([]), 1600)
    }, 1500)
  }

  // 2 · Banque
  const [bank, setBank] = useState({ bank: 'Banque démo Monaco', mandant: '', fonctionnement: '', guarantee: '', insurer: '' })

  // 3 · Équipe
  const [invites, setInvites] = useState<Invite[]>([{ name: '', email: '', role: 'gestionnaire' }])

  // 4 · Données
  const [source, setSource] = useState<'lockimmo' | 'autre' | 'excel' | 'zero'>('lockimmo')
  const [files, setFiles] = useState<'idle' | 'read' | 'done'>('idle')
  const [help, setHelp] = useState(false)

  // 5 · Réglages
  const [rate, setRate] = useState('6')
  const [day, setDay] = useState('1')
  const [switchDate, setSwitchDate] = useState('2026-11-01')
  const [autoReminder, setAutoReminder] = useState(true)

  const next = () => setStep((s) => Math.min(STEPS.length, s + 1))
  const back = () => setStep((s) => Math.max(0, s - 1))
  const finish = () => {
    complete(
      { name: a.name, legal: a.legal || `${a.name} ${a.form}`, form: a.form, address: a.address || '98000 Monaco', phone: a.phone, email: a.email, carte: a.carte || 'Carte professionnelle (à compléter)', rci: a.rci, bank: bank.bank, mandantIban: bank.mandant || 'À compléter', guarantee: bank.guarantee || 'À compléter' },
      invites.filter((i) => i.name && i.email),
    )
    toast({ title: `${a.name} est prêt`, description: 'Votre espace est configuré · données de démonstration affichées' })
  }

  return (
    <div className="luminous min-h-full">
      <div className="mx-auto grid min-h-full max-w-[1180px] gap-10 px-5 py-10 lg:grid-cols-[280px_1fr]">
        {/* Rail des étapes */}
        <aside className="lg:sticky lg:top-10 lg:h-fit">
          <span className="flex items-center gap-2.5">
            <Symbol size={32} />
            <Wordmark className="text-[19px]" />
          </span>
          <div className="mt-8 text-[13px] text-muted">Bonjour {me.name.split(' ')[0]},</div>
          <div className="mt-1 text-[22px] leading-tight font-bold tracking-[-0.02em]">Configurons {a.name}.</div>
          <div className="mt-1 text-[13.5px] text-muted">Environ 10 minutes. Chaque étape peut être complétée plus tard.</div>
          <div className="mt-7 space-y-1">
            {STEPS.map((s, i) => (
              <button key={s.key} onClick={() => setStep(i)} className={cn('flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-[14px] font-semibold transition', i === step ? 'bg-white text-ink shadow-[var(--shadow-card)]' : i < step ? 'text-body hover:bg-white/60' : 'text-faint hover:bg-white/60')}>
                <span className={cn('flex h-8 w-8 items-center justify-center rounded-xl', i < step ? 'bg-brand text-white' : i === step ? 'bg-frost text-brand' : 'bg-white/70 text-faint')}>{i < step ? <Check size={15} strokeWidth={3} /> : s.icon}</span>
                {s.label}
              </button>
            ))}
          </div>
          <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-white">
            <motion.div className="h-full rounded-full bg-brand" animate={{ width: `${(step / STEPS.length) * 100}%` }} />
          </div>
        </aside>

        <main className="card min-h-[640px] p-8 md:p-10">
          <AnimatePresence mode="wait">
            <motion.div key={step} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25 }}>
              {step === 0 && (
                <StepHead n={1} title="Votre agence" sub="Ces informations figurent sur vos baux, quittances et relevés propriétaires.">
                  <button onClick={runScan} disabled={scan === 'read'} className={cn('flex w-full items-center gap-4 rounded-[20px] border-2 border-dashed p-5 text-left transition', scan === 'done' ? 'border-brand/40 bg-frost/50' : 'border-ice bg-mist hover:border-brand')}>
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-brand shadow-sm">{scan === 'read' ? <Spinner className="text-brand" /> : scan === 'done' ? <Check size={20} strokeWidth={3} /> : <FileScan size={20} />}</span>
                    <span>
                      <span className="block text-[15px] font-semibold">{scan === 'done' ? 'Informations extraites : vérifiez-les ci-dessous' : scan === 'read' ? 'Lecture du document…' : 'Gagnez du temps : déposez votre extrait RCI ou votre carte professionnelle'}</span>
                      <span className="block text-[13px] text-muted">LocMate lit la raison sociale, l’adresse et les numéros. Vous validez. Démo : extrait_rci.pdf</span>
                    </span>
                  </button>
                  <div className="mt-6 grid gap-4 md:grid-cols-2">
                    <F label="Nom commercial" flash={false}>
                      <Input value={a.name} onChange={(e) => setA({ ...a, name: e.target.value })} />
                    </F>
                    <F label="Raison sociale" flash={flash.includes('legal')}>
                      <Input value={a.legal} onChange={(e) => setA({ ...a, legal: e.target.value })} />
                    </F>
                    <F label="Forme juridique" flash={flash.includes('form')}>
                      <Select value={a.form} onChange={(e) => setA({ ...a, form: e.target.value })}>
                        {['SARL', 'SAM', 'SCS', 'SNC', 'Entreprise individuelle'].map((f) => (
                          <option key={f}>{f}</option>
                        ))}
                      </Select>
                    </F>
                    <F label="Adresse du siège" flash={flash.includes('address')}>
                      <Input value={a.address} onChange={(e) => setA({ ...a, address: e.target.value })} placeholder="Rue, numéro, 98000 Monaco" />
                    </F>
                    <F label="N° d’immatriculation (RCI)" flash={flash.includes('rci')}>
                      <Input value={a.rci} onChange={(e) => setA({ ...a, rci: e.target.value })} />
                    </F>
                    <F label="Carte professionnelle" flash={flash.includes('carte')}>
                      <Input value={a.carte} onChange={(e) => setA({ ...a, carte: e.target.value })} />
                    </F>
                    <F label="Téléphone" flash={false}>
                      <Input value={a.phone} onChange={(e) => setA({ ...a, phone: e.target.value })} placeholder="+377 …" />
                    </F>
                    <F label="E-mail de contact (vu par vos clients)" flash={false}>
                      <Input value={a.email} onChange={(e) => setA({ ...a, email: e.target.value })} placeholder="contact@votre-agence.mc" />
                    </F>
                  </div>
                  <div className="mt-5 flex items-center gap-4 rounded-2xl bg-mist p-4">
                    <span className={cn('flex h-14 w-14 items-center justify-center rounded-2xl text-[18px] font-bold', logo ? 'bg-navy text-white' : 'border-2 border-dashed border-line-strong text-faint')}>{logo ? a.name.slice(0, 2).toUpperCase() : <Image size={20} />}</span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[14px] font-semibold">Logo de l’agence</div>
                      <div className="text-[12.5px] text-muted">Affiché sur vos documents et dans les espaces propriétaire et locataire.</div>
                    </div>
                    <Button size="sm" onClick={() => setLogo(true)}>{logo ? 'Remplacer' : 'Ajouter'}</Button>
                  </div>
                </StepHead>
              )}

              {step === 1 && (
                <StepHead n={2} title="Compte mandant et garanties" sub="Les fonds de vos mandants restent sur votre compte bancaire. LocMate lit les relevés que vous importez pour rapprocher les loyers.">
                  <div className="grid gap-4 md:grid-cols-2">
                    <Field label="Banque du compte mandant">
                      <Select value={bank.bank} onChange={(e) => setBank({ ...bank, bank: e.target.value })}>
                        <option>Banque démo Monaco</option>
                        <option>Autre banque monégasque</option>
                        <option>Banque hors Monaco</option>
                      </Select>
                    </Field>
                    <Field label="IBAN du compte mandant" hint="Compte dédié aux fonds des propriétaires">
                      <Input value={bank.mandant} onChange={(e) => setBank({ ...bank, mandant: e.target.value })} placeholder="MC58 …" />
                    </Field>
                    <Field label="IBAN du compte de l’agence" hint="Pour vos honoraires (facultatif)">
                      <Input value={bank.fonctionnement} onChange={(e) => setBank({ ...bank, fonctionnement: e.target.value })} placeholder="MC58 …" />
                    </Field>
                    <Field label="Garantie financière" hint="Organisme et montant">
                      <Input value={bank.guarantee} onChange={(e) => setBank({ ...bank, guarantee: e.target.value })} placeholder="Ex. organisme, 110 000 €" />
                    </Field>
                    <Field label="Assurance responsabilité civile professionnelle" className="md:col-span-2">
                      <Input value={bank.insurer} onChange={(e) => setBank({ ...bank, insurer: e.target.value })} placeholder="Assureur et n° de contrat" />
                    </Field>
                  </div>
                  <div className="mt-6 rounded-2xl bg-frost/60 p-5 text-[13.5px] leading-relaxed text-body">
                    <b className="text-ink">Comment arrivent les loyers dans LocMate ?</b> Vous exportez le relevé depuis votre banque en ligne (CAMT.053, MT940 ou CSV) et le déposez dans LocMate, depuis l’ordinateur ou le téléphone. Les virements sont rapprochés avec les loyers attendus ; les cas douteux vous sont soumis. Une connexion directe aux banques monégasques sera étudiée avec elles plus tard.
                  </div>
                </StepHead>
              )}

              {step === 2 && (
                <StepHead n={3} title="Votre équipe" sub="Invitez vos collaborateurs. Chacun voit ce dont il a besoin : un gestionnaire n’a pas accès à l’argent, un comptable ne modifie pas les biens.">
                  <div className="space-y-3">
                    {invites.map((inv, i) => (
                      <div key={i} className="grid gap-2 rounded-2xl border border-line p-3 md:grid-cols-[1fr_1.3fr_210px_40px]">
                        <Input value={inv.name} onChange={(e) => setInvites(invites.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder="Nom et prénom" />
                        <Input value={inv.email} onChange={(e) => setInvites(invites.map((x, j) => (j === i ? { ...x, email: e.target.value } : x)))} placeholder="e-mail" />
                        <Select value={inv.role} onChange={(e) => setInvites(invites.map((x, j) => (j === i ? { ...x, role: e.target.value as Role } : x)))}>
                          {(Object.keys(ROLES) as Role[]).map((r) => (
                            <option key={r} value={r}>
                              {ROLES[r].label}
                            </option>
                          ))}
                        </Select>
                        <button onClick={() => setInvites(invites.filter((_, j) => j !== i))} className="flex h-12 items-center justify-center rounded-xl text-faint hover:bg-crit-bg hover:text-crit">
                          <Trash2 size={16} />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 flex gap-3">
                    <Button icon={<Plus size={16} />} onClick={() => setInvites([...invites, { name: '', email: '', role: 'gestionnaire' }])}>
                      Ajouter une personne
                    </Button>
                    <button onClick={() => setInvites([{ name: 'Julien Rossi', email: 'julien.rossi@riviera-gestion.mc', role: 'admin' }, { name: 'Clara Vial', email: 'clara.vial@riviera-gestion.mc', role: 'gestionnaire' }, { name: 'Nadia Ferri', email: 'nadia.ferri@riviera-gestion.mc', role: 'comptable' }])} className="text-[13px] font-semibold text-brand">
                      Remplir (démo)
                    </button>
                  </div>
                  <div className="mt-6 grid gap-3 md:grid-cols-3">
                    {(Object.keys(ROLES) as Role[]).map((r) => (
                      <div key={r} className="rounded-2xl bg-mist p-4">
                        <div className="text-[13.5px] font-bold">{ROLES[r].label}</div>
                        <div className="mt-1 text-[12.5px] leading-relaxed text-muted">{ROLES[r].description}</div>
                      </div>
                    ))}
                  </div>
                </StepHead>
              )}

              {step === 3 && (
                <StepHead n={4} title="Vos données actuelles" sub="Pour démarrer avec votre vrai portefeuille, exportez vos données depuis votre logiciel actuel. LocMate les lit et vous montre tout avant import.">
                  <div className="grid gap-2 md:grid-cols-4">
                    {(
                      [
                        ['lockimmo', 'LOCKimmo'],
                        ['autre', 'Autre logiciel'],
                        ['excel', 'Fichiers Excel'],
                        ['zero', 'Je pars de zéro'],
                      ] as const
                    ).map(([k, l]) => (
                      <button key={k} onClick={() => setSource(k)} className={cn('rounded-2xl border px-4 py-3 text-[14px] font-semibold transition', source === k ? 'border-brand bg-frost/50 text-electric' : 'border-line hover:border-line-strong')}>
                        {l}
                      </button>
                    ))}
                  </div>
                  {source !== 'zero' ? (
                    <>
                      <div className="mt-6 text-[14px] font-bold">À exporter {source === 'lockimmo' ? 'depuis LOCKimmo' : source === 'excel' ? 'dans vos fichiers' : 'depuis votre logiciel'}</div>
                      <div className="mt-3 divide-y divide-line rounded-2xl border border-line">
                        {[
                          ['Propriétaires et mandats', 'coordonnées, IBAN, taux d’honoraires'],
                          ['Immeubles et lots', 'adresse, étage, surface, type'],
                          ['Locataires et baux en cours', 'dates, loyer, charges, dépôt de garantie'],
                          ['Soldes au jour de bascule', 'propriétaires, locataires, dépôts détenus'],
                          ['Dernier relevé du compte mandant', 'pour contrôler les soldes'],
                        ].map(([t, d], i) => (
                          <div key={t} className="flex items-center gap-3 px-4 py-3">
                            <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold', files === 'done' ? 'bg-ok-bg text-ok' : 'bg-mist text-faint')}>{files === 'done' ? <Check size={12} strokeWidth={3} /> : i + 1}</span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-[14px] font-semibold">{t}</span>
                              <span className="block text-[12.5px] text-muted">{d}</span>
                            </span>
                            <span className="text-[12px] text-faint">CSV ou Excel</span>
                          </div>
                        ))}
                      </div>
                      <button onClick={() => (setFiles('read'), setTimeout(() => setFiles('done'), 1700))} className="mt-4 flex w-full items-center justify-center gap-3 rounded-[20px] border-2 border-dashed border-ice bg-mist py-6 text-[14.5px] font-semibold hover:border-brand">
                        {files === 'read' ? (
                          <>
                            <Spinner className="text-brand" /> Lecture des fichiers…
                          </>
                        ) : files === 'done' ? (
                          <span className="text-ok">22 propriétaires · 38 immeubles · 116 lots · 114 baux · soldes reçus</span>
                        ) : (
                          <>
                            <Upload size={18} className="text-brand" /> Déposer les fichiers exportés
                          </>
                        )}
                      </button>
                      {files === 'done' && <div className="mt-2 text-[12.5px] text-muted">Vous vérifierez le détail (correspondances, régimes des baux, écarts de soldes) dans l’assistant d’import, après l’accueil.</div>}
                    </>
                  ) : (
                    <div className="mt-6 rounded-2xl bg-mist p-5 text-[14px] text-body">Vous ajouterez vos biens un par un, ou à partir d’un bail existant. L’assistant d’import reste disponible à tout moment.</div>
                  )}
                  <label className="mt-5 flex cursor-pointer items-center gap-3 rounded-2xl border border-line p-4 text-[14px]">
                    <input type="checkbox" checked={help} onChange={(e) => setHelp(e.target.checked)} className="h-4 w-4 accent-[#1f6bff]" />
                    <span>
                      <b>Être accompagné par un conseiller LocMate</b>
                      <span className="block text-[12.5px] text-muted">Rendez-vous d’une heure pour préparer les exports et contrôler les soldes avec vous.</span>
                    </span>
                  </label>
                </StepHead>
              )}

              {step === 4 && (
                <StepHead n={5} title="Vos réglages de départ" sub="Des valeurs par défaut, modifiables mandat par mandat et bail par bail.">
                  <div className="grid gap-4 md:grid-cols-3">
                    <Field label="Honoraires de gestion par défaut" hint="% TTC des loyers encaissés">
                      <Input value={rate} onChange={(e) => setRate(e.target.value)} suffix="%" />
                    </Field>
                    <Field label="Jour d’exigibilité des loyers">
                      <Select value={day} onChange={(e) => setDay(e.target.value)}>
                        {['1', '5', '10'].map((d) => (
                          <option key={d} value={d}>
                            Le {d === '1' ? '1er' : d} du mois
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Date de bascule" hint="Premier mois géré dans LocMate">
                      <Input type="date" value={switchDate} onChange={(e) => setSwitchDate(e.target.value)} />
                    </Field>
                  </div>
                  <label className="mt-5 flex cursor-pointer items-center justify-between gap-4 rounded-2xl border border-line p-4">
                    <span>
                      <span className="block text-[14.5px] font-semibold">Rappel amiable automatique à J+5</span>
                      <span className="block text-[12.5px] text-muted">Envoyé dans l’espace locataire. Les relances suivantes attendent votre validation.</span>
                    </span>
                    <input type="checkbox" checked={autoReminder} onChange={(e) => setAutoReminder(e.target.checked)} className="h-5 w-5 accent-[#1f6bff]" />
                  </label>
                  <div className="mt-4 rounded-2xl bg-warn-bg/70 px-4 py-3 text-[12.5px] text-body">Délais et modèles de relance proposés à titre d’exemple, à valider au regard du droit monégasque.</div>
                </StepHead>
              )}

              {step === 5 && (
                <div className="py-4">
                  <div className="flex items-center gap-2 text-[13px] font-semibold text-brand">
                    <Sparkles size={15} /> Configuration terminée
                  </div>
                  <h2 className="mt-2 text-[32px] font-bold tracking-[-0.03em]">{a.name} est prêt.</h2>
                  <div className="mt-6 space-y-2">
                    {[
                      ['Agence', a.legal || a.name, !!a.legal],
                      ['Compte mandant', bank.mandant ? `${bank.bank} · ${bank.mandant}` : 'À compléter dans Paramètres', !!bank.mandant],
                      ['Équipe', `${invites.filter((i) => i.email).length} invitation${invites.filter((i) => i.email).length > 1 ? 's' : ''} envoyée${invites.filter((i) => i.email).length > 1 ? 's' : ''}`, invites.some((i) => i.email)],
                      ['Données', files === 'done' ? 'Fichiers reçus · à vérifier dans l’assistant d’import' : source === 'zero' ? 'Départ de zéro' : 'À importer', files === 'done' || source === 'zero'],
                      ['Réglages', `Honoraires ${rate} % · loyers le ${day === '1' ? '1er' : day} · bascule le ${new Date(switchDate).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }).replace(/^1 /, '1er ')}`, true],
                    ].map(([k, v, ok]) => (
                      <div key={k as string} className="flex items-center gap-3 rounded-2xl bg-mist px-4 py-3">
                        <span className={cn('flex h-6 w-6 items-center justify-center rounded-full', ok ? 'bg-brand text-white' : 'bg-warn-bg text-warn')}>{ok ? <Check size={13} strokeWidth={3} /> : '!'}</span>
                        <span className="w-36 text-[13.5px] font-semibold">{k}</span>
                        <span className="min-w-0 flex-1 truncate text-[13.5px] text-muted">{v}</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-6 flex items-center gap-4 rounded-2xl border border-line p-4">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-frost text-brand">
                      <Smartphone size={19} />
                    </span>
                    <span className="min-w-0 flex-1 text-[13.5px]">
                      <b>LocMate sur votre téléphone.</b> <span className="text-muted">Carte, messages, impayés, factures et relevés, partout.</span>
                    </span>
                  </div>
                  <p className="mt-6 text-[13px] text-muted">Pour cette démonstration, l’espace s’ouvre avec un portefeuille fictif de 116 lots.</p>
                  <Button variant="brand" size="lg" className="mt-4" iconRight={<ArrowRight size={17} />} onClick={finish}>
                    Ouvrir mon espace LocMate
                  </Button>
                </div>
              )}

              {step < 5 && (
                <div className="mt-10 flex items-center justify-between border-t border-line pt-6">
                  <Button variant="ghost" icon={<ArrowLeft size={16} />} onClick={back} disabled={step === 0}>
                    Retour
                  </Button>
                  <div className="flex items-center gap-3">
                    <button onClick={next} className="text-[14px] font-medium text-muted hover:text-ink">
                      Plus tard
                    </button>
                    <Button variant="brand" size="lg" iconRight={<ArrowRight size={17} />} onClick={next}>
                      {step === 4 ? 'Terminer' : 'Continuer'}
                    </Button>
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  )
}

function StepHead({ n, title, sub, children }: { n: number; title: string; sub: string; children: ReactNode }) {
  return (
    <div>
      <div className="text-[13px] font-semibold text-brand">Étape {n} sur 5</div>
      <h2 className="mt-1 text-[28px] font-bold tracking-[-0.03em]">{title}</h2>
      <p className="mt-2 max-w-[640px] text-[15px] leading-relaxed text-muted">{sub}</p>
      <div className="mt-7">{children}</div>
    </div>
  )
}

function F({ label, flash, children }: { label: string; flash: boolean; children: ReactNode }) {
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (flash) setOn(true)
    else setOn(false)
  }, [flash])
  return (
    <Field label={label} className={cn('rounded-2xl transition-shadow duration-500', on && 'shadow-[0_0_0_4px_rgba(31,107,255,0.18)]')}>
      {children}
    </Field>
  )
}
