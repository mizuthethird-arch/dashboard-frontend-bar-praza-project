// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { SwitchPersonScreen, type SwitchablePerson } from './SwitchPersonScreen'

const PEOPLE: SwitchablePerson[] = [
  { id: 'staff-iria', displayName: 'Iria', roleLabel: 'Sala y barra' },
  { id: 'staff-uxia', displayName: 'Uxía', roleLabel: 'Cocina' },
]

function renderScreen(people: SwitchablePerson[] = PEOPLE) {
  const onPick = vi.fn()
  const onOtherPerson = vi.fn()
  const headingRef = { current: null }
  render(
    <SwitchPersonScreen
      currentName="Iria"
      people={people}
      onPick={onPick}
      onOtherPerson={onOtherPerson}
      headingRef={headingRef}
    />,
  )
  return { onPick, onOtherPerson, headingRef }
}

afterEach(() => {
  cleanup()
})

describe('SwitchPersonScreen', () => {
  it('draws the design heading, the eyebrow and the note about open orders', () => {
    renderScreen()

    expect(screen.getByText('Tablet compartida')).toBeTruthy()
    expect(screen.getByRole('heading', { name: '¿Quién eres?' })).toBeTruthy()
    expect(
      screen.getByText(
        'Toca tu nombre y escribe tu PIN. Lo que estuviera abierto queda guardado a nombre de Iria.',
      ),
    ).toBeTruthy()
  })

  it('moves focus to the heading when it arrives', () => {
    const { headingRef } = renderScreen()

    expect(document.activeElement).toBe(headingRef.current)
  })

  it('shows each person with the role under the name', () => {
    renderScreen()

    expect(screen.getByRole('button', { name: 'Iria Sala y barra' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Uxía Cocina' })).toBeTruthy()
  })

  it('picks the person whose name is pressed', () => {
    const { onPick } = renderScreen()

    fireEvent.click(screen.getByRole('button', { name: 'Uxía Cocina' }))

    expect(onPick).toHaveBeenCalledWith(PEOPLE[1])
  })

  it('offers another person, by email', () => {
    const { onOtherPerson } = renderScreen()

    fireEvent.click(screen.getByRole('button', { name: 'Otra persona Entrar con correo' }))

    expect(onOtherPerson).toHaveBeenCalledTimes(1)
  })

  it('shows only the other-person choice when no one else is listed', () => {
    renderScreen([])

    expect(screen.queryAllByRole('button', { name: /Sala|Cocina/ })).toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Otra persona Entrar con correo' })).toBeTruthy()
  })

  it('draws a hostile name as plain text, never as markup', () => {
    const { container } = renderScreen([
      { id: 'staff-x', displayName: '<img src=x onerror=alert(1)>', roleLabel: 'Cocina' },
    ])

    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeTruthy()
  })
})
