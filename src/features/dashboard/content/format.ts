const VENUE_ZONE = 'Europe/Madrid'

/** When an event starts, as the agenda shows it: "vie 28 nov · 21:00". */
export function whenLabel(iso: string): string {
  const at = new Date(iso)
  const day = new Intl.DateTimeFormat('es-ES', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: VENUE_ZONE,
  })
    .format(at)
    .replace(/[.,]/g, '')
  const time = new Intl.DateTimeFormat('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: VENUE_ZONE,
  }).format(at)
  return `${day} · ${time}`
}

/** An instant as the value of a datetime-local field, in the browser's clock. */
export function toLocalInput(iso: string | null): string {
  if (iso === null) return ''
  const at = new Date(iso)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}T${pad(at.getHours())}:${pad(at.getMinutes())}`
}

/** The value of a datetime-local field as an ISO instant, or null when it is empty. */
export function fromLocalInput(value: string): string | null {
  return value === '' ? null : new Date(value).toISOString()
}
