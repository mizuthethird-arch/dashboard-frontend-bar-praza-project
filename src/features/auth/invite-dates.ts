// The dates an invitation shows, read in Madrid time and written in Spanish: "lun 23 nov a las 21:00".
const MADRID = 'Europe/Madrid'

const WEEKDAY = new Intl.DateTimeFormat('es-ES', { timeZone: MADRID, weekday: 'short' })
const DAY_OF_MONTH = new Intl.DateTimeFormat('es-ES', { timeZone: MADRID, day: 'numeric' })
const MONTH = new Intl.DateTimeFormat('es-ES', { timeZone: MADRID, month: 'short' })

const CLOCK = new Intl.DateTimeFormat('es-ES', {
  timeZone: MADRID,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** The day without its time, such as "sáb 21 nov". */
export function formatInviteDay(iso: string): string {
  const date = new Date(iso)
  return `${WEEKDAY.format(date)} ${DAY_OF_MONTH.format(date)} ${MONTH.format(date)}`
}

/** The day and the Madrid time, such as "jue 19 nov a las 21:00". */
export function formatInviteDayTime(iso: string): string {
  return `${formatInviteDay(iso)} a las ${CLOCK.format(new Date(iso))}`
}
