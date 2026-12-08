const MOMENT = new Intl.DateTimeFormat('es-ES', {
  timeZone: 'Europe/Madrid',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})
const TIME = new Intl.DateTimeFormat('es-ES', {
  timeZone: 'Europe/Madrid',
  hour: '2-digit',
  minute: '2-digit',
})

export const WEEKDAYS = [
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
  'Domingo',
] as const

/** A YYYY-MM-DD date as DD/MM/YYYY, with no time zone involved. */
export const dayText = (date: string) => date.split('-').reverse().join('/')

export const momentText = (iso: string) => MOMENT.format(new Date(iso))

/** When a pause started and ended, in the bar's time. */
export function pauseSpan(pausedAt: string, endedAt: string | null): string {
  const start = momentText(pausedAt)
  return endedAt ? `${start} a ${TIME.format(new Date(endedAt))}` : `${start}, sin hora de fin`
}
