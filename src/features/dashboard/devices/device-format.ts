const KIND_LABELS: Record<string, string> = {
  console_tablet: 'Consola',
  staff_phone: 'Tomar pedido',
  display_screen: 'Pantalla TV',
}

const MINUTE_MS = 60_000
const UNNAMED = 'Sin nombre'

/** The use of a device in Spanish. A kind without a label of its own reads as Otro. */
export function kindLabel(kind: string): string {
  return Object.hasOwn(KIND_LABELS, kind) ? KIND_LABELS[kind] : 'Otro'
}

/** The name the table shows: a device nobody has named reads as Sin nombre. */
export function deviceName(name: string | null): string {
  return name ?? UNNAMED
}

/** How long ago a device was last heard from, in the words the table uses. */
export function lastSignalText(lastSeenAt: Date | null, now: Date): string {
  if (lastSeenAt === null) return 'nunca'
  const minutes = Math.floor((now.getTime() - lastSeenAt.getTime()) / MINUTE_MS)
  if (minutes < 1) return 'ahora'
  if (minutes < 60) return `hace ${minutes} min`
  return `hace ${Math.floor(minutes / 60)} h`
}

/** The six digits in two groups of three. */
export function groupCode(code: string): string {
  return `${code.slice(0, 3)} ${code.slice(3)}`
}

/** Whole seconds until the instant, never below zero. A part second counts as a whole one. */
export function secondsUntil(expiresAt: Date, nowMs: number): number {
  return Math.max(0, Math.ceil((expiresAt.getTime() - nowMs) / 1000))
}

/** The countdown as minutes and seconds, such as 9:41. */
export function countdownText(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`
}
