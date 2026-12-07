import { useEffect, useRef, useState } from 'react'

/** Matches --panel-duration in tokens.css. */
export const EXIT_MS = 240

const canAnimate = () =>
  typeof window.matchMedia === 'function' &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Lets a modal play its closing motion before it goes away. `exit` marks the modal as leaving
 * and calls `onDone` once the motion ends, clearing the mark so the modal can open again. With
 * reduced motion, or an unknown preference, it calls `onDone` at once.
 */
export function useExitMotion(onDone: () => void) {
  const [leaving, setLeaving] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  const finish = () => {
    setLeaving(false)
    onDone()
  }

  const exit = () => {
    if (!canAnimate()) return onDone()
    if (leaving) return
    setLeaving(true)
    timer.current = setTimeout(finish, EXIT_MS)
  }

  return { leaving, exit }
}
