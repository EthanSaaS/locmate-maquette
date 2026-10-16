import { TODAY, daysBetween } from '../data/seed'

const eur0 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
const eur2 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 })
const num = new Intl.NumberFormat('fr-FR')

export const eur = (n: number, cents = false) => (cents ? eur2 : eur0).format(n).replace(/\u202f/g, '\u00a0')
export const fmtNum = (n: number) => num.format(n).replace(/\u202f/g, '\u00a0')
export const pct = (n: number, digits = 1) =>
  `${n.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits })} %`

const months = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const monthsShort = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
const days = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']

export function fmtDate(iso: string, style: 'long' | 'short' | 'numeric' = 'short') {
  if (!iso) return '—'
  const [y, m, d] = iso.split('-').map(Number)
  if (style === 'numeric') return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`
  if (style === 'long') return `${d} ${months[m - 1]} ${y}`
  return `${d} ${monthsShort[m - 1]} ${y}`
}
export const fmtDayMonth = (iso: string) => {
  const [, m, d] = iso.split('-').map(Number)
  return `${d} ${monthsShort[m - 1]}`
}
export const monthLabel = (period: string, short = false) => {
  const [y, m] = period.split('-').map(Number)
  return `${(short ? monthsShort : months)[m - 1]} ${y}`
}
export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
export const todayLong = () => {
  const d = new Date(TODAY + 'T12:00:00Z')
  return `${capitalize(days[d.getUTCDay()])} ${fmtDate(TODAY, 'long')}`
}

export function relDays(iso: string) {
  const d = daysBetween(TODAY, iso)
  if (d === 0) return "aujourd'hui"
  if (d === 1) return 'demain'
  if (d === -1) return 'hier'
  if (d > 0) return d < 60 ? `dans ${d} j` : `dans ${Math.round(d / 30)} mois`
  return -d < 60 ? `il y a ${-d} j` : `il y a ${Math.round(-d / 30)} mois`
}

export const initials = (name: string) =>
  name
    .replace(/^(M\.|Mme|SCI|SAM|SARL)\s+/, '')
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase()
