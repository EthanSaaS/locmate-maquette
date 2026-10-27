/** Tests du bail secteur libre (modèle CIM 2025) — npx tsx src/contracts/cim.test.ts */
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { docText, findPlaceholders } from './engine'
import { CIM_2025, DEFAULT_PARAMS, buildDoc, checkLease, dueDates, generateDoc, situation, type LibreLease } from './libre'
import { amountWords, fmtAmount, intWords } from './words'

const here = dirname(fileURLToPath(import.meta.url))
let n = 0
const t = async (name: string, fn: () => void | Promise<void>) => (await fn(), n++, console.log(`  ✓ ${name}`))

/** Forme uniquement : apostrophes et guillemets typographiques, espaces, marques de gras/italique, puces. */
const norm = (s: string) =>
  s
    .replace(/[’‘]/g, "'")
    .replace(/[«»“”]/g, '"')
    .replace(/[  ]/g, ' ')
    .replace(/\*\*?/g, '')
    .replace(/^- /gm, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*"\s*/g, '"')
    .replace(/\s+([,.;:)])/g, '$1')
    .replace(/\(\s+/g, '(')
    .trim()

/** Seules corrections de texte autorisées sur le modèle (cf. template.json › corrections). */
const CORRECTIONS: [string, string][] = [
  ['11. LOI APPLICABLES', '11. LOI APPLICABLE'],
  ['(Trois pour cent).', '(Trois pour cent)).'],
  ['et ce,même', 'et ce, même'],
  ['USAGE : .', 'USAGE :'],
]

/** Emplacements du modèle d'origine remplacés par des données du bail, dans l'ordre du document. Toute autre différence fait échouer le test. */
const EXPECTED_GAPS: string[] = [
  "M. Mme ………",
  "XXXXXX",
  "………..",
  "……",
  "M, Mme………",
  ".",
  "M. Mme ………",
  "né(e)",
  "XXX",
  "XXX",
  "XX",
  "XX",
  "LES PRENEURS",
  "M., Mme XX",
  "M. Mme XX",
  "XXX",
  "Rue",
  "X pièces",
  "X",
  "X",
  "X étage du Bloc X",
  "X",
  "X",
  "X étage du Bloc X",
  "X",
  "X",
  "X étage du Bloc X",
  "a)",
  "b)",
  "00/00/2025",
  "00/00/2026",
  "(hors charges / charges comprises",
  "LOYER ANNUEL EN CHIFFRE",
  "LOYER ANNUEL EN LETTRES euros",
  "trimestres / année / mois",
  "chèque / virement / prélèvement",
  "du/des preneur(s)",
  "des provisions sur charges / un montant de charges forfaitaires",
  "CHARGES EN CHIFFRE",
  "CHARGES EN LETTRES euros",
  "par trimestre",
  "au bailleur (ou à l'Agence XXXXX)",
  "CAUTION EN CHIFFRE",
  "CAUTION EN LETTRES euros",
  "trois",
  "l'indice de révision des loyers (IRL) / Indice du Cout de la Construction (ICC)",
  "XX",
  "XX",
  "XX",
  "3",
  "Trois pour cent",
  "XXXXX 2025",
  "l'AGENCE XXXXXX représentant du bailleur",
  "trois",
  "à L'Agence, représentant du Bailleur",
  "500",
  "cinq cent euros",
  "HUIT JOURS",
  "54",
  "108",
  "20",
  "0,75",
  "CHARGES EN CHIFFRE",
  "CHARGES EN LETTRES euros",
  "parfait(/bon)",
  "parfait(/bon)",
  "Loi 1",
  "362 modifiée.",
  "triple",
  "Monaco",
  "LE PRENEUR",
]

console.log('Texte juridique fixe')
await t('Le texte fixe du modèle reproduit mot pour mot le contrat d’origine (hors données, variantes et corrections autorisées)', () => {
  let source = readFileSync(join(here, 'cim-2025/source.txt'), 'utf8')
  for (const [a, b] of CORRECTIONS) {
    assert.ok(source.includes(a), `correction introuvable : ${a}`)
    source = source.replace(a, b)
  }
  const src = norm(source)
  let pos = 0
  const gaps: string[] = []
  for (const b of CIM_2025.blocks) {
    if (b.v) continue
    const texts = b.k === 'sign' ? (b.cells ?? []) : [b.l ? `${b.l} ${b.t}` : (b.t ?? '')]
    for (const text of texts) {
      for (const frag of text.split(/\{\{[^}]+\}\}/).map(norm).filter(Boolean)) {
        const at = src.indexOf(frag, pos)
        assert.ok(at >= 0, `Texte absent ou modifié par rapport au modèle d’origine :\n  « ${frag.slice(0, 160)} »\n  attendu après : « ${src.slice(Math.max(0, pos - 60), pos + 120)} »`)
        const gap = src.slice(pos, at).trim()
        if (gap) gaps.push(gap)
        pos = at + frag.length
      }
    }
  }
  const tail = src.slice(pos).trim()
  if (tail) gaps.push(tail)
  if (!EXPECTED_GAPS.length) console.log(JSON.stringify(gaps, null, 1))
  assert.deepEqual(gaps, EXPECTED_GAPS)
})
await t('Variante « preneur unique » : seuls les accords changent', () => {
  const plural = CIM_2025.blocks.find((b) => b.w === 'plural')!.t!
  const single = CIM_2025.blocks.find((b) => b.w === '!plural')!.t!
  const toSingle = plural.replace('se portent conjointement et solidairement responsable', 'se porte responsable').replace('qui déclarent', 'qui déclare').replace('par leur Conseil et déclarent', 'par son Conseil et déclare')
  assert.equal(single, toSingle)
})
await t('Chaque variante adaptée porte sa justification', () => {
  for (const b of CIM_2025.blocks.filter((x) => x.v)) assert.ok(b.v!.length > 10)
})

