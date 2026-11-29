import type { GoogleConfig } from './google-config'
import { randomBase64Url, s256Challenge } from './google-pkce'
import { GOOGLE_CALLBACK_ROUTE } from './routes'

// The one key the sign-in attempt lives under, in this tab's session. The callback reads and removes it.
export const GOOGLE_ATTEMPT_KEY = 'bp-google-attempt'

const SCOPE = 'openid email profile'

export type GoogleAttempt = { state: string; nonce: string; verifier: string }

function authorizeUrl(
  config: GoogleConfig,
  origin: string,
  attempt: GoogleAttempt,
  challenge: string,
): string {
  const url = new URL(config.authorizeUrl)
  const params = {
    response_type: 'code',
    client_id: config.clientId,
    redirect_uri: `${origin}${GOOGLE_CALLBACK_ROUTE}`,
    scope: SCOPE,
    state: attempt.state,
    nonce: attempt.nonce,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  }
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value)
  return url.href
}

/** The authorization URL of a new attempt, or null when this browser cannot start one. */
export async function startGoogleSignIn(
  config: GoogleConfig,
  origin: string,
): Promise<string | null> {
  try {
    const attempt = {
      state: randomBase64Url(),
      nonce: randomBase64Url(),
      verifier: randomBase64Url(),
    }
    const challenge = await s256Challenge(attempt.verifier)
    sessionStorage.setItem(GOOGLE_ATTEMPT_KEY, JSON.stringify(attempt))
    return authorizeUrl(config, origin, attempt, challenge)
  } catch {
    return null
  }
}

/** Starts the sign-in and hands its authorization URL to go. False when it cannot start. */
export async function goToGoogle(
  config: GoogleConfig,
  origin: string,
  go: (url: string) => void,
): Promise<boolean> {
  const url = await startGoogleSignIn(config, origin)
  if (url === null) return false
  go(url)
  return true
}
