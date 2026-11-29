// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { SwitchPinScreen } from './SwitchPinScreen'
import type { SwitchOutcome } from './switch-person'

const UNAVAILABLE = 'No pudimos cambiar de persona. Inténtalo de nuevo.'

type Submit = (pin: string) => Promise<SwitchOutcome>

function renderScreen(submit: Submit) {
  const handlers = {
    submit: vi.fn(submit),
    onSwitched: vi.fn(),
    onBack: vi.fn(),
    onSessionEnded: vi.fn(),
    onEmail: vi.fn(),
  }
  const headingRef = { current: null }
  render(<SwitchPinScreen name="Uxía" headingRef={headingRef} {...handlers} />)
  return { ...handlers, headingRef }
}

function typePin(pin: string) {
  for (const digit of pin) fireEvent.click(screen.getByRole('button', { name: digit }))
}

function keysDisabled() {
  return ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].every(
    (digit) => (screen.getByRole('button', { name: digit }) as HTMLButtonElement).disabled,
  )
}

const answer =
  (outcome: SwitchOutcome): Submit =>
  async () =>
    outcome

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('SwitchPinScreen', () => {
  it('draws the greeting, the four boxes and the keypad', () => {
    renderScreen(answer({ ok: true }))

    expect(screen.getByRole('heading', { name: 'Hola, Uxía' })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'PIN' }).children).toHaveLength(4)
    expect(screen.getByRole('button', { name: 'Borrar' })).toBeTruthy()
  })

  it('moves focus to the greeting when it arrives', () => {
    const { headingRef } = renderScreen(answer({ ok: true }))

    expect(document.activeElement).toBe(headingRef.current)
  })

  it('does not check the PIN before the fourth digit', () => {
    const { submit } = renderScreen(answer({ ok: true }))

    typePin('246')

    expect(submit).not.toHaveBeenCalled()
  })

  it('checks the PIN once the fourth digit is in and moves on when it is right', async () => {
    const { submit, onSwitched } = renderScreen(answer({ ok: true }))

    typePin('2468')

    expect(submit).toHaveBeenCalledWith('2468')
    await vi.waitFor(() => expect(onSwitched).toHaveBeenCalledTimes(1))
  })

  it('tells how many attempts are left after a wrong PIN', async () => {
    renderScreen(answer({ ok: false, kind: 'wrong', attemptsLeft: 2 }))

    typePin('1111')

    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toBe('PIN incorrecto. Te quedan 2 intentos.')
  })

  it('says the last attempt is the last one', async () => {
    renderScreen(answer({ ok: false, kind: 'wrong', attemptsLeft: 1 }))

    typePin('1111')

    expect(await screen.findByText('PIN incorrecto. Te queda 1 intento.')).toBeTruthy()
  })

  it('clears the wrong-PIN message and starts again on the next digit', async () => {
    const { submit } = renderScreen(answer({ ok: false, kind: 'wrong', attemptsLeft: 2 }))
    typePin('1111')
    await screen.findByRole('alert')

    typePin('2')

    expect(screen.queryByRole('alert')).toBeNull()
    typePin('468')
    expect(submit).toHaveBeenLastCalledWith('2468')
  })

  it('shows the lock with the time left and turns the keys off', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-29T21:00:00.000Z'))
    const until = new Date('2026-11-29T21:04:52.000Z')
    renderScreen(answer({ ok: false, kind: 'locked', lockedUntil: until }))

    typePin('1111')

    expect(await screen.findByText('PIN bloqueado')).toBeTruthy()
    expect(screen.getByText(/Vuelve a probar en 4:52/)).toBeTruthy()
    expect(keysDisabled()).toBe(true)
  })

  it('lifts the lock by itself once its end time has passed', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    vi.setSystemTime(new Date('2026-11-29T21:00:00.000Z'))
    renderScreen(
      answer({
        ok: false,
        kind: 'locked',
        lockedUntil: new Date('2026-11-29T21:00:02.000Z'),
      }),
    )
    typePin('1111')
    await act(async () => {})
    expect(screen.getByText('PIN bloqueado')).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(3000)
    })

    expect(screen.queryByText('PIN bloqueado')).toBeNull()
    expect(keysDisabled()).toBe(false)
  })

  it('keeps a lock with no end time and its keys off', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    renderScreen(answer({ ok: false, kind: 'locked', lockedUntil: null }))
    typePin('1111')
    await act(async () => {})

    act(() => {
      vi.advanceTimersByTime(2000)
    })

    expect(screen.getByText('Demasiados intentos. Entra con tu correo.')).toBeTruthy()
    expect(keysDisabled()).toBe(true)
  })

  it('offers the email sign-in from the lock', async () => {
    const { onEmail } = renderScreen(answer({ ok: false, kind: 'locked', lockedUntil: null }))
    typePin('1111')

    fireEvent.click(await screen.findByRole('button', { name: 'Entrar con correo' }))

    expect(onEmail).toHaveBeenCalledTimes(1)
  })

  it('counts a rate limit down and turns the keys back on when it ends', async () => {
    vi.useFakeTimers()
    renderScreen(answer({ ok: false, kind: 'rate-limited', retryAfterSeconds: 2 }))
    typePin('1111')
    await act(async () => {})

    expect(screen.getByText('Demasiados intentos. Vuelve a intentarlo en 2 s.')).toBeTruthy()
    expect(keysDisabled()).toBe(true)

    for (let second = 0; second < 2; second += 1) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000)
      })
    }

    expect(screen.queryByText(/Vuelve a intentarlo/)).toBeNull()
    expect(keysDisabled()).toBe(false)
  })

  it('reports a session that has ended, so the page can send the visitor to sign in', async () => {
    const { onSessionEnded } = renderScreen(answer({ ok: false, kind: 'session-ended' }))

    typePin('1111')

    await vi.waitFor(() => expect(onSessionEnded).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows a fixed message and clears the boxes when the switch failed', async () => {
    renderScreen(answer({ ok: false, kind: 'failed' }))

    typePin('1111')

    expect((await screen.findByRole('alert')).textContent).toBe(UNAVAILABLE)
    expect(
      screen.getByRole('group', { name: 'PIN' }).querySelectorAll('.rounded-full'),
    ).toHaveLength(0)
  })

  it('shows the check and ignores more digits while the PIN is being checked', async () => {
    const { submit } = renderScreen(() => new Promise<SwitchOutcome>(() => {}))

    typePin('1111')
    expect(await screen.findByText('Comprobando PIN…')).toBeTruthy()
    expect(keysDisabled()).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: '2' }))

    expect(submit).toHaveBeenCalledTimes(1)
  })

  it('goes back to the people list from the back link', () => {
    const { onBack } = renderScreen(answer({ ok: true }))

    fireEvent.click(screen.getByRole('button', { name: /Volver/ }))

    expect(onBack).toHaveBeenCalledTimes(1)
  })

  it('takes digits and Backspace from the physical keyboard', async () => {
    const { submit } = renderScreen(answer({ ok: true }))

    for (const key of ['1', '2', 'Backspace', '3', '4', '5', '6']) {
      fireEvent.keyDown(document, { key })
    }

    expect(submit).toHaveBeenCalledWith('1345')
  })
})
