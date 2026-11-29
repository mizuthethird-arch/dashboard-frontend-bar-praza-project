import { isRecord } from '../auth/device'

/**
 * The rows of a list in an answer, each read by `read`. Undefined when the list is missing, is not a
 * list, is over its cap, has a row `read` refuses, or has two rows with the same identity.
 */
export function rowsOf<T>(
  body: unknown,
  key: string,
  max: number,
  read: (row: unknown) => T | undefined,
  identify: (item: T) => string,
): T[] | undefined {
  const rows = isRecord(body) ? body[key] : undefined
  if (!Array.isArray(rows) || rows.length > max) return undefined
  const items: T[] = []
  for (const row of rows) {
    const item = read(row)
    if (item === undefined) return undefined
    items.push(item)
  }
  const distinct = new Set(items.map(identify))
  return distinct.size === items.length ? items : undefined
}
