// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { keepFocusInside } from './focus-trap'

afterEach(cleanup)

function renderPanel(content: React.ReactNode) {
  render(
    <div role="dialog" aria-label="Panel" tabIndex={-1} onKeyDown={keepFocusInside}>
      {content}
    </div>,
  )
  return screen.getByRole('dialog', { name: 'Panel' })
}

describe('the focus trap', () => {
  it('wraps Tab from a last link to the first control', () => {
    const panel = renderPanel(
      <>
        <button type="button">Primero</button>
        <a href="/fin">Último</a>
      </>,
    )
    screen.getByRole('link', { name: 'Último' }).focus()

    fireEvent.keyDown(panel, { key: 'Tab' })

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Primero' }))
  })

  it('wraps Shift+Tab from the first control to a last link', () => {
    const panel = renderPanel(
      <>
        <button type="button">Primero</button>
        <a href="/fin">Último</a>
      </>,
    )
    screen.getByRole('button', { name: 'Primero' }).focus()

    fireEvent.keyDown(panel, { key: 'Tab', shiftKey: true })

    expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Último' }))
  })

  it('does nothing when there is nothing to focus', () => {
    const panel = renderPanel(<p>Solo texto</p>)

    fireEvent.keyDown(panel, { key: 'Tab' })

    expect(document.activeElement).toBe(document.body)
  })
})
