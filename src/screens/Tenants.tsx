/**
 * Locataires : même principe que les propriétaires. Liste en tableau avec recherche,
 * fiche avec coordonnées modifiables, documents importables, compte et quittances.
 */
import { Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { tenantBalance } from '../lib/finance'
import { eur, fmtDate } from '../lib/format'
import { useStore } from '../store/store'
import { Avatar, Button, Seg, Status } from '../ui/kit'
import { ContactsCard, PartyDocuments } from '../ui/PartyCards'
import { Page, PageHead } from '../ui/Shell'
import { TenantAccountSheet } from '../ui/TenantAccount'

const LIVE = ['actif', 'preavis', 'signature']

export function Tenants() {
  const nav = useNavigate()
  const tenants = useStore((s) => s.tenants)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const leases = useStore((s) => s.leases)
  const echeances = useStore((s) => s.echeances)
  const [q, setQ] = useState('')
  const [f, setF] = useState('tous')
  const rows = useMemo(() => {
    const n = (x: string) => x.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    return tenants
      .map((t) => {
        const lot = lots.find((l) => l.id === t.lotId)
        const b = lot && buildings.find((x) => x.id === lot.buildingId)
        const lease = leases.find((l) => l.tenantId === t.id && LIVE.includes(l.status))
        return { t, lot, place: lot && b ? `${b.name} · ${lot.number}` : '', lease, due: tenantBalance(echeances, t.id) }
      })
      .filter(({ t, place, due }) => (f === 'tous' || (f === 'retard' ? due > 0.01 : due <= 0.01)) && (!q || n(`${t.firstName} ${t.lastName} ${t.email} ${t.phone} ${place}`).includes(n(q))))
      .sort((a, b) => a.t.lastName.localeCompare(b.t.lastName))
  }, [tenants, lots, buildings, leases, echeances, q, f])
  const late = tenants.filter((t) => tenantBalance(echeances, t.id) > 0.01).length
  const cols = 'md:grid-cols-[1.4fr_1.3fr_1.4fr_0.7fr_0.8fr]'
  return (
    <Page>
      <PageHead title="Locataires" subtitle={`${tenants.length} locataires · ${late} avec un solde dû.`} />
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[260px] flex-1">
          <Search size={15} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-faint" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom, e-mail, téléphone, bien…" className="h-10 w-full rounded-xl border border-[#dfe4ee] bg-white pr-4 pl-10 text-[14px] outline-none placeholder:text-faint focus:border-brand" data-testid="tenants-search" />
        </div>
        <Seg value={f} onChange={setF} items={[{ value: 'tous', label: 'Tous' }, { value: 'ajour', label: 'À jour' }, { value: 'retard', label: `Solde dû · ${late}` }]} />
      </div>
      <div className="card mt-4 overflow-hidden">
        <div className={`hidden gap-4 border-b border-[#eef1f6] px-6 py-3 text-[12px] font-semibold text-[#6b7487] md:grid ${cols}`}>
          <span>Locataire</span>
          <span>Bien</span>
          <span>Contact</span>
          <span className="text-right">Loyer</span>
          <span>Situation</span>
        </div>
        {rows.map(({ t, place, lease, lot, due }) => (
          <button key={t.id} onClick={() => nav(`/locataires/${t.id}`)} className={`grid w-full grid-cols-[1fr_auto] items-center gap-4 border-b border-[#f1f3f8] px-6 py-3 text-left last:border-0 hover:bg-frost/40 ${cols}`} data-testid="tenant-row">
            <span className="flex min-w-0 items-center gap-3">
              <Avatar name={`${t.firstName} ${t.lastName}`} hue={t.hue} size={34} />
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-semibold">
                  {t.firstName} {t.lastName}
                </span>
                <span className="block truncate text-[12.5px] text-muted">{t.profession || '—'}</span>
              </span>
            </span>
            <span className="hidden truncate text-[14px] text-body md:block">{place || '—'}</span>
            <span className="hidden min-w-0 md:block">
              <span className="block truncate text-[13.5px]">{t.email || '—'}</span>
              <span className="block truncate text-[12.5px] text-muted">{t.phone}</span>
            </span>
            <span className="num hidden text-right text-[14px] font-semibold md:block">{lease ? eur(lease.rent + lease.charges) : lot ? eur(lot.rent) : '—'}</span>
            <span>{due > 0.01 ? <Status tone="crit">Dû {eur(due)}</Status> : <Status tone="ok">À jour</Status>}</span>
          </button>
        ))}
        {!rows.length && <div className="py-14 text-center text-[15px] text-muted">Aucun locataire ne correspond.</div>}
      </div>
    </Page>
  )
}

export function TenantPage() {
  const { id } = useParams()
  const nav = useNavigate()
  const t = useStore((s) => s.tenants.find((x) => x.id === id))
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const owners = useStore((s) => s.owners)
  const leases = useStore((s) => s.leases)
  const echeances = useStore((s) => s.echeances)
  const updateTenant = useStore((s) => s.updateTenant)
  const [account, setAccount] = useState(false)
  if (!t) return <Page>Locataire introuvable.</Page>
  const lot = lots.find((l) => l.id === t.lotId)
  const b = lot && buildings.find((x) => x.id === lot.buildingId)
  const owner = lot && owners.find((o) => o.id === lot.ownerId)
  const lease = leases.find((l) => l.tenantId === t.id && LIVE.includes(l.status))
  const due = tenantBalance(echeances, t.id)
  const name = `${t.firstName} ${t.lastName}`
  return (
    <Page>
      <div className="mb-4 flex items-center gap-1 text-[12.5px] text-muted">
        <button onClick={() => nav('/locataires')} className="hover:text-ink">
          Locataires
        </button>
        <span>›</span>
        <span className="font-semibold text-ink">{name}</span>
      </div>
      <div className="mb-5 flex flex-wrap items-center gap-5 rounded-[28px] border border-white bg-[linear-gradient(120deg,#ffffff_0%,#f3f7ff_45%,#e3ecff_100%)] p-6 shadow-[0_20px_50px_-30px_rgba(10,79,224,0.35)]">
        <Avatar name={name} hue={t.hue} size={52} />
        <div className="min-w-0 flex-1">
          <h1 className="text-[28px] leading-tight font-extrabold tracking-[-0.035em]">
            {t.civility} {name}
          </h1>
          <div className="text-[13px] text-muted">
            {lot && b ? (
              <button onClick={() => nav(`/biens/${lot.id}`)} className="hover:text-brand">
                {b.name} · {lot.number}
              </button>
            ) : (
              'Sans logement en cours'
            )}
            {owner ? ` · propriétaire ${owner.name}` : ''}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setAccount(true)} data-testid="tenant-account">
            Compte et quittances
          </Button>
          <Button variant="brand" onClick={() => nav(`/messages?t=${t.id}`)}>
            Envoyer un message
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ['Loyer + charges', lease ? eur(lease.rent + lease.charges) : lot ? eur(lot.rent) : '—', lease ? `bail ${lease.ref}` : 'pas de bail en cours'],
          ['Solde', due > 0.01 ? eur(due) : '0 €', due > 0.01 ? 'dû à ce jour' : 'à jour'],
          ['Bail', lease ? `jusqu’au ${fmtDate(lease.end)}` : '—', lease ? `depuis le ${fmtDate(lease.start)}` : ''],
          ['Assurance habitation', t.insuranceExpiry ? fmtDate(t.insuranceExpiry) : '—', t.insuranceExpiry && t.insuranceExpiry < '2026-10-15' ? 'expirée' : 'date d’échéance'],
        ].map(([k, v, d]) => (
          <div key={k} className="card p-4">
            <div className="text-[13px] text-muted">{k}</div>
            <div className="num mt-1 text-[22px] font-extrabold tracking-[-0.025em]">{v}</div>
            <div className="text-[12.5px] text-muted">{d}</div>
          </div>
        ))}
      </div>

      <div className="mt-5 grid items-start gap-5 md:grid-cols-2">
        <ContactsCard
          fields={[
            { key: 'email', label: 'E-mail', value: t.email, type: 'email' },
            { key: 'phone', label: 'Téléphone', value: t.phone, type: 'tel' },
            { key: 'address', label: 'Adresse avant l’entrée', value: t.address ?? '' },
            { key: 'profession', label: 'Profession', value: t.profession },
            { key: 'employer', label: 'Employeur', value: t.employer },
          ]}
          onSave={(p) => updateTenant(t.id, p)}
        />
        <PartyDocuments tenantId={t.id} lotId={t.lotId ?? undefined} />
      </div>
      <TenantAccountSheet tenantId={account ? t.id : null} onClose={() => setAccount(false)} />
    </Page>
  )
}
