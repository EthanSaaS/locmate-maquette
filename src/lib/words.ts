// Montant en toutes lettres (français), suffisant pour des loyers et dépôts.
const units = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize']
const tens = ['', 'dix', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt']

function below100(n: number): string {
  if (n <= 16) return units[n]
  if (n < 20) return 'dix-' + units[n - 10]
  const t = Math.floor(n / 10)
  let u = n % 10
  if (t === 7 || t === 9) u += 10
  let s = tens[t]
  if (u === 0) return t === 8 ? 'quatre-vingts' : s
  if ((u === 1 || u === 11) && t < 8) return s + ' et ' + (u === 1 ? 'un' : 'onze')
  return s + '-' + below100(u)
}
function below1000(n: number): string {
  const h = Math.floor(n / 100)
  const r = n % 100
  let s = ''
  if (h > 1) s = units[h] + ' cent' + (r === 0 ? 's' : '')
  else if (h === 1) s = 'cent'
  if (r) s += (s ? ' ' : '') + below100(r)
  return s || 'zéro'
}
export function toWords(n: number): string {
  n = Math.round(n)
  if (n === 0) return 'zéro'
  const th = Math.floor(n / 1000)
  const r = n % 1000
  let s = ''
  if (th > 1) s = below1000(th).replace(/cents$/, 'cent') + ' mille'
  else if (th === 1) s = 'mille'
  if (r) s += (s ? ' ' : '') + below1000(r)
  return s
}
export const euroWords = (n: number) => `${toWords(n)} euros`
