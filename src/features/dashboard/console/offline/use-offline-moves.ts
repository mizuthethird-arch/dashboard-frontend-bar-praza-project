import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { addMove, readMoves, sendMoves, type QueuedMove, type SyncReport } from './queue'

export const RETRY_SECONDS = 10

/** The taps waiting for the network: keeps them on the tablet, sends them again and says how it went. */
export function useOfflineMoves(online: boolean, onSynced: () => void) {
  const [pending, setPending] = useState<QueuedMove[]>([])
  const [report, setReport] = useState<SyncReport | null>(null)
  const [seconds, setSeconds] = useState(RETRY_SECONDS)
  const sending = useRef(false)

  const refresh = async () => setPending(await readMoves().catch(() => []))

  const send = async () => {
    if (sending.current) return
    sending.current = true
    try {
      const result = await sendMoves()
      if (result.applied + result.conflicts.length > 0) {
        setReport(result)
        onSynced()
      }
    } catch {
      // Still without network: the taps stay in the queue for the next try.
    } finally {
      await refresh()
      setSeconds(RETRY_SECONDS)
      sending.current = false
    }
  }

  const keep = async (move: QueuedMove) => {
    await addMove(move)
    setReport(null)
    await refresh()
  }

  const tick = useEffectEvent(() => {
    if (seconds > 1) setSeconds(seconds - 1)
    else void send()
  })
  const sendNow = useEffectEvent(() => void send())
  const hasPending = pending.length > 0

  useEffect(() => {
    readMoves().then(setPending, () => {})
  }, [])

  useEffect(() => {
    if (!hasPending) return
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [hasPending])

  useEffect(() => {
    if (!online || !hasPending) return
    const soon = setTimeout(sendNow)
    return () => clearTimeout(soon)
  }, [online, hasPending])

  return { pending, report, seconds, keep, send, dismiss: () => setReport(null) }
}
