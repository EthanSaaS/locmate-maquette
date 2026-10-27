/**
 * Logos des documents : celui de l'agence (en haut à gauche de chaque PDF, et au-dessus du titre
 * des baux) et, si l'agence le fournit, celui de la Chambre Immobilière Monégasque (baux seulement).
 * Les logos ci-dessous sont fictifs : l'agence importe les siens dans Réglages.
 */
const svg = (s: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}`

/** Format imposé par LocMate pour les logos importés (à valider). */
export const LOGO_SPEC = {
  formats: ['PNG', 'SVG'],
  accept: 'image/png,image/svg+xml',
  maxKo: 1024,
  minWidth: 600,
  ratio: 'horizontal, entre 1:1 et 4:1',
  label: 'PNG ou SVG, fond transparent, 600 px de large minimum, format horizontal (1:1 à 4:1), 1 Mo maximum',
} as const

/** Logo fictif de l'agence de démonstration. */
export const DEMO_AGENCY_LOGO = svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 120"><g fill="none" stroke="#14264f" stroke-width="5"><path d="M20 100 V48 a30 30 0 0 1 60 0 V100"/><path d="M36 100 V54 a14 14 0 0 1 28 0 V100"/></g><path d="M14 104 H86" stroke="#b08a3e" stroke-width="5" stroke-linecap="round"/><text x="104" y="62" font-family="Georgia, serif" font-size="38" letter-spacing="3" fill="#14264f">MAISON</text><text x="104" y="102" font-family="Georgia, serif" font-size="38" letter-spacing="3" fill="#b08a3e">ALBANE</text></svg>`)

/** Emplacement du logo de la Chambre : l'agence importe le fichier officiel ; la maquette n'en reproduit aucun. */
export const CHAMBER_PLACEHOLDER = svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 120"><rect x="3" y="3" width="294" height="114" rx="14" fill="#f5f7fb" stroke="#9aa3b5" stroke-width="3" stroke-dasharray="10 8"/><text x="150" y="52" text-anchor="middle" font-family="Arial, sans-serif" font-size="19" font-weight="bold" fill="#4a5468">Logo de la Chambre</text><text x="150" y="80" text-anchor="middle" font-family="Arial, sans-serif" font-size="15" fill="#7a8090">importé par l’agence (démo)</text></svg>`)
