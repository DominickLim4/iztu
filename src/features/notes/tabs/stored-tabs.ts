import type { VaultPath } from '@/platform/types'
import { normalizePath } from '@/vault/paths'

// The open notes' tabs as this device keeps them, per vault. Light on purpose: the shell reads them
// before the notes' code arrives (the editor is heavy), to draw each pane's tabs at once.

export const tabsKey = (vaultId: string) => `note-tabs:${vaultId}`

/** The group of tabs the notes area has when nobody names one (the first pane's). */
export const DEFAULT_GROUP = 'p1'
const GROUP_ID = /^[A-Za-z0-9_-]{1,32}$/

/** A group as stored: nothing in it is trusted yet. */
export interface StoredGroup {
  tabs: unknown[]
  active: unknown
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * The groups stored on the device: `{ groups: { [id]: { tabs, active } }, last }`, or the
 * single list of tabs of earlier versions (`{ tabs, active }`), which becomes the default group.
 */
export function storedGroups(saved: unknown): [string, StoredGroup][] {
  if (!isRecord(saved)) return []
  const groups = saved['groups']
  if (isRecord(groups)) {
    const result: [string, StoredGroup][] = []
    for (const [id, value] of Object.entries(groups)) {
      if (!GROUP_ID.test(id) || !isRecord(value)) continue
      const tabs = value['tabs']
      result.push([id, { tabs: Array.isArray(tabs) ? tabs : [], active: value['active'] }])
    }
    return result
  }
  const tabs = saved['tabs']
  return [[DEFAULT_GROUP, { tabs: Array.isArray(tabs) ? tabs : [], active: saved['active'] }]]
}

/** The group opened into last, as stored; undefined when there is none. */
export function storedLast(saved: unknown): string | undefined {
  const last = isRecord(saved) ? saved['last'] : undefined
  return typeof last === 'string' ? last : undefined
}

/**
 * The tabs of each group as the notes will restore them: paths this version can read, each note
 * in the first group that has it (one group per note), in order.
 */
export function readStoredTabs(saved: unknown): ReadonlyMap<string, readonly VaultPath[]> {
  const result = new Map<string, VaultPath[]>()
  const seen = new Set<VaultPath>()
  for (const [id, stored] of storedGroups(saved)) {
    const tabs = result.get(id) ?? []
    for (const tab of stored.tabs) {
      if (typeof tab !== 'string') continue
      let path: VaultPath
      try {
        path = normalizePath(tab)
      } catch {
        continue // A path this version cannot read is dropped from the tabs.
      }
      if (seen.has(path)) continue
      seen.add(path)
      tabs.push(path)
    }
    if (tabs.length > 0) result.set(id, tabs)
  }
  return result
}
