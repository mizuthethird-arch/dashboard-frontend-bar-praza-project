/**
 * Theme preference: day or night. Until the visitor chooses, the theme follows the system
 * (prefers-color-scheme: dark is night, anything else is day) and follows live changes of
 * it. A choice made with the toggle is saved under THEME_STORAGE_KEY and wins over the
 * system from then on. Storage that refuses to read or write is ignored: the theme still
 * works, it is just not remembered.
 *
 * Day is the default: the data-theme attribute is removed. Night is data-theme="night",
 * the value the tokens are written for.
 */

export type Theme = 'day' | 'night'

export const THEME_STORAGE_KEY = 'praza-theme'

const DARK_SCHEME_QUERY = '(prefers-color-scheme: dark)'

// Without matchMedia the system scheme is unknown, so it counts as day.
function darkSchemeQuery(): MediaQueryList | undefined {
  return typeof window.matchMedia === 'function' ? window.matchMedia(DARK_SCHEME_QUERY) : undefined
}

export function systemTheme(): Theme {
  return darkSchemeQuery()?.matches ? 'night' : 'day'
}

// Null when nothing is saved, or when the stored value is not a theme.
export function savedTheme(): Theme | null {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY)
    return stored === 'day' || stored === 'night' ? stored : null
  } catch {
    return null
  }
}

export function saveTheme(theme: Theme) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme)
  } catch {
    // Storage refused the write: the choice holds for this visit only.
  }
}

export function currentTheme(): Theme {
  return savedTheme() ?? systemTheme()
}

type ThemeListener = () => void

const themeListeners = new Set<ThemeListener>()

/**
 * Calls the listener after every applyTheme, so a component shows the applied theme even
 * when something outside it changed the theme. Returns the function that stops the calls.
 */
export function subscribeTheme(listener: ThemeListener): () => void {
  themeListeners.add(listener)
  return () => {
    themeListeners.delete(listener)
  }
}

// The theme on screen: night while <html> carries data-theme="night", otherwise day.
export function appliedTheme(): Theme {
  return document.documentElement.dataset.theme === 'night' ? 'night' : 'day'
}

export function applyTheme(theme: Theme) {
  if (theme === 'night') document.documentElement.dataset.theme = 'night'
  else delete document.documentElement.dataset.theme
  for (const listener of themeListeners) listener()
}

/**
 * Reports a system change to onChange, but only while no choice is saved. Returns the
 * function that stops the reporting. Browsers before Safari 14 only offer addListener, so
 * it is the fallback. Without matchMedia, or without either listener API, nothing is ever
 * reported.
 */
export function followSystemTheme(onChange: (theme: Theme) => void): () => void {
  const query = darkSchemeQuery()
  if (!query) return () => {}

  const listener = (event: MediaQueryListEvent) => {
    if (savedTheme() === null) onChange(event.matches ? 'night' : 'day')
  }
  if (typeof query.addEventListener === 'function') {
    query.addEventListener('change', listener)
    return () => query.removeEventListener('change', listener)
  }
  if (typeof query.addListener === 'function') {
    query.addListener(listener)
    return () => query.removeListener(listener)
  }
  return () => {}
}
