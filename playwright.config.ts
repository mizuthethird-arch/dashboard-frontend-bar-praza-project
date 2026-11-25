import { defineConfig, devices } from '@playwright/test'

// Layout cannot be asserted in jsdom: these tests run against a production build
// in a real browser, at real viewport sizes.
const PORT = 4173
const BASE_URL = `http://127.0.0.1:${PORT}`

// The real-API project drives a build without VITE_API_MOCK. Its /api proxy points at API_URL
// (the compose api of the backend, http://127.0.0.1:3000/ by default). It has its own build
// folder and port, so it never replaces the mock build.
const REAL_PORT = 4174
const REAL_BASE_URL = `http://127.0.0.1:${REAL_PORT}`

// The platform project drives the panel that bp-platform serves through Caddy (make up, make seed).
// The platform is already running, so no web server is started for it.
const PLATFORM = Boolean(process.env.PLATFORM_E2E)
const PLATFORM_URL = process.env.PLATFORM_URL ?? 'https://bp.localhost'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: 'real/**',
      // A worker's own requests skip page.route, so the specs that mock the API with it run
      // without one. e2e/pwa.spec.ts turns the worker back on.
      use: { ...devices['Desktop Chrome'], baseURL: BASE_URL, serviceWorkers: 'block' },
    },
    {
      name: 'real-api',
      testMatch: 'real/**/*.spec.ts',
      // A sign-in, a mail and a redraw each wait for the real API.
      timeout: 60_000,
      // The API limits mails and PIN tries, so a retry would only burn the limit and hide the
      // failure. The trace of the failed run is kept instead.
      retries: 0,
      use: { ...devices['Desktop Chrome'], baseURL: REAL_BASE_URL, trace: 'retain-on-failure' },
    },
    {
      name: 'platform',
      testMatch: 'real/**/*.spec.ts',
      timeout: 60_000,
      retries: 0,
      use: {
        ...devices['Desktop Chrome'],
        baseURL: PLATFORM_URL,
        // Caddy signs bp.localhost with its own local CA.
        ignoreHTTPSErrors: true,
        // Inside a container on the platform network, bp.localhost is the caddy service.
        launchOptions: {
          args: process.env.E2E_CADDY_HOST
            ? [`--host-resolver-rules=MAP *.localhost ${process.env.E2E_CADDY_HOST}`]
            : [],
        },
        trace: 'retain-on-failure',
      },
    },
  ],
  webServer: PLATFORM
    ? []
    : [
        {
          command: 'VITE_API_MOCK=true pnpm build && pnpm preview --strictPort',
          url: BASE_URL,
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
        },
        {
          command: `env -u VITE_API_MOCK sh -c "pnpm exec tsc -b && pnpm exec vite build --outDir dist-real --emptyOutDir && pnpm exec vite preview --outDir dist-real --host 0.0.0.0 --port ${REAL_PORT} --strictPort"`,
          url: REAL_BASE_URL,
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
        },
      ],
})