console.log('Montants en lettres')
await t('Nombres et montants', () => {
  assert.equal(intWords(21), 'vingt et un')
  assert.equal(intWords(71), 'soixante et onze')
  assert.equal(intWords(80), 'quatre-vingts')
  assert.equal(intWords(81), 'quatre-vingt-un')
  assert.equal(intWords(97), 'quatre-vingt-dix-sept')
  assert.equal(intWords(200), 'deux cents')
  assert.equal(intWords(280), 'deux cent quatre-vingts')
  assert.equal(intWords(1000), 'mille')
  assert.equal(intWords(80000), 'quatre-vingt mille')
  assert.equal(intWords(200000), 'deux cent mille')
  assert.equal(intWords(1250300), 'un million deux cent cinquante mille trois cents')
  assert.equal(amountWords(42000), 'quarante-deux mille euros')
  assert.equal(amountWords(1), 'un euro')
  assert.equal(amountWords(1234.5), 'mille deux cent trente-quatre euros et cinquante centimes')
  assert.equal(amountWords(0.01), 'zéro euro et un centime')
  assert.equal(amountWords(1000000), 'un million d’euros')
  assert.equal(fmtAmount(42000), '42 000')
  assert.equal(fmtAmount(1234.5), '1 234,50')
})

console.log('Baux générés')
const base = (): LibreLease => ({
  templateId: 'CIM-2025',
  agence: { avec: true, nom: 'Maison Albane', adresse: '12 avenue de la Costa, 98000 Monaco', rci: '18 S 00000', gerant: 'Mme Camille Rinaldi' },
  bailleur: 'Mme Isabelle Ferrand-Rossi',
  preneurs: [{ civilite: 'Mme', prenom: 'Giulia', nom: 'Marchesi', naissanceDate: '1989-04-22', naissanceLieu: 'Turin', nationalite: 'Italienne', adresse: '4 rue Grimaldi, 98000 Monaco' }],
  bien: { immeubleNom: 'Le Cap Fleuri', immeubleRue: '17 boulevard des Moulins', pieces: 3, numero: '7B', lot: '142', etage: 7, bloc: 'B', composition: 'entrée, séjour, cuisine, deux chambres, salle de bains, WC', cave: { numero: '12', lot: '301', etage: -1, bloc: 'B' }, parking: { numero: '45', lot: '512', etage: -2, bloc: '' }, etat: 'bon', clause21: true },
  debut: '2026-11-01',
  fin: '2027-10-31',
  loyer: { annuel: 42000, mode: 'hors_charges', periodicite: 'trimestre', jour: 1, paiement: 'virement' },
  charges: { mode: 'provisions', parPeriode: 900, annuelles: 3600 },
  depot: { montant: 11400, destinataire: 'agence' },
  indexation: { indice: 'IRL', trimestre: 2, annee: 2026, valeur: 145.17, premiere: '2027-11-01', plancher: true },
  electromenager: { present: true, etat: 'parfait' },
  signature: { lieu: 'Monaco', date: '2026-10-23', exemplaires: 3 },
})
const textOf = (l: LibreLease) => docText(buildDoc(l, DEFAULT_PARAMS)).replace(/ /g, ' ')

