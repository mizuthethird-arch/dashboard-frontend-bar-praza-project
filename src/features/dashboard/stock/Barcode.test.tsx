// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import { json } from '../../../test/bar-api'
import { openPage } from '../../../test/content-page-harness'
import { refusal } from '../../../test/procurement-api'
import { ESTRELLA, PULPO, sentBody, stubStockApi } from '../../../test/stock-api'
import { findByBarcode, isBarcode } from './barcode'
import { CameraScanner } from './CameraScanner'
import { StockPage } from './StockPage'

const EAN = '4006381333931'
const LOOKUP = 'POST /api/v1/stock/lookup-barcode'
const MANAGER = ['stock.adjust', 'stock.manage']

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('isBarcode', () => {
  it.each([EAN, '96385074', '036000291452'])('accepts %s', (code) => {
    expect(isBarcode(code)).toBe(true)
  })
  it.each(['4006381333932', '123', '40063813339a1', '', '12345678901'])('refuses "%s"', (code) => {
    expect(isBarcode(code)).toBe(false)
  })
})

describe('findByBarcode', () => {
  it('fails on an unknown answer, a server error and no network', async () => {
    stubStockApi({ [LOOKUP]: json({}) })
    await expect(findByBarcode(EAN)).rejects.toMatchObject({ kind: 'contract' })
    stubStockApi({ [LOOKUP]: json({}, 500) })
    await expect(findByBarcode(EAN)).rejects.toMatchObject({ kind: 'server' })
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('down')))
    await expect(findByBarcode(EAN)).rejects.toMatchObject({ kind: 'network' })
  })
})

describe('the scan box of Stock', () => {
  const scan = async (answer: () => Response, code = EAN) => {
    const fetcher = stubStockApi({ [LOOKUP]: answer })
    const user = openPage(<StockPage />, MANAGER)
    await screen.findByText('Pulpo cocido')
    await user.type(screen.getByLabelText('Buscar por código de barras'), `${code}{Enter}`)
    return { fetcher, user }
  }

  it('opens the movement of the item that has the code', async () => {
    const { fetcher } = await scan(json(PULPO))
    expect(await screen.findByRole('form', { name: 'Nuevo movimiento' })).toBeTruthy()
    expect(screen.getByText('Encontrado: Pulpo cocido.')).toBeTruthy()
    expect(sentBody(fetcher, 'POST', '/api/v1/stock/lookup-barcode')).toEqual({ barcode: EAN })
  })

  it('only names an item that takes no movements', async () => {
    await scan(json(ESTRELLA))
    expect(await screen.findByText('Encontrado: Estrella Galicia.')).toBeTruthy()
    expect(screen.queryByRole('form', { name: 'Nuevo movimiento' })).toBeNull()
  })

  it.each([
    ['no item has the code', refusal('barcode_unknown', 404)],
    ['the item is not in the list', json({ ...PULPO, id: 'other' })],
  ])('says when %s', async (_case, answer) => {
    await scan(answer)
    expect(await screen.findByText('Ningún artículo tiene este código de barras.')).toBeTruthy()
  })

  it('refuses a wrong code without asking', async () => {
    const { fetcher } = await scan(json(PULPO), '123')
    expect(await screen.findByText('El código de barras no es válido.')).toBeTruthy()
    expect(fetcher.mock.calls.some(([url]) => url.endsWith('lookup-barcode'))).toBe(false)
  })
})

describe('the barcode of an item', () => {
  const edit = async (code: string, overrides = {}) => {
    const fetcher = stubStockApi(overrides)
    const user = openPage(<StockPage />, MANAGER)
    await user.click(await screen.findByRole('button', { name: 'Editar Pulpo cocido' }))
    const form = within(screen.getByRole('form', { name: 'Editar artículo' }))
    await user.type(form.getByLabelText('Código de barras'), code)
    await user.click(form.getByRole('button', { name: 'Guardar' }))
    return fetcher
  }
  const PATCH = `/api/v1/stock/items/${PULPO.id}`

  it('is saved with the item', async () => {
    const fetcher = await edit(EAN)
    await vi.waitFor(() =>
      expect(sentBody(fetcher, 'PATCH', PATCH)).toMatchObject({ barcode: EAN }),
    )
  })

  it('is refused when its last digit is wrong', async () => {
    await edit('4006381333932')
    expect(await screen.findByText('El código de barras no es válido.')).toBeTruthy()
  })

  it('says when another item has it', async () => {
    await edit(EAN, { [`PATCH ${PATCH}`]: refusal('duplicate_barcode', 409) })
    expect(await screen.findByText('Otro artículo tiene ese código de barras.')).toBeTruthy()
  })
})

