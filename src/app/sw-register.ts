import { registerSW } from 'virtual:pwa-register'

/** Registers the service worker built by vite-plugin-pwa. */
export function registerServiceWorker() {
  registerSW()
}
