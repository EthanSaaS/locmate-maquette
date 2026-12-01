import { AnimatePresence } from 'motion/react'
import { ArrowLeft, Building2, Check, Home, Lock, User, Zap } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { Notif, Ticket } from '../data/extra'
import { TODAY, addDays } from '../data/seed'
import { usePlanHas, useStore } from '../store/store'
import { LockScreen } from '../ui/PhoneNotifs'
import { Symbol, Wordmark, cn } from '../ui/kit'
import { AgencyPhone } from './AgencyMobile'
import { OwnerPhone } from './Portal'
import { TenantPhone } from './TenantApp'

type Role = Notif['role']
const ROLES: { id: Role; label: string; sub: string; icon: typeof Home }[] = [
  { id: 'agence', label: 'Agence', sub: 'Gestionnaire sur le terrain', icon: Building2 },
  { id: 'locataire', label: 'Locataire', sub: '', icon: User },
  { id: 'proprietaire', label: 'Propriétaire', sub: '', icon: Home },
]

/**
 * Démonstration des trois applications mobiles et de leurs notifications.
 * Les événements déclenchent de vraies actions de la maquette : chaque rôle ne reçoit que ce qui le concerne.
 */
export default function MobileDemo() {
  const nav = useNavigate()
  const s = useStore()
  const ownerApproval = usePlanHas('quote_approval')
  const [sp, setSp] = useSearchParams()
  const SCEN = { fuite: { label: 'Fuite d’eau', lot: 'helios-5B' }, retard: { label: 'Loyer en retard', lot: 'helios-9B' }, rdv: { label: 'Rendez-vous', lot: 'helios-5B' }, assurance: { label: 'Géré par l’assurance', lot: 'mirabel-3B' }, avis: { label: 'Avis d’échéance', lot: 'helios-5B' } } as const
  type Scen = keyof typeof SCEN
  const sc: Scen = (Object.keys(SCEN) as Scen[]).includes(sp.get('scenario') as Scen) ? (sp.get('scenario') as Scen) : 'fuite'
  const [progress, setProgress] = useState<Record<string, number>>({})
  const lotId = sp.get('lot') && s.lots.some((l) => l.id === sp.get('lot') && l.tenantId) ? sp.get('lot')! : SCEN[sc].lot
  const helios = lotId === 'helios-5B'
  const lot = s.lots.find((l) => l.id === lotId)!
  const tenant = s.tenants.find((t) => t.id === lot.tenantId)!
  const place = `${s.buildings.find((b) => b.id === lot.buildingId)?.name} ${lot.number}`
  const ownerId = lot.ownerId
  const owner = s.owners.find((o) => o.id === ownerId)
  const [role, setRole] = useState<Role>('agence')
  const [locked, setLocked] = useState(false)
  const [go, setGo] = useState<{ tab?: string; ticketId?: string; lotId?: string; k: number }>({ k: 0 })
  const to = role === 'locataire' ? tenant.id : role === 'proprietaire' ? ownerId : undefined
  const leak = s.tickets.find((t) => t.lotId === 'helios-5B' && t.category === 'Plomberie' && t.stage !== 'termine')

  const show = (r: Role) => (setRole(r), setLocked(true))
  const unlock = (n?: Notif) => {
    setLocked(false)
    if (n) setGo({ tab: n.tab, ticketId: role === 'agence' ? n.ticketId : undefined, lotId: role === 'agence' && n.link?.startsWith('/biens/') ? n.link.slice(7) : undefined, k: Date.now() })
  }

  // Scénario fuite d'eau, étape par étape : chaque bouton fait avancer le même incident.
  const steps: { label: string; who: Role; done: boolean; run: () => void }[] = [
    {
      label: 'Le locataire signale une fuite d’eau',
      who: 'agence',
      done: !!leak,
      run: () => {
        const t: Ticket = { id: `i${Date.now() % 100000}`, lotId: 'helios-5B', title: 'Fuite d’eau sous l’évier', category: 'Plomberie', urgency: 'urgent', stage: 'nouveau', reportedBy: 'Locataire (application)', reported: TODAY, description: 'De l’eau coule sous l’évier de la cuisine, le meuble est mouillé. J’ai coupé l’arrivée d’eau.', photos: 2, log: [{ date: TODAY, label: 'Signalé par la locataire depuis son application · 2 photos' }], files: [{ name: 'fuite_evier_1.jpg', kind: 'photo', date: TODAY }, { name: 'fuite_evier_2.jpg', kind: 'photo', date: TODAY }] }
        s.addTicket(t)
        show('agence')
      },
    },
    {
      label: 'L’agence prend en charge',
      who: 'locataire',
      done: !!leak && leak.stage !== 'nouveau',
      run: () => (leak && s.setTicketStage(leak.id, 'qualifier', undefined, 'Pris en charge par Camille Rinaldi'), show('locataire')),
    },
    ...(ownerApproval
      ? [
          {
            label: 'Devis reçu, validation demandée',
            who: 'proprietaire' as const,
            done: !!leak && !!leak.approval,
            run: () => {
              if (!leak) return
              s.setTicketStage(leak.id, 'validation', { quotes: [{ supplier: 'Plomberie Démo SARL', providerId: 'pv1', amount: 640, delay: '24 h', date: TODAY, status: 'recu', file: 'devis_plomberie_demo.pdf' }], chosen: 0, approval: { status: 'demandee', requestedAt: TODAY }, files: [...(leak.files ?? []), { name: 'devis_plomberie_demo.pdf', kind: 'devis', date: TODAY }] }, 'Devis reçu : Plomberie Démo SARL · 640 € · validation demandée au propriétaire')
              s.addEvent({ date: TODAY, lotId: 'helios-5B', kind: 'travaux', label: 'Devis Plomberie Démo SARL · 640 € (fuite sous l’évier)', actor: 'Camille Rinaldi' })
              show('proprietaire')
            },
          },
          {
            label: 'Le propriétaire valide le devis',
            who: 'agence' as const,
            done: leak?.approval?.status === 'acceptee',
            run: () => {
              if (!leak) return
              s.updateTicket(leak.id, { approval: { ...leak.approval!, status: 'acceptee', answeredAt: TODAY }, quotes: leak.quotes?.map((q) => ({ ...q, status: 'valide' })) }, 'Devis validé par le propriétaire depuis son application')
              s.notify({ role: 'agence', title: 'Devis validé par le propriétaire', body: `${owner?.name} · Plomberie Démo SARL 640 € · ${leak.title}`, link: `/interventions?id=${leak.id}`, tab: 'accueil', ticketId: leak.id })
              show('agence')
            },
          },
        ]
      : [
          {
            label: 'Devis reçu et validé par l’agence',
            who: 'proprietaire' as const,
            done: !!leak && !!leak.quotes?.some((q) => q.status === 'valide'),
            run: () => {
              if (!leak) return
              s.setTicketStage(leak.id, 'devis', { quotes: [{ supplier: 'Plomberie Démo SARL', providerId: 'pv1', amount: 640, delay: '24 h', date: TODAY, status: 'valide', file: 'devis_plomberie_demo.pdf' }], chosen: 0, files: [...(leak.files ?? []), { name: 'devis_plomberie_demo.pdf', kind: 'devis', date: TODAY }] }, 'Devis reçu et validé par l’agence : Plomberie Démo SARL · 640 € (accord du propriétaire vérifié selon le mandat)')
              s.addEvent({ date: TODAY, lotId: 'helios-5B', kind: 'travaux', label: 'Devis Plomberie Démo SARL · 640 € (fuite sous l’évier)', actor: 'Camille Rinaldi' })
              show('proprietaire')
            },
          },
        ]),
    {
      label: 'Intervention programmée demain 9 h',
      who: 'locataire',
      done: !!leak && ['programme', 'en_cours', 'resolu'].includes(leak.stage),
      run: () => {
        if (!leak) return
        s.setTicketStage(leak.id, 'programme', { intervention: { providerId: 'pv1', technician: 'Marco Bellini', date: addDays(TODAY, 1), time: '09:00', onSite: `${tenant.firstName} ${tenant.lastName} (locataire)`, shareAccess: true } }, 'Intervention programmée · Plomberie Démo SARL · demain 9 h · code d’accès transmis au prestataire')
        show('locataire')
      },
    },
    {
      label: 'Intervention terminée',
      who: 'proprietaire',
      done: !!leak && leak.stage === 'resolu',
      run: () => (leak && s.setTicketStage(leak.id, 'resolu', { resolution: 'Siphon remplacé, joints refaits' }, 'Résolu : siphon remplacé, joints refaits'), show('proprietaire')),
    },
  ]
  const nextIdx = steps.findIndex((x) => !x.done)

  // Autres scénarios : chaque étape déclenche de vraies actions de la maquette, puis montre l'écran verrouillé du destinataire
  const due = s.echeances.filter((e) => e.tenantId === tenant.id && e.due <= TODAY).reduce((a, e) => a + Math.max(0, e.rent + e.charges - e.payments.reduce((x, p) => x + p.amount, 0)), 0)
  const apptId = s.appointments.find((a) => a.tenantId === tenant.id && a.title === 'Visite technique avec votre agence')?.id
  const flows: Record<Exclude<Scen, 'fuite'>, { label: string; who: Role; run: () => void }[]> = {
    retard: [
      { label: 'Rappel amiable envoyé (lettre et avis en PDF)', who: 'locataire', run: () => (s.sendRelance({ tenantId: tenant.id, level: 1, date: TODAY, subject: 'Rappel amiable', amount: due, channel: 'E-mail', text: `Bonjour, sauf erreur de notre part, ${due.toLocaleString('fr-FR')} € restent à régler sur votre loyer. Merci de procéder au règlement dès que possible.` }), s.notify({ role: 'locataire', to: tenant.id, title: 'Rappel de votre agence', body: `${due.toLocaleString('fr-FR')} € restent à régler · lettre et avis en PDF dans Messages`, tab: 'messages' }), show('locataire')) },
      {
        label: 'Le locataire règle son loyer',
        who: 'agence',
        run: () => {
          s.echeances.filter((e) => e.tenantId === tenant.id && e.due <= TODAY && e.payments.reduce((a, p) => a + p.amount, 0) < e.rent + e.charges).forEach((e) => s.recordPayment(e.id, { amount: e.rent + e.charges - e.payments.reduce((a, p) => a + p.amount, 0), date: TODAY, mode: 'Virement' }))
          s.notify({ role: 'agence', title: 'Paiement reçu', body: `${tenant.firstName} ${tenant.lastName} · ${due.toLocaleString('fr-FR')} € · ${place}`, tab: 'argent' })
          show('agence')
        },
      },
    ],
    rdv: [
      { label: 'L’agence fixe un rendez-vous demain 10 h', who: 'locataire', run: () => (s.addAppointment({ type: 'rdv', title: 'Visite technique avec votre agence', date: addDays(TODAY, 1), start: '10:00', end: '10:45', assigneeId: s.meId, lotId, tenantId: tenant.id, withName: `${tenant.firstName} ${tenant.lastName}`, notes: 'Contrôle de la chaudière avant l’hiver.', checklist: [] }, true), show('locataire')) },
      { label: 'Rappel la veille au locataire', who: 'locataire', run: () => (s.notify({ role: 'locataire', to: tenant.id, title: 'Rappel : rendez-vous demain à 10 h', body: 'Visite technique avec votre agence · touchez pour confirmer', tab: 'accueil' }), show('locataire')) },
      { label: 'Le locataire confirme sa présence', who: 'agence', run: () => (apptId && s.tenantAnswerAppointment(apptId, true), show('agence')) },
    ],
    assurance: [
      { label: 'Le locataire indique « problème résolu »', who: 'agence', run: () => (s.tenantResolvedFollow('i8', 'Plafond repeint par l’entreprise de l’assureur'), show('agence')) },
      { label: 'Le propriétaire est informé', who: 'proprietaire', run: () => show('proprietaire') },
    ],
    avis: [
      { label: 'Avis d’échéance de novembre envoyé en PDF', who: 'locataire', run: () => (s.sendAvis([{ key: `demo-${Date.now()}`, tenantId: tenant.id, lotId, text: 'Votre avis d’échéance de novembre est disponible : 3 680 € avant le 1er novembre.', amount: 3680, file: 'Avis d’échéance novembre 2026.pdf' }]), s.notify({ role: 'locataire', to: tenant.id, title: 'Avis d’échéance disponible', body: 'Novembre · 3 680 € avant le 1er novembre', tab: 'messages' }), show('locataire')) },
    ],
  }
  const pick = (k: Scen) => (setSp({ scenario: k }, { replace: true }), setLocked(false))

  const others: { label: string; who: Role; run: () => void }[] = [
    {
      label: 'Loyer réglé par la locataire',
      who: 'locataire',
      run: () => {
        const e = s.echeances.find((x) => x.tenantId === tenant.id && x.payments.reduce((a, p) => a + p.amount, 0) < x.rent + x.charges)
        if (e) s.recordPayment(e.id, { amount: e.rent + e.charges - e.payments.reduce((a, p) => a + p.amount, 0), date: TODAY, mode: 'Virement' })
        else s.notify({ role: 'locataire', to: tenant.id, title: 'Quittance disponible', body: 'Votre quittance d’octobre est disponible.', tab: 'documents' })
        show('locataire')
      },
    },
    {
      label: 'Relevé de gestion disponible',
      who: 'proprietaire',
      run: () => (s.notify({ role: 'proprietaire', to: ownerId, title: 'Votre relevé d’octobre est disponible', body: 'Loyers encaissés, frais et montant reversé, détaillés.', tab: 'finances' }), show('proprietaire')),
    },
  ]

  return (
    <div className="luminous relative min-h-full overflow-hidden">
      <div className="relative mx-auto flex min-h-full max-w-[1200px] flex-col items-center gap-10 px-4 py-6 md:px-10 md:py-10 lg:flex-row lg:items-center lg:justify-center lg:gap-16">
        <div className="w-full max-w-[440px]">
          <button onClick={() => nav('/')} className="mb-8 flex items-center gap-1.5 text-[14px] font-medium text-muted hover:text-ink">
            <ArrowLeft size={16} /> Retour au logiciel
          </button>
          <div className="flex items-center gap-2.5">
            <Symbol size={36} beside />
            <Wordmark className="text-[22px]" />
          </div>
          <h1 className="mt-6 text-[36px] leading-[1.05] font-bold tracking-[-0.035em] md:text-[42px]">Trois applications, les bonnes notifications.</h1>
          <p className="mt-3 text-[15.5px] leading-relaxed text-muted">Chaque événement de la maquette prévient seulement les personnes concernées. Touchez une notification pour ouvrir l’écran correspondant.</p>

          <div className="mt-6 grid grid-cols-3 gap-2">
            {ROLES.map((r) => (
              <button key={r.id} onClick={() => (setRole(r.id), setLocked(false))} className={cn('rounded-[18px] border p-3 text-left transition', role === r.id ? 'border-navy bg-navy text-white' : 'border-line bg-white text-body')}>
                <r.icon size={17} />
                <div className="mt-2 text-[13.5px] font-bold">{r.label}</div>
                <div className={cn('truncate text-[11px]', role === r.id ? 'text-white/60' : 'text-faint')}>{r.id === 'proprietaire' ? owner?.name : r.id === 'locataire' ? `${tenant.firstName} ${tenant.lastName} · ${place}` : r.sub}</div>
              </button>
            ))}
          </div>
          <button onClick={() => setLocked(!locked)} className="mt-2 flex w-full items-center justify-center gap-2 rounded-[16px] border border-line bg-white py-2.5 text-[13px] font-semibold">
            <Lock size={14} /> {locked ? 'Déverrouiller le téléphone' : 'Voir l’écran verrouillé'}
          </button>

          <div className="mt-6 flex flex-wrap gap-1.5" data-testid="demo-scenarios">
            {(Object.keys(SCEN) as Scen[]).map((k) => (
              <button key={k} onClick={() => pick(k)} className={cn('h-8 rounded-full px-3 text-[12.5px] font-semibold', sc === k ? 'bg-navy text-white' : 'bg-white text-body shadow-[var(--shadow-card)]')}>
                {SCEN[k].label}
              </button>
            ))}
          </div>
          {sc !== 'fuite' && (
            <div className="mt-3 rounded-[22px] bg-white p-4 shadow-[var(--shadow-card)]" data-testid="demo-flow">
              <div className="flex items-center gap-2 text-[13px] font-bold">
                <Zap size={15} className="text-brand" /> Scénario : {SCEN[sc].label.toLowerCase()} · {place}
              </div>
              <div className="mt-3 space-y-1.5">
                {flows[sc].map((x, i) => {
                  const at = progress[sc] ?? 0
                  return (
                    <button key={x.label} disabled={i !== at} onClick={() => (x.run(), setProgress((p) => ({ ...p, [sc]: i + 1 })))} className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] transition', i < at ? 'text-faint' : i === at ? 'bg-frost font-semibold text-electric hover:bg-frost/70' : 'text-faint/70')} data-testid="demo-step">
                      <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold', i < at ? 'bg-ok text-white' : i === at ? 'bg-brand text-white' : 'border border-line-strong')}>{i < at ? <Check size={11} strokeWidth={3} /> : i + 1}</span>
                      <span className="flex-1">{x.label}</span>
                      <span className="text-[11px] font-medium">→ {ROLES.find((r) => r.id === x.who)!.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}
          {sc === 'fuite' && !helios && <div className="mt-6 rounded-[22px] bg-white p-4 text-[13px] text-muted shadow-[var(--shadow-card)]">Vue des notifications pour <b className="text-ink">{place}</b>. Choisissez un rôle, puis « Voir l’écran verrouillé ».</div>}
          {sc === 'fuite' && helios && (
          <div className="mt-6 rounded-[22px] bg-white p-4 shadow-[var(--shadow-card)]">
            <div className="flex items-center gap-2 text-[13px] font-bold">
              <Zap size={15} className="text-brand" /> Scénario : fuite d’eau à l’Hélios 5B
            </div>
            <div className="mt-3 space-y-1.5">
              {steps.map((x, i) => (
                <button key={x.label} disabled={i !== nextIdx} onClick={x.run} className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] transition', x.done ? 'text-faint' : i === nextIdx ? 'bg-frost font-semibold text-electric hover:bg-frost/70' : 'text-faint/70')}>
                  <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold', x.done ? 'bg-ok text-white' : i === nextIdx ? 'bg-brand text-white' : 'border border-line-strong')}>{x.done ? <Check size={11} strokeWidth={3} /> : i + 1}</span>
                  <span className="flex-1">{x.label}</span>
                  <span className="text-[11px] font-medium">→ {ROLES.find((r) => r.id === x.who)!.label}</span>
                </button>
              ))}
            </div>
            <div className="mt-3 border-t border-line pt-3">
              {others.map((x) => (
                <button key={x.label} onClick={x.run} className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] text-body hover:bg-mist">
                  {x.label}
                  <span className="text-[11px] text-faint">→ {ROLES.find((r) => r.id === x.who)!.label}</span>
                </button>
              ))}
            </div>
          </div>
          )}
          <p className="mt-4 text-[11.5px] leading-relaxed text-faint">Simulation : aucune notification push réelle n’est envoyée. En production, envoi via les services Apple et Google (APNs / FCM), à développer avec les applications natives.</p>
        </div>

        <div className="relative w-full max-w-[390px] shrink-0">
          <div className="pointer-events-none absolute -inset-10 hidden rounded-full bg-sky/20 blur-3xl md:block" />
          <div className="relative h-[780px] overflow-hidden rounded-[48px] border-[10px] border-white bg-mist shadow-[0_40px_100px_-30px_rgba(10,79,224,0.45),0_0_0_1px_rgba(11,21,48,0.06)] md:h-[844px] md:rounded-[56px] [&_nav]:!absolute [&_nav]:!rounded-b-[40px]">
            <div className="absolute top-3 left-1/2 z-[90] h-[28px] w-[104px] -translate-x-1/2 rounded-full bg-navy" />
            {role === 'agence' && <AgencyPhone go={go} />}
            {role === 'locataire' && <TenantPhone key={tenant.id} tenantId={tenant.id} lotId={lotId} go={go} />}
            {role === 'proprietaire' && <OwnerPhone key={ownerId} ownerId={ownerId} go={go} />}
            <AnimatePresence>{locked && <LockScreen key={role} role={role} to={to} onUnlock={unlock} />}</AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  )
}
