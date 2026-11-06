/// <reference types="node" />
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// Enforces the Bar Praza design guide in code: colors, fonts, type scale and
// token usage. Every file under src is scanned, except test files. Files are
// read from disk, because Vitest does not return CSS contents through ?raw.

const SRC_DIR = fileURLToPath(new URL('..', import.meta.url))
const SCANNED_EXTENSIONS = ['.ts', '.tsx', '.css', '.svg']

function readSourceTree(dir: string): Record<string, string> {
  const sources: Record<string, string> = {}
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      Object.assign(sources, readSourceTree(path))
      continue
    }
    const isTest = /\.test\.(ts|tsx)$/.test(entry.name)
    if (isTest || !SCANNED_EXTENSIONS.some((extension) => entry.name.endsWith(extension))) continue
    const key = `src/${relative(SRC_DIR, path).split(sep).join('/')}`
    sources[key] = readFileSync(path, 'utf8')
  }
  return sources
}

const sources = readSourceTree(SRC_DIR)

const TOKENS_FILE = 'src/styles/tokens.css'
const tokensCss = sources[TOKENS_FILE]

// Design artwork that ships with fixed day colors. Listed here on purpose, so
// the exception is visible in review. Add a file only with a reason.
const FIXED_ARTWORK = new Set([
  'src/assets/login-illustration.svg',
  'src/assets/login/arcs.svg',
  'src/assets/login/bartender.svg',
  'src/assets/login/hola.svg',
  'src/assets/login/olive.svg',
  'src/assets/login/pigeon.svg',
  'src/assets/login/squiggle.svg',
])

const isTokenFile = (file: string) => file === TOKENS_FILE
const isExempt = (file: string) => isTokenFile(file) || FIXED_ARTWORK.has(file)

const RAW_COLOR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla)\(/
const FONT_FAMILY_NAME = /\b(?:Bungee|Archivo|Helvetica Neue|Arial Black|Impact)\b/
const ARBITRARY_TYPE = /\b(?:text|leading|tracking)-\[\d/
const TAILWIND_PALETTE_COLOR =
  /\b(?:bg|text|border|fill|stroke|ring|shadow|outline|accent|caret|decoration|divide|placeholder|from|via|to)-(?:white|black|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)(?:-\d{2,3})?)\b/

function violationsFor(pattern: RegExp): string[] {
  const found: string[] = []
  for (const [file, content] of Object.entries(sources)) {
    if (isExempt(file)) continue
    content.split('\n').forEach((line, index) => {
      if (pattern.test(line)) found.push(`${file}:${index + 1}: ${line.trim()}`)
    })
  }
  return found
}

function declaredTokens(): Set<string> {
  return new Set([...tokensCss.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((match) => match[1]))
}

function hexTokens(block: string): Record<string, string> {
  const entries = [...block.matchAll(/(--[a-z-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)]
  return Object.fromEntries(entries.map((match) => [match[1], match[2].toLowerCase()]))
}

const dayBlock = [...tokensCss.matchAll(/:root\s*\{([^}]*)\}/g)].map((match) => match[1]).join('\n')
const nightBlock = tokensCss.match(/:root\[data-theme=['"]night['"]\]\s*\{([^}]*)\}/)?.[1] ?? ''

describe('colors', () => {
  it('uses no raw hex, rgb or hsl values outside the tokens file', () => {
    expect(violationsFor(RAW_COLOR)).toEqual([])
  })

  it('uses only theme color utilities, never the default Tailwind palette', () => {
    expect(violationsFor(TAILWIND_PALETTE_COLOR)).toEqual([])
  })

  it('defines the day palette exactly as the design guide specifies', () => {
    expect(hexTokens(dayBlock)).toMatchObject({
      '--paper': '#e9e1d3',
      '--paper-deep': '#ddd4c4',
      '--ink': '#1c1a17',
      '--ink-muted': '#5a5249',
      '--band': '#1c1a17',
      '--on-band': '#e9e1d3',
      '--naranja': '#e8892b',
      '--naranja-text': '#9a4e12',
      '--olive': '#55632a',
      '--vino': '#9c2f24',
      '--shadow-color': '#1c1a17',
    })
  })

  it('defines every day color again for night, with no missing or extra tokens', () => {
    const day = Object.keys(hexTokens(dayBlock)).sort()
    const night = Object.keys(hexTokens(nightBlock)).sort()
    expect(night).toEqual(day)
  })

  it('defines the night palette exactly as the dark reference specifies', () => {
    expect(hexTokens(nightBlock)).toMatchObject({
      '--paper': '#151412',
      '--paper-deep': '#221e1b',
      '--band': '#0c0b09',
      '--ink': '#efe8d8',
      '--shadow-color': '#e8892b',
    })
  })
})

describe('fonts', () => {
  it('uses the design typefaces only through tokens', () => {
    expect(violationsFor(FONT_FAMILY_NAME)).toEqual([])
  })

  it('maps display to Bungee and body to Archivo', () => {
    expect(tokensCss).toMatch(/--typeface-display:\s*Bungee/)
    expect(tokensCss).toMatch(/--typeface-body:\s*Archivo/)
  })
})

describe('type scale', () => {
  it('sets font sizes, line heights and tracking only through type tokens', () => {
    expect(violationsFor(ARBITRARY_TYPE)).toEqual([])
  })

  it('defines the guide type roles with their exact sizes', () => {
    expect(tokensCss).toMatch(/--text-display-xl:\s*400 72px \/ 72px var\(--typeface-display\)/)
    expect(tokensCss).toMatch(/--text-heading:\s*700 28px \/ 34px var\(--typeface-body\)/)
    expect(tokensCss).toMatch(/--text-body:\s*400 16px \/ 24px var\(--typeface-body\)/)
    expect(tokensCss).toMatch(/--text-caption:\s*600 12px \/ 16px var\(--typeface-body\)/)
  })
})

describe('token references', () => {
  it('references only tokens that tokens.css defines', () => {
    const defined = declaredTokens()
    const undefinedRefs: string[] = []
    for (const [file, content] of Object.entries(sources)) {
      if (isTokenFile(file)) continue
      content.split('\n').forEach((line, index) => {
        for (const match of line.matchAll(/var\((--[a-z0-9-]+)/g)) {
          if (!defined.has(match[1])) undefinedRefs.push(`${file}:${index + 1}: ${match[1]}`)
        }
      })
    }
    expect(undefinedRefs).toEqual([])
  })
})

describe('responsive layout', () => {
  const loginPage = sources['src/features/auth/LoginPage.tsx']

  it('treats every width below 1280 as the mobile layout', () => {
    // The desktop layout may only start at xl (1280px). A md/sm/lg layout class
    // here would move that breakpoint and silently change the mobile design.
    expect(loginPage).toMatch(/\bxl:/)
    expect(loginPage).not.toMatch(/\b(?:sm|md|lg):/)
  })

  it('declares the compact layout tokens the login page uses', () => {
    for (const token of [
      '--band-width-mobile',
      '--wordmark-letter-size-mobile',
      '--wordmark-gap-mobile',
      '--text-band-label-mobile',
    ]) {
      expect(tokensCss).toContain(`${token}:`)
      expect(loginPage).toContain(`var(${token})`)
    }
  })
})