await t('Bail complet avec agence, cave, parking, preneur unique : aucun texte à compléter', () => {
  const l = base()
  assert.deepEqual(checkLease(l, DEFAULT_PARAMS).filter((i) => i.level === 'error'), [])
  const { problems } = generateDoc(l, DEFAULT_PARAMS)
  assert.deepEqual(problems, [])
  const tx = textOf(l)
  for (const x of ['Mme Isabelle Ferrand-Rossi', 'Représenté par l’Agence Maison Albane sis 12 avenue de la Costa', 'immatriculée au RCI sous le numéro 18 S 00000', 'Mme Giulia Marchesi, née le 22 avril 1989, à Turin, de nationalité italienne', 'Demeurant 4 rue Grimaldi', 'Qui se porte responsable', 'Dénommé « LE PRENEUR »', 'qui l’accepte, les biens', 'Le Cap Fleuri – 17 boulevard des Moulins – MC 98000 Monaco', 'Appartement de 3 pièces, portant le numéro 7B (lot 142) situé au 7e étage du Bloc B', 'CAVE : portant le numéro 12 (lot 301) situé au 1er sous-sol du Bloc B', 'PARKING : portant le numéro 45 (lot 512) situé au 2e sous-sol', '01/11/2026', '31/10/2027', 'loyer annuel (hors charges) de :', '42 000 €', '(quarante-deux mille euros)', 'par trimestres anticipés tous les : 1er novembre, 1er février, 1er mai et 1er août de chaque année', 'réglé par virement', 'à la charge du preneur.', 'des provisions sur charges afférentes', '900 € (neuf cents euros) par trimestre', 'verse ce jour à l’Agence Maison Albane une somme de 11 400 € (onze mille quatre cents euros)', 'l’indice de révision des loyers (IRL) publié', 'l’indice du 2e trimestre 2026 soit 145,17', 'inférieure à 3% (Trois pour cent)).', 'pour la première fois le 1er novembre 2027.', 'l’AGENCE MAISON ALBANE représentant du bailleur', 'par la production à L’Agence, représentant du Bailleur', 'trois fois le montant journalier', '500€ (cinq cents euros)', 'HUIT JOURS après', '54€ TTC', '108€ TTC', '20% des sommes', '0,75%', 'évaluent à 3 600 € (trois mille six cents euros) par an', 'leur parfait état', 'la Loi 1.362 modifiée', 'Fait en triple exemplaire', 'A Monaco, le 23 octobre 2026', 'LE PRENEUR\n« lu et approuvé »', '11. LOI APPLICABLE\n', 'et ce, même après']) assert.ok(tx.includes(x), `absent : ${x}`)
  assert.ok(!tx.includes('Il est ici précisé que l’appartement est en état neuf'), 'état neuf absent')
  assert.ok(tx.includes('2.1 Les lieux loués'))
  assert.ok(tx.includes('2.10 En cas de décès') && !tx.includes('Si le Preneur est une personne morale'))
})

