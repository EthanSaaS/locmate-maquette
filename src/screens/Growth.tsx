import { AnimatePresence, motion } from 'motion/react'
import { Search, Upload, AlertTriangle, ArrowLeft, ArrowRight, Building2, CalendarClock, Check, Copy, FileText, LayoutGrid, List, Phone, Plus, Sparkles, UserPlus } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { DEAL_STATUS, DOC_TEMPLATES, MESSAGE_TEMPLATES, ORIGINS, SERVICES, STAGES, potentialFees, simulate, stageOf, weightedFees, type DealStatus, type GrowthDoc, type GrowthStage, type Origin, type Prospect } from '../data/growth'
import { TODAY, addDays, daysBetween } from '../data/seed'
import type { Quartier } from '../data/types'
import { eur, fmtDate, monthLabel } from '../lib/format'
import { growthDocHtml, mandateMissing } from '../lib/growthDocs'
import { HtmlPrintPreview } from '../ui/LeasePrint'
import { AcquisitionTab } from './Acquisition'
import { useCan, useMe, useStore } from '../store/store'
import { Avatar, Button, Dialog, Field, Input, Pills, Select, Sheet, Status, cn } from '../ui/kit'
import { Page, PageHead } from '../ui/Shell'

/**
 * LocMate Growth : transformer des propriétaires prospects en mandats de gestion.
 * Saisie manuelle ou import de fichiers détenus par l'agence. Pas de collecte automatique,
 * pas d'envoi massif : les messages sont préparés, l'utilisateur les envoie lui-même.
 */
const QUARTIERS: Quartier[] = ['Monte-Carlo', 'La Condamine', 'Fontvieille', 'Larvotto', 'Jardin Exotique', 'Moneghetti', 'Monaco-Ville', 'Saint-Roman']
const active = (p: Prospect) => p.stage !== 'signe' && p.stage !== 'perdu'
const stale = (p: Prospect) => daysBetween(p.lastContact, TODAY) >= 14
const overdue = (p: Prospect) => !!p.nextAction && p.nextAction.date <= TODAY

type Tab = 'apercu' | 'prospects' | 'pipeline' | 'acquisition'

export default function Growth() {
  const [params, setParams] = useSearchParams()
  const prospects = useStore((s) => s.prospects)
  const [tab, setTab] = useState<Tab>((params.get('vue') as Tab) || 'apercu')
  const [creating, setCreating] = useState(false)
  const open = params.get('p')
  useEffect(() => {
    if (params.get('nouveau')) {
      setCreating(true)
      setParams({}, { replace: true })
    }
  }, [params])
  const setOpen = (id: string | null) => setParams(id ? { p: id } : {}, { replace: true })
  const actions = useActions()

  return (
    <Page width={1200}>
      <PageHead
        eyebrow={
          <>
            <Sparkles size={15} /> LocMate Growth · offre Performance
          </>
        }
        title="Transformez vos prospects en mandats"
        subtitle="Recevez des demandes de propriétaires, suivez-les jusqu’au mandat signé, puis ajoutez leurs biens à votre portefeuille sans rien ressaisir."
        right={
          <Button variant="brand" icon={<UserPlus size={16} />} onClick={() => setCreating(true)}>
            Nouveau prospect
          </Button>
        }
      />
      <div className="mb-6">
        <Pills
          value={tab}
          onChange={setTab}
          items={[
            { value: 'apercu', label: 'Vue d’ensemble', count: actions.length },
            { value: 'prospects', label: 'Prospects', count: prospects.filter(active).length },
            { value: 'pipeline', label: 'Pipeline' },
            { value: 'acquisition', label: 'Acquisition' },
          ]}
        />
      </div>
      {tab === 'apercu' && <Overview onOpen={setOpen} onTab={setTab} />}
      {tab === 'prospects' && <ProspectsTab onOpen={setOpen} onNew={() => setCreating(true)} />}
      {tab === 'pipeline' && <Kanban onOpen={setOpen} />}
      {tab === 'acquisition' && <AcquisitionTab onOpen={setOpen} />}
      <ProspectSheet id={open} onClose={() => setOpen(null)} />
      <NewProspect open={creating} onClose={() => setCreating(false)} onCreated={(id) => (setCreating(false), setOpen(id))} />
    </Page>
  )
}

// ── Actions du jour : tout ce qui demande une intervention, du plus urgent au moins urgent ─
type Action = { p: Prospect; label: string; when: string; late: boolean; tone: 'crit' | 'warn' | 'brand' }
const ACTION_LABEL = { appel: 'Appeler', rdv: 'Rendez-vous', relance: 'Relancer', proposition: 'Envoyer la proposition' } as const

function useActions(memberId?: string): Action[] {
  const prospects = useStore((s) => s.prospects)
  const alertDays = useStore((s) => s.proposalAlertDays)
  return useMemo(() => {
    const out: Action[] = []
    for (const p of prospects) {
      if (memberId && p.assigneeId !== memberId) continue
      if (p.stage === 'signe') {
        const mandat = p.deals?.find((d) => d.kind === 'mandat' && d.status === 'signe')
        if (!p.convertedOwnerId) out.push({ p, label: mandat ? 'Ajouter au portefeuille de gestion' : 'Importer le mandat signé', when: 'Mandat signé', late: false, tone: 'brand' })
        continue
      }
      if (p.stage === 'perdu') continue
      const pending = p.deals?.find((d) => d.kind === 'proposition' && d.status === 'envoye' && d.sentAt && daysBetween(d.sentAt, TODAY) >= alertDays)
      if (pending) out.push({ p, label: `Proposition sans réponse depuis ${daysBetween(pending.sentAt!, TODAY)} jours · relancer`, when: `Envoyée le ${fmtDate(pending.sentAt!).replace(' 2026', '')}`, late: true, tone: 'warn' })
      if (p.nextAction && p.nextAction.date <= addDays(TODAY, 1)) out.push({ p, label: `${ACTION_LABEL[p.nextAction.kind]} · ${p.nextAction.label}`, when: p.nextAction.date < TODAY ? `En retard · ${fmtDate(p.nextAction.date).replace(' 2026', '')}` : p.nextAction.date === TODAY ? 'Aujourd’hui' : 'Demain', late: p.nextAction.date < TODAY, tone: p.nextAction.date < TODAY ? 'crit' : 'brand' })
      else if (!p.nextAction || stale(p)) out.push({ p, label: 'Recontacter : aucune action prévue', when: `Dernier échange le ${fmtDate(p.lastContact).replace(' 2026', '')}`, late: false, tone: 'warn' })
    }
    const rank = { crit: 0, warn: 1, brand: 2 }
    return out.sort((a, b) => rank[a.tone] - rank[b.tone])
  }, [prospects, alertDays, memberId])
}

// ── Vue d'ensemble ────────────────────────────────────────────────
type Period = '30' | '90' | '365'
function periodStats(prospects: Prospect[], from: string, to: string) {
  const inP = (d?: string) => !!d && d >= from && d <= to
  const signed = prospects.filter((p) => p.stage === 'signe' && inP(p.deals?.find((d) => d.kind === 'mandat' && d.status === 'signe')?.date ?? p.lastContact))
  const lost = prospects.filter((p) => p.stage === 'perdu' && inP(p.lastContact))
  return {
    created: prospects.filter((p) => inP(p.createdAt)).length,
    contacted: prospects.filter((p) => p.interactions.some((i) => i.kind !== 'note' && inP(i.date))).length,
    rdv: prospects.reduce((a, p) => a + p.interactions.filter((i) => i.kind === 'rdv' && inP(i.date)).length, 0),
    proposals: prospects.reduce((a, p) => a + (p.deals ?? []).filter((d) => d.kind === 'proposition' && inP(d.sentAt)).length, 0),
    signed: signed.length,
    lots: signed.reduce((a, p) => a + p.lots, 0),
    fees: signed.reduce((a, p) => a + potentialFees(p), 0),
    conversion: signed.length + lost.length ? Math.round((signed.length / (signed.length + lost.length)) * 100) : null,
  }
}

