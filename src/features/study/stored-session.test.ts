import { describe, expect, it } from 'vitest'
import { createMemoryPlatform } from '@/platform/memory/memory'
import { ensureStudy } from './loaded'
import { activeStep } from './session'

// A session of Estudar agora kept on this device by v0.30.0, as it wrote it: the next version finds
// it under the same key, the same, at the same step (a session going on survives the update).

const STORED = {
  v: 1,
  startedAt: 1_765_600_000_000,
  endedAt: null,
  steps: [
    {
      step: { kind: 'review', due: 3, fresh: 2 },
      status: 'done',
      startedAt: 1_765_600_000_000,
      endedAt: 1_765_600_300_000,
      reviews: 4,
    },
    {
      step: {
        kind: 'problem',
        dir: 'problems/Two Sum',
        path: 'problems/Two Sum/problem.md',
        title: 'Soma de dois',
        reason: 'due',
      },
      status: 'active',
      startedAt: 1_765_600_300_000,
    },
    { step: { kind: 'empty', of: 'lesson', reason: 'no-course' }, status: 'empty' },
  ],
  // Its third step (a course's lesson, until 2026-12-19) is read without it.
  reviewsBefore: 2,
  focusId: 'f1',
}

describe('a session of Estudar agora kept on the device', () => {
  it('is read back from study-session:<vault>, at the step it was on', async () => {
    const { local } = createMemoryPlatform()
    await local.set('study-session:v1', STORED)
    const { store } = await ensureStudy(local, 'v1')

    const state = store.getSnapshot()
    expect(state).toEqual({ ...STORED, steps: STORED.steps.slice(0, 2) })
    expect(state === null ? null : activeStep(state)?.step).toEqual(STORED.steps[1]?.step)
  })
})

describe('a summary kept on the device', () => {
  it('is shown again for six hours after its session ended, then a new session is planned', async () => {
    const { local } = createMemoryPlatform()
    const ended = (ago: number) => ({ ...STORED, endedAt: Date.now() - ago })
    await local.set('study-session:recent', ended(60 * 60_000))
    await local.set('study-session:old', ended(7 * 60 * 60_000))

    expect((await ensureStudy(local, 'recent')).store.getSnapshot()?.endedAt).not.toBeNull()
    expect((await ensureStudy(local, 'old')).store.getSnapshot()).toBeNull()
  })

  it('is one store per vault on the page, whoever asks first', async () => {
    const { local } = createMemoryPlatform()
    const [first, second] = await Promise.all([
      ensureStudy(local, 'same'),
      ensureStudy(local, 'same'),
    ])
    expect(first).toBe(second)
    expect(first.store.getSnapshot()).toBeNull()
  })
})
