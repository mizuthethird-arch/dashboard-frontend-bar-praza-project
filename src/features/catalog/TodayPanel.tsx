import type { CartaDish, DailyKind, DailyPick } from './carta-api'
import { MAX_PER_KIND } from './dish-form'
import { BUTTON, CARD, CARD_TITLE, CHECK, FIELD, INPUT, NOTE_TEXT } from './ui'

const NOTE_LENGTH = 120

const kindPicks = (picks: DailyPick[], kind: DailyKind) =>
  picks.filter((pick) => pick.kind === kind)

/** One list of dishes of a kind: a checkbox per dish and the note of each dish that is picked. */
function KindList({
  title,
  kind,
  dishes,
  picks,
  onToggle,
  onNote,
}: {
  title: string
  kind: DailyKind
  dishes: CartaDish[]
  picks: DailyPick[]
  onToggle: (kind: DailyKind, id: string) => void
  onNote: (kind: DailyKind, id: string, note: string) => void
}) {
  const picked = kindPicks(picks, kind)
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className={FIELD}>
        {title} (hasta {MAX_PER_KIND})
      </legend>
      {dishes.map((dish) => {
        const pick = picked.find((item) => item.product_id === dish.id)
        return (
          <div key={dish.id} className="flex flex-wrap items-center gap-3">
            <label className={CHECK}>
              <input
                type="checkbox"
                className="size-5 accent-olive"
                checked={pick !== undefined}
                disabled={pick === undefined && picked.length >= MAX_PER_KIND}
                onChange={() => onToggle(kind, dish.id)}
              />
              {dish.name}
            </label>
            {pick && (
              <input
                className={`${INPUT} min-w-48 flex-1`}
                aria-label={`Nota de ${dish.name} en ${title.toLowerCase()}`}
                placeholder="Nota (opcional)"
                maxLength={NOTE_LENGTH}
                value={pick.note}
                onChange={(event) => onNote(kind, dish.id, event.target.value)}
              />
            )}
          </div>
        )
      })}
    </fieldset>
  )
}

/** Hoy en la barra: the plato del día, the temporada and de la casa dishes of one business day. */
export function TodayPanel({
  dishes,
  date,
  picks,
  note,
  onDate,
  onPlato,
  onToggle,
  onNote,
  onSave,
}: {
  dishes: CartaDish[]
  date: string
  picks: DailyPick[]
  note: string | null
  onDate: (date: string) => void
  onPlato: (id: string | null) => void
  onToggle: (kind: DailyKind, id: string) => void
  onNote: (kind: DailyKind, id: string, note: string) => void
  onSave: () => void
}) {
  const plato = kindPicks(picks, 'plato_del_dia')[0]
  return (
    <section className={CARD} aria-labelledby="daily-title">
      <h2 id="daily-title" className={CARD_TITLE}>
        Hoy en la barra
      </h2>
      <label className={FIELD}>
        Día
        <input
          type="date"
          className={`${INPUT} max-w-56`}
          value={date}
          onChange={(event) => onDate(event.target.value)}
        />
        <span className={NOTE_TEXT}>Vacío es el día de hoy. El día termina a las 06:00.</span>
      </label>
      <label className={FIELD}>
        Plato del día
        <select
          className={INPUT}
          value={plato?.product_id ?? ''}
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
      {plato && (
        <label className={FIELD}>
          Nota del plato del día
          <input
            className={INPUT}
            placeholder="Nota (opcional)"
            maxLength={NOTE_LENGTH}
            value={plato.note}
            onChange={(event) => onNote('plato_del_dia', plato.product_id, event.target.value)}
          />
        </label>
      )}
      <KindList
        title="Temporada"
        kind="temporada"
        dishes={dishes}
        picks={picks}
        onToggle={onToggle}
        onNote={onNote}
      />
      <KindList
        title="De la casa"
        kind="de_la_casa"
        dishes={dishes}
        picks={picks}
        onToggle={onToggle}
        onNote={onNote}
      />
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
