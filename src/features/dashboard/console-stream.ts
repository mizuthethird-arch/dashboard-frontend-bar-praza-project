/**
 * The live feed of the bar: one WebSocket, reopened with a back-off after each drop. The page gets
 * the event name and its data, and refetches what it shows.
 */

export const STREAM_PATH = '/api/v1/console/stream'
export const RECONNECT_BASE_MS = 1000
export const RECONNECT_MAX_MS = 30_000

export type StreamEvent = {
  type:
    | 'order.created'
    | 'order.status_changed'
    | 'order.items_sent'
    | 'menu.availability'
    | 'venue.status'
    | 'alert.raised'
    | 'print.failed'
    | 'table.called'
    | 'resync'
  data?: unknown
}

const EVENT_TYPES: readonly string[] = [
  'order.created',
  'order.status_changed',
  'order.items_sent',
  'menu.availability',
  'venue.status',
  'alert.raised',
  'print.failed',
  'table.called',
  'resync',
]

/** The wait before attempt `attempt` (counted from 0): doubles each time, up to a cap. */
/** What to tell the owner about a low_rating alert, or undefined for any other event. */
export function lowRatingText(event: StreamEvent): string | undefined {
  if (event.type !== 'alert.raised' || typeof event.data !== 'object' || event.data === null) return
  const { kind, number, rating } = event.data as Record<string, unknown>
  if (kind !== 'low_rating' || typeof number !== 'number' || typeof rating !== 'number') return
  return `El pedido #${number} ha recibido una valoración de ${rating} de 5.`
}

export function reconnectDelay(attempt: number): number {
  return Math.min(RECONNECT_BASE_MS * 2 ** attempt, RECONNECT_MAX_MS)
}

type RawMessage = { type?: unknown; at?: unknown; data?: unknown }

function parse(data: unknown): RawMessage | undefined {
  if (typeof data !== 'string') return undefined
  try {
    const message: unknown = JSON.parse(data)
    return typeof message === 'object' && message !== null ? (message as RawMessage) : undefined
  } catch {
    return undefined
  }
}

function readEvent(message: RawMessage | undefined): StreamEvent | undefined {
  const type = message?.type
  if (typeof type !== 'string' || !EVENT_TYPES.includes(type)) return undefined
  const event = { type } as StreamEvent
  if (message?.data !== undefined) event.data = message.data
  return event
}

/** The address of the stream on this page's host, with the WebSocket scheme. */
export function defaultStreamUrl(): string {
  const url = new URL(STREAM_PATH, window.location.href)
  url.protocol = url.protocol.replace(/^http/, 'ws')
  return url.toString()
}

type SocketLike = {
  close: () => void
  onmessage: ((event: MessageEvent) => void) | null
  onopen: ((event: Event) => void) | null
  onclose: ((event: CloseEvent) => void) | null
}

type SocketConstructor = new (url: string) => SocketLike

export type StreamOptions = {
  url?: string
  onEvent: (event: StreamEvent) => void
  /** Told true when the socket opens and false when it drops, until the stream is stopped. */
  onStatus?: (online: boolean) => void
  SocketImpl?: SocketConstructor
}

/**
 * Opens the stream and returns the stop. A stopped stream never reconnects. A reopened stream sends
 * the time of the last message it got; the server answers with a resync so the page reloads.
 * The browser going offline closes the socket at once, and coming back online reopens it without waiting.
 */
export function connectConsoleStream({
  url,
  onEvent,
  onStatus = () => {},
  SocketImpl = WebSocket as unknown as SocketConstructor,
}: StreamOptions): () => void {
  const address = url ?? defaultStreamUrl()
  let socket: SocketLike | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let attempt = 0
  let stopped = false
  let since: string | null = null

  const schedule = () => {
    timer = setTimeout(() => {
      timer = undefined
      open()
    }, reconnectDelay(attempt))
    attempt += 1
  }

  const open = () => {
    const next = new SocketImpl(
      since === null ? address : `${address}?since=${encodeURIComponent(since)}`,
    )
    socket = next
    next.onopen = () => {
      if (!stopped) onStatus(true)
    }
    next.onmessage = (message) => {
      attempt = 0
      const parsed = parse(message.data)
      if (typeof parsed?.at === 'string') since = parsed.at
      const event = readEvent(parsed)
      if (event) onEvent(event)
    }
    next.onclose = () => {
      socket = null
      since ??= new Date().toISOString()
      if (stopped) return
      onStatus(false)
      schedule()
    }
  }

  const goOffline = () => {
    if (stopped || socket === null) return
    const old = socket
    socket = null
    old.onclose = null
    old.onmessage = null
    old.close()
    since ??= new Date().toISOString()
    onStatus(false)
    schedule()
  }

  const comeOnline = () => {
    if (stopped || timer === undefined) return
    clearTimeout(timer)
    timer = undefined
    attempt = 0
    open()
  }

  window.addEventListener('offline', goOffline)
  window.addEventListener('online', comeOnline)
  open()

  return () => {
    if (stopped) return
    stopped = true
    window.removeEventListener('offline', goOffline)
    window.removeEventListener('online', comeOnline)
    clearTimeout(timer)
    const current = socket
    socket = null
    current?.close()
  }
}
