// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { removeScrollIntoView, stubScrollIntoView } from '../../test/scroll-into-view'
import { useCurrentInView } from './use-current-in-view'

function Nav({ current }: { current: string }) {
  const nav = useCurrentInView(current)
  return (
    <nav ref={nav}>
      {['uno', 'dos'].map((name) => (
        <a key={name} href={`/${name}`} aria-current={name === current ? 'page' : undefined}>
          {name}
        </a>
      ))}
    </nav>
  )
}

afterEach(() => {
  cleanup()
  removeScrollIntoView()
})

describe('useCurrentInView', () => {
  it('brings the current link into view on mount', () => {
    const { scroll, scrolled } = stubScrollIntoView()
    render(<Nav current="dos" />)
    expect(scrolled()).toEqual(['dos'])
    expect(scroll).toHaveBeenCalledWith({ block: 'nearest', inline: 'center' })
  })

  it('does it again only when the current page changes', () => {
    const { scrolled } = stubScrollIntoView()
    const { rerender } = render(<Nav current="uno" />)
    rerender(<Nav current="uno" />)
    expect(scrolled()).toEqual(['uno'])
    rerender(<Nav current="dos" />)
    expect(scrolled()).toEqual(['uno', 'dos'])
  })

  it('does nothing when no link is the current page', () => {
    const { scroll } = stubScrollIntoView()
    render(<Nav current="tres" />)
    expect(scroll).not.toHaveBeenCalled()
  })

  it('does not break in a browser without scrollIntoView', () => {
    render(<Nav current="dos" />)
    expect(screen.getByRole('link', { name: 'dos' })).toBeTruthy()
  })
})
