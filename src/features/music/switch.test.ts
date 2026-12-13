import { describe, expect, it } from 'vitest'
import { createMemoryPlatform } from '@/platform/memory/memory'
import type { LocalStore } from '@/platform/types'
import { MUSIC_ENABLED_KEY, createMusicEnabledState, loadMusicEnabled } from './switch'

describe('music player switch', () => {
  it('is off unless a saved true says otherwise', async () => {
    const { local } = createMemoryPlatform()
    expect(await loadMusicEnabled(local)).toBe(false)
    await local.set(MUSIC_ENABLED_KEY, 'true')
    expect(await loadMusicEnabled(local)).toBe(false)
    await local.set(MUSIC_ENABLED_KEY, true)
    expect(await loadMusicEnabled(local)).toBe(true)
    const broken: LocalStore = {
      get: () => Promise.reject(new Error('unavailable')),
      set: () => Promise.resolve(),
      delete: () => Promise.resolve(),
    }
    expect(await loadMusicEnabled(broken)).toBe(false)
  })

  it('turns on only once saved, and off even when saving fails', async () => {
    const { local } = createMemoryPlatform()
    let fail = false
    let release: (() => void) | null = null
    const store: LocalStore = {
      get: (key) => local.get(key),
      set: (key, value) => {
        if (fail) return Promise.reject(new Error('quota'))
        return new Promise<void>((resolve) => {
          release = () => {
            void local.set(key, value).then(resolve)
          }
        })
      },
      delete: (key) => local.delete(key),
    }
    const music = createMusicEnabledState(store, false)
    let notified = 0
    music.subscribe(() => {
      notified++
    })

    const turningOn = music.setEnabled(true)
    expect(music.getSnapshot()).toBe(false)
    ;(release as (() => void) | null)?.()
    expect(await turningOn).toBe(true)
    expect(music.getSnapshot()).toBe(true)
    expect(await loadMusicEnabled(local)).toBe(true)

    fail = true
    expect(await music.setEnabled(false)).toBe(false)
    expect(music.getSnapshot()).toBe(false)
    expect(await music.setEnabled(true)).toBe(false)
    expect(music.getSnapshot()).toBe(false)
    expect(notified).toBe(2)
  })
})
