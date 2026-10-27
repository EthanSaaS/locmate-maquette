/**
 * Génération du contrat au format Word (.docx) : vrais styles (Titre 1, Titre 2, Corps de texte), pied de page
 * « Paraphes · Page X / Y », tableau de signatures insécable lié à la dernière clause, mention « Généré par LocMate ».
 */
import { AlignmentType, BorderStyle, Document, Footer, HeadingLevel, HeightRule, ImageRun, LevelFormat, Packer, PageNumber, Paragraph, ShadingType, TabStopType, Table, TableCell, TableRow, TextRun, WidthType, type IParagraphOptions } from 'docx'
import type { Line, RenderedBlock, RenderedDoc } from './engine'

const FONT = 'Georgia'
const NAVY = '14264F'
const MUTED = '7A8090'
const NONE = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
const THIN = { style: BorderStyle.SINGLE, size: 4, color: '1B1F2A' }

function textRuns(lines: Line[], extra: { bold?: boolean; italics?: boolean; size?: number; color?: string; allCaps?: boolean } = {}) {
  const out: TextRun[] = []
  lines.forEach((line, li) => {
    line.forEach((r, ri) => out.push(new TextRun({ text: r.text, bold: r.b || extra.bold, italics: r.i || extra.italics, size: extra.size, color: extra.color, break: li > 0 && ri === 0 ? 1 : undefined })))
    if (line.length === 0 && li > 0) out.push(new TextRun({ text: '', break: 1 }))
  })
  return out
}

/** Lignes « libellé : valeur » consécutives regroupées dans un même tableau discret, sans bordures. */
function kvTable(rows: RenderedBlock[]) {
  const wide = rows.some((r) => (r.label ?? []).map((x) => x.text).join('').length > 16)
  const w1 = wide ? 3300 : 2100
  const w2 = 9524 - w1
  return new Table({
    width: { size: 9524, type: WidthType.DXA },
    columnWidths: [w1, w2],
    borders: { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE },
    rows: rows.map(
      (b) =>
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({ width: { size: w1, type: WidthType.DXA }, margins: { top: 30, bottom: 30, left: 0, right: 120 }, children: [new Paragraph({ style: 'Libelle', children: textRuns([b.label ?? []]) })] }),
            new TableCell({ width: { size: w2, type: WidthType.DXA }, margins: { top: 30, bottom: 30, left: 0, right: 0 }, children: [new Paragraph({ style: 'BodyText', alignment: AlignmentType.LEFT, spacing: { after: 60 }, children: textRuns(b.lines) })] }),
          ],
        }),
    ),
  })
}

function para(b: RenderedBlock, keepNext: boolean): (Paragraph | Table)[] {
  const keep: Partial<IParagraphOptions> = keepNext ? { keepNext: true, keepLines: true } : {}
  switch (b.k) {
    case 'title':
      return [new Paragraph({ style: 'Title', children: textRuns(b.lines), ...keep })]
    case 'h1':
      return [new Paragraph({ heading: HeadingLevel.HEADING_1, children: textRuns(b.lines), ...keep })]
    case 'h2':
      return [new Paragraph({ heading: HeadingLevel.HEADING_2, children: textRuns(b.lines), ...keep })]
    case 'h3':
      return [new Paragraph({ heading: HeadingLevel.HEADING_3, children: textRuns(b.lines), ...keep })]
    case 'party':
      return [new Paragraph({ style: 'Partie', children: textRuns(b.lines), ...keep })]
    case 'pr':
      return [new Paragraph({ style: 'BodyText', alignment: AlignmentType.RIGHT, children: textRuns(b.lines, { italics: true }), ...keep })]
    case 'lead':
      return [new Paragraph({ style: 'BodyText', children: textRuns(b.lines, { bold: true }), ...keep })]
    case 'note':
      return [new Paragraph({ style: 'BodyText', children: textRuns(b.lines, { italics: true }), ...keep })]
    case 'amount':
      return [new Paragraph({ style: 'Montant', children: textRuns(b.lines, { bold: true }), keepLines: true, ...keep })]
    case 'li':
      return [new Paragraph({ style: 'BodyText', numbering: { reference: 'tiret', level: 0 }, children: textRuns(b.lines), ...keep })]
    case 'kv':
      return [kvTable([b])]
    case 'sign': {
      const c = b.cells ?? []
      const cell = (h: Line[], s: Line[]) =>
        new TableCell({
          width: { size: 4819, type: WidthType.DXA },
          borders: { top: THIN, bottom: THIN, left: THIN, right: THIN },
          children: [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 80, after: 0 }, children: textRuns(h, { bold: true }) }), new Paragraph({ alignment: AlignmentType.CENTER, children: textRuns(s, { italics: true }) })],
        })
      return [
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          columnWidths: [4819, 4819],
          rows: [new TableRow({ cantSplit: true, height: { value: 2400, rule: HeightRule.ATLEAST }, children: [cell(c[0] ?? [], c[1] ?? []), cell(c[2] ?? [], c[3] ?? [])] })],
        }),
      ]
    }
    default:
      return [new Paragraph({ style: 'BodyText', children: textRuns(b.lines), ...keep })]
  }
}

