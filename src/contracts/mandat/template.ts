/**
 * Mandat prérempli · RÉDACTION PROVISOIRE (reprise du prototype « Nouveau bien sous gestion »).
 *
 * Ce fichier est le seul endroit où vit le texte du mandat. Pour passer au modèle de l'agence,
 * remplacez les titres et les textes ci-dessous, sans toucher à l'écran qui l'affiche.
 *
 * Variables disponibles dans les textes (remplacées à l'affichage, en gras) :
 *   {{objet}}       « la gestion locative » ou « la recherche d’un locataire et la conclusion du bail »
 *   {{bien}}        type du bien, en minuscules (ex. « appartement »)
 *   {{adresse}}     adresse complète
 *   {{complement}}  « , lot 3B, étage 3, relevant du secteur libre » (vide si rien à ajouter)
 *   {{duree}}       « 3 an(s) »
 *   {{debut}}       date de début (jj/mm/aaaa)
 *   {{fin}}         date de fin (jj/mm/aaaa)
 *   {{honoraires}}  « 10 % »
 *   {{baseHonoraires}} base des honoraires selon le type de mandat (voir BASES)
 *   {{libelleHonoraires}} « Les honoraires de gestion » ou « Les honoraires de location »
 * Une variable vide s'affiche « à compléter ».
 */
export const MANDAT_TITRES = { gestion: 'MANDAT DE GESTION', location: 'MANDAT DE LOCATION' }

export const MANDAT_PARTIES = {
  intro: 'Entre les soussignés :',
  mandant: 'Dénommé « LE MANDANT » d’une part,',
  et: 'Et',
  /** Agence : nom, adresse, RCI et gérant viennent de Paramètres › Agence. */
  agence: 'L’Agence {{agence}} sis {{agenceAdresse}}, immatriculée au RCI sous le numéro {{agenceRci}}, représentée par son gérant en exercice {{agenceGerant}}.',
  mandataire: 'Dénommée « LE MANDATAIRE » d’autre part.',
}

export const BASES = {
  gestion: 'des sommes encaissées pour le compte du mandant',
  location: 'du loyer annuel hors charges',
}
export const OBJETS = {
  gestion: 'la gestion locative',
  location: 'la recherche d’un locataire et la conclusion du bail',
}
export const LIBELLES_HONORAIRES = { gestion: 'Les honoraires de gestion', location: 'Les honoraires de location' }

export const MANDAT_ARTICLES: { titre: string; texte: string }[] = [
  { titre: 'Article 1 · Objet', texte: 'Le mandant confie au mandataire {{objet}} du bien suivant : {{bien}}, situé {{adresse}}{{complement}}.' },
  { titre: 'Article 2 · Durée', texte: 'Le présent mandat est conclu pour une durée de {{duree}}, à compter du {{debut}} jusqu’au {{fin}}.' },
  { titre: 'Article 3 · Honoraires', texte: '{{libelleHonoraires}} sont fixés à {{honoraires}} {{baseHonoraires}}.' },
]

export const MANDAT_SIGNATURES = { titre: 'Signatures', mandant: 'Le mandant', mandataire: 'Le mandataire' }

/** Découpe un texte en morceaux : texte simple ou variable (affichée en gras, « à compléter » si vide). */
export function fill(texte: string, vars: Record<string, string>): { t: string; v?: boolean; empty?: boolean }[] {
  const out: { t: string; v?: boolean; empty?: boolean }[] = []
  const plain = new Set(['complement', 'libelleHonoraires', 'baseHonoraires', 'objet'])
  texte.split(/(\{\{\w+\}\})/).forEach((p) => {
    const m = p.match(/^\{\{(\w+)\}\}$/)
    if (!m) return p && out.push({ t: p })
    const val = vars[m[1]] ?? ''
    if (plain.has(m[1])) return val && out.push({ t: val })
    out.push(val ? { t: val, v: true } : { t: 'à compléter', empty: true })
  })
  return out
}
