/** Nombres et montants en toutes lettres (orthographe traditionnelle : traits d'union sous cent, accord de « cent » et « vingt »). */
const UNITS = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf']
const TENS = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt']

/** 0–99. `final` : le nombre termine l'expression (« quatre-vingts » s'accorde seulement en fin de nombre). */
function below100(n: number, final: boolean): string {
  if (n < 20) return UNITS[n]
  const t = Math.floor(n / 10)
  let u = n % 10
  if (t === 7 || t === 9) u += 10
  const base = TENS[t]
  if (u === 0) return t === 8 && final ? 'quatre-vingts' : base
  if ((u === 1 || u === 11) && t < 8) return `${base} et ${UNITS[u]}`
  return `${base}-${UNITS[u]}`
}

function below1000(n: number, final: boolean): string {
  const h = Math.floor(n / 100)
  const r = n % 100
  if (h === 0) return below100(r, final)
  const head = h === 1 ? 'cent' : `${UNITS[h]} cent${r === 0 && final ? 's' : ''}`
  return r === 0 ? head : `${head} ${below100(r, final)}`
}

/** Entier positif en lettres (jusqu'au milliard). */
export function intWords(n: number): string {
  n = Math.floor(Math.abs(n))
  if (n === 0) return 'zéro'
  const parts: string[] = []
  const billions = Math.floor(n / 1e9)
  const millions = Math.floor((n % 1e9) / 1e6)
  const thousands = Math.floor((n % 1e6) / 1000)
  const rest = n % 1000
  if (billions) parts.push(`${below1000(billions, true)} milliard${billions > 1 ? 's' : ''}`)
  if (millions) parts.push(`${below1000(millions, true)} million${millions > 1 ? 's' : ''}`)
  if (thousands) parts.push(thousands === 1 ? 'mille' : `${below1000(thousands, false)} mille`)
  if (rest) parts.push(below1000(rest, true))
  return parts.join(' ')
}

/** Montant en euros : « quarante-deux mille euros », « un euro et cinquante centimes ». Toujours arrondi au centime. */
export function amountWords(x: number): string {
  const cents = Math.round(Math.abs(x) * 100)
  const e = Math.floor(cents / 100)
  const c = cents % 100
  // « de » devant euros après million(s) / milliard(s) employés seuls
  const ew = intWords(e)
  const de = /(million|milliard)s?$/.test(ew) ? 'd’' : ''
  const euros = `${ew} ${de}euro${e > 1 ? 's' : ''}`
  return c ? `${euros} et ${intWords(c)} centime${c > 1 ? 's' : ''}` : euros
}

/** Nombre décimal en lettres (taux, indices) : « deux virgule cinq ». */
export function decimalWords(x: number): string {
  const [i, d] = String(Math.round(x * 100) / 100).split('.')
  return d ? `${intWords(+i)} virgule ${d.startsWith('0') ? 'zéro ' : ''}${intWords(+d)}` : intWords(+i)
}

const NBSP = ' '
/** 42000 → « 42 000 » ; 1234.5 → « 1 234,50 ». */
export function fmtAmount(x: number): string {
  const cents = Math.round(x * 100)
  const int = Math.floor(Math.abs(cents) / 100)
  const dec = Math.abs(cents) % 100
  const s = String(int).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP)
  return dec ? `${s},${String(dec).padStart(2, '0')}` : s
}
/** 0.75 → « 0,75 » ; 3 → « 3 ». */
export const fmtNum = (x: number) => String(Math.round(x * 100) / 100).replace('.', ',')

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
export const monthName = (m: number) => MONTHS[m]
/** 2026-11-01 → « 01/11/2026 ». */
export const fmtShortDate = (iso: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '')
/** 2026-11-01 → « 1er novembre 2026 ». */
export function fmtLongDate(iso: string) {
  if (!iso) return ''
  const d = +iso.slice(8, 10)
  return `${d === 1 ? '1er' : d} ${MONTHS[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`
}
export const ordinal = (n: number) => (n === 1 ? '1er' : `${n}e`)
export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
