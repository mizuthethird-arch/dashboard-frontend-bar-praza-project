import { useContext, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { Toast } from '../auth/LoginPage'
import { announceAuthEvent } from '../auth/auth-sync'
import { endSession } from '../auth/session'
import { DASHBOARD_ROUTE, LOGIN_ROUTE } from '../auth/routes'
import { ApiError, type DashboardApi } from './api/client'
import { DashboardServices } from './api/services'
import { HoursCard } from './HoursCard'
import { keepFocusInside } from './focus-trap'
import { KpiCards } from './KpiCards'
import { MenuCard } from './MenuCard'
import { OrdersToday } from './OrdersToday'
import { PauseControl, VenueBadge } from './VenueStatus'
import { Sidebar } from './Sidebar'
import { businessDateLabel } from './format'
import { useResource } from './use-resource'
import { useCompactLayout } from './use-compact'
import type { Product } from './api/contracts'
import type { StreamEvent } from './console-stream'

/** The category the carta opens on, as the design shows it. */
const DEFAULT_CATEGORY = 'raciones'
/** Live events arrive in bursts; the page refetches once the burst is over. */
const STREAM_DEBOUNCE_MS = 500
/**
 * The day figures, only for a role that may view reports. Until the permissions are known the
 * block stays loading, so a role without the permission never sends the request.
 */
function loadToday(api: DashboardApi, canViewReports: boolean | undefined) {
  if (canViewReports === undefined) return new Promise<never>(() => undefined)
  return canViewReports ? api.today() : Promise.reject(new ApiError('forbidden'))
}

/** The phone shows the first dishes of the carta; the rest are on the desktop. */
const PHONE_MENU_ITEMS = 3

type Topic = 'today' | 'orders' | 'status' | 'products'

function topicsFor(event: StreamEvent): Topic[] {
  switch (event.type) {
    case 'order.created':
    case 'order.status_changed':
      return ['today', 'orders']
    case 'venue.status':
      return ['status']
    case 'menu.availability':
      return ['products']
  }
}

/** Today's page: the day's figures, the orders, the carta and the hours, live from the bar. */
export function DashboardPage() {
  const { api, connect } = useContext(DashboardServices)
  const navigate = useNavigate()
  const compact = useCompactLayout()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const [category, setCategory] = useState(DEFAULT_CATEGORY)
  const [overrides, setOverrides] = useState<Record<string, boolean>>({})
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(() => new Set())
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null)
  const inFlight = useRef(new Set<string>())
  const signingOut = useRef(false)

  useEffect(() => {
    if (menuOpen) closeButton.current?.focus()
  }, [menuOpen])

  const closeMenu = () => {
    setMenuOpen(false)
    menuButton.current?.focus()
  }

  const me = useResource(() => api.me())
  const status = useResource(() => api.venueStatus())
  const orders = useResource(() => api.orders())
  const products = useResource(() => api.products(category), category)
  const hours = useResource(() => api.hours())
  const settings = useResource(() => api.settings())

  const permissions = me.data?.permissions ?? []
  const canViewReports = me.data ? permissions.includes('reports.view') : undefined
  const today = useResource(() => loadToday(api, canViewReports), canViewReports)
  const canPause = permissions.includes('orders.pause')
  const canSoldout = permissions.includes('products.soldout')

  function showToast(message: string) {
    setToast({ id: Date.now(), message })
  }

  const isAvailable = (product: Product) =>
    Object.hasOwn(overrides, product.id) ? overrides[product.id] : product.isAvailable
  const isBusy = (product: Product) => busyIds.has(product.id)

  const markBusy = (id: string, on: boolean) => {
    if (on) inFlight.current.add(id)
    else inFlight.current.delete(id)
    setBusyIds(new Set(inFlight.current))
  }

  const toggle = (product: Product) => {
    if (inFlight.current.has(product.id)) return
    const next = !isAvailable(product)
    setOverrides((previous) => ({ ...previous, [product.id]: next }))
    markBusy(product.id, true)
    api
      .setAvailability(product.id, next)
      .then(() => {
        if (products.data) {
          products.update({
            ...products.data,
            items: products.data.items.map((item) =>
              item.id === product.id ? { ...item, isAvailable: next } : item,
            ),
          })
        }
        setOverrides((previous) => {
          const saved = { ...previous }
          delete saved[product.id]
          return saved
        })
      })
      .catch(() => {
        setOverrides((previous) => {
          const restored = { ...previous }
          delete restored[product.id]
          return restored
        })
        showToast('No se pudo cambiar la disponibilidad del plato. Inténtalo de nuevo.')
      })
      .finally(() => markBusy(product.id, false))
  }

  const latest = useRef({ today, orders, status, products })
  useEffect(() => {
    latest.current = { today, orders, status, products }
  })

  useEffect(() => {
    const queued = new Set<Topic>()
    let timer: ReturnType<typeof setTimeout> | undefined
    const stop = connect({
      onEvent: (event) => {
        topicsFor(event).forEach((topic) => queued.add(topic))
        clearTimeout(timer)
        timer = setTimeout(() => {
          const topics = [...queued]
          queued.clear()
          topics.forEach((topic) => latest.current[topic].reload())
        }, STREAM_DEBOUNCE_MS)
      },
    })
    return () => {
      stop()
      clearTimeout(timer)
    }
  }, [connect])

  const signOut = async () => {
    if (signingOut.current) return
    signingOut.current = true
    const signedOut = await endSession()
    if (!signedOut) {
      signingOut.current = false
      showToast('No se pudo cerrar la sesión. Inténtalo de nuevo.')
      return
    }
    announceAuthEvent('logout')
    navigate(LOGIN_ROUTE, { replace: true })
  }

  const eyebrow = today.data
    ? `${businessDateLabel(today.data.businessDate)}${today.data.isDemo ? ' · DATOS DE DEMOSTRACIÓN' : ''}`
    : ''

  const sidebar = (
    <Sidebar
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

      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pt-6 pb-10 md:px-8 md:pt-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-2">
            <p className="[font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase">
              {eyebrow}
            </p>
            <h1 className="[font:var(--text-display-m)] uppercase xl:[font:var(--text-display-l)]">
              Hoy en la praza
            </h1>
          </div>
          {!compact && (
            <div className="flex flex-wrap items-center gap-3">
              <VenueBadge status={status.data} error={status.error} onRetry={status.reload} />
              {canPause && status.data && (
                <PauseControl
                  api={api}
                  paused={status.data.paused}
                  onStatus={status.update}
                  onToast={showToast}
                />
              )}
            </div>
          )}
        </div>
        {compact && (
          <VenueBadge status={status.data} error={status.error} full onRetry={status.reload} />
        )}

        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <KpiCards today={today.data} error={today.error} onRetry={today.reload} />
        </div>

        <OrdersToday
          orders={orders.data?.items}
          error={orders.error}
          loading={orders.loading}
          onRetry={orders.reload}
        />

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_var(--side-column)]">
          <MenuCard
            categories={products.data?.categories}
            category={category}
            items={products.data?.items}
            limit={compact ? PHONE_MENU_ITEMS : undefined}
            error={products.error}
            loading={products.loading}
            canSoldout={canSoldout}
            isAvailable={isAvailable}
            busy={isBusy}
            onCategory={setCategory}
            onToggle={toggle}
            onRetry={products.reload}
          />
          <HoursCard
            hours={hours.data}
            hoursError={hours.error}
            settings={settings.data}
            settingsError={settings.error}
            onRetryHours={hours.reload}
            onRetrySettings={settings.reload}
          />
        </div>

        {compact && canPause && status.data && (
          <PauseControl
            api={api}
            paused={status.data.paused}
            full
            onStatus={status.update}
            onToast={showToast}
          />
        )}

        <footer className="mt-4 flex flex-wrap justify-between gap-2 border-t border-ink pt-4 [font:var(--text-small)] text-ink-muted">
          <span>Bar Praza · Panel interno del equipo</span>
          <span>Ayuda · Soporte · Versión 1.0</span>
        </footer>
      </main>

      {toast && <Toast key={toast.id} message={toast.message} onClosed={() => setToast(null)} />}
    </div>
  )
}
