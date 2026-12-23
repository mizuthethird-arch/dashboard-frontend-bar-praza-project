// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { json } from '../../../test/bar-api'
import { openPage } from '../../../test/content-page-harness'
import { refusal } from '../../../test/procurement-api'
import { sentBody, stubStockApi } from '../../../test/stock-api'
import { AssistantLink } from '../../catalog/AssistantLink'
import { AssistantPage } from './AssistantPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const CARTA = 'GET /api/v1/admin/products'
const DRAFTS = '/api/v1/ai/drafts'
const at = (action: string) => `${DRAFTS}/d1/${action}`

const DRAFT = {
  id: 'd1',
  kind: 'translation',
  product_name: 'Raxo',
  locale: 'gl',
  text: 'Raxo con patacas',
  status: 'draft',
  reject_reason: null,
  decided_by_name: null,
  created_at: '2026-12-23T09:12:00.000Z',
}
const DISHES = [
  { id: 'p1', name: 'Pulpo' },
  { id: 'p2', name: 'Raxo' },
]

function open(overrides = {}, search = '') {
  const fetcher = stubStockApi({
    'GET /api/v1/feature-flags': json({ items: [] }),
    [CARTA]: json({ categories: [], items: DISHES }),
    [`GET ${DRAFTS}`]: json({ items: [DRAFT] }),
    [`POST ${DRAFTS}`]: json({ ...DRAFT, id: 'd2', kind: 'caption', locale: 'es' }, 201),
    [`POST ${at('accept')}`]: json({ ...DRAFT, status: 'accepted', decided_by_name: 'Xoán' }),
    [`POST ${at('reject')}`]: json({ ...DRAFT, status: 'rejected' }),
    ...overrides,
  })
  return { fetcher, user: openPage(<AssistantPage />, ['catalog.manage', 'reports.view'], search) }
}

const card = async (name = 'Traducción (gl) · Raxo') =>
  within(await screen.findByRole('region', { name }))

describe('asking for a text', () => {
  it('sends the kind, the dish and the tone, and puts the draft first', async () => {
    const { fetcher, user } = open()
    await user.selectOptions(await screen.findByLabelText('Qué necesitas'), 'Texto para Instagram')
    await user.selectOptions(screen.getByLabelText('Plato'), 'Raxo')
    await user.selectOptions(screen.getByLabelText('Tono'), 'Formal')
    await user.click(screen.getByRole('button', { name: 'Generar borrador' }))
    expect(await card('Texto para Instagram · Raxo')).toBeTruthy()
    expect(sentBody(fetcher, 'POST', DRAFTS)).toEqual({
      kind: 'caption',
      product_id: 'p2',
      tone: 'formal',
    })
    const titles = screen.getAllByRole('heading', { level: 2 }).map((row) => row.textContent)
    expect(titles.slice(1)).toEqual(['Texto para Instagram · Raxo', 'Traducción (gl) · Raxo'])
  })

  it('sends the language of a translation', async () => {
    const { fetcher, user } = open()
    await user.selectOptions(
      await screen.findByLabelText('Qué necesitas'),
      'Traducción al portugués',
    )
    await user.click(screen.getByRole('button', { name: 'Generar borrador' }))
    await vi.waitFor(() =>
      expect(sentBody(fetcher, 'POST', DRAFTS)).toEqual({
        kind: 'translation',
        locale: 'pt',
        product_id: 'p1',
        tone: 'friendly',
      }),
    )
  })

  it.each([
    ['no text can be proposed', refusal('ai_unavailable', 503)],
    ['the answer is not known', json({ id: 'd1' }, 201)],
  ])('says it when %s', async (_case, answer) => {
    const { user } = open({ [`POST ${DRAFTS}`]: answer })
    await user.click(await screen.findByRole('button', { name: 'Generar borrador' }))
    expect(await screen.findByRole('alert')).toBeTruthy()
  })

  it('needs a dish', async () => {
    open({ [CARTA]: json({ categories: [], items: [] }) })
    expect(await screen.findByText('Todavía no hay platos en la carta.')).toBeTruthy()
  })
})

describe('the link of the dish editor', () => {
  const FLAGS = 'GET /api/v1/feature-flags'

  it('leads to the assistant with the dish', async () => {
    stubStockApi({ [FLAGS]: json({ items: [] }) })
    openPage(<AssistantLink productId="p2" />, ['catalog.manage'])
    const link = await screen.findByRole('link', { name: 'Abrir el Asistente IA' })
    expect(link.getAttribute('href')).toBe('/inteligencia/asistente?plato=p2')
  })

  it('is not there when the assistant is off', async () => {
    stubStockApi({ [FLAGS]: json({ items: [{ key: 'intel.ai_drafts', enabled: false }] }) })
    openPage(<AssistantLink productId="p2" />, ['catalog.manage'])
    await vi.waitFor(() => expect(screen.queryByRole('link')).toBeNull())
  })

  it.each([
    ['?plato=p2', 'Raxo'],
    ['?plato=gone', 'Pulpo'],
  ])('opens the assistant at %s with %s chosen', async (search, dish) => {
    open({}, search)
    const select = (await screen.findByLabelText('Plato')) as HTMLSelectElement
    expect(select.selectedOptions[0].textContent).toBe(dish)
  })
})