/** Logos affichés au-dessus du titre (agence, et Chambre si fournie), à hauteur fixe. */
export interface HeadLogo {
  data: Uint8Array
  width: number
  height: number
}
function buildDocument(doc: RenderedDoc, logo?: Uint8Array, headLogos: HeadLogo[] = []) {
  const children: (Paragraph | Table)[] = []
  if (headLogos.length)
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 240 },
        children: headLogos.flatMap((l, i) => [...(i ? [new TextRun({ text: '\u2003\u2003\u2003' })] : []), new ImageRun({ type: 'png', data: l.data, transformation: { width: l.width, height: l.height } })]),
      }),
    )
  for (let i = 0; i < doc.blocks.length; i++) {
    const b = doc.blocks[i]
    if (b.k === 'kv') {
      const rows = [b]
      while (doc.blocks[i + 1]?.k === 'kv') rows.push(doc.blocks[++i])
      children.push(kvTable(rows), new Paragraph({ spacing: { after: 60 }, children: [] }))
      continue
    }
    children.push(...para(b, !!b.keep || b.k === 'h1' || b.k === 'h2' || b.k === 'h3'))
  }
  // Mention discrète, hors bloc de signatures et hors texte juridique
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 480 },
      children: [...(logo ? [new ImageRun({ type: 'png', data: logo, transformation: { width: 20, height: 20 } }), new TextRun({ text: '  ' })] : []), new TextRun({ text: 'Généré par ', font: 'Arial', size: 20, color: '5B6578' }), new TextRun({ text: 'LocMate', font: 'Arial', size: 20, bold: true, color: '0B1530' })],
    }),
  )
  return new Document({
    creator: 'LocMate',
    title: doc.title,
    description: `Modèle ${doc.templateId} · version ${doc.version}`,
    styles: {
      default: { document: { run: { font: FONT, size: 20, color: '1B1F2A' }, paragraph: { spacing: { after: 120, line: 288 } } } },
      paragraphStyles: [
        { id: 'Title', name: 'Title', basedOn: 'Normal', next: 'Normal', run: { font: FONT, size: 36, bold: true, color: NAVY, characterSpacing: 40 }, paragraph: { alignment: AlignmentType.CENTER, spacing: { after: 320 }, border: { bottom: { style: BorderStyle.SINGLE, size: 10, color: NAVY, space: 8 } } } },
        { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'BodyText', quickFormat: true, run: { font: FONT, size: 21, bold: true, color: NAVY, characterSpacing: 16 }, paragraph: { alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 320, after: 140 }, border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: 'C9D3E6', space: 4 } } } },
        { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'BodyText', quickFormat: true, run: { font: FONT, size: 20, bold: true, color: NAVY }, paragraph: { keepNext: true, spacing: { before: 240, after: 100 } } },
        { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'BodyText', quickFormat: true, run: { font: FONT, size: 19, bold: true }, paragraph: { keepNext: true, spacing: { before: 180, after: 80 } } },
        { id: 'BodyText', name: 'Body Text', basedOn: 'Normal', quickFormat: true, run: { font: FONT, size: 20 }, paragraph: { alignment: AlignmentType.JUSTIFIED, spacing: { after: 120, line: 288 } } },
        { id: 'Partie', name: 'Partie', basedOn: 'BodyText', run: { font: FONT, size: 20 }, paragraph: { alignment: AlignmentType.LEFT, shading: { type: ShadingType.CLEAR, fill: 'F5F7FB', color: 'auto' }, border: { left: { style: BorderStyle.SINGLE, size: 16, color: NAVY, space: 6 } }, indent: { left: 120 }, spacing: { after: 120 } } },
        { id: 'Libelle', name: 'Libellé', basedOn: 'Normal', run: { font: FONT, size: 17, color: '4A5468', characterSpacing: 6 }, paragraph: { spacing: { before: 20, after: 60 } } },
        { id: 'Montant', name: 'Montant', basedOn: 'Normal', run: { font: FONT, size: 23, bold: true }, paragraph: { alignment: AlignmentType.CENTER, shading: { type: ShadingType.CLEAR, fill: 'F5F7FB', color: 'auto' }, border: { top: { style: BorderStyle.SINGLE, size: 4, color: 'C9D3E6', space: 4 }, bottom: { style: BorderStyle.SINGLE, size: 4, color: 'C9D3E6', space: 4 }, left: { style: BorderStyle.SINGLE, size: 4, color: 'C9D3E6', space: 4 }, right: { style: BorderStyle.SINGLE, size: 4, color: 'C9D3E6', space: 4 } }, indent: { left: 1000, right: 1000 }, spacing: { before: 80, after: 200 } } },
      ],
    },
    numbering: { config: [{ reference: 'tiret', levels: [{ level: 0, format: LevelFormat.BULLET, text: '–', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 420, hanging: 260 } } } }] }] },
    sections: [
      {
        properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1247, left: 1191, right: 1191, footer: 567 } } },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                tabStops: [{ type: TabStopType.RIGHT, position: 9524 }],
                border: { top: { style: BorderStyle.SINGLE, size: 2, color: 'D5DAE4', space: 4 } },
                children: [new TextRun({ text: 'Paraphes', italics: true, size: 16, color: MUTED }), new TextRun({ children: ['\tPage ', PageNumber.CURRENT, ' / ', PageNumber.TOTAL_PAGES], size: 16, color: MUTED })],
              }),
            ],
          }),
        },
        children,
      },
    ],
  })
}

