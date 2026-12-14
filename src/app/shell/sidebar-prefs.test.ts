import { describe, expect, it } from 'vitest'
import { createMemoryPlatform } from '@/platform/memory/memory'
import type { LocalStore } from '@/platform/types'
import {
  NAV_GROUPS_KEY,
  SIDEBAR_WIDTH_KEY,
  SIDEBAR_WIDTH_MAX,
  SIDEBAR_WIDTH_MIN,
  collapsedGroupsOf,
  createNavGroupsState,
  createSidebarWidthState,
  loadCollapsedGroups,
  loadSidebarWidth,
  sidebarWidthMax,
  sidebarWidthOf,
} from './sidebar-prefs'

const failing: LocalStore = {
  get: () => Promise.reject(new Error('device storage unavailable')),
  set: () => Promise.reject(new Error('device storage unavailable')),
  delete: () => Promise.reject(new Error('device storage unavailable')),
}

/** A device whose saves wait until released, to see what shows while one is in flight. */
function heldStore(): { local: LocalStore; release: () => void } {
  const { local } = createMemoryPlatform()
  let release: () => void = () => undefined
  let gate = Promise.resolve()
  const hold = () => {
    gate = new Promise((resolve) => {
      release = resolve
    })
  }
  hold()
  return {
    local: {
      get: (key) => local.get(key),
      set: async (key, value) => {
        await gate
        await local.set(key, value)
      },
      delete: async (key) => {
        await gate
        await local.delete(key)
      },
    },
    release: () => {
      release()
    },
  }
}

describe('the sidebar’s width', () => {
  it('reads a stored width, rounded and kept within the limits', () => {
    expect(sidebarWidthOf(260)).toBe(260)
    expect(sidebarWidthOf(260.6)).toBe(261)
    expect(sidebarWidthOf(20)).toBe(SIDEBAR_WIDTH_MIN)
    expect(sidebarWidthOf(5000)).toBe(SIDEBAR_WIDTH_MAX)
  })

  it('reads anything else as the default width (null)', () => {
    for (const stored of [
      undefined,
      null,
      '260',
      Number.NaN,
      Infinity,
      -Infinity,
      {},
      [260],
      true,
    ]) {
      expect(sidebarWidthOf(stored)).toBeNull()
    }
  })

  it('never lets the sidebar take the room the sheet needs in a narrow window', () => {
    expect(sidebarWidthMax(1920)).toBe(SIDEBAR_WIDTH_MAX)
    expect(sidebarWidthMax(900)).toBeLessThan(SIDEBAR_WIDTH_MAX)
    expect(sidebarWidthMax(900)).toBeGreaterThanOrEqual(SIDEBAR_WIDTH_MIN)
    // Narrower than the sheet's room and the smallest sidebar: the smallest sidebar still.
    expect(sidebarWidthMax(500)).toBe(SIDEBAR_WIDTH_MIN)
  })

  it('loads what the device keeps, and the default when it cannot answer', async () => {
    const { local } = createMemoryPlatform()
    expect(await loadSidebarWidth(local)).toBeNull()
    await local.set(SIDEBAR_WIDTH_KEY, 300)
    expect(await loadSidebarWidth(local)).toBe(300)
    await local.set(SIDEBAR_WIDTH_KEY, 'wide')
    expect(await loadSidebarWidth(local)).toBeNull()
    expect(await loadSidebarWidth(failing)).toBeNull()
  })

  it('saves first and only then shows the new width; the default deletes the key', async () => {
    const { local, release } = heldStore()
    const width = createSidebarWidthState(local, null)
    let notified = 0
    width.subscribe(() => {
      notified++
    })

    const saving = width.setWidth(280)
    expect(width.getSnapshot()).toBeNull()
    release()
    await saving

    expect(width.getSnapshot()).toBe(280)
    expect(await local.get(SIDEBAR_WIDTH_KEY)).toBe(280)
    expect(notified).toBe(1)

    await width.setWidth(null)
    expect(width.getSnapshot()).toBeNull()
    expect(await local.get(SIDEBAR_WIDTH_KEY)).toBeUndefined()
  })

  it('keeps a width asked for within the limits', async () => {
    const { local } = createMemoryPlatform()
    const width = createSidebarWidthState(local, null)
    await width.setWidth(10)
    expect(width.getSnapshot()).toBe(SIDEBAR_WIDTH_MIN)
    await width.setWidth(9999)
    expect(width.getSnapshot()).toBe(SIDEBAR_WIDTH_MAX)
  })

  it('ends overlapping changes at the last one asked for', async () => {
    const { local, release } = heldStore()
    const width = createSidebarWidthState(local, null)
    const first = width.setWidth(250)
    const second = width.setWidth(330)
    release()
    await Promise.all([first, second])
    expect(width.getSnapshot()).toBe(330)
    expect(width.wanted()).toBe(330)
  })

  it('still shows a width whose save failed, for this session', async () => {
    const width = createSidebarWidthState(failing, null)
    await expect(width.setWidth(300)).resolves.toBeUndefined()
    expect(width.getSnapshot()).toBe(300)
  })
})

