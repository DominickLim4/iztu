import { afterEach, describe, expect, it } from 'vitest'
import { createMemoryPlatform, createMemoryVaultFS } from '@/platform/memory/memory'
import { FOCUS_LIMITS, createEventOutbox, recordEvent } from '@/vault'
import * as code from './index'
import { focusTimer, loadedTimer, setLoadedTimer, subscribeTimer } from './timer'

// The focus timer as the rest of the app reaches it (`focusTimerSlot`): nothing runs and nothing
// starts until the provider made the timer; then a session that counts up starts once, the running
// session is seen with its id and clock (the same object until it changes), and it ends.

const DEVICE = 'web-aaaaaaaaaaaa'
const VAULT = 'v1'

afterEach(() => {
  setLoadedTimer(null)
})

function makeTimer() {
  const { local } = createMemoryPlatform()
  const fs = createMemoryVaultFS()
  const outbox = createEventOutbox(local, VAULT)
  let time = Date.parse('2026-12-01T10:00:00.000Z')
  const controller = code.createFocusController({
    local,
    vaultId: VAULT,
    device: () => Promise.resolve(DEVICE),
    record: (event) => recordEvent(fs, outbox, DEVICE, event),
    now: () => new Date(time),
  })
  return {
    controller,
    advance: (ms: number) => {
      time += ms
    },
  }
}

describe('the focus timer for the rest of the app', () => {
  it('has nothing running and starts nothing before the provider made the timer', async () => {
    expect(loadedTimer()).toBeNull()
    expect(focusTimer.running()).toBeNull()
    expect(await focusTimer.startCountingUp({ kind: 'note', path: 'notes/a.md' })).toBeNull()
    await expect(focusTimer.stop()).resolves.toBeUndefined()
  })

  it('starts a session counting up once, shows it, and ends it', async () => {
    const { controller, advance } = makeTimer()
    let calls = 0
    const stop = subscribeTimer(() => {
      calls++
    })
    setLoadedTimer({ code, controller })
    expect(calls).toBe(1)

    const id = await focusTimer.startCountingUp({ kind: 'problem', path: 'problems/a/problem.md' })
    expect(id).not.toBeNull()
    expect(controller.getState().session?.subject).toEqual({
      kind: 'problem',
      path: 'problems/a/problem.md',
    })
    const running = focusTimer.running()
    // Counting up, it runs at most as long as the log takes a session.
    expect(running).toMatchObject({
      id,
      plannedMs: FOCUS_LIMITS.maxDurationMs,
      countUp: true,
      paused: false,
    })
    // The same object while nothing changed, for `useSyncExternalStore`.
    expect(focusTimer.running()).toBe(running)
    // One runs already: no second session.
    expect(await focusTimer.startCountingUp()).toBeNull()

    advance(2 * 60_000)
    controller.tick()
    expect(focusTimer.running()).not.toBe(running)
    expect(focusTimer.running()?.elapsedMs).toBe(2 * 60_000)
    expect(calls).toBeGreaterThan(1)

    await focusTimer.stop()
    expect(focusTimer.running()).toBeNull()
    expect(controller.getState().notice).toMatchObject({ kind: 'recorded', minutes: 2 })
    stop()
  })

  it('forgets the timer when the provider goes, and stops following it', async () => {
    const { controller } = makeTimer()
    setLoadedTimer({ code, controller })
    await focusTimer.startCountingUp()
    expect(focusTimer.running()).not.toBeNull()
    setLoadedTimer(null)
    expect(focusTimer.running()).toBeNull()
    let calls = 0
    const stop = subscribeTimer(() => {
      calls++
    })
    controller.tick()
    expect(calls).toBe(0)
    stop()
  })
})
