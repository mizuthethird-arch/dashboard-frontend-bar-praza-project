import { useEffect, useState } from 'react'
import { euro } from '../dashboard/format'
import { dayChoicesFor } from './bundle-form'
import type { CartaCategory } from './carta-api'
import { CELL, HEADER } from './DishTable'
import { CheckIcon, EyeOffIcon, InfoIcon, PlusIcon, WarningIcon } from './icons'
import { isRunning, type OrderChannel } from './offers'
import {
  ALL_TARGET,
  changeText,
  channelChoicesFor,
  channelsKey,
  channelsText,
  emptyRule,
  KIND_CHOICES,
  ruleFormOf,
  rulePreview,
  ruleProblem,
  targetGroups,
  targetText,
  toRuleInput,
  USUAL_HOURS,
  VALUE_EXAMPLES,
  whenText,
  WHOLE_DAY,
  type RuleForm,
  type RulePreview,
  type TargetOption,
} from './price-rule-form'
import {
  loadMenuSizes,
  loadPriceRules,
  savePriceRule,
  type MenuSize,
  type PriceRule,
  type RuleKind,
} from './price-rules-api'
import {
  BANNER,
  BUTTON,
  BUTTON_PRIMARY,
  CARD,
  CARD_TITLE,
  CHECK,
  ERROR_TEXT,
  EYEBROW,
  FIELD,
  INPUT,
  LINK,
  NOTE_TEXT,
  SWITCH,
} from './ui'
import { useNow } from './use-now'
import { phoneCards } from '../dashboard/phone-cards'

const LOAD_FAILED = 'No se pudieron cargar los precios por horario.'
const SAVE_FAILED = 'No se pudo guardar la regla. Inténtalo de nuevo.'
const COLUMNS = ['Regla', 'Aplica a', 'Cambio', 'Cuándo', 'Canales', 'Estado']
const STATE =
  'inline-flex items-center gap-1.5 whitespace-nowrap rounded-pill border-[length:var(--line-ui)] px-2.5 py-1 [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase'
const STATE_ON = `${STATE} border-ink bg-olive text-paper`
const STATE_OFF = `${STATE} border-ink-muted bg-paper-deep text-ink-muted`
const INFO =
  'flex items-center gap-3 border-[length:var(--line-ui)] border-ink bg-paper-deep px-4 py-3 [font:var(--text-small)]'

/** Whether the rule changes prices at this moment in any of its channels. */
function RuleState({ rule, now }: { rule: PriceRule; now: Date }) {
  if (rule.is_active && rule.channels.some((channel) => isRunning(rule, channel, now)))
    return (
      <span className={STATE_ON}>
        <CheckIcon size={16} />
        Activa ahora
      </span>
    )
  return (
    <span className={STATE_OFF}>
      <EyeOffIcon size={16} />
      {rule.is_active ? 'Fuera de horario' : 'Pausada'}
    </span>
  )
}

function Preview({ preview }: { preview: RulePreview | 'none' }) {
  if (preview === 'none')
    return <p className={INFO}>Ningún plato de la carta baja de precio con esta regla.</p>
  return (
    <p className={INFO}>
      <InfoIcon />
      <span>
        Vista previa: {preview.name} {euro(preview.before)} → <b>{euro(preview.after)}</b>{' '}
        {preview.period}. El cliente ve el precio tachado.
      </span>
    </p>
  )
}

