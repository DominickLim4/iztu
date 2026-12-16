import type { LocalStore, VaultPath } from '@/platform/types'

// The problems whose statement already came beside them on this device (`host.local`, never in
// the vault): it comes by itself only the first time a problem opens, so a statement the person
// closed stays closed after a reload, an update or the app opened again; the workspace's button
// still opens it. One list a vault, by the problem's folder (its address in the app, as the panes'
// layout keeps it). A problem counts as seen at once and is saved right then: the device's store
// keeps it even when the page goes away first (it is noted ahead, see
// src/platform/opfs/write-ahead.ts), so a reload right after the statement came never brings it
// again; a device that refuses to save still counts it for this page.

/** `{ v: 1, problems: string[] }`: the folders, the most recent last. */
export function statementSeenKey(vaultId: string): string {
  return `problems-statement-seen:${vaultId}`
}

/** The most problems kept; the oldest go first (one of those would open its statement once more). */
export const STATEMENT_SEEN_LIMIT = 500

/** The folders as the device kept them; anything not understood is left out. */
export function parseStatementSeen(stored: unknown): string[] {
  if (typeof stored !== 'object' || stored === null) return []
  const record = stored as Record<string, unknown>
  if (record['v'] !== 1 || !Array.isArray(record['problems'])) return []
  return record['problems'].filter((entry): entry is string => typeof entry === 'string')
}

export interface StatementSeen {
  /** Resolves once the list was read (or could not be: then it starts empty). */
  ready: Promise<void>
  /**
   * True, and the problem counts as seen from now on (and is being saved), the first time it is
   * asked for a problem the device has not seen; false afterwards, and before the list was read.
   */
  claim: (dir: VaultPath) => boolean
  /** Resolves when the problems claimed so far are saved (or the device refused). Never rejects. */
  saved: () => Promise<void>
}

export function createStatementSeen(local: LocalStore, vaultId: string): StatementSeen {
  const key = statementSeenKey(vaultId)
  let seen: string[] | null = null
  let saving: Promise<void> = Promise.resolve()
  const ready = local
    .get<unknown>(key)
    .catch(() => undefined)
    .then((stored) => {
      seen = parseStatementSeen(stored)
    })
  return {
    ready,
    claim(dir) {
      if (seen === null || seen.includes(dir)) return false
      seen = [...seen, dir].slice(-STATEMENT_SEEN_LIMIT)
      const value = { v: 1, problems: seen }
      // Each save holds the whole list, and the device's store keeps them in order.
      saving = local.set(key, value).catch(() => undefined)
      return true
    },
    saved: () => saving,
  }
}
