import { ownerStatement } from '../lib/finance'
/**
 * Documents de compte, ouverts là où on en a besoin (fiche locataire, application du locataire, relevés de gestion,
 * espace propriétaire, clôture) : relevé de compte du locataire, récapitulatif annuel du propriétaire, à-nouveaux.
 */
import { ed } from '../lib/edition'
import { CalendarCheck, FileText, Lock, Send } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { PERIOD, TODAY } from '../data/seed'
import { closedQuarter, ownerMonthDetail, ownerPeriodDetail, quarterOf, yearEnd } from '../lib/annual'
import { refundOf, STATUS_LABEL } from '../lib/deposits'
import { ownerMonthStatementHtml, ownerPeriodStatementHtml, ownerStatementHtml, tenantStatementHtml, yearEndHtml } from '../lib/financeDocs'
import { eur, monthLabel } from '../lib/format'
import { useLotAccounts, lotName } from '../lib/lotAccounts'
import { useStatementInput } from '../lib/selectors'
import { tenantAccountRows } from '../lib/tenantAccount'
import { DEMO_MODE } from '../lib/access'
import { useStore } from '../store/store'
import { Button, cn } from './kit'
import { HtmlPrintPreview } from './LeasePrint'

const YEAR = PERIOD.slice(0, 4)

/** Données du relevé de compte d'un locataire (lignes, solde, dépôt). */
export function useTenantAccount(tenantId: string | undefined) {
  const echeances = useStore((s) => s.echeances)
  const tenants = useStore((s) => s.tenants)
  const leases = useStore((s) => s.leases)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const settlements = useStore((s) => s.depositSettlements)
  return useMemo(() => {
    const tenant = tenants.find((t) => t.id === tenantId)
    if (!tenant) return null
    const lease = [...leases].filter((l) => l.tenantId === tenantId).sort((a, b) => b.start.localeCompare(a.start))[0]
    const lot = lots.find((l) => l.id === (lease?.lotId ?? tenant.lotId))
    const where = lot ? `${buildings.find((b) => b.id === lot.buildingId)?.name} · ${lot.number}` : ''
    const settlement = settlements.find((d) => d.tenantId === tenantId)
    const rows = tenantAccountRows(echeances.filter((e) => e.tenantId === tenantId), settlement, TODAY)
    const deposit = lease?.deposit ? { held: lease.deposit, status: settlement ? `${STATUS_LABEL[settlement.status].label} · ${eur(Math.max(0, refundOf(settlement)))} à restituer` : lease.status === 'termine' ? 'Décompte en préparation' : 'Détenu pendant le bail' } : undefined
    return { tenant, lease, where, rows, balance: rows.at(-1)?.balance ?? 0, deposit, settlement }
  }, [tenantId, echeances, tenants, leases, lots, buildings, settlements])
}

/** « Relevé de compte » : aperçu imprimable, et envoi au locataire dans son application (côté agence). */
export function TenantStatementButton({ tenantId, children, size = 'sm', send = true, className }: { tenantId: string; children?: ReactNode; size?: 'sm' | 'md'; send?: boolean; className?: string }) {
  const acc = useTenantAccount(tenantId)
  const agency = useStore((s) => s.agency)
  const postMessage = useStore((s) => s.postMessage)
  const toast = useStore((s) => s.toast)
  const [open, setOpen] = useState(false)
  if (!acc) return null
  return (
    <>
      {children ? (
        <button onClick={() => setOpen(true)} className={className} data-testid="tenant-statement">
          {children}
        </button>
      ) : (
        <Button size={size} icon={<FileText size={14} />} onClick={() => setOpen(true)} data-testid="tenant-statement">
          Relevé de compte
        </Button>
      )}
      <HtmlPrintPreview
        html={open ? tenantStatementHtml({ tenant: acc.tenant, where: acc.where, rows: acc.rows, deposit: acc.deposit }, agency) : ''}
        name={`releve-compte-${acc.tenant.lastName.toLowerCase()}.html`}
        title="Relevé de compte locataire"
        sub={`${acc.tenant.firstName} ${acc.tenant.lastName} · solde ${acc.balance > 0.009 ? `${eur(acc.balance)} dû` : 'à jour'}`}
        open={open}
        onClose={() => setOpen(false)}
        extra={
          send ? (
            <Button size="sm" icon={<Send size={14} />} onClick={() => (postMessage(tenantId, 'locataire', { from: 'agence', type: 'info', text: `Votre relevé de compte au ${new Date(`${TODAY}T12:00:00`).toLocaleDateString('fr-FR')} : ${acc.balance > 0.009 ? `${acc.balance.toLocaleString('fr-FR')} € restent à régler` : 'votre compte est à jour'}.${ed(' Il est aussi dans « Mon compte ».', '')}`, date: TODAY, at: 'À l’instant', meta: { amount: Math.max(0, acc.balance), doc: 'Relevé de compte' } }), toast({ title: 'Relevé envoyé au locataire', description: ed('Dans son application · messagerie', 'Par e-mail') }), setOpen(false))}>
              Envoyer au locataire
            </Button>
          ) : undefined
        }
      />
    </>
  )
}

