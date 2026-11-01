/**
 * Engagement de location · RÉDACTION PROVISOIRE (reprise du prototype « Parcours locatif »).
 * Tous les textes sont dans TEXTES ci-dessous : remplacez-les par votre modèle sans toucher à l'écran.
 * Le rendu produit la même structure que les contrats (RenderedDoc), affichée et imprimée de la même façon.
 */
import type { Line, RenderedBlock, RenderedDoc, Run } from './engine'

export const TEXTES = {
  titre: 'ENGAGEMENT DE LOCATION',
  entre: 'Entre les soussignés :',
  bailleur: 'Dénommé « LE BAILLEUR » d’une part,',
  et: 'Et',
  candidat: 'Dénommé « LE CANDIDAT LOCATAIRE » d’autre part.',
  art1: 'Article 1 · Objet',
  objet: (bien: string, quartier: string, secteur: string): Run[] => [t('Le bailleur s’engage à donner en location au candidat le bien suivant : '), b(bien), t(`, ${quartier || 'Monaco'}, relevant du `), b(secteur), t('.')],
  art2: 'Article 2 · Conditions financières',
  financier: (loyer: string, charges: string): Run[] => [t('Loyer mensuel : '), b(loyer), t('. Provision sur charges : '), b(charges), t('.')],
  art3: 'Article 3 · Conditions suspensives',
  conditions: 'L’engagement est soumis aux conditions suivantes :',
  /** Les conditions suspensives restent « à définir » : leur texte n'est pas encore rédigé. */
  conditionAdefinir: '{{à définir}}',
  art4: 'Article 4 · Signature du bail',
  signature: (date: string): Run[] => [t('Le bail devra être signé au plus tard le '), b(date), t('.')],
  signatures: 'Signatures',
  sigBailleur: 'Le bailleur',
  sigCandidat: 'Le candidat locataire',
}

/** Partie (bailleur ou candidat) : identité complète si elle est connue. */
export interface Party {
  type: 'personne' | 'societe'
  civ?: string
  prenom?: string
  nom?: string
  ne?: string
  lieu?: string
  nat?: string
  adrNum?: string
  adrVoie?: string
  adrCp?: string
  adrVille?: string
  denom?: string
  forme?: string
  rci?: string
  siege?: string
  repNom?: string
  repQualite?: string
  /** Nom seul (fiche LocMate sans identité détaillée). */
  label?: string
}

function t(text: string): Run {
  return { text }
}
function b(text: string | undefined): Run {
  return text && text.trim() ? { text: text.trim(), b: true } : { text: '{{manquant}}' }
}
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const long = (d?: string) => {
  if (!d) return ''
  const x = new Date(d + 'T12:00:00')
  return isNaN(+x) ? '' : `${x.getDate()} ${MOIS[x.getMonth()]} ${x.getFullYear()}`
}

/** Désignation d'une partie, comme dans le prototype (« M. Prénom Nom, né le …, à …, de nationalité … / Demeurant … »). */
export function partyLines(o: Party): Line[] {
  if (o.label && !o.nom && !o.denom) return [[b(o.label)]]
  if (o.type === 'societe')
    return [
      [b(o.denom), t(o.forme?.trim() ? `, ${o.forme.trim()}` : ''), t(', immatriculée au RCI sous le numéro '), b(o.rci)],
      [t('Dont le siège est '), o.siege?.trim() ? t(o.siege.trim()) : b(''), t(', représentée par '), b(o.repNom), t(o.repQualite?.trim() ? `, ${o.repQualite.trim()}` : '')],
    ]
  const civ = o.civ === 'Madame' ? 'Mme ' : o.civ === 'Monsieur' ? 'M. ' : ''
  const nm = [o.prenom, o.nom].map((x) => (x ?? '').trim()).filter(Boolean).join(' ')
  const adr = [`${o.adrNum ?? ''} ${o.adrVoie ?? ''}`.trim(), [o.adrCp, o.adrVille].filter((x) => (x ?? '').trim()).join(' ')].filter(Boolean).join(', ')
  return [
    [b(nm ? civ + nm : ''), t(`, ${o.civ === 'Madame' ? 'née' : 'né'} le `), b(long(o.ne)), t(', à '), b(o.lieu), t(', de nationalité '), b(o.nat)],
    [t('Demeurant '), b(o.adrVoie?.trim() ? adr : '')],
  ]
}
export const partyName = (o: Party) => (o.type === 'societe' ? (o.denom ?? '').trim() : [o.prenom, o.nom].map((x) => (x ?? '').trim()).filter(Boolean).join(' ')) || (o.label ?? '')
const names = (a: Party[]) => {
  const n = a.map(partyName).filter(Boolean)
  return n.length > 1 ? `${n.slice(0, -1).join(', ')} et ${n[n.length - 1]}` : n[0] ?? ''
}

export function engagementDoc(d: { bailleurs: Party[]; candidats: Party[]; bien: string; quartier: string; secteur: string; loyer: string; charges: string; date: string; conditions: number }): RenderedDoc {
  const H = (text: string): RenderedBlock => ({ k: 'h1', lines: [[t(text)]] })
  const P = (runs: Run[]): RenderedBlock => ({ k: 'p', lines: [runs] })
  const blocks: RenderedBlock[] = [
    { k: 'title', lines: [[t(TEXTES.titre)]] },
    { k: 'h3', lines: [[t(TEXTES.entre)]] },
    ...d.bailleurs.map((o): RenderedBlock => ({ k: 'party', lines: partyLines(o) })),
    { k: 'pr', lines: [[t(TEXTES.bailleur)]] },
    P([t(TEXTES.et)]),
    ...d.candidats.map((o): RenderedBlock => ({ k: 'party', lines: partyLines(o) })),
    { k: 'pr', lines: [[t(TEXTES.candidat)]] },
    H(TEXTES.art1),
    P(TEXTES.objet(d.bien, d.quartier, d.secteur)),
    H(TEXTES.art2),
    P(TEXTES.financier(d.loyer, d.charges)),
    H(TEXTES.art3),
    P([t(TEXTES.conditions)]),
    ...(d.conditions ? Array.from({ length: d.conditions }, (_, i): RenderedBlock => P([t(`${i + 1}. `), t(TEXTES.conditionAdefinir)])) : [P([t(TEXTES.conditionAdefinir)])]),
    H(TEXTES.art4),
    P(TEXTES.signature(long(d.date))),
    { k: 'h1', lines: [[t(TEXTES.signatures)]], keep: true },
    { k: 'sign', lines: [], cells: [[[t(TEXTES.sigBailleur)]], [[t(names(d.bailleurs))]], [[t(TEXTES.sigCandidat)]], [[t(names(d.candidats))]]] },
  ]
  return { templateId: 'ENGAGEMENT-PROVISOIRE', version: 'provisoire', title: `Engagement de location · ${d.bien}`, blocks }
}
