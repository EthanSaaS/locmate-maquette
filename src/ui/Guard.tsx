import { Lock, Sparkles } from 'lucide-react'
import type { ReactNode } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { MVP } from '../lib/edition'
import { ROLES, type Perm } from '../data/team'
import { DEMO_MODE, FEATURES, INCLUDED_LOTS, PLANS, PRICING, priceFor, type FeatureKey } from '../lib/access'
import { useDenial, useMe, usePerm, useStore } from '../store/store'
import { Button } from './kit'
import { Page } from './Shell'

/**
 * Page réservée : remplace le contenu si l'offre de l'agence ou le rôle ne le permet pas.
 * Les données ne sont jamais supprimées : seul l'accès est bloqué.
 */
export function Guard({ perm, feature, children, bare }: { perm?: Perm; feature?: FeatureKey; children: ReactNode; bare?: boolean }) {
  const roleOk = usePerm(perm ?? 'gestion')
  const denial = useDenial(feature ?? 'property_management')
  const me = useMe()
  if ((!perm || roleOk) && !denial) return <>{children}</>
  if (MVP && denial && denial.reason !== 'role') return <Navigate to="/" replace />
  const body = denial?.reason === 'plan' ? <Upsell feature={feature!} needed={denial.needed} /> : denial?.reason === 'unavailable' ? <Unavailable feature={feature!} /> : <RoleDenied role={ROLES[me.role].label} />
  return bare ? <div className="flex min-h-full items-center justify-center px-5 py-16">{body}</div> : <Page width={640}>{body}</Page>
}

function RoleDenied({ role }: { role: string }) {
  const nav = useNavigate()
  return (
    <div className="mt-16 flex flex-col items-center text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-frost text-brand">
        <Lock size={26} />
      </span>
      <h1 className="mt-6 text-[28px] font-bold tracking-[-0.03em]">Accès réservé</h1>
      <p className="mt-3 max-w-md text-[15px] leading-relaxed text-muted">
        Votre compte <b className="text-ink">{role}</b> n’a pas accès à cette partie. Un administrateur de l’agence peut modifier vos droits dans Équipe et accès.
      </p>
      <Button className="mt-8" onClick={() => nav('/')}>
        Retour à la carte
      </Button>
    </div>
  )
}

/** Fonctionnalité implémentée mais hors des offres commerciales actuelles. */
function Unavailable({ feature }: { feature: FeatureKey }) {
  const nav = useNavigate()
  return (
    <div className="mt-16 flex max-w-[480px] flex-col items-center text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-mist text-muted">
        <Lock size={26} />
      </span>
      <h1 className="mt-6 text-[28px] font-bold tracking-[-0.03em]">{FEATURES[feature].label}</h1>
      <p className="mt-3 text-[15px] leading-relaxed text-muted">Ce module ne fait partie d’aucune offre actuelle (Centraliser, Automatiser, Connecter). Vos données éventuelles sont conservées.</p>
      <Button className="mt-8" onClick={() => nav('/')}>
        Retour à la carte
      </Button>
    </div>
  )
}

function Upsell({ feature, needed }: { feature: FeatureKey; needed: keyof typeof PLANS }) {
  const nav = useNavigate()
  const me = useMe()
  const setPlan = useStore((s) => s.setPlan)
  const current = useStore((s) => s.agency.plan)
  const toast = useStore((s) => s.toast)
  const lots = useStore((s) => s.agency.lots ?? s.lots.length)
  const plan = PLANS[needed]
  return (
    <div className="mt-12 flex max-w-[520px] flex-col items-center text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-frost text-brand">
        <Sparkles size={26} />
      </span>
      <div className="mt-6 text-[13px] font-semibold text-brand">Offre {plan.label}</div>
      <h1 className="mt-1 text-[28px] font-bold tracking-[-0.03em]">{FEATURES[feature].label}</h1>
      <p className="mt-3 text-[15px] leading-relaxed text-muted">
        Cette fonctionnalité fait partie de l’offre {plan.label}, à partir de {PRICING[needed].base} € HT / mois ({INCLUDED_LOTS} lots inclus), soit {priceFor(needed, lots).toLocaleString('fr-FR')} € HT / mois pour vos {lots} lots. Votre agence utilise l’offre {PLANS[current].label} : vos données sont conservées, rien n’est perdu.
      </p>
      <div className="mt-6 w-full space-y-2 rounded-2xl bg-white p-5 text-left shadow-[var(--shadow-card)]">
        {plan.highlights.map((h) => (
          <div key={h} className="text-[14px] text-body">
            · {h}
          </div>
        ))}
      </div>
      <div className="mt-7 flex gap-3">
        <Button onClick={() => nav('/')}>Retour à la carte</Button>
        {DEMO_MODE && me.role === 'admin' && (
          <Button variant="brand" onClick={() => (setPlan(needed), toast({ title: `Offre ${plan.label} activée`, description: 'Démonstration · aucune facturation' }))}>
            Passer à {plan.label} (démo)
          </Button>
        )}
      </div>
    </div>
  )
}
