import { isRecord } from '../../auth/device'
import { ask, bodyOf } from '../api/ask'
import { texts } from '../hours/hours-api'

export type Station = { id: string; name: string; kind: 'kitchen' | 'bar' }
export type Route = { product_id: string; station_id: string }
export type Stations = { stations: Station[]; routes: Route[] }
export type StationLine = {
  id: string
  name: string
  qty: number
  note: string | null
  modifiers: string[]
  /** False when the product goes to no station: every screen shows it. */
  routed: boolean
}
export type StationTicket = {
  id: string
  number: string
  channel: string
  table_label: string | null
  sent_at: string
  ready_at: string | null
  ready_by: string | null
  lines: StationLine[]
}
export type StationQueue = { tickets: StationTicket[]; recent: StationTicket[] }
export type StationBoard = StationQueue & { station: Station }

const STATIONS = '/api/v1/stations'
const isTextOrNull = (value: unknown) => value === null || typeof value === 'string'

const isStation = (row: unknown): row is Station =>
  isRecord(row) && texts(row, 'id', 'name') && (row.kind === 'kitchen' || row.kind === 'bar')

const isRoute = (row: unknown): row is Route =>
  isRecord(row) && texts(row, 'product_id', 'station_id')

const isStations = (body: unknown): body is Stations =>
  isRecord(body) &&
  Array.isArray(body.stations) &&
  body.stations.every(isStation) &&
  Array.isArray(body.routes) &&
  body.routes.every(isRoute)

const isLine = (row: unknown): row is StationLine =>
  isRecord(row) &&
  texts(row, 'id', 'name') &&
  typeof row.qty === 'number' &&
  isTextOrNull(row.note) &&
  Array.isArray(row.modifiers) &&
  typeof row.routed === 'boolean'

const isTicket = (row: unknown): row is StationTicket =>
  isRecord(row) &&
  texts(row, 'id', 'number', 'channel', 'sent_at') &&
  isTextOrNull(row.table_label) &&
  isTextOrNull(row.ready_at) &&
  isTextOrNull(row.ready_by) &&
  Array.isArray(row.lines) &&
  row.lines.every(isLine)

const isTickets = (value: unknown) => Array.isArray(value) && value.every(isTicket)

const isQueue = (body: unknown): body is StationQueue =>
  isRecord(body) && isTickets(body.tickets) && isTickets(body.recent)

const isEmpty = (body: unknown): body is undefined => body === undefined

export const loadStations = async () => bodyOf(await ask(STATIONS), isStations)

export const saveStations = async (stations: Stations) =>
  bodyOf(await ask(STATIONS, 'PUT', stations), isStations)

const pathOf = (stationId: string) => `${STATIONS}/${encodeURIComponent(stationId)}`

/** The queue of every station. */
export async function loadBoards(): Promise<StationBoard[]> {
  const { stations } = await loadStations()
  return Promise.all(
    stations.map(async (station) => ({
      station,
      ...bodyOf(await ask(`${pathOf(station.id)}/queue`), isQueue),
    })),
  )
}

/** Marks a ticket ready on its station, or brings it back to the screen. */
export const moveTicket = async (
  stationId: string,
  ticketId: string,
  move: 'bump' | 'recall',
): Promise<void> =>
  bodyOf(
    await ask(`${pathOf(stationId)}/tickets/${encodeURIComponent(ticketId)}/${move}`, 'POST'),
    isEmpty,
  )
