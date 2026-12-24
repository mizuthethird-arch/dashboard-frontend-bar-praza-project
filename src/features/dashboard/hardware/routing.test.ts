import { describe, expect, it } from 'vitest'
import type { Station } from '../kitchen/kitchen-api'
import { commonStation, sendTo, stationOf, stationsProblem } from './routing'

const ROUTES = [
  { product_id: 'pulpo', station_id: 'kitchen' },
  { product_id: 'vino', station_id: 'bar' },
]
const station = (name: string): Station => ({ id: name, name, kind: 'kitchen' })

describe('the routing', () => {
  it('finds the station of a dish, and the one a group shares', () => {
    expect(stationOf(ROUTES, 'pulpo')).toBe('kitchen')
    expect(stationOf(ROUTES, 'pan')).toBe('')
    expect(commonStation(ROUTES, ['pulpo'])).toBe('kitchen')
    expect(commonStation(ROUTES, ['pulpo', 'pan'])).toBeUndefined()
    expect(commonStation(ROUTES, ['pan', 'agua'])).toBe('')
    expect(commonStation(ROUTES, [])).toBe('')
  })

  it('sends a group to a station, or to none', () => {
    expect(sendTo(ROUTES, ['vino', 'pan'], 'kitchen')).toEqual([
      ROUTES[0],
      { product_id: 'vino', station_id: 'kitchen' },
      { product_id: 'pan', station_id: 'kitchen' },
    ])
    expect(sendTo(ROUTES, ['vino'], '')).toEqual([ROUTES[0]])
  })

  it('needs a different name for each station', () => {
    expect(stationsProblem([station('Cocina'), station('Barra')])).toBe('')
    expect(stationsProblem([station(' ')])).toMatch(/Escribe un nombre/)
    expect(stationsProblem([station('Barra'), station('barra ')])).toMatch(/el mismo nombre/)
  })
})
