// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readDevice } from './device'

afterEach(() => {
  vi.unstubAllGlobals()
})

function answer(body: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(body), { status: 200 })),
  )
}

const DEVICE = {
  device: { name: 'Tablet barra' },
  staff: { initials: 'AR', display_name: 'Ana Ruiz', email_masked: 'a***@praza.es' },
}

describe('[SEC] REQ-contracts: the remembered device is read within its limits', () => {
  it('shows a remembered device whose fields are within their limits', async () => {
    answer(DEVICE)

    expect((await readDevice()).kind).toBe('remembered')
  })

  it('treats a device whose name is too long as no device', async () => {
    answer({ ...DEVICE, staff: { ...DEVICE.staff, display_name: 'x'.repeat(121) } })

    expect((await readDevice()).kind).toBe('none')
  })

  it('treats an email that is too long as no device', async () => {
    answer({ ...DEVICE, staff: { ...DEVICE.staff, email_masked: 'a'.repeat(255) } })

    expect((await readDevice()).kind).toBe('none')
  })

  it('falls back to the fixed label for a device name that is too long', async () => {
    answer({ ...DEVICE, device: { name: 'y'.repeat(121) } })

    const state = await readDevice()
    expect(state.kind === 'remembered' && state.device.name).toBe('Este navegador')
  })
})
