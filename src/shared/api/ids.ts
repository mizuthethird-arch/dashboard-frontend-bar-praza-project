const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Whether a text is a uuid. An id is checked before it becomes part of a request path. */
export function isUuid(value: string): boolean {
  return UUID.test(value)
}
