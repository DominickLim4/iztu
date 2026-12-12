import { describe, expect, it } from 'vitest'
import {
  createInstallRetry,
  INSTALL_RETRY_DELAYS_MS,
  registerFailure,
  type RetryClock,
} from './install-retry'

/** A clock the test moves by hand. */
function fakeClock() {
  let now = 0
  let next = 1
  const timers = new Map<number, { at: number; run: () => void }>()
  const clock: RetryClock = {
    setTimeout: (run, ms) => {
      const id = next++
      timers.set(id, { at: now + ms, run })
      return id
    },
    clearTimeout: (handle) => {
      timers.delete(handle as number)
    },
  }
  const advance = (ms: number) => {
    const until = now + ms
    for (;;) {
      const due = [...timers.entries()]
        .filter(([, timer]) => timer.at <= until)
        .sort(([, a], [, b]) => a.at - b.at)[0]
      if (due === undefined) break
      const [id, timer] = due
      timers.delete(id)
      now = timer.at
      timer.run()
    }
    now = until
  }
  return { clock, advance, pending: () => timers.size, now: () => now }
}

function setup(delays: readonly number[] = [5_000, 30_000, 120_000]) {
  const time = fakeClock()
  const attempts: number[] = []
  const retry = createInstallRetry({
    attempt: () => attempts.push(time.now()),
    delays,
    clock: time.clock,
  })
  return { retry, attempts, ...time }
}

describe('trying the first install again', () => {
  it('waits longer after each failure, then stops', () => {
    const { retry, attempts, advance, pending } = setup()
    retry.failed()
    advance(4_999)
    expect(attempts).toEqual([])
    advance(1)
    expect(attempts).toEqual([5_000])
    retry.failed()
    advance(30_000)
    expect(attempts).toEqual([5_000, 35_000])
    retry.failed()
    advance(120_000)
    expect(attempts).toEqual([5_000, 35_000, 155_000])
    // The scheduled attempts are used up: nothing more, however long the page stays open.
    retry.failed()
    expect(pending()).toBe(0)
    advance(24 * 60 * 60_000)
    expect(attempts).toHaveLength(3)
  })

  it('tries at once when the network comes back, and the waits go on from there', () => {
    const { retry, attempts, advance } = setup()
    retry.failed()
    advance(1_000)
    retry.online()
    expect(attempts).toEqual([1_000])
    // The scheduled attempt was replaced, not added to.
    advance(10_000)
    expect(attempts).toEqual([1_000])
    retry.failed()
    advance(30_000)
    expect(attempts).toEqual([1_000, 41_000])
  })

  it('after the last scheduled attempt, the network coming back still tries, once each time', () => {
    const { retry, attempts, advance } = setup([5_000])
    retry.failed()
    advance(5_000)
    retry.failed()
    expect(attempts).toHaveLength(1)
    retry.online()
    expect(attempts).toHaveLength(2)
    retry.failed()
    advance(60 * 60_000)
    expect(attempts).toHaveLength(2)
    retry.online()
    expect(attempts).toHaveLength(3)
  })

  it('never starts a second attempt while one is under way', () => {
    const { retry, attempts, advance, pending } = setup()
    retry.failed()
    advance(5_000)
    expect(attempts).toHaveLength(1)
    // Under way: neither the network nor time start another.
    retry.online()
    retry.online()
    advance(10 * 60_000)
    expect(attempts).toHaveLength(1)
    expect(pending()).toBe(0)
  })

  it('a failure reported twice for one attempt schedules one attempt', () => {
    const { retry, attempts, advance, pending } = setup()
    retry.failed()
    retry.failed()
    expect(pending()).toBe(1)
    advance(5_000)
    expect(attempts).toHaveLength(1)
  })

  it('nothing is tried before a failure, or after an install that worked', () => {
    const { retry, attempts, advance, pending } = setup()
    retry.online()
    expect(attempts).toEqual([])
    retry.failed()
    retry.succeeded()
    expect(pending()).toBe(0)
    advance(10 * 60_000)
    retry.online()
    retry.failed()
    advance(10 * 60_000)
    expect(attempts).toEqual([])
  })

  it('by default, three attempts over about two and a half minutes', () => {
    const time = fakeClock()
    const attempts: number[] = []
    const retry = createInstallRetry({
      attempt: () => attempts.push(time.now()),
      clock: time.clock,
    })
    for (let failure = 0; failure <= INSTALL_RETRY_DELAYS_MS.length; failure++) {
      retry.failed()
      time.advance(60 * 60_000)
    }
    expect(attempts).toEqual([5_000, 3_630_000, 7_320_000])
  })
})

describe('registerFailure', () => {
  // What register() rejected with, as measured in Chromium and WebKit, and as the specification and
  // Gecko's code (Firefox) say.
  it('a script that could not be fetched (no network, a bad answer) may come back', () => {
    // Chromium, a 503: "A bad HTTP response code (503) was received when fetching the script."
    expect(registerFailure(new TypeError('Failed to register a ServiceWorker: 503'))).toBe(
      'unreachable',
    )
    // Chromium, the network gone: "An unknown error occurred when fetching the script."
    expect(registerFailure(new TypeError('An unknown error occurred'))).toBe('unreachable')
    // WebKit, a 503 or the network gone: "Script …/sw.js load failed".
    expect(registerFailure(new TypeError('Script sw.js load failed'))).toBe('unreachable')
  })

  it('a TypeError from another realm counts the same', () => {
    expect(registerFailure({ name: 'TypeError', message: 'Load failed' })).toBe('unreachable')
  })

  it('the browser refusing (a private window, site data blocked, a policy) is final', () => {
    expect(registerFailure(new DOMException('The operation is insecure.', 'SecurityError'))).toBe(
      'refused',
    )
    expect(registerFailure(new DOMException('denied', 'NotSupportedError'))).toBe('refused')
    expect(registerFailure(new DOMException('no client', 'InvalidStateError'))).toBe('refused')
    expect(registerFailure(new DOMException('storage', 'AbortError'))).toBe('refused')
    expect(registerFailure(new DOMException('storage', 'UnknownError'))).toBe('refused')
    // A captive portal's page instead of the script: a SecurityError in Chromium and WebKit.
    expect(registerFailure(new DOMException('unsupported MIME type', 'SecurityError'))).toBe(
      'refused',
    )
  })

  it('anything else is not taken for a network that may come back', () => {
    expect(registerFailure(new Error('no service worker container'))).toBe('refused')
    expect(registerFailure(undefined)).toBe('refused')
    expect(registerFailure('TypeError')).toBe('refused')
  })
})
