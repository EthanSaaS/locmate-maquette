/**
 * Parties d'un bien (propriétaires, bailleurs) : une seule source, la fiche propriétaire de LocMate (Owner.identity).
 * « Nouveau bien sous gestion », la fiche du bien et le « Parcours locatif » (engagement, bail) lisent et écrivent ici :
 * une information saisie ou modifiée dans un parcours apparaît à l'identique dans l'autre, sans nouvelle saisie.
 * Les quotes-parts sont celles du bien (Lot.sheet.coOwners).
 */
import type { Lot, Owner } from '../data/types'
import { useStore } from '../store/store'
import { newOwner, newRep, ownerName, type OnbOwner, type Rep } from './onboarding'

// Compléments fictifs des propriétaires de démonstration (stables d'un chargement à l'autre)
const BIRTH = ['1961-03-14', '1968-11-02', '1972-06-25', '1958-09-30', '1979-01-17', '1965-04-08', '1983-12-11', '1970-07-21']
const PLACES = ['Monaco', 'Nice', 'Gênes', 'Turin', 'Menton', 'Milan', 'Lyon', 'Paris']
const REP_FIRST = ['Thomas', 'Claire', 'Luca', 'Sophie', 'Marco', 'Anne']
const QUALITES = ['Gérant', 'Administrateur délégué', 'Président']
const seedOf = (id: string) => [...id].reduce((a, c) => a + c.charCodeAt(0), 0)

const known = (v?: string) => (v && !/à compléter|^—$/i.test(v) ? v : '')
function splitAddress(adr: string) {
  const a = adr.match(/^(\d+\s?\w?)\s+(.+?),\s*(\d{5})\s+(.+)$/)
  return a ? { adrNum: a[1], adrVoie: a[2], adrCp: a[3], adrVille: a[4] } : { adrNum: '', adrVoie: adr, adrCp: '98000', adrVille: 'Monaco' }
}

/** Identité complète d'un propriétaire : celle enregistrée, sinon reconstituée depuis sa fiche et complétée (démo). */
export function identityOf(o: Owner): OnbOwner {
  if (o.identity) return { ...newOwner(), ...o.identity, rep: o.identity.rep ?? (o.identity.type === 'societe' ? newRep() : undefined), existingId: o.id }
  const k = seedOf(o.id)
  const nat = known(o.nationality).toLowerCase() || 'monégasque'
  const base: OnbOwner = { ...newOwner(), existingId: o.id, type: o.kind, email: known(o.email), tel: known(o.phone), iban: known(o.iban), nat }
  if (o.kind === 'societe') {
    const [first, ...last] = (o.representative ?? '').split(' ')
    const rep: Rep = { civ: k % 2 ? 'Madame' : 'Monsieur', prenom: o.representative ? first : REP_FIRST[k % REP_FIRST.length], nom: o.representative ? last.join(' ') : 'Rinaldi', ne: BIRTH[(k + 3) % BIRTH.length], lieu: PLACES[(k + 2) % PLACES.length], nat: 'monégasque', qualite: QUALITES[k % QUALITES.length] }
    return { ...base, denom: o.name, forme: o.form ?? '', rci: `${10 + (k % 15)} S ${String(1000 + ((k * 37) % 9000)).padStart(5, '0')}`, siege: known(o.address), repNom: `${rep.prenom} ${rep.nom}`.trim(), repQualite: rep.qualite, rep }
  }
  const parts = o.name.replace(/^(M\.|Mme|Monsieur|Madame)\s+/, '').split(' ')
  return {
    ...base,
    ...splitAddress(known(o.address)),
    civ: o.civility === 'Mme' ? 'Madame' : o.civility === 'M.' ? 'Monsieur' : '',
    prenom: o.firstName ?? parts.slice(0, -1).join(' '),
    nom: o.lastName ?? parts.slice(-1).join(' '),
    ne: BIRTH[k % BIRTH.length],
    lieu: PLACES[k % PLACES.length],
  }
}

export const repName = (r?: Rep) => (r ? `${r.civ === 'Madame' ? 'Mme ' : r.civ === 'Monsieur' ? 'M. ' : ''}${[r.prenom, r.nom].map((x) => x.trim()).filter(Boolean).join(' ')}`.trim() : '')
export const addressOf = (o: OnbOwner) => (o.type === 'societe' ? o.siege.trim() : [`${o.adrNum} ${o.adrVoie}`.trim(), [o.adrCp, o.adrVille].filter((x) => x.trim()).join(' ')].filter(Boolean).join(', '))
/** Nom affiché d'une partie (« M. Prénom Nom », ou la dénomination de la société). */
export const displayName = (o: OnbOwner) => (o.type === 'societe' ? o.denom.trim() : `${o.civ === 'Madame' ? 'Mme ' : o.civ === 'Monsieur' ? 'M. ' : ''}${[o.prenom, o.nom].map((x) => x.trim()).filter(Boolean).join(' ')}`.trim())

