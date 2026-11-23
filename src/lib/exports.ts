/**
 * Exports comptables au format des logiciels du cabinet, tous produits depuis le même moteur d'écritures.
 * Gabarits d'import à valider avec chaque éditeur (colonnes et séparateurs les plus courants).
 */
import type { BankLine, BankStatement, SupplierInvoice } from '../data/accounting'
import { MATCH_LABEL } from '../data/accounting'
import type { Entry } from './ledger'

export type Software = 'fec' | 'acd' | 'quadra' | 'sage' | 'pennylane' | 'dext' | 'excel'
export const SOFTWARE: Record<Software, { label: string; detail: string; ext: string }> = {
  fec: { label: 'FEC', detail: 'Fichier des écritures comptables (structure standard, lu par la plupart des logiciels)', ext: 'txt' },
  acd: { label: 'ACD · ComptaExpert', detail: 'Import des écritures ACD (CSV point-virgule)', ext: 'csv' },
  quadra: { label: 'Quadra · Cegid', detail: 'Format ASCII Quadratus, largeur fixe', ext: 'txt' },
  sage: { label: 'Sage 100', detail: 'Import des écritures Sage (CSV)', ext: 'csv' },
  pennylane: { label: 'Pennylane', detail: 'Import d’écritures Pennylane (CSV)', ext: 'csv' },
  dext: { label: 'Dext', detail: 'Index des pièces justificatives et envoi des PDF', ext: 'csv' },
  excel: { label: 'Excel', detail: 'Écritures lisibles dans un tableur', ext: 'csv' },
}

