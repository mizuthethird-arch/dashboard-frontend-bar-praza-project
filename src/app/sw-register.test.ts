// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { isDialogOpen, registerServiceWorker } from './sw-register'

afterEach(() => {
  document.body.innerHTML = ''
})

describe('registerServiceWorker', () => {
  it('registers once and tells the caller nothing until a new worker waits', () => {
    const register = vi.fn(() => vi.fn())
    const onUpdateReady = vi.fn()

    registerServiceWorker(onUpdateReady, register)

    expect(register).toHaveBeenCalledTimes(1)
    expect(onUpdateReady).not.toHaveBeenCalled()
  })

  it('hands over a reload that activates the waiting worker and reloads the page', async () => {
    const update = vi.fn(() => Promise.resolve())
    let needRefresh = () => {}
    const register = vi.fn((options?: { onNeedRefresh?: () => void }) => {
      needRefresh = options?.onNeedRefresh ?? needRefresh
      return update
    })
    const onUpdateReady = vi.fn()

    registerServiceWorker(onUpdateReady, register)
    needRefresh()
    const reload = onUpdateReady.mock.calls[0][0] as () => void
    reload()

    expect(update).toHaveBeenCalledWith(true)
  })
})

describe('isDialogOpen', () => {
  it('is false on a page with no dialog', () => {
    expect(isDialogOpen()).toBe(false)
  })

  it.each([
    '<div role="dialog"></div>',
    '<div role="alertdialog"></div>',
    '<dialog open></dialog>',
  ])('is true while %s is on the page', (html) => {
    document.body.innerHTML = html
    expect(isDialogOpen()).toBe(true)
  })

  it('ignores a closed native dialog', () => {
    document.body.innerHTML = '<dialog></dialog>'
    expect(isDialogOpen()).toBe(false)
  })
})