/** Enregistre l'identité sur la fiche propriétaire (et tient à jour les champs simples lus ailleurs dans LocMate). */
export function saveIdentity(ownerId: string, o: OnbOwner) {
  const { existingId: _e, part: _p, more: _m, ...id } = o
  const ident: OnbOwner = { ...newOwner(), ...id, repNom: repName(o.rep) || o.repNom, repQualite: o.rep?.qualite ?? o.repQualite }
  useStore.getState().updateOwner(ownerId, {
    identity: ident,
    kind: o.type,
    name: displayName(o) || ownerName(o),
    civility: o.type === 'personne' ? (o.civ === 'Madame' ? 'Mme' : o.civ === 'Monsieur' ? 'M.' : undefined) : undefined,
    firstName: o.type === 'personne' ? o.prenom : undefined,
    lastName: o.type === 'personne' ? o.nom : undefined,
    form: o.type === 'societe' ? ((['SCI', 'SAM', 'SARL'].includes(o.forme) ? o.forme : undefined) as Owner['form']) : undefined,
    representative: o.type === 'societe' ? repName(o.rep) || o.repNom : undefined,
    address: addressOf(o) || 'À compléter',
    nationality: o.type === 'personne' && o.nat ? o.nat.charAt(0).toUpperCase() + o.nat.slice(1) : '—',
    ...(o.email.trim() ? { email: o.email.trim() } : {}),
    ...(o.tel.trim() ? { phone: o.tel.trim() } : {}),
    ...(o.iban.trim() ? { iban: o.iban.trim() } : {}),
  })
}

export interface LotParty {
  ownerId?: string
  part: string
  identity: OnbOwner
}
/** Propriétaires (bailleurs) d'un bien, avec leurs quotes-parts : lus sur leurs fiches propriétaire. */
export function lotParties(lot: Lot, owners: Owner[]): LotParty[] {
  const co = lot.sheet?.coOwners ?? []
  if (co.length)
    return co.map((c) => {
      const o = c.ownerId ? owners.find((x) => x.id === c.ownerId) : undefined
      return { ownerId: o?.id, part: c.part, identity: o ? { ...identityOf(o), part: c.part } : { ...newOwner(), ...c } }
    })
  const o = owners.find((x) => x.id === lot.ownerId)
  return o ? [{ ownerId: o.id, part: '100', identity: { ...identityOf(o), part: '100' } }] : []
}
export const useLotParties = (lot?: Lot) => {
  const owners = useStore((s) => s.owners)
  return lot ? lotParties(lot, owners) : []
}
/** Modifie une partie du bien : son identité (fiche propriétaire) et, s'il y a lieu, sa quote-part sur le bien. */
export function saveLotParty(lot: Lot, index: number, o: OnbOwner) {
  const parties = lotParties(lot, useStore.getState().owners)
  const p = parties[index]
  if (p?.ownerId) saveIdentity(p.ownerId, o)
  const co = lot.sheet?.coOwners
  if (co?.length && co[index] && co[index].part !== o.part) useStore.getState().editProperty(lot.id, { sheet: { coOwners: co.map((c, i) => (i === index ? { ...c, part: o.part } : c)) } })
}

/** Lignes d'identité, dans le même ordre partout (engagement, mandat, fiche du bien, bail). */
export function partyRows(o: OnbOwner, fmtDate: (d: string) => string): [string, string][] {
  if (o.type === 'societe') {
    const r = o.rep
    return [
      ['Type', 'Société'],
      ['Dénomination', o.denom],
      ['Forme', o.forme],
      ['N° RCI', o.rci],
      ['Siège', o.siege],
      ['Représentée par', repName(r) || o.repNom],
      ['Type', 'Personne'],
      ['Civilité', r?.civ ?? ''],
      ['Nom', r?.nom ?? ''],
      ['Prénom', r?.prenom ?? ''],
      ['Né(e) le', r?.ne ? fmtDate(r.ne) : ''],
      ['Lieu de naissance', r?.lieu ?? ''],
      ['Nationalité', r?.nat ?? ''],
      ['Qualité', r?.qualite ?? o.repQualite],
    ]
  }
  return [
    ['Type', 'Personne'],
    ['Civilité', o.civ],
    ['Nom', o.nom],
    ['Prénom', o.prenom],
    ['Né(e) le', o.ne ? fmtDate(o.ne) : ''],
    ['Lieu de naissance', o.lieu],
    ['Nationalité', o.nat],
    ['Adresse', o.adrVoie.trim() ? addressOf(o) : ''],
  ]
}
