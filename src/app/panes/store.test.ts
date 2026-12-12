import { describe, expect, it, vi } from 'vitest'
import { createMemoryPlatform } from '@/platform/memory/memory'
import type { LocalStore } from '@/platform/types'
import { initialLayout, openBeside, serializeLayout } from './layout'
import { createPaneStore, layoutKey, loadPaneLayout } from './store'

describe('pane layout on the device', () => {
  it('stores every change per vault and reads it back', async () => {
    const { local } = createMemoryPlatform()
    const store = createPaneStore(local, 'v1', initialLayout({ name: 'home' }))
    const listener = vi.fn()
    store.subscribe(listener)
    store.update((layout) => openBeside(layout, { name: 'review', start: false }))
    store.update((layout) => layout)
    expect(listener).toHaveBeenCalledTimes(1)
    await vi.waitFor(async () => {
      expect(await local.get(layoutKey('v1'))).toEqual(serializeLayout(store.getSnapshot()))
    })
    expect(await loadPaneLayout(local, 'v1')).toEqual(store.getSnapshot())
    expect(await loadPaneLayout(local, 'v2')).toBeNull()
  })

  it('brings the saved layout however long device storage takes', async () => {
    vi.useFakeTimers()
    try {
      const { local: memory } = createMemoryPlatform()
      const saved = openBeside(initialLayout({ name: 'home' }), { name: 'review', start: false })
      await memory.set(layoutKey('v1'), serializeLayout(saved))
      // A device store under load: IndexedDB in Firefox answered in up to 900 ms in the e2e runs.
      const slow: LocalStore = {
        ...memory,
        get: <T>(key: string) =>
          new Promise<T | undefined>((resolve, reject) => {
            setTimeout(() => {
              memory.get<T>(key).then(resolve, reject)
            }, 1000)
          }),
      }

      const loading = loadPaneLayout(slow, 'v1')
      await vi.advanceTimersByTimeAsync(1000)

      expect(await loading).toEqual(saved)
    } finally {
      vi.useRealTimers()
    }
  })

  it('starts empty when the stored layout is broken or cannot be read', async () => {
    const { local } = createMemoryPlatform()
    await local.set(layoutKey('v1'), { version: 1, panes: 'x' })
    expect(await loadPaneLayout(local, 'v1')).toBeNull()

    const failing: LocalStore = { ...local, get: () => Promise.reject(new Error('io')) }
    expect(await loadPaneLayout(failing, 'v1')).toBeNull()
  })
})
