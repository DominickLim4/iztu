import type { FocusTimer, RunningFocus } from '@/kernel'
import type { FocusController, FocusState } from './controller'

// The focus timer of the open vault on this page, as the module's parts and the rest of the app
// reach it: its code and its controller once they are made (by the module's provider, after the
// first screen), and the service the module puts in `focusTimerSlot`. Light: the timer's code is
// only a type here.

export type FocusCode = typeof import('./index')

export interface LoadedTimer {
  code: FocusCode
  controller: FocusController
}

let loaded: LoadedTimer | null = null
const listeners = new Set<() => void>()
let stopFollowing: () => void = () => undefined

function emit(): void {
  for (const listener of [...listeners]) listener()
}

/** The provider's timer once made; null to forget it (the provider unmounts, the vault closes). */
export function setLoadedTimer(next: LoadedTimer | null): void {
  stopFollowing()
  loaded = next
  stopFollowing = next?.controller.subscribe(emit) ?? (() => undefined)
  emit()
}

/** The timer's code and controller; null until the provider made them. */
export function loadedTimer(): LoadedTimer | null {
  return loaded
}

/** Calls back when the timer is made or forgotten, and when its session changes. */
export function subscribeTimer(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

let seenState: FocusState | null = null
let seenView: RunningFocus | null = null

/** The session running now, the same object while the controller's state is the same. */
function running(): RunningFocus | null {
  const state = loaded?.controller.getState() ?? null
  if (state === seenState) return seenView
  seenState = state
  const session = state?.session ?? null
  const progress = state?.progress ?? null
  seenView =
    session === null || progress === null
      ? null
      : {
          id: session.id,
          elapsedMs: progress.elapsedMs,
          remainingMs: progress.remainingMs,
          plannedMs: session.plannedMs,
          countUp: session.countUp === true,
          paused: progress.paused,
        }
  return seenView
}

/** What the module gives the rest of the app of its timer (`focusTimerSlot`). */
export const focusTimer: FocusTimer = {
  running,
  subscribe: subscribeTimer,
  async startCountingUp(subject) {
    const controller = loaded?.controller
    // Only with the timer made, and no session running.
    if (controller?.getState().session !== null) return null
    try {
      await controller.start(0, subject, { countUp: true })
      return controller.getState().session?.id ?? null
    } catch {
      return null
    }
  },
  async stop() {
    await loaded?.controller.stop()
  },
}
