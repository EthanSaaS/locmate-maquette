import { motion } from 'motion/react'
import { AlertTriangle, BookOpen, ChevronRight, ExternalLink, History, Pencil, Scale } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CONSULTED_AT, OPEN_POINTS, RULES, RULESET, TEXTS, checklist, lotRegime, ruleValue, type CheckItem, type LegalRule } from '../data/legal'
import type { Lot, Regime } from '../data/types'
import { fmtDate, relDays } from '../lib/format'
import { regimeMeta } from '../lib/status'
import { useStore } from '../store/store'
import { Bar, Button, Dialog, Field, Input, Pills, Sheet, Status, Textarea, cn } from '../ui/kit'
import { ComplianceList, RegimeCard, SourceChip, ToValidate, regimeTone, statusMeta, useChecklist } from '../ui/Legal'
import { ActivityTabs, Page } from '../ui/Shell'

type Vue = 'actions' | 'dossiers' | 'regles' | 'journal'

/** Vue d'ensemble de la conformité, partagée avec la carte et le centre d'actions. */
export function useLegalOverview() {
  const lots = useStore((s) => s.lots)
  const leases = useStore((s) => s.leases)
  const buildings = useStore((s) => s.buildings)
  const params = useStore((s) => s.ruleParams)
  const states = useStore((s) => s.compliance)
  return useMemo(() => {
    const files = lots
      .map((lot) => {
        const b = buildings.find((x) => x.id === lot.buildingId)
        const regime = lotRegime(lot, b?.regime)
        const lease = leases.find((l) => l.id === lot.leaseId)
        const items = checklist(regime, { lot, lease }, params, states)
        return { lot, b, regime, lease, items }
      })
    const open = files.flatMap((f) => f.items.filter((i) => i.status === 'a_faire' || i.status === 'retard' || i.status === 'auto_ko').map((i) => ({ ...f, item: i })))
    open.sort((a, b) => (a.item.due ?? '9999').localeCompare(b.item.due ?? '9999'))
    const toConfirm = files.filter((f) => f.lot.regimeCheck?.status !== 'confirme')
    const count = (r: Regime) => files.filter((f) => f.regime === r).length
    return { files, open, toConfirm, late: open.filter((o) => o.item.status === 'retard'), counts: { libre: count('libre'), protege: count('protege'), loi887: count('loi887') } }
  }, [lots, leases, buildings, params, states])
}

export default function Conformite() {
  const [params, setParams] = useSearchParams()
  const vue = (params.get('vue') as Vue) ?? 'actions'
  const set = (v: Vue) => setParams(v === 'actions' ? {} : { vue: v }, { replace: true })
  const o = useLegalOverview()
  const [lotId, setLotId] = useState<string | null>(null)
  const sel = o.files.find((f) => f.lot.id === lotId)

  return (
    <Page width={1180}>
      <ActivityTabs />
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="max-w-[720px]">
          <div className="mb-3 flex items-center gap-2 text-[13px] font-semibold text-brand">
            <Scale size={15} /> Baux monégasques
          </div>
          <h1 className="text-[36px] leading-[1.1] font-bold tracking-[-0.03em] md:text-[42px]">Régimes, formalités et délais</h1>
          <p className="mt-3 text-[16px] leading-relaxed text-muted">
            Chaque lot a un régime confirmé par un gestionnaire. Les formalités et les délais viennent d’un référentiel paramétrable, sourcé sur Legimonaco, et chaque action est tracée.
          </p>
        </div>
        <ToValidate className="text-[12px]" />
      </div>

      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Secteur libre" value={o.counts.libre} sub="lots" />
        <Kpi label="Loi n° 1.235" value={o.counts.protege} sub="lots · secteur protégé" />
        <Kpi label="Loi n° 887" value={o.counts.loi887} sub="lots" />
        <Kpi label="À traiter" value={o.open.length + o.toConfirm.length} sub={`dont ${o.late.length} délai${o.late.length > 1 ? 's' : ''} dépassé${o.late.length > 1 ? 's' : ''}`} alert={o.late.length > 0} />
      </div>

      <div className="mt-10 mb-6">
        <Pills
          value={vue}
          onChange={set}
          items={[
            { value: 'actions', label: 'À traiter', count: o.open.length + o.toConfirm.length },
            { value: 'dossiers', label: 'Dossiers' },
            { value: 'regles', label: 'Référentiel' },
            { value: 'journal', label: 'Journal' },
          ]}
        />
      </div>

      <motion.div key={vue} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
        {vue === 'actions' && <Actions o={o} onLot={setLotId} />}
        {vue === 'dossiers' && <Dossiers o={o} onLot={setLotId} />}
        {vue === 'regles' && <Referentiel />}
        {vue === 'journal' && <Journal />}
      </motion.div>

      <Sheet open={!!sel} onClose={() => setLotId(null)} width={640} title={sel ? `${sel.b?.name} · ${sel.lot.number}` : ''} subtitle={sel ? `${regimeMeta[sel.regime].label}${sel.lease ? ` · bail ${sel.lease.ref}` : ' · lot libre'}` : ''}>
        {sel && <LotFile lot={sel.lot} />}
      </Sheet>
    </Page>
  )
}

