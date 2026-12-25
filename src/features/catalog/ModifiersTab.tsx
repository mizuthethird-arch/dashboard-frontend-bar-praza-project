import { useEffect, useState, type KeyboardEvent } from 'react'
import type { CartaDish } from './carta-api'
import {
  emptyGroup,
  emptyOption,
  groupFormOf,
  groupProblem,
  groupSummary,
  MAX_OPTIONS,
  toGroupInput,
  type GroupForm,
  type OptionRow,
} from './group-form'
import { GripIcon, PlusIcon } from './icons'
import { OptionAllergens } from './OptionAllergens'
import { loadGroups, removeGroup, saveGroup, type SharedGroup } from './modifiers-api'
import {
  BUTTON,
  BUTTON_PRIMARY,
  BUTTON_SMALL,
  CARD,
  CARD_TITLE,
  ERROR_TEXT,
  FIELD,
  INPUT,
  NOTE_TEXT,
} from './ui'

const LOAD_FAILED = 'No se pudieron cargar los grupos de modificadores.'
const SAVE_FAILED = 'No se pudo guardar el grupo. Inténtalo de nuevo.'
const REMOVE_FAILED = 'No se pudo borrar el grupo. Inténtalo de nuevo.'

const dishCount = (count: number) => `${count} ${count === 1 ? 'plato' : 'platos'}`

function groupLine(group: SharedGroup): string {
  const options = group.modifiers.length
  const names = group.products.map((product) => product.name)
  const where = names.length > 3 ? dishCount(names.length) : names.join(', ')
  return `${groupSummary(group)} · ${options} ${options === 1 ? 'opción' : 'opciones'} · en ${where}`
}

/** The options of a group: drag one, or press Alt with the arrows on its handle, to change its place. */
function Options({
  options,
  onChange,
}: {
  options: OptionRow[]
  onChange: (options: OptionRow[]) => void
}) {
  const [dragged, setDragged] = useState<number | null>(null)

  const move = (from: number, to: number) => {
    if (to < 0 || to >= options.length) return
    const next = [...options]
    next.splice(to, 0, ...next.splice(from, 1))
    onChange(next)
  }
  const onHandleKey = (event: KeyboardEvent, index: number) => {
    if (!event.altKey) return
    if (event.key === 'ArrowUp') move(index, index - 1)
    if (event.key === 'ArrowDown') move(index, index + 1)
  }
  const set = (index: number, change: Partial<OptionRow>) =>
    onChange(options.map((row, i) => (i === index ? { ...row, ...change } : row)))

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className={CARD_TITLE}>Opciones</h3>
        <button
          type="button"
          className={BUTTON_SMALL}
          disabled={options.length >= MAX_OPTIONS}
          onClick={() => onChange([...options, emptyOption()])}
        >
          <PlusIcon />
          Añadir opción
        </button>
      </div>
      <ul className="flex flex-col gap-2">
        {options.map((row, index) => (
          <li
            key={index}
            draggable
            onDragStart={() => setDragged(index)}
            onDragOver={(event) => event.preventDefault()}
            onDrop={() => {
              if (dragged !== null) move(dragged, index)
              setDragged(null)
            }}
            onDragEnd={() => setDragged(null)}
            className="flex flex-wrap items-center gap-2"
          >
            <span
              role="button"
              tabIndex={0}
              aria-label={`Arrastrar para reordenar la opción ${index + 1}`}
              onKeyDown={(event) => onHandleKey(event, index)}
              className="cursor-grab text-ink-muted"
            >
              <GripIcon />
            </span>
            <input
              className={`${INPUT} min-w-32 flex-1`}
              aria-label={`Opción ${index + 1}`}
              maxLength={40}
              value={row.name}
              onChange={(event) => set(index, { name: event.target.value })}
            />
            <input
              className={`${INPUT} !w-28`}
              aria-label={`Suplemento ${index + 1}`}
              inputMode="decimal"
              placeholder="0,00"
              value={row.price}
              onChange={(event) => set(index, { price: event.target.value })}
            />
            <button
              type="button"
              className={BUTTON_SMALL}
              aria-label={`Quitar la opción ${index + 1}`}
              onClick={() => onChange(options.filter((_, i) => i !== index))}
            >
              Quitar
            </button>
            <OptionAllergens
              option={index + 1}
              allergens={row.allergens}
              onChange={(allergens) => set(index, { allergens })}
            />
          </li>
        ))}
      </ul>
      <p className={NOTE_TEXT}>
        Suplemento en euros. Arrastra o usa Alt+↑/↓ para cambiar el orden.
      </p>
    </div>
  )
}

