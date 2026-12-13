import { afterEach, describe, expect, it, vi } from 'vitest'
import type { LocalStore } from '@/platform/types'
import { createDeviceDraft } from './device-text'

function local(initial: Record<string, unknown> = {}): LocalStore {
  const values = new Map(Object.entries(initial))
  return {
    get: <T>(key: string) => Promise.resolve(values.get(key) as T),
    set: (key, value) => {
      values.set(key, value)
      return Promise.resolve()
    },
    delete: (key) => {
      values.delete(key)
      return Promise.resolve()
    },
  }
}

// Typed text (a draft) is another matter: each key shows at once, and the store is written in the
// background, once the typing pauses. Waiting for the store at each key would lose the next ones.
describe('createDeviceDraft', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  const KEY = 'day-close-draft:v1'
  const asText = (stored: unknown) => (typeof stored === 'string' ? stored : null)

  /** A store whose writes wait until released, counted. */
  function slowStore(initial: Record<string, unknown> = {}) {
    const device = local(initial)
    const pending: (() => void)[] = []
    let writes = 0
    const store: LocalStore = {
      ...device,
      set: (key, value) => {
        writes++
        return new Promise<void>((resolve) => {
          pending.push(() => {
            void device.set(key, value).then(resolve)
          })
        })
      },
    }
    return {
      store,
      device,
      writes: () => writes,
      release: () => {
        for (const write of pending.splice(0)) write()
      },
    }
  }

  it('shows each change at once, even while the store is slow to write', async () => {
    const { store } = slowStore()
    const draft = createDeviceDraft(store, KEY, asText, 300)
    await draft.ready
    let heard = 0
    draft.subscribe(() => {
      heard++
    })

    for (const text of ['R', 'Re', 'Ren', 'Rendeu bem.']) void draft.set(text)

    expect(draft.getSnapshot()).toBe('Rendeu bem.')
    expect(heard).toBe(4)
  })

  it('writes once the typing pauses, only the last text', async () => {
    vi.useFakeTimers()
    const { store, device, writes, release } = slowStore()
    const draft = createDeviceDraft(store, KEY, asText, 300)
    await draft.ready
    void draft.set('R')
    vi.advanceTimersByTime(200)
    void draft.set('Rendeu')
    vi.advanceTimersByTime(299)
    expect(writes()).toBe(0)

    vi.advanceTimersByTime(1)
    release()
    await vi.waitFor(async () => {
      expect(await device.get(KEY)).toBe('Rendeu')
    })
    expect(writes()).toBe(1)
  })

  it('flush writes what is waiting at once', async () => {
    vi.useFakeTimers()
    const device = local()
    const draft = createDeviceDraft(device, KEY, asText, 300)
    await draft.ready
    void draft.set('Rendeu bem.')

    await draft.flush()

    expect(await device.get(KEY)).toBe('Rendeu bem.')
  })

  it('forgets the stored text when set to null, and a write still waiting with it', async () => {
    vi.useFakeTimers()
    const device = local({ [KEY]: 'antes' })
    const draft = createDeviceDraft(device, KEY, asText, 300)
    await draft.ready
    expect(draft.getSnapshot()).toBe('antes')
    void draft.set('meio')

    await draft.set(null)
    vi.advanceTimersByTime(1000)
    await draft.flush()

    expect(draft.getSnapshot()).toBeNull()
    expect(await device.get(KEY)).toBeUndefined()
  })

  it('keeps what was typed before the stored text was read', async () => {
    const reads: ((stored: unknown) => void)[] = []
    const device = local()
    const late: LocalStore = {
      ...device,
      get: <T>() =>
        new Promise<T>((resolve) => {
          reads.push((stored) => {
            resolve(stored as T)
          })
        }),
    }
    const draft = createDeviceDraft(late, KEY, asText, 300)
    void draft.set('novo')
    for (const read of reads) read('antigo')
    await draft.ready
    expect(draft.getSnapshot()).toBe('novo')
  })
})
