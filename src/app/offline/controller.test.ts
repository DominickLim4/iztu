import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PageRequest } from '@/service-worker/protocol'
import { startOffline } from './controller'

// The page's side of the update, against a stand-in for the browser's service worker container.
// Chromium lets a waiting worker take over (skipWaiting) by stopping the running one; a message
// that reaches the running worker in that instant starts it again, and the new version then waits
// until it stops by itself (five minutes with DevTools attached: offline.spec.ts "a new version
// waits for Atualizar" timed out on that in the CI). So while a newer worker waits, a page sends
// nothing of its own accord to the worker in control.

const BASE = 'https://example.test/iztu/app/'
const ENTRY = `${BASE}assets/index-old.js`

interface FakeWorker {
  scriptURL: string
  state: ServiceWorkerState
  received: PageRequest['type'][]
  /** The paths of every 'warm' request, in order. */
  warmed: string[]
  postMessage: (request: PageRequest, ports?: { postMessage: (reply: unknown) => void }[]) => void
  addEventListener: () => void
  removeEventListener: () => void
}

function fakeWorker(entry: string): FakeWorker {
  const worker: FakeWorker = {
    scriptURL: `${BASE}sw.js`,
    state: 'activated',
    received: [],
    warmed: [],
    postMessage(request, ports) {
      worker.received.push(request.type)
      if (request.type === 'warm') worker.warmed.push(...request.paths)
      const reply =
        request.type === 'hello'
          ? { type: 'hello', version: '1.0.0', build: entry, entry }
          : { type: 'done' }
      ports?.[0]?.postMessage(reply)
    },
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }
  return worker
}

/** A MessageChannel whose reply reaches the page at once (Node delivers on a later turn). */
class InstantChannel {
  port1: { onmessage: ((event: { data: unknown }) => void) | null; close: () => void } = {
    onmessage: null,
    close: () => undefined,
  }
  port2 = {
    postMessage: (data: unknown) => {
      this.port1.onmessage?.({ data })
    },
  }
}

function browserWith(registration: {
  active: FakeWorker
  waiting: FakeWorker | null
  installing: FakeWorker | null
}) {
  const container = {
    controller: registration.active,
    register: () =>
      Promise.resolve({
        ...registration,
        update: () => Promise.resolve(),
        addEventListener: () => undefined,
      }),
    getRegistrations: () => Promise.resolve([]),
    addEventListener: () => undefined,
    startMessages: () => undefined,
  }
  vi.stubGlobal('navigator', { serviceWorker: container })
  vi.stubGlobal('window', { isSecureContext: true, addEventListener: () => undefined })
  vi.stubGlobal('document', { addEventListener: () => undefined, visibilityState: 'visible' })
  vi.stubGlobal('MessageChannel', InstantChannel)
  // One tab: nobody answers on the channel between tabs.
  vi.stubGlobal('BroadcastChannel', undefined)
}

describe('startOffline', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('lets older builds go a few seconds after it starts, when no newer worker waits', async () => {
    const running = fakeWorker('assets/index-old.js')
    browserWith({ active: running, waiting: null, installing: null })
    startOffline({
      flush: () => Promise.resolve(true),
      entryUrl: ENTRY,
      base: BASE,
      controlledAtLoad: true,
    })
    await vi.advanceTimersByTimeAsync(5000)
    expect(running.received).toContain('cleanup')
  })

  it('sends nothing to the running worker to clean up while a newer worker waits', async () => {
    const running = fakeWorker('assets/index-old.js')
    const waiting = fakeWorker('assets/index-new.js')
    waiting.state = 'installed'
    browserWith({ active: running, waiting, installing: null })
    startOffline({
      flush: () => Promise.resolve(true),
      entryUrl: ENTRY,
      base: BASE,
      controlledAtLoad: true,
    })
    await vi.advanceTimersByTimeAsync(5000)
    expect(running.received).toContain('hello')
    expect(running.received).not.toContain('cleanup')
  })

  it('sends nothing to the running worker to clean up while a newer worker installs', async () => {
    const running = fakeWorker('assets/index-old.js')
    const installing = fakeWorker('assets/index-new.js')
    installing.state = 'installing'
    browserWith({ active: running, waiting: null, installing })
    startOffline({
      flush: () => Promise.resolve(true),
      entryUrl: ENTRY,
      base: BASE,
      controlledAtLoad: true,
    })
    await vi.advanceTimersByTimeAsync(5000)
    expect(running.received).not.toContain('cleanup')
  })

  describe('a page the first worker took over before the controller started', () => {
    // The first worker takes over the pages open when it activates. A page loading then may be
    // taken over while it still prepares its first screen (the theme's fonts already asked for),
    // before startOffline listens for the takeover: it hears none, yet what it fetched before went
    // past the worker and is stored nowhere (offline.spec.ts "after one visit", 2 in 120).
    const FONTS = `${BASE}assets/dobra-fonts-x.css`

    function fetched(names: string[]): void {
      vi.stubGlobal('performance', {
        now: () => 1000,
        getEntriesByType: (type: string) =>
          type === 'resource' ? names.map((name, at) => ({ name, startTime: at })) : [],
      })
      vi.stubGlobal('PerformanceObserver', undefined)
    }

    it('asks the worker to store what the page fetched before it was taken over', async () => {
      const first = fakeWorker('assets/index-old.js')
      browserWith({ active: first, waiting: null, installing: null })
      fetched([FONTS, 'https://elsewhere.test/x.css'])
      startOffline({
        flush: () => Promise.resolve(true),
        entryUrl: ENTRY,
        base: BASE,
        controlledAtLoad: false,
      })
      await vi.advanceTimersByTimeAsync(100)
      expect(first.warmed).toEqual(['assets/dobra-fonts-x.css'])
    })

    it('asks nothing of the kind of a worker that controlled the page from its start', async () => {
      const running = fakeWorker('assets/index-old.js')
      browserWith({ active: running, waiting: null, installing: null })
      fetched([FONTS])
      startOffline({
        flush: () => Promise.resolve(true),
        entryUrl: ENTRY,
        base: BASE,
        controlledAtLoad: true,
      })
      await vi.advanceTimersByTimeAsync(5000)
      expect(running.received).not.toContain('warm')
    })
  })
})
