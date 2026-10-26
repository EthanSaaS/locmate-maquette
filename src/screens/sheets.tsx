import { Mail, Phone, Printer, Send, ShieldCheck, ShieldAlert, Building2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { TODAY } from '../data/seed'
import { dueOf, statusOf, tenantBalance } from '../lib/finance'
import { capitalize, eur, fmtDate, monthLabel } from '../lib/format'
import { echeanceStatusMeta, relanceLevels } from '../lib/status'
import { useStore } from '../store/store'
import { Avatar, Button, Dialog, Pills, Sheet, Status, Textarea, cn } from '../ui/kit'
import { LeaseDoc, type LeaseDocData } from '../ui/LeaseDoc'
import { LeasePrintPreview } from '../ui/LeasePrint'
import { TenantStatementButton } from '../ui/AccountDocs'

/** Relancer un locataire : ouvre sa conversation, où la relance se prépare et s'envoie. */
export function RelanceSheet({ tenantId, onClose }: { tenantId: string | null; onClose: () => void; onSent?: () => void }) {
  const nav = useNavigate()
  useEffect(() => {
    if (!tenantId) return
    onClose()
    nav(`/messages?t=${tenantId}`)
  }, [tenantId])
  return null
}

/** Fiche locataire minimale, ouverte depuis n'importe où. */
export function TenantSheet() {
  const id = useStore((s) => s.tenantDrawer)
  const close = useStore((s) => s.openTenant)
  const t = useStore((s) => s.tenants.find((x) => x.id === id))
  const lot = useStore((s) => s.lots.find((l) => l.id === t?.lotId))
  const b = useStore((s) => s.buildings.find((x) => x.id === lot?.buildingId))
  const lease = useStore((s) => s.leases.find((l) => l.tenantId === id))
  const echeances = useStore((s) => s.echeances)
  const nav = useNavigate()
  const [relance, setRelance] = useState<string | null>(null)
  const balance = id ? tenantBalance(echeances, id) : 0
  const ok = t ? t.insuranceExpiry >= TODAY : true
  return (
    <>
      <Sheet open={!!t} onClose={() => close(null)} width={520} title={t ? `${t.firstName} ${t.lastName}` : ''} subtitle={b && lot ? `Locataire · ${b.name} · ${lot.number}` : 'Locataire'}>
        {t && (
          <div className="space-y-5">
            <div className={cn('rounded-2xl p-5', balance > 0 ? 'bg-[#fdf0f0]' : 'bg-[#e4f6ec]')}>
              <div className={cn('text-[13px] font-semibold', balance > 0 ? 'text-[#b42318]' : 'text-[#0f7a4a]')}>Situation</div>
              <div className={cn('num mt-0.5 text-[28px] font-extrabold tracking-[-0.03em]', balance > 0 ? 'text-[#b42318]' : 'text-[#0f7a4a]')}>{balance > 0 ? `${eur(balance, true)} dus` : 'À jour de ses loyers'}</div>
              <div className="mt-3 flex flex-wrap gap-2">
                {balance > 0 && (
                  <Button variant="brand" size="sm" onClick={() => setRelance(t.id)}>
                    Relancer
                  </Button>
                )}
                {balance > 0 && (
                  <Button size="sm" onClick={() => (close(null), nav('/argent?vue=loyers&sous=impayes'))}>
                    Règlement reçu
                  </Button>
                )}
                <TenantStatementButton tenantId={t.id} className="lm-btn inline-flex h-8 items-center rounded-xl border border-[#dfe4ee] bg-white px-3 text-[13px] font-semibold hover:bg-frost/60">
                  Relevé de compte
                </TenantStatementButton>
              </div>
            </div>
            <dl className="divide-y divide-[#eef1f6] text-[14px]">
              {[
                ...(lease
                  ? [
                      ['Bail', `${lease.ref} · jusqu’au ${fmtDate(lease.end)}`],
                      ['Loyer + charges', `${eur(lease.rent)} + ${eur(lease.charges)}`],
                      ['Dépôt de garantie', eur(lease.deposit)],
                    ]
                  : []),
                ['Assurance', ok ? `à jour · expire le ${fmtDate(t.insuranceExpiry)}` : `expirée depuis le ${fmtDate(t.insuranceExpiry)}`],
                ['Téléphone', t.phone],
                ['E-mail', t.email],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2.5">
                  <dt className="text-muted">{k}</dt>
                  <dd className={cn('num truncate text-right font-semibold', k === 'Assurance' && !ok && 'text-[#b42318]')}>{v}</dd>
                </div>
              ))}
            </dl>
            <div>
              <h3 className="mb-1 text-[15px] font-bold">Dernières échéances</h3>
              <div className="divide-y divide-[#eef1f6]">
                {echeances
                  .filter((e) => e.tenantId === t.id)
                  .sort((x, y) => y.period.localeCompare(x.period))
                  .slice(0, 3)
                  .map((e) => {
                    const st = statusOf(e)
                    return (
                      <div key={e.id} className="flex items-center justify-between py-2.5 text-[14px]">
                        <span className="capitalize">{monthLabel(e.period)}</span>
                        <Status tone={echeanceStatusMeta[st].tone}>{echeanceStatusMeta[st].label}</Status>
                      </div>
                    )
                  })}
              </div>
            </div>
            {lot && (
              <button onClick={() => (close(null), nav(`/biens/${lot.id}`))} className="text-[14px] font-semibold text-brand">
                Ouvrir la fiche du bien
              </button>
            )}
          </div>
        )}
      </Sheet>
      <RelanceSheet tenantId={relance} onClose={() => setRelance(null)} />
    </>
  )
}

