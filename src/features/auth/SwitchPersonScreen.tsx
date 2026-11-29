import { useEffect, useRef, type RefObject } from 'react'
import { CONTROL } from './controls'
import { initialOf } from './switch-flow'
import type { SwitchablePerson } from './switch-person'

const PERSON_CLASS = `${CONTROL} h-auto min-h-[150px] flex-col border-[length:var(--line-hair)] border-ink bg-paper text-ink focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink enabled:hover:bg-ink enabled:hover:text-paper enabled:active:bg-ink enabled:active:text-paper`

/** The list of people on a shared tablet. Names and roles are drawn as text only. */
export function SwitchPersonScreen({
  currentName,
  people,
  notice,
  onPick,
  onOtherPerson,
  headingRef,
}: {
  currentName: string
  people: ReadonlyArray<SwitchablePerson>
  notice?: string
  onPick: (person: SwitchablePerson) => void
  onOtherPerson: () => void
  headingRef?: RefObject<HTMLHeadingElement | null>
}) {
  const ownHeading = useRef<HTMLHeadingElement>(null)
  const heading = headingRef ?? ownHeading

  useEffect(() => {
    heading.current?.focus()
  }, [heading])

  return (
    <section className="flex flex-col gap-6" aria-labelledby="switch-title">
      <div className="flex flex-col gap-2">
        <p className="text-ink-muted text-xs font-semibold tracking-widest uppercase">
          Tablet compartida
        </p>
        <h1
          id="switch-title"
          ref={heading}
          tabIndex={-1}
          className="[font:var(--text-heading)] outline-none"
        >
          ¿Quién eres?
        </h1>
        <p className="[font:var(--text-body)] text-ink-muted">
          Toca tu nombre y escribe tu PIN. Lo que estuviera abierto queda guardado a nombre de{' '}
          {currentName}.
        </p>
      </div>

      {notice ? (
        <p role="alert" className="font-semibold text-vino">
          {notice}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-4">
        {people.map((person) => (
          <button
            key={person.id}
            type="button"
            className={PERSON_CLASS}
            onClick={() => onPick(person)}
          >
            <span
              aria-hidden="true"
              className="flex size-12 items-center justify-center border-[length:var(--line-hair)] border-ink text-lg font-semibold"
            >
              {initialOf(person.displayName)}
            </span>
            {person.displayName}{' '}
            <small className="text-ink-muted font-normal">{person.roleName}</small>
          </button>
        ))}
      </div>

      <button
        type="button"
        className={`${CONTROL} border-[length:var(--line-hair)] border-dashed border-ink-muted text-ink-muted`}
        onClick={onOtherPerson}
      >
        <span aria-hidden="true">+</span>
        Otra persona <small className="font-normal">Entrar con correo</small>
      </button>
    </section>
  )
}
