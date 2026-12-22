import { useEffect, useState } from 'react'
import { euro } from '../dashboard/format'
import { toInput, type ModifierGroup } from './modifier-groups'
import { loadDishGroups, loadGroups, saveDishGroups } from './modifiers-api'
import { BUTTON_PRIMARY, CARD, CARD_TITLE, CHECK, ERROR_TEXT, LINK, NOTE_TEXT } from './ui'

/** What the guest chooses in a group: "elige 1: dulce / picante" or "opcional · +1,50 €". */
function rule({ min_choices: min, max_choices: max, modifiers }: ModifierGroup): string {
  const names = modifiers.map((modifier) => modifier.name.toLowerCase()).join(' / ')
  if (min > 0) return `elige ${min === max ? min : `${min}–${max}`}: ${names}`
  const [only] = modifiers
  return modifiers.length === 1 && only
    ? `opcional · +${euro(only.price_delta_cents)}`
    : `opcional: ${names}`
}

/** The groups of modifiers a saved dish offers. Nothing changes until they are saved. */
export function DishModifiersCard({
  productId,
  onManage,
}: {
  productId: string
  onManage?: (() => void) | undefined
}) {
  const [groups, setGroups] = useState<ModifierGroup[] | null>(null)
  const [ticked, setTicked] = useState<string[]>([])
  const [problem, setProblem] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    Promise.all([loadDishGroups(productId), loadGroups()]).then(
      ([own, shared]) => {
        const ownIds = own.map((group) => group.id)
        setGroups([...own, ...shared.filter((group) => !ownIds.includes(group.id))])
        setTicked(ownIds)
      },
      () => setProblem('No se pudieron cargar los modificadores.'),
    )
  }, [productId])

  const toggle = (id: string) => {
    setDone(false)
    setTicked(ticked.includes(id) ? ticked.filter((item) => item !== id) : [...ticked, id])
  }

  const save = async (all: ModifierGroup[]) => {
    setSaving(true)
    setProblem(null)
    setDone(false)
    try {
      await saveDishGroups(productId, all.filter((group) => ticked.includes(group.id)).map(toInput))
      setDone(true)
    } catch {
      setProblem('No se pudieron guardar los modificadores. Inténtalo de nuevo.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className={CARD} aria-labelledby="dish-modifiers">
      <h2 id="dish-modifiers" className={CARD_TITLE}>
        Modificadores
      </h2>
      {groups === null && problem === null && (
        <p className={NOTE_TEXT}>Cargando los modificadores…</p>
      )}
      {groups?.length === 0 && (
        <p className={NOTE_TEXT}>Aún no hay grupos de modificadores en la carta.</p>
      )}
      {groups?.map((group) => (
        <label key={group.id} className={CHECK}>
          <input
            type="checkbox"
            checked={ticked.includes(group.id)}
            onChange={() => toggle(group.id)}
          />
          <span>
            <b>{group.name}</b> · {rule(group)}
          </span>
        </label>
      ))}
      {problem !== null && (
        <p role="alert" className={ERROR_TEXT}>
          {problem}
        </p>
      )}
      {done && (
        <p role="status" className={NOTE_TEXT}>
          Modificadores guardados.
        </p>
      )}
      {groups !== null && groups.length > 0 && (
        <button
          type="button"
          className={`${BUTTON_PRIMARY} self-start`}
          disabled={saving}
          onClick={() => void save(groups)}
        >
          Guardar modificadores
        </button>
      )}
      <button type="button" className={`${LINK} self-start`} onClick={onManage}>
        Gestionar grupos de modificadores
      </button>
    </section>
  )
}
