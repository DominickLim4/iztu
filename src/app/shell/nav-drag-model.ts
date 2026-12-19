import type { NavigationEntry } from '@/vault'
import { PINNED_DESTINATION, type AreaId, type NavLayout } from './nav-model'

// Where an area dragged in the navigation lands, as the same list "Áreas do app" keeps
// (`navigation.items`): an area belongs to the group divider above it. The drag itself (pointer,
// line, announcement) is in NavDrag.tsx; this is the move, apart from the screen.

/**
 * A place in the navigation: before an area of a group, or at the end of the group (`before`
 * null). The group is the one the bar shows the place in.
 */
export interface DropSlot {
  group: string
  before: AreaId | null
}

function isArea(entry: NavigationEntry, id: AreaId): boolean {
  return 'area' in entry && entry.area === id
}

/**
 * The list with `area` moved to `slot`; null when the move changes nothing or cannot be made:
 * Início, always first, neither moves nor has anything put before it, and a slot names a group or
 * an area the list does not hold. Hidden areas keep their places among the others; one at the end
 * of the group stays before an area dropped at the end.
 */
export function moveArea(
  entries: readonly NavigationEntry[],
  area: AreaId,
  slot: DropSlot,
): NavigationEntry[] | null {
  if (area === PINNED_DESTINATION || slot.before === PINNED_DESTINATION || slot.before === area) {
    return null
  }
  const from = entries.findIndex((entry) => isArea(entry, area))
  const moving = entries[from]
  if (moving === undefined) return null
  const rest = entries.filter((_, index) => index !== from)
  let to: number
  if (slot.before !== null) {
    const before = slot.before
    to = rest.findIndex((entry) => isArea(entry, before))
    if (to === -1) return null
  } else {
    const divider = rest.findIndex((entry) => 'group' in entry && entry.group === slot.group)
    if (divider === -1) return null
    const next = rest.findIndex((entry, index) => index > divider && 'group' in entry)
    to = next === -1 ? rest.length : next
  }
  // Nothing is ever put before Início, the second entry under the first divider.
  const pinned = entries.findIndex((entry) => isArea(entry, PINNED_DESTINATION))
  if (pinned !== -1 && to <= pinned) return null
  const next = [...rest.slice(0, to), moving, ...rest.slice(to)]
  return next.every((entry, index) => entry === entries[index]) ? null : next
}

/** The group `area` is shown in, and its place there among the shown areas (from 1) and their number. */
export function placeOf(
  layout: NavLayout,
  area: AreaId,
): { group: string; position: number; total: number } | null {
  for (const group of layout.groups) {
    const at = group.items.indexOf(area)
    if (at !== -1) return { group: group.id, position: at + 1, total: group.items.length }
  }
  return null
}

/** Where `area` is in `layout`, as a slot: before the shown area after it, or the group's end. */
export function slotOf(layout: NavLayout, area: AreaId): DropSlot | null {
  for (const group of layout.groups) {
    const at = group.items.indexOf(area)
    if (at !== -1) return { group: group.id, before: group.items[at + 1] ?? null }
  }
  return null
}
