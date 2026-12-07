import type { CartaDish } from './carta-api'
import { MAX_SPECIALS } from './dish-form'
import { BUTTON, CARD, CARD_TITLE, CHECK, FIELD, INPUT, NOTE_TEXT } from './ui'

/** Hoy en la barra: the plato del día and the specials of the public menu. */
export function TodayPanel({
  dishes,
  platoId,
  specials,
  note,
  onPlato,
  onToggleSpecial,
  onSave,
}: {
  dishes: CartaDish[]
  platoId: string | null
  specials: string[]
  note: string | null
  onPlato: (id: string | null) => void
  onToggleSpecial: (id: string) => void
  onSave: () => void
}) {
  return (
    <section className={CARD} aria-labelledby="daily-title">
      <h2 id="daily-title" className={CARD_TITLE}>
        Hoy en la barra
      </h2>
      <label className={FIELD}>
        Plato del día
        <select
          className={INPUT}
          value={platoId ?? ''}
          onChange={(event) => onPlato(event.target.value === '' ? null : event.target.value)}
        >
          <option value="">Ninguno</option>
          {dishes.map((dish) => (
            <option key={dish.id} value={dish.id}>
              {dish.name}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="flex flex-col gap-1">
        <legend className={FIELD}>Temporada y de la casa (hasta {MAX_SPECIALS})</legend>
        {dishes.map((dish) => (
          <label key={dish.id} className={CHECK}>
            <input
              type="checkbox"
              className="size-5 accent-olive"
              checked={specials.includes(dish.id)}
              onChange={() => onToggleSpecial(dish.id)}
            />
            {dish.name}
          </label>
        ))}
      </fieldset>
      <button type="button" className={`${BUTTON} self-start`} onClick={onSave}>
        Guardar Hoy en la barra
      </button>
      {note !== null && (
        <p role="status" className={NOTE_TEXT}>
          {note}
        </p>
      )}
    </section>
  )
}
