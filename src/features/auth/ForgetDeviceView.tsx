import { useEffect, useRef, useState } from 'react'
import { PRIMARY_BUTTON, TEXT_ACTION } from './controls'
import { forgetDevice } from './device'

// The view that asks before the remembered device is forgotten. The sign-in page draws it as
// one of its views, so it slides in and out like the others. A refusal is told in the page's
// toast through onNotify; a forgotten device goes to the page through onForgotten.
export function ForgetDeviceView({
  headingRef,
  onCancel,
  onNotify,
  onForgotten,
}: {
  // The heading the page focuses when this view arrives.
  headingRef: React.RefObject<HTMLHeadingElement | null>
  onCancel: () => void
  onNotify: (message: string) => void
  onForgotten: () => void
}) {
  const [pending, setPending] = useState(false)
  const inFlight = useRef(false)
  // False once the view is gone, so an answer that arrives late is dropped.
  const mounted = useRef(true)
  const forgetButton = useRef<HTMLButtonElement>(null)
  // Set when the button should take focus back: a disabled button cannot keep it.
  const wantsFocus = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  useEffect(() => {
    if (pending || !wantsFocus.current) return
    wantsFocus.current = false
    forgetButton.current?.focus()
  }, [pending])

  const forget = async () => {
    // A ref, not the state, guards the second press: it is set before the re-render lands.
    if (inFlight.current) return
    inFlight.current = true
    setPending(true)
    const forgotten = await forgetDevice()
    if (!mounted.current) return
    if (forgotten) return onForgotten()
    inFlight.current = false
    setPending(false)
    onNotify('No pudimos olvidar este dispositivo. Inténtalo de nuevo.')
    wantsFocus.current = true
  }

  return (
    <section className="flex flex-col gap-6" aria-labelledby="forget-title">
      <h1
        id="forget-title"
        ref={headingRef}
        tabIndex={-1}
        className="[font:var(--text-heading)] outline-none"
      >
        ¿Olvidar este dispositivo?
      </h1>
      <p className="[font:var(--text-body)] text-ink-muted">
        La próxima vez tendrás que entrar con email y contraseña.
      </p>
      {pending ? (
        <p role="status" className="text-center font-semibold">
          Olvidando dispositivo…
        </p>
      ) : null}
      <button
        type="button"
        ref={forgetButton}
        disabled={pending}
        className={`${PRIMARY_BUTTON} disabled:pointer-events-none disabled:opacity-40`}
        onClick={forget}
      >
        Olvidar dispositivo
      </button>
      <button
        type="button"
        disabled={pending}
        className={`${TEXT_ACTION} self-center underline disabled:pointer-events-none disabled:opacity-40`}
        onClick={onCancel}
      >
        Cancelar
      </button>
    </section>
  )
}
