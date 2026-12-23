// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { json } from '../../test/bar-api'
import { refusal } from '../../test/procurement-api'
import { sentBody, stubStockApi } from '../../test/stock-api'
import { emptyDish } from './dish-form'
import { ProductForm } from './ProductForm'
import { TextDraftCard } from './TextDraftCard'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const FLAGS = 'GET /api/v1/feature-flags'
const ASK = '/api/v1/ai/drafts'
const ACCEPT = '/api/v1/ai/drafts/d1/accept'
const GL = { id: 'd1', kind: 'translation', locale: 'gl', text: 'Polbo á feira' }

function open(overrides = {}) {
  const fetcher = stubStockApi({
    [FLAGS]: json({ items: [] }),
    [`POST ${ASK}`]: json(GL, 201),
    [`POST ${ACCEPT}`]: json(GL),
    ...overrides,
  })
  const onAccepted = vi.fn()
  render(<TextDraftCard productId="p1" onAccepted={onAccepted} />)
  return { fetcher, onAccepted, user: userEvent.setup() }
}

const propose = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: 'Proponer texto' }))

describe('TextDraftCard', () => {
  it('asks for a translation and saves it only once it is accepted', async () => {
    const { fetcher, onAccepted, user } = open()
    await user.selectOptions(screen.getByLabelText('Qué texto'), 'Traducción al gallego')
    await propose(user)
    const text = await screen.findByLabelText('Texto propuesto')
    expect(sentBody(fetcher, 'POST', ASK)).toEqual({
      kind: 'translation',
      locale: 'gl',
      product_id: 'p1',
    })
    expect(onAccepted).not.toHaveBeenCalled()
    await user.type(text, ' da casa ')
    await user.click(screen.getByRole('button', { name: 'Aceptar texto' }))
    expect(await screen.findByText('Texto guardado en la carta.')).toBeTruthy()
    expect(sentBody(fetcher, 'POST', ACCEPT)).toEqual({ text: 'Polbo á feira da casa' })
    expect(onAccepted).toHaveBeenCalledWith(GL)
    expect(screen.queryByLabelText('Texto propuesto')).toBeNull()
  })

  it('says that a social text does not go to the menu', async () => {
    const caption = { ...GL, kind: 'caption', locale: 'es' }
    const { user } = open({
      [`POST ${ASK}`]: json(caption, 201),
      [`POST ${ACCEPT}`]: json(caption),
    })
    await user.selectOptions(screen.getByLabelText('Qué texto'), 'Texto para redes')
    await propose(user)
    expect(await screen.findByText(/Este texto no va a la carta/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Aceptar texto' }))
    expect(await screen.findByText('Texto aceptado.')).toBeTruthy()
  })

  it('drops a draft without saving it', async () => {
    const { fetcher, user } = open()
    await propose(user)
    await user.click(await screen.findByRole('button', { name: 'Descartar texto' }))
    expect(screen.queryByLabelText('Texto propuesto')).toBeNull()
    expect(fetcher.mock.calls.some(([url]) => url === ACCEPT)).toBe(false)
  })

  it('says to write it by hand when no text can be proposed', async () => {
    const { user } = open({ [`POST ${ASK}`]: refusal('ai_unavailable', 503) })
    await propose(user)
    expect(await screen.findByText(/Escríbelo a mano/)).toBeTruthy()
  })

  it('refuses an answer it does not know', async () => {
    const { user } = open({ [`POST ${ASK}`]: json({ id: 'd1' }, 201) })
    await propose(user)
    expect(await screen.findByRole('alert')).toBeTruthy()
  })

  it('is hidden when the feature is off', async () => {
    open({ [FLAGS]: json({ items: [{ key: 'intel.ai_drafts', enabled: false }] }) })
    await vi.waitFor(() => expect(screen.queryByText('Textos propuestos')).toBeNull())
  })
})

describe('an accepted text in the dish form', () => {
  const openDish = async (draft: typeof GL) => {
    stubStockApi({
      [FLAGS]: json({ items: [] }),
      [`POST ${ASK}`]: json(draft, 201),
      [`POST ${ACCEPT}`]: json(draft),
    })
    render(
      <ProductForm
        initial={{ ...emptyDish('raciones'), name: 'Pulpo' }}
        dishId="p1"
        categories={[]}
        onSaved={vi.fn()}
        onCancel={vi.fn()}
        onManageModifiers={vi.fn()}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Proponer texto' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Aceptar texto' }))
    await screen.findByText(/Texto guardado|Texto aceptado/)
  }

  it.each([
    [
      'a description',
      { ...GL, kind: 'description', locale: 'es', text: 'Pulpo con pimentón' },
      true,
    ],
    ['a translation', GL, true],
    ['a preparation note', { ...GL, kind: 'prep_note', locale: 'es', text: 'Cocer 40 min' }, false],
  ])('fills the field for %s', async (_case, draft, fills) => {
    await openDish(draft)
    expect(screen.queryAllByDisplayValue(draft.text).length > 0).toBe(fills)
  })
})