/** Relevé de gestion mensuel d'un propriétaire, pour le mois choisi (même présentation que le trimestriel et l'annuel). */
export function OwnerMonthButton({ ownerId, period = PERIOD, children, className }: { ownerId: string; period?: string; children?: ReactNode; className?: string }) {
  const input = useStatementInput()
  const owner = useStore((s) => s.owners.find((o) => o.id === ownerId))
  const agency = useStore((s) => s.agency)
  const done = useStore((s) => s.leaseTasksDone)
  const tenants = useStore((s) => s.tenants)
  const accts = useLotAccounts().byOwner(ownerId)
  const [open, setOpen] = useState(false)
  const html = useMemo(() => {
    if (!open || !owner) return ''
    // Mois en cours : le relevé complet (factures, appels de fonds, reversement) ; mois passé : recalculé à l'identique
    const m = ownerStatement(input, ownerId, period)
    return period === PERIOD ? ownerStatementHtml(owner, accts, agency, done, m.previousBalance + m.adjustmentsTotal) : ownerMonthStatementHtml(owner, accts, ownerMonthDetail(input, ownerId, period, tenants), period, agency, done)
  }, [open, owner, period, accts, agency, done, input, ownerId, tenants])
  if (!owner) return null
  const label = monthLabel(period)
  return (
    <>
      {children ? (
        <button onClick={() => setOpen(true)} className={className} data-testid="owner-month">
          {children}
        </button>
      ) : (
        <Button size="sm" icon={<FileText size={14} />} onClick={() => setOpen(true)} data-testid="owner-month">
          Relevé {/^[aeiouyéèh]/i.test(label) ? 'd’' : 'de '}{label}
        </Button>
      )}
      <HtmlPrintPreview html={html} name={`releve-gestion-${period}-${owner.name.replace(/[^\p{L}\d]+/gu, '-').toLowerCase()}.html`} title={`Relevé de gestion · ${label}`} sub={owner.name} open={open} onClose={() => setOpen(false)} />
    </>
  )
}

/** Relevé de gestion annuel d'un propriétaire (agence et espace propriétaire) : même présentation que le relevé du mois. */
export function OwnerYearButton({ ownerId, children, className }: { ownerId: string; children?: ReactNode; className?: string }) {
  const input = useStatementInput()
  const owner = useStore((s) => s.owners.find((o) => o.id === ownerId))
  const agency = useStore((s) => s.agency)
  const done = useStore((s) => s.leaseTasksDone)
  const accts = useLotAccounts().byOwner(ownerId)
  const [open, setOpen] = useState(false)
  const html = useMemo(() => {
    if (!open || !owner) return ''
    const months = [...new Set(input.echeances.map((e) => e.period).filter((p) => p.startsWith(YEAR) && p <= PERIOD))].sort()
    const detail = ownerPeriodDetail(input, ownerId, months)
    return ownerPeriodStatementHtml(owner, accts, detail, { kind: 'annee', label: `année ${YEAR}`, months, complete: PERIOD >= `${YEAR}-12` && TODAY > `${YEAR}-12-31` }, agency, done)
  }, [open, owner, input, ownerId, accts, agency, done])
  if (!owner) return null
  return (
    <>
      {children ? (
        <button onClick={() => setOpen(true)} className={className} data-testid="owner-year">
          {children}
        </button>
      ) : (
        <Button size="sm" icon={<CalendarCheck size={14} />} onClick={() => setOpen(true)} data-testid="owner-year">
          Relevé annuel {YEAR}
        </Button>
      )}
      <HtmlPrintPreview html={html} name={`releve-gestion-${YEAR}-${owner.name.replace(/[^\p{L}\d]+/gu, '-').toLowerCase()}.html`} title={`Relevé de gestion · année ${YEAR}`} sub={owner.name} open={open} onClose={() => setOpen(false)} />
    </>
  )
}

