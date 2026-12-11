import type { StockItem } from './stock-api'

export type LevelTone = 'low' | 'tight' | 'ok' | 'off'

export type Level = { state: string; tone: LevelTone; percent: number | null }

/** The state word of a stock item and how full its meter is, measured against twice its minimum. */
export function levelOf(item: StockItem): Level {
  if (item.archived_at !== null) return { state: 'Archivado', tone: 'off', percent: null }
  if (!item.tracking) return { state: 'No se controla', tone: 'off', percent: null }
  const min = item.min_level_milli
  const percent = min > 0 ? Math.min(100, Math.round((item.on_hand_milli / (2 * min)) * 100)) : 100
  if (item.below_min) return { state: 'Bajo mínimo', tone: 'low', percent }
  if (min > 0 && item.on_hand_milli * 2 <= min * 3)
    return { state: 'Justo', tone: 'tight', percent }
  return { state: 'OK', tone: 'ok', percent }
}
