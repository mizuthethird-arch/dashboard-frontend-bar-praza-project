import { isRecord } from '../auth/device'
import { callCatalog, listOf } from './catalog-call'
import { isModifierGroup, toInput, type GroupInput, type ModifierGroup } from './modifier-groups'

export type SharedGroup = ModifierGroup & { products: { id: string; name: string }[] }

const isSharedGroup = (row: unknown): row is SharedGroup =>
  isRecord(row) && Array.isArray(row.products) && isModifierGroup(row)

/** Every group of the bar with the dishes that use it. */
export async function loadGroups(): Promise<SharedGroup[]> {
  return listOf((await callCatalog('/admin/modifier-groups')).groups, isSharedGroup)
}

export async function loadDishGroups(productId: string): Promise<ModifierGroup[]> {
  const dish = await callCatalog(`/admin/products/${encodeURIComponent(productId)}`)
  return listOf(dish.modifier_groups ?? [], isModifierGroup)
}

/** Makes the groups of a dish the given list. A group with an id changes in every dish that uses it. */
export async function saveDishGroups(productId: string, groups: GroupInput[]): Promise<void> {
  await callCatalog(`/products/${encodeURIComponent(productId)}/modifiers`, 'PUT', { groups })
}

/** Saves one group through a dish that uses it, or adds it to that dish. */
export async function saveGroup(group: GroupInput, productId: string): Promise<void> {
  const current = (await loadDishGroups(productId)).map(toInput)
  const isKnown = current.some((item) => item.id === group.id)
  const next = isKnown
    ? current.map((item) => (item.id === group.id ? group : item))
    : [...current, group]
  await saveDishGroups(productId, next)
}

/** Takes the group off every dish. The catalog deletes a group that no dish uses. */
export async function removeGroup(group: SharedGroup): Promise<void> {
  for (const { id } of group.products) {
    const others = (await loadDishGroups(id)).filter((item) => item.id !== group.id)
    await saveDishGroups(id, others.map(toInput))
  }
}
