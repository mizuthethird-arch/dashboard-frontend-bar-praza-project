import type { KeyboardEvent } from 'react'

/**
 * Keeps Tab and Shift+Tab inside the element that received the key: from its last enabled control
 * the focus returns to the first, and back the other way, also when the element itself has the focus. Other keys are left alone.
 */
export function keepFocusInside(event: KeyboardEvent<HTMLElement>): void {
  if (event.key !== 'Tab') return
  const controls = Array.from(
    event.currentTarget.querySelectorAll<HTMLElement>(
      'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)',
    ),
  )
  const first = controls[0]
  const last = controls[controls.length - 1]
  if (!first || !last) return
  const onPanel = document.activeElement === event.currentTarget
  if (event.shiftKey && (onPanel || document.activeElement === first)) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}
