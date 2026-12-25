// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  connectConsoleStream,
  defaultStreamUrl,
  RECONNECT_MAX_MS,
  reconnectDelay,
  type StreamEvent,
} from './console-stream'

class FakeSocket {
  static instances: FakeSocket[] = []
  onmessage: ((event: { data: unknown }) => void) | null = null
  onclose: (() => void) | null = null
  onopen: (() => void) | null = null
  closed = false
  readonly url: string
  constructor(url: string) {
    this.url = url
    FakeSocket.instances.push(this)
  }
  close() {
    this.closed = true
    this.onclose?.()
  }
  receive(data: unknown) {
    this.onmessage?.({ data: typeof data === 'string' ? data : JSON.stringify(data) })
  }
  drop() {
    this.onclose?.()
  }
}

const SocketImpl = FakeSocket as unknown as typeof WebSocket

const stops: (() => void)[] = []
const track = (options: Parameters<typeof connectConsoleStream>[0]) => {
  const stop = connectConsoleStream(options)
  stops.push(stop)
  return stop
}

afterEach(() => {
  stops.splice(0).forEach((stop) => stop())
  vi.useRealTimers()
  FakeSocket.instances = []
})

describe('the console stream', () => {
  it('passes the known events on and nothing else', () => {
    const received: StreamEvent[] = []
    const stop = track({
      url: 'wss://example.test/api/v1/console/stream',
      onEvent: (event) => received.push(event),
      SocketImpl,
    })
    const socket = FakeSocket.instances[0]

    socket.receive({ type: 'order.created', id: 'o-1' })
    socket.receive({ type: 'order.status_changed' })
    socket.receive({ type: 'menu.availability' })
    socket.receive({ type: 'venue.status' })
    socket.receive({ type: 'order.items_sent' })
    socket.receive({ type: 'alert.raised', data: { kind: 'late_order' } })
    socket.receive({ type: 'print.failed', data: { error: 'paper_out' } })
    socket.receive({ type: 'table.called', data: { table_label: '4', kind: 'bill' } })
    socket.receive({ type: 'session.revoked' })
    socket.receive({ type: '__proto__' })
    socket.receive({ nothing: true })

    expect(received).toEqual([
      { type: 'order.created' },
      { type: 'order.status_changed' },
      { type: 'menu.availability' },
      { type: 'venue.status' },
      { type: 'order.items_sent' },
      { type: 'alert.raised', data: { kind: 'late_order' } },
      { type: 'print.failed', data: { error: 'paper_out' } },
      { type: 'table.called', data: { table_label: '4', kind: 'bill' } },
    ])
    stop()
  })

  it('ignores a message that is not JSON, and one that is hostile markup', () => {
    const received: StreamEvent[] = []
    const stop = track({
      url: 'wss://example.test/s',
      onEvent: (event) => received.push(event),
      SocketImpl,
    })
    const socket = FakeSocket.instances[0]

    socket.receive('{not json')
    socket.receive('<img src=x onerror=alert(1)>')
    socket.receive({ type: '<img src=x onerror=alert(1)>' })
    socket.receive(null)

    expect(received).toEqual([])
    stop()
  })

  it('does not hand the event payload to the page, only its name', () => {
    const received: unknown[] = []
    const stop = track({
      url: 'wss://example.test/s',
      onEvent: (event) => received.push(event),
      SocketImpl,
    })

    FakeSocket.instances[0].receive({ type: 'order.created', token: 'abc', customer: 'Marcos' })

    expect(received).toEqual([{ type: 'order.created' }])
    stop()
  })

  it('reconnects after a drop, waiting longer each time up to a cap', () => {
    vi.useFakeTimers()
    const stop = track({
      url: 'wss://example.test/s',
      onEvent: () => {},
      SocketImpl,
    })

    FakeSocket.instances[0].drop()
    expect(FakeSocket.instances).toHaveLength(1)
    vi.advanceTimersByTime(reconnectDelay(0))
    expect(FakeSocket.instances).toHaveLength(2)

    FakeSocket.instances[1].drop()
    vi.advanceTimersByTime(reconnectDelay(1))
    expect(FakeSocket.instances).toHaveLength(3)

    expect(reconnectDelay(0)).toBeLessThan(reconnectDelay(1))
    expect(reconnectDelay(50)).toBe(RECONNECT_MAX_MS)
    stop()
  })

  it('starts the back-off again once a connection is open', () => {
    vi.useFakeTimers()
    const stop = track({
      url: 'wss://example.test/s',
      onEvent: () => {},
      SocketImpl,
    })
    FakeSocket.instances[0].drop()
    vi.advanceTimersByTime(reconnectDelay(0))
    FakeSocket.instances[1].receive({ type: 'venue.status' })

    FakeSocket.instances[1].drop()
    vi.advanceTimersByTime(reconnectDelay(0))

    expect(FakeSocket.instances).toHaveLength(3)
    stop()
  })

  it('reopens with the time of the last message, so the server answers with a reload hint', () => {
    vi.useFakeTimers()
    const received: StreamEvent[] = []
    const stop = track({
      url: 'wss://example.test/s',
      onEvent: (event) => received.push(event),
      SocketImpl,
    })
    expect(FakeSocket.instances[0].url).toBe('wss://example.test/s')
    FakeSocket.instances[0].receive({ type: 'venue.status', at: '2026-12-09T10:00:00.000Z' })

    FakeSocket.instances[0].drop()
    vi.advanceTimersByTime(reconnectDelay(0))
    expect(FakeSocket.instances[1].url).toBe(
      'wss://example.test/s?since=2026-12-09T10%3A00%3A00.000Z',
    )
    FakeSocket.instances[1].receive({ type: 'resync' })

    expect(received).toEqual([{ type: 'venue.status' }, { type: 'resync' }])
    stop()
  })

  it('reopens with the time of the drop when no message came before it', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-09T11:00:00.000Z'))
    const stop = track({
      url: 'wss://example.test/s',
      onEvent: () => {},
      SocketImpl,
    })
    FakeSocket.instances[0].drop()
    vi.advanceTimersByTime(reconnectDelay(0))
    expect(FakeSocket.instances[1].url).toBe(
      'wss://example.test/s?since=2026-12-09T11%3A00%3A00.000Z',
    )
    stop()
  })

  it('stops for good when stopped during a wait, even if the timer fires later', () => {
    vi.useFakeTimers()
    const stop = track({
      url: 'wss://example.test/s',
      onEvent: () => {},
      SocketImpl,
    })
    FakeSocket.instances[0].drop()

    stop()
    vi.advanceTimersByTime(RECONNECT_MAX_MS * 2)

    expect(FakeSocket.instances).toHaveLength(1)
  })

  it('a second stop does nothing and closes the socket once', () => {
    const stop = track({
      url: 'wss://example.test/s',
      onEvent: () => {},
      SocketImpl,
    })
    const socket = FakeSocket.instances[0]

    stop()
    stop()

    expect(socket.closed).toBe(true)
  })

  it('draws the wait from the same schedule every time', () => {
    expect(reconnectDelay(0)).toBe(1000)
    expect(reconnectDelay(1)).toBe(2000)
    expect(reconnectDelay(2)).toBe(4000)
  })
})

