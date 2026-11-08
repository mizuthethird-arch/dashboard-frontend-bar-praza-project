// The "remember this device" choice made at sign-in. It is only a flag, kept so the box
// comes back ticked on the next visit. No session or token is written here.
const STORAGE_KEY = 'praza-remember-device'

export function savedRememberDevice(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'yes'
  } catch {
    return false
  }
}

export function saveRememberDevice(remember: boolean) {
  try {
    localStorage.setItem(STORAGE_KEY, remember ? 'yes' : 'no')
  } catch {
    // Storage refused: the box still works, but the choice lasts only for this visit.
  }
}