/** Dernier trimestre terminé à la date de la démo (ex. octobre 2026 → 3e trimestre 2026). */
export const LAST_QUARTER_MONTH = (() => {
  const q = quarterOf(PERIOD)
  const [y, m] = q.months[0].split('-').map(Number)
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
})()

/** Relevé de gestion trimestriel d'un propriétaire (agence et espace propriétaire). `period` = un mois du trimestre. */
export function OwnerQuarterButton({ ownerId, period = LAST_QUARTER_MONTH, children, className }: { ownerId: string; period?: string; children?: ReactNode; className?: string }) {
  const input = useStatementInput()
  const owner = useStore((s) => s.owners.find((o) => o.id === ownerId))
  const agency = useStore((s) => s.agency)
  const done = useStore((s) => s.leaseTasksDone)
  const accts = useLotAccounts().byOwner(ownerId)
  const [open, setOpen] = useState(false)
  // Le relevé trimestriel est établi à la fin du trimestre : toujours un trimestre terminé, avec ses 3 mois
  const qt = closedQuarter(period, PERIOD)
  const html = useMemo(() => {
    if (!open || !owner) return ''
    const known = new Set(input.echeances.map((e) => e.period))
    const months = qt.months.filter((p) => p <= PERIOD && known.has(p))
    const detail = ownerPeriodDetail(input, ownerId, months)
    return ownerPeriodStatementHtml(owner, accts, detail, { kind: 'trimestre', label: qt.label, months, complete: months.length === 3 && qt.months[2] < PERIOD }, agency, done)
  }, [open, owner, input, ownerId, accts, agency, done, qt.key])
  if (!owner) return null
  return (
    <>
      {children ? (
        <button onClick={() => setOpen(true)} className={className} data-testid="owner-quarter">
          {children}
        </button>
      ) : (
        <Button size="sm" icon={<CalendarCheck size={14} />} onClick={() => setOpen(true)} data-testid="owner-quarter">
          Relevé du {qt.label}
        </Button>
      )}
      <HtmlPrintPreview html={html} name={`releve-gestion-${qt.key}-${owner.name.replace(/[^\p{L}\d]+/gu, '-').toLowerCase()}.html`} title={`Relevé de gestion · ${qt.label}`} sub={owner.name} open={open} onClose={() => setOpen(false)} />
    </>
  )
}

