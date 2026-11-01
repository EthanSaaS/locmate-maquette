/**
 * Contrat PROVISOIRE (rédaction reprise du prototype « Parcours locatif ») pour les baux sans modèle validé dans LocMate :
 * secteur protégé (loi n° 1.235), secteur libéralisé (loi n° 887) et locaux à usage de bureau.
 * Le secteur libre (habitation) garde le modèle CIM 2025 (contracts/cim-2025), qui n'est pas concerné.
 *
 * Tous les textes sont dans TEXTES ci-dessous : remplacez-les par vos modèles sans toucher à l'écran.
 * Le rendu produit la même structure que le moteur CIM (RenderedDoc) : aperçu, impression et Word fonctionnent pareil.
 */
import type { Line, RenderedBlock, RenderedDoc, Run } from './engine'
import { designation, dueDates, PERIODS_PER_YEAR, type LibreLease } from './libre'
import { amountWords, fmtAmount } from './words'
import { sortedClauses } from './clauses'

export type ProvisoireKind = 'protege' | 'loi887' | 'bureau'

export const TEXTES = {
  titre: { habitation: 'BAIL A LOYER', bureau: 'BAIL A USAGE DE BUREAU' },
  modele: {
    protege: 'Bail d’habitation, secteur protégé · Loi n° 1.235 · modèle à confirmer',
    loi887: 'Bail d’habitation, secteur libéralisé · Loi n° 887 · modèle à confirmer',
    bureau: 'Bail à usage de bureau · Modèle CIM « 5 ans »',
  },
  entre: 'Entre les soussignés :',
  representation: (agence: string, adresse: string): Run[] => [t('Représenté par l’Agence '), b(agence), t(' sis '), b(adresse), t(', immatriculée au RCI sous le numéro ')],
  representationFin: ', elle même représentée par son gérant en exercice ',
  bailleur: 'Dénommé « LE BAILLEUR » d’une part,',
  et: 'Et',
  responsabilite: 'Qui se porte responsable du règlement des loyers et charges et du dépôt de garantie ainsi que du respect des conditions ci-après définies et qui déclare comprendre la langue française ou s’être fait traduire le présent bail par son Conseil et déclare le signer en toute connaissance de cause.',
  preneur: (n: number) => `Dénommé${n > 1 ? 's' : ''} « LE PRENEUR » d’autre part,`,
  convenu: 'Il a été convenu et arrêté ce qui suit :',
  loue: ' loue à ',
  loueFin: ' qui l’accepte, les biens ci-après désignés :',
  designation: 'DÉSIGNATION ET DESTINATION',
  dureeFinancier: 'DURÉE ET CONDITIONS FINANCIÈRES',
  reconduction: ', puis reconduction tacite d’un an',
  options: 'OPTIONS',
  electromenager: (etat: string) => [t('fourni, à restituer en '), b(etat)],
  clause21: 'lieux garnis de meubles suffisants pour garantir les loyers',
  clauses: 'CLAUSES PERSONNALISÉES',
  article: (n: string) => `Article ${n}`,
  signatures: 'SIGNATURES',
  bailleurSig: (agence: boolean) => `Le bailleur${agence ? ' (par l’agence)' : ''}`,
  preneurSig: 'Le preneur',
}

function t(text: string): Run {
  return { text }
}
function b(text: string): Run {
  return text.trim() ? { text, b: true } : { text: '{{manquant}}' }
}
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const long = (d: string) => {
  if (!d) return ''
  const x = new Date(d + 'T12:00:00')
  return isNaN(+x) ? '' : `${x.getDate()} ${MOIS[x.getMonth()]} ${x.getFullYear()}`
}
const ordEt = (n: number | null) => (n === null || Number.isNaN(n) ? '' : n < 0 ? `au niveau ${n}` : n === 0 ? 'au rez-de-chaussée' : `au ${n}${n === 1 ? 'er' : 'e'} étage`)
const eur = (n: number) => `${fmtAmount(n)} €`
const P = (...runs: Run[]): RenderedBlock => ({ k: 'p', lines: [runs] })
const KV = (label: string, ...runs: Run[]): RenderedBlock => ({ k: 'kv', label: [t(label)], lines: [runs] })
const H = (k: 'h1' | 'h3', text: string): RenderedBlock => ({ k, lines: [[t(text)]] })

