// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { Markdown } from './markdown'

afterEach(cleanup)

describe('Markdown', () => {
  it('draws headings, paragraphs, lists, bold and links', () => {
    render(
      <Markdown
        text={
          '# Título\n## Sub\nUna línea\nsigue aquí.\n- uno\n- **dos**\nFin con [mapa](https://maps.test/a) y [casa](/agenda).'
        }
      />,
    )
    expect(screen.getByRole('heading', { level: 2, name: 'Título' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 3, name: 'Sub' })).toBeTruthy()
    expect(screen.getByText('Una línea sigue aquí.')).toBeTruthy()
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByText('dos').tagName).toBe('STRONG')
    expect(screen.getByRole('link', { name: 'mapa' }).getAttribute('href')).toBe(
      'https://maps.test/a',
    )
    expect(screen.getByRole('link', { name: 'casa' }).getAttribute('href')).toBe('/agenda')
  })

  it('never makes links of other schemes or protocol-relative addresses', () => {
    render(<Markdown text={'[a](javascript:alert(1)) [b](//evil.test) [c](http://x.test)'} />)
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('draws uploaded images only, and leaves the description of any other', () => {
    render(
      <Markdown
        text={
          '![La barra](/media/content/m1/1600.webp)\n\n![Fuera](https://evil.test/x.webp) ![Otra](/media/content/../x/1600.webp)'
        }
      />,
    )
    const images = screen.getAllByRole('img')
    expect(images).toHaveLength(1)
    expect(images[0]?.getAttribute('src')).toBe('/media/content/m1/1600.webp')
    expect(images[0]?.getAttribute('alt')).toBe('La barra')
    expect(screen.getByText(/Fuera/)).toBeTruthy()
  })

  it('shows raw HTML as text', () => {
    const { container } = render(<Markdown text={'<img src=x onerror=alert(1)>'} />)
    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeTruthy()
  })

  it('ends a list before a paragraph and a paragraph before a list', () => {
    render(<Markdown text={'Antes\n- uno\nDespués\n\n'} />)
    expect(screen.getByText('Antes')).toBeTruthy()
    expect(screen.getByText('Después')).toBeTruthy()
  })
})
