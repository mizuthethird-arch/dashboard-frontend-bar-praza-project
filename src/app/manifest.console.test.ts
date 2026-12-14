// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const manifest = JSON.parse(
  readFileSync(join(process.cwd(), 'public', 'manifest.webmanifest'), 'utf8'),
) as { start_url: string; scope: string; display: string }

describe('the installed console', () => {
  it('opens on the console and stays inside the whole app', () => {
    expect(manifest.start_url).toBe('/console')
    expect(manifest.scope).toBe('/')
    expect(manifest.display).toBe('standalone')
  })
})
