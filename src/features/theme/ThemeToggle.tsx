import { useEffect, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import {
  applyTheme,
  appliedTheme,
  currentTheme,
  saveTheme,
  subscribeTheme,
  type Theme,
} from './theme-preference'
import { revealOriginFrom, startThemeReveal } from './theme-reveal'

function MoonIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-6"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
      <circle cx="17.5" cy="6.5" r="1.6" stroke="none" className="fill-naranja" />
    </svg>
  )
}

function SunIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-6"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2 M12 20v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M2 12h2 M20 12h2 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4" />
    </svg>
  )
}

export function ThemeToggle() {
  // The theme on screen. Reading <html> rather than storage keeps the label right when a
  // theme is applied from outside, and when storage refuses the choice.
  const theme = useSyncExternalStore(subscribeTheme, appliedTheme)

  // On mount, shows the saved or system theme. The app applies it before the first render
  // already; this covers the control mounting on its own.
  useEffect(() => {
    applyTheme(currentTheme())
  }, [])

  const toggleTheme = (event: React.MouseEvent<HTMLButtonElement>) => {
    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    // The theme is written inside the update callback, before the browser snapshots
    // the page, so the reveal shows the new theme growing out of the control. The next
    // theme is read there, not at the press: an earlier press's reveal may not have run yet.
    startThemeReveal(
      () => {
        const next: Theme = appliedTheme() === 'night' ? 'day' : 'night'
        saveTheme(next)
        flushSync(() => applyTheme(next))
      },
      revealOriginFrom(event.currentTarget),
      prefersReducedMotion,
    )
  }

  return (
    <button
      type="button"
      aria-label={theme === 'night' ? 'Activar modo día' : 'Activar modo noche'}
      onClick={toggleTheme}
      className="flex size-12 items-center justify-center self-end border-[length:var(--line-hair)] border-ink bg-icon text-icon-text shadow-block hover:border-icon-invert-text active:border-icon-invert-text hover:bg-icon-invert active:bg-icon-invert hover:text-icon-invert-text active:text-icon-invert-text hover:shadow-icon-invert focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
    >
      {theme === 'night' ? <SunIcon /> : <MoonIcon />}
    </button>
  )
}
