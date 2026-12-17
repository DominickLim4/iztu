import type { VaultPath } from '@/platform/types'
import { pathKey } from '@/vault'

// How many notes a running plugin creates or changes before the person is asked (plan decision 12,
// docs/threat-model.md F4: "teto de arquivos com confirmação"). Every write keeps the previous
// version in the trash, so damage inside the cap is recoverable; the cap is there so that a plugin
// changing many notes at once does it in front of the person.
//
// The count is of different files (a note written again in the same batch is not counted again),
// per batch:
// - a run of the plugin's commands (BrokerContext.run): the person started it from the palette,
//   and each run starts afresh, so running "Resumir a semana" twice in a row does not ask;
// - outside any command (at start, on a note opened, on a button of its panel), one hour from
//   the first write: what a plugin writes on its own is held to 20 notes an hour unless the person
//   allows more.
// Past the cap the person is asked once for the writes waiting then: "Sim" allows WRITE_CAP more in
// the same batch (and asks again past those), "Não" refuses every other file of the batch without
// asking again.

export const WRITE_CAP = 20
export const WRITE_WINDOW_MS = 60 * 60 * 1000

/** What the person is asked: how many notes the batch already wrote, and the one it wants next. */
export interface WriteQuestion {
  written: number
  next: VaultPath
  /** In a run of its commands; false: on its own, in the last hour. */
  command: boolean
  /** How many more notes "Sim" allows. */
  more: number
}

export interface WriteBudget {
  /**
   * Whether the plugin may write `path` now, in the run `run` (null outside its commands): asks
   * the person past the cap. A call whose `signal` aborts (the plugin stopped, the call gave up)
   * gets false.
   */
  admit(path: VaultPath, run: number | null, options: AdmitOptions): Promise<boolean>
}

export interface AdmitOptions {
  /** Asks the person; true when they allow more. One question serves every write waiting then. */
  ask: (question: WriteQuestion) => Promise<boolean>
  signal?: AbortSignal
}

interface Batch {
  run: number | null
  startedAt: number
  files: Set<string>
  allowed: number
  refused: boolean
  question: Promise<boolean> | null
}

export function createWriteBudget({
  now = () => Date.now(),
}: { now?: () => number } = {}): WriteBudget {
  let command: Batch | null = null
  let outside: Batch | null = null

  const fresh = (run: number | null): Batch => ({
    run,
    startedAt: now(),
    files: new Set(),
    allowed: WRITE_CAP,
    refused: false,
    question: null,
  })

  function batchOf(run: number | null): Batch {
    if (run !== null) {
      if (command?.run !== run) command = fresh(run)
      return command
    }
    if (outside === null || now() - outside.startedAt >= WRITE_WINDOW_MS) outside = fresh(null)
    return outside
  }

  function aborted(signal: AbortSignal | undefined): Promise<false> {
    return new Promise((resolve) => {
      if (signal === undefined) return
      if (signal.aborted) resolve(false)
      else
        signal.addEventListener(
          'abort',
          () => {
            resolve(false)
          },
          { once: true },
        )
    })
  }

  return {
    async admit(path, run, { ask, signal }) {
      const batch = batchOf(run)
      const key = pathKey(path)
      for (;;) {
        if (batch.files.has(key)) return true
        if (batch.refused || signal?.aborted === true) return false
        if (batch.files.size < batch.allowed) {
          batch.files.add(key)
          return true
        }
        batch.question ??= ask({
          written: batch.files.size,
          next: path,
          command: run !== null,
          more: WRITE_CAP,
        }).then(
          (yes) => {
            if (yes) batch.allowed = batch.files.size + WRITE_CAP
            else batch.refused = true
            batch.question = null
            return yes
          },
          () => {
            batch.refused = true
            batch.question = null
            return false
          },
        )
        const yes = await Promise.race([batch.question, aborted(signal)])
        if (!yes) return false
      }
    },
  }
}
