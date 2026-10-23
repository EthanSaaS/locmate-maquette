/**
 * Moteur de modèles de contrat : le texte vit dans un modèle versionné (JSON), jamais dans le code.
 * Un bloc peut porter une condition (`w`), des emplacements de variables ({{nom}}, {{nom|n}} = sans gras)
 * et des marques de forme (**gras**, *italique*). Le rendu produit une structure neutre, convertie ensuite
 * en page imprimable (html.ts) ou en document Word (docx.ts).
 */

export type BlockKind = 'title' | 'h1' | 'h2' | 'h3' | 'p' | 'pr' | 'lead' | 'party' | 'kv' | 'amount' | 'li' | 'note' | 'sign'
export interface TemplateBlock {
  k: BlockKind
  t?: string
  /** Libellé (désignation, durée). */
  l?: string
  /** Condition d'affichage : « agency », « !plural », « etat:neuf »… */
  w?: string
  /** Variante adaptée (singulier, personne morale) : justification, exclue de la comparaison au texte source. */
  v?: string
  /** Répétition par preneur. */
  rep?: 'preneurs'
  /** Numéro de clause affiché devant le texte (variante d'une clause numérotée). */
  pre?: string
  /** Ne pas séparer de ce qui suit (bloc de signatures). */
  keep?: boolean
  cells?: string[]
}
export interface ContractTemplate {
  id: string
  version: string
  name: string
  regime: string
  corrections: string[]
  blocks: TemplateBlock[]
}

export interface Run {
  text: string
  b?: boolean
  i?: boolean
}
/** Une ligne = une suite de morceaux de texte ; un bloc peut contenir plusieurs lignes (retours à la ligne du modèle). */
export type Line = Run[]
export interface RenderedBlock {
  k: BlockKind
  lines: Line[]
  label?: Line
  cells?: Line[][]
  keep?: boolean
}
export interface RenderedDoc {
  templateId: string
  version: string
  title: string
  blocks: RenderedBlock[]
}

export type Vars = Record<string, string>
export type Conds = Record<string, boolean | string>

/** Évalue « a », « !a », « a:valeur », et les conjonctions « a & b ». */
export function evalWhen(w: string | undefined, c: Conds): boolean {
  if (!w) return true
  return w.split('&').every((raw) => {
    const term = raw.trim()
    const neg = term.startsWith('!')
    const body = neg ? term.slice(1) : term
    const [key, val] = body.split(':')
    const v = c[key]
    const ok = val === undefined ? !!v : String(v) === val
    return neg ? !ok : ok
  })
}

const TOKEN = /(\{\{[^}]+\}\}|\*\*|\*)/g

/** Découpe un texte du modèle en morceaux mis en forme, en remplaçant les variables. Une variable inconnue reste visible pour être bloquée par le contrôle final. */
export function runs(text: string, vars: Vars): Line[] {
  return text.split('\n').map((lineText) => {
    const out: Run[] = []
    let bold = false
    let ital = false
    for (const part of lineText.split(TOKEN)) {
      if (!part) continue
      if (part === '**') bold = !bold
      else if (part === '*') ital = !ital
      else if (part.startsWith('{{')) {
        const [name, flag] = part.slice(2, -2).split('|')
        const value = vars[name]
        out.push({ text: value === undefined ? part : value, b: flag === 'n' ? bold : true, i: ital })
      } else out.push({ text: part, b: bold, i: ital })
    }
    return out
  })
}

/** Les numéros de clause (« 2.1 ») sont mis en gras pour se repérer : forme uniquement. */
function boldClauseNumber(lines: Line[]) {
  const first = lines[0]?.[0]
  if (!first || first.b) return lines
  const m = /^(\d+\.\d+)\s/.exec(first.text)
  if (!m) return lines
  lines[0] = [{ text: m[1], b: true }, { ...first, text: first.text.slice(m[1].length) }, ...lines[0].slice(1)]
  return lines
}

export function render(tpl: ContractTemplate, vars: Vars, conds: Conds, items: { preneurs: { vars: Vars; conds: Conds }[] }, title: string): RenderedDoc {
  const blocks: RenderedBlock[] = []
  for (const b of tpl.blocks) {
    const instances = b.rep ? items[b.rep].map((it) => ({ v: { ...vars, ...it.vars }, c: { ...conds, ...it.conds } })) : [{ v: vars, c: conds }]
    for (const inst of instances) {
      if (!evalWhen(b.w, inst.c)) continue
      if (b.k === 'sign') {
        blocks.push({ k: 'sign', lines: [], cells: (b.cells ?? []).map((c) => runs(c, inst.v)), keep: b.keep })
        continue
      }
      let lines = runs(b.t ?? '', inst.v)
      if (b.pre) lines[0] = [{ text: b.pre, b: true }, { text: ' ' }, ...lines[0]]
      if (b.k === 'p') lines = boldClauseNumber(lines)
      blocks.push({ k: b.k, lines, label: b.l ? runs(b.l, inst.v)[0] : undefined, keep: b.keep })
    }
  }
  return { templateId: tpl.id, version: tpl.version, title, blocks }
}

const lineText = (l: Line) => l.map((r) => r.text).join('')
/** Texte brut du document, dans l'ordre de lecture (pour les tests et le contrôle des textes à compléter). */
export function docText(doc: RenderedDoc): string {
  return doc.blocks
    .map((b) => {
      if (b.cells) return b.cells.map((c) => c.map(lineText).join('\n')).join('\n')
      const body = b.lines.map(lineText).join('\n')
      return b.label ? `${lineText(b.label)} ${body}` : body
    })
    .join('\n')
}

/** Titres du modèle qui contiennent une barre oblique sans être une alternative. */
const SLASH_OK = ['CLAUSE D’INDEXATION / REVISION', 'ÉLECTION DE DOMICILE / ATTRIBUTION DE JURIDICTION']

/** Repère tout texte de substitution resté dans le document : le générateur refuse de produire le contrat tant qu'il en reste. */
export function findPlaceholders(text: string): string[] {
  let t = text
  for (const ok of SLASH_OK) t = t.split(ok).join('')
  const rules: [RegExp, string][] = [
    [/\{\{[^}]*\}\}/, 'variable non remplie'],
    [/X{2,}/, '« XXX »'],
    [/(^|[\s(])X($|[\s,.)])/m, '« X » isolé'],
    [/…/, 'points de suspension « … »'],
    [/\.{4,}/, 'pointillés « ……… »'],
    [/00\/00/, 'date « 00/00 »'],
    [/EN CHIFFRE|EN LETTRES/, 'montant non renseigné'],
    [/[[\]]/, 'crochets'],
    [/\(\//, 'alternative « (/…) »'],
    [/\w\(s\)|\(e\)/, 'accord non résolu « (s) » / « (e) »'],
    [/ \/ /, 'alternative « / » non résolue'],
    [/\b(undefined|NaN|null)\b/, 'valeur manquante'],
  ]
  return rules.filter(([re]) => re.test(t)).map(([, label]) => label)
}

/** Repère une phrase répétée (doublon). `allowed` : phrases que le modèle d'origine répète volontairement. */
export function findDuplicates(text: string, allowed: string[] = []): string[] {
  const sentences = text.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s.length > 40 && !allowed.includes(s))
  return [...new Set(sentences.filter((s, i) => sentences.indexOf(s) !== i))]
}