/** Fin de mois › Clôturer : l'exercice, ses à-nouveaux et sa clôture (après décembre). */
export function YearEndCard({ compact }: { compact?: boolean } = {}) {
  const accts = useLotAccounts().all
  const leases = useStore((s) => s.leases)
  const settlements = useStore((s) => s.depositSettlements)
  const tenants = useStore((s) => s.tenants)
  const invoices = useStore((s) => s.invoices)
  const lines = useStore((s) => s.bankLines)
  const closedPeriods = useStore((s) => s.closedPeriods)
  const closedYears = useStore((s) => s.closedYears)
  const closeYear = useStore((s) => s.closeYear)
  const agency = useStore((s) => s.agency)
  const toast = useStore((s) => s.toast)
  const input = useStatementInput()
  const [open, setOpen] = useState(false)
  const closed = closedYears.includes(YEAR)
  const december = closedPeriods.includes(`${YEAR}-12`)
  const y = useMemo(() => yearEnd({ lots: accts.map((a) => ({ lot: a.lot, available: a.available })), leases, settlements, tenants, input, invoices, lines }), [accts, leases, settlements, tenants, input, invoices, lines])
  const monthsClosed = closedPeriods.filter((p) => p.startsWith(YEAR)).length
  const previewEl = <HtmlPrintPreview html={open ? yearEndHtml(YEAR, y, (lot) => lotName({ lot, building: accts.find((a) => a.lot.id === lot.id)?.building }), agency) : ''} name={`cloture-${YEAR}.html`} title={`Clôture ${YEAR} · à-nouveaux`} sub="Soldes repris sur l’exercice suivant" open={open} onClose={() => setOpen(false)} />
  if (compact)
    return (
      <section className="card p-5" data-testid="year-end">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[15px] font-bold">Exercice {YEAR}</h2>
          <span className={cn('rounded-full px-2.5 py-1 text-[12px] font-semibold', closed ? 'bg-[#e4f6ec] text-[#0f7a4a]' : 'bg-[#eef1f6] text-[#3a4356]')}>{closed ? 'Clôturé' : 'En cours'}</span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {[
            ['Comptes des lots', y.lotsTotal],
            ['Dépôts détenus', y.deposits],
          ].map(([k, v]) => (
            <div key={k as string} className="rounded-xl bg-[#f6f8fc] px-3 py-2.5">
              <div className="text-[12px] text-muted">{k}</div>
              <div className="num text-[15px] font-bold">{eur(v as number)}</div>
            </div>
          ))}
        </div>
        <button onClick={() => setOpen(true)} className="mt-3 text-[13px] font-semibold text-brand">
          Aperçu des à-nouveaux
        </button>
        {previewEl}
      </section>
    )
  return (
    <section className="card mt-5 p-6" data-testid="year-end">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-bold">Exercice {YEAR}</h2>
          <p className="mt-0.5 text-[14px] text-muted">{closed ? `Clôturé : les soldes sont repris au 1er janvier ${+YEAR + 1}.` : `${monthsClosed} mois clôturé${monthsClosed > 1 ? 's' : ''}. La clôture de l’exercice se fait après celle de décembre : elle verrouille l’année et reprend les soldes sur ${+YEAR + 1}.`}</p>
        </div>
        <span className={cn('rounded-full px-3 py-1 text-[12px] font-semibold', closed ? 'bg-ok-bg text-ok' : 'bg-mist text-muted')}>{closed ? 'Exercice clôturé' : 'Exercice en cours'}</span>
      </div>
      <div className="mt-4 grid gap-2 text-[13px] sm:grid-cols-4">
        {[
          ['Comptes des lots', y.lotsTotal],
          ['Dépôts de garantie', y.deposits],
          ['Locataires débiteurs', y.tenantsTotal],
          ['Fournisseurs à payer', y.suppliersTotal],
        ].map(([k, v]) => (
          <div key={k as string} className="rounded-xl bg-mist px-3 py-2">
            <div className="text-[12px] text-muted">{k}</div>
            <div className="num font-bold">{eur(v as number)}</div>
          </div>
        ))}
      </div>
      {Math.abs(y.suspense) > 0.009 && <p className="mt-2 text-[13px] text-warn">Compte d’attente : {eur(y.suspense, true)} de mouvements non affectés, à régulariser avant la clôture.</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button size="sm" icon={<FileText size={14} />} onClick={() => setOpen(true)}>
          Aperçu des à-nouveaux
        </Button>
        {!closed && (
          <Button size="sm" variant={december ? 'brand' : 'ghost'} icon={<Lock size={14} />} disabled={!december && !DEMO_MODE} onClick={() => (closeYear(YEAR), toast({ title: `Exercice ${YEAR} clôturé`, description: `À-nouveaux repris au 1er janvier ${+YEAR + 1}${december ? '' : ' · clôture anticipée (démonstration)'}` }))}>
            {december ? `Clôturer l’exercice ${YEAR}` : 'Simuler la clôture de l’exercice (démo)'}
          </Button>
        )}
      </div>
      <HtmlPrintPreview html={open ? yearEndHtml(YEAR, y, (lot) => lotName({ lot, building: accts.find((a) => a.lot.id === lot.id)?.building }), agency) : ''} name={`cloture-${YEAR}.html`} title={`Clôture ${YEAR} · à-nouveaux`} sub="Soldes repris sur l’exercice suivant" open={open} onClose={() => setOpen(false)} />
    </section>
  )
}
