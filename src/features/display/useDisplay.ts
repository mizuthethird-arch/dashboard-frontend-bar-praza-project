import { useEffect, useState } from 'react'
import type { connectConsoleStream } from '../dashboard/console-stream'
import { loadDisplay, wakeDisplay, type DisplayBoard } from './display-api'

export type Connect = (handlers: Parameters<typeof connectConsoleStream>[0]) => () => void

const POLL_MS = 30_000
const EMPTY: DisplayBoard = { preparing: [], ready: [] }

/** Keeps the numbers of the TV up to date, live and every 30 seconds. An answer older than the newest request is ignored. */
export function useDisplay(connect: Connect) {
  const [board, setBoard] = useState(EMPTY)
  const [status, setStatus] = useState<'ok' | 'unpaired' | 'failed'>('ok')

  useEffect(() => {
    let lastWake = 0
    let lastLoad = 0
    let stopStream: (() => void) | undefined

    const load = async () => {
      const request = ++lastLoad
      const next = await loadDisplay()
      if (next && request === lastLoad) setBoard(next)
    }

    const disconnect = () => {
      lastLoad += 1
      stopStream?.()
      stopStream = undefined
    }

    const sync = async () => {
      const request = ++lastWake
      const result = await wakeDisplay()
      if (request !== lastWake) return
      setStatus(result)
      if (result === 'unpaired') {
        disconnect()
        setBoard(EMPTY)
      }
      if (result === 'ok') {
        stopStream ??= connect({
          onEvent: ({ type }) => {
            if (type === 'order.status_changed' || type === 'resync') void load()
          },
          onStatus: (online) => {
            if (!online) setStatus('failed')
            void sync()
          },
        })
        await load()
      }
    }

    void sync()
    const timer = setInterval(() => void sync(), POLL_MS)
    return () => {
      clearInterval(timer)
      lastWake += 1
      disconnect()
    }
  }, [connect])

  return { board, status }
}
