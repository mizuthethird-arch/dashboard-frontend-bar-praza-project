import type { MovementKind } from './movements-api'

export const KIND_LABELS: Record<MovementKind, string> = {
  in: 'Entrada',
  waste: 'Merma',
  count: 'Recuento',
}

const WHEN = new Intl.DateTimeFormat('es-ES', {
  timeZone: 'Europe/Madrid',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

/** 10/12 10:30, in the bar's time. */
export function whenText(iso: string): string {
  const parts = WHEN.formatToParts(new Date(iso))
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${part('day')}/${part('month')} ${part('hour')}:${part('minute')}`
}
