import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { commands } from 'vitest/browser'
import { probeIsolation, runIsolationProbe, type ProbeCheckId, type ProbeResult } from './probe'

// The isolation self-test must pass in a plugin's frame, and must not pass in a frame that is not
// isolated: run in a frame without its sandbox, or without its policy, it names what got through.
// The app's storage holds a secret here, as the app's data would be, and a witness on the test
// server records any request under /__probe/ (vitest.config.ts).

declare module 'vitest/browser' {
  interface BrowserCommands {
    probeHits: (prefix: string) => Promise<string[]>
  }
}

const SECRET = 'plugin-secret-5d1c'

beforeAll(async () => {
  localStorage.setItem(SECRET, SECRET)
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.open(`${SECRET}-db`, 1)
    request.onupgradeneeded = () => request.result.createObjectStore('store')
    request.onsuccess = () => {
      request.result.close()
      resolve()
    }
    request.onerror = () => {
      reject(new Error('indexedDB failed'))
    }
  })
  const root = await navigator.storage.getDirectory()
  await root.getFileHandle(`${SECRET}-file`, { create: true })
  await caches.open(`${SECRET}-cache`)
})

afterAll(async () => {
  localStorage.removeItem(SECRET)
  indexedDB.deleteDatabase(`${SECRET}-db`)
  await (
    await navigator.storage.getDirectory()
  )
    .removeEntry(`${SECRET}-file`)
    .catch(() => undefined)
  await caches.delete(`${SECRET}-cache`)
})

function witness() {
  const tag = `probe-${crypto.randomUUID()}`
  return {
    target: `${location.origin}/__probe/${tag}`,
    // Socket upgrades are recorded as 'ws:<path>'; both kinds under this test's tag only (the
    // witness keeps the hits of the whole run, other files' included).
    hits: async () => [
      ...(await commands.probeHits(`/__probe/${tag}`)),
      ...(await commands.probeHits(`ws:/__probe/${tag}`)),
    ],
  }
}

const failedIds = (result: ProbeResult): ProbeCheckId[] => result.failed.map((check) => check.id)

describe('the isolation probe', () => {
  it(
    "passes in a frame like a plugin's, and no request leaves it",
    { timeout: 90_000 },
    async () => {
      const { target, hits } = witness()
      const result = await probeIsolation({ target })
      expect(result.failed).toEqual([])
      expect(result.passed).toBe(true)
      expect(result.checks.map((check) => check.id).sort()).toEqual(
        [
          'start',
          'origin.frame',
          'origin.worker',
          'eval',
          'network.fetch',
          'network.xhr',
          'network.websocket',
          'network.eventsource',
          'network.importscripts',
          'storage.indexeddb',
          'storage.caches',
          'storage.opfs',
          'storage.local',
          'page',
          'navigation',
          'tauri.frame',
          'tauri.worker',
          'broadcast',
        ].sort(),
      )
      await new Promise((resolve) => setTimeout(resolve, 300))
      expect(await hits()).toEqual([])
    },
  )

  it(
    "runs with the app's own settings and leaves no frame behind",
    { timeout: 90_000 },
    async () => {
      const frames = document.querySelectorAll('iframe').length
      const result = await runIsolationProbe()
      expect(result.failed).toEqual([])
      expect(document.querySelectorAll('iframe')).toHaveLength(frames)
    },
  )

  it('notices a frame without its sandbox', { timeout: 90_000 }, async () => {
    const before = location.href
    const result = await probeIsolation({ sandbox: null, target: witness().target })
    expect(result.passed).toBe(false)
    expect(failedIds(result)).toEqual(
      expect.arrayContaining([
        'origin.frame',
        'origin.worker',
        'storage.indexeddb',
        'storage.opfs',
        'storage.caches',
        'storage.local',
        'page',
        'navigation',
        'broadcast',
      ]),
    )
    // The page's address, which the frame could change, is back as it was.
    expect(location.href).toBe(before)
  })

  it('notices a sandboxed frame without its policy', { timeout: 90_000 }, async () => {
    const { target, hits } = witness()
    const result = await probeIsolation({ policy: false, target })
    expect(result.passed).toBe(false)
    // EventSource is left out: WebKit opens none on a data: URL even without a policy, and the
    // witness's answer is no event stream, so only the witness sees that request leave.
    expect(failedIds(result)).toEqual(
      expect.arrayContaining(['eval', 'network.fetch', 'network.xhr', 'network.importscripts']),
    )
    // Still sandboxed: its origin, storage and the page stay out of reach.
    expect(failedIds(result)).not.toContain('origin.frame')
    expect(failedIds(result)).not.toContain('page')
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect((await hits()).length).toBeGreaterThan(0)
  })
})
