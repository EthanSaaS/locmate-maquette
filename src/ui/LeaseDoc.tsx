import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AGENCY, addMonths } from '../data/seed'
import { regimeMeta } from '../lib/status'
import type { Building, Lot, Owner, Regime } from '../data/types'
import { eur, fmtDate } from '../lib/format'
import { euroWords } from '../lib/words'
import { cn, Symbol } from './kit'

export interface LeaseDocData {
  ref?: string
  regime: Regime | null
  lot?: Lot
  building?: Building
  owner?: Owner
  tenant: { civility?: string; firstName?: string; lastName?: string; birthDate?: string; birthPlace?: string; nationality?: string; docNumber?: string }
  start?: string
  months?: number
  rent?: number
  charges?: number
  deposit?: number
  paymentDay?: number
  clauses?: { id: string; title: string; body: string }[]
}

function F({ v }: { v?: ReactNode }) {
  const [flash, setFlash] = useState(false)
  const prev = useRef(v)
  useEffect(() => {
    if (prev.current !== v && v) {
      setFlash(true)
      const t = setTimeout(() => setFlash(false), 1200)
      prev.current = v
      return () => clearTimeout(t)
    }
    prev.current = v
  }, [v])
  if (v === undefined || v === null || v === '' || v === 0) return <span className="inline-block h-[14px] w-16 translate-y-[2px] rounded-[4px] bg-frost align-baseline" />
  return <span className={cn('rounded-[3px] px-[2px] font-semibold text-navy', flash && 'flash')}>{v}</span>
}

function Art({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h3 className="mb-2 text-[10px] font-bold tracking-[0.12em] text-brand uppercase">
        {n}. {title}
      </h3>
      <div className="space-y-2">{children}</div>
    </section>
  )
}

export function LeaseDoc({ d, className }: { d: LeaseDocData; className?: string }) {
  const end = d.start && d.months ? addMonths(d.start, d.months) : undefined
  const o = d.owner
  const t = d.tenant
  const tenantName = t.lastName ? `${t.civility ?? ''} ${t.firstName ?? ''} ${t.lastName.toUpperCase()}`.trim() : undefined
  return (
    <div className={cn('relative mx-auto w-full max-w-[600px] overflow-hidden rounded-[18px] bg-white text-[12.5px] leading-[1.7] text-body shadow-[0_30px_80px_-30px_rgba(10,79,224,0.35)] ring-1 ring-line', className)}>
      <div className="h-1 bg-gradient-to-r from-electric via-brand to-sky" />
      <div className="px-10 pt-8 pb-10 sm:px-12">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Symbol size={28} />
            <div className="text-[10.5px] leading-tight text-muted">
              <div className="font-semibold text-ink">{AGENCY.legal}</div>
              {AGENCY.address}
            </div>
          </div>
          <div className="text-right text-[10.5px] text-muted">
            {d.ref ?? 'Brouillon'}
            <br />
            Modèle de démonstration
          </div>
        </div>

        <div className="mt-8">
          <div className="text-[10.5px] font-semibold tracking-[0.14em] text-muted uppercase">Principauté de Monaco</div>
          <h2 className="mt-1.5 text-[24px] leading-tight font-bold tracking-[-0.02em] text-ink">Contrat de location</h2>
          <div className="mt-2 inline-flex rounded-full bg-frost px-3 py-1 text-[11px] font-semibold text-electric">{d.regime ? regimeMeta[d.regime].label : 'Régime à choisir'}</div>
        </div>

        <Art n={1} title="Les parties">
          <p>
            <span className="text-muted">Bailleur · </span>
            {o ? (
              <>
                <F v={o.name} />
                {o.kind === 'societe' ? <>, représentée par <F v={o.representative} /></> : null}, demeurant <F v={o.address} />, représenté par {AGENCY.legal}.
              </>
            ) : (
              <F />
            )}
          </p>
          <p>
            <span className="text-muted">Locataire · </span>
            <F v={tenantName} />, né(e) le <F v={t.birthDate ? fmtDate(t.birthDate, 'long') : undefined} /> à <F v={t.birthPlace} />, de nationalité <F v={t.nationality?.toLowerCase()} />, pièce d’identité n° <F v={t.docNumber} />.
          </p>
        </Art>

        <Art n={2} title="Le logement">
          <p>
            Appartement de type <F v={d.lot?.type.toLowerCase()} /> d’environ <F v={d.lot ? `${d.lot.surface} m²` : undefined} />, au <F v={d.lot ? `${d.lot.floor}e étage` : undefined} /> de l’immeuble <F v={d.building?.name} />, <F v={d.building ? `${d.building.address}, Monaco` : undefined} />, lot <F v={d.lot?.number} />
            {d.lot && d.lot.annexes.length > 0 && (
              <>
                , avec <F v={d.lot.annexes.join(' et ').toLowerCase()} />
              </>
            )}
            .
          </p>
        </Art>

        <Art n={3} title="Durée">
          <p>
            <F v={d.months ? `${d.months} mois` : undefined} /> à compter du <F v={d.start ? fmtDate(d.start, 'long') : undefined} />, jusqu’au <F v={end ? fmtDate(end, 'long') : undefined} />.
          </p>
        </Art>

        <Art n={4} title="Loyer et charges">
          <p>
            Loyer mensuel de <F v={d.rent ? eur(d.rent) : undefined} />
            {d.rent ? <span className="text-muted"> ({euroWords(d.rent)})</span> : null}, payable le <F v={d.paymentDay ? (d.paymentDay === 1 ? '1er' : String(d.paymentDay)) : undefined} /> de chaque mois, plus une provision sur charges de <F v={d.charges ? eur(d.charges) : undefined} />.
          </p>
        </Art>

        <Art n={5} title="Dépôt de garantie">
          <p>
            <F v={d.deposit ? eur(d.deposit) : undefined} />
            {d.deposit ? <span className="text-muted"> ({euroWords(d.deposit)})</span> : null}, versé à la signature.
          </p>
        </Art>

        {d.clauses && d.clauses.length > 0 && (
          <Art n={6} title="Conditions particulières">
            {d.clauses.map((c) => (
              <p key={c.id}>
                <span className="font-semibold text-ink">{c.title}.</span> {c.body}
              </p>
            ))}
          </Art>
        )}

        <div className="mt-10 grid grid-cols-2 gap-8 text-[10.5px] text-muted">
          <div>
            Le bailleur
            <div className="mt-8 h-px bg-line-strong" />
          </div>
          <div>
            Le locataire
            <div className="mt-8 h-px bg-line-strong" />
          </div>
        </div>
        <p className="mt-8 text-center text-[10px] text-faint">Modèle fictif sans valeur juridique · à valider par un professionnel du droit monégasque.</p>
      </div>
    </div>
  )
}
