/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// The favicon and the installable-app (PWA) identity: the files exist, are the size
// they claim, and the page and the manifest point at them.

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const PUBLIC = join(ROOT, 'public')
const html = readFileSync(join(ROOT, 'index.html'), 'utf8')
const tokens = readFileSync(join(ROOT, 'src/styles/tokens.css'), 'utf8')
const PNG_SIGNATURE = '89504e470d0a1a0a'

type ManifestIcon = { src: string; sizes: string; type: string; purpose?: string }
type Manifest = {
  name: string
  short_name: string
  start_url: string
  scope: string
  display: string
  lang: string
  background_color: string
  theme_color: string
  icons: ManifestIcon[]
}

const manifest = JSON.parse(readFileSync(join(PUBLIC, 'manifest.webmanifest'), 'utf8')) as Manifest

const publicFile = (url: string) => join(PUBLIC, url.replace(/^\//, ''))

function pngSize(path: string) {
  const bytes = readFileSync(path)
  expect(bytes.subarray(0, 8).toString('hex')).toBe(PNG_SIGNATURE)
  return `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`
}

function tagsOf(name: 'link' | 'meta') {
  return [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'g'))].map((match) => match[0])
}

const linkWith = (needle: string) => tagsOf('link').find((tag) => tag.includes(needle))
const attr = (tag: string | undefined, name: string) =>
  tag?.match(new RegExp(`${name}="([^"]*)"`))?.[1]

describe('favicon', () => {
  it('serves a multi-size favicon.ico with 16, 32 and 48 pixel images', () => {
    const ico = readFileSync(join(PUBLIC, 'favicon.ico'))

    expect(ico.readUInt16LE(0)).toBe(0)
    expect(ico.readUInt16LE(2)).toBe(1)
    const count = ico.readUInt16LE(4)
    const sizes = Array.from({ length: count }, (_, index) => ico[6 + index * 16] || 256)
    expect(sizes.sort((a, b) => a - b)).toEqual([16, 32, 48])
  })

  it('links the .ico and a 32px PNG from the page head', () => {
    const ico = linkWith('/favicon.ico')
    expect(attr(ico, 'rel')).toBe('icon')
    expect(attr(ico, 'sizes')).toBe('48x48')

    const png = linkWith('/icons/favicon-32.png')
    expect(attr(png, 'rel')).toBe('icon')
    expect(attr(png, 'type')).toBe('image/png')
    expect(attr(png, 'sizes')).toBe('32x32')
    expect(pngSize(publicFile('/icons/favicon-32.png'))).toBe('32x32')
  })

  it('links a 180px apple touch icon', () => {
    const tag = linkWith('apple-touch-icon')

    expect(attr(tag, 'href')).toBe('/icons/apple-touch-icon.png')
    expect(pngSize(publicFile(attr(tag, 'href') as string))).toBe('180x180')
  })
})

describe('web app manifest', () => {
  it('is linked from the page head', () => {
    expect(attr(linkWith('rel="manifest"'), 'href')).toBe('/manifest.webmanifest')
  })

  it('names the app and starts it standalone on the console', () => {
    expect(manifest.name).toBe('Bar Praza')
    expect(manifest.short_name).toBe('Praza')
    expect(manifest.lang).toBe('es')
    expect(manifest.start_url).toBe('/console')
    expect(manifest.scope).toBe('/')
    expect(manifest.display).toBe('standalone')
  })

  it('uses the day paper as its splash and toolbar colour', () => {
    const paper = tokens.match(/--paper:\s*(#[0-9a-f]{6})/i)?.[1]

    expect(paper).toBeDefined()
    expect(manifest.background_color).toBe(paper)
    expect(manifest.theme_color).toBe(paper)
  })

  it('declares 192 and 512 icons, plus a maskable 512', () => {
    const summary = manifest.icons.map(({ sizes, purpose = 'any' }) => `${sizes} ${purpose}`)

    expect(summary).toEqual(['192x192 any', '512x512 any', '512x512 maskable'])
  })

  it.each(manifest.icons)('ships $src at the size it declares', (icon) => {
    expect(icon.type).toBe('image/png')
    expect(existsSync(publicFile(icon.src))).toBe(true)
    expect(pngSize(publicFile(icon.src))).toBe(icon.sizes)
  })

  it('keeps the maskable icon apart from the regular one (it has a safe margin)', () => {
    const regular = manifest.icons.find((icon) => icon.sizes === '512x512' && !icon.purpose)
    const maskable = manifest.icons.find((icon) => icon.purpose === 'maskable')

    expect(regular?.src).toBeDefined()
    expect(maskable?.src).toBeDefined()
    expect(maskable?.src).not.toBe(regular?.src)
  })
})

describe('navigation fallback', () => {
  it('keeps the magic, reset and Google callback links off the navigation fallback', () => {
    const viteConfig = readFileSync(join(ROOT, 'vite.config.ts'), 'utf8')
    const denylist = viteConfig.match(/navigateFallbackDenylist:\s*\[([^\]]*)\]/)?.[1] ?? ''

    expect(denylist).toContain('/\\/auth\\/magic/')
    expect(denylist).toContain('/\\/auth\\/reset/')
    expect(denylist).toContain('/\\/auth\\/google/')
  })
})

describe('service worker', () => {
  it('never answers an API call from its cache', () => {
    const viteConfig = readFileSync(join(ROOT, 'vite.config.ts'), 'utf8')

    expect(viteConfig).toMatch(/pathname\.includes\('\/api\/'\),\s*handler: 'NetworkOnly'/)
    expect(viteConfig).toContain('navigateFallbackDenylist: [/\\/api\\//')
  })
})

describe('push in the service worker', () => {
  it('imports the push worker, which shows the notice and opens the console on a tap', () => {
    const viteConfig = readFileSync(join(ROOT, 'vite.config.ts'), 'utf8')
    const worker = readFileSync(join(ROOT, 'public/push-sw.js'), 'utf8')

    expect(viteConfig).toContain("importScripts: ['push-sw.js']")
    expect(worker).toContain("addEventListener('push'")
    expect(worker).toContain("addEventListener('notificationclick'")
    expect(existsSync(publicFile('/icons/icon-192.png'))).toBe(true)
  })
})

describe('page head', () => {
  it('sets the browser toolbar colour for the day and the night theme', () => {
    const colours = tagsOf('meta')
      .filter((tag) => attr(tag, 'name') === 'theme-color')
      .map((tag) => `${attr(tag, 'media') ?? ''}|${attr(tag, 'content')}`)

    expect(colours).toEqual([
      '(prefers-color-scheme: light)|#e9e1d3',
      '(prefers-color-scheme: dark)|#151412',
    ])
  })
})
