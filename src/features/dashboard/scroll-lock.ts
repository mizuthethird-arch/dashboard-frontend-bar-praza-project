import { useEffect } from 'react'

/**
 * Freezes the page behind a modal while `active`, and puts it back where it was after. Fixing the
 * body is what stops iOS Safari from scrolling the page under the modal.
 */
export function useScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) return
    const body = document.body
    const scrollY = window.scrollY
    const before = pick(body.style)

    body.style.position = 'fixed'
    body.style.top = `-${scrollY}px`
    body.style.width = '100%'
    body.style.overflow = 'hidden'

    return () => {
      body.style.position = before.position
      body.style.top = before.top
      body.style.width = before.width
      body.style.overflow = before.overflow
      window.scrollTo(0, scrollY)
    }
  }, [active])
}

const pick = (style: CSSStyleDeclaration) => ({
  position: style.position,
  top: style.top,
  width: style.width,
  overflow: style.overflow,
})
