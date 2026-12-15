import type { RunOptions, RunRequest, RunResult } from '@/runner'
import type { InterviewSessionData } from '@/vault/contrib/interview-format'
import type { Random } from './engine/draw'

// What the training's screen needs of the app, given by ./route through the module's ports (the
// device, the event log, the status line, the pane) and the shared runner; a test gives its own.

export interface DeviceSlot {
  load: () => Promise<unknown>
  save: (value: unknown) => Promise<void>
  clear: () => Promise<void>
}

export interface InterviewServices {
  /** The training under way, per vault, on this device. */
  run: DeviceSlot
  /** The last choices made on the first screen, on this device. */
  choice: DeviceSlot
  /** Writes a finished training in the event log (an `ext` event of the module). */
  record: (data: InterviewSessionData) => Promise<{ status: 'written' | 'queued' | 'failed' }>
  announce: (message: string, tone: 'positive' | 'negative') => void
  /** The clock of the training, in milliseconds. */
  now: () => number
  random: () => Random
  /** Runs the person's code against the challenge's cases, in the isolated runner. */
  runCode: (request: RunRequest, options?: RunOptions) => Promise<RunResult>
  /** Starts loading the runner of `lang` ahead of the first run (Python takes a while). */
  prepare: (lang: RunRequest['lang']) => void
  /** Goes to the first screen (from the round of misses). */
  goStart: () => void
}
