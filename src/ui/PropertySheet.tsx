/**
 * Fiche du bien : formulaire guidé en sections repliables, enregistré à chaque modification,
 * avec l'indicateur de complétude, la liste cliquable de ce qui manque et l'accès à la création du bail.
 * Les champs affichés et leurs obligations viennent de la configuration du secteur (domain/sheet.ts).
 */
import { ed } from '../lib/edition'
import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, Check, ChevronDown, Copy, ExternalLink, FileSignature, FileText, Plus, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { TODAY } from '../data/seed'
import type { Lot } from '../data/types'
import { noticeDates } from '../domain/lease'
import { nextRevision } from '../lib/leaseTasks'
import { MANDATE_LABEL, type MandateType } from '../domain/property'
import { MANDATE_KIND_LABEL, MANDATE_STATUS_LABEL, fmtPct, isValid, ownersLabel, type LotMandate } from '../domain/onboarding'
import { partyRows, saveLotParty, useLotParties } from '../domain/party'
import { OwnerCard } from '../screens/NewProperty'
import { FIELDS, SECTIONS, SECTORS, SHEET_KIND_LABEL, docFields, evaluateSheet, compositionText, matchDoc, suggestRef, type PropertySheet, type SectionId, type SheetCtx, type SheetItem, type SheetKind, type SheetResult, type SheetFinance } from '../domain/sheet'
import { eur, fmtDate } from '../lib/format'
import { leaseStatusMeta } from '../lib/status'
import { useCan, useStore } from '../store/store'
import { Bar, Button, Dialog, Input, Select, Status, Textarea, cn } from './kit'
import { AddDocumentDialog } from './LotTabs'

const ACTIVE = new Set(['actif', 'preavis', 'signature'])

/** Contexte et résultat de la fiche d'un bien (sélecteurs simples, calcul mémorisé). */
export function useSheet(lotId: string | undefined): { ctx: SheetCtx; res: SheetResult } | null {
  const lot = useStore((s) => s.lots.find((l) => l.id === lotId))
  const building = useStore((s) => s.buildings.find((b) => b.id === lot?.buildingId))
  const owner = useStore((s) => s.owners.find((o) => o.id === lot?.ownerId))
  const mandate = useStore((s) => s.mandates.find((m) => m.ownerId === lot?.ownerId))
  const agency = useStore((s) => s.agency)
  const lease = useStore((s) => s.leases.find((l) => l.id === lot?.leaseId && ACTIVE.has(l.status)))
  const lots = useStore((s) => s.lots)
  const documents = useStore((s) => s.documents)
  const config = useStore((s) => s.sectorConfig)
  return useMemo(() => {
    if (!lot || !building) return null
    const ctx: SheetCtx = { lot, building, owner, mandate, agency, lease, lots, docs: documents.filter((d) => d.lotId === lot.id), config }
    return { ctx, res: evaluateSheet(ctx) }
  }, [lot, building, owner, mandate, agency, lease, lots, documents, config])
}

const sectionOf = (id: string): SectionId => (id.startsWith('doc:') ? 'documents' : FIELDS.find((f) => f.id === id)?.section ?? 'identification')

// ── Accès au bail ──────────────────────────────────────────────────
/** Bouton « Lancer un parcours locatif » : actif seulement si la fiche est prête et que le secteur dispose d'un modèle. */
export function LeaseCta({ lotId, res, onJump, size = 'md', importing }: { lotId: string; res: SheetResult; onJump: (id: string) => void; size?: 'md' | 'lg' | 'sm'; importing?: boolean }) {
  const nav = useNavigate()
  const canLease = useCan('lease_generation')
  if (!canLease)
    return (
      <Button variant="brand" size={size} icon={<FileSignature size={16} />} onClick={() => nav('/import')}>
        Importer le bail signé
      </Button>
    )
  if (res.gate === 'no_template')
    return (
      <div className="flex flex-wrap items-center gap-2" data-testid="no-template">
        <span className="rounded-2xl bg-warn-bg px-4 py-2.5 text-[14px] font-semibold text-warn">Modèle de bail non disponible pour ce secteur</span>
        <Button size={size === 'lg' ? 'md' : size} variant="ghost" onClick={() => nav('/import')}>
          Enregistrer un bail déjà signé
        </Button>
      </div>
    )
  if (res.gate === 'no_sector')
    return (
      <Button size={size} icon={<AlertTriangle size={16} />} onClick={() => onJump('sector')} data-testid="lease-cta-blocked">
        Choisir le secteur pour lancer le parcours locatif
      </Button>
    )
  if (res.gate === 'not_ready')
    return (
      <Button size={size} icon={<FileSignature size={16} />} onClick={() => onJump(res.leaseMissing[0]?.id ?? 'sector')} data-testid="lease-cta-blocked">
        Compléter la fiche pour lancer le parcours locatif
      </Button>
    )
  return (
    <Button variant="brand" size={size} icon={<FileSignature size={16} />} onClick={() => nav(importing ? `/bail?lot=${lotId}&import=1` : `/parcours-locatif?lot=${lotId}`)} data-testid="lease-cta">
      {importing ? 'Reprendre le bail importé' : 'Lancer un parcours locatif'}
    </Button>
  )
}

// ── Indicateur de complétude ───────────────────────────────────────
export function SheetStatus({ lotId, res, onJump, importing }: { lotId: string; res: SheetResult; onJump: (id: string) => void; importing?: boolean }) {
  const [all, setAll] = useState(false)
  const list = res.missing.slice().sort((a, b) => rank(a) - rank(b))
  const shown = all ? list : list.slice(0, 6)
  return (
    <section className="card p-5" data-testid="sheet-status">
      <div className="text-[15px] font-bold" data-testid="sheet-pct">
        Fiche complète à {res.pct} %
      </div>
      <Bar value={res.pct} tone={res.pct === 100 ? 'ok' : 'brand'} className="mt-2.5" />
      <div className="mt-1.5 text-[12px] text-faint">Chaque modification est enregistrée automatiquement.</div>
      <div className={cn('mt-4 flex items-start gap-2.5 rounded-2xl px-3.5 py-3 text-[14px]', res.ready ? 'bg-ok-bg/70' : 'bg-mist')} data-testid="lease-ready">
        <span className={cn('mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full', res.ready ? 'bg-ok text-white' : 'border border-line-strong bg-white')}>{res.ready && <Check size={12} strokeWidth={3} />}</span>
        <div className="min-w-0">
          <div className="font-semibold">{res.ready ? 'Prêt pour le parcours locatif' : 'Pas encore prêt pour le parcours locatif'}</div>
          <div className="text-[13px] text-muted">
            {res.ready ? (res.template ? `Modèle : ${res.template === 'CIM-2025' ? 'bail CIM 2025' : res.template}` : 'Aucun modèle de bail pour ce secteur') : `${res.leaseMissing.length} point${res.leaseMissing.length > 1 ? 's' : ''} à régler pour le bail`}
          </div>
        </div>
      </div>
      <div className="mt-3">
        <LeaseCta lotId={lotId} res={res} onJump={onJump} importing={importing} />
      </div>
      {list.length > 0 && (
        <div className="mt-5">
          <div className="mb-1.5 text-[13px] font-semibold text-muted">Ce qui manque</div>
          <div className="divide-y divide-line" data-testid="sheet-missing">
            {shown.map((i) => (
              <button key={i.id} onClick={() => onJump(i.id)} className="flex w-full items-start gap-2 py-2 text-left text-[13px] hover:text-brand">
                <span className={cn('mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full', i.status === 'error' ? 'bg-crit' : res.leaseMissing.includes(i) ? 'bg-warn' : 'bg-line-strong')} />
                <span className="min-w-0 flex-1">
                  {i.msg ?? i.label}
                  {i.bail && <span className="ml-1.5 text-[12px] font-semibold text-brand">bail</span>}
                </span>
              </button>
            ))}
          </div>
          {list.length > 6 && (
            <button onClick={() => setAll(!all)} className="mt-1 text-[13px] font-semibold text-brand">
              {all ? 'Réduire' : `Voir les ${list.length} points`}
            </button>
          )}
        </div>
      )}
    </section>
  )
}
const rank = (i: SheetItem) => (i.status === 'error' ? 0 : i.state === 'required' && i.bail ? 1 : i.state === 'required' ? 2 : i.status === 'incomplete' ? 3 : 4)

