import { MVP } from '../lib/edition'
import { motion } from 'motion/react'
import { ArrowRight, Check, CreditCard, Minus, RotateCcw, UserPlus, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { PERM_LABELS, ROLES, type Perm, type Role } from '../data/team'
import { can, type FeatureKey, FEATURES, INCLUDED_LOTS, perLot, PLAN_ORDER, PLANS, priceFor, PRICING } from '../lib/access'
import { useMe, usePerm, useStore } from '../store/store'
import { Avatar, Button, Dialog, Field, Input, Mate, Pills, Select, Status, cn } from '../ui/kit'
import { RelanceSettings } from '../ui/RelanceSettings'
import { CalendarFields } from '../ui/CalendarFields'
import { useMonthCalendar, type CalState } from '../lib/monthCalendar'
import { fmtDate } from '../lib/format'
import { FREQUENCY_LABEL, statementCoverage, type StatementFrequency } from '../lib/statements'
import { DEFAULT_TEMPLATES, VARIABLES, ctxOf, ownerVars, render, tenantVars, type MessageTemplate, type TemplateId } from '../lib/templates'
import { Page, PageHead } from '../ui/Shell'
import { resetMvpDemo } from '../ui/Presenter'
import { REGIME_LABEL, USAGE_LABEL, VAT_RULES, VAT_SOURCE } from '../lib/vat'
import { SectorSettings } from '../ui/SectorSettings'
import { CHAMBER_PLACEHOLDER, DEMO_AGENCY_LOGO, LOGO_SPEC } from '../data/brand'
import { CIM_2025, DEFAULT_PARAMS, PARAM_LABELS, type ContractParams } from '../contracts/libre'

const TABS = [
  { value: 'agence', label: MVP ? 'Agence' : 'Agence et offre' },
  { value: 'calendrier', label: 'Calendrier du mois' },
  { value: 'equipe', label: 'Équipe' },
  { value: 'relances', label: 'Relances et automatisations' },
  { value: 'fiche', label: 'Fiche du bien' },
  { value: 'bail', label: 'Modèle de bail' },
  { value: 'donnees', label: 'Données' },
] as const
type Tab = (typeof TABS)[number]['value']

export default function Settings() {
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const automations = useStore((s) => s.automations)
  const toggle = useStore((s) => s.toggleAutomation)
  const reset = useStore((s) => s.resetDemo)
  const toast = useStore((s) => s.toast)
  const tab = (TABS.some((t) => t.value === params.get('section')) ? params.get('section') : 'agence') as Tab
  return (
    <Page>
      <PageHead title="Paramètres" subtitle="Votre agence, votre équipe, et ce que LocMate fait seul." />
      <div className="mb-8">
        <Pills value={tab} onChange={(v) => setParams({ section: v }, { replace: true })} items={TABS.map((t) => ({ value: t.value, label: t.label }))} />
      </div>

      {tab === 'agence' && (
        <>
          <AgencyCard />
          <BrandSettings />
          {!MVP && <PlanMatrix />}
          <Trials />
        </>
      )}
      {tab === 'calendrier' && <MonthCalendarCard />}
      {tab === 'equipe' && <Team />}
      {tab === 'relances' && (
        <>
          <p className="mb-4 max-w-[640px] text-[13px] text-muted">Toutes les relances au même endroit. « Automatique » : LocMate envoie seul. « À valider » : LocMate prépare et vous le propose dans « À faire aujourd’hui ». Les courriers à portée juridique sont toujours à valider.</p>
          <StatementFrequencyCard />
          <RelanceSettings />
          <TemplatesCard />
          <h2 className="mt-12 mb-4 text-[17px] font-bold">Automatisations</h2>
          <div className="card mb-12 divide-y divide-line">
            {automations.map((a) => (
              <div key={a.id} className="flex items-center gap-5 px-6 py-5">
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-semibold">{a.label}</div>
                  <div className="mt-0.5 text-[14px] text-muted">{a.description}</div>
                </div>
                <span className={cn('hidden shrink-0 text-[13px] font-semibold sm:block', a.mode === 'auto' ? 'text-faint' : 'text-brand')}>{a.mode === 'auto' ? 'Automatique' : 'Avec votre accord'}</span>
                <button onClick={() => toggle(a.id)} role="switch" aria-checked={a.enabled} className={cn('relative h-7 w-12 shrink-0 rounded-full transition-colors', a.enabled ? 'bg-brand' : 'bg-line-strong')}>
                  <motion.span className="absolute top-1 left-1 h-5 w-5 rounded-full bg-white shadow" animate={{ x: a.enabled ? 20 : 0 }} transition={{ type: 'spring', stiffness: 600, damping: 35 }} />
                </button>
              </div>
            ))}
          </div>
          <AutomationLog />
        </>
      )}
      {tab === 'fiche' && <SectorSettings />}
      {tab === 'bail' && (
        <>
          <BrandSettings />
          <LeaseTemplateSettings />
        </>
      )}
      {tab === 'donnees' && (
        <>
          {!MVP && (
          <button onClick={() => nav('/import')} className="luminous card-hover flex w-full items-center justify-between gap-4 rounded-[28px] border border-line p-7 text-left">
            <span>
              <span className="block text-[17px] font-bold tracking-[-0.01em]">Importer vos données depuis LOCKimmo</span>
              <span className="mt-1 block text-[15px] text-muted">Propriétaires, biens, baux et soldes en quelques minutes, sans ressaisie.</span>
            </span>
            <span className="btn-brand flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white">
              <ArrowRight size={18} />
            </span>
          </button>
          )}
          <h2 className={cn('mb-4 text-[17px] font-bold', !MVP && 'mt-12')}>Démonstration</h2>
          <div className="card flex flex-wrap items-center justify-between gap-4 p-6">
            <div className="text-[15px] text-muted">Remettre toutes les données fictives dans leur état de départ.</div>
            <Button icon={<RotateCcw size={16} />} onClick={() => (MVP ? resetMvpDemo() : reset(), toast({ title: 'Démo réinitialisée' }))}>
              Réinitialiser
            </Button>
          </div>
        </>
      )}
    </Page>
  )
}

/** Vérifie un logo importé contre le format LocMate, puis le renvoie en data URL. */
export async function readLogo(file: File): Promise<{ ok: true; src: string } | { ok: false; error: string }> {
  if (!(LOGO_SPEC.accept.split(',') as string[]).includes(file.type)) return { ok: false, error: 'Format refusé : PNG ou SVG uniquement.' }
  if (file.size > LOGO_SPEC.maxKo * 1024) return { ok: false, error: `Fichier trop lourd : ${LOGO_SPEC.maxKo / 1024} Mo maximum.` }
  const src = await new Promise<string>((r) => {
    const fr = new FileReader()
    fr.onload = () => r(String(fr.result))
    fr.readAsDataURL(file)
  })
  const img = new Image()
  img.src = src
  try {
    await img.decode()
  } catch {
    return { ok: false, error: 'Image illisible.' }
  }
  const w = img.naturalWidth
  const h = img.naturalHeight || 1
  if (file.type === 'image/png' && w < LOGO_SPEC.minWidth) return { ok: false, error: `Trop petit : ${LOGO_SPEC.minWidth} px de large minimum (reçu ${w} px).` }
  if (w / h < 1 || w / h > 4) return { ok: false, error: 'Format horizontal attendu (largeur 1 à 4 fois la hauteur).' }
  return { ok: true, src }
}

function BrandSettings() {
  const agency = useStore((s) => s.agency)
  const updateAgency = useStore((s) => s.updateAgency)
  const toast = useStore((s) => s.toast)
  const me = useMe()
  const admin = me.role === 'admin'
  const [error, setError] = useState<string | null>(null)
  const pick = (key: 'logo' | 'chamberLogo') => async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    const r = await readLogo(f)
    if (!r.ok) return setError(r.error)
    setError(null)
    updateAgency({ [key]: r.src })
    toast({ title: key === 'logo' ? 'Logo de l’agence mis à jour' : 'Logo de la Chambre ajouté', description: 'Repris sur les prochains documents' })
  }
  const both = !!agency.logo && !!agency.chamberLogo
  return (
    <section className="mb-8" data-testid="brand-settings">
      <h2 className="mb-1 text-[17px] font-bold">Logos des documents</h2>
      <p className="mb-4 text-[14px] text-muted">Le logo de l’agence figure en haut à gauche de tous les PDF, et au-dessus de « Bail à loyer » dans les baux. « Généré par LocMate », avec notre logo, apparaît en bas au centre.</p>
      <div className="card grid gap-5 p-6 md:grid-cols-[1fr_1fr_1.1fr]">
        {(
          [
            ['logo', 'Logo de l’agence', 'Obligatoire pour des documents à vos couleurs.'],
            ['chamberLogo', 'Logo de la Chambre Immobilière Monégasque', 'Facultatif, pour les agences membres : affiché sur les baux, à côté du vôtre.'],
          ] as const
        ).map(([key, label, hint]) => (
          <div key={key}>
            <div className="text-[14px] font-semibold">{label}</div>
            <div className="mb-2 text-[12.5px] text-muted">{hint}</div>
            <div className="flex h-24 items-center justify-center rounded-2xl border border-dashed border-line-strong bg-mist p-3">
              {agency[key] ? <img src={agency[key]} alt={label} className="max-h-full max-w-full object-contain" /> : <span className="text-[13px] text-faint">Aucun logo</span>}
            </div>
            {admin && (
              <div className="mt-2 flex flex-wrap gap-3 text-[13px] font-semibold">
                <label className="cursor-pointer text-brand">
                  {agency[key] ? 'Remplacer' : 'Importer'}
                  <input type="file" accept={LOGO_SPEC.accept} className="hidden" onChange={pick(key)} data-testid={`upload-${key}`} />
                </label>
                {key === 'chamberLogo' && !agency.chamberLogo && (
                  <button onClick={() => updateAgency({ chamberLogo: CHAMBER_PLACEHOLDER })} className="text-muted" data-testid="chamber-demo">
                    Essayer avec un logo de démo
                  </button>
                )}
                {key === 'logo' && agency.logo !== DEMO_AGENCY_LOGO && (
                  <button onClick={() => updateAgency({ logo: DEMO_AGENCY_LOGO })} className="text-muted">
                    Logo de démo
                  </button>
                )}
                {agency[key] && (
                  <button onClick={() => updateAgency({ [key]: undefined })} className="text-crit" data-testid={`remove-${key}`}>
                    Retirer
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
        <div>
          <div className="text-[14px] font-semibold">Emplacement sur les baux</div>
          <div className="mb-2 text-[12.5px] text-muted">{both ? 'Deux logos : alignés au centre, au-dessus du titre.' : 'Logo de l’agence seul : centré au-dessus du titre.'}</div>
          <div className="rounded-2xl border border-line bg-white p-3" data-testid="lease-logo-preview">
            <div className="flex items-center justify-center gap-5">
              {agency.logo && <img src={agency.logo} alt="" className="h-9 max-w-[45%] object-contain" />}
              {agency.chamberLogo && <img src={agency.chamberLogo} alt="" className="h-9 max-w-[45%] object-contain" />}
            </div>
            <div className="mt-2 border-b border-[#14264f] pb-1 text-center font-serif text-[13px] font-bold tracking-[0.12em] text-[#14264f]">BAIL À LOYER</div>
            <div className="mt-1.5 space-y-1">
              <div className="h-1.5 rounded bg-mist" />
              <div className="h-1.5 w-4/5 rounded bg-mist" />
            </div>
          </div>
        </div>
        <div className="text-[12.5px] text-faint md:col-span-3">Format attendu : {LOGO_SPEC.label}. Le logo de la Chambre est fourni par l’agence membre ; LocMate n’en distribue aucun.</div>
        {error && <div className="rounded-xl bg-crit-bg px-3 py-2 text-[13px] text-crit md:col-span-3" data-testid="logo-error">{error}</div>}
      </div>
    </section>
  )
}

function AgencyCard() {
  const a = useStore((s) => s.agency)
  const lots = useStore((s) => s.agency.lots ?? s.lots.length)
  const plan = PLANS[a.plan]
  return (
    <div className={cn('mb-8 grid items-start gap-5', !MVP && 'md:grid-cols-[1.4fr_1fr]')}>
      <div className="card p-5">
        <div className="text-[17px] font-bold">{a.name}</div>
        <dl className="mt-2 divide-y divide-[#eef1f6] text-[14px]">
          {[
            ['Raison sociale', `${a.legal}`],
            ['Adresse', a.address],
            ['Carte professionnelle', a.carte],
            ['Immatriculation', a.rci],
            ['Gérant (cité dans les baux)', a.manager ?? '—'],
            ['Compte mandant', `${a.bank} · ${a.mandantIban.slice(0, 4)} •••• ${a.mandantIban.replace(/\s/g, '').slice(-4)}`],
            ['Garantie financière', a.guarantee],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-2">
              <dt className="shrink-0 text-muted">{k}</dt>
              <dd className="truncate text-right font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      {!MVP && <div className="rounded-[28px] border border-white bg-[linear-gradient(120deg,#ffffff_0%,#f3f7ff_45%,#e3ecff_100%)] p-5 shadow-[0_20px_50px_-30px_rgba(10,79,224,0.35)]">
        <div className="text-[13px] font-semibold text-brand">Abonnement</div>
        <div className="mt-1 text-[22px] font-extrabold tracking-[-0.02em]">Offre {plan.label}</div>
        <div className="num mt-1 text-[14px] text-muted">
          {priceFor(a.plan, lots).toLocaleString('fr-FR')} € HT / mois · {lots} lots ({perLot(a.plan, lots).toFixed(2).replace('.', ',')} € par lot)
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/80">
          <div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, (INCLUDED_LOTS / Math.max(lots, 1)) * 100)}%` }} />
        </div>
        <div className="mt-2 text-[12px] text-[#6b7487]">Tarif : {PRICING[a.plan].base} € pour {INCLUDED_LOTS} lots, puis {PRICING[a.plan].extra.toFixed(2).replace('.', ',')} € par lot supplémentaire · facturation non gérée dans la maquette</div>
      </div>}
    </div>
  )
}

function Team() {
  const team = useStore((s) => s.team)
  const setRole = useStore((s) => s.setMemberRole)
  const remove = useStore((s) => s.removeMember)
  const toast = useStore((s) => s.toast)
  const me = useMe()
  const canManage = usePerm('equipe')
  const [invite, setInvite] = useState(false)
  const [params] = useSearchParams()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (params.get('section') === 'equipe') setTimeout(() => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 200)
  }, [params])
  return (
    <div ref={ref} className="mb-12 scroll-mt-28">
      <div className="mb-4 flex items-end justify-between gap-4">
        <div>
          <h2 className="text-[17px] font-bold">Équipe et accès</h2>
          <p className="mt-0.5 text-[14px] text-muted">Chaque compte voit ce dont il a besoin. Les associés voient tout.</p>
        </div>
        {canManage && (
          <Button variant="brand" icon={<UserPlus size={16} />} onClick={() => setInvite(true)}>
            Inviter
          </Button>
        )}
      </div>
      <div className="card divide-y divide-line">
        {team.map((m) => (
          <div key={m.id} className="flex items-center gap-4 px-5 py-4">
            <Avatar name={m.name} hue={m.hue} size={40} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-[15px] font-semibold">
                {m.name}
                {m.id === me.id && <span className="text-[12px] font-medium text-faint">vous</span>}
                {m.status === 'invite' && <Status tone="warn">Invitation envoyée</Status>}
              </div>
              <div className="truncate text-[13px] text-muted">{m.email}</div>
            </div>
            {canManage && m.id !== me.id ? (
              <>
                <Select value={m.role} onChange={(e) => (setRole(m.id, e.target.value as Role), toast({ title: 'Rôle modifié', description: `${m.name} · ${ROLES[e.target.value as Role].label}` }))} className="!h-10 !w-[210px] !text-[14px]">
                  {(Object.keys(ROLES) as Role[]).map((r) => (
                    <option key={r} value={r}>
                      {ROLES[r].label}
                    </option>
                  ))}
                </Select>
                <button onClick={() => (remove(m.id), toast({ title: 'Accès retiré', description: m.name }))} title="Retirer l’accès" className="flex h-9 w-9 items-center justify-center rounded-full text-faint hover:bg-crit-bg hover:text-crit">
                  <X size={16} />
                </button>
              </>
            ) : (
              <span className="text-[13px] font-semibold text-body">{ROLES[m.role].label}</span>
            )}
          </div>
        ))}
      </div>

      <div className="card mt-4 overflow-hidden">
        <div className="grid grid-cols-[1.6fr_repeat(3,1fr)] border-b border-line bg-mist/60 px-5 py-3 text-[13px] font-semibold text-muted">
          <span>Ce que chaque rôle voit</span>
          {(Object.keys(ROLES) as Role[]).map((r) => (
            <span key={r} className="text-center">
              {ROLES[r].short}
            </span>
          ))}
        </div>
        {(Object.keys(PERM_LABELS) as Perm[]).map((p) => (
          <div key={p} className="grid grid-cols-[1.6fr_repeat(3,1fr)] items-center border-b border-line px-5 py-3 text-[14px] last:border-0">
            <span>{PERM_LABELS[p]}</span>
            {(Object.keys(ROLES) as Role[]).map((r) => (
              <span key={r} className="flex justify-center">
                {ROLES[r].perms[p] ? <Check size={16} strokeWidth={3} className="text-brand" /> : p === 'gestion' && r === 'comptable' ? <span className="text-[12px] text-muted">Lecture</span> : <Minus size={16} className="text-line-strong" />}
              </span>
            ))}
          </div>
        ))}
      </div>
      <InviteDialog open={invite} onClose={() => setInvite(false)} />
    </div>
  )
}

function InviteDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const inviteMember = useStore((s) => s.inviteMember)
  const toast = useStore((s) => s.toast)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('gestionnaire')
  useEffect(() => {
    if (open) (setName(''), setEmail(''), setRole('gestionnaire'))
  }, [open])
  const ok = name.trim().length > 1 && /.+@.+\..+/.test(email)
  return (
    <Dialog open={open} onClose={onClose} width={500}>
      <h2 className="text-[22px] font-bold tracking-[-0.02em]">Inviter un membre</h2>
      <p className="mt-1.5 text-[14px] text-muted">Il reçoit un lien pour créer son mot de passe. Vous pourrez changer son rôle à tout moment.</p>
      <div className="mt-5 space-y-4">
        <Field label="Nom et prénom">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Sophie Martin" />
        </Field>
        <Field label="Adresse e-mail">
          <Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="sophie.martin@votre-agence.mc" />
        </Field>
        <div className="space-y-2">
          {(Object.keys(ROLES) as Role[]).map((r) => (
            <button key={r} onClick={() => setRole(r)} className={cn('w-full rounded-2xl border p-4 text-left transition', role === r ? 'border-brand shadow-[0_0_0_4px_rgba(31,107,255,0.12)]' : 'border-line hover:border-line-strong')}>
              <div className="text-[15px] font-semibold">{ROLES[r].label}</div>
              <div className="text-[13px] text-muted">{ROLES[r].description}</div>
            </button>
          ))}
        </div>
      </div>
      <Button variant="brand" className="mt-6 w-full" disabled={!ok} onClick={() => (inviteMember({ name: name.trim(), email: email.trim(), role }), toast({ title: 'Invitation envoyée', description: `${name} · ${ROLES[role].label} · simulation` }), onClose())}>
        Envoyer l’invitation
      </Button>
    </Dialog>
  )
}

function Trials() {
  const features = useStore((s) => s.features)
  const setFeature = useStore((s) => s.setFeature)
  const toast = useStore((s) => s.toast)
  const items: { k: 'tva' | 'immeuble'; t: string; d: string }[] = [
    { k: 'tva', t: 'TVA des locations', d: 'Régime proposé par bien, calcul sur les échéances, aperçu dans la fiche, vue globale et récapitulatif par propriétaire.' },
    { k: 'immeuble', t: 'Vue interactive de l’immeuble', d: 'Chaque immeuble en façade, étage par étage, avec ses logements et ses parties communes.' },
  ]
  return (
    <div className="mb-12">
      <h2 className="text-[17px] font-bold">Fonctions en essai</h2>
      <p className="mt-0.5 mb-4 text-[14px] text-muted">Activez ou masquez ces nouveautés pour toute l’agence. Aucune donnée n’est supprimée.</p>
      <div className="card divide-y divide-line">
        {items.map((i) => (
          <div key={i.k} className="flex items-center gap-5 px-6 py-5">
            <div className="min-w-0 flex-1">
              <div className="text-[15px] font-semibold">{i.t}</div>
              <div className="mt-0.5 text-[14px] text-muted">{i.d}</div>
            </div>
            <button onClick={() => (setFeature(i.k, !features[i.k]), toast({ title: `${i.t} ${features[i.k] ? 'masquée' : 'activée'}` }))} role="switch" aria-checked={features[i.k]} className={cn('relative h-7 w-12 shrink-0 rounded-full transition-colors', features[i.k] ? 'bg-brand' : 'bg-line-strong')}>
              <motion.span className="absolute top-1 left-1 h-5 w-5 rounded-full bg-white shadow" animate={{ x: features[i.k] ? 20 : 0 }} transition={{ type: 'spring', stiffness: 600, damping: 35 }} />
            </button>
          </div>
        ))}
      </div>
      {features.tva && (
        <div className="card mt-4 overflow-hidden">
          <div className="border-b border-line bg-mist/60 px-5 py-3 text-[13px] font-semibold text-muted">Règles TVA par défaut · proposées à la création d’un bien</div>
          {(Object.keys(VAT_RULES) as (keyof typeof VAT_RULES)[]).map((u) => (
            <div key={u} className="grid grid-cols-[180px_160px_1fr] items-center gap-3 border-b border-line px-5 py-3 text-[14px] last:border-0">
              <span className="font-semibold">{USAGE_LABEL[u]}</span>
              <span>{REGIME_LABEL[VAT_RULES[u].regime]}</span>
              <span className="text-[13px] text-muted">{VAT_RULES[u].note}</span>
            </div>
          ))}
          <div className="px-5 py-3 text-[12px] text-faint">{VAT_SOURCE}. Taux normal : 20 %.</div>
        </div>
      )}
    </div>
  )
}

function PlanMatrix() {
  const current = useStore((s) => s.agency.plan)
  return (
    <div className="mb-12">
      <h2 className="text-[17px] font-bold">Ce que comprend chaque offre</h2>
      <p className="mt-0.5 mb-4 text-[14px] text-muted">Les accès suivent ce tableau, combiné au rôle de chaque utilisateur. Changer d’offre ne supprime aucune donnée.</p>
      <div className="card overflow-hidden">
        <div className="grid grid-cols-[1.8fr_repeat(3,1fr)] border-b border-line bg-mist/60 px-5 py-3 text-[13px] font-semibold text-muted">
          <span>Fonctionnalité</span>
          {PLAN_ORDER.map((p) => (
            <span key={p} className={cn('text-center', p === current && 'text-brand')}>
              {PLANS[p].label} · dès {PRICING[p].base} €
            </span>
          ))}
        </div>
        {(Object.keys(FEATURES) as FeatureKey[]).filter((k) => FEATURES[k].plan !== 'hors_offre').map((k) => (
          <div key={k} className="grid grid-cols-[1.8fr_repeat(3,1fr)] items-center border-b border-line px-5 py-2.5 text-[14px] last:border-0">
            <span>{FEATURES[k].label}</span>
            {PLAN_ORDER.map((p) => (
              <span key={p} className={cn('flex justify-center', p === current && 'bg-frost/40')}>
                {can(p, 'admin', k) ? <Check size={15} strokeWidth={3} className="text-brand" /> : <Minus size={15} className="text-line-strong" />}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

function AutomationLog() {
  const log = useStore((s) => s.automationLog)
  const can = useStore((s) => s.agency.plan !== 'centraliser')
  if (!can) return null
  return (
    <div className="mb-2">
      <div className="mb-1 flex items-center gap-3"><Mate width={56} mood="clin" /><h2 className="text-[17px] font-bold">Ce que LocMate a fait pour vous</h2></div>
      <p className="mb-4 text-[14px] text-muted">Ce que LocMate a fait seul. Aucun e-mail ni SMS n’est envoyé tant qu’un service d’envoi n’est pas configuré : ces envois sont marqués « Simulation ».</p>
      <div className="card divide-y divide-line">
        {log.filter((e) => !MVP || !/incident/i.test(e.label)).slice(0, 6).map((e) => (
          <div key={e.id} className="flex items-center gap-4 px-6 py-3.5 text-[14px]">
            <span className="w-20 shrink-0 text-[13px] text-faint">{e.date.slice(8)}/{e.date.slice(5, 7)}</span>
            <span className="min-w-0 flex-1">{e.label}</span>
            <span className={cn('shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-semibold', e.channel === 'Dans LocMate' ? 'bg-frost text-electric' : 'bg-warn-bg text-warn')}>{e.channel}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Modèle de bail secteur libre : version du modèle et montants réglementaires, modifiables sans redéploiement. */
function LeaseTemplateSettings() {
  const params = useStore((s) => s.contractParams)
  const setParams = useStore((s) => s.setContractParams)
  const agency = useStore((s) => s.agency)
  const updateAgency = useStore((s) => s.updateAgency)
  const toast = useStore((s) => s.toast)
  const avisLead = useStore((s) => s.avisLeadDays)
  const setAvisLead = useStore((s) => s.setAvisLeadDays)
  const me = useMe()
  const admin = me.role === 'admin'
  const [open, setOpen] = useState(false)
  const keys = Object.keys(PARAM_LABELS) as (keyof ContractParams)[]
  return (
    <section data-testid="lease-template-settings">
      <h2 className="mb-1 text-[17px] font-bold">Modèle de bail · habitation, secteur libre</h2>
      <p className="mb-4 text-[14px] text-muted">
        {CIM_2025.name} · version {CIM_2025.version}. Le texte juridique ne se modifie pas ici ; seuls les montants et délais ci-dessous, repris tels quels dans les nouveaux baux.
      </p>
      <div className="card p-6">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Gérant de l’agence (cité dans les baux)">
            <Input value={agency.manager ?? ''} disabled={!admin} onChange={(e) => updateAgency({ manager: e.target.value })} placeholder="Ex. Mme Camille Rinaldi" />
          </Field>
          <Field label="N° RCI de l’agence">
            <Input value={agency.rci} disabled={!admin} onChange={(e) => updateAgency({ rci: e.target.value })} />
          </Field>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {keys.map((k) => {
            const meta = PARAM_LABELS[k]
            const v = params[k]
            return (
              <label key={k} className="flex items-center justify-between gap-3 rounded-2xl bg-mist px-4 py-3 text-[14px]">
                <span className="min-w-0">
                  <span className="block font-semibold">{meta.label}</span>
                  <span className="block text-[12px] text-muted">Clause {meta.clause}{meta.unit ? ` · ${meta.unit}` : ''}</span>
                </span>
                {typeof v === 'boolean' ? (
                  <input type="checkbox" checked={v} disabled={!admin} onChange={(e) => setParams({ [k]: e.target.checked })} className="accent-[#1f6bff]" aria-label={meta.label} />
                ) : typeof v === 'number' ? (
                  <input type="number" step="0.01" value={v} disabled={!admin} onChange={(e) => setParams({ [k]: +e.target.value })} className="h-9 w-24 rounded-xl border border-line-strong bg-white px-2 text-right text-[14px] outline-none" aria-label={meta.label} />
                ) : (
                  <input value={v} disabled={!admin} onChange={(e) => setParams({ [k]: e.target.value })} className="h-9 w-44 rounded-xl border border-line-strong bg-white px-2 text-[14px] outline-none" aria-label={meta.label} />
                )}
              </label>
            )
          })}
        </div>
        <label className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-mist px-4 py-3 text-[14px]">
          <span>
            <span className="block font-semibold">Avis d’échéance</span>
            <span className="block text-[12px] text-muted">Affichés dans « À faire aujourd’hui » ce nombre de jours avant chaque période</span>
          </span>
          <input type="number" min={1} max={60} value={avisLead} disabled={!admin} onChange={(e) => setAvisLead(+e.target.value)} className="h-9 w-24 rounded-xl border border-line-strong bg-white px-2 text-right text-[14px] outline-none" aria-label="Délai des avis d’échéance" />
        </label>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button size="sm" icon={<RotateCcw size={14} />} disabled={!admin} onClick={() => (setParams({ ...DEFAULT_PARAMS }), toast({ title: 'Valeurs du modèle rétablies' }))}>
            Rétablir les valeurs du modèle
          </Button>
          <button onClick={() => setOpen(!open)} className="text-[13px] font-semibold text-brand">
            {open ? 'Masquer' : 'Voir'} les corrections de forme appliquées au modèle
          </button>
          {!admin && <span className="text-[13px] text-faint">Modifiable par un administrateur.</span>}
        </div>
        {open && (
          <ul className="mt-3 list-disc space-y-1 pl-5 text-[13px] text-body">
            {CIM_2025.corrections.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        )}
        <p className="mt-4 text-[12px] text-faint">Montants et références à faire valider juridiquement (tarifs de la Chambre Immobilière Monégasque, clause pénale, plancher d’indexation, loi AMSF).</p>
      </div>
    </section>
  )
}

/** Fréquence des relevés bancaires : prévoit le prochain import et protège les relances (jamais avant le relevé couvrant la date). */
function StatementFrequencyCard() {
  const freq = useStore((s) => s.statementFrequency)
  const setFreq = useStore((s) => s.setStatementFrequency)
  const statements = useStore((s) => s.bankStatements)
  const cov = statementCoverage(statements, freq)
  return (
    <section className="card mb-8 p-6" data-testid="statement-frequency">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-[560px]">
          <h2 className="text-[17px] font-bold">Relevés bancaires</h2>
          <p className="mt-1 text-[13.5px] text-muted">À quelle fréquence importez-vous le relevé du compte mandant ? LocMate prévoit le prochain import et vous le rappelle s’il tarde. Une relance ne part jamais tant que le relevé couvrant sa date n’est pas importé.</p>
        </div>
        <div className="flex gap-1 rounded-full bg-mist p-1">
          {(Object.keys(FREQUENCY_LABEL) as StatementFrequency[]).map((f) => (
            <button key={f} onClick={() => setFreq(f)} className={cn('h-9 rounded-full px-3.5 text-[13px] font-semibold', freq === f ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink')} data-testid={`freq-${f}`}>
              {FREQUENCY_LABEL[f]}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2 text-[13px]">
        <span className="rounded-full bg-mist px-3 py-1.5">Relevés couverts jusqu’au <b>{cov.coveredUntil ? fmtDate(cov.coveredUntil) : '—'}</b></span>
        <span className={cn('rounded-full px-3 py-1.5', cov.late ? 'bg-warn-bg text-warn' : 'bg-mist')}>Prochain relevé attendu le <b>{fmtDate(cov.nextExpected)}</b>{cov.late ? ' · en retard' : ''}</span>
        <span className="rounded-full bg-mist px-3 py-1.5">Rapprochement : à chaque relevé, sans mois figé</span>
      </div>
    </section>
  )
}

/**
 * Calendrier du mois : les jours fixés par l'agence. Ils pilotent le suivi du mois (Finances) et les alertes
 * de la carte LocMate : le jour J, puis « en retard » tant que ce n'est pas fait.
 */
function MonthCalendarCard() {
  const cal = useStore((s) => s.monthCalendar)
  const setCal = useStore((s) => s.setMonthCalendar)
  const toast = useStore((s) => s.toast)
  const { events } = useMonthCalendar()
  const STATE: Record<CalState, [string, string]> = { fait: ['Fait', 'text-ok'], aujourdhui: ['Aujourd’hui', 'text-brand font-semibold'], retard: ['En retard', 'text-crit font-semibold'], a_venir: ['À venir', 'text-muted'] }
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <section className="card p-6" data-testid="month-calendar">
        <h2 className="text-[17px] font-bold">Calendrier du mois</h2>
        <p className="mt-1 max-w-[620px] text-[13.5px] text-muted">Les jours où votre agence envoie les avis, reverse aux propriétaires et fait ses rapprochements. LocMate les affiche dans le suivi du mois et vous alerte le jour venu, puis tant que ce n’est pas fait.</p>
        <div className="mt-5">
          <CalendarFields value={cal} onChange={(p) => (setCal(p), toast({ title: 'Calendrier enregistré', description: 'Suivi du mois et alertes mis à jour' }))} />
        </div>
      </section>
      <aside className="card p-5">
        <h2 className="text-[15px] font-bold">Ce mois-ci</h2>
        <div className="mt-2 divide-y divide-line text-[13.5px]">
          {events.map((e) => (
            <div key={e.key} className="flex items-baseline justify-between gap-3 py-2">
              <span className="min-w-0">
                <span className="block truncate">{e.label}</span>
                <span className="block text-[12px] text-muted">{e.from && e.from < e.date ? `du ${Number(e.from.slice(8, 10)) === 1 ? '1er' : Number(e.from.slice(8, 10))} au ${fmtDate(e.date)}` : `le ${fmtDate(e.date)}`}</span>
              </span>
              <span className={cn('shrink-0 text-[12.5px]', STATE[e.state][1])}>{STATE[e.state][0]}</span>
            </div>
          ))}
        </div>
      </aside>
    </div>
  )
}

/** Modèles de messages : un texte type par envoi, avec des variables remplies pour chaque destinataire. */
function TemplatesCard() {
  const state = useStore()
  const templates = useStore((s) => s.messageTemplates)
  const setTemplate = useStore((s) => s.setTemplate)
  const resetTemplate = useStore((s) => s.resetTemplate)
  const [open, setOpen] = useState<TemplateId | null>('relance-1')
  const area = useRef<HTMLTextAreaElement>(null)
  const ctx = ctxOf(state)
  // Aperçu avec un vrai destinataire de la démonstration
  const tenant = state.tenants.find((t) => t.lastName === 'Bellandi') ?? state.tenants.find((t) => t.lotId)
  const call = state.fundCalls[0]
  const preview = (t: MessageTemplate) =>
    render(t.text, t.to === 'proprietaire' ? ownerVars(ctx, { ownerId: call?.ownerId ?? state.owners[0].id, amount: call?.amount ?? 1160, reference: call?.ref ?? 'AF-2026-001', motif: call?.label ?? 'Travaux', lotId: call?.lotId }) : tenantVars(ctx, tenant!.id))
  const insert = (id: TemplateId, key: string) => {
    const t = templates.find((x) => x.id === id)!
    const el = area.current
    const at = el ? el.selectionStart : t.text.length
    const next = `${t.text.slice(0, at)}{${key}}${t.text.slice(el ? el.selectionEnd : at)}`
    setTemplate(id, next)
    setTimeout(() => el && (el.focus(), el.setSelectionRange(at + key.length + 2, at + key.length + 2)), 0)
  }
  return (
    <section className="mt-10" data-testid="message-templates">
      <h2 className="text-[17px] font-bold">Modèles de messages</h2>
      <p className="mt-1 mb-4 max-w-[680px] text-[13.5px] text-muted">Un texte type pour chaque envoi. Les variables entre accolades sont remplies automatiquement pour chaque locataire ou propriétaire. Les envois automatiques utilisent ces modèles ; avant un envoi manuel, le message reste modifiable.</p>
      <div className="card divide-y divide-line">
        {templates.map((t) => {
          const isOpen = open === t.id
          const changed = t.text !== DEFAULT_TEMPLATES.find((d) => d.id === t.id)?.text
          return (
            <div key={t.id} className="px-6 py-4">
              <button onClick={() => setOpen(isOpen ? null : t.id)} className="flex w-full items-center gap-3 text-left" data-testid={`template-${t.id}`}>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold">{t.label}</span>
                  <span className="block text-[12.5px] text-muted">{t.usage} · au {t.to}</span>
                </span>
                {changed && <Status tone="brand">Personnalisé</Status>}
                <ArrowRight size={15} className={cn('text-faint transition', isOpen && 'rotate-90')} />
              </button>
              {isOpen && (
                <div className="mt-4 grid gap-4 lg:grid-cols-2">
                  <div>
                    <textarea ref={area} value={t.text} onChange={(e) => setTemplate(t.id, e.target.value)} rows={9} aria-label={`Modèle : ${t.label}`} className="w-full rounded-2xl border border-line bg-white px-4 py-3 font-mono text-[13px] leading-relaxed outline-none focus:border-brand" data-testid="template-text" />
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {VARIABLES[t.to].map((v) => (
                        <button key={v.key} onClick={() => insert(t.id, v.key)} className="rounded-full bg-frost px-2.5 py-1 text-[12px] font-semibold text-electric hover:bg-brand hover:text-white" title={v.label}>
                          {`{${v.key}}`}
                        </button>
                      ))}
                    </div>
                    {changed && (
                      <button onClick={() => resetTemplate(t.id)} className="mt-2 text-[12.5px] font-semibold text-brand">
                        Rétablir le modèle par défaut
                      </button>
                    )}
                  </div>
                  <div>
                    <div className="mb-1.5 text-[12px] font-semibold tracking-[0.06em] text-faint uppercase">Aperçu · {t.to === 'proprietaire' ? ctx.owners.find((o) => o.id === (call?.ownerId ?? state.owners[0].id))?.name : `${tenant?.firstName} ${tenant?.lastName}`}</div>
                    <div className="rounded-2xl bg-mist px-4 py-3 text-[14px] leading-relaxed whitespace-pre-line" data-testid="template-preview">{preview(t)}</div>
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
      <p className="mt-3 text-[12px] text-faint">Formulations d’exemple, à valider par l’agence ; la mise en demeure est à faire relire par un juriste.</p>
    </section>
  )
}
