import { vi } from 'vitest'

/** Adds the scrollIntoView that jsdom lacks. `scrolled` lists the text of each element it was called on. */
export function stubScrollIntoView() {
  const scroll = vi.fn<(this: Element, options?: ScrollIntoViewOptions) => void>()
  Object.defineProperty(Element.prototype, 'scrollIntoView', { value: scroll, configurable: true })
  return { scroll, scrolled: () => scroll.mock.contexts.map((element) => element.textContent) }
}

export function removeScrollIntoView() {
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
}