const ymd = (d: string) => d.replace(/-/g, '')
const dmy = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`
const n2 = (n: number) => n.toFixed(2).replace('.', ',')
const aux = (acc: string) => (/^(411|401|467)/.test(acc) && acc.length > 3 ? { gen: acc.slice(0, 3) + '000', aux: acc } : { gen: acc, aux: '' })
const clean = (s: string) => s.replace(/[;\t\r\n]/g, ' ')

export function entriesFile(sw: Exclude<Software, 'dext'>, entries: Entry[], journals: Record<string, string>) {
  const rows = [...entries].sort((a, b) => a.date.localeCompare(b.date) || a.j.localeCompare(b.j))
  switch (sw) {
    case 'fec':
      return [
        'JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise',
        ...rows.map((e) => {
          const a = aux(e.account)
          return [e.j, journals[e.j], e.eventId, ymd(e.date), a.gen, a.aux ? '' : clean(e.accountName), a.aux, a.aux ? clean(e.accountName) : '', clean(e.piece), ymd(e.date), clean(e.label), n2(e.debit), n2(e.credit), '', '', ymd(e.date), '', ''].join('\t')
        }),
      ].join('\r\n')
    case 'acd':
      return ['Journal;Date;Compte;Auxiliaire;Libellé;Pièce;Débit;Crédit', ...rows.map((e) => [e.j, dmy(e.date), aux(e.account).gen, aux(e.account).aux, clean(e.label), clean(e.piece), n2(e.debit), n2(e.credit)].join(';'))].join('\r\n')
    case 'quadra':
      return rows
        .map((e) => {
          const amount = Math.round((e.debit || e.credit) * 100)
          return ['M', e.account.padEnd(8).slice(0, 8), e.j.padEnd(2).slice(0, 2), '000', `${e.date.slice(8, 10)}${e.date.slice(5, 7)}${e.date.slice(2, 4)}`, ' ', clean(e.label).padEnd(20).slice(0, 20), e.debit ? 'D' : 'C', '+', String(amount).padStart(12, '0'), ''.padEnd(24), clean(e.piece).padEnd(8).slice(0, 8)].join('')
        })
        .join('\r\n')
    case 'sage':
      return ['Code journal;Date;N° pièce;N° compte général;N° compte tiers;Libellé;Débit;Crédit', ...rows.map((e) => [e.j, dmy(e.date), clean(e.piece), aux(e.account).gen, aux(e.account).aux, clean(e.label), n2(e.debit), n2(e.credit)].join(';'))].join('\r\n')
    case 'pennylane':
    case 'excel':
      return '﻿' + ['Date;Journal;Compte;Libellé du compte;Libellé;Pièce;Débit;Crédit;Identifiant opération', ...rows.map((e) => [dmy(e.date), journals[e.j], e.account, clean(e.accountName), clean(e.label), clean(e.piece), n2(e.debit), n2(e.credit), e.eventId].join(';'))].join('\r\n')
  }
}

export function invoicesIndex(invoices: SupplierInvoice[], place: (lotId?: string) => string) {
  return '﻿' + ['Date;Fournisseur;Numéro;Montant HT;TVA;Montant TTC;Catégorie;Bien;Supportée par;Statut;Fichier', ...invoices.map((i) => [dmy(i.date), clean(i.supplier), clean(i.number), n2(i.ht), n2(i.vat), n2(i.ttc), i.category, clean(place(i.lotId)), i.payer, i.status, i.file ?? 'MANQUANT'].join(';'))].join('\r\n')
}

export function statementFile(st: BankStatement, lines: BankLine[]) {
  return '﻿' + [`Relevé;${st.file};du ${dmy(st.periodStart)} au ${dmy(st.periodEnd)};solde initial ${n2(st.opening)};solde final ${n2(st.closing)}`, 'Date;Libellé;Montant;Statut;Affectation', ...lines.filter((l) => l.statementId === st.id).map((l) => [dmy(l.date), clean(l.label), n2(l.amount), l.status, l.match ? MATCH_LABEL[l.match.kind] : ''].join(';'))].join('\r\n')
}

export function balanceFile(entries: Entry[]) {
  // Deux comptabilités séparées : un même numéro (512, 467) n'est jamais additionné entre gestion et agence
  const map = new Map<string, { name: string; d: number; c: number }>()
  entries.forEach((e) => {
    const k = `${e.book};${e.account}`
    const x = map.get(k) ?? { name: e.accountName, d: 0, c: 0 }
    x.d += e.debit
    x.c += e.credit
    map.set(k, x)
  })
  return '﻿' + ['Comptabilité;Compte;Libellé;Total débit;Total crédit;Solde', ...[...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, clean(v.name), n2(v.d), n2(v.c), n2(v.d - v.c)].join(';'))].join('\r\n')
}

export function ledgerFile(entries: Entry[]) {
  return '﻿' + ['Comptabilité;Compte;Libellé du compte;Date;Journal;Pièce;Libellé;Débit;Crédit', ...[...entries].sort((a, b) => a.book.localeCompare(b.book) || a.account.localeCompare(b.account) || a.date.localeCompare(b.date)).map((e) => [e.book, e.account, clean(e.accountName), dmy(e.date), e.j, clean(e.piece), clean(e.label), n2(e.debit), n2(e.credit)].join(';'))].join('\r\n')
}

/** Grand livre détaillé par lot : chaque écriture rattachée à son lot et à son bail (lecture des comptables). */
export function ledgerByLotFile(entries: Entry[], lotLabel: (id?: string) => string, ownerName: (id?: string) => string) {
  const rows = [...entries].filter((e) => e.lotId).sort((a, b) => lotLabel(a.lotId).localeCompare(lotLabel(b.lotId)) || a.date.localeCompare(b.date) || a.account.localeCompare(b.account))
  return '﻿' + ['Lot;Bail;Propriétaire;Date;Journal;Pièce;Compte;Libellé du compte;Libellé;Débit;Crédit', ...rows.map((e) => [clean(lotLabel(e.lotId)), e.leaseId ?? '', clean(ownerName(e.ownerId)), dmy(e.date), e.j, clean(e.piece), e.account, clean(e.accountName), clean(e.label), n2(e.debit), n2(e.credit)].join(';'))].join('\r\n')
}

export function download(name: string, content: string) {
  try {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }))
    a.download = name
    a.click()
  } catch {
    /* environnement sans téléchargement */
  }
}
