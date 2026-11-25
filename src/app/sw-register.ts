import { registerSW } from 'virtual:pwa-register'

type Register = typeof registerSW

/**
 * Registers the service worker. When a new version is installed and waiting, onUpdateReady gets
 * the function that activates it and reloads the page. Nothing reloads on its own.
 */
export function registerServiceWorker(
  onUpdateReady: (reload: () => void) => void,
  register: Register = registerSW,
) {
  const updateWorker = register({
    onNeedRefresh: () => onUpdateReady(() => void updateWorker(true)),
  })
}

/** True while a modal dialog is on the page: a reload then would throw away what the user is doing. */
export function isDialogOpen(): boolean {
  return document.querySelector('[role="dialog"], [role="alertdialog"], dialog[open]') !== null
}
