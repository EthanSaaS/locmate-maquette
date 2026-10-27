/** Contrat enregistré sur un bail (modèle versionné) : réimpression à l'identique et téléchargement Word. */
import { Download } from 'lucide-react'
import { contractDocxBlob, headLogosPng, logoPng } from '../contracts/docx'
import { contractHtml } from '../contracts/html'
import { buildDoc, contractTitle } from '../contracts/libre'
import { useStore } from '../store/store'
import { Button } from './kit'
import { HtmlPrintPreview, MARK } from './LeasePrint'

export function ContractPreview({ leaseId, open, onClose }: { leaseId: string | null | undefined; open: boolean; onClose: () => void }) {
  const lease = useStore((s) => s.leases.find((l) => l.id === leaseId))
  const c = lease?.contract
  if (!lease || !c) return null
  // Les paramètres en vigueur au moment de la génération sont conservés : le contrat se réimprime à l'identique
  const doc = buildDoc(c.data, c.params)
  const docx = async () => {
    const blob = await contractDocxBlob(doc, await logoPng(MARK, 96), await headLogosPng([useStore.getState().agency.logo, useStore.getState().agency.chamberLogo]))
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `bail-${lease.ref.toLowerCase()}.docx`
    a.click()
  }
  return (
    <HtmlPrintPreview
      open={open}
      html={open ? contractHtml(doc) : ''}
      name={`bail-${lease.ref}.html`}
      title={`Bail ${lease.ref} · ${contractTitle(c.data)}`}
      sub={`Modèle ${c.templateId} · version ${c.version} · généré le ${new Date(c.generatedAt).toLocaleDateString('fr-FR')} par ${c.by}`}
      onClose={onClose}
      extra={
        <Button variant="secondary" icon={<Download size={16} />} onClick={docx}>
          <span className="hidden sm:inline">Word (.docx)</span>
        </Button>
      }
    />
  )
}
