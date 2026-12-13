// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { json } from '../../../test/bar-api'
import { CLOSED_SHIFT, SHIFT_ID, stubShiftApi } from '../../../test/shift-api'
import { ShiftControl } from './ShiftControl'

const CURRENT = 'GET /api/v1/shifts/current'
const CLOSE = `POST /api/v1/shifts/${SHIFT_ID}/close`
const refusal = (status: number, code: string) =>
  json({ error: { code, message: 'texto' } }, status)
const NONE = json({ shift: null })

function show(refresh = 0) {
  const view = render(
    <MemoryRouter>
      <ShiftControl refresh={refresh} />
    </MemoryRouter>,
  )
  const user = userEvent.setup()
  const again = (next: number) =>
    view.rerender(
      <MemoryRouter>
        <ShiftControl refresh={next} />
      </MemoryRouter>,
    )
  return { user, again }
}

const bodyOf = (fetcher: ReturnType<typeof stubShiftApi>, method: string, url: string) => {
  const call = fetcher.mock.calls.find(
    ([u, init]) => u === url && (init?.method ?? 'GET') === method,
  )
  return JSON.parse(String((call?.[1] as RequestInit).body)) as unknown
}
const calls = (fetcher: ReturnType<typeof stubShiftApi>, method: string, url: string) =>
  fetcher.mock.calls.filter(([u, init]) => u === url && (init?.method ?? 'GET') === method).length

