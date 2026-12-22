import { useEffect, useId, useRef, useState } from 'react'
import type { ModifierGroup } from '../../catalog/modifier-groups'
import { euro } from '../format'
import { CHECK, PRIMARY, SECONDARY } from '../hours/parts'

/** Asks for the choices of a dish. It can be added once every group has its minimum. */
export function ChooseModifiers({
  label,
  groups,
  busy,
  onAdd,
  onCancel,
}: {
  label: string
  groups: ModifierGroup[]
  busy: boolean
  onAdd: (modifierIds: string[]) => void
  onCancel: () => void
}) {
  const [picked, setPicked] = useState<string[]>([])
  const section = useRef<HTMLElement>(null)
  const prefix = useId()

  useEffect(() => section.current?.focus(), [])

  const chosenIn = (group: ModifierGroup) =>
    group.modifiers
      .filter((option) => option.is_available !== false && picked.includes(option.id))
      .map((option) => option.id)

  const toggle = (group: ModifierGroup, id: string, isRadio: boolean) => {
    if (picked.includes(id)) return setPicked(picked.filter((item) => item !== id))
    const kept = isRadio
      ? picked.filter((item) => !group.modifiers.some((option) => option.id === item))
      : picked
    setPicked([...kept, id])
  }

  const isComplete = groups.every((group) => chosenIn(group).length >= group.min_choices)

  return (
    <section
      ref={section}
      tabIndex={-1}
      aria-label={`Elige: ${label}`}
      className="flex flex-col gap-3 border-2 border-ink bg-paper p-4"
    >
      <h3 className="[font:var(--text-subheading)]">{label}</h3>
      {groups.map((group) => {
        const isRadio = group.min_choices === 1 && group.max_choices === 1
        const chosen = chosenIn(group)
        const isFull = !isRadio && chosen.length >= group.max_choices
        return (
          <fieldset key={group.id} className="flex flex-col gap-1">
            <legend className="[font:var(--text-price)]">
              {group.name} ·{' '}
              {group.min_choices > 0 ? 'obligatorio' : `opcional, hasta ${group.max_choices}`}
            </legend>
            {group.modifiers.map((option) => {
              const isChosen = chosen.includes(option.id)
              const isSoldOut = option.is_available === false
              return (
                <label key={option.id} className={CHECK}>
                  <input
                    type={isRadio ? 'radio' : 'checkbox'}
                    name={`${prefix}-${group.id}`}
                    checked={isChosen}
                    disabled={isSoldOut || (isFull && !isChosen)}
                    onChange={() => toggle(group, option.id, isRadio)}
                  />
                  <span>{option.name}</span>
                  {option.price_delta_cents > 0 && (
                    <span className="tabular-nums">+{euro(option.price_delta_cents)}</span>
                  )}
                  {isSoldOut && <span>agotado</span>}
                </label>
              )
            })}
          </fieldset>
        )
      })}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={busy || !isComplete}
          onClick={() => onAdd(groups.flatMap(chosenIn))}
          className={PRIMARY}
        >
          Añadir a la cuenta
        </button>
        <button type="button" onClick={onCancel} className={SECONDARY}>
          Cancelar
        </button>
      </div>
    </section>
  )
}