await t('Bail sans agence, sans annexes, deux preneurs, charges comprises, mensuel, ICC, sans plancher, neuf, sans électroménager', () => {
  const l = base()
  l.agence.avec = false
  l.depot.destinataire = 'bailleur'
  l.bien.cave = null
  l.bien.parking = null
  l.bien.etat = 'neuf'
  l.bien.clause21 = false
  l.preneurs.push({ civilite: 'M.', prenom: 'Luca', nom: 'Rossi', naissanceDate: '1987-01-05', naissanceLieu: 'Milan', nationalite: 'Italienne', adresse: '4 rue Grimaldi, 98000 Monaco' })
  l.loyer = { annuel: 30000.5, mode: 'charges_comprises', periodicite: 'mois', jour: 5, paiement: 'prelevement' }
  l.charges = { mode: 'forfait', parPeriode: 0, annuelles: 0 }
  l.depot.montant = 7500
  l.indexation = { indice: 'ICC', trimestre: 1, annee: 2026, valeur: 2120, premiere: '2027-11-01', plancher: false }
  l.electromenager.present = false
  l.signature.exemplaires = 4
  assert.deepEqual(checkLease(l, DEFAULT_PARAMS).filter((i) => i.level === 'error'), [])
  const { problems } = generateDoc(l, DEFAULT_PARAMS)
  assert.deepEqual(problems, [])
  const tx = textOf(l)
  assert.ok(!/Agence|AGENCE/.test(tx), 'aucune mention de l’agence')
  assert.ok(tx.includes('verse ce jour au bailleur une somme de 7 500 €'))
  assert.ok(tx.includes('établi par le bailleur, ou par huissier'))
  assert.ok(tx.includes('par la production au Bailleur à la date anniversaire'))
  assert.ok(!tx.includes('CAVE :') && !tx.includes('PARKING :'))
  assert.ok(tx.includes('Qui se portent conjointement et solidairement responsable') && tx.includes('Dénommé « LES PRENEURS »') && tx.includes('qui l’acceptent, les biens') && tx.includes('à la charge des preneurs.') && tx.includes('LES PRENEURS\n« lu et approuvé »'))
  assert.ok(tx.includes('M. Luca Rossi, né le 5 janvier 1987'))
  assert.ok(tx.includes('Mme Isabelle Ferrand-Rossi loue à Mme Giulia Marchesi et M. Luca Rossi'))
  assert.ok(tx.includes('loyer annuel (charges comprises) de :'))
  assert.ok(tx.includes('30 000,50 €') && tx.includes('(trente mille euros et cinquante centimes)'))
  assert.ok(tx.includes('par mois anticipés tous les : 5 novembre, 5 décembre, 5 janvier'))
  assert.ok(tx.includes('réglé par prélèvement'))
  assert.ok(!tx.includes('Le preneur versera en sus'), 'pas de provisions si charges comprises')
  assert.ok(tx.includes('l’Indice du Cout de la Construction (ICC)'))
  assert.ok(!tx.includes('Toutefois l’indexation'))
  assert.ok(tx.includes('en état neuf') && !tx.includes('en bon état avec'))
  assert.ok(!tx.includes('2.1 Les lieux loués') && tx.includes('2.2 Le preneur'))
  assert.ok(!tx.includes('ENTRETIEN DE L’ELECTROMENAGER'))
  assert.ok(tx.includes('Fait en quadruple exemplaire'))
})

await t('Périodicité annuelle, preneur société : clause 2.10 « personne morale » seule', () => {
  const l = base()
  l.loyer.periodicite = 'annee'
  l.charges.parPeriode = 3600
  l.preneurs = [{ civilite: 'M.', prenom: '', nom: '', naissanceDate: '', naissanceLieu: '', nationalite: '', adresse: '7 avenue de Fontvieille, 98000 Monaco', morale: true, raisonSociale: 'SAM Riviera Conseil' }]
  l.electromenager.etat = 'bon'
  assert.deepEqual(checkLease(l, DEFAULT_PARAMS).filter((i) => i.level === 'error'), [])
  const { problems } = generateDoc(l, DEFAULT_PARAMS)
  assert.deepEqual(problems, [])
  const tx = textOf(l)
  assert.ok(tx.includes('SAM Riviera Conseil\nDemeurant 7 avenue de Fontvieille'))
  assert.ok(tx.includes('par année anticipés tous les : 1er novembre de chaque année'))
  assert.ok(tx.includes('3 600 € (trois mille six cents euros) par an'))
  assert.ok(tx.includes('2.10 Si le Preneur est une personne morale') && !tx.includes('En cas de décès du preneur'))
  assert.ok(tx.includes('leur bon état de fonctionnement') && !tx.includes('parfait('))
})

