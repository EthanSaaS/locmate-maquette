/**
 * Rythme des relevés bancaires : l'agence importe chaque jour, chaque semaine ou chaque mois.
 * La période couverte par les relevés importés sert à prévoir le prochain import et à ne jamais
 * conclure à un impayé tant que le relevé couvrant la date n'a pas été importé.
 */
import type { BankStatement } from '../data/accounting'
import { PERIOD, TODAY, addDays } from '../data/seed'

export type StatementFrequency = 'quotidien' | 'hebdomadaire' | 'mensuel'
export const FREQUENCY_LABEL: Record<StatementFrequency, string> = { quotidien: 'Chaque jour', hebdomadaire: 'Chaque semaine', mensuel: 'Chaque mois' }
const STEP: Record<StatementFrequency, number> = { quotidien: 1, hebdomadaire: 7, mensuel: 31 }

export function statementCoverage(statements: BankStatement[], frequency: StatementFrequency, today = TODAY, period = PERIOD) {
  const mandant = statements.filter((s) => s.accountId === 'ba-mandant').sort((a, b) => a.periodEnd.localeCompare(b.periodEnd))
  const last = mandant[mandant.length - 1]
  const coveredUntil = last?.periodEnd ?? null
  const ofMonth = mandant.filter((s) => s.periodEnd.startsWith(period) || s.periodStart.startsWith(period))
  const nextExpected = coveredUntil ? addDays(coveredUntil, STEP[frequency]) : today
  return { coveredUntil, ofMonth, nextExpected, late: nextExpected < today }
}
