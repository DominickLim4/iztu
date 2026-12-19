import { describe, expect, it, vi } from 'vitest'
import { createMemoryPlatform } from '@/platform/memory/memory'
import type { LocalStore } from '@/platform/types'
import { defineModule, defineProvider, makeModuleStarts } from '@/kernel'
import { DEFAULT_PREFERENCES, loadDevicePreferences } from './preferences'
import { NAV_MODE_KEY, createNavModeState, loadNavMode } from './shell/nav-mode'
import { NAV_GROUPS_KEY, NAV_SLIM_KEY, SIDEBAR_WIDTH_KEY } from './shell/sidebar-prefs'
import { createSidebarState, loadSidebarCollapsed, SIDEBAR_KEY } from './shell/sidebar-state'
import { THEME_KEY } from './theme/theme'

describe('device preferences', () => {
  it('reads the saved theme and sidebar state, width, folded groups and Enxuto', async () => {
    const { local } = createMemoryPlatform()
    await local.set(THEME_KEY, 'dark')
    await local.set(SIDEBAR_KEY, true)
    await local.set(SIDEBAR_WIDTH_KEY, 288)
    await local.set(NAV_GROUPS_KEY, { v: 1, collapsed: ['library'] })
    await local.set(NAV_SLIM_KEY, true)

    expect(await loadDevicePreferences(local)).toEqual({
      theme: { choice: 'dark', light: 'light', dark: 'dark' },
      customThemes: [],
      sidebarCollapsed: true,
      sidebarWidth: 288,
      collapsedGroups: new Set(['library']),
      navMode: 'menubar',
      navSlim: true,
      noteFaces: { title: 'jost', text: 'jost' },
      reading: DEFAULT_PREFERENCES.reading,
      modules: new Map(),
    })
  })

  it('brings the saved preferences to the first render however long device storage takes', async () => {
    vi.useFakeTimers()
    try {
      const { local: memory } = createMemoryPlatform()
      await memory.set(THEME_KEY, 'dark')
      await memory.set(NAV_MODE_KEY, 'sidebar')
      // A cold start under load: IndexedDB in Firefox answered in up to 900 ms in the e2e runs.
      const slow: LocalStore = {
        get: <T>(key: string) =>
          new Promise<T | undefined>((resolve, reject) => {
            setTimeout(() => {
              memory.get<T>(key).then(resolve, reject)
            }, 1000)
          }),
        set: (key, value) => memory.set(key, value),
        delete: (key) => memory.delete(key),
      }

      const loading = loadDevicePreferences(slow)
      await vi.advanceTimersByTimeAsync(1000)

      expect(await loading).toMatchObject({
        theme: { choice: 'dark' },
        navMode: 'sidebar',
      })
    } finally {
      vi.useRealTimers()
    }
  })

  it('opens with the defaults when device storage cannot be read', async () => {
    const failing: LocalStore = {
      get: () => Promise.reject(new Error('device storage unavailable')),
      set: () => Promise.resolve(),
      delete: () => Promise.resolve(),
    }

    expect(await loadDevicePreferences(failing)).toEqual(DEFAULT_PREFERENCES)
  })
})

describe('sidebar state', () => {
  it('saves the collapsed state on the device and notifies', async () => {
    const { local } = createMemoryPlatform()
    const sidebar = createSidebarState(local, false)
    let notified = 0
    sidebar.subscribe(() => {
      notified++
    })

    await sidebar.setCollapsed(true)
    await sidebar.setCollapsed(true)

    expect(sidebar.getSnapshot()).toBe(true)
    expect(notified).toBe(1)
    expect(await loadSidebarCollapsed(local)).toBe(true)
  })

  it('shows the new state only once it is saved, so a reload brings back what was shown', async () => {
    const { local } = createMemoryPlatform()
    const saves: (() => void)[] = []
    const slow: LocalStore = {
      get: (key) => local.get(key),
      set: (key, value) =>
        new Promise<void>((resolve) => {
          saves.push(() => {
            void local.set(key, value).then(resolve)
          })
        }),
      delete: (key) => local.delete(key),
    }
    const sidebar = createSidebarState(slow, false)

    const collapsing = sidebar.setCollapsed(true)
    expect(sidebar.getSnapshot()).toBe(false)

    saves.shift()?.()
    await collapsing
    expect(sidebar.getSnapshot()).toBe(true)
    expect(await loadSidebarCollapsed(local)).toBe(true)
  })

  it('ends at the last choice when the choices overlap', async () => {
    const { local } = createMemoryPlatform()
    const sidebar = createSidebarState(local, false)
    let notified = 0
    sidebar.subscribe(() => {
      notified++
    })

    await Promise.all([sidebar.setCollapsed(true), sidebar.setCollapsed(false)])

    expect(sidebar.getSnapshot()).toBe(false)
    expect(await loadSidebarCollapsed(local)).toBe(false)
    expect(notified).toBe(0)
  })

  it('reads anything but true as expanded, and survives unreadable storage', async () => {
    const { local } = createMemoryPlatform()
    await local.set(SIDEBAR_KEY, 'yes')
    expect(await loadSidebarCollapsed(local)).toBe(false)

    const broken: LocalStore = {
      get: () => Promise.reject(new Error('blocked')),
      set: () => Promise.reject(new Error('blocked')),
      delete: () => Promise.resolve(),
    }
    expect(await loadSidebarCollapsed(broken)).toBe(false)
    const sidebar = createSidebarState(broken, false)
    await sidebar.setCollapsed(true)
    expect(sidebar.getSnapshot()).toBe(true)
  })
})

