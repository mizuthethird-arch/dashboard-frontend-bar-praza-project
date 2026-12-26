import { describe, expect, it } from 'vitest'

// A plain <a> to one of the panel's own pages makes the browser load the whole app again. Those
// links go through the router's Link. Plain ones stay right for other sites, files, API downloads
// and new tabs. An address that comes in through a variable cannot be read from the source.

const sources = import.meta.glob<string>(['../**/*.tsx', '!../**/*.test.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
})

const PLAIN_LINK = /<a\s(?:=>|[^>])*>/g
const HREF = /\shref=(?:"([^"]*)"|\{(.*?)\}(?=[\s>]))/s
const OWN_PAGE = /\b[A-Z_]+_ROUTE\b|^['"`]?\/(?!\/|api\/)/

/** The addresses of the plain links in a source text that lead to a page of the panel. */
function reloadingLinks(source: string): string[] {
  return [...source.matchAll(PLAIN_LINK)]
    .map(([tag]) => tag)
    .filter((tag) => !/target="_blank"|\sdownload\b/.test(tag))
    .map((tag) => HREF.exec(tag))
    .map((match) => match?.[1] ?? match?.[2] ?? '')
    .filter((href) => OWN_PAGE.test(href))
}

describe('links between the pages of the panel', () => {
  it.each([
    '<a href={HOURS_ROUTE}>',
    '<a\n  className={`x ${Y}`}\n  href={`${TEAM_ROUTE}?tab=1`}\n>',
    '<a href="/pedidos">',
    '<a className="x" href={\'/stock\'}>',
  ])('finds the reload in %s', (source) => {
    expect(reloadingLinks(source)).toHaveLength(1)
  })

  it.each([
    '<Link to={HOURS_ROUTE}>',
    '<a href="https://web.whatsapp.com/">',
    '<a href={`/api/v1/events/${id}/rsvps?format=csv`}>',
    '<a href={`data:text/plain,${text}`}>',
    '<a href={HOURS_ROUTE} target="_blank">',
    '<a href="/guia.pdf" download>',
  ])('leaves %s alone', (source) => {
    expect(reloadingLinks(source)).toEqual([])
  })

  it('are never plain links that load the app again', () => {
    expect(Object.keys(sources)).toContain('../features/dashboard/HoursCard.tsx')
    const found = Object.entries(sources).flatMap(([file, source]) =>
      reloadingLinks(source).map((href) => `${file}: ${href}`),
    )
    expect(found).toEqual([])
  })
})
