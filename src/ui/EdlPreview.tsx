import { edlHtml } from '../lib/edlDoc'
import { useStore } from '../store/store'
import { HtmlPrintPreview } from './LeasePrint'

/** Aperçu imprimable (PDF) d'un état des lieux : depuis le téléphone, la fiche du bien ou les documents. */
export function EdlPreview({ id, open, onClose }: { id?: string; open: boolean; onClose: () => void }) {
  const e = useStore((s) => s.edls.find((x) => x.id === id))
  const entry = useStore((s) => s.edls.find((x) => x.id === e?.entryId))
  const lot = useStore((s) => s.lots.find((l) => l.id === e?.lotId))
  const b = useStore((s) => s.buildings.find((x) => x.id === lot?.buildingId))
  const agency = useStore((s) => s.agency)
  const ready = !!(e && lot && b)
  const title = e?.kind === 'sortie' ? 'État des lieux de sortie' : 'État des lieux d’entrée'
  return (
    <HtmlPrintPreview
      html={ready ? edlHtml(e!, lot!, b!, agency, entry) : ''}
      name={`etat-des-lieux-${e?.kind ?? ''}-${lot?.id ?? ''}.html`}
      title={`${title} · ${b?.name ?? ''} ${lot?.number ?? ''}`}
      sub={e?.status === 'signe' ? 'Signé · archivé dans la fiche du bien' : 'Aperçu avant signature · document de démonstration'}
      open={open && ready}
      onClose={onClose}
    />
  )
}
