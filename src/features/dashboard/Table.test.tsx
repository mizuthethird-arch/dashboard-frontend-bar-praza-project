// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { Table } from './Table'

afterEach(cleanup)

describe('Table', () => {
  it('carries the headings as labels for the phone cards', () => {
    render(
      <Table label="Reservas" headings={['Nombre', 'Hora', '']}>
        <tr>
          <td>Uxía</td>
          <td>21:30</td>
          <td>Ver</td>
        </tr>
      </Table>,
    )
    const table = screen.getByRole('table', { name: 'Reservas' })
    expect(table.hasAttribute('data-phone-cards')).toBe(true)
    expect(table.style.getPropertyValue('--h1')).toBe('"Nombre"')
    expect(table.style.getPropertyValue('--h2')).toBe('"Hora"')
    expect(table.style.getPropertyValue('--h3')).toBe('""')
    expect(screen.getByRole('columnheader', { name: 'Acciones' })).toBeTruthy()
  })
})
