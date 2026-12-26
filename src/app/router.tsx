import { createBrowserRouter, Navigate, type RouteObject } from 'react-router'
import { LoginRoute } from '../features/auth/LoginRoute'
import { MagicLinkRoute } from '../features/auth/MagicLinkRoute'
import { ResetRoute } from '../features/auth/ResetRoute'
import { InviteRoute } from '../features/auth/InviteRoute'
import { PairRoute } from '../features/auth/PairRoute'
import { DisplayPage } from '../features/display/DisplayPage'
import { SharedListPage } from '../features/shared-list/SharedListPage'
import { SecondFactorRoute } from '../features/auth/SecondFactorRoute'
import { GoogleCallbackRoute } from '../features/auth/GoogleCallbackRoute'
import { googleCallbackLoader } from '../features/auth/google-callback'
import { magicLinkLoader } from '../features/auth/magic-route'
import type { ReactNode } from 'react'
import {
  AGENDA_ROUTE,
  ANNOUNCEMENTS_ROUTE,
  ASSISTANT_ROUTE,
  AUDIT_ROUTE,
  BAR_ORDERS_ROUTE,
  BAR_ROUTE,
  CARTA_ROUTE,
  CONSOLE_ROUTE,
  DEVICES_ROUTE,
  DISPLAY_ROUTE,
  HISTORIA_ROUTE,
  CUSTOMERS_ROUTE,
  HOURS_ROUTE,
  ORDERS_ROUTE,
  STOCK_ROUTE,
  TAKE_ORDER_ROUTE,
  PURCHASES_INVOICES_ROUTE,
  PURCHASES_PRICES_ROUTE,
  PURCHASES_ROUTE,
  REPORTS_CLOSE_ROUTE,
  REPORTS_FORECAST_ROUTE,
  REPORTS_MARGINS_ROUTE,
  REPORTS_ROUTE,
  ROLES_ROUTE,
  TEAM_ROUTE,
  INVITE_ROUTE,
  RESET_ROUTE,
  DASHBOARD_ROUTE,
  GOOGLE_CALLBACK_ROUTE,
  LOGIN_ROUTE,
  KEYS_ROUTE,
  CHANNELS_ROUTE,
  INTEGRATIONS_ROUTE,
  FLAGS_ROUTE,
  MY_TIME_ROUTE,
  REVIEWS_ROUTE,
  TIMECLOCK_ROUTE,
  MAGIC_LINK_ROUTE,
  OLD_LOGIN_ROUTES,
  PAIR_ROUTE,
  PIN_NEW_ROUTE,
  PROTECTED_ROUTES,
  SHARED_LIST_ROUTE,
  SWITCH_ROUTE,
  TABLES_ROUTE,
  RESERVATIONS_ROUTE,
  GUESTS_ROUTE,
  ROTA_ROUTE,
  TIPS_ROUTE,
  SECOND_FACTOR_ROUTE,
  SECURITY_ROUTE,
  ALERTS_ROUTE,
  PRINTERS_ROUTE,
  KITCHEN_ROUTE,
  PROMOS_ROUTE,
  GIFT_CARDS_ROUTE,
} from '../features/auth/routes'
import { loginEntry } from '../features/auth/session'
import { guardRoute } from './route-guard'
import { ConsolePage } from '../features/dashboard/console/ConsolePage'
import { PinNewRoute } from '../features/auth/PinNewRoute'
import { SwitchRoute } from '../features/auth/SwitchRoute'
import { DashboardPage } from '../features/dashboard/DashboardPage'
import { CatalogRoute } from './CatalogRoute'
import { HoursPage } from '../features/dashboard/hours/HoursPage'
import { DevicesPage } from '../features/dashboard/devices/DevicesPage'
import { TeamPage } from '../features/dashboard/team/TeamPage'
import { RolesPage } from '../features/dashboard/roles/RolesPage'
import { AuditPage } from '../features/dashboard/bar/AuditPage'
import { BarDataPage } from '../features/dashboard/bar/BarDataPage'
import { BarOrdersPage } from '../features/dashboard/bar/BarOrdersPage'
import { AgendaPage } from '../features/dashboard/content/AgendaPage'
import { AnnouncementsPage } from '../features/dashboard/content/AnnouncementsPage'
import { HistoriaPage } from '../features/dashboard/content/HistoriaPage'
import { CustomersPage } from '../features/dashboard/customers/CustomersPage'
import { InformesPage } from '../features/dashboard/reports/InformesPage'
import { ForecastPage } from '../features/dashboard/intel/ForecastPage'
import { MarginsPage } from '../features/dashboard/reports/MarginsPage'
import { TallyPage } from '../features/dashboard/reports/TallyPage'
import { OrdersPage } from '../features/dashboard/orders/OrdersPage'
import { AssistantPage } from '../features/dashboard/intel/AssistantPage'
import { InvoicesPage } from '../features/dashboard/purchases/InvoicesPage'
import { OrdersToSuppliersPage } from '../features/dashboard/purchases/OrdersToSuppliersPage'
import { PricesPage } from '../features/dashboard/purchases/PricesPage'
import { StockPage } from '../features/dashboard/stock/StockPage'
import { GuestsPage } from '../features/dashboard/reservations/GuestsPage'
import { ReservationsPage } from '../features/dashboard/reservations/ReservationsPage'
import { TablesPage } from '../features/dashboard/tables/TablesPage'
import { TakeOrderPage } from '../features/dashboard/take-order/TakeOrderPage'
import { MyTimePage } from '../features/dashboard/timeclock/MyTimePage'
import { TimeclockPage } from '../features/dashboard/timeclock/TimeclockPage'
import { RotaPage } from '../features/dashboard/rota/RotaPage'
import { TipsPage } from '../features/dashboard/tips/TipsPage'
import { SecurityPage } from '../features/dashboard/security/SecurityPage'
import { AlertsPage } from '../features/dashboard/alerts/AlertsPage'
import { PrintersPage } from '../features/dashboard/hardware/PrintersPage'
import { KitchenPage } from '../features/dashboard/kitchen/KitchenPage'
import { GiftCardsPage } from '../features/dashboard/growth/GiftCardsPage'
import { PromosPage } from '../features/dashboard/growth/PromosPage'
import { ApiKeysPage } from '../features/dashboard/channels/ApiKeysPage'
import { ChannelsPage } from '../features/dashboard/channels/ChannelsPage'
import { IntegrationsPage } from '../features/dashboard/channels/IntegrationsPage'
import { FlagsPage } from '../features/dashboard/flags/FlagsPage'
import { ReviewsPage } from '../features/dashboard/reviews/ReviewsPage'
import { ProtectedLayout } from './ProtectedLayout'
import { StaffLayout } from './StaffLayout'

