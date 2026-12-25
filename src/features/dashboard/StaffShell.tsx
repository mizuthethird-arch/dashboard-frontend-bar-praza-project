import { useContext, useEffect, useRef, useState, type ReactNode } from 'react'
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
import { loadSidebarData } from './sidebar-data'
import { useResource } from './use-resource'
import type { Me } from './api/contracts'
import type { Resource } from './use-resource'
import { Toast } from '../auth/AuthShell'

/**
 * The frame every signed-in page shares: the sidebar beside the content, or on the phone a bar
 * with a menu drawer. It also signs the visitor out, and says so when that fails.
 */
export function StaffShell({
  current,
  me,
  compact,
  needs,
  children,
}: {
  current: string
  me: Resource<Me>
  compact: boolean
  /** The permission the page needs, or a list of which one is enough. Without it the visitor sees "Sin acceso". */
  needs?: string | readonly string[]
  children: ReactNode
}) {
  const navigate = useNavigate()
  const { api } = useContext(DashboardServices)
  const permissions = me.data?.permissions
  const sidebarData = useResource(
    () => (permissions ? loadSidebarData(api, permissions) : Promise.resolve(undefined)),
    permissions?.join(','),
  ).data
  const { pathname } = useLocation()
  const [menuOpenOn, setMenuOpenOn] = useState<string | undefined>(undefined)
  const menuOpen = menuOpenOn === pathname
  const [signOutFailed, setSignOutFailed] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const signingOut = useRef(false)

  useEffect(() => {
    if (menuOpen) closeButton.current?.focus()
  }, [menuOpen])

  useScrollLock(compact && menuOpen)

  const { leaving: menuLeaving, exit: closeMenu } = useExitMotion(() => {
    setMenuOpenOn(undefined)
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

  const needed = typeof needs === 'string' ? [needs] : needs
  const held = me.data?.permissions
  const denied =
    needed !== undefined && held !== undefined && !needed.some((key) => held.includes(key))

  const sidebar = (
    <Sidebar
      current={current}
      me={me.data}
      meFailed={me.error !== undefined}
      accepting={sidebarData?.accepting}
      counts={sidebarData?.counts}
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
            onClick={menuOpen ? closeMenu : () => setMenuOpenOn(pathname)}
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

      {denied ? <NoAccess /> : children}

      {signOutFailed && (
        <Toast
          message="No se pudo cerrar la sesión. Inténtalo de nuevo."
          onClosed={() => setSignOutFailed(false)}
        />
      )}
    </div>
  )
}
