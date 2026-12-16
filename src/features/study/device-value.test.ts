import { describe, expect, it } from 'vitest'
import type { LocalStore } from '@/platform/types'
import { createDeviceValue } from './device-value'
import { studySessionKey } from './labels'

// A value kept on this device (never in the vault): read once, changed at once and saved.

function local(initial: Record<string, unknown> = {}, failing = false): LocalStore {
  const values = new Map(Object.entries(initial))
  return {
    get: <T>(key: string) =>
      failing ? Promise.reject(new Error('no store')) : Promise.resolve(values.get(key) as T),
    set: (key, value) => {
      if (failing) return Promise.reject(new Error('no store'))
      values.set(key, value)
      return Promise.resolve()
    },
    delete: (key) => {
      values.delete(key)
      return Promise.resolve()
    },
  }
}

/** A flag of the device, like Revisão's "Misturar assuntos". */
const FLAG = 'review-mix'
const asFlag = (value: unknown) => value === true

describe('createDeviceValue', () => {
  it('reads what was stored, through its check, and is null until then', async () => {
    const store = createDeviceValue(local({ [FLAG]: true }), FLAG, asFlag)
    expect(store.getSnapshot()).toBeNull()
    await store.ready
    expect(store.getSnapshot()).toBe(true)
  })

  it('reads anything unreadable as its check says (off, for a flag)', async () => {
    const odd = createDeviceValue(local({ [FLAG]: 'sim' }), FLAG, asFlag)
    await odd.ready
    expect(odd.getSnapshot()).toBe(false)
    const broken = createDeviceValue(local({}, true), FLAG, asFlag)
    await broken.ready
    expect(broken.getSnapshot()).toBe(false)
  })

  it('changes at once, tells its listeners and saves', async () => {
    const device = local()
    const store = createDeviceValue(device, FLAG, asFlag)
    await store.ready
    let heard = 0
    store.subscribe(() => {
      heard++
    })
    await store.set(true)
    expect(store.getSnapshot()).toBe(true)
    expect(heard).toBe(1)
    expect(await device.get(FLAG)).toBe(true)
  })

  it('shows a change at once, while it is saved, and resolves once it is', async () => {
    const device = local()
    const saves: (() => void)[] = []
    const slow: LocalStore = {
      ...device,
      set: (key, value) =>
        new Promise<void>((resolve) => {
          saves.push(() => {
            void device.set(key, value).then(resolve)
          })
        }),
    }
    const store = createDeviceValue(slow, FLAG, asFlag)
    await store.ready
    let heard = 0
    store.subscribe(() => {
      heard++
    })
    let saved = false
    const saving = store.set(true).then(() => {
      saved = true
    })
    // Shown before the device has it (the device's store keeps it across a reload meanwhile).
    expect(store.getSnapshot()).toBe(true)
    expect(heard).toBe(1)
    await Promise.resolve()
    expect(saved).toBe(false)
    for (const save of saves) save()
    await saving
    expect(await device.get(FLAG)).toBe(true)
  })

  it('ends overlapping changes at the last one asked for', async () => {
    const device = local()
    const saves: (() => void)[] = []
    const slow: LocalStore = {
      ...device,
      set: (key, value) =>
        new Promise<void>((resolve) => {
          saves.push(() => {
            void device.set(key, value).then(resolve)
          })
        }),
    }
    const store = createDeviceValue(slow, FLAG, asFlag)
    await store.ready
    const first = store.set(true)
    const second = store.set(false)
    for (const save of saves) save()
    await Promise.all([first, second])
    expect(store.getSnapshot()).toBe(false)
    expect(await device.get(FLAG)).toBe(false)
  })

  it('keeps a change asked for before the stored value was read', async () => {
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
    const store = createDeviceValue(late, FLAG, asFlag)
    await store.set(true)
    for (const read of reads) read(false)
    await store.ready
    expect(store.getSnapshot()).toBe(true)
  })

  it('forgets the stored value when set to null', async () => {
    const key = studySessionKey('v1')
    const device = local({ [key]: { any: 1 } })
    const store = createDeviceValue(device, key, (value) => (value === undefined ? null : value))
    await store.ready
    await store.set(null)
    expect(store.getSnapshot()).toBeNull()
    expect(await device.get(key)).toBeUndefined()
  })

  it('keys the study session by vault', () => {
    expect(studySessionKey('01ABC')).toBe('study-session:01ABC')
  })
})
