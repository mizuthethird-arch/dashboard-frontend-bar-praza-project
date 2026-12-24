// The login page's address in the browser. Redirects to it and the router both use this one name.
export const LOGIN_ROUTE = '/login'

// Addresses the login page had before: each one redirects to LOGIN_ROUTE.
export const OLD_LOGIN_ROUTES = ['/auth/login', '/api/v1/staff/auth/login'] as const

// The first protected page, where a signed-in visitor lands.
export const DASHBOARD_ROUTE = '/dashboard'

// The address a magic link opens: the token is in its fragment, never in the path.
export const MAGIC_LINK_ROUTE = '/auth/magic'

// The bar's console, where the kitchen and the floor land.
export const CONSOLE_ROUTE = '/console'

// The carta screen: categories, dishes, photos, allergens and Hoy en la barra.
export const CARTA_ROUTE = '/dashboard/carta'

// Opening hours, closures, order rules, pauses, tables, questions and test codes. Signed-in only.
export const HOURS_ROUTE = '/dashboard/horario'

// The address a password-reset link opens: the token is in its fragment, never in the path.
export const RESET_ROUTE = '/auth/reset'

// The address a staff invitation link opens: the token is in its fragment, as for a reset link.
export const INVITE_ROUTE = '/auth/invite'

// The second step of an owner's sign-in, after the password, a mail link or Google. Public: not signed in yet.
export const SECOND_FACTOR_ROUTE = '/auth/second-factor'

// The address Google sends the visitor back to, with the code and state in its query. Public: not signed in yet.
export const GOOGLE_CALLBACK_ROUTE = '/auth/google/callback'

// The shared tablet's list of people, where the next person signs in with their PIN. Signed-in only.
export const SWITCH_ROUTE = '/switch'

// The read-only shopping list a share link opens: the token is in its fragment. Public: no sign-in.
export const SHARED_LIST_ROUTE = '/lista-compra'

// The screen where a tablet is paired with the six-digit code its panel shows. Public: the tablet is not signed in yet.
export const PAIR_ROUTE = '/pair'

// The TV board with the order numbers. Public: a TV is a paired device, nobody signs in on it.
export const DISPLAY_ROUTE = '/display'

// The settings page where the venue's tablets and phones are listed, disconnected and paired. Signed-in only.
export const DEVICES_ROUTE = '/ajustes/dispositivos'

// The settings page where the venue's people are listed, invited and changed. Signed-in only.
export const TEAM_ROUTE = '/ajustes/equipo'

// The settings page where each role's permissions are listed and changed. Signed-in only.
export const ROLES_ROUTE = '/ajustes/roles'

// The bar data, and its orders, payments and demo switches. Signed-in only.
export const BAR_ROUTE = '/ajustes/bar'
export const BAR_ORDERS_ROUTE = '/ajustes/pedidos'

// The settings page that lists who changed what in the bar. Signed-in only.
export const AUDIT_ROUTE = '/ajustes/auditoria'

// The content pages of the panel: the agenda of events, the Historia page and the announcements. Signed-in only.
export const AGENDA_ROUTE = '/contenido/agenda'
export const HISTORIA_ROUTE = '/contenido/historia'
export const ANNOUNCEMENTS_ROUTE = '/contenido/anuncios'

// The customers who order at the bar, with masked phones. Signed-in only.
export const CUSTOMERS_ROUTE = '/clientes'

// Informes: the sales figures, and the day close with the exports and the WhatsApp count. Signed-in only.
export const REPORTS_ROUTE = '/informes'
export const REPORTS_CLOSE_ROUTE = '/informes/cierre'
export const REPORTS_MARGINS_ROUTE = '/informes/margenes'
export const REPORTS_FORECAST_ROUTE = '/informes/prevision'

