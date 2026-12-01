import { AlertTriangle, Check, FileSpreadsheet, FileText, Info, Landmark, ScanLine, Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { FORMAT_LABEL, LINE_STATUS, type StatementFormat } from '../data/accounting'
import { eur, fmtDayMonth } from '../lib/format'
import { TODAY } from '../data/seed'
import { useStore, type StatementPreview } from '../store/store'
import { Button, Dialog, Mate, Spinner, Status, cn } from './kit'

/**
 * Import d'un relevé bancaire déposé par l'agence (PDF natif, CSV, Excel ou PDF scanné).
 * Aucune connexion bancaire : l'agence télécharge son relevé depuis sa banque et le dépose ici,
 * au rythme qu'elle veut. Rien n'est enregistré avant sa confirmation.
 */
const FORMATS: { k: StatementFormat; icon: typeof FileText; ext: string; accept: string }[] = [
  { k: 'pdf', icon: FileText, ext: 'releve_mandant_13-15oct.pdf', accept: 'application/pdf' },
  { k: 'csv', icon: FileSpreadsheet, ext: 'releve_mandant_13-15oct.csv', accept: '.csv,text/csv' },
  { k: 'excel', icon: FileSpreadsheet, ext: 'releve_mandant_13-15oct.xlsx', accept: '.xls,.xlsx' },
  { k: 'pdf_scan', icon: ScanLine, ext: 'releve_scanne_13-15oct.pdf', accept: 'application/pdf,image/*' },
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
    if (open) (setStep('source'), setP(null), setRes(null))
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
  return (
    <Dialog open={open} onClose={onClose} width={640}>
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
          <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {FORMATS.map((f) => (
              <button key={f.k} onClick={() => setFormat(f.k)} className={cn('flex flex-col items-center gap-1 rounded-2xl border px-2 py-3 text-[12px] font-semibold', format === f.k ? 'border-brand bg-frost/60 text-electric' : 'border-line')}>
                <f.icon size={17} />
                {FORMAT_LABEL[f.k]}
              </button>
            ))}
          </div>
          {format === 'pdf_scan' && <div className="mt-2 text-[12px] text-warn">PDF scanné : lecture OCR, chaque rapprochement devra être confirmé (vérification renforcée).</div>}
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
                <div>Contrôle des soldes</div>
                <div className="font-semibold">{p.balanceOk ? 'Cohérents' : 'Incohérents : à vérifier'}</div>
              </div>
            </div>
          )}
          {p.overlapWith && !p.alreadyImported && (
            <div className="flex gap-2 rounded-2xl bg-warn-bg px-4 py-2.5 text-[13px] text-body">
              <AlertTriangle size={14} className="mt-0.5 shrink-0 text-warn" /> La période chevauche le relevé « {p.overlapWith} » : {p.lines.length - fresh.length} opération(s) déjà importée(s), ignorée(s).
            </div>
          )}
          {p.gapAfter && <div className="rounded-2xl bg-warn-bg px-4 py-2.5 text-[13px] text-body">Période manquante après le {fmtDayMonth(p.gapAfter)} : pensez à importer le relevé intermédiaire.</div>}
          <div className="max-h-[300px] overflow-y-auto rounded-2xl border border-line">
            {p.lines.map((l, i) => (
              <div key={i} className={cn('flex items-center gap-3 border-b border-line px-4 py-2.5 text-[13px] last:border-0', l.duplicate && 'opacity-50')}>
                <span className="w-12 shrink-0 text-muted">{fmtDayMonth(l.date)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{l.label}</span>
                  {l.proposal && <span className="block truncate text-[12px] text-muted">{l.proposal.reason}</span>}
                </span>
                <span className={cn('num w-24 text-right font-bold', l.amount > 0 && 'text-ok')}>
                  {l.amount > 0 ? '+' : '−'}
                  {eur(Math.abs(l.amount), true)}
                </span>
                <span className="w-28 text-right">{l.duplicate ? <Status tone="neutral">Doublon ignoré</Status> : <Status tone={LINE_STATUS[l.proposal!.status].tone}>{LINE_STATUS[l.proposal!.status].label}</Status>}</span>
              </div>
            ))}
          </div>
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
