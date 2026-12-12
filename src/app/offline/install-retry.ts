// When the first worker of the app fails to install (a file of what the first screen needs could
// not be fetched as the build has it), the browser drops the registration: the page is left
// without offline use until it loads again, and the regular update check has nothing to ask. The
// same when the first registration is rejected because the worker's script could not be fetched
// (registerFailure, below). This schedules new registrations: a few, further and further apart, and
// one more each time the network comes back. Never two at once, and never in a loop.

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

/**
 * Why the browser rejected a registration of the worker:
 * - `unreachable`: its script could not be fetched (no network, a server that drops the
 *   connection, an answer that is not OK such as 503 or 404). The specification rejects with a
 *   TypeError then; so do Chromium and WebKit (measured), and Firefox, which turns every other
 *   failure to fetch into a TypeError as well (read in its code, not measured). Another attempt
 *   may succeed. A script that fails to run is a TypeError too, and is tried again the same way.
 * - `refused`: the browser will not keep a worker here (a private window or site data blocked in
 *   Firefox, a scope or origin it does not allow, a policy, storage it cannot use): a DOMException
 *   (SecurityError, InvalidStateError and the like), or anything else. Trying again changes
 *   nothing. An answer that is not JavaScript (a captive portal's page) is a SecurityError in every
 *   engine and lands here.
 */
export function registerFailure(error: unknown): 'unreachable' | 'refused' {
  // By name: an error made in another realm is not an instance of this page's TypeError.
  const name =
    typeof error === 'object' && error !== null ? (error as { name?: unknown }).name : undefined
  return name === 'TypeError' ? 'unreachable' : 'refused'
}
