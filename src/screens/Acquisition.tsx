import { motion } from 'motion/react'
import { ArrowLeft, ArrowRight, Calculator, Check, Code2, Copy, ExternalLink, FileText, Lock } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { simulate, type Simulation } from '../data/growth'
import type { Quartier } from '../data/types'
import { eur, fmtDate } from '../lib/format'
import { useStore } from '../store/store'
import { Button, Field, Input, Select, cn } from '../ui/kit'

/**
 * Acquisition : les outils que l'agence partage sur SES canaux (site, e-mail, réseaux) pour recevoir
 * des demandes de propriétaires. LocMate ne fournit aucun contact : chaque demande vient d'un propriétaire
 * qui a rempli le formulaire ou le simulateur de l'agence.
 */
const QUARTIERS: Quartier[] = ['Monte-Carlo', 'La Condamine', 'Fontvieille', 'Larvotto', 'Jardin Exotique', 'Moneghetti', 'Monaco-Ville', 'Saint-Roman']
const TYPES = ['Studio', '2 pièces', '3 pièces', '4 pièces et plus', 'Bureau', 'Parking']

export function AcquisitionTab({ onOpen }: { onOpen: (id: string) => void }) {
  const nav = useNavigate()
  const agency = useStore((s) => s.agency)
  const prospects = useStore((s) => s.prospects)
  const toast = useStore((s) => s.toast)
  const [embed, setEmbed] = useState(false)
  const slug = agency.name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-')
  const formUrl = `https://${slug}.locmate.mc/demande-de-gestion`
  const simUrl = `https://${slug}.locmate.mc/simulateur`
  const fromTools = prospects.filter((p) => p.origin === 'Formulaire LocMate' || p.origin === 'Simulateur').sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const copy = (u: string) => (navigator.clipboard?.writeText(u).catch(() => {}), toast({ title: 'Lien copié', description: 'À partager par e-mail, messagerie ou sur votre site' }))
  return (
    <div className="space-y-6">
      <p className="max-w-[760px] text-[14px] leading-relaxed text-muted">
        Deux pages à vos couleurs, à partager sur vos canaux : site, signature e-mail, réseaux, plaquette. Chaque demande crée automatiquement un prospect dans Growth. <b className="text-ink">LocMate ne fournit pas de contacts</b> : les demandes viennent de votre propre audience.
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        <Tool
          icon={<FileText size={18} />}
          title="Formulaire de demande de gestion"
          desc="« Vous possédez un appartement à Monaco ? Découvrez comment nous pouvons simplifier sa gestion. » Nom, contact, quartier, type de bien, message."
          url={formUrl}
          count={prospects.filter((p) => p.origin === 'Formulaire LocMate').length}
          onOpen={() => nav('/demande-de-gestion')}
          onCopy={() => copy(formUrl)}
        />
        <Tool
          icon={<Calculator size={18} />}
          title="Simulateur de revenus locatifs"
          desc="Le propriétaire saisit son loyer et ses hypothèses, voit une projection indicative, puis demande une proposition personnalisée."
          url={simUrl}
          count={prospects.filter((p) => p.origin === 'Simulateur').length}
          onOpen={() => nav('/simulateur')}
          onCopy={() => copy(simUrl)}
        />
      </div>
      <div className="card p-5">
        <button onClick={() => setEmbed(!embed)} className="flex items-center gap-2 text-[14px] font-semibold">
          <Code2 size={16} className="text-brand" /> Intégrer le formulaire à votre site
        </button>
        {embed && (
          <div className="mt-3">
            <pre className="overflow-x-auto rounded-2xl bg-navy p-4 text-[12px] leading-relaxed text-white/90">{`<iframe src="${formUrl}?integre=1"\n        width="100%" height="720" style="border:0"\n        title="Demande de gestion · ${agency.name}"></iframe>`}</pre>
            <p className="mt-2 text-[12px] text-faint">Code à transmettre à votre webmaster. En production, la page publique sera hébergée par LocMate avec protection anti-spam.</p>
          </div>
        )}
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <div className="card p-5">
          <div className="text-[14px] font-bold">Dernières demandes reçues par vos outils</div>
          <div className="mt-2 divide-y divide-line">
            {fromTools.length === 0 && <div className="py-4 text-[13px] text-faint">Aucune demande pour l’instant.</div>}
            {fromTools.slice(0, 6).map((p) => (
              <button key={p.id} onClick={() => onOpen(p.id)} className="flex w-full items-center gap-3 py-3 text-left">
                <span className={cn('rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold', p.origin === 'Simulateur' ? 'bg-[#f3efff] text-[#7c3aed]' : 'bg-frost text-electric')}>{p.origin === 'Simulateur' ? 'Simulateur' : 'Formulaire'}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold">{p.name}</span>
                  <span className="block truncate text-[12px] text-muted">
                    {p.quartier}
                    {p.propertyType ? ` · ${p.propertyType}` : ''} · reçue le {fmtDate(p.createdAt)}
                  </span>
                </span>
                <ArrowRight size={15} className="text-faint" />
              </button>
            ))}
          </div>
        </div>
        <div className="rounded-[20px] bg-mist p-5 text-[13px] leading-relaxed text-body">
          <div className="flex items-center gap-2 font-bold text-ink">
            <Lock size={14} /> Données personnelles
          </div>
          <p className="mt-2">Chaque page affiche une mention d’information et un consentement explicite. Les demandes ne servent qu’à répondre au propriétaire, ne sont jamais revendues, et peuvent être supprimées sur demande.</p>
          <p className="mt-2 text-[12px] text-faint">Mentions à faire valider au regard de la réglementation monégasque sur la protection des données. Contrôle anti-spam : champ piège et limite d’envois, à compléter en production.</p>
        </div>
      </div>
    </div>
  )
}

