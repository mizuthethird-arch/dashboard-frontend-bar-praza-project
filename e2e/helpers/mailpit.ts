const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://127.0.0.1:8025'
const POLL_INTERVAL_MS = 250
const POLL_TIMEOUT_MS = 10_000

interface MailpitSearch {
  messages: { ID: string }[]
}

interface MailpitMessage {
  Text: string
}

async function mailpit(path: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(`${MAILPIT_URL}/api/v1${path}`, init)
  if (!response.ok)
    throw new Error(`Mailpit ${init?.method ?? 'GET'} ${path} answered ${response.status}`)
  return response
}

/** Deletes every message, so the next one read is the one the test is about to cause. */
export async function clearMailbox(): Promise<void> {
  await mailpit('/messages', { method: 'DELETE' })
}

/**
 * The plain-text body of the newest message sent to the address. Waits for it: the API sends
 * the mail after it answers.
 */
export async function latestMailTo(address: string): Promise<string> {
  const deadline = Date.now() + POLL_TIMEOUT_MS
  while (Date.now() < deadline) {
    const search = await mailpit(`/search?query=${encodeURIComponent(`to:${address}`)}`)
    const found = (await search.json()) as MailpitSearch
    const newest = found.messages[0]
    if (newest)
      return ((await (await mailpit(`/message/${newest.ID}`)).json()) as MailpitMessage).Text
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS))
  }
  throw new Error(`No mail to ${address} reached Mailpit within ${POLL_TIMEOUT_MS} ms`)
}

/** The six digits of the sign-in code in the newest mail to the address. */
export async function readSignInCode(address: string): Promise<string> {
  const text = await latestMailTo(address)
  const match = /\b(\d{3}) (\d{3})\b/.exec(text)
  if (!match) throw new Error('The mail has no six-digit code')
  return `${match[1]}${match[2]}`
}

/** The link in the newest mail to the address: the password reset and the PIN reset mails carry one. */
export async function readLink(address: string): Promise<string> {
  const text = await latestMailTo(address)
  const match = /https?:\/\/\S+/.exec(text)
  if (!match) throw new Error('The mail has no link')
  return match[0]
}
