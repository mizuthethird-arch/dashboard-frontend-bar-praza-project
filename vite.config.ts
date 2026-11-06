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
