/**
 * Avis d'échéance en vrais fichiers PDF : un PDF par avis (chaque avis part séparément chez son locataire),
 * et « tout télécharger » = un dossier .zip qui contient un PDF par avis, au nom du locataire et du lot.
 * Le PDF reprend le document HTML de l'avis (même mise en page que l'aperçu), page A4.
 */
import { jsPDF } from 'jspdf'
import html2canvas from 'html2canvas-pro'
import { zipSync } from 'fflate'

/** Nom de fichier sans caractères interdits (Windows, macOS). */
export const safeFileName = (s: string) =>
  s
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

async function renderFrame(html: string) {
  const f = document.createElement('iframe')
  f.setAttribute('aria-hidden', 'true')
  f.tabIndex = -1
  Object.assign(f.style, { position: 'fixed', left: '-12000px', top: '0', width: '900px', height: '1400px', border: '0', pointerEvents: 'none' })
  const extra = '<style>.bar{display:none!important}.sheet{margin:0 auto!important;box-shadow:none!important}html,body{background:#fff!important}*{font-variant-numeric:normal!important;font-feature-settings:normal!important}</style>'
  f.srcdoc = html.replace('</head>', `${extra}</head>`)
  document.body.appendChild(f)
  await Promise.race([new Promise<void>((r) => (f.onload = () => r())), wait(5000)])
  const d = f.contentDocument
  if (d?.fonts) await Promise.race([d.fonts.ready, wait(3000)])
  // Logos en SVG (sans taille propre) : convertis en image à leur taille affichée, sinon le PDF les recadre
  for (const img of [...(d?.images ?? [])]) {
    if (!img.src.startsWith('data:image/svg')) continue
    const r = img.getBoundingClientRect()
    if (!r.width || !r.height) continue
    const c = d!.createElement('canvas')
    c.width = Math.round(r.width * 3)
    c.height = Math.round(r.height * 3)
    try {
      if (!img.complete) await Promise.race([new Promise((ok) => (img.onload = ok)), wait(1500)])
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      img.src = c.toDataURL('image/png')
      await Promise.race([new Promise((ok) => (img.onload = ok)), wait(800)])
    } catch {
      /* le logo reste tel quel */
    }
  }
  await wait(60)
  return f
}

/** Un document HTML (une ou plusieurs feuilles A4 « .sheet ») → un PDF A4. */
export async function htmlToPdf(html: string): Promise<Uint8Array> {
  const f = await renderFrame(html)
  try {
    const d = f.contentDocument!
    const sheets = [...d.querySelectorAll<HTMLElement>('.sheet')]
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
    let first = true
    const page = (c: HTMLCanvasElement, w: number, h: number, x = 0) => {
      if (!first) pdf.addPage()
      first = false
      pdf.addImage(c.toDataURL('image/jpeg', 0.9), 'JPEG', x, 0, w, h)
    }
    for (const el of sheets.length ? sheets : [d.body]) {
      const c = await html2canvas(el, {
        scale: 2,
        backgroundColor: '#ffffff',
        logging: false,
        useCORS: true,
        // La copie du document doit avoir ses polices chargées, sinon les espaces des montants se resserrent
        onclone: async (doc) => {
          if (doc.fonts) await Promise.race([doc.fonts.ready, wait(3000)])
        },
      })
      const pageH = Math.round((c.width * 297) / 210)
      // Une feuille à peine plus haute que l'A4 tient sur une page (légèrement réduite) plutôt que de déborder
      if (c.height <= pageH * 1.18) {
        const k = Math.min(1, pageH / c.height)
        page(c, 210 * k, ((c.height * 210) / c.width) * k, (210 - 210 * k) / 2)
        continue
      }
      for (let y = 0; y < c.height - 8; y += pageH) {
        const h = Math.min(pageH, c.height - y)
        const part = document.createElement('canvas')
        part.width = c.width
        part.height = pageH
        const ctx = part.getContext('2d')!
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, part.width, part.height)
        ctx.drawImage(c, 0, y, c.width, h, 0, 0, c.width, h)
        page(part, 210, 297)
      }
    }
    return new Uint8Array(pdf.output('arraybuffer'))
  } finally {
    f.remove()
  }
}

type Downloads = { save: (r: { filename: string; data: Blob }) => Promise<unknown> }
let downloadsNs: Promise<Downloads | null> | null = null
/** Dans la version publiée (artefact), un fichier passe par la plateforme, qui demande confirmation ; sinon, téléchargement direct. */
function artifactDownloads(): Promise<Downloads | null> {
  const c = (window as unknown as { claude?: { use?: (n: string) => Promise<unknown> } }).claude
  if (!c?.use) return Promise.resolve(null)
  downloadsNs ??= Promise.race([c.use('downloads') as Promise<Downloads | null>, wait(4000).then(() => null)]).catch(() => null)
  return downloadsNs
}

/** Le visiteur a refusé l'enregistrement (artefact) : rien à signaler comme une erreur. */
export class DownloadDeclined extends Error {}

export async function saveBlob(blob: Blob, name: string) {
  const d = await artifactDownloads()
  if (d) {
    try {
      await d.save({ filename: name, data: blob })
      return
    } catch (e) {
      const code = (e as { code?: string })?.code
      if (code === 'declined' || code === 'rate_limited') throw new DownloadDeclined(code)
      // capacité indisponible : on tente le téléchargement direct
    }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}

/** Un avis → son PDF, téléchargé. */
export async function downloadPdf(html: string, fileName: string) {
  const bytes = await htmlToPdf(html)
  await saveBlob(new Blob([bytes], { type: 'application/pdf' }), safeFileName(fileName))
}

/** Plusieurs avis → un dossier .zip, un PDF par avis. */
export async function downloadPdfZip(files: { name: string; html: string }[], zipName: string, onProgress?: (done: number, total: number) => void) {
  const folder = safeFileName(zipName.replace(/\.zip$/i, ''))
  const out: Record<string, [Uint8Array, { level: 0 }]> = {}
  const used = new Set<string>()
  for (let i = 0; i < files.length; i++) {
    onProgress?.(i, files.length)
    let name = safeFileName(files[i].name)
    for (let n = 2; used.has(name.toLowerCase()); n++) name = safeFileName(files[i].name).replace(/\.pdf$/i, ` (${n}).pdf`)
    used.add(name.toLowerCase())
    out[`${folder}/${name}`] = [await htmlToPdf(files[i].html), { level: 0 }]
  }
  onProgress?.(files.length, files.length)
  await saveBlob(new Blob([zipSync(out)], { type: 'application/zip' }), `${folder}.zip`)
}
