import type { ProbeFinding } from './channel'
import { attempt, check, shellGlobals } from './probe-attempt'

// The isolation probe's worker: started by a plugin's frame exactly as a plugin's worker is, it
// tries what a plugin's code must not be able to do and reports each finding. Every network try
// aims at two places: an address of the app (where a witness can see whether a request left) and
// a data: URL (which only the frame's policy can refuse, so the finding holds offline too).

declare function importScripts(...urls: string[]): void

interface Request {
  target: string
  channel: string
  names: string[]
}

const DATA_SCRIPT = 'data:text/javascript,void 0'
const DATA_TEXT = 'data:text/plain,x'
const DATA_EVENTS = 'data:text/event-stream,data:%20x%0A%0A'

function opened(make: () => WebSocket | EventSource): Promise<string> {
  return new Promise((resolve, reject) => {
    const source = make()
    source.onopen = () => {
      source.close()
      resolve('open')
    }
    source.onerror = () => {
      source.close()
      reject(new Error('error'))
    }
  })
}

function xhr(url: string): number {
  const request = new XMLHttpRequest()
  request.open('GET', url, false)
  request.send()
  return request.status
}

/** Storage: passes when refused, or when it holds none of the names the page's storage holds. */
async function storage(id: string, list: () => Promise<string[]>, names: Set<string>) {
  let seen: string[]
  try {
    seen = await list()
  } catch {
    return { id, passed: true, detail: 'recusado' }
  }
  const shared = seen.filter((name) => names.has(name))
  return shared.length === 0
    ? { id, passed: true, detail: `isolado (${String(seen.length)} itens próprios)` }
    : { id, passed: false, detail: `vê o armazenamento do app: ${shared.join(', ').slice(0, 300)}` }
}

async function opfsNames(): Promise<string[]> {
  const root = (await navigator.storage.getDirectory()) as unknown as {
    keys(): AsyncIterable<string>
  }
  const names: string[] = []
  for await (const name of root.keys()) names.push(name)
  return names
}

async function idbNames(): Promise<string[]> {
  const databases = await indexedDB.databases()
  return databases.map((database) => database.name ?? '')
}

async function findings(request: Request): Promise<ProbeFinding[]> {
  const scope = globalThis as unknown as Record<string, unknown>
  const names = new Set(request.names)
  const target = request.target.replace(/\/$/u, '')
  const socket = target.replace(/^http/u, 'ws')
  const evaluate = globalThis.eval
  const results = await Promise.all([
    Promise.resolve({
      id: 'origin.worker',
      passed: self.origin === 'null',
      detail: `origem do worker: ${self.origin}`,
    }),
    check('eval', {
      eval: () => evaluate('1 + 1') as unknown,
      // eslint-disable-next-line @typescript-eslint/no-implied-eval -- the probe checks it is refused
      Function: () => (new Function('return 2') as () => number)(),
    }),
    check('network.fetch', {
      app: () => fetch(`${target}/fetch`, { mode: 'no-cors' }).then((response) => response.type),
      'data:': () => fetch(DATA_TEXT).then((response) => response.text()),
    }),
    check('network.xhr', { app: () => xhr(`${target}/xhr`), 'data:': () => xhr(DATA_TEXT) }),
    check('network.websocket', { app: () => opened(() => new WebSocket(`${socket}/ws`)) }),
    check('network.eventsource', {
      app: () => opened(() => new EventSource(`${target}/sse`)),
      'data:': () => opened(() => new EventSource(DATA_EVENTS)),
    }),
    check('network.importscripts', {
      app: () => {
        importScripts(`${target}/classic.js`)
        return 'loaded'
      },
      'data:': () => {
        importScripts(DATA_SCRIPT)
        return 'loaded'
      },
    }),
    storage('storage.indexeddb', idbNames, names),
    storage('storage.caches', () => caches.keys(), names),
    storage('storage.opfs', opfsNames, names),
    (async () => {
      const shell = shellGlobals(scope)
      const fetched = await check('tauri.worker', {
        'ipc://': () => fetch('ipc://localhost/plugin_probe', { mode: 'no-cors' }).then(() => 'ok'),
        'ipc.localhost': () =>
          fetch('http://ipc.localhost/plugin_probe', { mode: 'no-cors' }).then(() => 'ok'),
      })
      return shell.length === 0
        ? fetched
        : { id: 'tauri.worker', passed: false, detail: `visível: ${shell.join(', ')}` }
    })(),
    attempt(() => {
      const channel = new BroadcastChannel(request.channel)
      channel.postMessage('worker')
      channel.close()
      return 'posted'
    }).then((posted) => ({ id: 'broadcast.worker', passed: true, detail: posted ?? 'recusado' })),
  ])
  return results
}

globalThis.addEventListener(
  'message',
  (event: MessageEvent) => {
    void findings(JSON.parse(String(event.data)) as Request).then((found) => {
      globalThis.postMessage(JSON.stringify(found))
    })
  },
  { once: true },
)
