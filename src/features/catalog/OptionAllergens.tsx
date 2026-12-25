import { EU_ALLERGENS, type AllergenCode } from './allergens'
import type { OptionAllergen } from './modifier-groups'
import { CHECK, FIELD, INPUT, NOTE_TEXT } from './ui'

const NO = 'no'
const CONTAINS = 'contains'
const TRACES = 'traces'

function summaryOf(allergens: OptionAllergen[] | null): string {
  if (allergens === null) return 'sin indicar'
  if (allergens.length === 0) return 'ninguno'
  return EU_ALLERGENS.flatMap(({ code, label }) => {
    const found = allergens.find((allergen) => allergen.code === code)
    return found ? [found.may_contain ? `${label} (trazas)` : label] : []
  }).join(', ')
}

/** What an option contains. Null means that nobody has checked it, and the public carta says so. */
export function OptionAllergens({
  option,
  allergens,
  onChange,
}: {
  option: number
  allergens: OptionAllergen[] | null
  onChange: (allergens: OptionAllergen[] | null) => void
}) {
  const valueOf = (code: AllergenCode) => {
    const found = allergens?.find((allergen) => allergen.code === code)
    if (found === undefined) return NO
    return found.may_contain ? TRACES : CONTAINS
  }
  const set = (code: AllergenCode, value: string) => {
    const others = (allergens ?? []).filter((allergen) => allergen.code !== code)
    onChange(value === NO ? others : [...others, { code, may_contain: value === TRACES }])
  }

  return (
    <details className="w-full pl-7">
      <summary className={`${NOTE_TEXT} cursor-pointer`}>
        {`Alérgenos: ${summaryOf(allergens)}`}
      </summary>
      <label className={CHECK}>
        <input
          type="checkbox"
          aria-label={`Alérgenos revisados de la opción ${option}`}
          checked={allergens !== null}
          onChange={(event) => onChange(event.target.checked ? [] : null)}
        />
        Alérgenos revisados
      </label>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {EU_ALLERGENS.map(({ code, label }) => (
          <label key={code} className={FIELD}>
            {label}
            <select
              className={INPUT}
              aria-label={`${label} en la opción ${option}`}
              value={valueOf(code)}
              onChange={(event) => set(code, event.target.value)}
            >
              <option value={NO}>No</option>
              <option value={CONTAINS}>Contiene</option>
              <option value={TRACES}>Trazas</option>
            </select>
          </label>
        ))}
      </div>
    </details>
  )
}