describe('the camera', () => {
  const stopTrack = vi.fn()
  const stream = { getTracks: () => [{ stop: stopTrack }] }
  const detect = vi.fn()
  const getUserMedia = vi.fn()

  beforeEach(() => {
    stopTrack.mockReset()
    detect.mockReset()
    getUserMedia.mockReset().mockResolvedValue(stream)
    vi.stubGlobal(
      'BarcodeDetector',
      class {
        detect = detect
      },
    )
    vi.stubGlobal(
      'navigator',
      Object.create(navigator, { mediaDevices: { value: { getUserMedia } } }),
    )
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  })

  it('finds the item it sees, after looking again when a look fails, and turns off', async () => {
    detect
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error('blurry'))
      .mockResolvedValue([{ rawValue: EAN }])
    stubStockApi({ [LOOKUP]: json(PULPO) })
    const user = openPage(<StockPage />, MANAGER)
    await user.click(await screen.findByRole('button', { name: 'Usar cámara' }))
    expect(
      await screen.findByText('Encontrado: Pulpo cocido.', undefined, { timeout: 3000 }),
    ).toBeTruthy()
    expect(stopTrack).toHaveBeenCalled()
    expect(screen.queryByLabelText('Cámara para leer el código de barras')).toBeNull()
  })

  it('writes the code it sees in the form of an item', async () => {
    detect.mockResolvedValue([{ rawValue: EAN }])
    stubStockApi()
    const user = openPage(<StockPage />, MANAGER)
    await user.click(await screen.findByRole('button', { name: 'Editar Pulpo cocido' }))
    await user.click(screen.getByRole('button', { name: 'Escanear' }))
    expect(await screen.findByText(new RegExp(`Código leído: ${EAN}`))).toBeTruthy()
    expect((screen.getByLabelText('Código de barras') as HTMLInputElement).value).toBe(EAN)
    expect(screen.queryByLabelText('Cámara para leer el código de barras')).toBeNull()
  })

  it('says it in the form of an item when the camera cannot be opened', async () => {
    getUserMedia.mockRejectedValue(new Error('denied'))
    stubStockApi()
    const user = openPage(<StockPage />, MANAGER)
    await user.click(await screen.findByRole('button', { name: 'Editar Pulpo cocido' }))
    await user.click(screen.getByRole('button', { name: 'Escanear' }))
    expect(await screen.findByText('No se pudo abrir la cámara. Escribe el código.')).toBeTruthy()
  })

  it('says when the camera cannot be opened', async () => {
    getUserMedia.mockRejectedValue(new Error('denied'))
    stubStockApi()
    const user = openPage(<StockPage />, MANAGER)
    await user.click(await screen.findByRole('button', { name: 'Usar cámara' }))
    expect(await screen.findByText('No se pudo abrir la cámara. Escribe el código.')).toBeTruthy()
  })

  it('stays quiet when it is closed while opening, looking or failing', async () => {
    const onRead = vi.fn()
    const onFailure = vi.fn()
    const openCamera = () => render(<CameraScanner onRead={onRead} onFailure={onFailure} />)

    openCamera().unmount()
    await act(async () => {})
    expect(stopTrack).toHaveBeenCalled()

    let see: (codes: { rawValue: string }[]) => void = () => {}
    detect.mockReturnValue(new Promise((resolve) => (see = resolve)))
    const looking = openCamera()
    await vi.waitFor(() => expect(detect).toHaveBeenCalled())
    looking.unmount()
    await act(async () => see([{ rawValue: EAN }]))

    getUserMedia.mockRejectedValue(new Error('denied'))
    openCamera().unmount()
    await act(async () => {})
    expect(onRead).not.toHaveBeenCalled()
    expect(onFailure).not.toHaveBeenCalled()
  })
})
