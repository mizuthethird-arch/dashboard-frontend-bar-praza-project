import { useEffect, useState } from 'react'
import { euro } from '../dashboard/format'
import { BundleTranslations } from './BundleTranslations'
import {
  bundleFormOf,
  bundleProblem,
  dayChoicesFor,
  daysText,
  emptyBundle,
  emptyCourse,
  MAX_COURSE_OPTIONS,
  MAX_COURSES,
  toBundleInput,
  type BundleForm,
  type CourseForm,
} from './bundle-form'
import { loadBundles, loadChoices, saveBundle, type Bundle, type Choice } from './bundles-api'
import { PlusIcon } from './icons'
import {
  BUTTON_PRIMARY,
  BUTTON_SMALL,
  CARD,
  CARD_TITLE,
  ERROR_TEXT,
  FIELD,
  INPUT,
  LINK,
  NOTE_TEXT,
  SWITCH,
} from './ui'
import { phoneCards } from '../dashboard/phone-cards'

const HEADINGS = ['Menú', 'Precio', 'Cuándo', 'Activo'] as const

const LOAD_FAILED = 'No se pudieron cargar los menús.'
const SAVE_FAILED = 'No se pudo guardar el menú. Inténtalo de nuevo.'
const CELL = 'border-b border-ink-muted p-3 text-left align-middle [font:var(--text-small)]'

const dateText = (date: string) => date.split('-').reverse().join('/')

/** The first and the last day of a menu in short. Empty when it has none. */
function datesText({ starts_on: from, ends_on: to }: Bundle): string {
  if (from && to) return ` · ${dateText(from)} – ${dateText(to)}`
  if (from) return ` · desde ${dateText(from)}`
  return to ? ` · hasta ${dateText(to)}` : ''
}

const whenText = (bundle: Bundle) =>
  `${daysText(bundle.days)} · ${bundle.starts_at}–${bundle.ends_at}${datesText(bundle)}`

/** The dishes on the menu, plus the saved ones that are no longer on it. */
function withSaved(choices: Choice[], bundles: Bundle[]): Choice[] {
  const known = new Map(choices.map((choice) => [choice.variantId, choice.label]))
  for (const option of bundles.flatMap((bundle) => bundle.courses).flatMap((c) => c.options)) {
    if (!known.has(option.variant_id))
      known.set(option.variant_id, `${option.name} (fuera de carta)`)
  }
  return [...known].map(([variantId, label]) => ({ variantId, label }))
}

/** One course of the menu: its name and the dishes to choose from. */
function Course({
  course,
  n,
  choices,
  onChange,
  onRemove,
}: {
  course: CourseForm
  n: number
  choices: Choice[]
  onChange: (course: CourseForm) => void
  onRemove: () => void
}) {
  const setOption = (index: number, change: Partial<CourseForm['options'][number]>) =>
    onChange({
      ...course,
      options: course.options.map((row, i) => (i === index ? { ...row, ...change } : row)),
    })

  return (
    <li className="flex flex-col gap-3 border-[length:var(--line-ui)] border-ink-muted p-3">
      <div className="flex items-center gap-2">
        <input
          className={INPUT}
          aria-label={`Nombre del plato ${n}`}
          placeholder="Primero"
          maxLength={40}
          value={course.name}
          onChange={(event) => onChange({ ...course, name: event.target.value })}
        />
        <button
          type="button"
          className={BUTTON_SMALL}
          aria-label={`Quitar el plato ${n}`}
          onClick={onRemove}
        >
          Quitar
        </button>
      </div>
      {course.options.map((row, index) => (
        <div key={index} className="flex items-center gap-2">
          <select
            className={INPUT}
            aria-label={`Opción ${index + 1} del plato ${n}`}
            value={row.variantId}
            onChange={(event) => setOption(index, { variantId: event.target.value })}
          >
            <option value="">Elige un plato</option>
            {choices.map((choice) => (
              <option key={choice.variantId} value={choice.variantId}>
                {choice.label}
              </option>
            ))}
          </select>
          <input
            className={`${INPUT} !w-28`}
            aria-label={`Suplemento ${index + 1} del plato ${n}`}
            inputMode="decimal"
            placeholder="0,00"
            value={row.price}
            onChange={(event) => setOption(index, { price: event.target.value })}
          />
          <button
            type="button"
            className={BUTTON_SMALL}
            aria-label={`Quitar la opción ${index + 1} del plato ${n}`}
            onClick={() =>
              onChange({ ...course, options: course.options.filter((_, i) => i !== index) })
            }
          >
            Quitar
          </button>
        </div>
      ))}
      <button
        type="button"
        className={`${BUTTON_SMALL} self-start`}
        aria-label={`Añadir opción al plato ${n}`}
        disabled={course.options.length >= MAX_COURSE_OPTIONS}
        onClick={() =>
          onChange({ ...course, options: [...course.options, { variantId: '', price: '' }] })
        }
      >
        <PlusIcon />
        Añadir opción
      </button>
    </li>
  )
}

