// Both settings are public: the client id and the authorization endpoint. No client secret reaches the page.
export type GoogleConfig = { authorizeUrl: string; clientId: string }

export type GoogleEnv = { VITE_GOOGLE_AUTHORIZE_URL?: string; VITE_GOOGLE_CLIENT_ID?: string }

const LOOPBACK_HOSTS = ['localhost', '127.0.0.1', '[::1]']

function parseUrl(value: string): URL | null {
  try {
    return new URL(value)
  } catch {
    return null
  }
}

function isSecureEndpoint(url: URL): boolean {
  if (url.protocol === 'https:') return true
  return url.protocol === 'http:' && LOOPBACK_HOSTS.includes(url.hostname)
}

/** The Google sign-in settings, or null when the button must stay off. */
export function googleSettings(): GoogleConfig | null {
  return googleConfig({
    VITE_GOOGLE_AUTHORIZE_URL: import.meta.env.VITE_GOOGLE_AUTHORIZE_URL,
    VITE_GOOGLE_CLIENT_ID: import.meta.env.VITE_GOOGLE_CLIENT_ID,
  })
}

/** The Google sign-in settings from an env object, or null when the button must stay off. */
export function googleConfig(env: GoogleEnv): GoogleConfig | null {
  const clientId = env.VITE_GOOGLE_CLIENT_ID
  const endpoint = env.VITE_GOOGLE_AUTHORIZE_URL
  if (!clientId || !endpoint) return null
  const url = parseUrl(endpoint)
  if (url === null || !isSecureEndpoint(url)) return null
  return { authorizeUrl: url.href, clientId }
}
