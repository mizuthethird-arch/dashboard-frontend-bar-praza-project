import { isRecord } from '../../auth/device'
import { ask, bodyOf, explain, hasList } from '../api/ask'
import { texts } from '../hours/hours-api'

export type Printer = {
  id: string
  name: string
  station: string
  bridge_online: boolean
  pending_jobs: number
  error: string | null
}
export type NewPrinter = { id: string; name: string; station: string; token: string }

const PRINTERS = '/api/v1/printers'
const REFUSALS = {
  station_taken: 'Esa estación ya tiene impresora. Quita primero la que hay.',
  not_found: 'Esa impresora ya no existe. Vuelve a cargar la página.',
}

const isPrinter = (row: unknown): row is Printer =>
  isRecord(row) &&
  texts(row, 'id', 'name', 'station') &&
  typeof row.bridge_online === 'boolean' &&
  typeof row.pending_jobs === 'number' &&
  (row.error === null || typeof row.error === 'string')

const isNewPrinter = (row: unknown): row is NewPrinter =>
  isRecord(row) && texts(row, 'id', 'name', 'station', 'token')

export const loadPrinters = async () =>
  bodyOf(await ask(PRINTERS), hasList('items', isPrinter)).items as Printer[]

/** Adds a printer. Its token is only in this answer. */
export async function addPrinter(name: string, station: string): Promise<NewPrinter> {
  const answer = await ask(PRINTERS, 'POST', { name, station })
  explain(answer, REFUSALS)
  return bodyOf(answer, isNewPrinter)
}

/** Removes a printer. Its token stops working at once. */
export async function removePrinter(id: string): Promise<void> {
  const answer = await ask(`${PRINTERS}/${encodeURIComponent(id)}`, 'DELETE')
  explain(answer, REFUSALS)
  bodyOf(answer, (body): body is undefined => body === undefined)
}