describe('navigation mode', () => {
  it('is the menu bar unless a saved mode says otherwise', async () => {
    const { local } = createMemoryPlatform()
    expect(await loadNavMode(local)).toBe('menubar')
    await local.set(NAV_MODE_KEY, 'barra')
    expect(await loadNavMode(local)).toBe('menubar')
    await local.set(NAV_MODE_KEY, 'sidebar')
    expect(await loadDevicePreferences(local)).toMatchObject({ navMode: 'sidebar' })
    const broken: LocalStore = {
      get: () => Promise.reject(new Error('unavailable')),
      set: () => Promise.reject(new Error('unavailable')),
      delete: () => Promise.resolve(),
    }
    expect(await loadNavMode(broken)).toBe('menubar')
    const state = createNavModeState(broken, 'sidebar')
    await state.setMode('menubar')
    expect(state.getSnapshot()).toBe('menubar')
  })

  it('is saved before it is shown, and overlapping changes end at the last one', async () => {
    const { local } = createMemoryPlatform()
    let release: () => void = () => undefined
    const slow: LocalStore = {
      get: (key) => local.get(key),
      set: (key, value) =>
        new Promise((resolve) => {
          release = () => {
            void local.set(key, value).then(resolve)
          }
        }),
      delete: (key) => local.delete(key),
    }
    const state = createNavModeState(slow, 'sidebar')
    let notified = 0
    state.subscribe(() => {
      notified++
    })
    const switching = state.setMode('menubar')
    expect(state.getSnapshot()).toBe('sidebar')
    release()
    await switching
    expect(state.getSnapshot()).toBe('menubar')
    expect(await loadNavMode(local)).toBe('menubar')
    expect(notified).toBe(1)

    const quick = createNavModeState(local, 'menubar')
    await Promise.all([quick.setMode('sidebar'), quick.setMode('menubar')])
    expect(quick.getSnapshot()).toBe('menubar')
    expect(await loadNavMode(local)).toBe('menubar')
  })
})

describe('what the modules’ starts read', () => {
  const started = defineModule({
    id: 'started',
    label: 'started',
    provider: defineProvider<boolean>({
      Provider: ({ children }) => children,
      start: {
        read: (local) => local.get<boolean>('started-on').then((on) => on === true),
        unread: false,
        make: (on) => on === true,
      },
    }),
  })

  it('is read with the preferences, module by module', async () => {
    const { local } = createMemoryPlatform()
    await local.set('started-on', true)
    const preferences = await loadDevicePreferences(local, [started])
    expect([...preferences.modules]).toEqual([[started, true]])
  })

  it('is left out when it fails, so the module starts from its unread', async () => {
    const failing: LocalStore = {
      get: () => Promise.reject(new Error('device storage unavailable')),
      set: () => Promise.resolve(),
      delete: () => Promise.resolve(),
    }
    const preferences = await loadDevicePreferences(failing, [started])
    expect(preferences.modules.size).toBe(0)
    expect(
      makeModuleStarts(
        [started],
        { local: failing, desktop: null, flush: () => Promise.resolve(true) },
        { reads: preferences.modules },
      ).of(started),
    ).toBe(false)
  })
})
