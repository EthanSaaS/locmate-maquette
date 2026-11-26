/**
 * Les quatre dates du calendrier du mois de l'agence, même formulaire à l'installation et dans les paramètres.
 */
import type { MonthCalendar } from '../data/calendar'
import { Field, Select } from './kit'

const DAYS = Array.from({ length: 28 }, (_, i) => i + 1)
const day = (n: number) => (n === 1 ? '1er' : String(n))

export function CalendarFields({ value, onChange, disabled }: { value: MonthCalendar; onChange: (patch: Partial<MonthCalendar>) => void; disabled?: boolean }) {
  const closing = (k: 'tiersDay' | 'bankDay') => (
    <Select value={value[k]} disabled={disabled} onChange={(e) => onChange({ [k]: +e.target.value })}>
      <option value={0}>Le dernier jour du mois</option>
      {[1, 2, 3, 4, 5, 6, 7, 8, 10].map((n) => (
        <option key={n} value={n}>
          Le {day(n)} du mois suivant
        </option>
      ))}
    </Select>
  )
  return (
    <div className="grid gap-5 md:grid-cols-2" data-testid="calendar-fields">
      <Field label="Envoi des avis d’échéance" hint="Pour le mois suivant">
        <Select value={value.avisDay} disabled={disabled} onChange={(e) => onChange({ avisDay: +e.target.value })}>
          {DAYS.map((n) => (
            <option key={n} value={n}>
              Le {day(n)} du mois
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Reversements aux propriétaires" hint="Après les encaissements du mois">
        <Select value={value.reversementDay} disabled={disabled} onChange={(e) => onChange({ reversementDay: +e.target.value })}>
          {DAYS.map((n) => (
            <option key={n} value={n}>
              Le {day(n)} du mois
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Rapprochement du mois" hint="Loyers reçus, reversements, alertes">
        {closing('tiersDay')}
      </Field>
      <Field label="Rapprochement bancaire" hint="Une fois le relevé du mois reçu">
        {closing('bankDay')}
      </Field>
    </div>
  )
}
