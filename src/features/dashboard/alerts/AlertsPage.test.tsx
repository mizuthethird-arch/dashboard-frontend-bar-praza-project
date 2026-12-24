// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { openPage } from '../../../test/content-page-harness'
import { ok, refused, stubPanelApi } from '../../../test/panel-api'
import { AlertsPage } from './AlertsPage'

const LOAD = 'GET /api/v1/alert-rules'
const SAVE = 'PUT /api/v1/alert-rules'
const rule = (event: string, channel: string, enabled: boolean, threshold_min = 0) => ({
  id: `${event}-${channel}`,
  event,
  channel,
  threshold_min,
  roles: channel === 'push' ? ['owner'] : ['owner', 'floor'],
  enabled,
})
const RULES = [
  rule('order.created', 'sound', true),
  rule('order.late', 'sound', true, 7),
  rule('order.late', 'push', false, 7),
  rule('stock.low', 'push', false),
]
const saved = (quiet_hours: object | null = null, rules: object[] = RULES) =>
  ok({ rules, quiet_hours })
const button = (name: string) => screen.getByRole('button', { name })
const box = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name })

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the alerts page', () => {
  it('turns on a low-stock push and saves every rule', async () => {
    const api = stubPanelApi({ [LOAD]: saved(), [SAVE]: saved() })
    const user = openPage(<AlertsPage />)
    await screen.findByRole('row', { name: /Pedido nuevo .*Encargado, Sala y barra/ })
    expect(screen.getByRole('row', { name: /Stock bajo mínimo.*—/ })).toBeTruthy()

    await user.click(box('Stock bajo mínimo: Push en el móvil'))
    await user.selectOptions(screen.getByLabelText(/Avisar cuando un pedido nuevo/), '5 min')
    await user.click(button('Guardar reglas'))
    expect(await screen.findByText(/Reglas guardadas/)).toBeTruthy()
    expect(api.sent(SAVE)).toEqual([
      {
        rules: [
          { event: 'order.created', channel: 'sound', threshold_min: 0, enabled: true },
          { event: 'order.late', channel: 'sound', threshold_min: 5, enabled: true },
          { event: 'order.late', channel: 'push', threshold_min: 5, enabled: false },
          { event: 'stock.low', channel: 'push', threshold_min: 0, enabled: true },
        ],
        quiet_hours: null,
      },
    ])
  })

  it('sets the quiet hours, and refuses two equal times', async () => {
    const api = stubPanelApi({ [LOAD]: saved(), [SAVE]: saved({ from: '23:00', to: '08:00' }) })
    const user = openPage(<AlertsPage />)
    await user.click(await screen.findByLabelText(/No enviar avisos push/))
    const to = screen.getByLabelText('Hasta')
    await user.clear(to)
    await user.click(button('Guardar reglas'))
    expect(screen.getByRole('alert').textContent).toMatch(/dos horas distintas/)
    await user.type(to, '08:00')
    await user.clear(screen.getByLabelText('Desde'))
    await user.type(screen.getByLabelText('Desde'), '23:30')
    await user.click(button('Guardar reglas'))
    await screen.findByText(/Reglas guardadas/)
    expect(api.sent(SAVE)).toMatchObject([{ quiet_hours: { from: '23:30', to: '08:00' } }])
  })

  it('turns the quiet hours off', async () => {
    const api = stubPanelApi({ [LOAD]: saved({ from: '23:00', to: '08:00' }), [SAVE]: saved() })
    const user = openPage(<AlertsPage />)
    await user.click(await screen.findByLabelText(/No enviar avisos push/))
    await user.click(button('Guardar reglas'))
    await screen.findByText(/Reglas guardadas/)
    expect(api.sent(SAVE)).toMatchObject([{ quiet_hours: null }])
  })

  it('says so when the browser has no sound, and when saving fails', async () => {
    stubPanelApi({ [LOAD]: saved(null, []), [SAVE]: refused(400, 'validation_error') })
    const user = openPage(<AlertsPage />)
    await user.click(await screen.findByRole('button', { name: 'Probar sonido' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/no puede reproducir/)
    await user.click(button('Guardar reglas'))
    expect(await screen.findByText('Revisa los datos y vuelve a intentarlo.')).toBeTruthy()
  })

  it('plays the sound when the browser can', async () => {
    const start = vi.fn()
    const node = { connect: vi.fn(), frequency: {}, start, stop: vi.fn() }
    const gain = { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }
    vi.stubGlobal(
      'AudioContext',
      class {
        currentTime = 0
        resume = async () => {}
        createOscillator = () => node
        createGain = () => ({ connect: vi.fn(), gain })
      },
    )
    stubPanelApi({ [LOAD]: saved() })
    const user = openPage(<AlertsPage />)
    await user.click(await screen.findByRole('button', { name: 'Probar sonido' }))
    expect(start).toHaveBeenCalled()
  })
})