export const contractDocxBuffer = (doc: RenderedDoc, logo?: Uint8Array, headLogos?: HeadLogo[]) => Packer.toBuffer(buildDocument(doc, logo, headLogos))
export const contractDocxBlob = (doc: RenderedDoc, logo?: Uint8Array, headLogos?: HeadLogo[]) => Packer.toBlob(buildDocument(doc, logo, headLogos))

/** Logos importés (data URL) convertis en PNG, hauteur 68 px (≈ 18 mm), proportions conservées. */
export async function headLogosPng(srcs: (string | undefined)[], height = 68): Promise<HeadLogo[]> {
  const out: HeadLogo[] = []
  for (const src of srcs) {
    if (!src) continue
    try {
      const img = new Image()
      img.src = src
      await img.decode()
      const ratio = (img.naturalWidth || 3) / (img.naturalHeight || 1)
      const width = Math.min(Math.round(height * ratio), 240)
      const c = document.createElement('canvas')
      c.width = width * 3
      c.height = height * 3
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'))
      if (blob) out.push({ data: new Uint8Array(await blob.arrayBuffer()), width, height })
    } catch {
      /* logo illisible : ignoré */
    }
  }
  return out
}

/** Logo LocMate en PNG (rendu du symbole vectoriel), pour le document Word imprimé. */
export async function logoPng(svg: string, px = 96): Promise<Uint8Array | undefined> {
  try {
    const img = new Image()
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.replace(/width="\d+" height="\d+"/, `width="${px}" height="${px}"`))}`
    await img.decode()
    const c = document.createElement('canvas')
    c.width = c.height = px
    c.getContext('2d')!.drawImage(img, 0, 0, px, px)
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'))
    return blob ? new Uint8Array(await blob.arrayBuffer()) : undefined
  } catch {
    return undefined
  }
}
