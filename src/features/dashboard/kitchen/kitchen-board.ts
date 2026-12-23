import type { StationBoard, StationTicket } from './kitchen-api'

export const WARN_MINUTES = 12
export const LATE_MINUTES = 18

const SECOND_MS = 1000
const MINUTE_S = 60

/** A ticket with the station whose screen it is on. */
export type StationCard = StationTicket & { stationId: string; stationName: string }

const cardsOf = (boards: readonly StationBoard[], list: 'tickets' | 'recent'): StationCard[] =>
  boards.flatMap((board) =>
    board[list].map((ticket) => ({
      ...ticket,
      stationId: board.station.id,
      stationName: board.station.name,
    })),
  )

/** The tickets to prepare, oldest first. */
export const pendingCards = (boards: readonly StationBoard[]) =>
  cardsOf(boards, 'tickets').sort((a, b) => a.sent_at.localeCompare(b.sent_at))

/** The tickets marked ready a moment ago, newest first. */
export const recentCards = (boards: readonly StationBoard[]) =>
  cardsOf(boards, 'recent').sort((a, b) => String(b.ready_at).localeCompare(String(a.ready_at)))

/** What the timer of a ticket says and how urgent it is. */
export function waitOf(sentAt: string, now: Date) {
  const seconds = Math.max(0, Math.floor((now.getTime() - Date.parse(sentAt)) / SECOND_MS))
  const minutes = Math.floor(seconds / MINUTE_S)
  const level = minutes >= LATE_MINUTES ? 'late' : minutes >= WARN_MINUTES ? 'warn' : 'ok'
  return { text: `${minutes}:${String(seconds % MINUTE_S).padStart(2, '0')}`, level } as const
}

/** How many of each dish are still to prepare, most first. */
export function allDay(cards: readonly StationCard[]): { name: string; qty: number }[] {
  const totals = new Map<string, number>()
  for (const line of cards.flatMap((card) => card.lines)) {
    totals.set(line.name, (totals.get(line.name) ?? 0) + line.qty)
  }
  return [...totals]
    .map(([name, qty]) => ({ name, qty }))
    .sort((a, b) => b.qty - a.qty || a.name.localeCompare(b.name, 'es'))
}

export const summaryOf = (ticket: StationTicket) =>
  ticket.lines.map((line) => `${line.qty}× ${line.name}`).join(' · ')
