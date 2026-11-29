import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { Toast } from '../auth/LoginPage'
import { announceAuthEvent } from '../auth/auth-sync'
import { DASHBOARD_ROUTE, LOGIN_ROUTE } from '../auth/routes'
import { endSession } from '../auth/session'
import { keepFocusInside } from './focus-trap'
import { Sidebar } from './Sidebar'
import type { Me } from './api/contracts'
import type { Resource } from './use-resource'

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
  /** The permission the page needs. A visitor who lacks it sees "Sin acceso" instead of the page. */
  needs?: string
  children: ReactNode
}) {
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const [signOutFailed, setSignOutFailed] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const signingOut = useRef(false)

  useEffect(() => {
    if (menuOpen) closeButton.current?.focus()
  }, [menuOpen])

  const closeMenu = () => {
    setMenuOpen(false)
    menuButton.current?.focus()
  }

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

  const denied =
    needs !== undefined && me.data !== undefined && !me.data.permissions.includes(needs)

  const sidebar = (
    <Sidebar
      current={current}
      me={me.data}
      meFailed={me.error !== undefined}
      onRetryMe={me.reload}
      onLogout={signOut}
    />
  )

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-paper text-ink md:grid md:grid-cols-[var(--sidebar-width)_minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)]">
      {!compact && sidebar}
      {compact && (
        <header className="flex items-center justify-between bg-band px-4 py-3 text-on-band">
          <a href={DASHBOARD_ROUTE}>
            <img
              src={`${import.meta.env.BASE_URL}brand/logo-praza.png`}
              alt="Bar Praza"
              width={48}
              height={48}
              className="size-12"
            />
          </a>
          <button
            type="button"
            ref={menuButton}
            aria-expanded={menuOpen}
            aria-controls="menu-principal"
            onClick={() => setMenuOpen((value) => !value)}
            className="border-[length:var(--line-hair)] border-on-band px-3 py-2 [font:var(--text-price)] text-on-band"
          >
            Menú
          </button>
        </header>
      )}
      {compact && menuOpen && (
        <div
          id="menu-principal"
          className="fixed inset-0 z-[var(--z-menu)] flex flex-col bg-band"
          role="dialog"
          aria-modal="true"
          aria-label="Menú principal"
          onKeyDown={(event) => {
            if (event.key === 'Escape') closeMenu()
            else keepFocusInside(event)
          }}
        >
          <div className="flex justify-end p-4">
            <button
              ref={closeButton}
              type="button"
              onClick={closeMenu}
              className="border-[length:var(--line-hair)] border-on-band px-3 py-2 [font:var(--text-price)] text-on-band"
            >
              Cerrar menú
            </button>
          </div>
          <div className="min-h-0 flex-1">{sidebar}</div>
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

function NoAccess() {
  return (
    <main className="flex flex-col items-start gap-4 p-8">
      <h1 className="[font:var(--text-display-m)] uppercase">Sin acceso</h1>
      <p>Tu rol no puede abrir esta página.</p>
      <a href={DASHBOARD_ROUTE} className="underline">
        Volver al resumen
      </a>
    </main>
  )
}
