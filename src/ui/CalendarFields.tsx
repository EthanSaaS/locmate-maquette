/**
 * Les quatre dates du calendrier du mois de l'agence, même formulaire à l'installation et dans les paramètres.
 * L'envoi des avis et les reversements sont des fenêtres (du … au …) : rien ne se fait à la même date pour tous,
 * les loyers arrivent petit à petit et chaque propriétaire est reversé quand ses loyers sont là.
 */
import { fullCalendar, type MonthCalendar } from '../data/calendar'
import { Field, Select } from './kit'

const DAYS = Array.from({ length: 28 }, (_, i) => i + 1)
const day = (n: number) => (n === 1 ? '1er' : String(n))

export function CalendarFields({ value: saved, onChange, disabled }: { value: MonthCalendar; onChange: (patch: Partial<MonthCalendar>) => void; disabled?: boolean }) {
  const value = fullCalendar(saved)
  const windowOf = (from: 'avisDay' | 'reversementFrom', to: 'avisTo' | 'reversementDay') => (
    <div className="flex gap-3">
      <div className="min-w-0 flex-1">
      <Select value={value[from]} disabled={disabled} aria-label="Du" onChange={(e) => onChange({ [from]: +e.target.value, ...(+e.target.value > value[to] ? { [to]: +e.target.value } : {}) })}>
        {DAYS.map((n) => (
          <option key={n} value={n}>
            Du {day(n)}
          </option>
        ))}
      </Select>
      </div>
      <div className="min-w-0 flex-1">
      <Select value={value[to]} disabled={disabled} aria-label="Au" onChange={(e) => onChange({ [to]: +e.target.value })}>
        {DAYS.filter((n) => n >= value[from]).map((n) => (
          <option key={n} value={n}>
            au {n}
          </option>
        ))}
      </Select>
      </div>
    </div>
  )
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
        {windowOf('avisDay', 'avisTo')}
      </Field>
      <Field label="Relevés de gestion" hint="Créés au fil des loyers reçus">
        <Select value={value.releveDay} disabled={disabled} aria-label="Relevés à partir du" onChange={(e) => onChange({ releveDay: +e.target.value })}>
          {DAYS.map((n) => (
            <option key={n} value={n}>
              À partir du {day(n)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Reversements aux propriétaires" hint="Un par un, dès que ses loyers sont reçus">
        {windowOf('reversementFrom', 'reversementDay')}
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
