import { expect, it } from 'vitest'
import { mountInput, mountStoreContract } from '@/platform/testing/mount-store-contract'
import { createMemoryMountDevice, createMemoryMountStore } from './memory-mount-store'

mountStoreContract('memory', (limits) => {
  const device = createMemoryMountDevice()
  return Promise.resolve({ open: () => createMemoryMountStore({ device, limits }) })
})

it('gives each version of a mount its own storedAt, even with the clock stopped', async () => {
  const store = createMemoryMountStore({ now: () => 5000 })
  const first = await store.put(mountInput('m1', 'turma', { 'courses/course.md': 'v1' }))
  const second = await store.put(mountInput('m1', 'turma', { 'courses/course.md': 'v2' }))

  expect(first.storedAt).toBe(5000)
  expect(second.storedAt).toBe(5001)
})
