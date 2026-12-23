import type { Route, Station } from '../kitchen/kitchen-api'

/** The station of a product, or an empty text when it goes to every screen. */
export const stationOf = (routes: readonly Route[], productId: string) =>
  routes.find((route) => route.product_id === productId)?.station_id ?? ''

/** The one station of all the products, or undefined when they go to different ones. */
export function commonStation(
  routes: readonly Route[],
  productIds: readonly string[],
): string | undefined {
  const stations = new Set(productIds.map((id) => stationOf(routes, id)))
  return stations.size > 1 ? undefined : ([...stations][0] ?? '')
}

/** The routes with the products sent to a station, or to none with an empty text. */
export function sendTo(
  routes: readonly Route[],
  productIds: readonly string[],
  stationId: string,
): Route[] {
  const others = routes.filter((route) => !productIds.includes(route.product_id))
  if (!stationId) return others
  return [...others, ...productIds.map((id) => ({ product_id: id, station_id: stationId }))]
}

/** The words for what is wrong with the stations, or an empty text. */
export function stationsProblem(stations: readonly Station[]): string {
  const names = stations.map((station) => station.name.trim().toLowerCase())
  if (names.includes('')) return 'Escribe un nombre para cada estación.'
  if (new Set(names).size < names.length) return 'Dos estaciones no pueden tener el mismo nombre.'
  return ''
}
