/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// Static evidence that the shipped code has no unsafe sinks and no committed secrets.
// CodeQL and the dependency audit run in CI; this is the fast local check.

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const SKIPPED_DIRS = new Set(['node_modules', 'dist', 'coverage', '.git', 'agents-brain'])
const SCANNED = /\.(ts|tsx|js|jsx|css|html|json|ya?ml|svg)$/

function readTree(dir: string): Record<string, string> {
  const files: Record<string, string> = {}
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (!SKIPPED_DIRS.has(entry.name) && !entry.name.startsWith('.')) {
        Object.assign(files, readTree(path))
      } else if (entry.name === '.github') {
        Object.assign(files, readTree(path))
      }
      continue
    }
    if (SCANNED.test(entry.name) && entry.name !== 'pnpm-lock.yaml') {
      files[relative(ROOT, path).split(sep).join('/')] = readFileSync(path, 'utf8')
    }
  }
  return files
}

const all = readTree(ROOT)
const isTest = (file: string) => /\.test\.(ts|tsx)$/.test(file) || file.startsWith('e2e/')
const shipped = Object.entries(all).filter(
  ([file]) => file.startsWith('src/') && !isTest(file) && /\.(ts|tsx)$/.test(file),
)

function matches(entries: [string, string][], pattern: RegExp) {
  return entries.flatMap(([file, content]) =>
    content
      .split('\n')
      .map((line, index) => ({ line, at: `${file}:${index + 1}` }))
      .filter(({ line }) => pattern.test(line))
      .map(({ at, line }) => `${at}: ${line.trim()}`),
  )
}

describe('[SEC] REQ-SINK: no unsafe HTML or code-execution sinks ship', () => {
  it.each([
    ['dangerouslySetInnerHTML', /dangerouslySetInnerHTML/],
    ['innerHTML / outerHTML assignment', /\.(?:inner|outer)HTML\s*=/],
    ['insertAdjacentHTML', /insertAdjacentHTML/],
    ['document.write', /document\.write/],
    ['eval', /\beval\s*\(/],
    ['new Function', /new\s+Function\s*\(/],
    ['string timers', /set(?:Timeout|Interval)\s*\(\s*['"`]/],
    ['javascript: URLs', /javascript:/i],
  ])('has no %s in shipped code', (_label, pattern) => {
    expect(matches(shipped, pattern)).toEqual([])
  })

  it('keeps the page free of inline scripts and event-handler attributes', () => {
    const html = Object.entries(all).filter(([file]) => file === 'index.html')
    expect(matches(html, /<script(?![^>]*\bsrc=)/i)).toEqual([])
    expect(matches(html, /\son\w+\s*=/i)).toEqual([])
  })
})

describe('[SEC] REQ-SECRET: no secrets are committed', () => {
  const scanned = Object.entries(all)

  it.each([
    ['GitHub token', /\b(?:github_pat_|gh[pousr]_)[A-Za-z0-9_]{20,}/],
    ['AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
    ['private key block', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
    ['Slack token', /\bxox[baprs]-[A-Za-z0-9-]{10,}/],
    ['Stripe or API-style secret key', /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}/],
    ['bearer credential literal', /Bearer\s+[A-Za-z0-9._-]{20,}/],
  ])('has no %s anywhere in the repository sources', (_label, pattern) => {
    expect(matches(scanned, pattern)).toEqual([])
  })

  it('assigns no credential-named value in shipped code', () => {
    const assignment =
      /\b(?:api[_-]?key|apikey|secret|token|passwd|password|client[_-]?secret)\w*\s*[:=]\s*['"`][^'"`\s]{4,}/i
    expect(matches(shipped, assignment)).toEqual([])
  })

  // The build variables the client may read by name. Any other import.meta.env name is refused.
  const CLIENT_ENV = [
    'BASE_URL',
    'MODE',
    'DEV',
    'PROD',
    'SSR',
    'VITE_API_MOCK',
    'VITE_GOOGLE_CLIENT_ID',
    'VITE_GOOGLE_AUTHORIZE_URL',
    'VITE_PUBLIC_SITE_URL',
  ]
  const otherEnvRead = new RegExp(`import\\.meta\\.env\\.(?!(?:${CLIENT_ENV.join('|')})\\b)\\w+`)

  it('reads no environment secret in the client', () => {
    expect(matches(shipped, otherEnvRead)).toEqual([])
    expect(matches(shipped, /import\.meta\.env\s*\[/)).toEqual([])
  })

  it('still refuses any VITE_ name outside the list, and allows the two Google names', () => {
    expect(otherEnvRead.test('const key = import.meta.env.VITE_STRIPE_KEY')).toBe(true)
    expect(otherEnvRead.test('import.meta.env.VITE_GOOGLE_CLIENT_ID')).toBe(false)
    expect(otherEnvRead.test('import.meta.env.VITE_GOOGLE_AUTHORIZE_URL')).toBe(false)
  })

  it('passes no whole import.meta.env object on, and reads the Google settings by name', () => {
    expect(matches(shipped, /import\.meta\.env\s*[,)]/)).toEqual([])
    expect(matches(shipped, /import\.meta\.env\.VITE_GOOGLE_CLIENT_ID\b/)).not.toEqual([])
    expect(matches(shipped, /import\.meta\.env\.VITE_GOOGLE_AUTHORIZE_URL\b/)).not.toEqual([])
  })
})

describe('[SEC] REQ-DEP: the supply chain is checked in CI', () => {
  const ci = all['.github/workflows/ci.yml'] ?? ''

  it('audits dependencies and fails on high or critical findings', () => {
    expect(ci).toMatch(/pnpm audit[^\n]*--audit-level[= ]high/)
  })

  it('keeps the audit report as an artifact', () => {
    expect(ci).toContain('actions/upload-artifact')
  })

  it('runs CodeQL static analysis on every pull request', () => {
    const codeql = all['.github/workflows/codeql.yml'] ?? ''
    expect(codeql).toContain('github/codeql-action/analyze')
    expect(codeql).toMatch(/pull_request/)
    expect(codeql).toMatch(/javascript-typescript/)
  })

  it('keeps the CodeQL report as an artifact so it works without code scanning enabled', () => {
    const codeql = all['.github/workflows/codeql.yml'] ?? ''
    expect(codeql).toMatch(/upload:\s*never/)
    expect(codeql).toContain('actions/upload-artifact')
  })
})

describe('[SEC] REQ-ORIGIN: the page loads nothing from another origin', () => {
  const page = Object.entries(all).filter(
    ([file]) => file === 'index.html' || (file.startsWith('src/') && file.endsWith('.css')),
  )

  it('references no Google Fonts host', () => {
    expect(matches(page, /fonts\.(?:googleapis|gstatic)\.com/)).toEqual([])
  })

  it('references no third-party origin in index.html or CSS', () => {
    expect(matches(page, /(?:href|src|url\()\s*=?\s*['"(]?\s*(?:https?:)?\/\//i)).toEqual([])
  })

  it('self-hosts Archivo and Bungee as woff2', () => {
    const fonts = all['src/styles/fonts.css'] ?? ''
    expect(fonts).toMatch(/font-family:\s*'Archivo'[\s\S]*?url\('\/fonts\/archivo-[\w-]+\.woff2'\)/)
    expect(fonts).toMatch(/font-family:\s*'Bungee'[\s\S]*?url\('\/fonts\/bungee-[\w-]+\.woff2'\)/)
  })
})