function Overview({ onOpen, onTab }: { onOpen: (id: string) => void; onTab: (t: Tab) => void }) {
  const prospects = useStore((s) => s.prospects)
  const alertDays = useStore((s) => s.proposalAlertDays)
  const setAlert = useStore((s) => s.setProposalAlertDays)
  const team = useStore((s) => s.team)
  const update = useStore((s) => s.updateProspect)
  const toast = useStore((s) => s.toast)
  const actions = useActions()
  const [period, setPeriod] = useState<Period>('90')
  const days = +period
  const cur = periodStats(prospects, addDays(TODAY, -days), TODAY)
  const prev = periodStats(prospects, addDays(TODAY, -2 * days), addDays(TODAY, -days - 1))
  const act = prospects.filter(active)
  const rdv = act.filter((p) => p.nextAction?.kind === 'rdv' && p.nextAction.date >= TODAY)
  const pendingProps = act.filter((p) => p.deals?.some((d) => d.kind === 'proposition' && d.status === 'envoye'))
  const potential = act.reduce((a, p) => a + potentialFees(p), 0)
  // Évolution : nouveaux prospects par mois, à partir des dates de création enregistrées
  const months = ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10']
  const evo = months.map((m) => ({ m, n: prospects.filter((p) => p.createdAt.startsWith(m)).length }))
  const maxEvo = Math.max(1, ...evo.map((e) => e.n))
  const delta = (a: number, b: number) => (b === 0 ? '' : `${a - b >= 0 ? '+' : ''}${a - b} vs période préc.`)
  const done = (a: Action) => {
    if (a.p.nextAction) update(a.p.id, { nextAction: undefined }, { kind: a.p.nextAction.kind === 'rdv' ? 'rdv' : 'appel', text: `${a.p.nextAction.label} : fait` })
    toast({ title: 'C’est noté', description: 'Planifiez maintenant la prochaine étape' })
    onOpen(a.p.id)
  }
  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Stat k="Prospects actifs" v={String(act.length)} onClick={() => onTab('prospects')} />
        <Stat k="Rendez-vous à venir" v={String(rdv.length)} />
        <Stat k="Relances à faire" v={String(actions.filter((a) => a.tone !== 'brand' || a.late).length)} alert />
        <Stat k="Propositions en attente" v={String(pendingProps.length)} />
        <Stat k="Mandats remportés" v={String(prospects.filter((p) => p.stage === 'signe').length)} />
        <Stat k="Honoraires potentiels" v={eur(potential)} sub="par an · hypothèse" strong />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <section>
          <div className="mb-3 flex items-end justify-between px-1">
            <div>
              <h2 className="text-[17px] font-bold">Vos actions du jour</h2>
              <p className="text-[13px] text-muted">Ce qu’il faut faire maintenant pour ne perdre aucun mandat.</p>
            </div>
          </div>
          <div className="card divide-y divide-line">
            {actions.length === 0 && <div className="px-5 py-8 text-center text-[14px] text-muted">Tout est à jour : chaque prospect a une action planifiée.</div>}
            {actions.slice(0, 8).map((a, i) => {
              const who = team.find((m) => m.id === a.p.assigneeId)
              return (
                <div key={i} className="flex items-center gap-3 px-5 py-3.5">
                  <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', a.tone === 'crit' ? 'bg-crit' : a.tone === 'warn' ? 'bg-[#f59e0b]' : 'bg-[#8b5cf6]')} />
                  <button onClick={() => onOpen(a.p.id)} className="min-w-0 flex-1 text-left">
                    <span className="block truncate text-[14px] font-semibold">{a.label}</span>
                    <span className="block truncate text-[12.5px] text-muted">
                      {a.p.name} · {a.when}
                    </span>
                  </button>
                  {who && <Avatar name={who.name} hue={who.hue} size={24} />}
                  {a.p.nextAction && a.p.stage !== 'signe' ? (
                    <Button size="sm" icon={<Check size={13} />} onClick={() => done(a)}>
                      Fait
                    </Button>
                  ) : (
                    <Button size="sm" onClick={() => onOpen(a.p.id)}>
                      Ouvrir
                    </Button>
                  )}
                </div>
              )
            })}
          </div>
          <div className="mt-2 flex items-center gap-2 px-1 text-[12.5px] text-muted">
            Alerter quand une proposition reste sans réponse après
            <select value={alertDays} onChange={(e) => setAlert(+e.target.value)} className="rounded-lg bg-white px-2 py-1 font-semibold text-ink shadow-[var(--shadow-card)] outline-none">
              {[5, 7, 10, 14].map((n) => (
                <option key={n} value={n}>
                  {n} jours
                </option>
              ))}
            </select>
          </div>
        </section>

        <section className="space-y-4">
          <div className="card p-5">
            <div className="flex items-center justify-between">
              <div className="text-[14px] font-bold">Résultats commerciaux</div>
              <div className="flex rounded-full bg-mist p-0.5">
                {(
                  [
                    ['30', '30 j'],
                    ['90', '90 j'],
                    ['365', '12 mois'],
                  ] as const
                ).map(([k, l]) => (
                  <button key={k} onClick={() => setPeriod(k)} className={cn('rounded-full px-2.5 py-1 text-[11.5px] font-semibold', period === k ? 'bg-navy text-white' : 'text-muted')}>
                    {l}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-3 divide-y divide-line text-[13.5px]">
              {(
                [
                  ['Nouveaux prospects', cur.created, prev.created],
                  ['Prospects contactés', cur.contacted, prev.contacted],
                  ['Rendez-vous réalisés', cur.rdv, prev.rdv],
                  ['Propositions envoyées', cur.proposals, prev.proposals],
                  ['Mandats signés', cur.signed, prev.signed],
                  ['Lots gagnés', cur.lots, prev.lots],
                ] as const
              ).map(([k, v, pv]) => (
                <div key={k} className="flex items-center justify-between py-2">
                  <span className="text-muted">{k}</span>
                  <span className="flex items-baseline gap-2">
                    <span className="text-[11.5px] text-faint">{delta(v, pv)}</span>
                    <span className="num w-8 text-right font-bold">{v}</span>
                  </span>
                </div>
              ))}
              <div className="flex items-center justify-between py-2">
                <span className="text-muted">Taux de conversion</span>
                <span className="num font-bold">{cur.conversion === null ? '—' : `${cur.conversion} %`}</span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="text-muted">Honoraires annuels gagnés (est.)</span>
                <span className="num font-bold text-[#7c3aed]">{eur(cur.fees)}</span>
              </div>
            </div>
          </div>
          <div className="card p-5">
            <div className="text-[14px] font-bold">Nouveaux prospects par mois</div>
            <div className="mt-4 flex h-24 items-end gap-2">
              {evo.map((e) => (
                <div key={e.m} className="flex flex-1 flex-col items-center gap-1">
                  <span className="num text-[11px] font-semibold text-muted">{e.n || ''}</span>
                  <div className="w-full rounded-md bg-[#8b5cf6]" style={{ height: `${Math.max(4, (e.n / maxEvo) * 64)}px`, opacity: e.m === '2026-10' ? 1 : 0.45 }} />
                  <span className="text-[10.5px] text-faint">{monthLabel(e.m, true).split(' ')[0]}</span>
                </div>
              ))}
            </div>
          </div>
          <Sources compact />
        </section>
      </div>
      <p className="text-[12px] text-faint">Tous les chiffres sont calculés à partir des prospects, échanges et documents enregistrés dans LocMate (données de démonstration). Les honoraires sont des estimations, pas un chiffre d’affaires garanti.</p>
    </div>
  )
}

function Stat({ k, v, sub, alert, strong, onClick }: { k: string; v: string; sub?: string; alert?: boolean; strong?: boolean; onClick?: () => void }) {
  return (
    <button onClick={onClick} disabled={!onClick} className={cn('rounded-[20px] p-4 text-left', strong ? 'bg-navy text-white' : 'card')}>
      <div className={cn('text-[12.5px]', strong ? 'text-white/60' : 'text-muted')}>{k}</div>
      <div className={cn('num mt-1 text-[22px] font-bold tracking-[-0.02em]', alert && +v > 0 && 'text-crit')}>{v}</div>
      {sub && <div className={cn('text-[11.5px]', strong ? 'text-white/50' : 'text-faint')}>{sub}</div>}
    </button>
  )
}

/** Sources d'acquisition : uniquement ce que l'agence a enregistré. */
function Sources({ compact }: { compact?: boolean }) {
  const prospects = useStore((s) => s.prospects)
  const rows = ORIGINS.map((o) => {
    const ps = prospects.filter((p) => p.origin === o)
    return { o, n: ps.length, signed: ps.filter((p) => p.stage === 'signe').length }
  })
    .filter((r) => r.n > 0)
    .sort((a, b) => b.signed - a.signed || b.n - a.n)
  const max = Math.max(1, ...rows.map((r) => r.n))
  return (
    <div className="card p-5">
      <div className="text-[14px] font-bold">D’où viennent vos prospects</div>
      {!compact && <p className="mt-0.5 text-[12.5px] text-muted">Demandes reçues et mandats signés par source, depuis le début.</p>}
      <div className="mt-3 space-y-2.5">
        {rows.map((r) => (
          <div key={r.o} className="text-[13px]">
            <div className="flex justify-between">
              <span>{r.o}</span>
              <span className="num text-muted">
                {r.n} prospect{r.n > 1 ? 's' : ''} · <b className="text-ink">{r.signed} mandat{r.signed > 1 ? 's' : ''}</b>
              </span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-mist">
              <div className="h-full rounded-full bg-[#8b5cf6]" style={{ width: `${(r.n / max) * 100}%` }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Prospects : recherche, filtres, liste ─────────────────────────
function ProspectsTab({ onOpen, onNew }: { onOpen: (id: string) => void; onNew: () => void }) {
  const prospects = useStore((s) => s.prospects)
  const team = useStore((s) => s.team)
  const me = useMe()
  const [q, setQ] = useState('')
  const [stage, setStage] = useState<'actifs' | GrowthStage | 'tous'>('actifs')
  const [origin, setOrigin] = useState<'' | Origin>('')
  const [who, setWho] = useState('')
  const norm = (x: string) => x.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  const rows = prospects
    .filter((p) => (stage === 'tous' ? true : stage === 'actifs' ? active(p) : p.stage === stage) && (!origin || p.origin === origin) && (!who || p.assigneeId === who) && (!q || norm(`${p.name} ${p.quartier} ${p.email ?? ''} ${p.phone ?? ''}`).includes(norm(q))))
    .sort((a, b) => (a.nextAction?.date ?? '9').localeCompare(b.nextAction?.date ?? '9'))
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex h-10 min-w-[240px] flex-1 items-center gap-2 rounded-full bg-white px-4 shadow-[var(--shadow-card)]">
          <Search size={15} className="text-faint" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom, quartier, e-mail, téléphone…" className="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none" />
        </div>
        <Select value={stage} onChange={(e) => setStage(e.target.value as typeof stage)} className="!h-10 !w-[180px] !text-[13px]">
          <option value="actifs">En cours</option>
          {STAGES.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
            </option>
          ))}
          <option value="tous">Tous</option>
        </Select>
        <Select value={origin} onChange={(e) => setOrigin(e.target.value as Origin)} className="!h-10 !w-[180px] !text-[13px]">
          <option value="">Toutes les sources</option>
          {ORIGINS.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </Select>
        <Select value={who} onChange={(e) => setWho(e.target.value)} className="!h-10 !w-[170px] !text-[13px]">
          <option value="">Toute l’équipe</option>
          <option value={me.id}>Mes prospects</option>
          {team
            .filter((m) => m.id !== me.id)
            .map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
        </Select>
      </div>
      <ListView rows={rows} onOpen={onOpen} />
      {rows.length === 0 && (
        <div className="card mt-3 p-8 text-center text-[14px] text-muted">
          Aucun prospect ne correspond.{' '}
          <button onClick={onNew} className="font-semibold text-brand">
            Ajouter un prospect
          </button>
        </div>
      )}
    </div>
  )
}

// ── Pipeline ──────────────────────────────────────────────────────
function Kanban({ onOpen }: { onOpen: (id: string) => void }) {
  const prospects = useStore((s) => s.prospects)
  const update = useStore((s) => s.updateProspect)
  const toast = useStore((s) => s.toast)
  const cols = STAGES.filter((s) => s.key !== 'perdu')
  const move = (p: Prospect, dir: 1 | -1) => {
    const i = cols.findIndex((c) => c.key === p.stage)
    const to = cols[i + dir]
    if (!to) return
    if (to.key === 'signe') return onOpen(p.id) // la signature se confirme dans la fiche
    update(p.id, { stage: to.key }, { kind: 'note', text: `Étape : ${to.label}` })
    toast({ title: `${p.name} · ${to.label}` })
  }
  return (
    <div className="no-scrollbar -mx-2 flex gap-3 overflow-x-auto px-2 pb-4">
      {cols.map((c) => {
        const items = prospects.filter((p) => p.stage === c.key)
        return (
          <div key={c.key} className="w-[250px] shrink-0">
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-[13px] font-bold">{c.label}</span>
              <span className="text-[12px] text-faint">
                {items.length} · {c.probability} %
              </span>
            </div>
            <div className="space-y-2 rounded-[20px] bg-mist/70 p-2">
              {items.length === 0 && <div className="px-2 py-6 text-center text-[12px] text-faint">Aucun</div>}
              <AnimatePresence>
                {items.map((p) => (
                  <motion.div key={p.id} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="card p-3.5">
                    <button onClick={() => onOpen(p.id)} className="w-full text-left">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[14px] leading-snug font-semibold">{p.name}</span>
                        {p.priority === 'haute' && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#f59e0b]" />}
                      </div>
                      <div className="mt-1 text-[12px] text-muted">
                        {p.lots} lot{p.lots > 1 ? 's' : ''} · {p.quartier}
                      </div>
                      <div className="num mt-2 text-[13.5px] font-bold text-brand">{eur(potentialFees(p))} / an</div>
                      {p.nextAction && <div className={cn('mt-1 text-[11.5px]', overdue(p) ? 'font-semibold text-warn' : 'text-faint')}>{p.nextAction.label} · {fmtDate(p.nextAction.date)}</div>}
                      <StateBadge p={p} />
                    </button>
                    {c.key !== 'signe' && (
                      <div className="mt-2 flex justify-between border-t border-line pt-2">
                        <button onClick={() => move(p, -1)} disabled={c.key === 'nouveau'} className="flex h-7 w-7 items-center justify-center rounded-full text-faint hover:bg-mist disabled:opacity-30">
                          <ArrowLeft size={14} />
                        </button>
                        <button onClick={() => move(p, 1)} className="flex h-7 items-center gap-1 rounded-full px-2 text-[12px] font-semibold text-brand hover:bg-frost">
                          Étape suivante <ArrowRight size={13} />
                        </button>
                      </div>
                    )}
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function ListView({ rows, onOpen }: { rows: Prospect[]; onOpen: (id: string) => void }) {
  const team = useStore((s) => s.team)
  if (rows.length === 0) return null
  return (
    <div className="card overflow-hidden">
      <div className="hidden grid-cols-[1.6fr_1.1fr_1fr_70px_1fr_1.4fr] border-b border-line bg-mist/60 px-5 py-3 text-[12.5px] font-semibold text-muted md:grid">
        <span>Prospect</span>
        <span>Étape</span>
        <span>Source</span>
        <span className="text-right">Lots</span>
        <span className="text-right">Valeur / an</span>
        <span className="pl-4">Prochaine action</span>
      </div>
      {rows.map((p) => (
        <button key={p.id} onClick={() => onOpen(p.id)} className="grid w-full grid-cols-[1fr_auto] items-center gap-2 border-b border-line px-5 py-3 text-left text-[13.5px] last:border-0 hover:bg-mist/50 md:grid-cols-[1.6fr_1.1fr_1fr_70px_1fr_1.4fr]">
          <span className="min-w-0">
            <span className="block truncate font-semibold">{p.name}</span>
            <span className="block truncate text-[12px] text-muted">
              {p.quartier} · {team.find((m) => m.id === p.assigneeId)?.name}
            </span>
          </span>
          <span>
            <Status tone={p.stage === 'signe' ? 'ok' : p.stage === 'perdu' ? 'neutral' : p.stage === 'negociation' || p.stage === 'proposition' ? 'brand' : 'neutral'}>{stageOf(p.stage).label}</Status>
          </span>
          <span className="hidden truncate text-muted md:block">{p.origin}</span>
          <span className="num hidden text-right md:block">{p.lots}</span>
          <span className="num hidden text-right font-semibold md:block">{eur(potentialFees(p))}</span>
          <span className={cn('hidden truncate pl-4 text-[12.5px] md:block', overdue(p) ? 'font-semibold text-warn' : 'text-muted')}>{p.nextAction ? `${p.nextAction.label} · ${fmtDate(p.nextAction.date).replace(' 2026', '')}` : '—'}</span>
        </button>
      ))}
    </div>
  )
}

// ── Fiche d'opportunité ───────────────────────────────────────────
function ProspectSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const nav = useNavigate()
  const p = useStore((s) => s.prospects.find((x) => x.id === id))
  const team = useStore((s) => s.team)
  const buildings = useStore((s) => s.buildings)
  const update = useStore((s) => s.updateProspect)
  const addTask = useStore((s) => s.addTask)
  const toast = useStore((s) => s.toast)
  const me = useMe()
  const [note, setNote] = useState('')
  const [kind, setKind] = useState<'appel' | 'rdv' | 'email' | 'note'>('appel')
  const [tpl, setTpl] = useState('')
  const [confirmSign, setConfirmSign] = useState(false)
  const [converting, setConverting] = useState(false)
  const [next, setNext] = useState({ kind: 'relance' as 'appel' | 'rdv' | 'relance' | 'proposition', date: '2026-10-22', label: '' })
  useEffect(() => {
    setNote('')
    setTpl('')
  }, [id])
  if (!p) return <Sheet open={false} onClose={onClose}>{null}</Sheet>
  const b = buildings.find((x) => x.id === p.buildingId)
  const fees = potentialFees(p)
  const setStage = (s: GrowthStage) => {
    if (s === p.stage) return
    if (s === 'signe') return setConfirmSign(true)
    update(p.id, { stage: s }, { kind: 'note', text: `Étape : ${stageOf(s).label}` })
  }
  const template = MESSAGE_TEMPLATES.find((t) => t.id === tpl)
  const filled = template?.text.replaceAll('{nom}', p.name).replaceAll('{lots}', String(p.lots)).replaceAll('{quartier}', p.quartier).replaceAll('{taux}', String(p.rate).replace('.', ',')).replaceAll('{date}', p.nextAction ? fmtDate(p.nextAction.date) : 'à convenir')

  return (
    <Sheet open={!!p} onClose={onClose} width={640} title={p.name} subtitle={`${p.kind === 'societe' ? 'Société' : 'Particulier'} · ${p.origin} · depuis le ${fmtDate(p.createdAt)}`}>
      <div className="space-y-7">
        <div className="flex flex-wrap gap-1.5">
          {STAGES.map((s) => (
            <button key={s.key} onClick={() => setStage(s.key)} className={cn('h-8 rounded-full border px-3 text-[12.5px] font-semibold transition', p.stage === s.key ? (s.key === 'perdu' ? 'border-line-strong bg-mist text-body' : 'border-navy bg-navy text-white') : 'border-line bg-white text-body hover:border-line-strong')}>
              {s.label}
            </button>
          ))}
        </div>

        {p.stage === 'signe' && !p.convertedOwnerId && (
          <div className="rounded-[20px] border border-ok/25 bg-ok-bg/60 p-5">
            <div className="text-[15px] font-bold text-ok">Mandat signé</div>
            <p className="mt-1 text-[13.5px] text-body">Le propriétaire, son mandat et ses biens sont repris de cette fiche. Vous vérifiez, vous choisissez le gestionnaire, et le bien apparaît sur la carte et dans la gestion.</p>
            <Button variant="brand" className="mt-4" icon={<Building2 size={16} />} onClick={() => setConverting(true)}>
              Ajouter au portefeuille de gestion
            </Button>
          </div>
        )}
        {p.convertedOwnerId && (
          <button onClick={() => nav(`/proprietaires/${p.convertedOwnerId}`)} className="flex w-full items-center justify-between rounded-[20px] bg-ok-bg px-5 py-4 text-left text-[14px] font-semibold text-ok">
            Bien ajouté à votre portefeuille · voir le propriétaire <ArrowRight size={16} />
          </button>
        )}

        <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-[14px]">
          <Info k="Contact" v={[p.email, p.phone].filter(Boolean).join(' · ') || 'À compléter'} />
          <Info k="Biens" v={b ? `${b.name} · ${p.units.length ? `lots ${p.units.join(', ')}` : `${p.lots} lots`}` : `${p.address ?? p.quartier} · ${p.lots} lots`} />
          <div>
            <div className="text-[12px] text-faint">Responsable</div>
            <select value={p.assigneeId} onChange={(e) => update(p.id, { assigneeId: e.target.value }, { kind: 'note', text: `Attribué à ${team.find((m) => m.id === e.target.value)?.name}` })} className="mt-0.5 w-full bg-transparent text-[14px] font-medium outline-none">
              {team.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <div className="text-[12px] text-faint">Priorité</div>
            <select value={p.priority} onChange={(e) => update(p.id, { priority: e.target.value as Prospect['priority'] })} className="mt-0.5 w-full bg-transparent text-[14px] font-medium outline-none">
              <option value="haute">Haute</option>
              <option value="normale">Normale</option>
              <option value="basse">Basse</option>
            </select>
          </div>
        </div>
        {p.notes && <p className="rounded-2xl bg-mist p-4 text-[13.5px] leading-relaxed text-body">{p.notes}</p>}
        {b ? (
          <button onClick={() => nav(`/immeubles/${b.id}`)} className="flex items-center gap-1.5 text-[13.5px] font-semibold text-brand">
            <Building2 size={14} /> Voir {b.name} : les lots du prospect y sont signalés
          </button>
        ) : (
          <p className="text-[12.5px] text-faint">Adresse non rattachée à un immeuble connu : pas de point sur la carte tant qu’elle n’est pas vérifiée.</p>
        )}

        <div className="rounded-[20px] border border-line p-5">
          <div className="text-[13px] font-semibold text-body">Potentiel du mandat</div>
          <div className="mt-3 grid grid-cols-3 gap-3">
            <Field label="Lots">
              <Input type="number" value={p.lots} onChange={(e) => update(p.id, { lots: Math.max(0, +e.target.value) })} />
            </Field>
            <Field label="Loyer / lot / mois">
              <Input type="number" value={p.rentEstimate} onChange={(e) => update(p.id, { rentEstimate: Math.max(0, +e.target.value) })} suffix="€" />
            </Field>
            <Field label="Honoraires">
              <Input type="number" step="0.5" value={p.rate} onChange={(e) => update(p.id, { rate: Math.max(0, +e.target.value) })} suffix="%" />
            </Field>
          </div>
          <div className="mt-4 flex items-end justify-between">
            <div>
              <div className="text-[12.5px] text-muted">Honoraires annuels potentiels</div>
              <div className="num text-[26px] font-bold tracking-[-0.03em] text-brand">{eur(fees)}</div>
            </div>
            <div className="text-right text-[12.5px] text-muted">
              {p.lots} × {eur(p.rentEstimate)} × 12 × {p.rate} %
              <br />
              Pondéré ({stageOf(p.stage).probability} %) : {eur(weightedFees(p))}
            </div>
          </div>
          <p className="mt-2 text-[11.5px] text-faint">Hypothèse de travail, modifiable, jamais un chiffre d’affaires garanti.</p>
        </div>

        <div>
          <div className="mb-3 text-[13px] font-semibold text-body">Prochaine action</div>
          {p.nextAction && (
            <div className={cn('mb-3 flex items-center justify-between rounded-2xl px-4 py-3 text-[13.5px]', overdue(p) ? 'bg-warn-bg text-warn' : 'bg-frost/60 text-electric')}>
              <span className="font-semibold">{p.nextAction.label}</span>
              <span>{fmtDate(p.nextAction.date)}</span>
            </div>
          )}
          <div className="grid grid-cols-[140px_150px_1fr_auto] gap-2">
            <Select value={next.kind} onChange={(e) => setNext({ ...next, kind: e.target.value as typeof next.kind })} className="!h-10 !text-[13.5px]">
              <option value="appel">Appel</option>
              <option value="rdv">Rendez-vous</option>
              <option value="relance">Relance</option>
              <option value="proposition">Proposition</option>
            </Select>
            <Input type="date" value={next.date} onChange={(e) => setNext({ ...next, date: e.target.value })} className="!h-10 !text-[13.5px]" />
            <Input value={next.label} onChange={(e) => setNext({ ...next, label: e.target.value })} placeholder="Ex. rappeler après le conseil" className="!h-10 !text-[13.5px]" />
            <Button
              disabled={!next.label.trim()}
              onClick={() => (
                update(p.id, { nextAction: { kind: next.kind, date: next.date, label: next.label.trim() } }, { kind: 'note', text: `Action planifiée : ${next.label.trim()} le ${fmtDate(next.date)}` }),
                addTask({ title: `${next.label.trim()} · ${p.name}`, kind: 'prospect', assigneeId: p.assigneeId, due: next.date, link: `/growth?p=${p.id}`, source: 'manuel' }),
                toast({ title: 'Action planifiée', description: `Tâche créée pour ${team.find((m) => m.id === p.assigneeId)?.name}` }),
                setNext({ ...next, label: '' })
              )}
            >
              Planifier
            </Button>
          </div>
        </div>

        <div>
          <div className="mb-3 text-[13px] font-semibold text-body">Historique des échanges</div>
          <div className="relative space-y-3.5 pl-5">
            <span className="absolute top-1 bottom-1 left-[5px] w-px bg-line" />
            {[...p.interactions].reverse().map((it, i) => (
              <div key={i} className="relative">
                <span className="absolute top-1.5 -left-5 h-[11px] w-[11px] rounded-full border-2 border-white bg-brand" />
                <div className="text-[13.5px]">{it.text}</div>
                <div className="text-[12px] text-faint">
                  {fmtDate(it.date)} · {{ appel: 'Appel', rdv: 'Rendez-vous', email: 'E-mail', note: 'Note', proposition: 'Proposition' }[it.kind]} · {it.by}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 flex gap-2">
            <Select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className="!h-11 !w-[150px] !text-[13.5px]">
              <option value="appel">Appel</option>
              <option value="rdv">Compte rendu de RDV</option>
              <option value="email">E-mail</option>
              <option value="note">Note</option>
            </Select>
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ce qui s’est dit" />
            <Button disabled={!note.trim()} onClick={() => (update(p.id, {}, { kind, text: note.trim() }), setNote(''))}>
              Ajouter
            </Button>
          </div>
        </div>

        <Visits p={p} />

        <Deals p={p} />

        <div>
          <div className="mb-3 text-[13px] font-semibold text-body">Message préparé</div>
          <Select value={tpl} onChange={(e) => setTpl(e.target.value)} className="!h-11 !text-[13.5px]">
            <option value="">Choisir un modèle</option>
            {MESSAGE_TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </Select>
          {filled && (
            <div className="mt-3 rounded-2xl bg-mist p-4 text-[13.5px] leading-relaxed">
              {filled}
              <div className="mt-3 flex items-center justify-between">
                <span className="text-[11.5px] text-faint">Préparé, pas envoyé : copiez-le dans votre messagerie.</span>
                <Button size="sm" icon={<Copy size={13} />} onClick={() => (navigator.clipboard?.writeText(filled).catch(() => {}), update(p.id, {}, { kind: 'email', text: `Message préparé : ${template!.label}` }), toast({ title: 'Message copié' }))}>
                  Copier
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
      <ConfirmSign open={confirmSign} onClose={() => setConfirmSign(false)} onConfirm={() => (update(p.id, { stage: 'signe', nextAction: undefined }, { kind: 'note', text: `Mandat signé, confirmé par ${me.name}` }), setConfirmSign(false))} name={p.name} />
      <ConvertDialog p={p} open={converting} onClose={() => setConverting(false)} />
    </Sheet>
  )
}

function Info({ k, v }: { k: string; v: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[12px] text-faint">{k}</div>
      <div className="truncate font-medium">{v}</div>
    </div>
  )
}

function ConfirmSign({ open, onClose, onConfirm, name }: { open: boolean; onClose: () => void; onConfirm: () => void; name: string }) {
  const [ok, setOk] = useState(false)
  return (
    <Dialog open={open} onClose={onClose} width={460}>
      <h2 className="text-[22px] font-bold tracking-[-0.02em]">Confirmer le mandat signé</h2>
      <p className="mt-1.5 text-[14px] text-muted">LocMate ne fait pas signer le mandat : vous confirmez qu’il a été signé avec {name}, sur papier ou par un service de signature.</p>
      <label className="mt-5 flex cursor-pointer items-start gap-3 text-[14px]">
        <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#1f6bff]" /> Je confirme que le mandat de gestion est signé par les deux parties.
      </label>
      <Button variant="brand" className="mt-6 w-full" icon={<Check size={16} />} disabled={!ok} onClick={() => (onConfirm(), setOk(false))}>
        Confirmer
      </Button>
    </Dialog>
  )
}

function ConvertDialog({ p, open, onClose }: { p: Prospect; open: boolean; onClose: () => void }) {
  const nav = useNavigate()
  const owners = useStore((s) => s.owners)
  const buildings = useStore((s) => s.buildings)
  const convert = useStore((s) => s.convertProspect)
  const team = useStore((s) => s.team)
  const buildingManager = useStore((s) => s.buildingManager)
  const setBuildingManager = useStore((s) => s.setBuildingManager)
  const setLotManager = useStore((s) => s.setLotManager)
  const canTeam = useCan('team_management')
  const [manager, setManager] = useState(p.assigneeId)
  const toast = useStore((s) => s.toast)
  const b = buildings.find((x) => x.id === p.buildingId)
  const visit = useStore((s) => s.visits).filter((x) => x.prospectId === p.id && x.status === 'terminee').sort((a, z) => z.date.localeCompare(a.date))[0]
  const initial = () => ({ name: p.name, email: p.email ?? '', phone: p.phone ?? '', address: b ? `${b.address}, 98000 Monaco` : p.address ?? '', kind: p.kind, rate: p.rate, units: p.units.length ? p.units : visit?.property.unit ? [visit.property.unit] : [], rent: p.rentEstimate })
  const [d, setD] = useState(initial)
  useEffect(() => setD(initial()), [p.id, open])
  const newB = !b && visit && (visit.property.buildingName || visit.property.address) ? { name: visit.property.buildingName || visit.property.address, address: visit.property.address, quartier: visit.property.quartier, floors: Math.max(visit.property.floor ?? 1, 1) } : undefined
  const lotInfo = visit ? { type: visit.property.type, surface: visit.property.surface, rooms: visit.property.rooms, floor: visit.property.floor, charges: visit.charges } : undefined
  const norm = (x: string) => x.trim().toLowerCase()
  const dup = useMemo(() => owners.find((o) => (d.email && norm(o.email) === norm(d.email)) || norm(o.name) === norm(d.name)), [owners, d.email, d.name])
  const go = () => {
    const r = convert(p.id, { ...d, lot: lotInfo, newBuilding: newB })
    if (manager) {
      if (r.buildingId && !buildingManager[r.buildingId]) setBuildingManager(r.buildingId, manager)
      else r.lots.forEach((l) => setLotManager(l, manager))
    }
    toast({ title: 'Bien ajouté au portefeuille de gestion', description: `${r.existing ? 'Propriétaire existant rattaché' : 'Nouveau propriétaire'} · ${r.lots.length} lot(s) · visible sur la carte`, action: r.lots[0] ? { label: 'Créer le bail', to: `/bail?lot=${r.lots[0]}` } : undefined })
    onClose()
    nav(r.buildingId ? `/immeubles/${r.buildingId}` : `/proprietaires/${r.ownerId}`)
  }
  return (
    <Dialog open={open} onClose={onClose} width={540}>
      <h2 className="text-[22px] font-bold tracking-[-0.02em]">Ajouter au portefeuille de gestion</h2>
      <p className="mt-1.5 text-[14px] text-muted">Repris de la fiche prospect. Vérifiez avant de valider : le propriétaire, son mandat et ses lots rejoignent votre portefeuille.</p>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Field label="Propriétaire" className="col-span-2">
          <Input value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
        </Field>
        <Field label="E-mail">
          <Input value={d.email} onChange={(e) => setD({ ...d, email: e.target.value })} />
        </Field>
        <Field label="Téléphone">
          <Input value={d.phone} onChange={(e) => setD({ ...d, phone: e.target.value })} />
        </Field>
        <Field label="Adresse" className="col-span-2">
          <Input value={d.address} onChange={(e) => setD({ ...d, address: e.target.value })} />
        </Field>
        <Field label="Honoraires du mandat">
          <Input type="number" step="0.5" value={d.rate} onChange={(e) => setD({ ...d, rate: +e.target.value })} suffix="% TTC" />
        </Field>
        <Field label="Loyer estimé par lot">
          <Input type="number" value={d.rent} onChange={(e) => setD({ ...d, rent: +e.target.value })} suffix="€" />
        </Field>
      </div>
      {b ? (
        <div className="mt-4 rounded-2xl bg-mist p-4 text-[13.5px]">
          <div className="font-semibold">Lots créés dans {b.name}</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {p.units.map((u) => (
              <label key={u} className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[13px]">
                <input type="checkbox" checked={d.units.includes(u)} onChange={() => setD({ ...d, units: d.units.includes(u) ? d.units.filter((x) => x !== u) : [...d.units, u] })} className="accent-[#1f6bff]" /> {u}
              </label>
            ))}
          </div>
        </div>
      ) : (
        newB ? (
          <div className="mt-4 rounded-2xl bg-mist p-4 text-[13px]">
            <div className="font-semibold">Nouvel immeuble créé : {newB.name}</div>
            <div className="text-muted">
              {newB.address} · {newB.quartier} · lot {d.units[0] ?? 'à préciser'} · repris de la visite
            </div>
            <div className="mt-1 text-[12px] text-faint">Si un immeuble du même nom existe déjà, le lot y est rattaché, sans doublon.</div>
          </div>
        ) : (
          <div className="mt-4 rounded-2xl bg-mist p-4 text-[13px] text-muted">Immeuble non encore connu : le propriétaire et son mandat sont créés, les biens s’ajoutent ensuite depuis « Nouveau bien ».</div>
        )
      )}
      {canTeam && (
        <Field label="Gestionnaire responsable du bien" className="mt-4">
          <Select value={manager} onChange={(e) => setManager(e.target.value)}>
            {team.filter((m) => m.role !== 'comptable').map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {dup && <div className="mt-3 rounded-2xl bg-warn-bg px-4 py-3 text-[13px] text-body">Propriétaire déjà présent : <b>{dup.name}</b>. Il sera rattaché, sans doublon.</div>}
      <Button variant="brand" className="mt-6 w-full" disabled={!d.name.trim()} onClick={go}>
        Ajouter au portefeuille
      </Button>
    </Dialog>
  )
}

function NewProspect({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const add = useStore((s) => s.addProspect)
  const team = useStore((s) => s.team)
  const buildings = useStore((s) => s.buildings)
  const lots = useStore((s) => s.lots)
  const me = useMe()
  const toast = useStore((s) => s.toast)
  const [more, setMore] = useState(false)
  const blank = { name: '', kind: 'personne' as Prospect['kind'], email: '', phone: '', origin: 'Recommandation' as Origin, quartier: 'Monte-Carlo' as Quartier, buildingId: '', units: [] as string[], lots: 1, rent: 5000, rate: 6, assigneeId: me.id }
  const [f, setF] = useState(blank)
  useEffect(() => {
    if (open) (setF({ ...blank, assigneeId: me.id }), setMore(false))
  }, [open])
  const b = buildings.find((x) => x.id === f.buildingId)
  const free = b ? Array.from({ length: b.floors }, (_, i) => i + 1).flatMap((fl) => Array.from({ length: b.perFloor }, (_, k) => `${fl}${'ABC'[k]}`)).filter((u) => !lots.some((l) => l.buildingId === b.id && l.number === u)) : []
  const save = () => {
    const id = add({ name: f.name.trim(), kind: f.kind, email: f.email || undefined, phone: f.phone || undefined, origin: f.origin, quartier: b?.quartier ?? f.quartier, buildingId: b?.id, units: f.units, lots: f.units.length || f.lots, rentEstimate: f.rent, rate: f.rate, assigneeId: f.assigneeId, stage: 'nouveau', priority: 'normale', nextAction: { kind: 'appel', date: addDays(TODAY, 1), label: 'Premier appel' }, lastContact: TODAY, notes: '' })
    toast({ title: 'Prospect ajouté', description: 'Premier appel planifié demain, dans vos actions du jour' })
    onCreated(id)
  }
  return (
    <Dialog open={open} onClose={onClose} width={560}>
      <h2 className="text-[22px] font-bold tracking-[-0.02em]">Nouveau prospect propriétaire</h2>
      <p className="mt-1.5 text-[14px] text-muted">Un nom et un moyen de contact suffisent. Vous compléterez la fiche au fil des échanges.</p>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Field label="Nom" className="col-span-2">
          <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Ex. M. Olivier Grimaldi" />
        </Field>
        <Field label="E-mail">
          <Input value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        </Field>
        <Field label="Téléphone">
          <Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        </Field>
        <Field label="Immeuble concerné (facultatif)" className="col-span-2">
          <Select value={f.buildingId} onChange={(e) => setF({ ...f, buildingId: e.target.value, units: [] })}>
            <option value="">Pas encore connu</option>
            {buildings.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} · {x.quartier}
              </option>
            ))}
          </Select>
        </Field>
        <button onClick={() => setMore(!more)} className="col-span-2 text-left text-[13px] font-semibold text-brand">
          {more ? 'Moins de détails' : 'Plus de détails : source, responsable, lots, loyer'}
        </button>
        {more && (
          <>
        <Field label="Origine du contact">
          <Select value={f.origin} onChange={(e) => setF({ ...f, origin: e.target.value as Origin })}>
            {ORIGINS.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </Select>
        </Field>
        <Field label="Responsable">
          <Select value={f.assigneeId} onChange={(e) => setF({ ...f, assigneeId: e.target.value })}>
            {team.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        </Field>
        {b ? (
          <div className="col-span-2 flex flex-wrap gap-1.5">
            {free.map((u) => (
              <button key={u} onClick={() => setF({ ...f, units: f.units.includes(u) ? f.units.filter((x) => x !== u) : [...f.units, u] })} className={cn('h-8 rounded-full border px-3 text-[12.5px] font-semibold', f.units.includes(u) ? 'border-brand bg-frost text-electric' : 'border-line text-body')}>
                {u}
              </button>
            ))}
          </div>
        ) : (
          <Field label="Quartier">
            <Select value={f.quartier} onChange={(e) => setF({ ...f, quartier: e.target.value as Quartier })}>
              {QUARTIERS.map((q) => (
                <option key={q}>{q}</option>
              ))}
            </Select>
          </Field>
        )}
        {!b && (
          <Field label="Nombre de lots">
            <Input type="number" value={f.lots} onChange={(e) => setF({ ...f, lots: Math.max(1, +e.target.value) })} />
          </Field>
        )}
        <Field label="Loyer estimé / lot / mois">
          <Input type="number" value={f.rent} onChange={(e) => setF({ ...f, rent: +e.target.value })} suffix="€" />
        </Field>
        <Field label="Taux d’honoraires envisagé">
          <Input type="number" step="0.5" value={f.rate} onChange={(e) => setF({ ...f, rate: +e.target.value })} suffix="%" />
        </Field>
          </>
        )}
      </div>
      <Button variant="brand" className="mt-6 w-full" disabled={f.name.trim().length < 2 || !(f.email.trim() || f.phone.trim())} onClick={save}>
        Ajouter le prospect
      </Button>
    </Dialog>
  )
}


// ── Propositions et mandat : préparer, prévisualiser, suivre ──────
function Deals({ p }: { p: Prospect }) {
  const agency = useStore((s) => s.agency)
  const buildings = useStore((s) => s.buildings)
  const addDeal = useStore((s) => s.addDeal)
  const updateDeal = useStore((s) => s.updateDeal)
  const update = useStore((s) => s.updateProspect)
  const toast = useStore((s) => s.toast)
  const me = useMe()
  const [params, setParams] = useSearchParams()
  const [editing, setEditing] = useState<null | 'proposition' | 'mandat'>(params.get('preparer') === 'proposition' ? 'proposition' : null)
  useEffect(() => {
    if (params.get('preparer')) setParams({ p: p.id }, { replace: true })
  }, [])
  const [preview, setPreview] = useState<GrowthDoc | null>(null)
  const b = buildings.find((x) => x.id === p.buildingId)
  const visit = useStore((s) => s.visits).filter((x) => x.prospectId === p.id && x.status === 'terminee').sort((a, z) => z.date.localeCompare(a.date))[0]
  const deals = p.deals ?? []
  const missing = mandateMissing(p, b)
  const hasProposal = deals.some((d) => d.kind === 'proposition')
  const hasMandate = deals.some((d) => d.kind === 'mandat')
  const setStatus = (d: GrowthDoc, st: DealStatus) => {
    if (d.kind === 'mandat' && (st === 'pret' || st === 'envoye') && missing.length) {
      toast({ title: 'Informations obligatoires manquantes', description: missing.join(' · ') })
      return
    }
    if (st === 'signe' && d.kind === 'mandat' && !d.signedFile) {
      toast({ title: 'Importez d’abord le mandat signé', description: 'La signature se fait hors de LocMate : joignez le scan pour confirmer.' })
      return
    }
    updateDeal(p.id, d.id, { status: st, sentAt: st === 'envoye' ? TODAY : d.sentAt })
    const label = d.kind === 'proposition' ? 'Proposition' : 'Mandat'
    if (st === 'envoye') update(p.id, { stage: d.kind === 'proposition' && ['nouveau', 'contact', 'rdv'].includes(p.stage) ? 'proposition' : p.stage, nextAction: { kind: 'relance', date: addDays(TODAY, 7), label: `Relancer sur ${d.kind === 'proposition' ? 'la proposition' : 'le mandat'}` } }, { kind: 'proposition', text: `${label} marquée envoyée (envoi fait par vous)` })
    else if (st === 'signe' && d.kind === 'mandat') update(p.id, { stage: 'signe', nextAction: undefined }, { kind: 'note', text: `Mandat signé, confirmé par ${me.name} (scan importé)` })
    else if (st === 'signe' && d.kind === 'proposition') update(p.id, { stage: 'negociation' }, { kind: 'note', text: 'Proposition acceptée : mandat à préparer' })
    else if (st === 'refuse') update(p.id, {}, { kind: 'note', text: `${label} refusée` })
    else update(p.id, {}, { kind: 'note', text: `${label} : ${DEAL_STATUS[st].toLowerCase()}` })
  }
  return (
    <div>
      <div className="mb-3 flex items-center justify-between text-[13px] font-semibold text-body">
        <span>Proposition et mandat</span>
        <span className="flex gap-3">
          {!hasProposal && (
            <button onClick={() => setEditing('proposition')} className="flex items-center gap-1 text-brand">
              <Plus size={14} /> Proposition
            </button>
          )}
          {!hasMandate && (
            <button onClick={() => setEditing('mandat')} className="flex items-center gap-1 text-brand">
              <Plus size={14} /> Mandat
            </button>
          )}
        </span>
      </div>
      {deals.length === 0 && <div className="rounded-2xl border border-dashed border-line-strong px-4 py-4 text-[13px] text-muted">Préparez une proposition de gestion à partir de cette fiche : coordonnées, biens et honoraires sont repris automatiquement.</div>}
      <div className="space-y-3">
        {deals.map((d) => (
          <div key={d.id} className="rounded-[18px] border border-line p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[14.5px] font-semibold">{d.kind === 'proposition' ? 'Proposition de gestion' : 'Mandat de gestion'}</div>
                <div className="text-[12px] text-muted">
                  {DOC_TEMPLATES[d.kind].find((t) => t.id === d.template)?.label} · {String(d.rate).replace('.', ',')} % · préparé le {fmtDate(d.date)}
                  {d.sentAt ? ` · envoyé le ${fmtDate(d.sentAt)}` : ''}
                </div>
              </div>
              <Button size="sm" icon={<FileText size={13} />} onClick={() => setPreview(d)}>
                PDF
              </Button>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {(Object.keys(DEAL_STATUS) as DealStatus[]).map((st) => (
                <button key={st} onClick={() => st !== d.status && setStatus(d, st)} className={cn('h-7 rounded-full border px-2.5 text-[12px] font-semibold', d.status === st ? (st === 'signe' ? 'border-ok bg-ok text-white' : st === 'refuse' ? 'border-line-strong bg-mist text-body' : 'border-navy bg-navy text-white') : 'border-line text-body hover:border-line-strong')}>
                  {DEAL_STATUS[st]}
                </button>
              ))}
            </div>
            {d.kind === 'mandat' && missing.length > 0 && d.status === 'brouillon' && (
              <div className="mt-3 rounded-xl bg-warn-bg px-3 py-2 text-[12.5px] text-body">
                <b>À compléter avant envoi :</b> {missing.join(', ')}
              </div>
            )}
            {d.kind === 'mandat' &&
              (d.signedFile ? (
                <div className="mt-3 flex items-center gap-2 text-[12.5px] text-ok">
                  <Check size={14} /> {d.signedFile}
                </div>
              ) : (
                <button onClick={() => (updateDeal(p.id, d.id, { signedFile: `Mandat ${p.name} signé (scan).pdf` }), toast({ title: 'Mandat signé importé', description: 'Confirmez maintenant le statut « Signé »' }))} className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-ice bg-mist py-3 text-[13px] font-semibold text-body">
                  <Upload size={15} className="text-brand" /> Importer le mandat signé (scan PDF · démo)
                </button>
              ))}
          </div>
        ))}
      </div>
      {hasProposal && !hasMandate && p.stage !== 'perdu' && (
        <button onClick={() => setEditing('mandat')} className="mt-3 text-[13px] font-semibold text-brand">
          Proposition acceptée ? Préparer le mandat de gestion →
        </button>
      )}
      <p className="mt-2 text-[11.5px] text-faint">Les envois se font depuis votre messagerie et la signature hors de LocMate : vous indiquez ici le statut. Modèle de mandat à faire valider juridiquement.</p>
      <DealEditor p={p} kind={editing} onClose={() => setEditing(null)} onCreate={(d) => (addDeal(p.id, d), update(p.id, {}, { kind: 'proposition', text: `${d.kind === 'proposition' ? 'Proposition' : 'Mandat'} préparé${d.kind === 'proposition' ? 'e' : ''} (brouillon)` }), setEditing(null), toast({ title: d.kind === 'proposition' ? 'Proposition prête' : 'Mandat prêt', description: 'Prévisualisez le PDF, puis marquez-le envoyé' }))} />
      <HtmlPrintPreview html={preview ? growthDocHtml(preview, p, agency, b, visit) : ''} name={`${preview?.kind ?? 'document'}-${p.name.toLowerCase().replace(/\s+/g, '-')}.html`} title={preview ? `${preview.kind === 'proposition' ? 'Proposition de gestion' : 'Mandat de gestion'} · ${p.name}` : ''} sub="Format A4 · modèle de démonstration" open={!!preview} onClose={() => setPreview(null)} />
    </div>
  )
}

function DealEditor({ p, kind, onClose, onCreate }: { p: Prospect; kind: null | 'proposition' | 'mandat'; onClose: () => void; onCreate: (d: Omit<GrowthDoc, 'id'>) => void }) {
  const agency = useStore((s) => s.agency)
  const buildings = useStore((s) => s.buildings)
  const [template, setTemplate] = useState('')
  const [rate, setRate] = useState(p.rate)
  const [services, setServices] = useState<string[]>(SERVICES.slice(0, 4))
  const [preview, setPreview] = useState(false)
  const visitForDraft = useStore((s) => s.visits).filter((x) => x.prospectId === p.id && x.status === 'terminee').sort((a, z) => z.date.localeCompare(a.date))[0]
  useEffect(() => {
    if (kind) {
      setTemplate(DOC_TEMPLATES[kind][0].id)
      const prev = p.deals?.find((d) => d.kind === 'proposition')
      setRate(prev?.rate ?? p.rate)
      setServices(prev?.services ?? SERVICES.slice(0, 4))
    }
  }, [kind])
  if (!kind) return null
  const draft: Omit<GrowthDoc, 'id'> = { kind, template, status: 'brouillon', date: TODAY, rate, services }
  return (
    <Dialog open={!!kind} onClose={onClose} width={560}>
      <h2 className="text-[22px] font-bold tracking-[-0.02em]">{kind === 'proposition' ? 'Préparer la proposition' : 'Préparer le mandat de gestion'}</h2>
      <p className="mt-1.5 text-[14px] text-muted">Coordonnées de l’agence et du propriétaire, biens et loyers sont repris de la fiche{visitForDraft ? ` et de la visite du ${fmtDate(visitForDraft.date)}` : ''}. Vous ajustez les honoraires et les prestations.</p>
      <div className="mt-5 space-y-4">
        <Field label="Modèle">
          <Select value={template} onChange={(e) => setTemplate(e.target.value)}>
            {DOC_TEMPLATES[kind].map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Honoraires de gestion">
            <Input type="number" step="0.5" value={rate} onChange={(e) => setRate(Math.max(0, +e.target.value))} suffix="% TTC" />
          </Field>
          <div className="rounded-2xl bg-mist px-4 py-3 text-[12.5px]">
            <div className="text-muted">Honoraires annuels indicatifs</div>
            <div className="num text-[17px] font-bold text-[#7c3aed]">{eur(potentialFees({ lots: p.lots, rentEstimate: p.rentEstimate, rate }))}</div>
          </div>
        </div>
        <div>
          <div className="mb-2 text-[13px] font-semibold text-body">Prestations prévues</div>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {SERVICES.map((sv) => (
              <label key={sv} className="flex cursor-pointer items-start gap-2 text-[13px]">
                <input type="checkbox" checked={services.includes(sv)} onChange={() => setServices(services.includes(sv) ? services.filter((x) => x !== sv) : [...services, sv])} className="mt-0.5 h-4 w-4 accent-[#1f6bff]" /> {sv}
              </label>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-6 flex gap-2">
        <Button className="flex-1" icon={<FileText size={15} />} onClick={() => setPreview(true)}>
          Prévisualiser
        </Button>
        <Button variant="brand" className="flex-1" disabled={!services.length} onClick={() => onCreate(draft)}>
          Enregistrer en brouillon
        </Button>
      </div>
      <HtmlPrintPreview html={preview ? growthDocHtml({ ...draft, id: 'apercu' }, p, agency, buildings.find((x) => x.id === p.buildingId), visitForDraft) : ''} name="apercu.html" title="Aperçu" sub="Brouillon · modèle de démonstration" open={preview} onClose={() => setPreview(false)} />
    </Dialog>
  )
}

// ── LocMate Visite dans la fiche du prospect ──────────────────────
function Visits({ p }: { p: Prospect }) {
  const nav = useNavigate()
  const canVisit = useCan('visit')
  const visits = useStore((s) => s.visits).filter((v) => v.prospectId === p.id).sort((a, z) => z.date.localeCompare(a.date))
  if (!canVisit) return null
  return (
    <div>
      <div className="mb-3 flex items-center justify-between text-[13px] font-semibold text-body">
        <span>Visites</span>
        <button onClick={() => nav(`/visite/nouvelle?prospect=${p.id}`)} className="flex items-center gap-1 text-brand">
          <Plus size={14} /> Démarrer une visite
        </button>
      </div>
      {visits.length === 0 && (
        <button onClick={() => nav(`/visite/nouvelle?prospect=${p.id}`)} className="flex w-full items-center gap-3 rounded-[18px] border border-dashed border-ice bg-frost/40 p-4 text-left">
          <span className="btn-brand flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white">
            <Building2 size={18} />
          </span>
          <span>
            <span className="block text-[14px] font-semibold">Démarrer une visite sur téléphone</span>
            <span className="block text-[12.5px] text-muted">Caractéristiques, photos, loyer envisagé : tout est repris dans la proposition et le mandat.</span>
          </span>
        </button>
      )}
      <div className="space-y-2">
        {visits.map((v) => (
          <button key={v.id} onClick={() => nav(`/visite/${v.id}`)} className="flex w-full items-center gap-3 rounded-[18px] border border-line p-3 text-left hover:bg-mist/50">
            {v.photos[0] ? <img src={v.photos[0].src} alt="" className="h-14 w-20 shrink-0 rounded-xl object-cover" /> : <span className="flex h-14 w-20 shrink-0 items-center justify-center rounded-xl bg-mist text-faint"><Building2 size={18} /></span>}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold">
                {v.property.buildingName || v.property.address}
                {v.property.unit ? ` · ${v.property.unit}` : ''}
              </span>
              <span className="block truncate text-[12px] text-muted">
                {fmtDate(v.date)} · {v.by} · {v.photos.length} photo{v.photos.length > 1 ? 's' : ''}
                {v.rent ? ` · ${eur(v.rent)} / mois` : ''}
              </span>
            </span>
            <Status tone={v.status === 'terminee' ? 'ok' : 'warn'}>{v.status === 'terminee' ? 'Réalisée' : 'Brouillon'}</Status>
          </button>
        ))}
      </div>
    </div>
  )
}

/** État de l'opportunité (visite, documents), affiché sans multiplier les étapes du pipeline. */
function StateBadge({ p }: { p: Prospect }) {
  const visits = useStore((s) => s.visits).filter((v) => v.prospectId === p.id)
  const done = visits.some((v) => v.status === 'terminee')
  const prop = p.deals?.find((d) => d.kind === 'proposition')
  const mandat = p.deals?.find((d) => d.kind === 'mandat')
  const [label, cls] = p.convertedOwnerId
    ? ['Dans le portefeuille', 'bg-ok-bg text-ok']
    : mandat?.status === 'signe'
      ? ['Mandat signé', 'bg-ok-bg text-ok']
      : mandat
        ? ['Mandat en attente', 'bg-frost text-electric']
        : done && !prop
          ? ['Proposition à préparer', 'bg-warn-bg text-warn']
          : done
            ? ['Visite réalisée', 'bg-[#f3efff] text-[#7c3aed]']
            : p.stage === 'rdv' || p.stage === 'contact'
              ? ['Visite à prévoir', 'bg-mist text-body']
              : ['', '']
  if (!label) return null
  return <span className={cn('mt-1.5 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold', cls)}>{label}</span>
}
