import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { configDefaults, defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  // GitHub Pages serves the repo under /<repo>/, so CI sets VITE_BASE=/<repo>/.
  // Local dev and docker leave it unset and stay on /.
  base: process.env.VITE_BASE ?? '/',
  plugins: [react(), tailwindcss()],
  test: {
    // Vitest owns the unit tests in src. The Playwright suite runs a real browser.
    exclude: [...configDefaults.exclude, 'e2e/**'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      // Tests, type declarations and the browser entry point (it only mounts the app).
      exclude: ['src/**/*.test.{ts,tsx}', 'src/**/*.d.ts', 'src/main.tsx'],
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
    watch: {
      // Source is bind-mounted from a Windows drive, where inotify events are unreliable.
      usePolling: true,
      interval: 300,
    },
  },
})
