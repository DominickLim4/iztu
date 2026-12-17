import { describe, expect, it } from 'vitest'
import { createMemoryPlatform } from '@/platform/memory/memory'
import { PROBE_KEY } from './ids'
import { readProbeRecord, runSelfTest } from './self-test'

// The isolation self-test as the device keeps it: what it found, in which version, and a record
// that does not read well counting as "never ran" (so the self-test runs again before a plugin).

const at = () => new Date('2026-12-16T10:00:00.000Z')

describe('the self-test on the device', () => {
  it('keeps what it found, in this version', async () => {
    const { local } = createMemoryPlatform()
    const record = await runSelfTest(
      local,
      () =>
        Promise.resolve({
          passed: false,
          checks: [
            { id: 'eval', label: 'A', passed: true, detail: '' },
            { id: 'network.fetch', label: 'Rede: fetch', passed: false, detail: 'respondeu' },
          ],
          failed: [
            { id: 'network.fetch', label: 'Rede: fetch', passed: false, detail: 'respondeu' },
          ],
        }),
      '1.2.3',
      at,
    )
    expect(record).toEqual({
      version: '1.2.3',
      passed: false,
      at: '2026-12-16T10:00:00.000Z',
      checks: 2,
      failed: [{ id: 'network.fetch', label: 'Rede: fetch', detail: 'respondeu' }],
    })
    expect(await readProbeRecord(local)).toEqual(record)
  })

  it('counts a self-test that cannot run as failed', async () => {
    const { local } = createMemoryPlatform()
    const record = await runSelfTest(
      local,
      () => Promise.reject(new Error('o quadro não abriu')),
      '1.2.3',
      at,
    )
    expect(record.passed).toBe(false)
    expect(record.failed).toEqual([
      { id: 'start', label: 'O autoteste roda', detail: 'o quadro não abriu' },
    ])
  })

  it('never passes with a check that failed', async () => {
    const { local } = createMemoryPlatform()
    const record = await runSelfTest(
      local,
      () =>
        Promise.resolve({
          passed: true,
          checks: [],
          failed: [{ id: 'eval', label: 'X', passed: false, detail: '' }],
        }),
      '1.2.3',
      at,
    )
    expect(record.passed).toBe(false)
  })

  it('reads a record it did not write as none', async () => {
    const { local } = createMemoryPlatform()
    expect(await readProbeRecord(local)).toBeNull()
    const good = { version: '1', passed: false, at: 'x', checks: 1, failed: [] }
    for (const bad of [
      'passou',
      { ...good, version: 1 },
      { ...good, failed: 'nada' },
      { ...good, failed: [{ id: 'a' }] },
      { ...good, passed: true, failed: [{ id: 'a', label: 'A', detail: '' }] },
    ]) {
      await local.set(PROBE_KEY, bad)
      expect(await readProbeRecord(local)).toBeNull()
    }
    await local.set(PROBE_KEY, good)
    expect(await readProbeRecord(local)).toEqual(good)
  })
})
