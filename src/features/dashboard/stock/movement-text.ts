import type { MovementKind } from './movements-api'

export const KIND_LABELS: Record<MovementKind, string> = {
  in: 'Entrada',
  waste: 'Merma',
  count: 'Recuento',
}

/** The short hint under each kind in the movement form. */
export const KIND_HINTS: Record<MovementKind, string> = {
  in: 'Llega género',
  waste: 'Se tira o rompe',
  count: 'Cuento lo que hay',
}

/** The tag colour of each kind: a word and a colour, never the colour alone. */
export const KIND_TAGS: Record<MovementKind, string> = {
  in: 'bg-olive text-paper',
  waste: 'bg-vino text-paper',
  count: 'bg-ink text-paper',
}

const PARTS = new Intl.DateTimeFormat('es-ES', {
  timeZone: 'Europe/Madrid',
  year: 'numeric',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

function partsOf(date: Date): Record<string, string> {
  return Object.fromEntries(PARTS.formatToParts(date).map((part) => [part.type, part.value]))
}

/** The hour of a movement and its day in the bar's time: "hoy" for today, else 09/12. */
export function whenText(iso: string, now = new Date()): { hour: string; day: string } {
  const at = partsOf(new Date(iso))
  const today = partsOf(now)
  const sameDay = at.day === today.day && at.month === today.month && at.year === today.year
  return {
    hour: `${String(at.hour)}:${String(at.minute)}`,
    day: sameDay ? 'hoy' : `${String(at.day)}/${String(at.month)}`,
  }
}
