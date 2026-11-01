/** Page A4 imprimable du contrat (aperçu, impression, PDF via le navigateur). Même structure que le .docx. */
import type { Line, RenderedBlock, RenderedDoc } from './engine'
import { MARK, esc, leaseLogosHtml } from '../ui/LeasePrint'

const runHtml = (l: Line) => l.map((r) => (r.text.startsWith('{{') ? `<span class="miss">${r.text === '{{à définir}}' ? 'à définir' : 'à compléter'}</span>` : r.b ? `<b>${r.i ? `<i>${esc(r.text)}</i>` : esc(r.text)}</b>` : r.i ? `<i>${esc(r.text)}</i>` : esc(r.text))).join('')
const linesHtml = (ls: Line[]) => ls.map(runHtml).join('<br>')

const CSS = `
@page { size: A4; margin: 20mm 21mm 22mm;
  @bottom-left { content: "Paraphes"; font: italic 8pt Georgia, serif; color: #7a8090 }
  @bottom-right { content: "Page " counter(page) " / " counter(pages); font: 8pt Georgia, serif; color: #7a8090 } }
* { box-sizing: border-box }
html { background: #eef1f6 }
body { margin: 0; font-family: Georgia, 'Times New Roman', serif; font-size: 10pt; line-height: 1.45; color: #1b1f2a; -webkit-print-color-adjust: exact; print-color-adjust: exact }
.sheet { max-width: 210mm; margin: 24px auto; background: #fff; padding: 20mm 21mm 18mm; box-shadow: 0 10px 40px -18px rgba(20,38,79,.35) }
@media print { html { background: #fff } .sheet { margin: 0; padding: 0; box-shadow: none; max-width: none } }
@media (max-width: 640px) { .sheet { margin: 0; padding: 18px 16px } body { font-size: 10.5pt } }
p { margin: 0 0 2.6mm; text-align: justify; hyphens: auto; orphans: 3; widows: 3 }
.title { text-align: center; font-size: 19pt; font-weight: bold; letter-spacing: .12em; margin: 0 0 7mm; padding-bottom: 4mm; border-bottom: 1.2pt solid #14264f; color: #14264f }
h1 { font-size: 10.5pt; text-align: center; letter-spacing: .08em; color: #14264f; margin: 7mm 0 3mm; padding-bottom: 1.6mm; border-bottom: .6pt solid #c9d3e6; break-after: avoid; page-break-after: avoid }
h2 { font-size: 10pt; color: #14264f; margin: 5mm 0 2mm; break-after: avoid; page-break-after: avoid }
h3 { font-size: 9.5pt; letter-spacing: .04em; margin: 4mm 0 2mm; break-after: avoid; page-break-after: avoid }
.party { background: #f5f7fb; border-left: 2pt solid #14264f; padding: 2.4mm 4mm; margin: 0 0 2.4mm; text-align: left }
.pr { text-align: right; font-style: italic; margin-bottom: 4mm }
.lead { font-weight: bold }
.kv { display: grid; grid-template-columns: 36mm 1fr; gap: 0 4mm; margin: 0 0 2.4mm; break-inside: avoid }
.kv.wide { grid-template-columns: 54mm 1fr }
.kv .k { font-size: 8.6pt; letter-spacing: .05em; color: #4a5468; padding-top: .3mm }
.kv .v p { margin: 0 }
.amount { text-align: center; font-weight: bold; font-size: 11.5pt; border: .6pt solid #c9d3e6; background: #f5f7fb; padding: 3mm; margin: 2mm 18mm 3.4mm; break-inside: avoid }
ul { margin: 0 0 2.6mm; padding-left: 6mm } li { margin: 0 0 1mm; text-align: justify; list-style: none; position: relative } li::before { content: "–"; position: absolute; left: -4.5mm }
.note { font-style: italic; color: #3c4456 }
.final { break-inside: avoid; page-break-inside: avoid }
table.sign { width: 100%; border-collapse: collapse; margin-top: 3mm; break-inside: avoid }
table.sign td { width: 50%; border: .6pt solid #1b1f2a; vertical-align: top; text-align: center; padding: 2.4mm 3mm; height: 42mm }
table.sign .h { font-weight: bold; letter-spacing: .03em } table.sign .s { font-style: italic }
.lease-logos { display: flex; justify-content: center; align-items: center; gap: 12mm; margin: 0 0 6mm }
.lease-logos img { height: 18mm; max-width: 62mm; object-fit: contain }
.made { margin-top: 10mm; display: flex; align-items: center; justify-content: center; gap: 2.5mm; font-family: Arial, Helvetica, sans-serif; font-size: 10pt; color: #5b6578; letter-spacing: .01em }
.made svg { width: 22px; height: 22px }
.made b { color: #0b1530 }
.miss { background: #fff1cc; color: #8a5a00; border-radius: 3px; padding: 0 4px; font-style: italic; font-weight: normal; font-family: Arial, sans-serif; font-size: 8.5pt }
`