/** The combos of the bar, such as the menú del día: the list and the form of the one being edited. */
export function BundlesTab() {
  const [bundles, setBundles] = useState<Bundle[] | null>(null)
  const [choices, setChoices] = useState<Choice[]>([])
  const [form, setForm] = useState<BundleForm | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    Promise.all([loadBundles(), loadChoices()]).then(
      ([loaded, dishes]) => {
        setBundles(loaded)
        setChoices(dishes)
      },
      () => setProblem(LOAD_FAILED),
    )
  }, [])

  const open = (next: BundleForm) => {
    setForm(next)
    setProblem(null)
    setDone(false)
  }
  const set = (change: Partial<BundleForm>) => {
    setDone(false)
    setForm((current) => current && { ...current, ...change })
  }

  const send = async (next: BundleForm): Promise<boolean> => {
    setBusy(true)
    setProblem(null)
    setDone(false)
    try {
      await saveBundle(toBundleInput(next), next.id ?? null)
      await loadBundles().then(setBundles, () => setProblem(LOAD_FAILED))
      return true
    } catch {
      setProblem(SAVE_FAILED)
      return false
    } finally {
      setBusy(false)
    }
  }

  const save = async (current: BundleForm) => {
    const found = bundleProblem(current)
    setProblem(found)
    if (found !== null) return
    const isActive = bundles?.find((bundle) => bundle.id === current.id)?.is_active ?? true
    if (!(await send({ ...current, isActive }))) return
    setForm(null)
    setDone(true)
  }

  const editing = bundles?.find((bundle) => bundle.id === form?.id)
  const options = withSaved(choices, editing ? [editing] : [])

  return (
    <section aria-labelledby="bundles-title" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="bundles-title" className={CARD_TITLE}>
          Menús y combos
        </h2>
        <button type="button" className={BUTTON_PRIMARY} onClick={() => open(emptyBundle())}>
          <PlusIcon />
          Nuevo menú
        </button>
      </div>
      {problem !== null && (
        <p role="alert" className={ERROR_TEXT}>
          {problem}
        </p>
      )}
      {done && (
        <p role="status" className={NOTE_TEXT}>
          Menú guardado.
        </p>
      )}
      {bundles === null && problem === null && <p className={NOTE_TEXT}>Cargando los menús…</p>}
      {bundles?.length === 0 && <p className={NOTE_TEXT}>Aún no hay menús.</p>}
      <div className="grid items-start gap-5 xl:grid-cols-2">
        {bundles !== null && bundles.length > 0 && (
          <div className="overflow-x-auto">
            <table {...phoneCards(HEADINGS)} className="w-full border-collapse">
              <thead>
                <tr>
                  {HEADINGS.map((title) => (
                    <th key={title} scope="col" className={CELL}>
                      {title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bundles.map((bundle) => (
                  <tr key={bundle.id}>
                    <td className={CELL}>
                      <button
                        type="button"
                        className={LINK}
                        aria-label={`Editar ${bundle.name}`}
                        onClick={() => open(bundleFormOf(bundle))}
                      >
                        {bundle.name}
                      </button>
                    </td>
                    <td className={`${CELL} whitespace-nowrap tabular-nums`}>
                      {euro(bundle.price_cents)}
                    </td>
                    <td className={CELL}>{whenText(bundle)}</td>
                    <td className={CELL}>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={bundle.is_active}
                        aria-label={`Activar ${bundle.name}`}
                        disabled={busy}
                        className={SWITCH}
                        onClick={() =>
                          void send({ ...bundleFormOf(bundle), isActive: !bundle.is_active })
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {form !== null && (
          <section className={CARD} aria-labelledby="bundle-title">
            <h3 id="bundle-title" className={CARD_TITLE}>
              {editing ? `Editar · ${editing.name}` : 'Nuevo menú'}
            </h3>
            <label className={FIELD}>
              Nombre
              <input
                className={INPUT}
                maxLength={80}
                value={form.name}
                onChange={(event) => set({ name: event.target.value })}
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className={FIELD}>
                Precio (IVA incl.)
                <input
                  className={INPUT}
                  inputMode="decimal"
                  value={form.price}
                  onChange={(event) => set({ price: event.target.value })}
                />
              </label>
              <label className={FIELD}>
                Días
                <select
                  className={INPUT}
                  value={[...form.days].sort().join()}
                  onChange={(event) => set({ days: event.target.value.split(',').map(Number) })}
                >
                  {dayChoicesFor(form.days).map((choice) => (
                    <option key={choice.label} value={choice.days.join()}>
                      {choice.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className={FIELD}>
                Desde
                <input
                  type="time"
                  className={INPUT}
                  value={form.startsAt}
                  onChange={(event) => set({ startsAt: event.target.value })}
                />
              </label>
              <label className={FIELD}>
                Hasta
                <input
                  type="time"
                  className={INPUT}
                  value={form.endsAt}
                  onChange={(event) => set({ endsAt: event.target.value })}
                />
              </label>
              <label className={FIELD}>
                Primer día
                <input
                  type="date"
                  className={INPUT}
                  value={form.startsOn}
                  onChange={(event) => set({ startsOn: event.target.value })}
                />
              </label>
              <label className={FIELD}>
                Último día
                <input
                  type="date"
                  className={INPUT}
                  value={form.endsOn}
                  onChange={(event) => set({ endsOn: event.target.value })}
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h4 className={CARD_TITLE}>Platos del menú</h4>
              <button
                type="button"
                className={BUTTON_SMALL}
                disabled={form.courses.length >= MAX_COURSES}
                onClick={() => set({ courses: [...form.courses, emptyCourse()] })}
              >
                <PlusIcon />
                Añadir plato
              </button>
            </div>
            <ul className="flex flex-col gap-3">
              {form.courses.map((course, index) => (
                <Course
                  key={index}
                  course={course}
                  n={index + 1}
                  choices={options}
                  onChange={(next) =>
                    set({ courses: form.courses.map((item, i) => (i === index ? next : item)) })
                  }
                  onRemove={() => set({ courses: form.courses.filter((_, i) => i !== index) })}
                />
              ))}
            </ul>
            <BundleTranslations form={form} onChange={set} />
            <p className={NOTE_TEXT}>Se cobra el precio del menú más los suplementos elegidos.</p>
            <button
              type="button"
              className={`${BUTTON_PRIMARY} self-start`}
              disabled={busy}
              onClick={() => void save(form)}
            >
              Guardar menú
            </button>
          </section>
        )}
      </div>
    </section>
  )
}
