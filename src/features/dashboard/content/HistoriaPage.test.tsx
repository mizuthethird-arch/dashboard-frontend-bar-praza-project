// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { json, stubContentApi, VERSIONS } from '../../../test/content-api'
import { openPage } from '../../../test/content-page-harness'
import { HistoriaPage } from './HistoriaPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const editor = () => screen.getByLabelText('Texto (Markdown)')
const preview = () => within(screen.getByRole('region', { name: 'Vista previa' }))

describe('HistoriaPage', () => {
  it('loads the Spanish draft with its preview and marks the unpublished Galician one', async () => {
    stubContentApi()
    openPage(<HistoriaPage />)
    expect(await screen.findByRole('heading', { name: 'Página Historia' })).toBeTruthy()
    expect(
      (await screen.findByRole('tab', { name: 'Español' })).getAttribute('aria-selected'),
    ).toBe('true')
    expect(screen.getByRole('tab', { name: 'Galego · sin publicar' })).toBeTruthy()
    expect((editor() as HTMLInputElement).value).toBe(VERSIONS[0].draft_md)
    expect(preview().getByRole('heading', { name: 'Nuestra historia' })).toBeTruthy()
    expect(preview().getByText('1970').tagName).toBe('STRONG')
  })

  it('publishes the Galician text', async () => {
    const fetcher = stubContentApi()
    const user = openPage(<HistoriaPage />)
    await user.click(await screen.findByRole('tab', { name: 'Galego · sin publicar' }))
    expect((editor() as HTMLInputElement).value).toBe('# A nosa historia')
    fireEvent.change(editor(), { target: { value: '# A nosa historia\n\n- Cociña da casa' } })
    expect(preview().getByRole('listitem').textContent).toContain('Cociña da casa')
    await user.click(screen.getByRole('button', { name: 'Publicar cambios' }))
    expect(
      await screen.findByText('Historia publicada. Versión en Galego visible en la web.'),
    ).toBeTruthy()
    const put = fetcher.mock.calls.find(([, init]) => init?.method === 'PUT')
    expect(put?.[0]).toBe('/api/v1/pages/historia')
    expect(JSON.parse(String(put?.[1]?.body))).toEqual({
      locale: 'gl',
      body_md: '# A nosa historia\n\n- Cociña da casa',
      publish: true,
    })
  })

  it('saves a draft and discards unsaved changes', async () => {
    const fetcher = stubContentApi()
    const user = openPage(<HistoriaPage />)
    await screen.findByRole('tab', { name: 'Español' })
    fireEvent.change(editor(), { target: { value: 'Otro texto' } })
    await user.click(screen.getByRole('button', { name: 'Descartar' }))
    expect((editor() as HTMLInputElement).value).toBe(VERSIONS[0].draft_md)
    await user.click(screen.getByRole('button', { name: 'Guardar borrador' }))
    expect(await screen.findByText('Borrador guardado.')).toBeTruthy()
    const put = fetcher.mock.calls.find(([, init]) => init?.method === 'PUT')
    expect(JSON.parse(String(put?.[1]?.body)).publish).toBe(false)
  })

  it('starts empty when the page has no text yet', async () => {
    stubContentApi({
      'GET /api/v1/content/pages/historia': json({ slug: 'historia', versions: [] }),
    })
    openPage(<HistoriaPage />)
    await screen.findByRole('tab', { name: 'Español' })
    expect((editor() as HTMLInputElement).value).toBe('')
  })

  it('refuses an answer that does not follow the contract', async () => {
    stubContentApi({ 'GET /api/v1/content/pages/historia': json({ versions: [{}] }) })
    openPage(<HistoriaPage />)
    expect(await screen.findByRole('button', { name: /reintentar/i })).toBeTruthy()
  })

  it('says when saving fails', async () => {
    stubContentApi({ 'PUT /api/v1/pages/historia': json({}, 500) })
    const user = openPage(<HistoriaPage />)
    await user.click(await screen.findByRole('button', { name: 'Publicar cambios' }))
    expect(await screen.findByRole('alert')).toBeTruthy()
  })
})