export function provisionalDoc(l: LibreLease, kind: ProvisoireKind, opts: { bailleurs?: string[]; plancherPct: number }): RenderedDoc {
  const bureau = kind === 'bureau'
  const word = bureau ? 'Local à usage de bureau' : 'Appartement'
  const blocks: RenderedBlock[] = []
  blocks.push({ k: 'title', lines: [[t(bureau ? TEXTES.titre.bureau : TEXTES.titre.habitation)]] })
  blocks.push(H('h3', TEXTES.entre))
  const bailleurs = opts.bailleurs?.length ? opts.bailleurs : [l.bailleur]
  bailleurs.forEach((n) => blocks.push({ k: 'party', lines: [[b(n)]] }))
  if (l.agence.avec) blocks.push({ k: 'party', lines: [[...TEXTES.representation(l.agence.nom, l.agence.adresse), b(l.agence.rci), t(TEXTES.representationFin), b(l.agence.gerant), t('.')]] })
  blocks.push({ k: 'pr', lines: [[t(TEXTES.bailleur)]] })
  blocks.push(P(t(TEXTES.et)))
  l.preneurs.forEach((p) => {
    if (p.morale) blocks.push({ k: 'party', lines: [[b(p.raisonSociale ?? '')], [t('Dont le siège est '), b(p.adresse)]] })
    else blocks.push({ k: 'party', lines: [[b(designation(p)), t(`, ${p.civilite === 'Mme' ? 'née' : 'né'} le `), b(long(p.naissanceDate)), t(', à '), b(p.naissanceLieu), t(', de nationalité '), b(p.nationalite)], [t('Demeurant '), b(p.adresse)]] })
  })
  blocks.push(P(t(TEXTES.responsabilite)))
  blocks.push({ k: 'pr', lines: [[t(TEXTES.preneur(l.preneurs.length))]] })
  blocks.push(H('h3', TEXTES.convenu))
  const noms = l.preneurs.map((p) => (p.morale ? p.raisonSociale ?? '' : designation(p))).filter((x) => x.trim())
  blocks.push(P(b(bailleurs.join(' et ')), t(TEXTES.loue), b(noms.join(' et ')), t(TEXTES.loueFin)))

  blocks.push(H('h1', TEXTES.designation))
  const B = l.bien
  const adr = [B.immeubleNom.trim(), B.immeubleRue.trim()].filter(Boolean).join(' – ')
  blocks.push(KV('Immeuble :', b(adr), t(adr ? ' – MC 98000 Monaco' : '')))
  const des = `${word}${B.pieces ? ` de ${B.pieces} pièce${B.pieces > 1 ? 's' : ''}` : ''}${B.numero.trim() ? `, portant le numéro ${B.numero.trim()}` : ''}${B.lot.trim() ? ` (lot ${B.lot.trim()})` : ''}${ordEt(B.etage) ? ` situé ${ordEt(B.etage)}` : ''}${B.bloc.trim() ? `, bloc ${B.bloc.trim()}` : ''}`
  blocks.push(KV(`${word.toUpperCase()} :`, t(des), t(B.composition.trim() ? `, composé comme suit : ${B.composition.trim()}` : '')))
  for (const [k, lab] of [['cave', 'Cave'], ['parking', 'Parking']] as const) {
    const a = B[k]
    if (a) blocks.push(KV(`${lab.toUpperCase()} :`, t(`${lab} `), a.numero.trim() ? t(`n° ${a.numero.trim()}`) : b(''), t(`${a.lot.trim() ? ` (lot ${a.lot.trim()})` : ''}${ordEt(a.etage) ? `, ${ordEt(a.etage)}` : ''}${a.bloc.trim() ? `, bloc ${a.bloc.trim()}` : ''}, loué avec ${bureau ? 'le local' : 'l’appartement'}`)))
  }

  blocks.push(H('h1', TEXTES.dureeFinancier))
  blocks.push(KV('Durée :', ...(l.debut && l.fin ? [t('du '), b(long(l.debut)), t(' au '), b(long(l.fin)), t(bureau ? '' : TEXTES.reconduction)] : [b('')])))
  const L = l.loyer
  blocks.push(KV('Loyer :', ...(L.annuel > 0 ? [b(eur(L.annuel)), t(` par an (${amountWords(L.annuel)}), soit `), b(eur(Math.round((L.annuel / 12) * 100) / 100)), t(` par mois, ${L.mode === 'hors_charges' ? 'hors charges' : 'charges comprises'}`)] : [b('')])))
  blocks.push(KV('Paiement :', t(`${L.periodicite === 'mois' ? 'chaque mois' : L.periodicite === 'trimestre' ? 'chaque trimestre' : 'chaque année'}, d’avance, tous les : ${dueDates(l.debut, L.periodicite, L.jour || 1)}, par ${{ virement: 'virement', prelevement: 'prélèvement', cheque: 'chèque', '': 'virement' }[L.paiement]}`)))
  if (L.mode === 'hors_charges') {
    const per = { mois: 'mois', trimestre: 'trimestre', annee: 'an' }[L.periodicite]
    blocks.push(KV('Charges :', t(l.charges.mode === 'forfait' ? 'forfait de ' : 'provisions de '), b(eur(l.charges.parPeriode)), t(` par ${per} (estimation annuelle `), b(eur(l.charges.annuelles || l.charges.parPeriode * PERIODS_PER_YEAR[L.periodicite])), t(l.charges.mode === 'forfait' ? '), sans régularisation' : '), régularisées chaque année sur les charges réelles')))
  }
  blocks.push(KV('Dépôt de garantie :', ...(l.depot.montant > 0 ? [b(eur(l.depot.montant)), t(` (${amountWords(l.depot.montant)}), versé ${l.depot.destinataire === 'agence' ? 'à l’agence' : 'au bailleur'}`)] : [b('')])))
  const I = l.indexation
  blocks.push(KV('Indexation :', ...(I.valeur > 0 ? [t('annuelle, selon l’indice '), b(I.indice || 'IRL'), t(` (${I.trimestre}${I.trimestre === 1 ? 'er' : 'e'} trimestre ${I.annee} : ${String(I.valeur).replace('.', ',')}), première indexation le `), b(long(I.premiere)), ...(I.plancher ? [t(', plancher de '), b(`${String(opts.plancherPct).replace('.', ',')} %`)] : [])] : [b('')])))
  blocks.push(KV('Modèle :', t(TEXTES.modele[kind])))

  if (!bureau && (l.electromenager.present || B.clause21)) {
    blocks.push(H('h1', TEXTES.options))
    if (l.electromenager.present) blocks.push(KV('Électroménager :', ...TEXTES.electromenager(l.electromenager.etat === 'parfait' ? 'parfait état' : 'bon état')))
    if (B.clause21) blocks.push(KV('Clause 2.1 :', t(TEXTES.clause21)))
  }
  const cs = sortedClauses(l.clauses).filter((c) => c.txt.trim())
  if (cs.length) {
    blocks.push(H('h1', TEXTES.clauses))
    let last: string | null = null
    cs.forEach((c) => {
      if (c.art !== last) blocks.push(H('h3', TEXTES.article(c.art)))
      last = c.art
      blocks.push(P(t(c.txt.trim())))
    })
  }
  blocks.push({ ...H('h1', TEXTES.signatures), keep: true })
  blocks.push({ k: 'p', lines: [[t('Fait à '), b(l.signature.lieu), t(', le '), b(long(l.signature.date)), t(', en '), b(String(l.signature.exemplaires)), t(' exemplaires.')]], keep: true })
  blocks.push({ k: 'sign', lines: [], cells: [[[t(TEXTES.bailleurSig(l.agence.avec))]], [[t('« lu et approuvé »')]], [[t(TEXTES.preneurSig)]], [[t('« lu et approuvé »')]]] as Line[][] })
  return { templateId: `PROVISOIRE-${kind}`, version: 'provisoire', title: `${bureau ? 'Bail à usage de bureau' : 'Bail à loyer'} · ${B.immeubleNom} ${B.numero}`.trim(), blocks }
}