/**
 * The page for each protected route. The record is keyed by PROTECTED_ROUTES, so a route without a
 * page, or a page without a route, does not compile.
 */
const PROTECTED_PAGES: Record<(typeof PROTECTED_ROUTES)[number], ReactNode> = {
  [DASHBOARD_ROUTE]: <DashboardPage />,
  [CARTA_ROUTE]: <CatalogRoute />,
  [HOURS_ROUTE]: <HoursPage />,
  [CONSOLE_ROUTE]: <ConsolePage />,
  [PIN_NEW_ROUTE]: <PinNewRoute />,
  [SWITCH_ROUTE]: <SwitchRoute />,
  [DEVICES_ROUTE]: <DevicesPage />,
  [TEAM_ROUTE]: <TeamPage />,
  [ROLES_ROUTE]: <RolesPage />,
  [BAR_ROUTE]: <BarDataPage />,
  [BAR_ORDERS_ROUTE]: <BarOrdersPage />,
  [AUDIT_ROUTE]: <AuditPage />,
  [AGENDA_ROUTE]: <AgendaPage />,
  [HISTORIA_ROUTE]: <HistoriaPage />,
  [ANNOUNCEMENTS_ROUTE]: <AnnouncementsPage />,
  [CUSTOMERS_ROUTE]: <CustomersPage />,
  [REPORTS_ROUTE]: <InformesPage />,
  [REPORTS_CLOSE_ROUTE]: <TallyPage />,
  [REPORTS_MARGINS_ROUTE]: <MarginsPage />,
  [REPORTS_FORECAST_ROUTE]: <ForecastPage />,
  [ORDERS_ROUTE]: <OrdersPage />,
  [STOCK_ROUTE]: <StockPage />,
  [PURCHASES_ROUTE]: <OrdersToSuppliersPage />,
  [PURCHASES_INVOICES_ROUTE]: <InvoicesPage />,
  [PURCHASES_PRICES_ROUTE]: <PricesPage />,
  [ASSISTANT_ROUTE]: <AssistantPage />,
  [TABLES_ROUTE]: <TablesPage />,
  [RESERVATIONS_ROUTE]: <ReservationsPage />,
  [GUESTS_ROUTE]: <GuestsPage />,
  [TAKE_ORDER_ROUTE]: <TakeOrderPage />,
  [TIMECLOCK_ROUTE]: <TimeclockPage />,
  [MY_TIME_ROUTE]: <MyTimePage />,
  [ROTA_ROUTE]: <RotaPage />,
  [TIPS_ROUTE]: <TipsPage />,
  [SECURITY_ROUTE]: <SecurityPage />,
  [ALERTS_ROUTE]: <AlertsPage />,
  [PRINTERS_ROUTE]: <PrintersPage />,
  [KITCHEN_ROUTE]: <KitchenPage />,
  [PROMOS_ROUTE]: <PromosPage />,
  [GIFT_CARDS_ROUTE]: <GiftCardsPage />,
  [CHANNELS_ROUTE]: <ChannelsPage />,
  [KEYS_ROUTE]: <ApiKeysPage />,
  [INTEGRATIONS_ROUTE]: <IntegrationsPage />,
  [FLAGS_ROUTE]: <FlagsPage />,
  [REVIEWS_ROUTE]: <ReviewsPage />,
}

