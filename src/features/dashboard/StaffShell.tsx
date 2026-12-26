import { useContext, useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { announceAuthEvent } from '../auth/auth-sync'
import { DASHBOARD_ROUTE, LOGIN_ROUTE } from '../auth/routes'
import { endSession } from '../auth/session'
import { NoAccess } from './NoAccess'
import { useExitMotion } from './exit-motion'
import { keepFocusInside } from './focus-trap'
import { useScrollLock } from './scroll-lock'
import { Sidebar } from './Sidebar'
import { DashboardServices } from './api/services'
import { loadSidebarCounts } from './sidebar-data'
import { StaffFrameStatus, useOrderStatus } from './staff-frame'
import { useResource } from './use-resource'
import type { Me } from './api/contracts'
import type { Resource } from './use-resource'
import { Toast } from '../auth/AuthShell'

type FrameProps = {
  current: string
  me: Resource<Me>
  compact: boolean
  children: ReactNode
}

/**
 * A staff page: its content, or "Sin acceso" without the permission. The menu comes from the
 * layout above the pages; a page shown without that layout brings its own.
 */
export function StaffShell({
  needs,
  children,
  ...frame
}: FrameProps & {
  /** The permission the page needs, or a list of which one is enough. Without it the visitor sees "Sin acceso". */
  needs?: string | readonly string[]
}) {
  const insideFrame = useContext(StaffFrameStatus) !== undefined
  const needed = typeof needs === 'string' ? [needs] : needs
  const held = frame.me.data?.permissions
  const denied =
    needed !== undefined && held !== undefined && !needed.some((key) => held.includes(key))
  const content = denied ? <NoAccess /> : children

  return insideFrame ? content : <StaffFrame {...frame}>{content}</StaffFrame>
}

/**
 * The frame every signed-in page shares: the sidebar beside the content, or on the phone a bar
 * with a menu drawer. It also signs the visitor out, and says so when that fails.
 */
export function StaffFrame({ current, me, compact, children }: FrameProps) {
  const navigate = useNavigate()
  const { api } = useContext(DashboardServices)
  const permissions = me.data?.permissions
  const status = useOrderStatus().data
  const { data: counts, reload } = useResource(
    () => (permissions ? loadSidebarCounts(api, permissions) : Promise.resolve(undefined)),
    permissions?.join(','),
  )
  const { pathname } = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const [shownOn, setShownOn] = useState(pathname)
  // The frame outlives the page, so the drawer closes when the page changes.
  if (shownOn !== pathname) {
    setShownOn(pathname)
    setMenuOpen(false)
  }
  const [signOutFailed, setSignOutFailed] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const signingOut = useRef(false)

  // Another page: the counts load again, and the old ones stay until the new ones arrive.
  const refreshCounts = useEffectEvent(reload)
  const countedOn = useRef(pathname)
  useEffect(() => {
    if (countedOn.current === pathname) return
    countedOn.current = pathname
    refreshCounts()
  }, [pathname])

  useEffect(() => {
    if (menuOpen) closeButton.current?.focus()
  }, [menuOpen])

  useScrollLock(compact && menuOpen)

  const { leaving: menuLeaving, exit: closeMenu } = useExitMotion(() => {
    setMenuOpen(false)
    menuButton.current?.focus()
  })

  const signOut = async () => {
    if (signingOut.current) return
    signingOut.current = true
    const signedOut = await endSession()
    if (!signedOut) {
      signingOut.current = false
      setSignOutFailed(true)
      return
    }
    announceAuthEvent('logout')
    navigate(LOGIN_ROUTE, { replace: true })
  }

  const sidebar = (
    <Sidebar
      current={current}
      me={me.data}
      meFailed={me.error !== undefined}
      accepting={status && !status.paused}
      counts={counts}
      onRetryMe={me.reload}
      onLogout={signOut}
    />
  )

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-paper font-body text-ink md:grid md:grid-cols-[var(--sidebar-width)_minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)]">
      {!compact && sidebar}
      {compact && (
        <header className="flex items-center justify-between bg-band px-4 py-3 text-on-band">
          <Link to={DASHBOARD_ROUTE}>
            <img
              src={`${import.meta.env.BASE_URL}brand/logo-praza.png`}
              alt="Bar Praza"
              width={48}
              height={48}
              className="size-12"
            />
          </Link>
          <button
            type="button"
            ref={menuButton}
            aria-expanded={menuOpen}
            aria-controls="menu-principal"
            onClick={menuOpen ? closeMenu : () => setMenuOpen(true)}
            className="min-h-12 border-[length:var(--line-hair)] border-on-band px-4 py-2 [font:var(--text-price)] text-on-band"
          >
            Menú
          </button>
        </header>
      )}
      {compact && menuOpen && (
        <div
          id="menu-principal"
          data-testid="menu-overlay"
          data-motion="drawer"
          data-leaving={menuLeaving || undefined}
          className="fixed inset-0 z-[var(--z-menu)] flex bg-[var(--scrim)]"
          role="dialog"
          aria-modal="true"
          aria-label="Menú principal"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeMenu()
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') closeMenu()
            else keepFocusInside(event)
          }}
        >
          <div
            data-motion="drawer-panel"
            className="flex h-full w-[var(--drawer-width)] flex-col overscroll-contain bg-band"
          >
            <div className="flex justify-end p-4">
              <button
                ref={closeButton}
                type="button"
                onClick={closeMenu}
                className="min-h-12 border-[length:var(--line-hair)] border-on-band px-4 py-2 [font:var(--text-price)] text-on-band"
              >
                Cerrar menú
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto [&>aside]:h-auto [&>aside]:min-h-full">
              {sidebar}
            </div>
          </div>
        </div>
      )}

      {children}

      {signOutFailed && (
        <Toast
          message="No se pudo cerrar la sesión. Inténtalo de nuevo."
          onClosed={() => setSignOutFailed(false)}
        />
      )}
    </div>
  )
}
