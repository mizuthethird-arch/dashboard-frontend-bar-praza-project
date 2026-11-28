import { useLayoutEffect } from 'react'

// Digits and Backspace from the physical keyboard go to the keypad's own handler. A key with a
// modifier held is left to the browser. The listener is bound again after every render, so the
// handler always sees the current digits.
export function usePinKeyboard(onKey: (key: string) => void, enabled = true) {
  useLayoutEffect(() => {
    if (!enabled) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
      if (/^[0-9]$/.test(event.key)) onKey(event.key)
      else if (event.key === 'Backspace') onKey('back')
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  })
}
