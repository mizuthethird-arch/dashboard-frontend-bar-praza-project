/**
 * The live feed of the bar: one WebSocket, reopened with a back-off after each drop. The page gets
 * only the event name; the payload is never passed on, so the page refetches what it shows.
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
    | 'resync'
}

const EVENT_TYPES: readonly string[] = [
  'order.created',
  'order.status_changed',
  'order.items_sent',
  'menu.availability',
  'venue.status',
  'resync',
]

/** The wait before attempt `attempt` (counted from 0): doubles each time, up to a cap. */
export function reconnectDelay(attempt: number): number {
  return Math.min(RECONNECT_BASE_MS * 2 ** attempt, RECONNECT_MAX_MS)
}

type RawMessage = { type?: unknown; at?: unknown }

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
  return typeof type === 'string' && EVENT_TYPES.includes(type)
    ? ({ type } as StreamEvent)
    : undefined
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
  onclose: ((event: CloseEvent) => void) | null
}

type SocketConstructor = new (url: string) => SocketLike

export type StreamOptions = {
  url?: string
  onEvent: (event: StreamEvent) => void
  SocketImpl?: SocketConstructor
}

/**
 * Opens the stream and returns the stop. A stopped stream never reconnects. A reopened stream sends
 * the time of the last message it got; the server answers with a resync so the page reloads.
 */
export function connectConsoleStream({
  url,
  onEvent,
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
      if (!stopped) schedule()
    }
  }

  open()

  return () => {
    if (stopped) return
    stopped = true
    clearTimeout(timer)
    const current = socket
    socket = null
    current?.close()
  }
}
