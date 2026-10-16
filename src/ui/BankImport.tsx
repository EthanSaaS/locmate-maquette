import { Check, FileUp, Info, Upload } from 'lucide-react'
import { useEffect, useState } from 'react'
import { fmtDate } from '../lib/format'
import { useStore } from '../store/store'
import { Button, Dialog, cn } from './kit'

/**
 * Import d'un relevé bancaire déposé par l'agence (CAMT.053, MT940 ou CSV exportés depuis la banque).
 * Pas de connexion directe aux banques en V1 : à étudier ensuite avec les banques monégasques.
 */
export function BankImportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const importStatement = useStore((s) => s.importStatement)
  const toast = useStore((s) => s.toast)
  const last = useStore((s) => s.lastStatement)
  const [step, setStep] = useState<'drop' | 'read' | 'done'>('drop')
  const [res, setRes] = useState<{ ops: number; matched: number; duplicates: number; manual: number } | null>(null)
  useEffect(() => {
    if (open) setStep('drop')
  }, [open])
  const run = () => {
    setStep('read')
    setTimeout(() => {
      setRes(importStatement())
      setStep('done')
    }, 1400)
  }
  return (
    <Dialog open={open} onClose={onClose} width={520}>
      <h2 className="text-[22px] font-bold tracking-[-0.02em]">Importer un relevé bancaire</h2>
      <p className="mt-1.5 text-[14px] text-muted">Exportez le relevé du compte mandant depuis votre banque en ligne (CAMT.053, MT940 ou CSV), puis déposez-le ici. LocMate rapproche les virements avec les loyers attendus.</p>
      {step === 'drop' && (
        <>
          <button onClick={run} className="mt-6 flex w-full flex-col items-center rounded-[20px] border-2 border-dashed border-ice bg-mist py-10 hover:border-brand">
            <Upload size={22} className="text-brand" />
            <span className="mt-3 text-[15px] font-semibold">Déposer le fichier du relevé</span>
            <span className="mt-1 text-[13px] text-muted">Démo : releve_15-10-2026.xml</span>
          </button>
          <div className="mt-4 flex items-center gap-2 text-[12.5px] text-muted">
            <FileUp size={14} className="text-faint" /> Dernier import : {fmtDate(last.date)} · {last.file} · {last.matched} rapprochés
          </div>
        </>
      )}
      {step === 'read' && <div className="mt-6 rounded-[20px] bg-mist p-6 text-center text-[14px] text-muted">Lecture des opérations et rapprochement…</div>}
      {step === 'done' && res && (
        <div className="mt-6 space-y-2 text-[14px]">
          {(
            [
              [`${res.ops} opérations lues`, true],
              [`${res.matched} loyer${res.matched > 1 ? 's' : ''} rapproché${res.matched > 1 ? 's' : ''} (référence et montant)`, true],
              [`${res.duplicates} déjà importées, ignorées`, true],
              [`${res.manual} à affecter manuellement`, false],
            ] as const
          ).map(([t, ok]) => (
            <div key={t} className="flex items-center gap-2.5">
              <span className={cn('flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-bold', ok ? 'bg-ok-bg text-ok' : 'bg-warn-bg text-warn')}>{ok ? <Check size={13} strokeWidth={3} /> : '!'}</span>
              {t}
            </div>
          ))}
          <Button variant="brand" className="mt-4 w-full" onClick={() => (onClose(), toast({ title: 'Relevé importé', description: `${res.matched} loyers rapprochés · quittances prêtes` }))}>
            Terminer
          </Button>
        </div>
      )}
      <div className="mt-5 flex gap-2 rounded-2xl bg-frost/60 px-4 py-3 text-[12.5px] text-body">
        <Info size={14} className="mt-0.5 shrink-0 text-brand" />
        La connexion directe aux banques monégasques n’est pas proposée pour l’instant : elle sera étudiée avec les banques.
      </div>
    </Dialog>
  )
}
