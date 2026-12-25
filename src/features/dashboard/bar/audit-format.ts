const ACTIONS: Record<string, string> = {
  'venue.info_changed': 'Datos del bar',
  'venue.settings_changed': 'Ajustes',
  'venue.faqs_changed': 'Preguntas frecuentes',
  'venue.hours_changed': 'Horario',
  'venue.pause': 'Pedidos en pausa',
  'venue.resume': 'Pedidos reanudados',
  'content.announcement_archived': 'Anuncio archivado',
  'content.social_post_archived': 'Publicación archivada',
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
}

const when = new Intl.DateTimeFormat('es', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

export const actionLabel = (action: string) => ACTIONS[action] ?? action

export const whenText = (iso: string) => when.format(new Date(iso))

function parsed(value: unknown): unknown {
  try {
    return JSON.parse(String(value))
  } catch {
    return undefined
  }
}

/** The names of the fields a change touched. */
export function detailOf(data: Record<string, unknown>): string {
  const after = parsed(data.after)
  if (typeof after !== 'object' || after === null || Array.isArray(after)) return ''
  return Object.keys(after)
    .map((key) => FIELDS[key] ?? key)
    .join(', ')
}

/** One side of a change, indented when it is JSON. */
export function sideOf(value: unknown): string {
  if (value === undefined) return 'Sin datos'
  const json = parsed(value)
  return json === undefined ? String(value) : JSON.stringify(json, null, 2)
}
