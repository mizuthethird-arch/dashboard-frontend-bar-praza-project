import { euros, parseEuros } from './bill-form'

export const MAX_FLOAT_CENTS = 1_000_000
export const MAX_COUNTED_CENTS = 100_000_000
export const MIN_NOTE = 3
export const MAX_NOTE = 200

const inRange = (cents: number | null, max: number) =>
  cents !== null && cents <= max ? cents : null

/** Reads the float typed in euros: from 0 to 10.000 €, or null. */
export const parseOpeningFloat = (text: string) => inRange(parseEuros(text), MAX_FLOAT_CENTS)

/** Reads the cash counted, typed in euros, or null. */
export const parseCount = (text: string) => inRange(parseEuros(text), MAX_COUNTED_CENTS)

/** Cents with a sign for what is not zero, such as −4,20 € or +3,50 €. */
export function signedEuros(cents: number): string {
  if (cents === 0) return euros(0)
  return cents < 0 ? `−${euros(-cents)}` : `+${euros(cents)}`
}

/** What a cash difference means, in words. */
export function differenceText(cents: number): string {
  if (cents === 0) return 'Cuadra.'
  return cents < 0 ? `Faltan ${euros(-cents)}.` : `Sobran ${euros(cents)}.`
}

const REFUSALS: Record<string, string> = {
  shift_already_open: 'Ya hay un turno abierto, o ese día ya tuvo su turno.',
  note_required: 'La cuenta no cuadra: escribe el motivo de la diferencia.',
  shift_closed: 'Ese turno ya estaba cerrado.',
  not_found: 'Ese turno ya no existe. Recarga la consola.',
  validation_error: `Revisa los importes y el motivo (de ${String(MIN_NOTE)} a ${String(MAX_NOTE)} letras).`,
}

/** The words for a refusal code. A code the page does not know gets the generic words. */
export const shiftRefusalText = (code: string) =>
  REFUSALS[code] ?? 'No se pudo hacer. Inténtalo de nuevo.'
