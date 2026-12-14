import { describe, expect, it } from 'vitest'
import type { LocalStore } from '@/platform/types'
import {
  STATEMENT_SEEN_LIMIT,
  createStatementSeen,
  parseStatementSeen,
  statementSeenKey,
} from './statement-seen'

function memory(initial: Record<string, unknown> = {}, refuse = false) {
  const values = new Map(Object.entries(initial))
  const writes: unknown[] = []
  const local: LocalStore = {
    get: <T>(key: string) => Promise.resolve(values.get(key) as T | undefined),
    set: (key, value) => {
      if (refuse) return Promise.reject(new Error('quota'))
      writes.push(value)
      values.set(key, value)
      return Promise.resolve()
    },
    delete: (key) => {
      values.delete(key)
      return Promise.resolve()
    },
  }
  return { local, values, writes }
}

describe('the statements already shown, on the device', () => {
  it('claims a problem once, saves it under the vault, and a new page reads it back', async () => {
    const device = memory()
    const seen = createStatementSeen(device.local, 'v1')
    // Before the list is read, nothing is claimed.
    expect(seen.claim('problems/soma')).toBe(false)
    await seen.ready
    expect(seen.claim('problems/soma')).toBe(true)
    expect(seen.claim('problems/soma')).toBe(false)
    await seen.saved()
    expect(device.values.get(statementSeenKey('v1'))).toEqual({ v: 1, problems: ['problems/soma'] })

    const next = createStatementSeen(device.local, 'v1')
    await next.ready
    expect(next.claim('problems/soma')).toBe(false)
    expect(next.claim('problems/ilhas')).toBe(true)
    // Another vault keeps its own list.
    const other = createStatementSeen(device.local, 'v2')
    await other.ready
    expect(other.claim('problems/soma')).toBe(true)
  })

  it('saves the claims in order, keeps the most recent ones, and survives a device that refuses', async () => {
    const full = Array.from(
      { length: STATEMENT_SEEN_LIMIT },
      (_, index) => `problems/p${String(index)}`,
    )
    const device = memory({ [statementSeenKey('v1')]: { v: 1, problems: full } })
    const seen = createStatementSeen(device.local, 'v1')
    await seen.ready
    expect(seen.claim('problems/a')).toBe(true)
    expect(seen.claim('problems/b')).toBe(true)
    await seen.saved()
    const kept = parseStatementSeen(device.values.get(statementSeenKey('v1')))
    expect(kept).toHaveLength(STATEMENT_SEEN_LIMIT)
    expect(kept.slice(-2)).toEqual(['problems/a', 'problems/b'])
    expect(kept).not.toContain('problems/p0')
    expect(device.writes).toHaveLength(2)

    const refusing = memory({}, true)
    const page = createStatementSeen(refusing.local, 'v1')
    await page.ready
    expect(page.claim('problems/a')).toBe(true)
    await expect(page.saved()).resolves.toBeUndefined()
    // Counted for this page all the same.
    expect(page.claim('problems/a')).toBe(false)
  })

  it('reads nothing it does not understand', () => {
    expect(parseStatementSeen(undefined)).toEqual([])
    expect(parseStatementSeen('x')).toEqual([])
    expect(parseStatementSeen({ v: 2, problems: ['a'] })).toEqual([])
    expect(parseStatementSeen({ v: 1, problems: 'a' })).toEqual([])
    expect(parseStatementSeen({ v: 1, problems: ['a', 3, null, 'b'] })).toEqual(['a', 'b'])
  })
})
