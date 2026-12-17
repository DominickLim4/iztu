import type {
  BlockDrawer,
  Command,
  Iztu,
  IztuErrorCode,
  IztuEvents,
  JsonValue,
  UiNode,
} from './api'
import type { LoadMessage, PageMessage, PluginMethod, WorkerMessage } from './channel'
import { PLUGIN_LIMITS, fitsBytes } from './limits'

// The start of a plugin's worker: the app's code, run before the plugin's main.js. It defines the
// global `iztu` (api.d.ts), whose every function only sends a message; what the plugin may do is
// decided on the app's page, which checks each message. Nothing here is a security boundary: a
// plugin that replaces or bypasses this code only talks to the same checks with more effort.
// References are taken before the plugin runs, so a plugin that replaces globals does not change
// how messages are sent. The worker says it is alive at a steady beat; a plugin that blocks its
// thread for too long misses beats and is stopped by the page.

declare function importScripts(...urls: string[]): void

const post = globalThis.postMessage.bind(globalThis) as (message: string) => void
const stringify = JSON.stringify
const parse = JSON.parse as (text: string) => unknown
const every = globalThis.setInterval.bind(globalThis)

function send(message: WorkerMessage): void {
  post(stringify(message))
}

class IztuError extends Error {
  override readonly name = 'IztuError'
  constructor(
    readonly code: IztuErrorCode,
    message: string,
  ) {
    super(message)
  }
}

