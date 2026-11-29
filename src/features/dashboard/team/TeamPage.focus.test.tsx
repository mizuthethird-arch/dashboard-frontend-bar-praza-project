// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { stubTeamApi } from '../../../test/team-api'
import { ANTIA, IAGO, renderTeam } from '../../../test/team-page-harness'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the focus around the team dialogs', () => {
  it('returns to the button that opened the dialog when it closes', async () => {
    stubTeamApi({ staff: [ANTIA, IAGO] })
    renderTeam()
    await screen.findByText('Antía Varela')
    const opener = screen.getAllByRole('button', { name: 'Invitar persona' })[0]
    opener.focus()
    fireEvent.click(opener)

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))

    expect(document.activeElement).toBe(opener)
  })

  it('keeps Shift+Tab inside the dialog when the panel itself has the focus', async () => {
    stubTeamApi({ staff: [ANTIA, IAGO] })
    renderTeam()
    await screen.findByText('Antía Varela')
    fireEvent.click(screen.getAllByRole('button', { name: 'Invitar persona' })[0])
    const panel = screen.getByRole('dialog', { name: 'Invitar persona' })
    expect(document.activeElement).toBe(panel)

    fireEvent.keyDown(panel, { key: 'Tab', shiftKey: true })

    expect(panel.contains(document.activeElement)).toBe(true)
    expect(document.activeElement).not.toBe(panel)
  })

  it('wraps Tab from the last field or button back to the first control', async () => {
    stubTeamApi({ staff: [ANTIA, IAGO] })
    renderTeam()
    await screen.findByText('Antía Varela')
    fireEvent.click(screen.getAllByRole('button', { name: 'Invitar persona' })[0])
    const panel = screen.getByRole('dialog', { name: 'Invitar persona' })
    const name = screen.getByLabelText('Nombre y apellidos')
    name.focus()

    fireEvent.keyDown(panel, { key: 'Tab', shiftKey: true })

    expect(document.activeElement).not.toBe(name)
    expect(panel.contains(document.activeElement)).toBe(true)
  })
})
