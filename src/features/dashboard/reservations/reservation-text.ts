import type { TagTone } from '../Tag'
import type { Reservation, ReservationPatch, ReservationStatus, Zone } from './reservations-api'

export const STATUSES: Record<ReservationStatus, { label: string; tone: TagTone }> = {
  pending: { label: 'Pendiente', tone: 'warn' },
  confirmed: { label: 'Confirmada', tone: 'ok' },
  seated: { label: 'Sentados', tone: 'ok' },
  no_show: { label: 'No vino', tone: 'late' },
  cancelled: { label: 'Cancelada', tone: 'off' },
}

export const ZONES: Record<Zone, string> = {
  any: 'Sin preferencia',
  inside: 'Comedor',
  terrace: 'Terraza',
}

export const SOURCES: Record<Reservation['source'], string> = {
  web: 'Web',
  phone: 'Teléfono',
  whatsapp: 'WhatsApp',
  walk_in: 'En el bar',
}

export type Step = { status: NonNullable<ReservationPatch['status']>; label: string }

const STEPS: Record<ReservationStatus, Step[]> = {
  pending: [
    { status: 'confirmed', label: 'Confirmar' },
    { status: 'cancelled', label: 'Rechazar' },
  ],
  confirmed: [
    { status: 'seated', label: 'Sentar' },
    { status: 'no_show', label: 'Marcar «no vino»' },
    { status: 'cancelled', label: 'Cancelar reserva' },
  ],
  seated: [],
  no_show: [],
  cancelled: [],
}

/** What can be done next with a reservation, the usual step first. */
export const stepsOf = (reservation: Reservation) => STEPS[reservation.status]

export function placeText({ zone, table_label: table }: Reservation): string {
  if (zone === 'any') return table ?? '—'
  return table ? `${ZONES[zone]} · ${table}` : ZONES[zone]
}

export const peopleText = (count: number) => `${count} ${count === 1 ? 'persona' : 'personas'}`
