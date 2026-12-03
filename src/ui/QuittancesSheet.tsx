/**
 * Quittances prêtes : une par échéance réglée en totalité, identifiée au relevé bancaire. Même modèle que les avis :
 * une liste, un PDF par quittance et « tout télécharger » = un dossier .zip.
 */
import { Download, Eye } from 'lucide-react'
import { useMemo, useState } from 'react'
import { PERIOD } from '../data/seed'
import { DownloadDeclined, downloadPdf, downloadPdfZip } from '../lib/avisPdf'
import { quittanceHtml } from '../lib/financeDocs'
import { eur, monthLabel } from '../lib/format'
import { statusOf, totalOf } from '../lib/finance'
import { useStore } from '../store/store'
import { HtmlPrintPreview } from './LeasePrint'
import { quittanceCtx } from './TenantAccount'
import { Button, Sheet } from './kit'

export function QuittancesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const echeances = useStore((s) => s.echeances)
  const tenants = useStore((s) => s.tenants)
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const done = useStore((s) => s.quittancesDone)
  const markDone = useStore((s) => s.markQuittancesDone)
  const toast = useStore((s) => s.toast)
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const rows = useMemo(
    () =>
      echeances
        .filter((e) => statusOf(e) === 'paye' && (e.period === PERIOD || e.payments.some((p) => p.date.startsWith(PERIOD))) && !done[e.id])
        .map((e) => {
          const t = tenants.find((x) => x.id === e.tenantId)
          const lot = lots.find((x) => x.id === e.lotId)
          const where = lot ? `${buildings.find((b) => b.id === lot.buildingId)?.name ?? ''} · ${lot.number}` : ''
          return { e, t, where, who: t ? `${t.firstName} ${t.lastName}` : '—', total: totalOf(e) }
        })
        .filter((r) => r.t)
        .sort((a, b) => a.who.localeCompare(b.who, 'fr')),
    [echeances, tenants, lots, buildings, done],
  )
  const html = (r: (typeof rows)[number]) => {
    const s = useStore.getState()
    const owner = s.owners.find((o) => o.id === s.lots.find((l) => l.id === r.e.lotId)?.ownerId)
    return quittanceHtml({ tenant: r.t!, ownerName: owner?.name ?? '', where: r.where, period: r.e.period, rent: r.e.rent, charges: r.e.charges, vat: r.e.vat, payments: r.e.payments, ...quittanceCtx(s, r.e) }, s.agency)
  }
  const fileName = (r: (typeof rows)[number]) => `Quittance · ${r.who} · ${r.where.replace(' · ', ' ')}.pdf`
  const one = async (r: (typeof rows)[number]) => {
    try {
      await downloadPdf(html(r), fileName(r))
      markDone([r.e.id])
      toast({ title: '1 quittance téléchargée', description: fileName(r) })
    } catch (err) {
      if (!(err instanceof DownloadDeclined)) toast({ title: 'Téléchargement impossible', description: 'Le PDF n’a pas pu être préparé' })
    }
  }
  const all = async () => {
    setBusy({ done: 0, total: rows.length })
    try {
      await downloadPdfZip(rows.map((r) => ({ name: fileName(r), html: html(r) })), `Quittances ${monthLabel(PERIOD)}`, (d, total) => setBusy({ done: d, total }))
      markDone(rows.map((r) => r.e.id))
      toast({ title: `${rows.length} quittances téléchargées`, description: 'Un PDF par quittance, dans un dossier .zip' })
    } catch (err) {
      if (!(err instanceof DownloadDeclined)) toast({ title: 'Téléchargement impossible', description: 'Les PDF n’ont pas pu être préparés' })
    }
    setBusy(null)
  }
  const cur = rows.find((r) => r.e.id === preview)
  return (
    <Sheet
      open={open}
      onClose={onClose}
      width={640}
      title={`Quittances ${/^[aeiouyàâéèêh]/i.test(monthLabel(PERIOD)) ? 'd’' : 'de '}${monthLabel(PERIOD).replace(/ \d{4}$/, '')}`}
      subtitle={`${rows.length} quittance${rows.length > 1 ? 's' : ''} prête${rows.length > 1 ? 's' : ''} · loyers identifiés au relevé bancaire`}
      footer={
        <div className="flex items-center justify-between gap-4">
          <span className="text-[12.5px] text-muted">Un PDF par quittance, au nom du locataire et du lot, ou tous dans un dossier .zip.</span>
          <Button variant="brand" icon={<Download size={16} />} disabled={!rows.length || !!busy} onClick={all} data-testid="quittances-zip">
            {busy ? `${busy.done} / ${busy.total}…` : `Télécharger les ${rows.length} quittances`}
          </Button>
        </div>
      }
    >
      {rows.length === 0 && <p className="text-[14px] text-muted">Toutes les quittances de ce mois sont téléchargées.</p>}
      <div className="divide-y divide-[#eef1f6]" data-testid="quittances-list">
        {rows.map((r) => (
          <div key={r.e.id} className="flex items-center gap-3 py-2.5" data-testid="quittance-row">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold">{r.who} · {r.where}</span>
              <span className="num block truncate text-[12.5px] text-muted">loyer {eur(r.e.rent)} + charges {eur(r.e.charges)}</span>
            </span>
            <span className="num w-24 text-right text-[15px] font-bold">{eur(r.total)}</span>
            <button aria-label={`Aperçu de la quittance de ${r.who}`} onClick={() => setPreview(r.e.id)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-frost hover:text-brand">
              <Eye size={16} />
            </button>
            <button aria-label={`Télécharger la quittance de ${r.who}`} onClick={() => one(r)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-frost hover:text-brand">
              <Download size={16} />
            </button>
          </div>
        ))}
      </div>
      <HtmlPrintPreview html={cur ? html(cur) : ''} name={cur ? fileName(cur).replace(/\.pdf$/, '.html') : ''} title="Quittance de loyer" sub={cur ? `${cur.who} · ${monthLabel(cur.e.period)}` : ''} open={!!cur} onClose={() => setPreview(null)} />
    </Sheet>
  )
}