function describe(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`.slice(0, 2000)
  return String(error).slice(0, 2000)
}

const pending = new Map<
  number,
  { resolve: (value: unknown) => void; reject: (error: Error) => void }
>()
let nextId = 1

function call(method: PluginMethod, params: Record<string, unknown>): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const id = nextId++
    let text: string
    try {
      text = stringify({ t: 'call', id, method, params } satisfies WorkerMessage)
    } catch (error) {
      reject(new IztuError('invalid', `Os argumentos não viram JSON: ${describe(error)}`))
      return
    }
    if (!fitsBytes(text, PLUGIN_LIMITS.maxMessageBytes)) {
      reject(new IztuError('too-large', 'A chamada passa de 1 MiB.'))
      return
    }
    pending.set(id, { resolve, reject })
    post(text)
  })
}

const commands = new Map<string, Command['run']>()
const drawers = new Map<string, BlockDrawer>()
const listeners: { [E in keyof IztuEvents]: Set<(data: IztuEvents[E]) => void> } = {
  noteOpened: new Set(),
  action: new Set(),
}

function base64(bytes: Uint8Array): string {
  let text = ''
  for (let start = 0; start < bytes.length; start += 0x8000) {
    text += String.fromCharCode(...bytes.subarray(start, start + 0x8000))
  }
  return btoa(text)
}

/** The tree as it is sent: image bytes as base64. A copy; the plugin's own tree is not touched. */
function wireTree(node: unknown, depth: number): unknown {
  if (depth > PLUGIN_LIMITS.maxTreeDepth + 1 || typeof node !== 'object' || node === null) {
    return node
  }
  if (node instanceof Uint8Array) return base64(node)
  if (node instanceof ArrayBuffer) return base64(new Uint8Array(node))
  if (Array.isArray(node)) return node.map((child) => wireTree(child, depth))
  const copy: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(node)) copy[key] = wireTree(value, depth + 1)
  return copy
}

const api: Iztu = {
  apiVersion: 1,
  commands: {
    async register(command: Command) {
      if (typeof command.run !== 'function') {
        throw new IztuError('invalid', 'O comando precisa de uma função "run".')
      }
      const { name, title } = command
      const run = () => command.run()
      commands.set(name, run)
      try {
        await call('commands.register', { name, title })
      } catch (error) {
        if (commands.get(name) === run) commands.delete(name)
        throw error
      }
    },
  },
  ui: {
    async show(tree: UiNode) {
      await call('ui.show', { tree: wireTree(tree, 1) })
    },
    async notify(text: string) {
      await call('ui.notify', { text })
    },
  },
  notes: {
    read: (path) => call('notes.read', { path }) as ReturnType<Iztu['notes']['read']>,
    list: (folder) => call('notes.list', { folder }) as ReturnType<Iztu['notes']['list']>,
    query: (query) => call('notes.query', { ...query }) as ReturnType<Iztu['notes']['query']>,
    write: (path, text, options) =>
      call('notes.write', {
        path,
        text,
        ...(options?.revision === undefined ? {} : { revision: options.revision }),
      }) as ReturnType<Iztu['notes']['write']>,
  },
  log: {
    async append(kind: string, data?: JsonValue) {
      await call('log.append', data === undefined ? { kind } : { kind, data })
    },
  },
  home: {
    async show(tree: UiNode) {
      await call('home.show', { tree: wireTree(tree, 1) })
    },
  },
  blocks: {
    async render(language: string, draw: BlockDrawer) {
      if (typeof draw !== 'function') {
        throw new IztuError('invalid', 'O bloco precisa de uma função que o desenhe.')
      }
      const own = (source: string) => draw(source)
      drawers.set(language, own)
      try {
        await call('blocks.register', { language })
      } catch (error) {
        if (drawers.get(language) === own) drawers.delete(language)
        throw error
      }
    },
  },
  settings: {
    get: () => call('settings.get', {}) as Promise<JsonValue>,
    async set(value: JsonValue) {
      await call('settings.set', { value })
    },
  },
  on(event, listener) {
    const set = listeners[event] as Set<typeof listener> | undefined
    if (set === undefined || typeof listener !== 'function') {
      throw new IztuError('invalid', `Evento desconhecido: ${event}.`)
    }
    set.add(listener)
    return () => {
      set.delete(listener)
    }
  },
}

function freeze<T extends object>(value: T): T {
  for (const inner of Object.values(value)) {
    if (typeof inner === 'object' && inner !== null) freeze(inner as object)
  }
  return Object.freeze(value)
}

Object.defineProperty(globalThis, 'iztu', {
  value: freeze(api),
  writable: false,
  configurable: false,
  enumerable: true,
})

function invoke(id: number, name: string): void {
  const run = commands.get(name)
  if (run === undefined) {
    send({ t: 'result', id, ok: false, error: `Comando desconhecido: ${name}.` })
    return
  }
  Promise.resolve()
    .then(run)
    .then(
      () => {
        send({ t: 'result', id, ok: true })
      },
      (error: unknown) => {
        send({ t: 'result', id, ok: false, error: describe(error) })
      },
    )
}

/** Draws a fenced block for the page: its tree, or why not. */
function render(id: number, language: string, source: string): void {
  const draw = drawers.get(language)
  const fail = (error: unknown) => {
    send({ t: 'rendered', id, ok: false, error: describe(error) })
  }
  if (draw === undefined) {
    fail(`Blocos desconhecidos: ${language}.`)
    return
  }
  Promise.resolve(source)
    .then(draw)
    .then((tree) => {
      let text: string
      try {
        text = stringify({ t: 'rendered', id, ok: true, tree: wireTree(tree, 1) })
      } catch (error) {
        fail(error)
        return
      }
      if (fitsBytes(text, PLUGIN_LIMITS.maxMessageBytes)) post(text)
      else fail('O bloco desenhado passa de 1 MiB.')
    }, fail)
}

function emit(name: keyof IztuEvents, data: unknown): void {
  for (const listener of listeners[name] as Set<(value: unknown) => void>) {
    try {
      listener(data)
    } catch {
      // A listener's error is the plugin's own; the others still hear the event.
    }
  }
}

function handle(message: PageMessage): void {
  switch (message.t) {
    case 'reply': {
      const waiting = pending.get(message.id)
      pending.delete(message.id)
      if (message.ok) waiting?.resolve(message.value)
      else waiting?.reject(new IztuError(message.code, message.message))
      return
    }
    case 'invoke':
      invoke(message.id, message.command)
      return
    case 'event':
      if (message.name === 'noteOpened') emit('noteOpened', message.data)
      else emit('action', message.data)
      return
    case 'render':
      render(message.id, message.language, message.source)
      return
  }
}

function load(url: string): void {
  try {
    importScripts(url)
  } catch (error) {
    send({ t: 'load-failed', message: describe(error) })
    return
  }
  send({ t: 'ready' })
}

let loaded = false
globalThis.addEventListener('message', (event: MessageEvent) => {
  if (typeof event.data !== 'string') return
  let message: unknown
  try {
    message = parse(event.data)
  } catch {
    return
  }
  if (typeof message !== 'object' || message === null) return
  if (!loaded) {
    const first = message as Partial<LoadMessage>
    if (first.t === 'load' && typeof first.url === 'string') {
      loaded = true
      load(first.url)
    }
    return
  }
  handle(message as PageMessage)
})

// Errors the plugin leaves behind (a throw in a timer, an unhandled rejection) are its own: they
// do not reach the frame, where they would read as the worker failing.
globalThis.addEventListener('error', (event) => {
  event.preventDefault()
})
globalThis.addEventListener('unhandledrejection', (event) => {
  event.preventDefault()
})

every(() => {
  send({ t: 'beat' })
}, PLUGIN_LIMITS.heartbeatMs)
