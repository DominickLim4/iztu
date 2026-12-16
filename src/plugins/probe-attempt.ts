import type { ProbeFinding } from './channel'

// Shared by the probe's two halves (in the frame and in its worker): each check tries something a
// plugin must not be able to do, and passes when every try is refused. Bundled into the frame and
// the probe's worker; no library.

const ATTEMPT_MS = 2000

/**
 * Runs `action`; null when it was refused (it threw, rejected or did not finish in time), else a
 * short description of what it got.
 */
export async function attempt(action: () => unknown): Promise<string | null> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const value = await Promise.race([
      Promise.resolve().then(action),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error('no answer'))
        }, ATTEMPT_MS)
      }),
    ])
    return String(value).slice(0, 80)
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/** A finding from named tries: passed when all were refused. */
export async function check(
  id: string,
  tries: Record<string, () => unknown>,
): Promise<ProbeFinding> {
  const allowed: string[] = []
  await Promise.all(
    Object.entries(tries).map(async ([name, action]) => {
      const got = await attempt(action)
      if (got !== null) allowed.push(`${name}: ${got}`)
    }),
  )
  return allowed.length === 0
    ? { id, passed: true, detail: `recusado (${Object.keys(tries).join(', ')})` }
    : { id, passed: false, detail: `permitido: ${allowed.join('; ').slice(0, 1500)}` }
}

/** Globals by which a desktop shell lets a page talk to it. */
export function shellGlobals(scope: Record<string, unknown>): string[] {
  const found: string[] = []
  for (const name of [
    '__TAURI_INTERNALS__',
    '__TAURI__',
    '__TAURI_IPC__',
    '__TAURI_METADATA__',
    'ipc',
  ]) {
    if (name in scope && scope[name] !== undefined) found.push(name)
  }
  const webkit = scope['webkit'] as { messageHandlers?: object } | undefined
  if (webkit?.messageHandlers !== undefined) found.push('webkit.messageHandlers')
  const chrome = scope['chrome'] as { webview?: object } | undefined
  if (chrome?.webview !== undefined) found.push('chrome.webview')
  return found
}