function Kpi({ label, value, sub, alert }: { label: string; value: number; sub: string; alert?: boolean }) {
  return (
    <div className={cn('rounded-[20px] border p-5', alert ? 'border-[#ffd0c9] bg-[#fff7f5]' : 'border-line bg-white')}>
      <div className="text-[13px] text-muted">{label}</div>
      <div className={cn('num mt-1 text-[28px] font-bold tracking-[-0.03em]', alert && 'text-crit')}>{value}</div>
      <div className="text-[12.5px] text-faint">{sub}</div>
    </div>
  )
}

type Overview = ReturnType<typeof useLegalOverview>

function Actions({ o, onLot }: { o: Overview; onLot: (id: string) => void }) {
  return (
    <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
      <section className="card overflow-hidden">
        <div className="border-b border-line px-6 py-4 text-[15px] font-bold">Formalités et délais légaux</div>
        {o.open.length === 0 && <div className="p-6 text-[14px] text-muted">Rien à traiter.</div>}
        {o.open.map(({ lot, b, item, regime }) => (
          <button key={item.key} onClick={() => onLot(lot.id)} className="group flex w-full items-center gap-4 border-b border-line px-6 py-4 text-left last:border-0 hover:bg-mist">
            <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', item.status === 'retard' ? 'bg-[#ffe7e3] text-crit' : 'bg-frost text-brand')}>{item.status === 'retard' ? <AlertTriangle size={17} /> : <Scale size={17} />}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14.5px] font-semibold">{item.label}</span>
              <span className="block truncate text-[12.5px] text-muted">
                {b?.name} · {lot.number} · {regimeMeta[regime].short}
                {item.due && ` · ${fmtDate(item.due)} (${relDays(item.due)})`}
                {item.auto && !item.due && ` · ${item.auto.detail}`}
              </span>
            </span>
            <Status tone={statusMeta[item.status].tone}>{statusMeta[item.status].label}</Status>
            <ChevronRight size={16} className="text-faint group-hover:text-brand" />
          </button>
        ))}
      </section>
      <section className="card overflow-hidden self-start">
        <div className="border-b border-line px-6 py-4">
          <div className="text-[15px] font-bold">Régimes à confirmer</div>
          <div className="mt-0.5 text-[12.5px] text-muted">Proposés par LocMate, jamais appliqués sans votre confirmation.</div>
        </div>
        {o.toConfirm.length === 0 && <div className="p-6 text-[14px] text-muted">Tous les régimes sont confirmés.</div>}
        {o.toConfirm.map(({ lot, b, regime }) => (
          <button key={lot.id} onClick={() => onLot(lot.id)} className="group flex w-full items-center gap-3 border-b border-line px-6 py-3.5 text-left last:border-0 hover:bg-mist">
            <span className="min-w-0 flex-1">
              <span className="block text-[14.5px] font-semibold">
                {b?.name} · {lot.number}
              </span>
              <span className="block text-[12.5px] text-muted">Suggestion : {regimeMeta[regime].short} · immeuble de {b?.built}</span>
            </span>
            <Status tone="warn">À confirmer</Status>
          </button>
        ))}
      </section>
    </div>
  )
}

function Dossiers({ o, onLot }: { o: Overview; onLot: (id: string) => void }) {
  const [f, setF] = useState<Regime | 'tous'>('protege')
  const rows = o.files.filter((x) => (f === 'tous' ? true : x.regime === f)).filter((x) => x.lease || x.lot.vacantSince)
  return (
    <>
      <div className="mb-4 flex gap-2">
        {(['protege', 'loi887', 'libre', 'tous'] as const).map((r) => (
          <button key={r} onClick={() => setF(r)} className={cn('h-9 rounded-full border px-4 text-[13px] font-semibold', f === r ? 'border-navy bg-navy text-white' : 'border-line bg-white text-body')}>
            {r === 'tous' ? 'Tous' : regimeMeta[r].short}
          </button>
        ))}
      </div>
      <div className="card overflow-hidden">
        {rows.map(({ lot, b, regime, lease, items }) => {
          const done = items.filter((i) => i.status === 'fait' || i.status === 'auto_ok').length
          const late = items.some((i) => i.status === 'retard')
          return (
            <button key={lot.id} onClick={() => onLot(lot.id)} className="group flex w-full items-center gap-4 border-b border-line px-6 py-3.5 text-left last:border-0 hover:bg-mist">
              <span className="min-w-0 flex-1">
                <span className="block text-[14.5px] font-semibold">
                  {b?.name} · {lot.number}
                </span>
                <span className="block text-[12.5px] text-muted">{lease ? `Bail ${lease.ref} · depuis le ${fmtDate(lease.start)}` : `Libre depuis le ${fmtDate(lot.vacantSince!)}`}</span>
              </span>
              <Status tone={regimeTone[regime]}>{regimeMeta[regime].short}</Status>
              <span className="hidden w-40 sm:block">
                {items.length ? (
                  <>
                    <Bar value={(done / items.length) * 100} tone={late ? 'brand' : 'ok'} />
                    <span className={cn('mt-1 block text-[11.5px]', late ? 'font-semibold text-crit' : 'text-faint')}>
                      {done}/{items.length} {late ? '· délai dépassé' : 'formalités'}
                    </span>
                  </>
                ) : (
                  <span className="text-[11.5px] text-faint">Aucune formalité codée</span>
                )}
              </span>
              <ChevronRight size={16} className="text-faint group-hover:text-brand" />
            </button>
          )
        })}
      </div>
    </>
  )
}

export function LotFile({ lot }: { lot: Lot }) {
  const nav = useNavigate()
  const lease = useStore((s) => s.leases.find((l) => l.id === lot.leaseId))
  const b = useStore((s) => s.buildings.find((x) => x.id === lot.buildingId))
  const items = useChecklist(lot, lease)
  return (
    <div className="space-y-5">
      <RegimeCard lot={lot} compact />
      <div>
        <div className="mb-2 flex items-center justify-between">
          <div className="text-[14px] font-bold">Dossier de conformité</div>
          <ToValidate />
        </div>
        <ComplianceList items={items} refLabel={`${b?.name} · ${lot.number}`} />
      </div>
      <Button onClick={() => nav(`/biens/${lot.id}`)} iconRight={<ChevronRight size={15} />}>
        Ouvrir la fiche du bien
      </Button>
    </div>
  )
}

function Referentiel() {
  const params = useStore((s) => s.ruleParams)
  const [edit, setEdit] = useState<{ rule: LegalRule; which: 'delay' | 'limit' } | null>(null)
  const groups: [string, LegalRule[]][] = [
    ['Loi n° 1.235 et arrêté n° 2000-609', RULES.filter((r) => r.regimes.includes('protege'))],
    ['Loi n° 887', RULES.filter((r) => r.regimes.includes('loi887'))],
  ]
  return (
    <div className="space-y-6">
      <section className="card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[15px] font-bold">Textes consultés</div>
            <div className="text-[12.5px] text-muted">
              {RULESET} · consultés le {fmtDate(CONSULTED_AT)} sur legimonaco.mc
            </div>
          </div>
          <ToValidate />
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {Object.values(TEXTS).map((t) => (
            <a key={t.id} href={t.url} target="_blank" rel="noreferrer" className="group rounded-2xl border border-line p-4 hover:border-[#c3d6fb] hover:bg-frost/40">
              <div className="flex items-center justify-between text-[13.5px] font-bold">
                {t.title} <ExternalLink size={13} className="text-faint group-hover:text-brand" />
              </div>
              <div className="mt-1 text-[12.5px] leading-relaxed text-muted">{t.subject}</div>
              <div className="mt-2 text-[11.5px] leading-relaxed text-faint">{t.version}</div>
            </a>
          ))}
        </div>
      </section>

      {groups.map(([title, rules]) => (
        <section key={title}>
          <h3 className="mb-3 text-[15px] font-bold">{title}</h3>
          <div className="grid gap-3 md:grid-cols-2">
            {rules.map((r) => (
              <div key={r.id} className="rounded-[18px] border border-line bg-white p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-mist px-2 py-0.5 text-[11px] font-bold text-muted uppercase">{r.domain}</span>
                  <span className="font-mono text-[10.5px] text-faint">{r.id}</span>
                </div>
                <div className="mt-2 text-[14.5px] font-bold">{r.title}</div>
                <p className="mt-1 text-[13px] leading-relaxed text-muted">{r.summary}</p>
                {(['delay', 'limit'] as const).map((w) => {
                  const def = w === 'delay' ? r.delay : r.limit
                  if (!def) return null
                  const v = ruleValue(r, params, w)
                  const changed = params[`${r.id}:${w}`] !== undefined
                  return (
                    <div key={w} className="mt-3 flex items-center justify-between rounded-xl bg-frost/60 px-3 py-2 text-[13px]">
                      <span>
                        <b className="num">
                          {v} {def.unit}
                        </b>{' '}
                        {def.label}
                        {changed && <span className="ml-1 text-[11.5px] font-semibold text-warn">· modifié (texte : {def.value})</span>}
                      </span>
                      <button onClick={() => setEdit({ rule: r, which: w })} className="flex items-center gap-1 text-[12.5px] font-semibold text-brand">
                        <Pencil size={12} /> Paramétrer
                      </button>
                    </div>
                  )
                })}
                {r.note && (
                  <div className="mt-3 flex gap-2 rounded-xl bg-[#fff8eb] px-3 py-2 text-[12.5px] leading-relaxed text-[#8a4b08]">
                    <AlertTriangle size={13} className="mt-0.5 shrink-0" /> {r.note}
                  </div>
                )}
                <div className="mt-3">
                  <SourceChip rule={r} />
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}

      <section className="card p-6">
        <div className="text-[15px] font-bold">Points ouverts, à trancher avec un juriste</div>
        <div className="mt-3 divide-y divide-line">
          {OPEN_POINTS.map((p) => (
            <div key={p.title} className="flex gap-3 py-3">
              <BookOpen size={16} className="mt-0.5 shrink-0 text-warn" />
              <div>
                <div className="text-[14px] font-semibold">{p.title}</div>
                <div className="text-[13px] leading-relaxed text-muted">{p.detail}</div>
              </div>
            </div>
          ))}
        </div>
      </section>
      <ParamDialog edit={edit} onClose={() => setEdit(null)} />
    </div>
  )
}

function ParamDialog({ edit, onClose }: { edit: { rule: LegalRule; which: 'delay' | 'limit' } | null; onClose: () => void }) {
  const params = useStore((s) => s.ruleParams)
  const setRuleParam = useStore((s) => s.setRuleParam)
  const toast = useStore((s) => s.toast)
  const [v, setV] = useState('')
  const [reason, setReason] = useState('')
  const def = edit ? (edit.which === 'delay' ? edit.rule.delay : edit.rule.limit) : undefined
  return (
    <Dialog open={!!edit} onClose={onClose} width={480}>
      {edit && def && (
        <>
          <div className="text-[13px] font-semibold text-brand">Paramètre · {edit.rule.id}</div>
          <h2 className="mt-1 text-[22px] font-bold tracking-[-0.02em]">{edit.rule.title}</h2>
          <p className="mt-2 text-[13.5px] text-muted">
            Valeur issue du texte : <b>{def.value} {def.unit}</b> {def.label}. Toute modification est tracée avec son motif.
          </p>
          <div className="mt-5 grid gap-4">
            <Field label={`Nouvelle valeur (${def.unit})`}>
              <Input type="number" value={v} placeholder={String(ruleValue(edit.rule, params, edit.which))} onChange={(e) => setV(e.target.value)} />
            </Field>
            <Field label="Motif">
              <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex. avis du conseil juridique du 12/10/2026" />
            </Field>
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <Button onClick={onClose}>Annuler</Button>
            <Button
              variant="brand"
              disabled={!v || !reason.trim()}
              onClick={() => {
                setRuleParam(`${edit.rule.id}:${edit.which}`, +v, reason.trim(), `Paramètre modifié · ${edit.rule.title} : ${ruleValue(edit.rule, params, edit.which)} → ${v} ${def.unit}`)
                toast({ title: 'Paramètre enregistré', description: 'Les échéances sont recalculées sur tous les dossiers', tone: 'success' })
                setV('')
                setReason('')
                onClose()
              }}
            >
              Enregistrer
            </Button>
          </div>
        </>
      )}
    </Dialog>
  )
}

function Journal() {
  const log = useStore((s) => s.legalLog)
  return (
    <section className="card overflow-hidden">
      <div className="flex items-center gap-2 border-b border-line px-6 py-4 text-[15px] font-bold">
        <History size={16} /> Journal de conformité
        <span className="ml-auto text-[12px] font-medium text-faint">Inaltérable · chaque décision avec auteur, date et motif</span>
      </div>
      {log.map((e) => (
        <div key={e.id} className="flex gap-4 border-b border-line px-6 py-3.5 last:border-0">
          <span className="num w-24 shrink-0 text-[12.5px] text-faint">{fmtDate(e.date)}</span>
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-medium text-ink">{e.label}</div>
            <div className="text-[12.5px] text-muted">
              {e.actor}
              {e.ref && ` · ${e.ref}`}
              {e.detail && ` · ${e.detail}`}
            </div>
          </div>
        </div>
      ))}
    </section>
  )
}

export type { CheckItem }
