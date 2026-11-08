// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createRef } from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ForgetDeviceView } from './ForgetDeviceView'

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

function answer(response: Response | (() => Promise<Response>)) {
  const fetchMock = vi.fn<typeof fetch>(async () =>
    typeof response === 'function' ? response() : response.clone(),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement

function renderForget(props: Partial<Parameters<typeof ForgetDeviceView>[0]> = {}) {
  const onCancel = vi.fn()
  const onNotify = vi.fn()
  const onForgotten = vi.fn()
  render(
    <ForgetDeviceView
      headingRef={createRef()}
      onCancel={onCancel}
      onNotify={onNotify}
      onForgotten={onForgotten}
      {...props}
    />,
  )
  return { onCancel, onNotify, onForgotten }
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('ForgetDeviceView', () => {
  it('draws the question, the consequence, the forget button and Cancelar', () => {
    renderForget()

    expect(
      screen.getByRole('heading', { level: 1, name: '¿Olvidar este dispositivo?' }),
    ).toBeTruthy()
    expect(
      screen.getByText('La próxima vez tendrás que entrar con email y contraseña.'),
    ).toBeTruthy()
    expect(button('Olvidar dispositivo')).toBeTruthy()
    expect(button('Cancelar')).toBeTruthy()
  })

  it('Cancelar asks the page to go back and sends nothing', () => {
    const fetchMock = answer(json(204))
    const { onCancel } = renderForget()

    fireEvent.click(button('Cancelar'))

    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('deletes the device and tells the page it is forgotten', async () => {
    const fetchMock = answer(new Response(null, { status: 204 }))
    const { onForgotten, onNotify } = renderForget()

    fireEvent.click(button('Olvidar dispositivo'))

    await waitFor(() => expect(onForgotten).toHaveBeenCalledTimes(1))
    expect(fetchMock.mock.calls[0][1]?.method).toBe('DELETE')
    expect(onNotify).not.toHaveBeenCalled()
  })

  it.each([401, 404])('counts a %i answer as a device that is already gone', async (status) => {
    answer(json(status))
    const { onForgotten } = renderForget()

    fireEvent.click(button('Olvidar dispositivo'))

    await waitFor(() => expect(onForgotten).toHaveBeenCalledTimes(1))
  })

  it('says so in the toast when the API refuses, and stays on the view', async () => {
    answer(json(500))
    const { onNotify, onForgotten } = renderForget()

    fireEvent.click(button('Olvidar dispositivo'))

    await waitFor(() =>
      expect(onNotify).toHaveBeenCalledWith(
        'No pudimos olvidar este dispositivo. Inténtalo de nuevo.',
      ),
    )
    expect(onForgotten).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: '¿Olvidar este dispositivo?' })).toBeTruthy()
  })

  it('says so in the toast when the API cannot be reached', async () => {
    answer(() => Promise.reject(new TypeError('Failed to fetch')))
    const { onNotify, onForgotten } = renderForget()

    fireEvent.click(button('Olvidar dispositivo'))

    await waitFor(() => expect(onNotify).toHaveBeenCalled())
    expect(onForgotten).not.toHaveBeenCalled()
  })

  it('shows that it is working, and cannot be cancelled meanwhile', async () => {
    answer(() => new Promise<Response>(() => {}))
    renderForget()

    fireEvent.click(button('Olvidar dispositivo'))

    expect(await screen.findByText('Olvidando dispositivo…')).toBeTruthy()
    expect(button('Cancelar').disabled).toBe(true)
    expect(button('Olvidar dispositivo').disabled).toBe(true)
  })

  it('sends one request however many times the button is pressed', async () => {
    const fetchMock = answer(new Response(null, { status: 204 }))
    renderForget()

    const forget = button('Olvidar dispositivo')
    fireEvent.click(forget)
    fireEvent.click(forget)

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
  })

  it('gives focus back to the forget button after a refusal', async () => {
    answer(json(500))
    const { onNotify } = renderForget()

    fireEvent.click(button('Olvidar dispositivo'))

    await waitFor(() => expect(onNotify).toHaveBeenCalled())
    await waitFor(() => expect(document.activeElement).toBe(button('Olvidar dispositivo')))
  })

  it('gives the forget button the same hover and press as the other actions', () => {
    renderForget()

    const cancel = button('Cancelar').className
    const forget = button('Olvidar dispositivo').className

    expect(cancel).toMatch(/hover:bg-ink/)
    expect(cancel).toMatch(/active:bg-ink/)
    expect(forget).toMatch(/hover:bg-action-invert/)
    expect(forget).toMatch(/active:bg-action-invert/)
    expect(forget).toMatch(/active:translate-/)
  })
})
