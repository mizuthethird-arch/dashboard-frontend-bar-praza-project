// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { DataTable } from './DataTable'

afterEach(cleanup)

function renderTable(fits?: boolean) {
  render(
    <DataTable headings={['Artículo', 'Cantidad']} fits={fits}>
      <tr>
        <td>Pulpo</td>
        <td>2 kg</td>
      </tr>
    </DataTable>,
  )
  return screen.getByRole('table')
}

describe('DataTable', () => {
  it('carries the headings as labels for the phone cards', () => {
    const table = renderTable()
    expect(table.hasAttribute('data-phone-cards')).toBe(true)
    expect(table.style.getPropertyValue('--h1')).toBe('"Artículo"')
    expect(table.style.getPropertyValue('--h2')).toBe('"Cantidad"')
  })

  it('stays a table on the phone when it fits', () => {
    const table = renderTable(true)
    expect(table.hasAttribute('data-phone-cards')).toBe(false)
    expect(table.style.getPropertyValue('--h1')).toBe('')
  })
})