function blockHtml(b: RenderedBlock): string {
  switch (b.k) {
    case 'title':
      return `<div class="title">${linesHtml(b.lines)}</div>`
    case 'h1':
      return `<h1>${linesHtml(b.lines)}</h1>`
    case 'h2':
      return `<h2>${linesHtml(b.lines)}</h2>`
    case 'h3':
      return `<h3>${linesHtml(b.lines)}</h3>`
    case 'party':
      return `<p class="party">${linesHtml(b.lines)}</p>`
    case 'pr':
      return `<p class="pr">${linesHtml(b.lines)}</p>`
    case 'lead':
      return `<p class="lead">${linesHtml(b.lines)}</p>`
    case 'kv':
      return `<div class="kv${(b.label ?? []).map((r) => r.text).join('').length > 16 ? ' wide' : ''}"><div class="k">${runHtml(b.label ?? [])}</div><div class="v"><p>${linesHtml(b.lines)}</p></div></div>`
    case 'amount':
      return `<div class="amount">${linesHtml(b.lines)}</div>`
    case 'li':
      return `<ul><li>${linesHtml(b.lines)}</li></ul>`
    case 'note':
      return `<p class="note">${linesHtml(b.lines)}</p>`
    case 'sign': {
      const c = b.cells ?? []
      return `<table class="sign"><tr><td><div class="h">${linesHtml(c[0] ?? [])}</div><div class="s">${linesHtml(c[1] ?? [])}</div></td><td><div class="h">${linesHtml(c[2] ?? [])}</div><div class="s">${linesHtml(c[3] ?? [])}</div></td></tr></table>`
    }
    default:
      return `<p>${linesHtml(b.lines)}</p>`
  }
}

/** Les blocs marqués « keep » restent sur la même page que le bloc suivant (dernière clause + signatures). */
export function contractHtml(doc: RenderedDoc, opts: { draft?: boolean } = {}) {
  const parts: string[] = []
  let group: string[] | null = null
  doc.blocks.forEach((b) => {
    const html = blockHtml(b)
    if (group) {
      group.push(html)
      if (!b.keep) {
        parts.push(`<div class="final">${group.join('')}</div>`)
        group = null
      }
    } else if (b.keep) group = [html]
    else parts.push(html)
  })
  if (group) parts.push(`<div class="final">${(group as string[]).join('')}</div>`)
  const made = `<div class="made">${MARK.replace('width="34" height="34"', 'width="22" height="22"')}<span>Généré par <b>LocMate</b></span></div>`
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(doc.title)}</title><style>${CSS}${opts.draft ? '.sheet{background-image:repeating-linear-gradient(-35deg,transparent 0 140px,rgba(20,38,79,.035) 140px 141px)}' : ''}</style></head><body><main class="sheet">${leaseLogosHtml()}${parts.join('\n')}${made}</main></body></html>`
}
