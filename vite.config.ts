import { relative, sep } from 'node:path'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { configDefaults, defineConfig } from 'vitest/config'

// The API sends no CORS headers, so the browser only ever talks to this dev server and
// the dev server forwards /api to API_URL. Inside the container the host's loopback is
// not 127.0.0.1, so compose sets API_HOST_ALIAS to the name that reaches the host.
function apiTarget() {
  const url = new URL(process.env.API_URL ?? 'http://127.0.0.1:3000/')
  const alias = process.env.API_HOST_ALIAS
  if (alias && ['127.0.0.1', 'localhost'].includes(url.hostname)) url.hostname = alias
  return url.origin
}

// The service worker precaches only the app shell, the fonts and the icons. It keeps
// public/manifest.webmanifest as it is, and src/app/sw-register.ts registers it.
const pwa = VitePWA({
  registerType: 'prompt',
  injectRegister: false,
  manifest: false,
  workbox: {
    // Shows the pushes of notify (new order alerts, ready orders) and opens the console on a tap.
    importScripts: ['push-sw.js'],
    // A magic or reset link carries its token: it is always fetched, never served from cache.
    navigateFallbackDenylist: [/\/api\//, /\/auth\/magic/, /\/auth\/reset/, /\/auth\/google/],
    // A worker never sees WebSocket traffic; the console socket path is under /api/ as well.
    runtimeCaching: [
      { urlPattern: ({ url }) => url.pathname.includes('/api/'), handler: 'NetworkOnly' },
    ],
    globPatterns: [
      '**/*.{js,css,html}',
      'fonts/*.woff2',
      'icons/*.png',
      'brand/*.png',
      'favicon.ico',
    ],
  },
})

// Every watched file is read again on each round, over the slow Windows mount. Only what the
// page is built from is watched, so page requests do not wait behind docs, e2e or stray folders.
const WATCHED = /^(src|public|index\.html|vite\.config\.ts|package\.json|tsconfig.*\.json|\.env.*)$/

function isUnwatched(path: string) {
  const [top] = relative(import.meta.dirname, path).split(sep)
  return top !== '' && top !== '..' && !WATCHED.test(top)
}

// https://vite.dev/config/
export default defineConfig({
  // GitHub Pages serves the repo under /<repo>/, so CI sets VITE_BASE=/<repo>/.
  // Local dev and docker leave it unset and stay on /.
  base: process.env.VITE_BASE ?? '/',
  plugins: [react(), tailwindcss(), pwa],
  test: {
    // Vitest owns the unit tests in src. The Playwright suite runs a real browser.
    exclude: [...configDefaults.exclude, 'e2e/**'],
    setupFiles: ['src/test-setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      // Tests, type declarations and the browser entry point (it only mounts the app).
      exclude: ['src/**/*.test.{ts,tsx}', 'src/**/*.d.ts', 'src/main.tsx', 'src/test-setup.ts'],
      reporter: ['text', 'html'],
      // The project floor: a drop below 98% fails `pnpm test:coverage` and CI.
      thresholds: {
        statements: 98,
        branches: 98,
        functions: 98,
        lines: 98,
        // Security-critical input checks are held to the strictest bar.
        'src/features/auth/validation.ts': {
          statements: 100,
          branches: 100,
          functions: 100,
          lines: 100,
        },
      },
    },
  },
  server: {
    // Reachable from the browser only if it binds all interfaces: inside the container
    // 127.0.0.1 is not the host.
    host: true,
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: apiTarget(),
        changeOrigin: true,
      },
    },
    watch: {
      // Source is bind-mounted from a Windows drive, where inotify events are unreliable.
      usePolling: true,
      interval: 2000,
      binaryInterval: 2000,
      ignored: isUnwatched,
    },
  },
})