function Tool({ icon, title, desc, url, count, onOpen, onCopy }: { icon: ReactNode; title: string; desc: string; url: string; count: number; onOpen: () => void; onCopy: () => void }) {
  return (
    <div className="card flex flex-col p-6">
      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#f3efff] text-[#7c3aed]">{icon}</span>
      <div className="mt-4 text-[17px] font-bold">{title}</div>
      <p className="mt-1 flex-1 text-[13.5px] leading-relaxed text-muted">{desc}</p>
      <div className="mt-4 truncate rounded-xl bg-mist px-3 py-2 font-mono text-[12px] text-body">{url}</div>
      <div className="mt-3 flex items-center gap-2">
        <Button size="sm" icon={<ExternalLink size={14} />} onClick={onOpen}>
          Voir la page
        </Button>
        <Button size="sm" icon={<Copy size={14} />} onClick={onCopy}>
          Copier le lien
        </Button>
        <span className="ml-auto text-[12.5px] text-muted">
          {count} demande{count > 1 ? 's' : ''} reçue{count > 1 ? 's' : ''}
        </span>
      </div>
    </div>
  )
}

// ── Pages publiques (aperçu) ──────────────────────────────────────
function PublicShell({ children }: { children: ReactNode }) {
  const nav = useNavigate()
  const agency = useStore((s) => s.agency)
  return (
    <div className="luminous min-h-full">
      <div className="bg-navy px-5 py-2 text-center text-[12.5px] text-white/80">
        Aperçu de la page publique de votre agence · les demandes envoyées ici arrivent dans Growth{' '}
        <button onClick={() => nav('/growth?vue=acquisition')} className="ml-2 inline-flex items-center gap-1 font-semibold text-white underline underline-offset-2">
          <ArrowLeft size={12} /> Retour à LocMate
        </button>
      </div>
      <div className="mx-auto max-w-[620px] px-5 py-10">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-navy text-[15px] font-bold text-white">{agency.name.slice(0, 2).toUpperCase()}</span>
          <div>
            <div className="text-[16px] font-bold">{agency.name}</div>
            <div className="text-[12.5px] text-muted">
              {agency.address} · {agency.phone}
            </div>
          </div>
        </div>
        {children}
        <div className="mt-8 text-center text-[11.5px] text-faint">Propulsé par LocMate</div>
      </div>
    </div>
  )
}