// ── La fiche ───────────────────────────────────────────────────────
export function PropertySheetTab({ lotId, jump, importing }: { lotId: string; jump?: { id: string; n: number } | null; importing?: boolean }) {
  const data = useSheet(lotId)
  const first = data?.res.items.find((i) => i.status !== 'ok' && (i.state === 'required' || i.status === 'error'))?.section ?? 'identification'
  const [open, setOpen] = useState<Set<SectionId>>(() => new Set([first]))
  const [flash, setFlash] = useState<string | null>(null)
  const [dup, setDup] = useState(false)
  const go = (id: string) => {
    const sec = sectionOf(id)
    setOpen((o) => new Set(o).add(sec))
    setFlash(id)
    setTimeout(() => document.getElementById(`pf-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 260)
    setTimeout(() => setFlash((f) => (f === id ? null : f)), 2200)
  }
  useEffect(() => {
    if (jump) go(jump.id)
  }, [jump?.n]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!data) return null
  const { ctx, res } = data
  const toggle = (id: SectionId) => setOpen((o) => (o.has(id) ? (o.delete(id), new Set(o)) : new Set(o).add(id)))
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]" data-testid="property-sheet">
      <div className="space-y-3 lg:order-1">
        {!res.sector && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-warn/30 bg-warn-bg/60 px-5 py-4 text-[14px]" data-testid="sector-missing">
            <AlertTriangle size={17} className="text-warn" />
            <span className="min-w-0 flex-1">
              <b>Secteur à compléter.</b> Le bien reste utilisable ({ed('loyers, comptabilité, incidents', 'loyers, comptabilité')}), mais aucun bail ne peut être généré tant que le secteur n’est pas choisi.
            </span>
            <Button size="sm" onClick={() => go('sector')}>
              Choisir le secteur
            </Button>
          </div>
        )}
        {SECTIONS.map((s) => {
          const b = res.bySection[s.id]
          if (!b.total && s.id !== 'documents') return null
          const isOpen = open.has(s.id)
          return (
            <section key={s.id} className="card overflow-hidden" data-testid={`sheet-section-${s.id}`}>
              <button onClick={() => toggle(s.id)} className="flex w-full items-center gap-3 px-5 py-4 text-left hover:bg-frost/30" aria-expanded={isOpen}>
                <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-bold', b.done === b.total ? 'bg-ok text-white' : b.issues ? 'bg-warn-bg text-warn' : 'bg-frost text-electric')}>{b.done === b.total ? <Check size={14} strokeWidth={3} /> : SECTIONS.indexOf(s) + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-bold">{s.title}</span>
                  <span className="block text-[13px] text-muted">{s.help}</span>
                </span>
                <span className="num shrink-0 text-[13px] font-semibold text-muted">
                  {b.done} / {b.total}
                </span>
                <ChevronDown size={17} className={cn('shrink-0 text-faint transition', isOpen && 'rotate-180')} />
              </button>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
                    <div className="border-t border-line px-5 pt-4 pb-5">
                      <SectionBody id={s.id} ctx={ctx} res={res} flash={flash} />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>
          )
        })}
        <Situation ctx={ctx} />
        <History lot={ctx.lot} />
      </div>
      <div className="order-first space-y-3 lg:sticky lg:top-24 lg:order-2">
        <SheetStatus lotId={lotId} res={res} onJump={go} importing={importing} />
        <button onClick={() => setDup(true)} className="card flex w-full items-center gap-3 px-5 py-4 text-left text-[14px] hover:bg-frost/30" data-testid="duplicate-sheet">
          <Copy size={16} className="text-brand" />
          <span className="min-w-0 flex-1">
            <b>Dupliquer pour un autre lot</b>
            <span className="block text-[12px] text-muted">Même immeuble : seuls les numéros changent</span>
          </span>
        </button>
      </div>
      <DuplicateDialog lot={ctx.lot} open={dup} onClose={() => setDup(false)} />
    </div>
  )
}

// ── Champs ─────────────────────────────────────────────────────────
type Ed = (p: Parameters<ReturnType<typeof useStore.getState>['editProperty']>[1]) => void
function useEd(lotId: string): Ed {
  const editProperty = useStore((s) => s.editProperty)
  return (p) => editProperty(lotId, p)
}

function Fld({ id, res, flash, children, label, wide, note }: { id: string; res: SheetResult; flash: string | null; children: ReactNode; label?: string; wide?: boolean; note?: ReactNode }) {
  const it = res.items.find((i) => i.id === id)
  if (!it) return null
  const bad = it.status === 'error' || it.status === 'incomplete'
  const help = FIELDS.find((f) => f.id === id)?.help
  return (
    <div id={`pf-${id}`} className={cn('rounded-2xl p-2 transition-colors duration-500', wide && 'sm:col-span-2', flash === id && 'bg-frost ring-2 ring-brand/40')} data-field={id}>
      <div className="mb-1.5 flex flex-wrap items-center gap-1.5 text-[13px] font-medium text-muted">
        <span className="text-body">{label ?? it.label}</span>
        {it.state === 'required' && <span className="text-crit">*</span>}
        {it.bail && <span className="rounded-full bg-frost px-1.5 py-px text-[10.5px] font-semibold text-electric">bail</span>}
        {it.status === 'ok' && <Check size={12} className="text-ok" strokeWidth={3} />}
      </div>
      {children}
      {help && <div className="mt-1.5 text-[12px] leading-snug text-faint">{help}</div>}
      {note && <div className="mt-1.5 text-[12px] leading-snug text-muted">{note}</div>}
      {bad && it.msg && <div className="mt-1.5 text-[12px] font-semibold text-crit">{it.msg}</div>}
    </div>
  )
}
function Pick({ on, onClick, children, className }: { on: boolean; onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button type="button" onClick={onClick} className={cn('h-10 rounded-xl border px-3 text-[13px] font-semibold transition', on ? 'border-brand bg-frost text-electric' : 'border-line bg-white text-body hover:border-line-strong', className)}>
      {children}
    </button>
  )
}
/** Ligne « Mandat » : type, durée, fin, honoraires et statut du mandat établi ou importé avec le bien. */
/** Identité complète des propriétaires du bien (source unique : leurs fiches propriétaire), modifiable sur place. */
function LotPartiesBlock({ lot }: { lot: Lot }) {
  const parties = useLotParties(lot)
  const [edit, setEdit] = useState<number | null>(null)
  if (!parties.length) return null
  return (
    <div className="mt-3 space-y-2" data-testid="lot-parties">
      {parties.map((p, i) =>
        edit === i ? (
          <div key={i}>
            <OwnerCard o={p.identity} i={i} n={parties.length} kind="own" title={parties.length > 1 ? `Propriétaire ${i + 1}` : 'Le propriétaire'} onChange={(x) => saveLotParty(lot, i, { ...p.identity, ...x })} />
            <Button size="sm" className="mt-2" onClick={() => setEdit(null)}>
              Terminé
            </Button>
          </div>
        ) : (
          <div key={i} className="rounded-xl bg-mist px-3 py-2.5 text-[13px]" data-testid={`lot-party-${i}`}>
            <div className="flex items-center justify-between gap-2">
              <b className="text-[13px] tracking-wide text-muted uppercase">{parties.length > 1 ? `Propriétaire ${i + 1} · ${p.part} %` : 'Identité du propriétaire'}</b>
              <button onClick={() => setEdit(i)} className="text-[13px] font-semibold text-brand">
                Modifier
              </button>
            </div>
            <div className="mt-1 grid gap-x-4 gap-y-0.5 sm:grid-cols-2">
              {partyRows(p.identity, (d) => fmtDate(d, 'long')).map(([k, v], j) => (
                <div key={j} className="flex justify-between gap-3">
                  <span className="text-muted">{k}</span>
                  <span className="text-right font-semibold">{v || <span className="text-warn">à renseigner</span>}</span>
                </div>
              ))}
            </div>
          </div>
        ),
      )}
    </div>
  )
}

function LotMandateLine({ m, onSigned }: { m: LotMandate; onSigned: () => void }) {
  const ok = isValid(m.fin)
  return (
    <div className="mb-1 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-mist px-3 py-2.5 text-[13px]" data-testid="lot-mandate">
      <span>
        <span className="text-muted">Type</span> <b>{MANDATE_KIND_LABEL[m.type]}</b>
      </span>
      <span>
        <span className="text-muted">Durée</span> <b>{m.duree ? `${m.duree} an${m.duree > 1 ? 's' : ''}` : '—'}</b>
      </span>
      <span>
        <span className="text-muted">Fin</span> <b>{fmtDate(m.fin)}</b>
      </span>
      <span>
        <span className="text-muted">Honoraires</span> <b>{m.honoraires != null ? `${m.honoraires} %` : '—'}</b>
      </span>
      <Status tone={!ok ? 'crit' : m.statut === 'envoye' ? 'warn' : 'ok'}>{ok ? MANDATE_STATUS_LABEL[m.statut] : 'Expiré'}</Status>
      {m.fichier && <span className="truncate text-muted">{m.fichier}</span>}
      {m.statut === 'envoye' && (
        <button onClick={onSigned} className="text-[13px] font-semibold text-brand" data-testid="mandate-signed">
          Marquer comme signé (démo)
        </button>
      )}
    </div>
  )
}
function YesNo({ value, onChange, yes = 'Oui', no = 'Non' }: { value: boolean | undefined; onChange: (v: boolean) => void; yes?: string; no?: string }) {
  return (
    <div className="flex gap-1.5">
      <Pick on={value === true} onClick={() => onChange(true)} className="min-w-[64px]">
        {yes}
      </Pick>
      <Pick on={value === false} onClick={() => onChange(false)} className="min-w-[64px]">
        {no}
      </Pick>
    </div>
  )
}
function Multi({ options, value, onChange, none = 'Aucun' }: { options: string[]; value: string[] | undefined; onChange: (v: string[]) => void; none?: string }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = !!value?.includes(o)
        return (
          <Pick key={o} on={on} onClick={() => onChange(on ? value!.filter((x) => x !== o) : [...(value ?? []), o])} className="h-9">
            {o}
          </Pick>
        )
      })}
      <Pick on={Array.isArray(value) && value.length === 0} onClick={() => onChange([])} className="h-9">
        {none}
      </Pick>
    </div>
  )
}
const num = (v: string) => (v === '' ? undefined : +v)
/** Champ texte « bloc », « escalier » : vide = non renseigné ; « Aucun » = réponse explicite. */
function TextOrNone({ value, onChange, placeholder, label }: { value: string | undefined; onChange: (v: string | undefined) => void; placeholder: string; label: string }) {
  return (
    <div className="flex gap-1.5">
      <Input value={value ?? ''} onChange={(e) => onChange(e.target.value || undefined)} placeholder={placeholder} aria-label={label} className="h-10" />
      <Pick on={value === ''} onClick={() => onChange('')} className="shrink-0">
        Aucun
      </Pick>
    </div>
  )
}
const Grid = ({ children }: { children: ReactNode }) => <div className="grid gap-x-3 gap-y-1 sm:grid-cols-2">{children}</div>
function Others({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="mt-3 rounded-2xl bg-mist/70">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center justify-between px-4 py-3 text-[13px] font-semibold text-body">
        Autres informations (hors bail)
        <ChevronDown size={15} className={cn('transition', open && 'rotate-180')} />
      </button>
      {open && <div className="px-2 pb-3">{children}</div>}
    </div>
  )
}

function SectionBody({ id, ctx, res, flash }: { id: SectionId; ctx: SheetCtx; res: SheetResult; flash: string | null }) {
  const p = { res, flash }
  if (id === 'identification') return <Identification ctx={ctx} {...p} />
  if (id === 'immeuble') return <Immeuble ctx={ctx} {...p} />
  if (id === 'composition') return <Composition ctx={ctx} {...p} />
  if (id === 'annexes') return <Annexes ctx={ctx} {...p} />
  if (id === 'etat') return <Etat ctx={ctx} {...p} />
  if (id === 'gestion') return <Gestion ctx={ctx} {...p} />
  if (id === 'finance') return <Finance ctx={ctx} {...p} />
  return <Documents ctx={ctx} {...p} />
}
type SP = { ctx: SheetCtx; res: SheetResult; flash: string | null }

function Identification({ ctx, res, flash }: SP) {
  const ed = useEd(ctx.lot.id)
  const nav = useNavigate()
  const s = ctx.lot.sheet ?? {}
  const sector = res.sector
  const statusOptions: Lot['status'][] = ['vacant', 'travaux', 'vente']
  return (
    <>
      <Fld id="sector" {...p(res, flash)} wide>
        <div className="grid gap-2 sm:grid-cols-3" data-testid="sheet-sector">
          {SECTORS.map((k) => (
            <button key={k} onClick={() => k !== sector && ed({ lot: { regime: k } })} className={cn('rounded-xl border bg-white px-3 py-2.5 text-left transition', sector === k ? 'border-brand shadow-[0_0_0_3px_rgba(31,107,255,0.12)]' : 'border-[#dfe4ee] hover:border-[#c3d6fb]')}>
              <div className="text-[14px] font-bold">{ctx.config.sectors[k].label}</div>
              <div className="truncate text-[12px] text-muted" title={ctx.config.sectors[k].law}>{ctx.config.sectors[k].law.split(' : ')[0].split(' (')[0]}</div>
            </button>
          ))}
        </div>
        {sector && (
          <div className="mt-2 text-[13px] text-muted" data-testid="sheet-law">
            Loi applicable : <b className="text-ink">{ctx.config.sectors[sector].law}</b> · {ctx.config.sectors[sector].template ? 'modèle de bail CIM 2025' : 'modèle de bail non disponible pour ce secteur'}
          </div>
        )}
      </Fld>
      <Grid>
        <Fld id="kind" {...p(res, flash)} wide>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(SHEET_KIND_LABEL) as SheetKind[]).map((k) => (
              <Pick key={k} on={s.kind === k} onClick={() => ed({ sheet: { kind: k } })} className="h-9">
                {SHEET_KIND_LABEL[k]}
              </Pick>
            ))}
          </div>
        </Fld>
        <Fld id="status" {...p(res, flash)} wide>
          {ctx.lease ? (
            <div className="text-[14px]">
              <Status tone="ok">Loué</Status> <span className="ml-1 text-muted">· bail {ctx.lease.ref} ({leaseStatusMeta[ctx.lease.status].label.toLowerCase()}) : le statut suit le bail</span>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-1.5">
                {statusOptions.map((k) => (
                  <Pick key={k} on={ctx.lot.status === k} onClick={() => ed({ lot: { status: k } })} className="h-9">
                    {{ vacant: 'Vacant', travaux: 'En travaux', vente: 'À la vente' }[k as 'vacant']}
                  </Pick>
                ))}
                {!statusOptions.includes(ctx.lot.status) && <Pick on onClick={() => {}} className="h-9">{ctx.lot.status === 'loue' ? 'Loué' : ctx.lot.status === 'preparation' ? 'En préparation' : 'Autre'}</Pick>}
              </div>
              {ctx.lot.status === 'loue' && (
                <Button size="sm" className="mt-2" onClick={() => nav(`/bail?lot=${ctx.lot.id}&import=1`)}>
                  Reprendre le bail en cours
                </Button>
              )}
            </>
          )}
        </Fld>
        <Fld id="number" {...p(res, flash)}>
          <Input defaultValue={s.numberProvisional ? '' : ctx.lot.number} placeholder={s.numberProvisional ? `Provisoire : ${ctx.lot.number}` : 'Ex. 3B'} onBlur={(e) => e.target.value.trim() && e.target.value.trim().toUpperCase() !== ctx.lot.number && ed({ lot: { number: e.target.value.trim().toUpperCase() } })} aria-label="N° de l’appartement" className="h-10" />
        </Fld>
        <Fld id="lotCopro" {...p(res, flash)}>
          <Input value={s.lotCopro ?? ''} onChange={(e) => ed({ sheet: { lotCopro: e.target.value || undefined } })} placeholder="Ex. 142" aria-label="N° de lot de copropriété" className="h-10" />
        </Fld>
        <Fld id="tantiemes" {...p(res, flash)}>
          <Input type="number" value={s.tantiemes ?? ''} onChange={(e) => ed({ sheet: { tantiemes: num(e.target.value) } })} placeholder="Ex. 84" suffix="/ 1000" aria-label="Tantièmes du lot" className="h-10" />
        </Fld>
        <Fld id="ref" {...p(res, flash)}>
          <div className="flex gap-1.5">
            <Input value={s.ref ?? ''} onChange={(e) => ed({ sheet: { ref: e.target.value || undefined } })} placeholder="Ex. CAP-7B" aria-label="Référence interne" className="h-10" />
            {!s.ref && (
              <Pick on={false} onClick={() => ed({ sheet: { ref: suggestRef(ctx.building, ctx.lot.number) } })} className="shrink-0">
                Proposer
              </Pick>
            )}
          </div>
        </Fld>
        <Fld id="habitatRef" {...p(res, flash)}>
          <Input value={s.habitatRef ?? ''} onChange={(e) => ed({ sheet: { habitatRef: e.target.value || undefined } })} placeholder="Ex. n° de logement" aria-label="Référence Direction de l’Habitat" className="h-10" />
        </Fld>
      </Grid>
    </>
  )
}
const p = (res: SheetResult, flash: string | null) => ({ res, flash })

function Immeuble({ ctx, res, flash }: SP) {
  const ed = useEd(ctx.lot.id)
  const s = ctx.lot.sheet ?? {}
  const info = ctx.building.info ?? {}
  const n = ctx.lots.filter((l) => l.buildingId === ctx.building.id).length
  return (
    <>
      <div className="mb-2 rounded-xl bg-frost/60 px-3 py-2 text-[13px] text-electric">{n > 1 ? `Concierge, ascenseur, chauffage, syndic et règlement sont communs aux ${n} biens de ${ctx.building.name} : modifiés ici, ils le sont pour tous.` : `Concierge, ascenseur, chauffage, syndic et règlement seront repris pour les prochains biens de ${ctx.building.name}.`}</div>
      <Grid>
        <Fld id="building" {...p(res, flash)}>
          <Input defaultValue={ctx.building.name} onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== ctx.building.name && ed({ building: { name: e.target.value.trim() } })} aria-label="Nom de l’immeuble" className="h-10" />
        </Fld>
        <Fld id="address" {...p(res, flash)} note="L’adresse identifie l’immeuble : elle ne se modifie pas depuis un lot.">
          <div className="flex h-10 items-center rounded-xl bg-mist px-3 text-[14px]">
            {ctx.building.address}, MC 98000 Monaco
          </div>
        </Fld>
        <Fld id="bloc" {...p(res, flash)}>
          <TextOrNone value={s.bloc} onChange={(v) => ed({ sheet: { bloc: v } })} placeholder="Ex. A" label="Bloc" />
        </Fld>
        <Fld id="escalier" {...p(res, flash)}>
          <TextOrNone value={s.escalier} onChange={(v) => ed({ sheet: { escalier: v } })} placeholder="Ex. 2" label="Escalier" />
        </Fld>
        <Fld id="floor" {...p(res, flash)}>
          <Input type="number" value={ctx.lot.floor} onChange={(e) => e.target.value !== '' && ed({ lot: { floor: +e.target.value } })} aria-label="Étage" className="h-10" />
        </Fld>
        <Fld id="heating" {...p(res, flash)}>
          <div className="flex gap-1.5">
            <Pick on={info.heating === 'collectif'} onClick={() => ed({ info: { heating: 'collectif' } })}>
              Collectif
            </Pick>
            <Pick on={info.heating === 'individuel'} onClick={() => ed({ info: { heating: 'individuel' } })}>
              Individuel
            </Pick>
          </div>
        </Fld>
        <Fld id="concierge" {...p(res, flash)}>
          <YesNo value={info.concierge} onChange={(v) => ed({ info: { concierge: v } })} />
        </Fld>
        <Fld id="elevator" {...p(res, flash)}>
          <YesNo value={info.elevator} onChange={(v) => ed({ info: { elevator: v } })} />
        </Fld>
        <Fld id="syndic" {...p(res, flash)}>
          <Input defaultValue={ctx.building.syndic === 'À renseigner' ? '' : ctx.building.syndic} placeholder="Nom du syndic" onBlur={(e) => e.target.value.trim() !== ctx.building.syndic && ed({ building: { syndic: e.target.value.trim() || 'À renseigner' } })} aria-label="Syndic" className="h-10" />
          <Input value={info.syndicContact ?? ''} onChange={(e) => ed({ info: { syndicContact: e.target.value || undefined } })} placeholder="E-mail, téléphone" aria-label="Coordonnées du syndic" className="mt-1.5 h-10" />
        </Fld>
        <Fld id="rules" {...p(res, flash)}>
          <YesNo value={info.rules} onChange={(v) => ed({ info: { rules: v } })} />
        </Fld>
      </Grid>
    </>
  )
}

const ROOMS = ['Entrée', 'Séjour', 'Cuisine', 'Chambre', 'Salle de bains', 'Salle d’eau', 'WC', 'Dressing', 'Bureau', 'Buanderie']
function Composition({ ctx, res, flash }: SP) {
  const ed = useEd(ctx.lot.id)
  const s = ctx.lot.sheet ?? {}
  const [builder, setBuilder] = useState(!s.composition)
  const [counts, setCounts] = useState<Record<string, number>>({})
  const bump = (r: string, d: number) => {
    const next = { ...counts, [r]: Math.max(0, (counts[r] ?? 0) + d) }
    setCounts(next)
    const text = compositionText(ROOMS.map((label) => ({ label, n: next[label] ?? 0 })))
    ed({ sheet: { composition: text || undefined } })
  }
  return (
    <Grid>
      <Fld id="rooms" {...p(res, flash)}>
        <Input type="number" min={1} value={ctx.lot.rooms || ''} onChange={(e) => +e.target.value > 0 && ed({ lot: { rooms: +e.target.value } })} aria-label="Nombre de pièces" className="h-10" />
      </Fld>
      <Fld id="surface" {...p(res, flash)}>
        <Input type="number" value={ctx.lot.surface || ''} onChange={(e) => ed({ lot: { surface: +e.target.value } })} suffix="m²" aria-label="Surface habitable" className="h-10" />
      </Fld>
      <Fld id="composition" {...p(res, flash)} wide>
        <Textarea rows={2} value={s.composition ?? ''} onChange={(e) => ed({ sheet: { composition: e.target.value || undefined } })} placeholder="Ex. entrée, séjour, cuisine, deux chambres, salle de bains, WC" aria-label="Composition" />
        <button onClick={() => setBuilder(!builder)} className="mt-1.5 text-[13px] font-semibold text-brand">
          {builder ? 'Masquer' : 'Composer pièce par pièce'}
        </button>
        {builder && (
          <div className="mt-2 flex flex-wrap gap-1.5" data-testid="room-builder">
            {ROOMS.map((r) => (
              <span key={r} className={cn('flex h-9 items-center gap-1 rounded-xl border pl-3 text-[13px] font-semibold', counts[r] ? 'border-brand bg-frost text-electric' : 'border-line bg-white text-body')}>
                {r}
                {counts[r] ? <span className="num">×{counts[r]}</span> : null}
                <button onClick={() => bump(r, -1)} className="h-full px-1.5 text-muted hover:text-ink" aria-label={`Retirer ${r}`}>
                  −
                </button>
                <button onClick={() => bump(r, 1)} className="h-full pr-2.5 pl-0.5 text-brand" aria-label={`Ajouter ${r}`}>
                  +
                </button>
              </span>
            ))}
          </div>
        )}
      </Fld>
      <Fld id="outdoor" {...p(res, flash)} wide>
        <Multi options={['Balcon', 'Terrasse', 'Loggia', 'Jardin', 'Jardinières']} value={s.outdoor?.kinds} onChange={(kinds) => ed({ sheet: { outdoor: { kinds, surface: kinds.length ? s.outdoor?.surface : undefined } } })} />
        {!!s.outdoor?.kinds.length && <Input type="number" value={s.outdoor.surface ?? ''} onChange={(e) => ed({ sheet: { outdoor: { kinds: s.outdoor!.kinds, surface: num(e.target.value) } } })} suffix="m²" placeholder="Surface extérieure" aria-label="Surface extérieure" className="mt-1.5 h-10" />}
      </Fld>
      <Fld id="orientation" {...p(res, flash)}>
        <Input value={s.orientation ?? ''} onChange={(e) => ed({ sheet: { orientation: e.target.value || undefined } })} placeholder="Ex. Sud, vue mer" aria-label="Orientation et vue" className="h-10" />
      </Fld>
      <Fld id="clim" {...p(res, flash)}>
        <YesNo value={s.clim} onChange={(v) => ed({ sheet: { clim: v } })} />
      </Fld>
      <Fld id="boiler" {...p(res, flash)} note="Affiché parce que le chauffage de l’immeuble est individuel.">
        <YesNo value={s.boiler?.present} onChange={(v) => ed({ sheet: { boiler: { present: v, info: s.boiler?.info } } })} />
        {s.boiler?.present && <Input value={s.boiler.info ?? ''} onChange={(e) => ed({ sheet: { boiler: { present: true, info: e.target.value } } })} placeholder="Ex. gaz, 2022" aria-label="Chaudière" className="mt-1.5 h-10" />}
      </Fld>
      <Fld id="fireplace" {...p(res, flash)}>
        <YesNo value={s.fireplace} onChange={(v) => ed({ sheet: { fireplace: v } })} />
      </Fld>
      <Fld id="shutters" {...p(res, flash)} wide>
        <Multi options={['Volets roulants', 'Stores', 'Persiennes']} value={s.shutters} onChange={(v) => ed({ sheet: { shutters: v } })} />
      </Fld>
    </Grid>
  )
}

function AnnexFields({ value, onChange, label }: { value: PropertySheet['cave']; onChange: (v: NonNullable<PropertySheet['cave']>) => void; label: string }) {
  const v = value ?? { numero: '', lot: '', etage: null, bloc: '' }
  return (
    <div className="mt-2 grid grid-cols-4 gap-1.5">
      <Input value={v.numero} onChange={(e) => onChange({ ...v, numero: e.target.value })} placeholder="N°" aria-label={`${label} numéro`} className="h-10 px-3" />
      <Input value={v.lot} onChange={(e) => onChange({ ...v, lot: e.target.value })} placeholder="Lot" aria-label={`${label} lot`} className="h-10 px-3" />
      <Input type="number" value={v.etage ?? ''} onChange={(e) => onChange({ ...v, etage: e.target.value === '' ? null : +e.target.value })} placeholder="Étage" aria-label={`${label} étage`} className="h-10 px-3" />
      <Input value={v.bloc} onChange={(e) => onChange({ ...v, bloc: e.target.value })} placeholder="Bloc" aria-label={`${label} bloc`} className="h-10 px-3" />
    </div>
  )
}
function Annexes({ ctx, res, flash }: SP) {
  const ed = useEd(ctx.lot.id)
  const s = ctx.lot.sheet ?? {}
  return (
    <Grid>
      <Fld id="cave" {...p(res, flash)} wide>
        <YesNo value={s.hasCave} onChange={(v) => ed({ sheet: { hasCave: v } })} yes="Une cave" no="Aucune" />
        {s.hasCave && <AnnexFields value={s.cave} onChange={(cave) => ed({ sheet: { cave } })} label="Cave" />}
      </Fld>
      <Fld id="parking" {...p(res, flash)} wide>
        <YesNo value={s.hasParking} onChange={(v) => ed({ sheet: { hasParking: v } })} yes="Un parking" no="Aucun" />
        {s.hasParking && <AnnexFields value={s.parking} onChange={(parking) => ed({ sheet: { parking } })} label="Parking" />}
      </Fld>
      <Fld id="others" {...p(res, flash)} wide>
        <Multi options={['Box', 'Local vélo', 'Mansarde', 'Chambre de service']} value={s.others} onChange={(v) => ed({ sheet: { others: v } })} none="Aucune" />
      </Fld>
    </Grid>
  )
}

const APPLIANCES = ['Réfrigérateur', 'Congélateur', 'Lave-linge', 'Sèche-linge', 'Lave-vaisselle', 'Four', 'Micro-ondes', 'Plaques de cuisson', 'Hotte']
function Etat({ ctx, res, flash }: SP) {
  const ed = useEd(ctx.lot.id)
  const nav = useNavigate()
  const canVisit = useCan('visit')
  const s = ctx.lot.sheet ?? {}
  const a = s.appliances
  const edl = ctx.docs.find((d) => d.kind === 'État des lieux' && /entr/i.test(d.name))
  return (
    <Grid>
      <Fld id="etat" {...p(res, flash)} note={edl ? <>État des lieux d’entrée associé : <b>{edl.name}</b></> : <>Aucun état des lieux d’entrée rattaché.{canVisit && <button onClick={() => nav(`/edl/nouveau?kind=entree&lot=${ctx.lot.id}`)} className="ml-1 font-semibold text-brand">Le réaliser</button>}</>}>
        <div className="flex gap-1.5">
          <Pick on={s.etat === 'neuf'} onClick={() => ed({ sheet: { etat: 'neuf' } })}>
            Neuf
          </Pick>
          <Pick on={s.etat === 'bon'} onClick={() => ed({ sheet: { etat: 'bon' } })}>
            Bon état
          </Pick>
        </div>
      </Fld>
      <Fld id="furnished" {...p(res, flash)}>
        <YesNo value={s.furnished === undefined ? undefined : !s.furnished} onChange={(v) => ed({ sheet: { furnished: !v } })} yes="Vide" no="Meublé" />
      </Fld>
      <Fld id="appliances" {...p(res, flash)} wide>
        <YesNo value={a?.present} onChange={(v) => ed({ sheet: { appliances: { present: v, list: a?.list ?? [], etat: a?.etat ?? 'bon' } } })} yes="Fourni" no="Aucun" />
        {a?.present && (
          <>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {APPLIANCES.map((x) => {
                const on = a.list.includes(x)
                return (
                  <Pick key={x} on={on} onClick={() => ed({ sheet: { appliances: { ...a, list: on ? a.list.filter((y) => y !== x) : [...a.list, x] } } })} className="h-9">
                    {x}
                  </Pick>
                )
              })}
            </div>
            <div className="mt-2 flex items-center gap-1.5 text-[13px] text-muted">
              État :
              <Pick on={a.etat === 'parfait'} onClick={() => ed({ sheet: { appliances: { ...a, etat: 'parfait' } } })} className="h-8">
                Parfait état
              </Pick>
              <Pick on={a.etat === 'bon'} onClick={() => ed({ sheet: { appliances: { ...a, etat: 'bon' } } })} className="h-8">
                Bon état
              </Pick>
            </div>
          </>
        )}
      </Fld>
      <Fld id="sanitary" {...p(res, flash)} wide>
        <Multi options={['Baignoire', 'Douche', 'Douche à l’italienne', 'Lavabo', 'Double vasque', 'WC', 'WC suspendu', 'Bidet']} value={s.sanitary} onChange={(v) => ed({ sheet: { sanitary: v } })} />
      </Fld>
      <Fld id="keys" {...p(res, flash)}>
        <div className="grid grid-cols-2 gap-1.5">
          <Input type="number" value={s.keys?.keys ?? ''} onChange={(e) => ed({ sheet: { keys: { ...s.keys, keys: num(e.target.value) } } })} suffix="clés" aria-label="Nombre de clés" className="h-10" />
          <Input type="number" value={s.keys?.badges ?? ''} onChange={(e) => ed({ sheet: { keys: { ...s.keys, badges: num(e.target.value) } } })} suffix="badges" aria-label="Nombre de badges" className="h-10" />
        </div>
      </Fld>
    </Grid>
  )
}

function Gestion({ ctx, res, flash }: SP) {
  const ed = useEd(ctx.lot.id)
  const nav = useNavigate()
  const owners = useStore((s) => s.owners)
  const addOwner = useStore((s) => s.addOwner)
  const bankAccounts = useStore((s) => s.bankAccounts)
  const accounts = useMemo(() => bankAccounts.filter((a) => a.kind === 'mandant'), [bankAccounts])
  const [quick, setQuick] = useState<{ name: string; kind: 'personne' | 'societe' } | null>(null)
  const s = ctx.lot.sheet ?? {}
  const o = ctx.owner
  const ag = ctx.agency
  return (
    <>
      <Grid>
        <Fld id="owner" {...p(res, flash)} wide>
          {quick ? (
            <div className="flex flex-wrap gap-1.5 rounded-2xl bg-mist p-2" data-testid="quick-owner">
              <Pick on={quick.kind === 'personne'} onClick={() => setQuick({ ...quick, kind: 'personne' })}>
                Personne
              </Pick>
              <Pick on={quick.kind === 'societe'} onClick={() => setQuick({ ...quick, kind: 'societe' })}>
                Société
              </Pick>
              <Input value={quick.name} onChange={(e) => setQuick({ ...quick, name: e.target.value })} placeholder="Nom ou raison sociale" aria-label="Nom du nouveau propriétaire" className="h-10 min-w-[180px] flex-1" />
              <Button size="sm" variant="brand" disabled={quick.name.trim().length < 3} onClick={() => (ed({ lot: { ownerId: addOwner({ name: quick.name.trim(), kind: quick.kind }) } }), setQuick(null))}>
                Créer
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              <Select value={ctx.lot.ownerId} onChange={(e) => ed({ lot: { ownerId: e.target.value } })} className="h-10 min-w-[220px] flex-1" aria-label="Propriétaire">
                <option value="">Choisir un propriétaire…</option>
                {owners.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </Select>
              <Pick on={false} onClick={() => setQuick({ name: '', kind: 'personne' })}>
                + Nouveau
              </Pick>
            </div>
          )}
          {o && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-muted">
              <Status tone="neutral">{o.kind === 'societe' ? `Société${o.form ? ` (${o.form})` : ''}` : 'Personne physique'}</Status>
              <span className="truncate">{o.kind === 'societe' && o.representative ? `représentée par ${o.representative}` : o.address || 'adresse à compléter dans sa fiche'}</span>
              <button onClick={() => nav(`/proprietaires/${o.id}`)} className="flex items-center gap-1 font-semibold text-brand">
                Ouvrir sa fiche <ExternalLink size={12} />
              </button>
            </div>
          )}
          {s.coOwners && s.coOwners.length > 1 && (
            <div className="mt-2 text-[13px] text-muted" data-testid="co-owners">
              Propriétaires et parts : <b className="text-ink">{s.coOwners.map((c) => `${ownersLabel([c])} (${fmtPct(parseFloat(c.part))} %)`).join(', ')}</b>
            </div>
          )}
          <LotPartiesBlock lot={ctx.lot} />
        </Fld>
        <Fld id="agency" {...p(res, flash)} wide>
          <YesNo value={s.agency} onChange={(v) => ed({ sheet: { agency: v } })} yes="Oui, par l’agence" no="Sans agence" />
          {s.agency && (
            <div className="mt-2 rounded-xl bg-mist px-3 py-2 text-[13px] text-body">
              <b>{ag.name}</b> · {ag.address} · {ag.rci || 'RCI à compléter'} · gérant : {ag.manager || 'à compléter'}
              <button onClick={() => nav('/parametres')} className="ml-2 font-semibold text-brand">
                Modifier dans Paramètres
              </button>
            </div>
          )}
        </Fld>
        <Fld id="mandate" {...p(res, flash)} wide>
          {s.mandat ? (
            <LotMandateLine m={s.mandat} onSigned={() => ed({ sheet: { mandat: { ...s.mandat!, statut: 'signe' } } })} />
          ) : ctx.mandate ? (
            <div className="mb-2 text-[13px] text-muted">
              Mandat <b className="text-ink">{ctx.mandate.ref}</b> signé le {fmtDate(ctx.mandate.signedAt)} · {ctx.mandate.rate} % TTC (fiche du propriétaire)
            </div>
          ) : (
            <div className="mb-2 text-[13px] text-muted">Aucun mandat : il se crée avec la fiche du propriétaire.</div>
          )}
          {!s.mandat && (
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(MANDATE_LABEL) as MandateType[]).map((k) => (
                <Pick key={k} on={s.mandateType === k} onClick={() => ed({ sheet: { mandateType: k } })} className="h-9">
                  {MANDATE_LABEL[k]}
                </Pick>
              ))}
            </div>
          )}
        </Fld>
        <Fld id="pno" {...p(res, flash)} wide>
          <div className="grid gap-1.5 sm:grid-cols-3">
            <Input value={s.pno?.insurer ?? ''} onChange={(e) => ed({ sheet: { pno: { insurer: e.target.value, policy: s.pno?.policy ?? '', expiry: s.pno?.expiry ?? '' } } })} placeholder="Assureur" aria-label="Assureur PNO" className="h-10" />
            <Input value={s.pno?.policy ?? ''} onChange={(e) => ed({ sheet: { pno: { insurer: s.pno?.insurer ?? '', policy: e.target.value, expiry: s.pno?.expiry ?? '' } } })} placeholder="N° de contrat" aria-label="Contrat PNO" className="h-10" />
            <Input type="date" value={s.pno?.expiry ?? ''} onChange={(e) => ed({ sheet: { pno: { insurer: s.pno?.insurer ?? '', policy: s.pno?.policy ?? '', expiry: e.target.value } } })} aria-label="Échéance PNO" className="h-10" />
          </div>
        </Fld>
      </Grid>
      <Others>
        <Grid>
          <label className="block p-2">
            <span className="mb-1.5 block text-[13px] font-medium text-muted">Compte de gestion (fonds de tiers)</span>
            <Select value={s.management?.accountId ?? ''} onChange={(e) => ed({ sheet: { management: { ...s.management, accountId: e.target.value || undefined } } })} className="h-10">
              <option value="">Compte par défaut de l’agence</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} · {a.bank}
                </option>
              ))}
            </Select>
          </label>
          <label className="block p-2">
            <span className="mb-1.5 block text-[13px] font-medium text-muted">Relevé au propriétaire</span>
            <Select value={s.management?.reportFrequency ?? 'mensuel'} onChange={(e) => ed({ sheet: { management: { ...s.management, reportFrequency: e.target.value as 'mensuel' } } })} className="h-10">
              <option value="mensuel">Mensuel</option>
              <option value="trimestriel">Trimestriel</option>
              <option value="annuel">Annuel</option>
            </Select>
          </label>
          {(['meter', 'electricity', 'water'] as const).map((k) => (
            <label key={k} className="block p-2">
              <span className="mb-1.5 block text-[13px] font-medium text-muted">{{ meter: 'Compteur (n° ou PDL)', electricity: 'Références électriques (SMEG)', water: 'Compteur d’eau' }[k]}</span>
              <Input value={s.technical?.[k] ?? ''} onChange={(e) => ed({ sheet: { technical: { ...s.technical, [k]: e.target.value || undefined } } })} className="h-10" />
            </label>
          ))}
        </Grid>
      </Others>
    </>
  )
}

function Finance({ ctx, res, flash }: SP) {
  const ed = useEd(ctx.lot.id)
  const params = useStore((s) => s.contractParams)
  const f = ctx.lot.sheet?.finance ?? {}
  const setF = (patch: Partial<SheetFinance>) => ed({ sheet: { finance: patch } })
  const per = f.periodicite === 'trimestre' ? 4 : f.periodicite === 'annee' ? 1 : 12
  const suggestDepot = f.annuel ? Math.round((f.annuel / 12 + (f.mode === 'hors_charges' && f.chargesAnnuelles ? f.chargesAnnuelles / 12 : 0)) * params.depotMois) : 0
  return (
    <Grid>
      <Fld id="loyer" {...p(res, flash)} note={f.annuel ? `Soit ${eur(f.annuel / 12)} par mois` : undefined}>
        <Input type="number" value={f.annuel ?? ''} onChange={(e) => setF({ annuel: num(e.target.value) })} suffix="€ / an" aria-label="Loyer annuel" className="h-10" />
      </Fld>
      <Fld id="loyerMode" {...p(res, flash)}>
        <div className="flex gap-1.5">
          <Pick on={f.mode === 'hors_charges'} onClick={() => setF({ mode: 'hors_charges' })}>
            Hors charges
          </Pick>
          <Pick on={f.mode === 'charges_comprises'} onClick={() => setF({ mode: 'charges_comprises' })}>
            Charges comprises
          </Pick>
        </div>
      </Fld>
      <Fld id="charges" {...p(res, flash)} wide>
        <div className="flex flex-wrap gap-1.5">
          <Pick on={f.chargesMode === 'provisions'} onClick={() => setF({ chargesMode: 'provisions' })}>
            Provisions
          </Pick>
          <Pick on={f.chargesMode === 'forfait'} onClick={() => setF({ chargesMode: 'forfait' })}>
            Forfait
          </Pick>
        </div>
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          <Input type="number" value={f.chargesParPeriode ?? ''} onChange={(e) => setF({ chargesParPeriode: num(e.target.value), ...(f.chargesAnnuelles === undefined && e.target.value ? { chargesAnnuelles: +e.target.value * per } : {}) })} suffix={`€ / ${f.periodicite ?? 'mois'}`} aria-label="Charges par période" className="h-10" />
          <Input type="number" value={f.chargesAnnuelles ?? ''} onChange={(e) => setF({ chargesAnnuelles: num(e.target.value) })} suffix="€ / an" aria-label="Charges annuelles estimées" className="h-10" />
        </div>
      </Fld>
      <Fld id="paiement" {...p(res, flash)} wide>
        <div className="flex flex-wrap gap-1.5">
          {(['mois', 'trimestre', 'annee'] as const).map((k) => (
            <Pick key={k} on={f.periodicite === k} onClick={() => setF({ periodicite: k })} className="h-9">
              {{ mois: 'Mensuel', trimestre: 'Trimestriel', annee: 'Annuel' }[k]}
            </Pick>
          ))}
          <Input type="number" min={1} max={28} value={f.jour ?? ''} onChange={(e) => setF({ jour: num(e.target.value) })} placeholder="Jour" aria-label="Jour de paiement" className="h-9 w-[86px]" />
          {(['virement', 'prelevement', 'cheque'] as const).map((k) => (
            <Pick key={k} on={f.paiement === k} onClick={() => setF({ paiement: k })} className="h-9">
              {{ virement: 'Virement', prelevement: 'Prélèvement', cheque: 'Chèque' }[k]}
            </Pick>
          ))}
        </div>
      </Fld>
      <Fld id="depot" {...p(res, flash)} wide note={res.sector === 'libre' && suggestDepot ? <>Paramètre du modèle : {params.depotMois} mois de loyer et charges = {eur(suggestDepot)}.{f.depot !== suggestDepot && <button onClick={() => setF({ depot: suggestDepot })} className="ml-1 font-semibold text-brand">Utiliser</button>}</> : undefined}>
        <div className="flex flex-wrap gap-1.5">
          <Input type="number" value={f.depot ?? ''} onChange={(e) => setF({ depot: num(e.target.value) })} suffix="€" aria-label="Dépôt de garantie" className="h-10 w-[180px]" />
          <Pick on={f.depotDest === 'agence'} onClick={() => setF({ depotDest: 'agence' })}>
            Conservé par l’agence
          </Pick>
          <Pick on={f.depotDest === 'bailleur'} onClick={() => setF({ depotDest: 'bailleur' })}>
            Par le bailleur
          </Pick>
        </div>
      </Fld>
      <Fld id="indexation" {...p(res, flash)} wide>
        <div className="flex flex-wrap gap-1.5">
          {(['IRL', 'ICC', 'aucune'] as const).map((k) => (
            <Pick key={k} on={f.indice === k} onClick={() => setF({ indice: k })} className="h-9">
              {k === 'aucune' ? 'Pas d’indexation' : k}
            </Pick>
          ))}
        </div>
        {f.indice && f.indice !== 'aucune' && (
          <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            <Select value={f.trimestre ?? ''} onChange={(e) => setF({ trimestre: num(e.target.value) })} aria-label="Trimestre de l’indice de base" className="h-10">
              <option value="">Trimestre</option>
              {[1, 2, 3, 4].map((q) => (
                <option key={q} value={q}>
                  T{q}
                </option>
              ))}
            </Select>
            <Input type="number" value={f.annee ?? ''} onChange={(e) => setF({ annee: num(e.target.value) })} placeholder="Année" aria-label="Année de l’indice de base" className="h-10" />
            <Input type="number" step="0.01" value={f.valeur ?? ''} onChange={(e) => setF({ valeur: num(e.target.value) })} placeholder="Valeur" aria-label="Valeur de l’indice de base" className="h-10" />
            <Input type="date" value={f.premiere ?? ''} onChange={(e) => setF({ premiere: e.target.value || undefined })} aria-label="Date de première indexation" className="h-10" />
          </div>
        )}
      </Fld>
      <Fld id="honoraires" {...p(res, flash)}>
        <Input type="number" step="0.5" value={f.honoraires ?? ''} onChange={(e) => setF({ honoraires: num(e.target.value) })} suffix="% du loyer annuel" aria-label="Honoraires d’agence" className="h-10" />
      </Fld>
    </Grid>
  )
}

function Documents({ ctx, res, flash }: SP) {
  const nav = useNavigate()
  const [add, setAdd] = useState<{ docType: string; label: string } | null>(null)
  const fields = docFields(ctx.config)
  return (
    <>
      <div className="divide-y divide-line">
        {fields.map((f) => {
          const it = res.items.find((i) => i.id === f.id)
          if (!it) return null
          const typeId = f.id.slice(4)
          const doc = ctx.docs.find((d) => matchDoc(d, typeId, f.label))
          return (
            <div key={f.id} id={`pf-${f.id}`} className={cn('flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors duration-500', flash === f.id && 'bg-frost ring-2 ring-brand/40')}>
              <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', doc ? 'bg-ok-bg text-ok' : 'bg-mist text-faint')}>{doc ? <Check size={15} strokeWidth={3} /> : <FileText size={15} />}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-semibold">{f.label}</span>
                <span className="block truncate text-[12px] text-muted">{doc ? `${doc.name} · ${fmtDate(doc.date)}` : 'Non fourni'}</span>
              </span>
              {!doc && (
                <Button size="sm" icon={<Plus size={13} />} onClick={() => setAdd({ docType: typeId, label: f.label })}>
                  Ajouter
                </Button>
              )}
            </div>
          )
        })}
      </div>
      {!ctx.config.diagnostics.length && (
        <div className="mt-3 rounded-xl bg-mist px-3 py-2 text-[13px] text-muted">
          Diagnostics et documents obligatoires : la liste est à définir par l’agence.
          <button onClick={() => nav('/parametres')} className="ml-1 font-semibold text-brand">
            La définir dans Paramètres
          </button>
        </div>
      )}
      <AddDocumentDialog lot={ctx.lot} open={!!add} preset={add ?? undefined} onClose={() => setAdd(null)} />
    </>
  )
}

// ── Lecture seule : situation locative et historique ───────────────
function Situation({ ctx }: { ctx: SheetCtx }) {
  const leases = useStore((s) => s.leases)
  const tenants = useStore((s) => s.tenants)
  const past = useMemo(() => leases.filter((l) => l.lotId === ctx.lot.id && l.id !== ctx.lease?.id && l.status !== 'brouillon').sort((a, b) => b.start.localeCompare(a.start)), [leases, ctx.lot.id, ctx.lease?.id])
  const l = ctx.lease
  const t = tenants.find((x) => x.id === l?.tenantId)
  const lastIx = l?.terms?.indexation.history.filter((h) => h.status === 'appliquee').at(-1)
  const notice = l?.terms ? Math.max(l.terms.noticeTenantMonths, l.terms.noticeOwnerMonths) : 3
  const nd = l ? noticeDates(l.end, notice, l.terms?.alertLeadMonths ?? 1) : null
  const done = useStore((s) => s.leaseTasksDone)
  const nextIx = l ? nextRevision(l, done, TODAY) : null
  return (
    <section className="card p-5" data-testid="sheet-situation">
      <div className="text-[15px] font-bold">Situation locative</div>
      <div className="text-[13px] text-muted">Reprise des baux : rien à saisir ici.</div>
      {l && t ? (
        <div className="mt-3 grid gap-2 text-[13px] sm:grid-cols-2">
          <Info k="Locataire actuel" v={`${t.civility} ${t.firstName} ${t.lastName}`} />
          <Info k="Bail en cours" v={`${l.ref} · du ${fmtDate(l.start)} au ${fmtDate(l.end)}`} />
          <Info k="Loyer appliqué" v={`${eur(l.rent)} + ${eur(l.charges)} de charges par mois`} />
          <Info k="Dernière indexation" v={lastIx ? `${fmtDate(lastIx.date)} · ${eur(lastIx.oldRent)} → ${eur(lastIx.newRent)}` : 'Aucune enregistrée'} />
          <Info k="Prochaine indexation" v={nextIx ? fmtDate(nextIx) : 'Aucune prévue'} />
          {nd && <Info k="Préavis à surveiller" v={`alerte le ${fmtDate(nd.alert)} · date limite ${fmtDate(nd.deadline)}`} />}
        </div>
      ) : (
        <div className="mt-3 text-[13px] text-muted">Aucun bail en cours.</div>
      )}
      {past.length > 0 && (
        <div className="mt-4">
          <div className="mb-1 text-[13px] font-semibold text-muted">Anciens baux et loyers</div>
          {past.map((x) => {
            const tt = tenants.find((y) => y.id === x.tenantId)
            return (
              <div key={x.id} className="flex justify-between gap-3 border-b border-line py-1.5 text-[13px] last:border-0">
                <span className="truncate">
                  {x.ref} · {tt ? `${tt.firstName} ${tt.lastName}` : '—'} · {fmtDate(x.start)} → {fmtDate(x.end)}
                </span>
                <span className="num shrink-0">{eur(x.rent)} / mois</span>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
const Info = ({ k, v }: { k: string; v: string }) => (
  <div className="rounded-xl bg-mist px-3 py-2">
    <div className="text-[12px] text-muted">{k}</div>
    <div className="font-semibold">{v}</div>
  </div>
)
function History({ lot }: { lot: Lot }) {
  const [open, setOpen] = useState(false)
  const h = lot.sheet?.history ?? []
  if (!h.length && !lot.sheet?.migratedFrom) return null
  return (
    <section className="card p-5" data-testid="sheet-history">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center justify-between text-left">
        <span>
          <span className="block text-[15px] font-bold">Historique des modifications importantes</span>
          <span className="block text-[13px] text-muted">Secteur, propriétaire, loyer de référence · {h.length} entrée{h.length > 1 ? 's' : ''}</span>
        </span>
        <ChevronDown size={17} className={cn('text-faint transition', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="mt-3 space-y-1.5 text-[13px]">
          {h.length === 0 && <div className="text-muted">Aucune modification depuis la reprise.</div>}
          {[...h].reverse().map((e, i) => (
            <div key={i} className="text-muted">
              {fmtDate(e.at.slice(0, 10))} · {e.by} · <span className="text-ink">{e.action}</span>
              {e.before !== undefined && ` : ${e.before} → ${e.after}`}
              {e.before === undefined && e.after && ` : ${e.after}`}
            </div>
          ))}
          {lot.sheet?.migratedFrom && <div className="text-faint">Fiche reconstituée depuis les données existantes ({lot.sheet.migratedFrom}) : les anciennes données sont conservées.</div>}
        </div>
      )}
    </section>
  )
}

// ── Duplication ────────────────────────────────────────────────────
function DuplicateDialog({ lot, open, onClose }: { lot: Lot; open: boolean; onClose: () => void }) {
  const nav = useNavigate()
  const lots = useStore((s) => s.lots)
  const b = useStore((s) => s.buildings.find((x) => x.id === lot.buildingId))
  const duplicateProperty = useStore((s) => s.duplicateProperty)
  const toast = useStore((s) => s.toast)
  const [number, setNumber] = useState('')
  const [floor, setFloor] = useState<number>(lot.floor)
  const [lotCopro, setLotCopro] = useState('')
  const first = useRef<HTMLInputElement>(null)
  const n = (s: string) => s.trim().toLowerCase().replace(/\s+/g, '')
  const taken = lots.find((l) => l.buildingId === lot.buildingId && number.trim() && n(l.number) === n(number))
  const takenLot = lots.find((l) => l.buildingId === lot.buildingId && lotCopro.trim() && l.sheet?.lotCopro && n(l.sheet.lotCopro) === n(lotCopro))
  const go = () => {
    const id = duplicateProperty(lot.id, { number, floor, lotCopro })
    toast({ title: 'Fiche dupliquée', description: `${b?.name} · ${number.toUpperCase()} · vérifiez les annexes` })
    onClose()
    setNumber('')
    setLotCopro('')
    nav(`/biens/${id}?tab=fiche`)
  }
  return (
    <Dialog open={open} onClose={onClose} width={460}>
      <div data-testid="duplicate-dialog">
        <h2 className="text-[22px] font-bold tracking-[-0.02em]">Dupliquer pour un autre lot</h2>
        <p className="mt-1.5 text-[14px] text-muted">
          Même immeuble ({b?.name}). Sont repris : secteur, type, composition, caractéristiques, équipements et conditions de référence. Sont à saisir : numéros, annexes et documents.
        </p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium text-muted">N° de l’appartement</span>
            <Input ref={first} value={number} onChange={(e) => setNumber(e.target.value.toUpperCase())} placeholder="Ex. 7C" aria-label="Numéro du nouveau lot" />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium text-muted">Étage</span>
            <Input type="number" value={floor} onChange={(e) => setFloor(+e.target.value)} aria-label="Étage du nouveau lot" />
          </label>
          <label className="col-span-2 block">
            <span className="mb-1.5 block text-[13px] font-medium text-muted">N° de lot de copropriété (facultatif)</span>
            <Input value={lotCopro} onChange={(e) => setLotCopro(e.target.value)} placeholder="Ex. 143" aria-label="Lot de copropriété du nouveau lot" />
          </label>
        </div>
        {taken && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-crit-bg px-3 py-2 text-[13px]" data-testid="duplicate-taken">
            <span>
              <b className="text-crit">Ce bien existe déjà</b> (n° {taken.number}).
            </span>
            <button onClick={() => (onClose(), nav(`/biens/${taken.id}?tab=fiche`))} className="font-semibold text-brand">
              Ouvrir sa fiche
            </button>
          </div>
        )}
        {takenLot && <div className="mt-3 rounded-xl bg-crit-bg px-3 py-2 text-[13px] font-semibold text-crit">Le lot n° {lotCopro} est déjà attribué au bien {takenLot.number}.</div>}
        <Button variant="brand" className="mt-6 w-full" icon={<Sparkles size={15} />} disabled={!number.trim() || !!taken || !!takenLot} onClick={go}>
          Créer la fiche du lot {number || '…'}
        </Button>
      </div>
    </Dialog>
  )
}
