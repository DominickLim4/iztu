// When the first worker of the app fails to install (a file of what the first screen needs could
// not be fetched as the build has it), the browser drops the registration: the page is left
// without offline use until it loads again, and the regular update check has nothing to ask. This
// schedules new registrations: a few, further and further apart, and one more each time the network
// comes back. Never two at once, and never in a loop.

/** The waits before each new attempt after a failed one; after the last, only the network's return. */
export const INSTALL_RETRY_DELAYS_MS: readonly number[] = [5_000, 30_000, 120_000]

export interface RetryClock {
  setTimeout: (run: () => void, ms: number) => unknown
  clearTimeout: (handle: unknown) => void
}

export interface InstallRetry {
  /** The install just failed: schedules the next attempt, if any is left. */
  failed: () => void
  /** The network came back: an attempt now, unless one is under way or none is needed. */
  online: () => void
  /** A worker is installed: nothing more is attempted. */
  succeeded: () => void
}

export interface InstallRetryOptions {
  /** Registers the worker again. Its outcome is reported later, through failed or succeeded. */
  attempt: () => void
  delays?: readonly number[]
  clock?: RetryClock
}

const realClock: RetryClock = {
  setTimeout: (run, ms) => setTimeout(run, ms),
  clearTimeout: (handle) => {
    clearTimeout(handle as ReturnType<typeof setTimeout>)
  },
}

/**
 * - `idle`: nothing failed (or the last attempt is not over yet and has not failed).
 * - `waiting`: an attempt is scheduled.
 * - `trying`: an attempt is under way; its outcome comes through failed or succeeded.
 * - `stopped`: the scheduled attempts are used up; only the network's return tries again.
 * - `done`: a worker installed.
 */
type Phase = 'idle' | 'waiting' | 'trying' | 'stopped' | 'done'

export function createInstallRetry({
  attempt,
  delays = INSTALL_RETRY_DELAYS_MS,
  clock = realClock,
}: InstallRetryOptions): InstallRetry {
  let phase: Phase = 'idle'
  let failures = 0
  let timer: unknown = null

  const cancelTimer = () => {
    if (timer !== null) clock.clearTimeout(timer)
    timer = null
  }
  const tryNow = () => {
    cancelTimer()
    phase = 'trying'
    attempt()
  }

  return {
    failed() {
      if (phase !== 'idle' && phase !== 'trying') return
      const wait = delays[failures]
      failures += 1
      if (wait === undefined) {
        phase = 'stopped'
        return
      }
      phase = 'waiting'
      timer = clock.setTimeout(() => {
        timer = null
        if (phase === 'waiting') tryNow()
      }, wait)
    },
    online() {
      if (phase === 'waiting' || phase === 'stopped') tryNow()
    },
    succeeded() {
      cancelTimer()
      phase = 'done'
    },
  }
}
