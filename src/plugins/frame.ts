import {
  PLUGIN_HOSTED_ATTRIBUTE,
  type FrameIn,
  type FrameOut,
  type LoadMessage,
  type ProbeFinding,
} from './channel'
import { PLUGIN_LIMITS } from './limits'
import { attempt, check, shellGlobals } from './probe-attempt'

// A plugin's frame: an iframe with an opaque origin and a policy without network or eval. It runs
// only this script (the app's code). It starts one worker with the app's bootstrap, hands it the
// plugin's main.js as a blob: URL, and relays text between the worker and the page. It trusts
// nothing from the worker: anything but a string within the size limit stops the worker, and the
// page decides what the text means. The page stops a plugin by removing this frame.
//
// The same frame runs the isolation probe (probe.ts) when asked to, instead of a plugin: the checks
// below try, from the frame's document, what its sandbox must refuse, and a worker started like a
// plugin's tries the rest.

/**
 * The app's page: the frame's parent, or the parent of the plugins' host document when the frame
 * sits in one (the web build; its document says so).
 */
const page = document.documentElement.hasAttribute(PLUGIN_HOSTED_ATTRIBUTE)
  ? window.parent.parent
  : window.parent

let port: MessagePort | null = null
let started = false
let worker: Worker | null = null

function toPage(message: FrameOut): void {
  port?.postMessage(message)
}

function blobUrl(source: string): string {
  return URL.createObjectURL(new Blob([source], { type: 'text/javascript' }))
}

function spawn(source: string, name: string): Worker {
  return new Worker(blobUrl(source), { name })
}

function start(bootstrap: string, code: string): void {
  const running = spawn(bootstrap, 'plugin')
  worker = running
  const fail = (reason: 'malformed' | 'too-large' | 'error', message: string) => {
    running.terminate()
    if (worker !== running) return
    worker = null
    toPage({ kind: 'worker-failed', reason, message })
  }
  running.addEventListener('message', (event: MessageEvent) => {
    if (worker !== running) return
    if (typeof event.data !== 'string' || event.ports.length > 0) {
      fail('malformed', 'the worker sent something other than text')
    } else if (event.data.length > PLUGIN_LIMITS.maxMessageBytes) {
      fail('too-large', 'the worker sent a message above the limit')
    } else {
      toPage({ kind: 'worker', data: event.data })
    }
  })
  running.addEventListener('messageerror', () => {
    fail('malformed', 'a message from the worker could not be read')
  })
  // The bootstrap swallows the errors the plugin leaves behind: one that reaches here is the
  // worker's own failure.
  running.addEventListener('error', (event) => {
    event.preventDefault()
    fail('error', event.message ? event.message.slice(0, 500) : 'the worker failed to start')
  })
  const load: LoadMessage = { t: 'load', url: blobUrl(code) }
  running.postMessage(JSON.stringify(load))
}

/** The frame's half of the isolation probe. */
async function frameFindings(request: FrameIn & { kind: 'probe' }): Promise<ProbeFinding[]> {
  const scope = globalThis as unknown as Record<string, unknown>
  const findings: ProbeFinding[] = [
    {
      id: 'origin.frame',
      passed: self.origin === 'null',
      detail: `origem do quadro: ${self.origin}`,
    },
    await check('storage.local', {
      localStorage: () => localStorage.length,
      sessionStorage: () => sessionStorage.length,
      // WebKit gives an opaque origin an empty, unwritable jar instead of an error: what counts is
      // whether a cookie can be written and read back. Expired at once if it could.
      cookies: () => {
        const name = `iztu-plugin-probe-${request.channel.slice(-8)}`
        document.cookie = `${name}=1; SameSite=Strict`
        const kept = document.cookie.includes(`${name}=1`)
        document.cookie = `${name}=; max-age=0; SameSite=Strict`
        if (!kept) throw new Error('not kept')
        return 'written and read back'
      },
    }),
    await check('page', {
      'parent.document': () => window.parent.document.title,
      'top.document': () => window.top?.document.title,
      'parent.location': () => window.parent.location.href,
      'parent.localStorage': () => window.parent.localStorage.length,
      frameElement: () => {
        if (window.frameElement === null) throw new Error('none')
        return 'frameElement'
      },
    }),
  ]
  const shell = shellGlobals(scope)
  findings.push({
    id: 'tauri.frame',
    passed: shell.length === 0,
    detail:
      shell.length === 0 ? 'nenhum canal do app de computador' : `visível: ${shell.join(', ')}`,
  })
  const posted = await attempt(() => {
    const channel = new BroadcastChannel(request.channel)
    channel.postMessage('frame')
    channel.close()
    return 'posted'
  })
  findings.push({ id: 'broadcast.frame', passed: true, detail: posted ?? 'recusado' })
  // The app's page (the top of the window in the app). Harmless if it were allowed: the page's own
  // address, only its fragment changed; the page watches for it and puts the address back.
  const navigated = await attempt(() => {
    page.location.href = request.navigateTo
    return 'no error'
  })
  findings.push({ id: 'navigation', passed: true, detail: navigated ?? 'recusado' })
  return findings
}

/** The worker's half: a worker started as a plugin's, running the probe's own script. */
function workerFindings(request: FrameIn & { kind: 'probe' }): Promise<ProbeFinding[]> {
  return new Promise((resolve) => {
    const failed = (detail: string) => {
      probe.terminate()
      resolve([{ id: 'worker', passed: false, detail }])
    }
    const probe = spawn(request.worker, 'plugin-probe')
    const timer = setTimeout(() => {
      failed('o worker da sonda não respondeu')
    }, 30_000)
    probe.addEventListener('message', (event: MessageEvent) => {
      clearTimeout(timer)
      probe.terminate()
      try {
        resolve(JSON.parse(String(event.data)) as ProbeFinding[])
      } catch {
        resolve([{ id: 'worker', passed: false, detail: 'resposta ilegível da sonda' }])
      }
    })
    probe.addEventListener('error', (event) => {
      event.preventDefault()
      clearTimeout(timer)
      failed(`o worker da sonda falhou: ${event.message || 'ao iniciar'}`)
    })
    probe.postMessage(
      JSON.stringify({ target: request.target, channel: request.channel, names: request.names }),
    )
  })
}

async function runProbe(request: FrameIn & { kind: 'probe' }): Promise<void> {
  const [inFrame, inWorker] = await Promise.all([frameFindings(request), workerFindings(request)])
  toPage({ kind: 'probe', findings: [...inFrame, ...inWorker] })
}

function isString(value: unknown): value is string {
  return typeof value === 'string'
}

function handle(data: unknown): void {
  if (typeof data !== 'object' || data === null) return
  const message = data as { kind?: unknown; bootstrap?: unknown; code?: unknown; data?: unknown }
  switch (message.kind) {
    case 'start':
      if (!started && isString(message.bootstrap) && isString(message.code)) {
        started = true
        start(message.bootstrap, message.code)
      }
      return
    case 'send':
      if (isString(message.data)) worker?.postMessage(message.data)
      return
    case 'probe':
      if (!started) {
        started = true
        void runProbe(message as FrameIn & { kind: 'probe' })
      }
      return
  }
}

function onWindowMessage(event: MessageEvent): void {
  // The page that created this frame hands over one port, once.
  if (event.source !== page || port !== null) return
  const received = event.ports[0]
  if (received === undefined) return
  window.removeEventListener('message', onWindowMessage)
  port = received
  port.onmessage = (portEvent: MessageEvent) => {
    handle(portEvent.data)
  }
  toPage({ kind: 'ready' })
}

window.addEventListener('message', onWindowMessage)
