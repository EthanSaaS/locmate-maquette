/**
 * Clauses personnalisées du bail : saisies à l'étape « Options » (numéro d'article, puis texte).
 * Elles s'ajoutent au contrat rendu sans modifier le texte du modèle : sous l'article de même numéro s'il existe
 * (après le texte existant, puis dans l'ordre de saisie), sinon dans un nouvel article placé avant les signatures.
 */
import type { RenderedBlock, RenderedDoc } from './engine'

/** Titre d'un article ajouté quand le numéro n'existe pas dans le modèle (texte à adapter). */
export const NEW_ARTICLE_TITLE = (n: string) => `${n}. CLAUSE PARTICULIÈRE`

export interface Clause {
  art: string
  txt: string
}
/** Tri par numéro d'article ; à numéro identique, l'ordre de saisie est conservé. */
export const sortedClauses = (cs: Clause[] = []) =>
  cs
    .map((c, i) => ({ ...c, i, n: parseInt(c.art, 10) || 0 }))
    .sort((a, b) => a.n - b.n || a.i - b.i)

const text = (b: RenderedBlock) => b.lines.map((l) => l.map((r) => r.text).join('')).join(' ')
const para = (t: string): RenderedBlock => ({ k: 'p', lines: [[{ text: t }]] })

export function insertClauses(doc: RenderedDoc, clauses: Clause[] = []): RenderedDoc {
  const cs = sortedClauses(clauses).filter((c) => c.txt.trim())
  if (!cs.length) return doc
  const blocks = [...doc.blocks]
  // Fin du texte des articles : avant « Fait en … » (formule de signature), sinon avant le bloc de signatures
  const endOfArticles = () => {
    const i = blocks.findIndex((b) => /^\s*Fait (en|à)\b/.test(text(b)) || b.k === 'sign')
    return i < 0 ? blocks.length : i
  }
  const articleStart = (n: number) => blocks.findIndex((b) => b.k === 'h2' && parseInt(text(b), 10) === n)
  for (const c of cs) {
    let start = articleStart(c.n)
    if (start < 0) {
      // Nouvel article, placé dans l'ordre des numéros, avant les signatures
      const after = blocks.findIndex((b, i) => i < endOfArticles() && b.k === 'h2' && parseInt(text(b), 10) > c.n)
      const at = after < 0 ? endOfArticles() : after
      blocks.splice(at, 0, { k: 'h2', lines: [[{ text: NEW_ARTICLE_TITLE(String(c.n)) }]] })
      start = at
    }
    // Sous le texte existant de l'article : jusqu'au titre d'article suivant ou à la formule de signature
    let end = blocks.findIndex((b, i) => i > start && (b.k === 'h2' || b.k === 'h1'))
    const stop = endOfArticles()
    if (end < 0 || end > stop) end = stop
    blocks.splice(end, 0, para(c.txt.trim()))
  }
  return { ...doc, blocks }
}