describe('the stream address', () => {
  it('is the stream path on this page host, with the WebSocket scheme', () => {
    expect(defaultStreamUrl()).toMatch(/^ws:\/\/[^/]+\/api\/v1\/console\/stream$/)
  })

  it('ignores a message that is valid JSON but not an object', () => {
    const received: StreamEvent[] = []
    const stop = track({
      url: 'wss://example.test/s',
      onEvent: (event) => received.push(event),
      SocketImpl,
    })

    FakeSocket.instances[0].receive('42')
    FakeSocket.instances[0].receive('"order.created"')

    expect(received).toEqual([])
    stop()
  })
})

describe('a message that is not text', () => {
  it('is ignored, with no event', () => {
    const received: StreamEvent[] = []
    const stop = track({
      url: 'wss://example.test/s',
      onEvent: (event) => received.push(event),
      SocketImpl,
    })

    FakeSocket.instances[0].onmessage?.({ data: { type: 'order.created' } })

    expect(received).toEqual([])
    stop()
  })
})

describe('the console stream data and connection state', () => {
  it('passes the data of an event on', () => {
    const received: StreamEvent[] = []
    track({
      url: 'wss://example.test/s',
      onEvent: (e) => received.push(e),
      SocketImpl,
    })

    FakeSocket.instances[0].receive({ type: 'order.created', data: { sound_cue: true } })

    expect(received).toEqual([{ type: 'order.created', data: { sound_cue: true } }])
  })

  it('tells when the socket opens and when it drops', () => {
    vi.useFakeTimers()
    const states: boolean[] = []
    const stop = track({
      url: 'wss://example.test/s',
      onEvent: () => {},
      onStatus: (online) => states.push(online),
      SocketImpl,
    })

    FakeSocket.instances[0].onopen?.()
    FakeSocket.instances[0].drop()
    vi.advanceTimersByTime(1000)
    FakeSocket.instances[1].onopen?.()
    stop()

    expect(states).toEqual([true, false, true])
  })
})

describe('the browser going offline and back online', () => {
  const open = (states: boolean[] = []) => {
    const stop = track({
      url: 'wss://example.test/s',
      onEvent: () => {},
      onStatus: (online) => states.push(online),
      SocketImpl,
    })
    FakeSocket.instances[0].onopen?.()
    return stop
  }

  it('tells offline at once and closes the socket, without waiting for the socket to notice', () => {
    vi.useFakeTimers()
    const states: boolean[] = []
    const stop = open(states)

    window.dispatchEvent(new Event('offline'))

    expect(states).toEqual([true, false])
    expect(FakeSocket.instances[0].closed).toBe(true)
    stop()
  })

  it('tells offline once when the socket drops after the browser did', () => {
    vi.useFakeTimers()
    const states: boolean[] = []
    const stop = open(states)

    window.dispatchEvent(new Event('offline'))
    FakeSocket.instances[0].drop()
    window.dispatchEvent(new Event('offline'))

    expect(states).toEqual([true, false])
    stop()
  })

  it('opens a new socket as soon as the browser is back online, with the time it went offline', () => {
    vi.useFakeTimers()
    const stop = open()

    window.dispatchEvent(new Event('offline'))
    window.dispatchEvent(new Event('online'))

    expect(FakeSocket.instances).toHaveLength(2)
    expect(FakeSocket.instances[1].url).toContain('?since=')
    vi.advanceTimersByTime(60_000)
    expect(FakeSocket.instances).toHaveLength(2)
    stop()
  })

  it('does nothing on online while a socket is open', () => {
    const stop = open()

    window.dispatchEvent(new Event('online'))

    expect(FakeSocket.instances).toHaveLength(1)
    stop()
  })

  it('ignores both events once stopped', () => {
    const states: boolean[] = []
    const stop = open(states)
    stop()

    window.dispatchEvent(new Event('offline'))
    window.dispatchEvent(new Event('online'))

    expect(states).toEqual([true])
    expect(FakeSocket.instances).toHaveLength(1)
  })
})