function ContactFields({ f, setF }: { f: Lead; setF: (f: Lead) => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Nom et prénom" className="sm:col-span-2">
        <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      </Field>
      <Field label="E-mail">
        <Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
      </Field>
      <Field label="Téléphone">
        <Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
      </Field>
      <Field label="Quartier du bien">
        <Select value={f.quartier} onChange={(e) => setF({ ...f, quartier: e.target.value as Quartier })}>
          {QUARTIERS.map((q) => (
            <option key={q}>{q}</option>
          ))}
        </Select>
      </Field>
      <Field label="Type de bien">
        <Select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
          {TYPES.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </Select>
      </Field>
    </div>
  )
}

type Lead = { name: string; email: string; phone: string; quartier: Quartier; type: string; surface: string; rent: string; message: string; consent: boolean; trap: string }
const blank: Lead = { name: '', email: '', phone: '', quartier: 'Monte-Carlo', type: '2 pièces', surface: '', rent: '', message: '', consent: false, trap: '' }
const valid = (f: Lead) => f.name.trim().length > 1 && (/.+@.+\..+/.test(f.email) || f.phone.replace(/\D/g, '').length >= 8) && f.consent && !f.trap

function Consent({ f, setF }: { f: Lead; setF: (f: Lead) => void }) {
  const agency = useStore((s) => s.agency)
  return (
    <>
      {/* Champ piège anti-spam : invisible pour un humain */}
      <input value={f.trap} onChange={(e) => setF({ ...f, trap: e.target.value })} tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0 opacity-0" />
      <label className="mt-4 flex cursor-pointer items-start gap-3 text-[12.5px] leading-relaxed text-body">
        <input type="checkbox" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} className="mt-0.5 h-4 w-4 accent-[#1f6bff]" />
        J’accepte que {agency.name} utilise ces informations pour me recontacter au sujet de la gestion de mon bien. Elles ne sont ni revendues ni utilisées à d’autres fins, et je peux demander leur suppression à tout moment.
      </label>
    </>
  )
}

function Sent({ name }: { name: string }) {
  const nav = useNavigate()
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-8 rounded-[24px] bg-white p-8 text-center shadow-[var(--shadow-card)]">
      <div className="btn-brand mx-auto flex h-14 w-14 items-center justify-center rounded-full text-white">
        <Check size={26} strokeWidth={2.5} />
      </div>
      <div className="mt-5 text-[22px] font-bold">Merci {name.split(' ')[0]}, votre demande est envoyée.</div>
      <p className="mt-2 text-[14px] text-muted">L’agence vous recontacte rapidement.</p>
      <Button className="mt-6" onClick={() => nav('/growth')}>
        Voir le prospect dans Growth (démo)
      </Button>
    </motion.div>
  )
}

export function LeadFormPage() {
  const submit = useStore((s) => s.submitLead)
  const [f, setF] = useState<Lead>(blank)
  const [sent, setSent] = useState('')
  return (
    <PublicShell>
      {sent ? (
        <Sent name={sent} />
      ) : (
        <>
          <h1 className="mt-8 text-[30px] leading-tight font-bold tracking-[-0.03em]">Vous possédez un appartement à Monaco ?</h1>
          <p className="mt-2 text-[15px] text-muted">Découvrez comment notre agence peut simplifier sa gestion : loyers, locataires, travaux et relevés, sans vous en occuper.</p>
          <div className="relative mt-6 rounded-[24px] bg-white p-6 shadow-[var(--shadow-card)]">
            <ContactFields f={f} setF={setF} />
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label="Surface approximative (facultatif)">
                <Input value={f.surface} onChange={(e) => setF({ ...f, surface: e.target.value })} suffix="m²" />
              </Field>
              <Field label="Loyer envisagé (facultatif)">
                <Input value={f.rent} onChange={(e) => setF({ ...f, rent: e.target.value })} suffix="€ / mois" />
              </Field>
              <Field label="Votre message" className="sm:col-span-2">
                <textarea value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} rows={3} className="w-full rounded-2xl border border-line-strong bg-white px-4 py-3 text-[14px] outline-none focus:border-brand" />
              </Field>
            </div>
            <Consent f={f} setF={setF} />
            <Button variant="brand" size="lg" className="mt-5 w-full" disabled={!valid(f)} onClick={() => (submit({ name: f.name.trim(), email: f.email || undefined, phone: f.phone || undefined, quartier: f.quartier, propertyType: f.type, surface: +f.surface || undefined, rent: +f.rent || undefined, message: f.message || undefined, origin: 'Formulaire LocMate' }), setSent(f.name))}>
              Recevoir une proposition de gestion
            </Button>
            <button onClick={() => setF({ ...blank, name: 'Mme Elena Varga', email: 'elena.varga@exemple.com', quartier: 'Fontvieille', type: '3 pièces', surface: '85', rent: '6200', message: 'Je pars vivre à l’étranger et souhaite confier la location de mon appartement.', consent: true })} className="mt-3 w-full text-center text-[12.5px] font-semibold text-brand">
              Remplir (démo)
            </button>
          </div>
        </>
      )}
    </PublicShell>
  )
}

