// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const manifest = JSON.parse(
  readFileSync(join(process.cwd(), 'public', 'manifest.webmanifest'), 'utf8'),
) as { launch_handler?: { client_mode?: string } }

describe('the installed app', () => {
  it('reuses its window when a link opens it, so a magic link lands in the app', () => {
    expect(manifest.launch_handler?.client_mode).toBe('navigate-existing')
  })
})
