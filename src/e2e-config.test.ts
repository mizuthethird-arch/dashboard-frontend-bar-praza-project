/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const read = (path: string) =>
  readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), 'utf8')
const config = read('playwright.config.ts')
const scripts = (JSON.parse(read('package.json')) as { scripts: Record<string, string> }).scripts

describe('the Playwright projects', () => {
  it('has a real-api project that runs only the specs under e2e/real', () => {
    expect(config).toMatch(/name:\s*'real-api'/)
    expect(config).toMatch(/testMatch:\s*'real\/\*\*\/\*\.spec\.ts'/)
  })

  it('keeps the mock project away from the real-API specs', () => {
    expect(config).toMatch(/testIgnore:\s*'real\/\*\*'/)
  })

  it('serves the real-API build without VITE_API_MOCK, from its own folder and port', () => {
    const command = config.split('\n').find((line) => line.includes('--outDir dist-real')) ?? ''
    expect(command).toContain('env -u VITE_API_MOCK')
    expect(command).toContain('--port ${REAL_PORT}')
    expect(command).not.toContain('VITE_API_MOCK=true')
  })

  it('gives the real-API specs room to wait for the API', () => {
    expect(config).toMatch(/testMatch:[^}]*timeout:\s*60_000/s)
  })

  it('never retries a real-API spec, and keeps its trace when it fails', () => {
    const realProject = config.slice(
      config.indexOf("name: 'real-api'"),
      config.indexOf('webServer'),
    )
    expect(realProject).toMatch(/retries:\s*0/)
    expect(realProject).toMatch(/trace:\s*'retain-on-failure'/)
  })

  it('proxies /api of the real-API build to the API of the compose stack', () => {
    expect(config).toMatch(/API_URL/)
  })
})

describe('the end-to-end scripts', () => {
  it('runs the mock project and the real-API project separately', () => {
    expect(scripts['test:e2e']).toBe('playwright test --project=chromium')
    expect(scripts['test:e2e:real']).toBe('playwright test --project=real-api --workers=1')
  })
})