/** The prices by time of the bar, such as happy hour: the list and the form of the one being edited. */
export function PriceRulesTab({ categories }: { categories: CartaCategory[] }) {
  const [rules, setRules] = useState<PriceRule[] | null>(null)
  const [sizes, setSizes] = useState<MenuSize[]>([])
  const [form, setForm] = useState<RuleForm | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const now = useNow()

  useEffect(() => {
    Promise.all([loadPriceRules(), loadMenuSizes()]).then(
      ([loaded, menu]) => {
        setRules(loaded)
        setSizes(menu)
      },
      () => setProblem(LOAD_FAILED),
    )
  }, [])

  const open = (next: RuleForm | null) => {
    setForm(next)
    setProblem(null)
    setDone(false)
  }

  const send = async (next: RuleForm, isActive: boolean): Promise<boolean> => {
    setBusy(true)
    setProblem(null)
    setDone(false)
    try {
      await savePriceRule(toRuleInput(next, isActive), next.id ?? null)
      await loadPriceRules().then(setRules, () => setProblem(LOAD_FAILED))
      return true
    } catch {
      setProblem(SAVE_FAILED)
      return false
    } finally {
      setBusy(false)
    }
  }

  const editing = rules?.find((rule) => rule.id === form?.id)

  const save = async (current: RuleForm) => {
    const found = ruleProblem(current)
    setProblem(found)
    if (found !== null) return
    if (!(await send(current, editing?.is_active ?? true))) return
    setForm(null)
    setDone(true)
  }

  const groups = targetGroups(categories, sizes)
  const options = groups.flatMap((group) => group.options)

  return (
    <section aria-labelledby="price-rules-title" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <p className={EYEBROW}>Descuentos o precios por franja</p>
          <h2 id="price-rules-title" className={CARD_TITLE}>
            Precios por horario
          </h2>
        </div>
        <button
          type="button"
          className={BUTTON_PRIMARY}
          disabled={rules === null}
          onClick={() => open(emptyRule())}
        >
          <PlusIcon />
          Nueva regla
        </button>
      </div>
      {problem !== null && (
        <p role="alert" className={ERROR_TEXT}>
          {problem}
        </p>
      )}
      {done && (
        <p role="status" className={NOTE_TEXT}>
          Regla guardada.
        </p>
      )}
      {rules === null && problem === null && (
        <p className={NOTE_TEXT}>Cargando los precios por horario…</p>
      )}
      {rules?.length === 0 && <p className={NOTE_TEXT}>Aún no hay precios por horario.</p>}
      {rules !== null && rules.length > 0 && (
        <div className="overflow-x-auto border-[length:var(--line-ui)] border-ink">
          <table {...phoneCards(COLUMNS)} className="w-full border-collapse">
            <thead>
              <tr>
                {COLUMNS.map((title) => (
                  <th key={title} scope="col" className={HEADER}>
                    {title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rules.map((rule) => (
                <tr key={rule.id}>
                  <td className={CELL}>
                    <button
                      type="button"
                      className={LINK}
                      aria-label={`Editar ${rule.name}`}
                      onClick={() => open(ruleFormOf(rule))}
                    >
                      {rule.name}
                    </button>
                  </td>
                  <td className={CELL}>{targetText(rule, options)}</td>
                  <td className={`${CELL} whitespace-nowrap tabular-nums`}>{changeText(rule)}</td>
                  <td className={CELL}>{whenText(rule)}</td>
                  <td className={CELL}>{channelsText(rule.channels)}</td>
                  <td className={CELL}>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={rule.is_active}
                        aria-label={`Activar ${rule.name}`}
                        disabled={busy}
                        className={SWITCH}
                        onClick={() => void send(ruleFormOf(rule), !rule.is_active)}
                      />
                      <RuleState rule={rule} now={now} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {form !== null && (
        <RuleCard
          form={form}
          editing={editing}
          groups={groups}
          preview={rulePreview(form, categories, sizes)}
          busy={busy}
          onChange={(change) => setForm({ ...form, ...change })}
          onCancel={() => open(null)}
          onSave={() => void save(form)}
        />
      )}
    </section>
  )
}

/** The form of one rule, with what it does to the first dish it makes cheaper. */
function RuleCard({
  form,
  editing,
  groups,
  preview,
  busy,
  onChange,
  onCancel,
  onSave,
}: {
  form: RuleForm
  editing: PriceRule | undefined
  groups: { title: string; options: TargetOption[] }[]
  preview: RulePreview | 'none' | null
  busy: boolean
  onChange: (change: Partial<RuleForm>) => void
  onCancel: () => void
  onSave: () => void
}) {
  const options = groups.flatMap((group) => group.options)
  const isWholeDay = form.startsAt === WHOLE_DAY.startsAt && form.endsAt === WHOLE_DAY.endsAt
  const isGone = (rule: PriceRule) =>
    rule.scope !== 'all' && !options.some((option) => option.value === ruleFormOf(rule).target)

  return (
    <section className={CARD} aria-labelledby="price-rule-title">
      <h3 id="price-rule-title" className={CARD_TITLE}>
        {editing ? `Editar · ${editing.name}` : 'Nueva regla'}
      </h3>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <label className={FIELD}>
          Nombre
          <input
            className={INPUT}
            maxLength={80}
            value={form.name}
            onChange={(event) => onChange({ name: event.target.value })}
          />
        </label>
        <label className={FIELD}>
          Tipo
          <select
            className={INPUT}
            value={form.kind}
            onChange={(event) => onChange({ kind: event.target.value as RuleKind })}
          >
            {KIND_CHOICES.map((choice) => (
              <option key={choice.kind} value={choice.kind}>
                {choice.label}
              </option>
            ))}
          </select>
        </label>
        <label className={FIELD}>
          Valor
          <input
            className={INPUT}
            inputMode="decimal"
            placeholder={VALUE_EXAMPLES[form.kind]}
            value={form.value}
            onChange={(event) => onChange({ value: event.target.value })}
          />
        </label>
        <label className={FIELD}>
          Aplica a
          <select
            className={INPUT}
            value={form.target}
            onChange={(event) => onChange({ target: event.target.value })}
          >
            <option value={ALL_TARGET}>Toda la carta</option>
            {editing && isGone(editing) && (
              <option value={ruleFormOf(editing).target}>{targetText(editing, options)}</option>
            )}
            {groups.map((group) => (
              <optgroup key={group.title} label={group.title}>
                {group.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label className={FIELD}>
          Días
          <select
            className={INPUT}
            value={[...form.days].sort().join()}
            onChange={(event) => onChange({ days: event.target.value.split(',').map(Number) })}
          >
            {dayChoicesFor(form.days).map((choice) => (
              <option key={choice.label} value={choice.days.join()}>
                {choice.label}
              </option>
            ))}
          </select>
        </label>
        <label className={FIELD}>
          Canales
          <select
            className={INPUT}
            value={channelsKey(form.channels)}
            onChange={(event) =>
              onChange({ channels: event.target.value.split(',') as OrderChannel[] })
            }
          >
            {channelChoicesFor(form.channels).map((choice) => (
              <option key={choice.label} value={channelsKey(choice.channels)}>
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
            onChange={(event) => onChange({ startsAt: event.target.value })}
          />
        </label>
        <label className={FIELD}>
          Hasta
          <input
            type="time"
            className={INPUT}
            value={form.endsAt}
            onChange={(event) => onChange({ endsAt: event.target.value })}
          />
        </label>
        <label className={`${CHECK} self-end`}>
          <input
            type="checkbox"
            className="size-5 accent-olive"
            checked={isWholeDay}
            onChange={() => onChange(isWholeDay ? USUAL_HOURS : WHOLE_DAY)}
          />
          Todo el día
        </label>
      </div>
      {preview !== null && <Preview preview={preview} />}
      <p className={BANNER}>
        <WarningIcon />
        La regla no se aplica dentro de menús y combos.
      </p>
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" className={BUTTON} onClick={onCancel}>
          Cancelar
        </button>
        <button type="button" className={BUTTON_PRIMARY} disabled={busy} onClick={onSave}>
          {editing ? 'Guardar regla' : 'Crear regla'}
        </button>
      </div>
    </section>
  )
}
