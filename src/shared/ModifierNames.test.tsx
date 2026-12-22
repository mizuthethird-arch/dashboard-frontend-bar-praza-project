// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { ModifierNames } from './ModifierNames'

afterEach(cleanup)

describe('ModifierNames', () => {
  it('writes one line for each modifier, in order', () => {
    const { container } = render(<ModifierNames modifiers={[{ name: 'Dulce' }, { name: 'Pan' }]} />)
    expect(screen.getByText('+ Dulce')).toBeTruthy()
    expect(screen.getByText('+ Pan')).toBeTruthy()
    expect(container.textContent).toMatch(/Dulce.*Pan/)
  })

  it.each([[undefined], [[]]])('shows nothing for %j', (modifiers) => {
    const { container } = render(<ModifierNames modifiers={modifiers} />)
    expect(container.innerHTML).toBe('')
  })

  it('shows the same name twice and HTML as text', () => {
    const name = '<img src=x onerror=alert(1)>'
    const { container } = render(<ModifierNames modifiers={[{ name }, { name }]} />)
    expect(screen.getAllByText(`+ ${name}`)).toHaveLength(2)
    expect(container.querySelector('img')).toBeNull()
  })
})