/** Relecture d'un bail préparé, puis validation. */
export function LeaseReviewSheet({ leaseId, onClose, onDone, readonly }: { leaseId: string | null; onClose: () => void; onDone?: () => void; readonly?: boolean }) {
  const l = useStore((s) => s.leases.find((x) => x.id === leaseId))
  const lot = useStore((s) => s.lots.find((x) => x.id === l?.lotId))
  const b = useStore((s) => s.buildings.find((x) => x.id === lot?.buildingId))
  const owner = useStore((s) => s.owners.find((o) => o.id === l?.ownerId))
  const t = useStore((s) => s.tenants.find((x) => x.id === l?.tenantId))
  const validate = useStore((s) => s.validateLease)
  const toast = useStore((s) => s.toast)
  const [print, setPrint] = useState(false)
  const docData: LeaseDocData | null = l && t ? { ref: l.ref, regime: l.regime, lot, building: b, owner, tenant: { ...t, docNumber: '••••••' }, start: l.start, months: l.months, rent: l.rent, charges: l.charges, deposit: l.deposit, paymentDay: l.paymentDay } : null
  return (
    <Sheet
      open={!!l}
      onClose={onClose}
      width={720}
      title={readonly ? 'Contrat de location' : 'Relire le bail'}
      subtitle={b && lot ? `${b.name} · ${lot.number}${readonly ? ` · ${l?.ref}` : ' · préparé par Hugo Fabre'}` : ''}
      footer={
        readonly ? (
          <Button variant="brand" icon={<Printer size={16} />} onClick={() => setPrint(true)}>
            Imprimer le contrat
          </Button>
        ) : (
        <>
          <Button variant="ghost" onClick={onClose}>
            Plus tard
          </Button>
          <Button variant="secondary" icon={<Printer size={16} />} onClick={() => setPrint(true)}>
            Imprimer
          </Button>
          <Button variant="brand" icon={<Send size={16} />} onClick={() => (validate(l!.id), toast({ title: 'Bail envoyé pour signature', description: 'Simulation · vous serez notifié à chaque signature' }), onDone?.(), onClose())}>
            Valider et envoyer pour signature
          </Button>
        </>
        )
      }
    >
      {l && t && (
        <div className="-mx-8 -mb-8 bg-mist px-8 py-8">
          <LeaseDoc d={docData!} />
        </div>
      )}
      <LeasePrintPreview open={print} d={docData} basis={lot?.regimeCheck?.status === 'confirme' ? lot.regimeCheck.basis : undefined} onClose={() => setPrint(false)} />
    </Sheet>
  )
}

/** Décision de fin de bail en un choix. */
export function RenewDialog({ leaseId, onClose, onDone }: { leaseId: string | null; onClose: () => void; onDone?: () => void }) {
  const l = useStore((s) => s.leases.find((x) => x.id === leaseId))
  const addEvent = useStore((s) => s.addEvent)
  const toast = useStore((s) => s.toast)
  const choose = (label: string) => {
    if (l) addEvent({ date: TODAY, lotId: l.lotId, kind: 'bail', label: `Décision : ${label.toLowerCase()}`, actor: 'Camille Rinaldi' })
    toast({ title: 'Décision enregistrée', description: `${label} · proposition envoyée au propriétaire` })
    onDone?.()
    onClose()
  }
  return (
    <Dialog open={!!l} onClose={onClose} width={500}>
      <h2 className="text-[22px] font-bold tracking-[-0.02em]">Que faire de ce bail ?</h2>
      <p className="mt-1.5 text-[14px] text-muted">Échéance le {l ? fmtDate(l.end, 'long') : ''}. LocMate prépare les documents dans tous les cas.</p>
      <div className="mt-6 space-y-2.5">
        {[
          ['Renouveler aux mêmes conditions', 'Avenant préparé et soumis au propriétaire'],
          ['Renouveler avec révision du loyer', 'Selon le régime et les clauses du bail'],
          ['Ne pas renouveler', 'Courrier préparé, état des lieux planifié'],
        ].map(([t, d]) => (
          <button key={t} onClick={() => choose(t)} className="card card-hover w-full p-4 text-left">
            <div className="text-[15px] font-semibold">{t}</div>
            <div className="mt-0.5 text-[13px] text-muted">{d}</div>
          </button>
        ))}
      </div>
    </Dialog>
  )
}