/** The protected pages that fill the whole screen. Every other one is shown beside the menu. */
const PAGES_WITHOUT_MENU: readonly string[] = [
  CONSOLE_ROUTE,
  KITCHEN_ROUTE,
  PIN_NEW_ROUTE,
  SWITCH_ROUTE,
]

/** The protected pages with or without the menu, under one layout and the sign-in guard. */
function protectedGroup(layout: ReactNode, withMenu: boolean): RouteObject {
  return {
    loader: guardRoute,
    // The guards run before the first paint: nothing is drawn while they decide.
    HydrateFallback: () => null,
    element: layout,
    children: PROTECTED_ROUTES.filter((path) => PAGES_WITHOUT_MENU.includes(path) !== withMenu).map(
      (path) => ({ path, element: PROTECTED_PAGES[path] }),
    ),
  }
}

export const routes: RouteObject[] = [
  { index: true, element: <Navigate to={LOGIN_ROUTE} replace /> },
  // A signed-in visitor never sees the login form again: they are sent to the dashboard.
  // The guard asks the API first: nothing is drawn while it decides.
  {
    path: LOGIN_ROUTE,
    element: <LoginRoute />,
    loader: loginEntry,
    HydrateFallback: () => null,
  },
  // A magic link opens here: the token is taken from the fragment and the address is cleaned.
  {
    path: MAGIC_LINK_ROUTE,
    element: <MagicLinkRoute />,
    loader: magicLinkLoader,
    HydrateFallback: () => null,
  },
  // A password-reset link opens here: the token is taken from the fragment, as for a magic link.
  {
    path: RESET_ROUTE,
    element: <ResetRoute />,
    loader: magicLinkLoader,
    HydrateFallback: () => null,
  },
  // An invitation link opens here: the token is taken from the fragment, as for a reset link.
  {
    path: INVITE_ROUTE,
    element: <InviteRoute />,
    loader: magicLinkLoader,
    HydrateFallback: () => null,
  },
  // Google sends the visitor back here. The loader takes the code and state out of the address.
  { path: SECOND_FACTOR_ROUTE, element: <SecondFactorRoute /> },
  {
    path: GOOGLE_CALLBACK_ROUTE,
    element: <GoogleCallbackRoute />,
    loader: googleCallbackLoader,
    HydrateFallback: () => null,
  },
  // The tablet pairing screen. Public, as the tablet is not signed in yet.
  { path: PAIR_ROUTE, element: <PairRoute /> },
  // The TV board. It shows numbers only once the TV is paired.
  { path: DISPLAY_ROUTE, element: <DisplayPage /> },
  // A shared shopping list opens here without sign-in, read only.
  { path: SHARED_LIST_ROUTE, element: <SharedListPage /> },
  // The addresses the login used to have keep working.
  ...OLD_LOGIN_ROUTES.map((path) => ({ path, element: <Navigate to={LOGIN_ROUTE} replace /> })),
  /**
   * Every page behind the sign-in goes under these routes: a new protected page is a new entry in
   * PROTECTED_ROUTES and PROTECTED_PAGES, never a route of its own.
   */
  protectedGroup(<StaffLayout />, true),
  protectedGroup(<ProtectedLayout />, false),
  { path: '*', element: <Navigate to={LOGIN_ROUTE} replace /> },
]

// Vite serves the app under BASE_URL: "/" locally, "/<repo>/" on GitHub Pages.
const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/'

export const router = createBrowserRouter(routes, { basename })