export function SimulatorPage() {
  const submit = useStore((s) => s.submitLead)
  const [sim, setSim] = useState<Simulation>({ rent: 4500, rate: 6, vacancyMonths: 1, charges: 120 })
  const [ask, setAsk] = useState(false)
  const [f, setF] = useState<Lead>(blank)
  const [sent, setSent] = useState('')
  const r = simulate(sim)
  const num = (k: keyof Simulation, v: string, max: number) => setSim({ ...sim, [k]: Math.min(max, Math.max(0, +v || 0)) })
  return (
    <PublicShell>
      {sent ? (
        <Sent name={sent} />
      ) : (
        <>
          <h1 className="mt-8 text-[30px] leading-tight font-bold tracking-[-0.03em]">Simulez vos revenus locatifs</h1>
          <p className="mt-2 text-[15px] text-muted">Une projection simple à partir de vos propres hypothèses. Elle ne remplace pas une estimation de votre bien.</p>
          <div className="mt-6 grid gap-4 rounded-[24px] bg-white p-6 shadow-[var(--shadow-card)] sm:grid-cols-2">
            <Field label="Loyer mensuel envisagé">
              <Input type="number" value={sim.rent} onChange={(e) => num('rent', e.target.value, 200000)} suffix="€" />
            </Field>
            <Field label="Honoraires de gestion">
              <Input type="number" step="0.5" value={sim.rate} onChange={(e) => num('rate', e.target.value, 20)} suffix="% TTC" />
            </Field>
            <Field label="Vacance locative par an">
              <Input type="number" value={sim.vacancyMonths} onChange={(e) => num('vacancyMonths', e.target.value, 12)} suffix="mois" />
            </Field>
            <Field label="Autres charges à votre charge">
              <Input type="number" value={sim.charges} onChange={(e) => num('charges', e.target.value, 100000)} suffix="€ / mois" />
            </Field>
          </div>
          <div className="mt-4 rounded-[24px] bg-navy p-6 text-white">
            {(
              [
                ['Loyers bruts annuels', r.gross],
                ['Honoraires de gestion', -r.fees],
                ['Revenus après honoraires', r.afterFees],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="flex justify-between py-1.5 text-[14px]">
                <span className="text-white/70">{k}</span>
                <span className="num font-semibold">{eur(v)}</span>
              </div>
            ))}
            <div className="mt-2 flex items-end justify-between border-t border-white/15 pt-3">
              <span className="text-[14px] text-white/70">Résultat indicatif après charges</span>
              <span className="num text-[28px] font-bold">{eur(r.net)}</span>
            </div>
            <p className="mt-3 text-[11.5px] leading-relaxed text-white/55">
              Hypothèses : {eur(sim.rent)} par mois sur {12 - sim.vacancyMonths} mois loués, honoraires de {sim.rate} % TTC des loyers encaissés, {eur(sim.charges)} de charges par mois. Résultat indicatif, avant impôts éventuels, sans garantie de revenus. Aucune donnée de marché n’est utilisée.
            </p>
          </div>
          {!ask ? (
            <Button variant="brand" size="lg" className="mt-5 w-full" iconRight={<ArrowRight size={17} />} onClick={() => setAsk(true)}>
              Recevoir une proposition personnalisée
            </Button>
          ) : (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="relative mt-5 rounded-[24px] bg-white p-6 shadow-[var(--shadow-card)]">
              <div className="mb-4 text-[15px] font-bold">Vos coordonnées</div>
              <ContactFields f={f} setF={setF} />
              <Consent f={f} setF={setF} />
              <Button variant="brand" size="lg" className="mt-5 w-full" disabled={!valid(f)} onClick={() => (submit({ name: f.name.trim(), email: f.email || undefined, phone: f.phone || undefined, quartier: f.quartier, propertyType: f.type, origin: 'Simulateur', simulation: sim, rent: sim.rent }), setSent(f.name))}>
                Envoyer ma demande
              </Button>
              <button onClick={() => setF({ ...blank, name: 'M. Thomas Keller', phone: '+377 6 40 50 60 70', quartier: 'Larvotto', type: '4 pièces et plus', consent: true })} className="mt-3 w-full text-center text-[12.5px] font-semibold text-brand">
                Remplir (démo)
              </button>
            </motion.div>
          )}
        </>
      )}
    </PublicShell>
  )
}