beforeEach(() => {
  document.cookie = 'bp_csrf=test'
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the shift strip', () => {
  it('says it is loading, then shows the open shift with the float and the totals by method', async () => {
    stubShiftApi()
    show()
    expect(screen.getByText('Cargando turno…')).toBeTruthy()
    const strip = await screen.findByRole('region', { name: 'Turno' })
    expect(within(strip).getByText('Turno abierto')).toBeTruthy()
    expect(within(strip).getByText('Fondo 250,00 €')).toBeTruthy()
    expect(within(strip).getByText('Efectivo 612,40 €')).toBeTruthy()
    expect(within(strip).getByText('Tarjeta 948,20 €')).toBeTruthy()
    expect(within(strip).getByText('Invitaciones 24,00 €')).toBeTruthy()
    expect(within(strip).getByText('Devoluciones −7,00 €')).toBeTruthy()
    expect(within(strip).getByText('Efectivo esperado 855,40 €')).toBeTruthy()
    expect(within(strip).getByRole('button', { name: 'Cerrar turno' })).toBeTruthy()
  })

  it('shows the empty state when no shift was opened', async () => {
    stubShiftApi({ [CURRENT]: NONE })
    show()
    expect(await screen.findByText('Sin turno abierto')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Abrir turno' })).toBeTruthy()
  })

  it('shows today shift once closed, with no way to open another', async () => {
    stubShiftApi({ [CURRENT]: json({ shift: CLOSED_SHIFT }) })
    show()
    expect(await screen.findByText('Turno cerrado')).toBeTruthy()
    expect(screen.getByText('Contado 851,20 €')).toBeTruthy()
    expect(screen.getByText('Diferencia −4,20 €')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Abrir turno' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Cerrar turno' })).toBeNull()
  })

  it('shows a closed shift that matched without a difference warning', async () => {
    stubShiftApi({
      [CURRENT]: json({
        shift: { ...CLOSED_SHIFT, counted_cash_cents: 85540, difference_cents: 0 },
      }),
    })
    show()
    expect(await screen.findByText('Diferencia 0,00 €')).toBeTruthy()
  })

  it('tells who has no permission', async () => {
    stubShiftApi({ [CURRENT]: json({}, 403) })
    show()
    expect(await screen.findByText('No tienes permiso para ver el turno.')).toBeTruthy()
  })

  it('shows an error with a retry that loads again', async () => {
    const fetcher = stubShiftApi({ [CURRENT]: json({}, 500) })
    const { user } = show()
    const retry = await screen.findByRole('button', { name: 'Reintentar' })
    await user.click(retry)
    await waitFor(() => expect(calls(fetcher, 'GET', '/api/v1/shifts/current')).toBe(2))
  })

  it('loads again when told the bar changed, keeping the strip on screen', async () => {
    const fetcher = stubShiftApi()
    const { again } = show(0)
    await screen.findByText('Turno abierto')
    again(1)
    await waitFor(() => expect(calls(fetcher, 'GET', '/api/v1/shifts/current')).toBe(2))
    expect(screen.getByText('Turno abierto')).toBeTruthy()
  })

  it('loads again every minute while the console is open', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const fetcher = stubShiftApi()
      show()
      await screen.findByText('Turno abierto')
      await act(async () => {
        await vi.advanceTimersByTimeAsync(60_000)
      })
      await waitFor(() =>
        expect(calls(fetcher, 'GET', '/api/v1/shifts/current')).toBeGreaterThanOrEqual(2),
      )
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('opening a shift', () => {
  async function openDialog() {
    stubShiftApi({ [CURRENT]: NONE })
    const view = show()
    await view.user.click(await screen.findByRole('button', { name: 'Abrir turno' }))
    return { ...view, dialog: await screen.findByRole('dialog', { name: 'Abrir turno' }) }
  }

  it('keeps the button disabled until the float is a valid amount', async () => {
    const { user, dialog } = await openDialog()
    const submit = within(dialog).getByRole('button', { name: /^Abrir turno con/ })
    expect((submit as HTMLButtonElement).disabled).toBe(true)
    await user.type(within(dialog).getByLabelText('Fondo de caja (€)'), 'abc')
    expect(within(dialog).getByRole('alert').textContent).toContain('de 0 € a 10.000 €')
    expect((submit as HTMLButtonElement).disabled).toBe(true)
  })

  it('opens with the float converted to cents', async () => {
    const fetcher = stubShiftApi({ [CURRENT]: NONE })
    const { user } = show()
    await user.click(await screen.findByRole('button', { name: 'Abrir turno' }))
    const dialog = await screen.findByRole('dialog', { name: 'Abrir turno' })
    await user.type(within(dialog).getByLabelText('Fondo de caja (€)'), '250,50')
    await user.click(within(dialog).getByRole('button', { name: 'Abrir turno con 250,50 €' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(bodyOf(fetcher, 'POST', '/api/v1/shifts')).toEqual({ float_cents: 25050 })
    const init = fetcher.mock.calls.find(([, i]) => i?.method === 'POST')?.[1] as RequestInit
    expect((init.headers as Record<string, string>)['Idempotency-Key']).toMatch(/^[0-9a-f-]{36}$/)
    await waitFor(() => expect(calls(fetcher, 'GET', '/api/v1/shifts/current')).toBe(2))
  })

  it('accepts a float of zero', async () => {
    const fetcher = stubShiftApi({ [CURRENT]: NONE })
    const { user } = show()
    await user.click(await screen.findByRole('button', { name: 'Abrir turno' }))
    const dialog = await screen.findByRole('dialog', { name: 'Abrir turno' })
    await user.type(within(dialog).getByLabelText('Fondo de caja (€)'), '0')
    await user.click(within(dialog).getByRole('button', { name: 'Abrir turno con 0,00 €' }))
    await waitFor(() =>
      expect(bodyOf(fetcher, 'POST', '/api/v1/shifts')).toEqual({ float_cents: 0 }),
    )
  })

  it.each([
    ['shift_already_open', 409, 'Ya hay un turno abierto, o ese día ya tuvo su turno.'],
    ['validation_error', 400, 'Revisa los importes y el motivo (de 3 a 200 letras).'],
  ])('words the refusal %s and keeps the dialog open', async (code, status, text) => {
    stubShiftApi({ [CURRENT]: NONE, 'POST /api/v1/shifts': refusal(status, code) })
    const { user } = show()
    await user.click(await screen.findByRole('button', { name: 'Abrir turno' }))
    const dialog = await screen.findByRole('dialog', { name: 'Abrir turno' })
    await user.type(within(dialog).getByLabelText('Fondo de caja (€)'), '100')
    await user.click(within(dialog).getByRole('button', { name: 'Abrir turno con 100,00 €' }))
    expect((await within(dialog).findByRole('alert')).textContent).toBe(text)
  })

  it('words a network failure', async () => {
    stubShiftApi({
      [CURRENT]: NONE,
      'POST /api/v1/shifts': () => Promise.reject(new TypeError('offline')),
    })
    const { user } = show()
    await user.click(await screen.findByRole('button', { name: 'Abrir turno' }))
    const dialog = await screen.findByRole('dialog', { name: 'Abrir turno' })
    await user.type(within(dialog).getByLabelText('Fondo de caja (€)'), '100')
    await user.click(within(dialog).getByRole('button', { name: 'Abrir turno con 100,00 €' }))
    expect((await within(dialog).findByRole('alert')).textContent).toBe(
      'No se pudo hacer. Inténtalo de nuevo.',
    )
  })

  it('closes with Escape and with the Cerrar button, changing nothing', async () => {
    const fetcher = stubShiftApi({ [CURRENT]: NONE })
    const { user } = show()
    await user.click(await screen.findByRole('button', { name: 'Abrir turno' }))
    await screen.findByRole('dialog', { name: 'Abrir turno' })
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await user.click(screen.getByRole('button', { name: 'Abrir turno' }))
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cerrar' }),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(calls(fetcher, 'POST', '/api/v1/shifts')).toBe(0)
  })
})

describe('closing a shift', () => {
  async function closeDialog() {
    const fetcher = stubShiftApi()
    const view = show()
    await view.user.click(await screen.findByRole('button', { name: 'Cerrar turno' }))
    const dialog = await screen.findByRole('dialog', { name: 'Cerrar turno' })
    return { ...view, fetcher, dialog }
  }

  it('shows the summary of the shift and the cash that should be in the till', async () => {
    const { dialog } = await closeDialog()
    for (const text of ['250,00 €', '612,40 €', '−7,00 €', '855,40 €', '948,20 €', '24,00 €'])
      expect(within(dialog).getAllByText(text).length).toBeGreaterThan(0)
  })

  it('closes with the exact cash, no note, after the confirmation', async () => {
    const { user, dialog, fetcher } = await closeDialog()
    await user.type(within(dialog).getByLabelText('Efectivo contado (€)'), '855,40')
    expect(within(dialog).getByText('Diferencia 0,00 €')).toBeTruthy()
    expect(within(dialog).getByText('Cuadra.')).toBeTruthy()
    expect(within(dialog).queryByLabelText(/Motivo de la diferencia/)).toBeNull()
    await user.click(within(dialog).getByRole('button', { name: 'Cerrar turno' }))
    const confirm = await screen.findByRole('dialog', { name: '¿Cerrar el turno?' })
    expect(within(confirm).getByText(/Contado 855,40 € de 855,40 € esperados/)).toBeTruthy()
    expect(calls(fetcher, 'POST', `/api/v1/shifts/${SHIFT_ID}/close`)).toBe(0)
    await user.click(within(confirm).getByRole('button', { name: 'Sí, cerrar turno' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(bodyOf(fetcher, 'POST', `/api/v1/shifts/${SHIFT_ID}/close`)).toEqual({
      counted_cash_cents: 85540,
    })
    await waitFor(() => expect(calls(fetcher, 'GET', '/api/v1/shifts/current')).toBe(2))
  })

  it('shows a shortage in red, asks for a note and sends it', async () => {
    const { user, dialog, fetcher } = await closeDialog()
    await user.type(within(dialog).getByLabelText('Efectivo contado (€)'), '851,20')
    expect(within(dialog).getByText('Diferencia −4,20 €')).toBeTruthy()
    expect(within(dialog).getByText('Faltan 4,20 €.')).toBeTruthy()
    const close = within(dialog).getByRole('button', { name: 'Cerrar turno' }) as HTMLButtonElement
    expect(close.disabled).toBe(true)
    await user.type(within(dialog).getByLabelText('Motivo de la diferencia'), 'Cambio mal dado')
    expect(close.disabled).toBe(false)
    await user.click(close)
    await user.click(
      within(await screen.findByRole('dialog', { name: '¿Cerrar el turno?' })).getByRole('button', {
        name: 'Sí, cerrar turno',
      }),
    )
    await waitFor(() =>
      expect(bodyOf(fetcher, 'POST', `/api/v1/shifts/${SHIFT_ID}/close`)).toEqual({
        counted_cash_cents: 85120,
        note: 'Cambio mal dado',
      }),
    )
  })

  it('shows an overage and asks for a note too', async () => {
    const { user, dialog } = await closeDialog()
    await user.type(within(dialog).getByLabelText('Efectivo contado (€)'), '860')
    expect(within(dialog).getByText('Diferencia +4,60 €')).toBeTruthy()
    expect(within(dialog).getByText('Sobran 4,60 €.')).toBeTruthy()
    expect(within(dialog).getByLabelText('Motivo de la diferencia')).toBeTruthy()
  })

  it('keeps Cerrar turno disabled for a note that is too short or an amount that is not valid', async () => {
    const { user, dialog } = await closeDialog()
    const close = within(dialog).getByRole('button', { name: 'Cerrar turno' }) as HTMLButtonElement
    expect(close.disabled).toBe(true)
    await user.type(within(dialog).getByLabelText('Efectivo contado (€)'), 'x')
    expect(within(dialog).getByRole('alert').textContent).toContain('Escribe el efectivo contado')
    expect(close.disabled).toBe(true)
    await user.clear(within(dialog).getByLabelText('Efectivo contado (€)'))
    await user.type(within(dialog).getByLabelText('Efectivo contado (€)'), '800')
    await user.type(within(dialog).getByLabelText('Motivo de la diferencia'), 'ab')
    expect(close.disabled).toBe(true)
  })

  it('goes back from the confirmation to the count without closing', async () => {
    const { user, dialog, fetcher } = await closeDialog()
    await user.type(within(dialog).getByLabelText('Efectivo contado (€)'), '855,40')
    await user.click(within(dialog).getByRole('button', { name: 'Cerrar turno' }))
    const confirm = await screen.findByRole('dialog', { name: '¿Cerrar el turno?' })
    await user.click(within(confirm).getByRole('button', { name: 'Seguir contando' }))
    const back = await screen.findByRole('dialog', { name: 'Cerrar turno' })
    expect((within(back).getByLabelText('Efectivo contado (€)') as HTMLInputElement).value).toBe(
      '855,40',
    )
    expect(calls(fetcher, 'POST', `/api/v1/shifts/${SHIFT_ID}/close`)).toBe(0)
  })

  it.each([
    ['note_required', 422, 'La cuenta no cuadra: escribe el motivo de la diferencia.'],
    ['shift_closed', 409, 'Ese turno ya estaba cerrado.'],
    ['not_found', 404, 'Ese turno ya no existe. Recarga la consola.'],
  ])('words the refusal %s and goes back to the count', async (code, status, text) => {
    stubShiftApi({ [CLOSE]: refusal(status, code) })
    const { user } = show()
    await user.click(await screen.findByRole('button', { name: 'Cerrar turno' }))
    const dialog = await screen.findByRole('dialog', { name: 'Cerrar turno' })
    await user.type(within(dialog).getByLabelText('Efectivo contado (€)'), '855,40')
    await user.click(within(dialog).getByRole('button', { name: 'Cerrar turno' }))
    await user.click(
      within(await screen.findByRole('dialog', { name: '¿Cerrar el turno?' })).getByRole('button', {
        name: 'Sí, cerrar turno',
      }),
    )
    const back = await screen.findByRole('dialog', { name: 'Cerrar turno' })
    expect((await within(back).findByRole('alert')).textContent).toBe(text)
  })

  it('words a network failure while closing', async () => {
    stubShiftApi({ [CLOSE]: () => Promise.reject(new TypeError('offline')) })
    const { user } = show()
    await user.click(await screen.findByRole('button', { name: 'Cerrar turno' }))
    const dialog = await screen.findByRole('dialog', { name: 'Cerrar turno' })
    await user.type(within(dialog).getByLabelText('Efectivo contado (€)'), '855,40')
    await user.click(within(dialog).getByRole('button', { name: 'Cerrar turno' }))
    await user.click(
      within(await screen.findByRole('dialog', { name: '¿Cerrar el turno?' })).getByRole('button', {
        name: 'Sí, cerrar turno',
      }),
    )
    const back = await screen.findByRole('dialog', { name: 'Cerrar turno' })
    expect((await within(back).findByRole('alert')).textContent).toBe(
      'No se pudo hacer. Inténtalo de nuevo.',
    )
  })

  it('closes with Escape without closing the shift', async () => {
    const { user, fetcher } = await closeDialog()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(calls(fetcher, 'POST', `/api/v1/shifts/${SHIFT_ID}/close`)).toBe(0)
  })
})
