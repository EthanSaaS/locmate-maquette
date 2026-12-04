import { AlertTriangle, Check, ChevronDown, FileSpreadsheet, FileText, Info, Landmark, Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { FORMAT_LABEL, MATCH_LABEL, type LineStatus, type Match, type StatementFormat } from '../data/accounting'
import { eur, fmtDayMonth } from '../lib/format'
import { monthName } from '../lib/finance'
import { TODAY } from '../data/seed'
import { useStore, type StatementPreview } from '../store/store'
import { Button, Dialog, Mate, Pills, Spinner, Status, cn } from './kit'

/**
 * Import d'un relevé bancaire déposé par l'agence (PDF ou CSV).
 * RÈGLE (produit réel) : deux formats seulement, le PDF téléchargé depuis la banque et l'export CSV.
 * Aucune connexion bancaire : l'agence télécharge son relevé depuis sa banque et le dépose ici,
 * au rythme qu'elle veut. Rien n'est enregistré avant sa confirmation.
 */
const FORMATS: { k: StatementFormat; icon: typeof FileText; ext: string; accept: string }[] = [
  { k: 'pdf', icon: FileText, ext: 'releve_mandant_13-15oct.pdf', accept: 'application/pdf' },
  { k: 'csv', icon: FileSpreadsheet, ext: 'releve_mandant_13-15oct.csv', accept: '.csv,text/csv' },
]

export function BankImportDialog({ open, onClose, onReview }: { open: boolean; onClose: () => void; onReview?: () => void }) {
  const s = useStore()
  const ref = useRef<HTMLInputElement>(null)
  const [step, setStep] = useState<'source' | 'read' | 'preview' | 'done'>('source')
  const [account, setAccount] = useState('ba-mandant')
  const [format, setFormat] = useState<StatementFormat>('csv')
  const [p, setP] = useState<StatementPreview | null>(null)
  const [res, setRes] = useState<ReturnType<typeof s.commitStatement> | null>(null)
  useEffect(() => {
    if (open) (setStep('source'), setP(null), setRes(null), setShowAll(false))
  }, [open])
  const read = (file: string) => {
    setStep('read')
    // Démo : le relevé du 1er au 13 octobre attend d'être importé ; c'est lui qui est lu en premier
    if (s.pendingStatement && account === 'ba-mandant')
      return void setTimeout(() => {
        setRes(s.importPendingStatement())
        setStep('done')
      }, 1600)
    setTimeout(() => {
      setP(s.previewStatement(account, format, file))
      setStep('preview')
    }, 1300)
  }
  const confirm = () => {
    if (!p) return
    setRes(s.commitStatement(p))
    setStep('done')
  }
  const base = FORMATS.find((f) => f.k === format)!
  // Démo : un nouveau relevé n'existe que si de nouvelles opérations ont été transmises à la banque depuis
  const v = s.feeTransfers.length + s.reversements.filter((r) => r.transmittedAt === TODAY).length
  const fmt = { ...base, ext: v ? base.ext.replace(/(\.\w+)$/, `-${v}$1`) : base.ext }
  const fresh = p?.lines.filter((l) => !l.duplicate) ?? []
  // Aperçu après import, replié par défaut : l'agence vérifie d'un coup d'œil que tout le relevé a été lu
  const [showAll, setShowAll] = useState(false)
  const done = res ? s.bankLines.filter((l) => l.statementId === res.statementId) : []
  const dups = (p?.lines ?? []).filter((l) => l.duplicate).map((l, i) => ({ key: `d${i}`, date: l.date, label: l.label, amount: l.amount, status: 'doublon' as const }))
  return (
    <Dialog open={open} onClose={onClose} width={step === 'preview' || (step === 'done' && showAll) ? 880 : 640}>
      <div className="flex items-center gap-3"><Mate width={60} mood="regarde" /><h2 className="text-[22px] font-bold tracking-[-0.02em]">Importer un relevé bancaire</h2></div>
      {step === 'source' && (
        <>
          <p className="mt-1.5 text-[14px] text-muted">Téléchargez le relevé depuis votre banque, puis déposez-le ici. LocMate lit les opérations, écarte les doublons et reconnaît les paiements.</p>
          <div className="mt-5 text-[13px] font-semibold text-body">Compte</div>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            {s.bankAccounts.map((a) => (
              <button key={a.id} onClick={() => setAccount(a.id)} className={cn('flex items-center gap-3 rounded-2xl border p-3 text-left', account === a.id ? 'border-brand bg-frost/60' : 'border-line')}>
                <Landmark size={16} className="text-brand" />
                <span>
                  <span className="block text-[14px] font-semibold">{a.name}</span>
                  <span className="block text-[12px] text-muted">
                    {a.bank} · {a.iban}
                  </span>
                </span>
              </button>
            ))}
          </div>
          <div className="mt-4 text-[13px] font-semibold text-body">Format du fichier</div>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            {FORMATS.map((f) => (
              <button key={f.k} onClick={() => setFormat(f.k)} className={cn('flex flex-col items-center gap-1 rounded-2xl border px-2 py-3 text-[12px] font-semibold', format === f.k ? 'border-brand bg-frost/60 text-electric' : 'border-line')}>
                <f.icon size={17} />
                {FORMAT_LABEL[f.k]}
              </button>
            ))}
          </div>
          <input ref={ref} type="file" accept={fmt.accept} className="hidden" onChange={(e) => e.target.files?.[0] && read(e.target.files[0].name)} />
          <button onClick={() => ref.current?.click()} className="mt-4 flex w-full flex-col items-center rounded-2xl border-2 border-dashed border-ice bg-mist py-8 hover:border-brand">
            <Upload size={22} className="text-brand" />
            <span className="mt-2 text-[15px] font-semibold">Déposer le relevé</span>
            <span className="text-[13px] text-muted">{FORMAT_LABEL[format]}</span>
          </button>
          <button onClick={() => read(fmt.ext)} className="mt-2 w-full text-center text-[13px] font-semibold text-brand">
            Utiliser le relevé de démonstration ({s.pendingStatement && account === 'ba-mandant' ? s.pendingStatement.statement.file : fmt.ext})
          </button>
          <div className="mt-4 flex gap-2 rounded-2xl bg-frost/60 px-4 py-3 text-[13px] text-body">
            <Info size={14} className="mt-0.5 shrink-0 text-brand" />
            LocMate ne se connecte à aucune banque et n’exécute aucun virement. Dernier relevé importé : {fmtDayMonth(s.lastStatement.date)}.
          </div>
        </>
      )}
      {step === 'read' && (
        <div className="mt-6 flex items-center gap-3 rounded-2xl bg-mist p-6 text-[14px] text-muted">
          <Spinner className="text-brand" /> Lecture du relevé : période, soldes, opérations, doublons…
        </div>
      )}
      {step === 'preview' && p && (
        <div className="mt-4 space-y-3">
          <div className="text-[12px] text-faint">Lecture simulée dans la maquette : opérations de démonstration, aucune donnée bancaire réelle.</div>
          {p.alreadyImported ? (
            <div className="rounded-2xl bg-crit-bg px-4 py-3 text-[14px] text-crit">Ce relevé a déjà été importé : toutes ses opérations existent. Rien ne sera ajouté.</div>
          ) : (
            <div className="grid grid-cols-3 gap-2 text-[13px]">
              <div className="rounded-2xl bg-mist p-3">
                <div className="text-muted">Période</div>
                <div className="font-semibold">
                  {fmtDayMonth(p.periodStart)} → {fmtDayMonth(p.periodEnd)}
                </div>
              </div>
              <div className="rounded-2xl bg-mist p-3">
                <div className="text-muted">Solde initial → final</div>
                <div className="num font-semibold">
                  {eur(p.opening)} → {eur(p.closing)}
                </div>
              </div>
              <div className={cn('rounded-2xl p-3', p.balanceOk ? 'bg-ok-bg text-ok' : 'bg-crit-bg text-crit')}>
                <div>Solde final</div>
                <div className="font-semibold">{p.balanceOk ? 'Concorde avec LocMate' : 'Écart avec LocMate : à vérifier'}</div>
              </div>
            </div>
          )}
          {p.overlapWith && !p.alreadyImported && (
            <div className="flex gap-2 rounded-2xl bg-warn-bg px-4 py-2.5 text-[13px] text-body">
              <AlertTriangle size={14} className="mt-0.5 shrink-0 text-warn" /> La période chevauche le relevé « {p.overlapWith} » : {p.lines.length - fresh.length} opération(s) déjà importée(s), ignorée(s).
            </div>
          )}
          {p.gapAfter && <div className="rounded-2xl bg-warn-bg px-4 py-2.5 text-[13px] text-body">Période manquante après le {fmtDayMonth(p.gapAfter)} : pensez à importer le relevé intermédiaire.</div>}
          <OpsDetail rows={p.lines.map((l, i) => ({ key: String(i), date: l.date, label: l.label, amount: l.amount, status: l.duplicate || !l.proposal ? 'doublon' : l.proposal.status, match: l.proposal?.match, suggestion: l.proposal?.suggestion, reason: l.proposal?.reason }))} />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setStep('source')}>
              Changer de fichier
            </Button>
            <Button variant="brand" icon={<Check size={15} />} disabled={p.alreadyImported || !fresh.length} onClick={confirm}>
              Importer {fresh.length} opération{fresh.length > 1 ? 's' : ''}
            </Button>
          </div>
        </div>
      )}
      {step === 'done' && res && (
        <div className="mt-5 space-y-2 text-[14px]">
          {(
            [
              [Math.abs(res.balanceGap) < 0.01 ? `Relevé lu en entier : solde final de ${eur(res.closing, true)}, il concorde avec le solde calculé par LocMate` : `Solde final du relevé (${eur(res.closing, true)}) : écart de ${eur(Math.abs(res.balanceGap), true)} avec le solde calculé par LocMate, une opération manque peut-être`, Math.abs(res.balanceGap) < 0.01 ? 'ok' : 'crit'],
              [`${res.identified} opération${res.identified > 1 ? 's' : ''} identifiée${res.identified > 1 ? 's' : ''} et comptabilisée${res.identified > 1 ? 's' : ''}`, 'ok'],
              ...(res.confirmed ? [[`dont ${res.confirmed} paiement${res.confirmed > 1 ? 's' : ''} déclaré${res.confirmed > 1 ? 's' : ''} désormais confirmé${res.confirmed > 1 ? 's' : ''}`, 'ok']] : []),
              [`${res.toCheck} à vérifier (proposition à confirmer)`, res.toCheck ? 'warn' : 'ok'],
              [`${res.unidentified} non identifiée${res.unidentified > 1 ? 's' : ''}`, res.unidentified ? 'crit' : 'ok'],
              [`${res.duplicates} doublon${res.duplicates > 1 ? 's' : ''} ignoré${res.duplicates > 1 ? 's' : ''}`, 'ok'],
            ] as [string, 'ok' | 'warn' | 'crit'][]
          ).map(([t, tone]) => (
            <div key={t} className="flex items-center gap-2.5">
              <span className={cn('flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-bold', tone === 'ok' ? 'bg-ok-bg text-ok' : tone === 'warn' ? 'bg-warn-bg text-warn' : 'bg-crit-bg text-crit')}>{tone === 'ok' ? <Check size={13} strokeWidth={3} /> : '!'}</span>
              {t}
            </div>
          ))}
          <button onClick={() => setShowAll((v) => !v)} className="flex items-center gap-1 pt-1 text-[13px] font-semibold text-brand" data-testid="import-show-all">
            {showAll ? 'Masquer l’aperçu' : `Voir les ${done.length + dups.length} opérations lues`}
            <ChevronDown size={14} className={cn('transition-transform', showAll && 'rotate-180')} />
          </button>
          {showAll && <OpsDetail rows={[...done.map((l) => ({ key: l.id, date: l.date, label: l.label, amount: l.amount, status: l.status, match: l.match, suggestion: l.suggestion, reason: l.suggestion?.reason ?? l.history[0]?.label.split(' · ').slice(1).join(' · ') })), ...dups]} />}
          <div className="text-[13px] text-muted">Loyers, impayés, comptes propriétaires, factures et écritures sont à jour. Les quittances des loyers soldés sont prêtes.</div>
          <div className="mt-3 flex justify-end gap-2">
            {res.toCheck + res.unidentified > 0 && onReview && (
              <Button onClick={() => (onClose(), onReview())}>Vérifier les opérations</Button>
            )}
            <Button variant="brand" onClick={() => (onClose(), s.toast({ title: 'Relevé importé', description: `${res.identified} opérations rapprochées · ${res.toCheck + res.unidentified} à vérifier` }))}>
              {res.toCheck + res.unidentified > 0 && !onReview ? 'Voir ce qui reste à vérifier' : 'Terminer'}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  )
}

/**
 * Aperçu des opérations lues : pour chaque ligne du relevé, ce que LocMate a trouvé et avec quelle certitude.
 * Avant de confirmer, il est affiché ; après l'import, il est replié derrière « Voir les N opérations lues »
 * (le résultat reste un résumé court : tout est fait, il ne reste qu'à vérifier).
 */
type DetailStatus = LineStatus | 'doublon'
type DetailRow = { key: string; date: string; label: string; amount: number; status: DetailStatus; match?: Match; suggestion?: Match; reason?: string }
const DETAIL: Record<DetailStatus, { label: string; tone: 'ok' | 'warn' | 'crit' | 'neutral'; order: number }> = {
  non_identifie: { label: 'Non identifiée', tone: 'crit', order: 0 },
  a_verifier: { label: 'Partiellement identifiée', tone: 'warn', order: 1 },
  identifie: { label: 'Identifiée', tone: 'ok', order: 2 },
  doublon: { label: 'Doublon ignoré', tone: 'neutral', order: 3 },
}

function OpsDetail({ rows }: { rows: DetailRow[] }) {
  const s = useStore()
  const [tab, setTab] = useState<'toutes' | DetailStatus>('toutes')
  const count = (k: DetailStatus) => rows.filter((r) => r.status === k).length
  const describe = (m: Match) => {
    const parts: string[] = [MATCH_LABEL[m.kind]]
    const e = m.echeanceId ? s.echeances.find((x) => x.id === m.echeanceId) : undefined
    if (e) parts[0] += ` ${monthName(e.period).split(' ')[0]}`
    const t = s.tenants.find((x) => x.id === (m.tenantId ?? e?.tenantId))
    if (t) parts.push(`${t.firstName} ${t.lastName}`)
    const lot = e ? s.lots.find((x) => x.id === e.lotId) : undefined
    if (lot) parts.push(`${s.buildings.find((b) => b.id === lot.buildingId)?.name ?? ''} · ${lot.number}`)
    const inv = m.invoiceId ? s.invoices.find((x) => x.id === m.invoiceId) : undefined
    if (inv) parts.push(`${inv.supplier} ${inv.number}`)
    if (m.ownerId && !t) parts.push(s.owners.find((o) => o.id === m.ownerId)?.name ?? '')
    if (m.note && m.note !== 'confirme-declare') parts.push(m.note)
    return parts.filter(Boolean).join(' · ')
  }
  const found = (r: DetailRow): [string, string | undefined] => {
    if (r.status === 'doublon') return ['Déjà présente dans un relevé importé', 'Ignorée, rien n’est compté deux fois']
    if (r.status === 'identifie' && r.match) return [describe(r.match), r.reason]
    if (r.status === 'a_verifier' && r.suggestion) return [`Proposé : ${describe(r.suggestion)}`, /confirmer/.test(r.reason ?? '') ? r.reason : `${r.reason ?? 'Proposition'} · à confirmer`]
    return ['Aucune correspondance fiable', r.suggestion ? `Piste : ${describe(r.suggestion)}` : 'À rattacher à la main dans Opérations']
  }
  const shown = rows.filter((r) => tab === 'toutes' || r.status === tab).sort((a, b) => DETAIL[a.status].order - DETAIL[b.status].order || b.date.localeCompare(a.date))
  const cols = 'grid-cols-[52px_minmax(0,0.9fr)_minmax(0,1.5fr)_108px_172px]'
  return (
    <div className="space-y-3" data-testid="import-detail">
      <Pills
        value={tab}
        onChange={setTab}
        items={[
          { value: 'toutes', label: 'Toutes', count: rows.length },
          ...(['identifie', 'a_verifier', 'non_identifie', 'doublon'] as const).filter((k) => k !== 'doublon' || count(k)).map((k) => ({ value: k, label: k === 'a_verifier' ? 'Partiellement' : k === 'doublon' ? 'Doublons' : DETAIL[k].label.replace('ée', 'ées'), count: count(k) })),
        ]}
      />
      <div className="overflow-hidden rounded-2xl border border-line">
        <div className={cn('grid gap-3 border-b border-line bg-mist px-4 py-2 text-[11.5px] font-semibold tracking-[0.06em] text-muted uppercase', cols)}>
          <span>Date</span>
          <span>Opération du relevé</span>
          <span>Ce que LocMate a trouvé</span>
          <span className="text-right">Montant</span>
          <span className="text-right">Statut</span>
        </div>
        <div className="max-h-[340px] overflow-y-auto">
          {shown.map((r) => {
            const [what, why] = found(r)
            return (
              <div key={r.key} className={cn('grid items-center gap-3 border-b border-line px-4 py-2.5 text-[13px] last:border-0', cols, r.status === 'doublon' && 'opacity-60')}>
                <span className="text-muted">{r.date ? fmtDayMonth(r.date) : '—'}</span>
                <span className="line-clamp-2 font-semibold break-words" title={r.label}>{r.label}</span>
                <span className="min-w-0">
                  <span className={cn('block line-clamp-2', r.status === 'non_identifie' ? 'text-crit' : 'text-ink')}>{what}</span>
                  {why && <span className="block line-clamp-2 text-[12px] text-muted">{why}</span>}
                </span>
                <span className={cn('num text-right font-bold', r.amount > 0 && 'text-ok')}>{`${r.amount > 0 ? '+' : '−'}${eur(Math.abs(r.amount), true)}`}</span>
                <span className="text-right"><Status tone={DETAIL[r.status].tone}>{DETAIL[r.status].label}</Status></span>
              </div>
            )
          })}
          {!shown.length && <div className="px-4 py-6 text-center text-[13px] text-muted">Aucune opération dans cette catégorie.</div>}
        </div>
      </div>
    </div>
  )
}