/** The groups of modifiers of the bar: the list and the form of the one being edited. */
export function ModifiersTab({ dishes }: { dishes: CartaDish[] }) {
  const [groups, setGroups] = useState<SharedGroup[] | null>(null)
  const [form, setForm] = useState<GroupForm | null>(null)
  const [asking, setAsking] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const reload = () => loadGroups().then(setGroups, () => setProblem(LOAD_FAILED))

  useEffect(() => {
    loadGroups().then(setGroups, () => setProblem(LOAD_FAILED))
  }, [])

  const open = (next: GroupForm) => {
    setForm(next)
    setAsking(false)
    setProblem(null)
    setDone(null)
  }
  const set = (change: Partial<GroupForm>) => {
    setDone(null)
    setForm((current) => current && { ...current, ...change })
  }

  const run = async (action: () => Promise<void>, success: string, failure: string) => {
    setBusy(true)
    setProblem(null)
    setDone(null)
    try {
      await action()
      setForm(null)
      setDone(success)
      await reload()
    } catch {
      setProblem(failure)
    } finally {
      setBusy(false)
    }
  }

  const save = (current: GroupForm) => {
    const found = groupProblem(current)
    setProblem(found)
    if (found !== null) return
    void run(
      () => saveGroup(toGroupInput(current), current.productId),
      'Grupo guardado.',
      SAVE_FAILED,
    )
  }

  const editing = groups?.find((group) => group.id === form?.id)

  return (
    <section aria-labelledby="modifiers-title" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="modifiers-title" className={CARD_TITLE}>
          Modificadores
        </h2>
        <button type="button" className={BUTTON_PRIMARY} onClick={() => open(emptyGroup())}>
          <PlusIcon />
          Nuevo grupo
        </button>
      </div>
      {problem !== null && (
        <p role="alert" className={ERROR_TEXT}>
          {problem}
        </p>
      )}
      {done !== null && (
        <p role="status" className={NOTE_TEXT}>
          {done}
        </p>
      )}
      {groups === null && problem === null && <p className={NOTE_TEXT}>Cargando los grupos…</p>}
      {groups?.length === 0 && <p className={NOTE_TEXT}>Aún no hay grupos de modificadores.</p>}
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <ul className="flex flex-col gap-3">
          {groups?.map((group) => (
            <li key={group.id}>
              <button
                type="button"
                aria-pressed={group.id === form?.id}
                onClick={() => open(groupFormOf(group))}
                className="flex w-full flex-col gap-1 border-[length:var(--line-ui)] border-ink bg-paper-deep p-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink aria-pressed:outline-3 aria-pressed:-outline-offset-3 aria-pressed:outline-naranja"
              >
                <span className="[font:var(--text-price)]">{group.name}</span>
                <span className={NOTE_TEXT}>{groupLine(group)}</span>
              </button>
            </li>
          ))}
        </ul>
        {form !== null && (
          <section className={CARD} aria-labelledby="group-title">
            <h3 id="group-title" className={CARD_TITLE}>
              {form.id === undefined ? 'Nuevo grupo' : 'Editar grupo'}
            </h3>
            <label className={FIELD}>
              Nombre del grupo
              <input
                className={INPUT}
                maxLength={40}
                value={form.name}
                onChange={(event) => set({ name: event.target.value })}
              />
            </label>
            {form.id === undefined && (
              <label className={FIELD}>
                Plato
                <select
                  className={INPUT}
                  value={form.productId}
                  onChange={(event) => set({ productId: event.target.value })}
                >
                  <option value="">Elige un plato</option>
                  {dishes.map((dish) => (
                    <option key={dish.id} value={dish.id}>
                      {dish.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="grid grid-cols-2 gap-3">
              <label className={FIELD}>
                Mínimo a elegir
                <input
                  className={INPUT}
                  inputMode="numeric"
                  value={form.min}
                  onChange={(event) => set({ min: event.target.value })}
                />
              </label>
              <label className={FIELD}>
                Máximo a elegir
                <input
                  className={INPUT}
                  inputMode="numeric"
                  value={form.max}
                  onChange={(event) => set({ max: event.target.value })}
                />
              </label>
            </div>
            <Options options={form.options} onChange={(options) => set({ options })} />
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                className={BUTTON_PRIMARY}
                disabled={busy}
                onClick={() => save(form)}
              >
                Guardar grupo
              </button>
              {editing && !asking && (
                <button type="button" className={BUTTON} onClick={() => setAsking(true)}>
                  Borrar grupo
                </button>
              )}
            </div>
            {editing && asking && (
              <div className="flex flex-wrap items-center gap-3">
                <p>{`Se quitará de ${dishCount(editing.products.length)}.`}</p>
                <button
                  type="button"
                  className={BUTTON_SMALL}
                  disabled={busy}
                  onClick={() =>
                    void run(() => removeGroup(editing), 'Grupo borrado.', REMOVE_FAILED)
                  }
                >
                  Sí, borrar
                </button>
                <button type="button" className={BUTTON_SMALL} onClick={() => setAsking(false)}>
                  Cancelar
                </button>
              </div>
            )}
          </section>
        )}
      </div>
    </section>
  )
}