describe('the groups folded in the navigation', () => {
  it('reads the versioned list of folded groups', () => {
    expect([...collapsedGroupsOf({ v: 1, collapsed: ['library', 'files'] })]).toEqual([
      'library',
      'files',
    ])
  })

  it('reads anything else as no group folded, and skips what is not a group id', () => {
    for (const stored of [
      undefined,
      null,
      ['library'],
      { collapsed: ['library'] },
      { v: 2, collapsed: ['library'] },
      { v: 1, collapsed: 'library' },
      'library',
    ]) {
      expect(collapsedGroupsOf(stored).size).toBe(0)
    }
    expect([
      ...collapsedGroupsOf({ v: 1, collapsed: ['library', 3, '', null, 'library'] }),
    ]).toEqual(['library'])
  })

  it('loads what the device keeps, and none when it cannot answer', async () => {
    const { local } = createMemoryPlatform()
    await local.set(NAV_GROUPS_KEY, { v: 1, collapsed: ['practice'] })
    expect([...(await loadCollapsedGroups(local))]).toEqual(['practice'])
    expect((await loadCollapsedGroups(failing)).size).toBe(0)
  })

  it('folds and unfolds one group at a time, saving first, in the versioned shape', async () => {
    const { local, release } = heldStore()
    const groups = createNavGroupsState(local, new Set(['today']))
    const folding = groups.setCollapsed('library', true)
    expect(groups.getSnapshot().has('library')).toBe(false)
    release()
    await folding

    expect([...groups.getSnapshot()]).toEqual(['today', 'library'])
    expect(await local.get(NAV_GROUPS_KEY)).toEqual({ v: 1, collapsed: ['today', 'library'] })

    await groups.setCollapsed('today', false)
    expect([...groups.getSnapshot()]).toEqual(['library'])
    expect(await local.get(NAV_GROUPS_KEY)).toEqual({ v: 1, collapsed: ['library'] })
  })

  it('keeps every change when two groups fold while a save is in flight', async () => {
    const { local, release } = heldStore()
    const groups = createNavGroupsState(local, new Set())
    const first = groups.setCollapsed('library', true)
    const second = groups.setCollapsed('practice', true)
    release()
    await Promise.all([first, second])
    expect([...groups.getSnapshot()].sort()).toEqual(['library', 'practice'])
    expect(await local.get(NAV_GROUPS_KEY)).toEqual({ v: 1, collapsed: ['library', 'practice'] })
  })

  it('does nothing for a group already as asked', async () => {
    const { local } = createMemoryPlatform()
    const groups = createNavGroupsState(local, new Set(['library']))
    let notified = 0
    groups.subscribe(() => {
      notified++
    })
    const before = groups.getSnapshot()
    await groups.setCollapsed('library', true)
    expect(notified).toBe(0)
    expect(groups.getSnapshot()).toBe(before)
    expect(await local.get(NAV_GROUPS_KEY)).toBeUndefined()
  })
})
