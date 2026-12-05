/**
 * The live feed of the bar: one WebSocket, reopened with a back-off after each drop. The page gets
 * only the event name; the payload is never passed on, so the page refetches what it shows.
 */

export const STREAM_PATH = '/api/v1/console/stream'
export const RECONNECT_BASE_MS = 1000
export const RECONNECT_MAX_MS = 30_000

export type StreamEvent = {
  type: 'order.created' | 'order.status_changed' | 'menu.availability' | 'venue.status' | 'resync'
}

const EVENT_TYPES: readonly string[] = [
  'order.created',
  'order.status_changed',
  'menu.availability',
  'venue.status',
  'resync',
]

/** The wait before attempt `attempt` (counted from 0): doubles each time, up to a cap. */
export function reconnectDelay(attempt: number): number {
  return Math.min(RECONNECT_BASE_MS * 2 ** attempt, RECONNECT_MAX_MS)
}

function readEvent(data: unknown): StreamEvent | undefined {
  if (typeof data !== 'string') return undefined
  try {
    const message: unknown = JSON.parse(data)
    const type =
      typeof message === 'object' && message !== null
        ? (message as { type?: unknown }).type
        : undefined
    return typeof type === 'string' && EVENT_TYPES.includes(type)
      ? ({ type } as StreamEvent)
      : undefined
  } catch {
    return undefined
  }
}

/** The address of the stream on this page's host, with the WebSocket scheme. */
export function defaultStreamUrl(): string {
  const url = new URL(STREAM_PATH, window.location.href)
  url.protocol = url.protocol.replace(/^http/, 'ws')
  return url.toString()
}

type SocketLike = {
  close: () => void
  onopen: ((event: Event) => void) | null
  onmessage: ((event: MessageEvent) => void) | null
  onclose: ((event: CloseEvent) => void) | null
}

type SocketConstructor = new (url: string) => SocketLike

export type StreamOptions = {
  url?: string
  onEvent: (event: StreamEvent) => void
  SocketImpl?: SocketConstructor
}

/** Opens the stream and returns the stop. A stopped stream never reconnects. */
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
  let dropped = false

  const schedule = () => {
    timer = setTimeout(() => {
      timer = undefined
      open()
    }, reconnectDelay(attempt))
    attempt += 1
  }

  const open = () => {
    const next = new SocketImpl(address)
    socket = next
    next.onopen = () => {
      /** Events sent while the feed was down are gone, so a reopened feed asks the page to reload. */
      if (dropped) onEvent({ type: 'resync' })
      dropped = false
    }
    next.onmessage = (message) => {
      attempt = 0
      const event = readEvent(message.data)
      if (event) onEvent(event)
    }
    next.onclose = () => {
      socket = null
      dropped = true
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
