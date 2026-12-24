/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const read = (path: string) =>
  readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), 'utf8')
const config = read('playwright.config.ts')
const workflow = read('.github/workflows/ci.yml')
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

describe('the platform project', () => {
  const platform = config.slice(config.indexOf("name: 'platform'"), config.indexOf('webServer'))

  it('drives the real specs on https://bp.localhost without a retry, keeping the trace', () => {
    expect(platform).toMatch(/testMatch:\s*'real\/\*\*\/\*\.spec\.ts'/)
    expect(config).toContain("'https://bp.localhost'")
    expect(platform).toMatch(/retries:\s*0/)
    expect(platform).toMatch(/trace:\s*'retain-on-failure'/)
  })

  it('accepts the Caddy local CA and can map bp.localhost to the caddy service', () => {
    expect(platform).toMatch(/ignoreHTTPSErrors:\s*true/)
    expect(platform).toContain('--host-resolver-rules=MAP *.localhost')
  })

  it('starts no web server, because bp-platform serves the panel', () => {
    expect(config).toMatch(/webServer:\s*PLATFORM\s*\?\s*\[\]/)
  })
})

describe('the end-to-end scripts', () => {
  it('runs the platform project one worker at a time', () => {
    expect(scripts['test:e2e:platform']).toBe(
      'PLATFORM_E2E=1 playwright test --project=platform --workers=1',
    )
  })

  it('runs the mock project and the real-API project separately', () => {
    expect(scripts['test:e2e']).toBe('playwright test --project=chromium')
    expect(scripts['test:e2e:real']).toBe('playwright test --project=real-api --workers=1')
  })
})

describe('the platform CI job', () => {
  const job = workflow.slice(workflow.indexOf('e2e-platform:'))

  it('frees disk space before anything else, because the core images fill the runner', () => {
    expect(job.indexOf('name: Free disk space')).toBeGreaterThan(-1)
    expect(job.indexOf('name: Free disk space')).toBeLessThan(job.indexOf('Checkout the frontend'))
  })

  it('installs the dependencies before the platform mounts node_modules as root', () => {
    expect(job.indexOf('pnpm install --frozen-lockfile')).toBeLessThan(job.indexOf('run: make up'))
  })

  it('starts the platform without the old backend', () => {
    expect(job).not.toMatch(/legacy|dasboard-backend/)
  })

  it('serves the panel as a static build', () => {
    expect(job).toMatch(/PANEL_MODE: static/)
  })

  it('starts and seeds the platform before the specs, and resets it at the end', () => {
    const order = ['run: make up', 'run: make seed', 'pnpm test:e2e:platform', 'run: make reset']
    const positions = order.map((step) => job.indexOf(step))
    expect(positions.every((position) => position > -1)).toBe(true)
    expect(positions).toEqual([...positions].sort((a, b) => a - b))
  })

  it('seeds Verdaccio and builds the mocks against it before make up', () => {
    expect(job.indexOf('seed-verdaccio.sh')).toBeGreaterThan(-1)
    expect(job.indexOf('seed-verdaccio.sh')).toBeLessThan(job.indexOf('run: make up'))
    expect(job).toMatch(/NPM_REGISTRY: http:\/\/127\.0\.0\.1:4873\s+BUILD_NETWORK: host/)
  })

  it('uploads the Playwright traces and the platform logs when it fails', () => {
    expect(job).toMatch(/name: Save the platform logs\s+if: failure\(\)/)
    expect(job).toMatch(/uses: actions\/upload-artifact@v4\s+with:\s+name: platform-failure/)
    expect(job.indexOf('logs --no-color')).toBeLessThan(job.indexOf('run: make reset'))
  })

  it('trusts the Caddy root certificate in Node instead of turning TLS checks off', () => {
    expect(job).toContain('NODE_EXTRA_CA_CERTS')
    expect(job).not.toContain('NODE_TLS_REJECT_UNAUTHORIZED')
  })
})
