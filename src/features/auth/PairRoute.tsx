import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { PairedView, PairEntryView } from './PairViews'
import { noticeFor, type PairNotice } from './pair-messages'
import { codeFromHash, PAIR_CODE_LENGTH, pairDevice } from './pair'
import { usePinKeyboard } from './pin-keyboard'
import { DISPLAY_ROUTE } from './routes'

/**
 * The code lives in this view's state only: never stored or logged. A pairing link brings it in
 * the address fragment; it is taken out of the address at once and sent.
 */
export function PairRoute() {
  const navigate = useNavigate()
  const [digits, setDigits] = useState('')
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState<PairNotice>()
  const [deviceName, setDeviceName] = useState<string>()
  // Set at once when a code is sent, so a key pressed before the render still sends nothing more.
  const inFlight = useRef(false)

  // A rate limit counts down one second at a time, then the keys come back on their own.
  useEffect(() => {
    if (notice?.kind !== 'cooling') return
    const timer = setTimeout(
      () =>
        setNotice(
          notice.seconds > 1 ? { kind: 'cooling', seconds: notice.seconds - 1 } : undefined,
        ),
      1000,
    )
    return () => clearTimeout(timer)
  }, [notice])

  const keysOff = pending || notice?.kind === 'cooling' || deviceName !== undefined
  const blocked = () => inFlight.current || keysOff

  const submit = async (code: string) => {
    inFlight.current = true
    setPending(true)
    setNotice(undefined)
    const outcome = await pairDevice(code)
    inFlight.current = false
    setPending(false)
    setDigits('')
    if (outcome.ok && outcome.isDisplay) return navigate(DISPLAY_ROUTE, { replace: true })
    if (outcome.ok) return setDeviceName(outcome.deviceName)
    setNotice(noticeFor(outcome))
  }

  // Each refusal empties the boxes; the next digit clears the message and starts again.
  const press = (key: string) => {
    if (blocked()) return
    setNotice(undefined)
    if (key === 'back') return setDigits(digits.slice(0, -1))
    const next = digits + key
    setDigits(next)
    if (next.length === PAIR_CODE_LENGTH) void submit(next)
  }

  usePinKeyboard(press, deviceName === undefined)

  const openLink = useEffectEvent(() => {
    const code = codeFromHash(window.location.hash)
    if (window.location.hash !== '') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
    }
    if (code !== null && !inFlight.current) void submit(code)
  })
  useEffect(() => openLink(), [])

  // A paste takes its digits, spaces and dashes left out, and sends the first six.
  useLayoutEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      if (blocked()) return
      const typed = (event.clipboardData?.getData('text') ?? '')
        .replace(/\D/g, '')
        .slice(0, PAIR_CODE_LENGTH)
      if (typed === '') return
      event.preventDefault()
      setNotice(undefined)
      setDigits(typed)
      if (typed.length === PAIR_CODE_LENGTH) void submit(typed)
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  })

  if (deviceName !== undefined) return <PairedView deviceName={deviceName} />
  return (
    <PairEntryView
      digits={digits}
      pending={pending}
      notice={notice}
      keysOff={keysOff}
      onKey={press}
      onRetry={() => setNotice(undefined)}
    />
  )
}
