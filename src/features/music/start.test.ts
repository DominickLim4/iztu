import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryPlatform } from '@/platform/memory/memory'
import { MUSIC_SECTION } from './ids'
import { musicStart } from './start'
import { MUSIC_ENABLED_KEY } from './switch'

// What the player makes before the app's first render: the login return it takes out of the
// address, the switch it reads with the preferences, and what its provider is handed.

const APP = 'https://example.test/study-dom/app/'
const STATE = 'S'.repeat(43)

// The accounts are made for the page they run in (their return address is the app's own).
beforeEach(() => {
  vi.stubGlobal('location', { href: APP, origin: 'https://example.test' })
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('the player’s start', () => {
  it('takes a provider’s login return out of the address, to Configurações › Música', () => {
    expect(musicStart.capture?.take(`${APP}?code=abc&state=${STATE}#/notes`)).toEqual({
      value: {
        ok: true,
        provider: 'spotify',
        state: STATE,
        result: { kind: 'code', code: 'abc' },
      },
      show: { name: 'settings', section: MUSIC_SECTION },
    })
    // A malformed return leaves the address all the same, to be said there.
    expect(musicStart.capture?.take(`${APP}?code=a&code=b`)).toEqual({
      value: { ok: false, reason: 'malformed' },
      show: { name: 'settings', section: MUSIC_SECTION },
    })
  })

  it('leaves an ordinary address alone', () => {
    expect(musicStart.capture?.take(`${APP}#/configuracoes/musica`)).toBeNull()
    expect(musicStart.capture?.take(`${APP}#/notes/a%20b.md`)).toBeNull()
  })

  it('reads the switch from the device: on only by a saved true, off unread', async () => {
    const { local } = createMemoryPlatform()
    expect(await musicStart.read(local)).toBe(false)
    await local.set(MUSIC_ENABLED_KEY, true)
    expect(await musicStart.read(local)).toBe(true)
    expect(musicStart.unread).toBe(false)
  })

  it('makes the switch as read, the accounts over it, and says where YouTube plays', async () => {
    const { local } = createMemoryPlatform()
    const flush = vi.fn(() => Promise.resolve(true))
    const on = musicStart.make(true, { local, desktop: null, flush }, null)
    expect(on.state.getSnapshot()).toBe(true)
    expect(on.youtubePlays).toBe(true)
    await vi.waitFor(() => {
      expect(on.accounts.getSnapshot().loaded).toBe(true)
    })

    const mac = { openInBrowser: vi.fn(), youtubePlays: false }
    const off = musicStart.make(false, { local, desktop: mac, flush }, null)
    expect(off.state.getSnapshot()).toBe(false)
    expect(off.youtubePlays).toBe(false)
    expect(flush).not.toHaveBeenCalled()
  })

  it('checks a login return with the switch off: discarded, nothing asked of the provider', async () => {
    const { local } = createMemoryPlatform()
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    const made = musicStart.make(
      false,
      { local, desktop: null, flush: () => Promise.resolve(true) },
      {
        ok: true,
        provider: 'spotify',
        state: STATE,
        result: { kind: 'code', code: 'abc' },
      },
    )
    await vi.waitFor(() => {
      expect(made.accounts.getSnapshot().outcome).toEqual({
        provider: 'spotify',
        kind: 'discarded',
      })
    })
    expect(fetch).not.toHaveBeenCalled()
  })
})