await t('Paramètres modifiés : le contrat suit sans toucher au code', () => {
  const p = { ...DEFAULT_PARAMS, resolutoireJours: 15, fraisRappel: 60, refusVisite: 750, clausePenale: 10, interetMoratoire: 1, plancherPct: 2.5, occupationMultiple: 2, depotMois: 2 }
  const tx = docText(buildDoc(base(), p)).replace(/ /g, ' ')
  for (const x of ['QUINZE JOURS', '60€ TTC', '750€ (sept cent cinquante euros)', '10% des sommes', 'taux mensuel de 1%', '2,5% (Deux virgule cinq pour cent))', 'deux fois le montant journalier', 'représenter deux mois de loyers']) assert.ok(tx.includes(x), x)
})

console.log('Contrôles')
await t('Le générateur refuse un document incomplet ; les contrôles disent quoi corriger', () => {
  const l = base()
  l.preneurs[0].nationalite = ''
  l.bien.lot = ''
  l.fin = '2026-10-01'
  l.indexation.valeur = 0
  const issues = checkLease(l, DEFAULT_PARAMS)
  assert.ok(issues.some((i) => i.field === 'preneur-0-nationalite' && i.step === 0))
  assert.ok(issues.some((i) => i.field === 'lot' && i.step === 1))
  assert.ok(issues.some((i) => i.field === 'fin' && i.message.includes('postérieure')))
  assert.ok(issues.some((i) => i.field === 'indiceValeur'))
  const { problems } = generateDoc({ ...base(), indexation: { ...base().indexation, indice: '' } }, DEFAULT_PARAMS)
  assert.ok(problems.length > 0)
  assert.ok(findPlaceholders('le XXX trimestre').length && findPlaceholders('né(e) le').length && findPlaceholders('parfait(/bon)').length && findPlaceholders('chèque / virement').length && findPlaceholders('le 00/00/2025').length && findPlaceholders('M. Mme ………').length)
  assert.deepEqual(findPlaceholders('CLAUSE D’INDEXATION / REVISION · etc... et/ou'), [])
})
await t('Dépôt différent de trois mois : avertissement, pas blocage', () => {
  const l = base()
  l.depot.montant = 9000
  const i = checkLease(l, DEFAULT_PARAMS).find((x) => x.field === 'depot')!
  assert.equal(i.level, 'warning')
})
await t('Échéances et situation', () => {
  assert.equal(dueDates('2026-11-01', 'trimestre', 1), '1er novembre, 1er février, 1er mai et 1er août')
  assert.equal(situation(0, ''), 'rez-de-chaussée')
  assert.equal(situation(1, 'A'), '1er étage du Bloc A')
})

console.log('Document Word')
await t('Le .docx contient les styles, la pagination, le tableau de signatures et la mention LocMate', async () => {
  const { contractDocxBuffer } = await import('./docx')
  const JSZip = (await import('jszip')).default
  const buf = await contractDocxBuffer(buildDoc(base(), DEFAULT_PARAMS))
  const out = join(here, '../../.test-output')
  mkdirSync(out, { recursive: true })
  writeFileSync(join(out, 'bail-libre-exemple.docx'), buf)
  const zip = await JSZip.loadAsync(buf)
  const xml = await zip.file('word/document.xml')!.async('string')
  const styles = await zip.file('word/styles.xml')!.async('string')
  const footers = await Promise.all(Object.keys(zip.files).filter((f) => /word\/footer\d*\.xml/.test(f)).map((f) => zip.file(f)!.async('string')))
  assert.ok(styles.includes('Heading1') && styles.includes('Heading2'), 'styles de titres')
  assert.ok(xml.includes('w:pStyle w:val="Heading1"') && xml.includes('w:pStyle w:val="Heading2"'))
  assert.ok(footers.some((f) => f.includes('PAGE') && f.includes('NUMPAGES') && f.includes('Paraphes')), 'pied de page')
  assert.ok(xml.includes('<w:tbl>') && xml.includes('LE BAILLEUR OU SON REPRESENTANT'))
  assert.ok(xml.includes('Généré par ') && xml.includes('>LocMate<'))
  assert.ok(xml.indexOf('Généré par ') > xml.lastIndexOf('</w:tbl>'), 'mention après le bloc de signatures')
  assert.ok(xml.includes('w:keepNext'))
})

console.log(`\n${n} tests réussis`)