// The day's orders, the stock and the phone order screen of the sidebar. Signed-in only.
export const ORDERS_ROUTE = '/pedidos'
export const STOCK_ROUTE = '/stock'
// The orders to the suppliers, their prices and their invoices. Signed-in only.
export const PURCHASES_ROUTE = '/compras'
export const PURCHASES_INVOICES_ROUTE = '/compras/facturas'
export const PURCHASES_PRICES_ROUTE = '/compras/precios'
// The texts the assistant proposes for the dishes. Signed-in only.
export const ASSISTANT_ROUTE = '/inteligencia/asistente'
export const TABLES_ROUTE = '/mesas'
// The reservations of a day, and who comes to an event or waits for a notice. Signed-in only.
export const RESERVATIONS_ROUTE = '/reservas'
export const GUESTS_ROUTE = '/reservas/eventos'
export const TAKE_ORDER_ROUTE = '/tomar-pedido'

// The working-time record of everyone, and each person's own time clock. Signed-in only.
export const TIMECLOCK_ROUTE = '/turnos'
export const MY_TIME_ROUTE = '/mi-jornada'

// Who works each day of a week, and the tips shared among the team. Signed-in only.
export const ROTA_ROUTE = '/turnos/cuadrante'
export const TIPS_ROUTE = '/turnos/propinas'

// The second factor and the passkeys of one's own account. Signed-in only.
export const SECURITY_ROUTE = '/ajustes/seguridad'

// What alerts the team, and the stations with their printers. Signed-in only.
export const ALERTS_ROUTE = '/ajustes/alertas'
export const PRINTERS_ROUTE = '/ajustes/impresoras'

// The kitchen display: the lines each station has to prepare. Signed-in only.
export const KITCHEN_ROUTE = '/cocina'

// The discount codes. Signed-in only.
export const PROMOS_ROUTE = '/crecimiento/promos'

// The gift cards sold and what is left on them. Signed-in only.
export const GIFT_CARDS_ROUTE = '/crecimiento/tarjetas-regalo'

// The delivery platforms, the WhatsApp conversations and the outgoing webhooks. Signed-in only.
export const CHANNELS_ROUTE = '/canales'

// The settings pages with the keys of the public API and the outside services. Signed-in only.
export const KEYS_ROUTE = '/ajustes/claves-api'
export const INTEGRATIONS_ROUTE = '/ajustes/integraciones'

// The features the owner turns on and off. Signed-in only.
export const FLAGS_ROUTE = '/ajustes/funciones'

// The ratings customers give after picking up. Signed-in only.
export const REVIEWS_ROUTE = '/opiniones'

// The screen where a visitor sets their PIN: the first time, after a forgot-PIN link, or from the menu.
export const PIN_NEW_ROUTE = '/staff/pin/new'

/** Every page behind the sign-in. The router's guard route and the tab sync's routing rule both read this list. */
export const PROTECTED_ROUTES = [
  DASHBOARD_ROUTE,
  CARTA_ROUTE,
  HOURS_ROUTE,
  CONSOLE_ROUTE,
  PIN_NEW_ROUTE,
  SWITCH_ROUTE,
  DEVICES_ROUTE,
  TEAM_ROUTE,
  ROLES_ROUTE,
  BAR_ROUTE,
  BAR_ORDERS_ROUTE,
  AUDIT_ROUTE,
  AGENDA_ROUTE,
  HISTORIA_ROUTE,
  ANNOUNCEMENTS_ROUTE,
  CUSTOMERS_ROUTE,
  REPORTS_ROUTE,
  REPORTS_CLOSE_ROUTE,
  REPORTS_MARGINS_ROUTE,
  REPORTS_FORECAST_ROUTE,
  ORDERS_ROUTE,
  STOCK_ROUTE,
  PURCHASES_ROUTE,
  PURCHASES_INVOICES_ROUTE,
  PURCHASES_PRICES_ROUTE,
  ASSISTANT_ROUTE,
  TABLES_ROUTE,
  RESERVATIONS_ROUTE,
  GUESTS_ROUTE,
  TAKE_ORDER_ROUTE,
  TIMECLOCK_ROUTE,
  MY_TIME_ROUTE,
  ROTA_ROUTE,
  TIPS_ROUTE,
  SECURITY_ROUTE,
  ALERTS_ROUTE,
  PRINTERS_ROUTE,
  KITCHEN_ROUTE,
  PROMOS_ROUTE,
  GIFT_CARDS_ROUTE,
  CHANNELS_ROUTE,
  KEYS_ROUTE,
  INTEGRATIONS_ROUTE,
  FLAGS_ROUTE,
  REVIEWS_ROUTE,
] as const