describe('deciding on a text', () => {
  it('publishes only what the owner accepts, as edited', async () => {
    const { fetcher, user } = open()
    const draft = await card()
    expect(draft.getByText('«Raxo con patacas»')).toBeTruthy()
    expect(fetcher.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
    await user.click(draft.getByRole('button', { name: 'Editar' }))
    await user.type(draft.getByLabelText('Texto'), ' da casa ')
    await user.click(draft.getByRole('button', { name: 'Aceptar' }))
    expect(await screen.findByText('Aceptado por Xoán')).toBeTruthy()
    expect(screen.getByText('Se ha guardado en Raxo (gl).')).toBeTruthy()
    expect(sentBody(fetcher, 'POST', at('accept'))).toEqual({ text: 'Raxo con patacas da casa' })
    await user.click(screen.getByRole('button', { name: 'Cerrar aviso' }))
    expect(screen.queryByText('Se ha guardado en Raxo (gl).')).toBeNull()
  })

  it('says that a text for Instagram does not go to the menu', async () => {
    const caption = { ...DRAFT, kind: 'caption', locale: 'es' }
    const { user } = open({
      [`GET ${DRAFTS}`]: json({ items: [caption, { ...DRAFT, id: 'd9' }] }),
      [`POST ${at('accept')}`]: json({ ...caption, status: 'accepted' }),
    })
    const draft = await card('Texto para Instagram · Raxo')
    await user.click(draft.getByRole('button', { name: 'Aceptar' }))
    expect(await screen.findByText(/Este texto no va a la carta/)).toBeTruthy()
    expect(screen.getByText('Aceptado por Personal')).toBeTruthy()
  })

  it('cannot accept an empty text', async () => {
    const { user } = open()
    const draft = await card()
    await user.click(draft.getByRole('button', { name: 'Editar' }))
    await user.clear(draft.getByLabelText('Texto'))
    expect((draft.getByRole('button', { name: 'Aceptar' }) as HTMLButtonElement).disabled).toBe(
      true,
    )
  })

  it('rejects with a reason', async () => {
    const { fetcher, user } = open({
      [`POST ${at('reject')}`]: json({ ...DRAFT, status: 'rejected', reject_reason: 'muy largo' }),
    })
    const draft = await card()
    await user.click(draft.getByRole('button', { name: 'Rechazar' }))
    await user.type(draft.getByLabelText('Motivo (opcional)'), 'muy largo')
    await user.click(draft.getByRole('button', { name: 'Rechazar texto' }))
    expect(await screen.findByText('Rechazado · muy largo')).toBeTruthy()
    expect(sentBody(fetcher, 'POST', at('reject'))).toEqual({ reason: 'muy largo' })
  })

  it('rejects without a reason, after going back once', async () => {
    const { fetcher, user } = open()
    const draft = await card()
    await user.click(draft.getByRole('button', { name: 'Rechazar' }))
    await user.click(draft.getByRole('button', { name: 'Volver' }))
    await user.click(draft.getByRole('button', { name: 'Rechazar' }))
    await user.click(draft.getByRole('button', { name: 'Rechazar texto' }))
    expect(await screen.findByText('Rechazado')).toBeTruthy()
    expect(sentBody(fetcher, 'POST', at('reject'))).toEqual({})
  })

  it('says when somebody else decided first', async () => {
    const { user } = open({ [`POST ${at('accept')}`]: refusal('already_accepted', 409) })
    await user.click((await card()).getByRole('button', { name: 'Aceptar' }))
    expect(await screen.findByText('Este texto ya se aceptó.')).toBeTruthy()
  })
})

describe('the history', () => {
  it('says when it is empty', async () => {
    open({ [`GET ${DRAFTS}`]: json({ items: [] }) })
    expect(await screen.findByText('Todavía no has pedido ningún texto.')).toBeTruthy()
  })

  it('offers to load each part again', async () => {
    open({ [`GET ${DRAFTS}`]: json({}), [CARTA]: json({}, 500) })
    expect(await screen.findAllByRole('button', { name: 'Reintentar' })).toHaveLength(2)
  })

  it('sends a signed-out visitor to the login page', async () => {
    open({ [`GET ${DRAFTS}`]: refusal('unauthorized', 401) })
    expect(await screen.findByText('Login page')).toBeTruthy()
  })
})
