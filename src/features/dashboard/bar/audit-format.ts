const ACTIONS: Record<string, string> = {
  'venue.info_changed': 'Datos del bar',
  'venue.settings_changed': 'Ajustes',
  'venue.faqs_changed': 'Preguntas frecuentes',
  'venue.hours_changed': 'Horario',
  'venue.pause': 'Pedidos en pausa',
  'venue.resume': 'Pedidos reanudados',
  'content.announcement_archived': 'Anuncio archivado',
  'content.social_post_archived': 'Publicación archivada',
  'venue.closure_added': 'Cierre añadido',
  'venue.closure_removed': 'Cierre quitado',
  'venue.tables_changed': 'Mesas y zonas',
  'venue.demo_code_created': 'Código de demostración',
  'catalog.product_created': 'Plato creado',
  'catalog.product_updated': 'Plato cambiado',
  'catalog.product_archived': 'Plato archivado',
  'catalog.availability_changed': 'Disponibilidad de un plato',
  'catalog.allergens_changed': 'Alérgenos de un plato',
  'catalog.variants_changed': 'Variantes y precios de un plato',
  'catalog.translations_changed': 'Traducciones de un plato',
  'catalog.modifiers_changed': 'Modificadores de un plato',
  'catalog.pairings_changed': 'Maridajes de un plato',
  'catalog.photo_changed': 'Foto de un plato',
  'catalog.category_created': 'Categoría creada',
  'catalog.category_updated': 'Categoría cambiada',
  'catalog.daily_features_changed': 'Hoy en la barra',
  'catalog.bundle_created': 'Menú creado',
  'catalog.bundle_updated': 'Menú cambiado',
  'catalog.price_rule_created': 'Precio por horario creado',
  'catalog.price_rule_updated': 'Precio por horario cambiado',
  'channel.connected': 'Canal conectado',
  'channel.paused': 'Canal en pausa',
  'channel.resumed': 'Canal reanudado',
  'channel.updated': 'Canal cambiado',
  'content.announcement_created': 'Anuncio creado',
  'content.announcement_changed': 'Anuncio cambiado',
  'content.announcement_deleted': 'Anuncio borrado',
  'content.event_created': 'Evento creado',
  'content.event_changed': 'Evento cambiado',
  'content.event_deleted': 'Evento borrado',
  'content.image_uploaded': 'Imagen subida',
  'content.page_saved': 'Página guardada',
  'content.page_published': 'Página publicada',
  'content.social_post_scheduled': 'Publicación programada',
  'content.social_post_cancelled': 'Publicación cancelada',
  'customers.data_request_resolved': 'Solicitud de datos resuelta',
  'customers.erasure_done': 'Datos de un cliente borrados',
  'device.paired': 'Dispositivo vinculado',
  'device.revoked': 'Dispositivo desconectado',
  'staff.invited': 'Persona invitada',
  'staff.activated': 'Persona activada',
  'staff.updated': 'Datos de una persona',
  'staff.removed': 'Persona quitada del equipo',
  'staff.pin_set': 'PIN cambiado',
  'staff.signed_in': 'Inicio de sesión',
  'role.permissions_changed': 'Permisos de un rol',
  'inventory.item_created': 'Artículo creado',
  'inventory.item_changed': 'Artículo cambiado',
  'inventory.movement_recorded': 'Movimiento de stock',
  'inventory.recipe_replaced': 'Receta cambiada',
  'inventory.supplier_created': 'Proveedor creado',
  'inventory.count_started': 'Recuento empezado',
  'inventory.count_closed': 'Recuento cerrado',
  'procurement.price_changed': 'Precio de compra',
  'procurement.invoice_confirmed': 'Factura de proveedor confirmada',
  'procurement.invoice_rejected': 'Factura de proveedor rechazada',
  'payments.recorded': 'Cobro',
  'payments.refunded': 'Devolución',
  'payments.comped': 'Invitación o descuento',
  'payments.split_created': 'Cuenta dividida',
  'payments.split_cancelled': 'División de cuenta anulada',
  'payments.gift_card_sold': 'Tarjeta regalo vendida',
  'shifts.opened': 'Turno abierto',
  'shifts.closed': 'Turno cerrado',
  'tips.closed': 'Bote de propinas cerrado',
  'rota.published': 'Cuadrante publicado',
  'timeclock.corrected': 'Registro de jornada corregido',
  'fiscal.accounting_export': 'Exportación para la gestoría',
  'fiscal.invoice_issued': 'Factura emitida',
  'fiscal.invoice_rectified': 'Factura rectificada',
  'fiscal.z_report_generated': 'Informe Z',
  'business_day.close_requested': 'Cierre del día a mano',
  'feature_flag.changed': 'Función activada o desactivada',
  'intel.teams_followed': 'Equipos seguidos',
  'printer.added': 'Impresora añadida',
  'printer.revoked': 'Impresora quitada',
  'stations.changed': 'Dónde se imprime',
  'api_key.created': 'Clave API creada',
  'api_key.revoked': 'Clave API anulada',
  'webhook.created': 'Webhook creado',
  'webhook.paused': 'Webhook en pausa',
  'webhook.resumed': 'Webhook reanudado',
  'webhook.secret_rotated': 'Secreto de webhook cambiado',
}

const FIELDS: Record<string, string> = {
  name: 'Nombre',
  legal_name: 'Razón social',
  tax_id: 'NIF',
  phone_e164: 'Teléfono',
  address_line: 'Dirección',
  postal_code: 'Código postal',
  city: 'Ciudad',
  country: 'País',
  maps_url: 'Google Maps',
  instagram_url: 'Instagram',
  facebook_url: 'Facebook',
  default_locale: 'Idioma',
  demo_mode: 'Modo demostración',
  accepting_orders: 'Pedidos abiertos',
  pay_at_pickup_enabled: 'Pago en barra',
  online_payment_enabled: 'Pago online',
  console_sound: 'Sonido en la consola',
  auto_soldout_at_zero: 'Agotar al llegar a 0',
  date: 'Fecha',
  closed_all_day: 'Todo el día',
  opens_at: 'Abre',
  closes_at: 'Cierra',
  reason: 'Motivo',
  price_cents: 'Precio',
  is_available: 'Disponible',
  permissions: 'Permisos',
}

const when = new Intl.DateTimeFormat('es', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

export const actionLabel = (action: string) =>
  Object.hasOwn(ACTIONS, action) ? ACTIONS[action] : 'Otro cambio'

export const whenText = (iso: string) => when.format(new Date(iso))

function parsed(value: unknown): unknown {
  try {
    return JSON.parse(String(value))
  } catch {
    return undefined
  }
}

/** The names of the fields a change touched. Ids are left out, and unknown fields are told as one. */
export function detailOf(data: Record<string, unknown>): string {
  const after = parsed(data.after)
  if (typeof after !== 'object' || after === null || Array.isArray(after)) return ''
  const keys = Object.keys(after).filter(
    (key) => Object.hasOwn(FIELDS, key) || !/(^|_)id$/.test(key),
  )
  const known = keys.filter((key) => Object.hasOwn(FIELDS, key)).map((key) => FIELDS[key])
  return (known.length < keys.length ? [...known, 'otros datos'] : known).join(', ')
}

/** One side of a change, indented when it is JSON. */
export function sideOf(value: unknown): string {
  if (value === undefined) return 'Sin datos'
  const json = parsed(value)
  return json === undefined ? String(value) : JSON.stringify(json, null, 2)
}
