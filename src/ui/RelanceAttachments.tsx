import { FileText } from 'lucide-react'
import { useState } from 'react'
import { attachmentHtml, type RelanceAttachment } from '../lib/relanceDocs'
import { useStore } from '../store/store'
import { HtmlPrintPreview } from './LeasePrint'
import { cn } from './kit'

/** PDF joints à une relance (lettre + avis d'échéance), ouverts en aperçu au clic. */
export function RelanceAttachments({ items, r, compact }: { items: RelanceAttachment[]; r: { tenantId: string; level: number; subject: string; text?: string; date: string }; compact?: boolean }) {
  const [open, setOpen] = useState<RelanceAttachment | null>(null)
  return (
    <div className="mt-2 flex flex-col gap-1.5" data-testid="relance-attachments">
      {items.map((a) => (
        <button key={a.name} onClick={() => setOpen(a)} className={cn('flex items-center gap-2 rounded-xl bg-white/80 px-2.5 text-left font-semibold text-ink ring-1 ring-line hover:ring-brand/40', compact ? 'py-1.5 text-[12px]' : 'py-2 text-[13px]')} data-testid="relance-attachment">
          <span className="flex h-6 w-5 shrink-0 items-center justify-center rounded bg-frost text-[7.5px] font-bold text-brand uppercase">pdf</span>
          <span className="min-w-0 flex-1 truncate">{a.name}</span>
          <FileText size={13} className="shrink-0 text-muted" />
        </button>
      ))}
      <HtmlPrintPreview open={!!open} onClose={() => setOpen(null)} html={open ? attachmentHtml(useStore.getState(), open, r) : ''} name={open?.name.replace('.pdf', '.html') ?? 'document.html'} title={open?.name.replace('.pdf', '') ?? ''} sub={open?.kind === 'avis' ? 'Avis d’échéance joint à la relance' : 'Lettre de relance'} />
    </div>
  )
}
