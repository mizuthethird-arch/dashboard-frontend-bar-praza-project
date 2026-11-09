// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { LoginPage } from './LoginPage'

const accept = async () => ({ ok: true as const })
const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })
const panel = () => document.querySelector('[data-panel]') as HTMLElement
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement
const boxes = () =>
  screen
    .getAllByRole('textbox')
    .filter((el) => el.getAttribute('aria-label')?.startsWith('Dígito ')) as HTMLInputElement[]
const values = () => boxes().map((box) => box.value)
const SLOW = { timeout: 8000 }

async function openCodeScreen() {
  render(<LoginPage authenticate={accept} onSignedIn={vi.fn()} />)
  fireEvent.click(button('Continuar con correo'))
  await waitFor(() => expect(panel().dataset.panel).toBe('email'), SLOW)
  fireEvent.click(button('Entrar con un enlace por email'))
  await waitFor(() => expect(panel().dataset.panel).toBe('magic'), SLOW)
  fireEvent.change(document.querySelector('input[name="email"]') as HTMLInputElement, {
    target: { value: 'ana@praza.es' },
  })
  fireEvent.click(button('Enviar enlace mágico'))
  await waitFor(() => expect(panel().dataset.panel).toBe('sent'), SLOW)
  await waitFor(() => expect(document.activeElement?.tagName).toBe('H1'), SLOW)
}

const paste = (box: HTMLInputElement, text: string) =>
  fireEvent.paste(box, { clipboardData: { getData: () => text } })

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) =>
      String(input).endsWith('/magic-link') ? json(202) : json(404),
    ),
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the six boxes', () => {
  it('a digit moves the focus on to the next box', async () => {
    await openCodeScreen()

    fireEvent.change(boxes()[0], { target: { value: '4' } })

    expect(values()[0]).toBe('4')
    expect(document.activeElement).toBe(boxes()[1])
  })

  it('a letter is not kept in a box', async () => {
    await openCodeScreen()

    fireEvent.change(boxes()[0], { target: { value: 'a' } })

    expect(values()[0]).toBe('')
  })

  it('typing over a filled box keeps the last digit typed', async () => {
    await openCodeScreen()
    fireEvent.change(boxes()[0], { target: { value: '4' } })

    fireEvent.change(boxes()[0], { target: { value: '45' } })

    expect(values()[0]).toBe('5')
  })

  it('clearing a box empties it', async () => {
    await openCodeScreen()
    fireEvent.change(boxes()[0], { target: { value: '4' } })

    fireEvent.change(boxes()[0], { target: { value: '' } })

    expect(values()[0]).toBe('')
  })

  it('Backspace in an empty box moves the focus back to the box before', async () => {
    await openCodeScreen()

    fireEvent.keyDown(boxes()[2], { key: 'Backspace' })

    expect(document.activeElement).toBe(boxes()[1])
  })

  it('Backspace in the first empty box does nothing', async () => {
    await openCodeScreen()

    boxes()[0].focus()

    fireEvent.keyDown(boxes()[0], { key: 'Backspace' })

    expect(document.activeElement).toBe(boxes()[0])
  })

  it('a pasted code fills the boxes from the one pasted into, keeping only digits', async () => {
    await openCodeScreen()

    paste(boxes()[0], '12 34-56')

    expect(values()).toEqual(['1', '2', '3', '4', '5', '6'])
  })

  it('a paste into a later box fills what fits and stops at the last box', async () => {
    await openCodeScreen()

    paste(boxes()[4], '789')

    expect(values()).toEqual(['', '', '', '', '7', '8'])
  })

  it('a code typed in a box after a pasted code is kept as typed', async () => {
    await openCodeScreen()
    paste(boxes()[0], '12345')

    fireEvent.change(boxes()[5], { target: { value: '9' } })

    expect(values()).toEqual(['1', '2', '3', '4', '5', '9'])
  })

  it('a paste with no digits changes nothing', async () => {
    await openCodeScreen()

    paste(boxes()[0], 'abc')

    expect(values()).toEqual(['', '', '', '', '', ''])
  })
})
