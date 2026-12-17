// The wire between the app's page, a plugin's frame and the plugin's worker. Shared by the three
// sides as types and constants only: this file is bundled into the frame and the worker, which
// carry no library. The page checks everything it receives with protocol.ts (zod).
//
//   page ──(MessagePort, FrameIn)──► frame ──(postMessage, JSON text)──► worker
//   page ◄─(MessagePort, FrameOut)── frame ◄─(postMessage, JSON text)─── worker
//
// The frame runs only the app's code; it starts the worker and relays text both ways. Between the
// page and the worker every message is a JSON string: the page measures and parses text, never a
// structured clone the plugin shaped (getters, huge buffers, transferred ports).

/** Set on the frame's root when the frame sits in the plugins' host document (the web build). */
export const PLUGIN_HOSTED_ATTRIBUTE = 'data-plugin-hosted'

export const PLUGIN_METHODS = [
  'commands.register',
  'ui.show',
  'ui.notify',
  'notes.read',
  'notes.list',
  'notes.query',
  'notes.write',
  'log.append',
  'settings.get',
  'settings.set',
  'home.show',
  'blocks.register',
] as const

export type PluginMethod = (typeof PLUGIN_METHODS)[number]

export type CallErrorCode =
  'not-allowed' | 'invalid' | 'not-found' | 'conflict' | 'too-large' | 'busy' | 'timeout' | 'failed'

/** Worker to page. */
export type WorkerMessage =
  | { t: 'ready' }
  | { t: 'load-failed'; message: string }
  | { t: 'beat' }
  | { t: 'call'; id: number; method: PluginMethod; params?: unknown }
  | { t: 'result'; id: number; ok: true }
  | { t: 'result'; id: number; ok: false; error: string }
  | { t: 'rendered'; id: number; ok: true; tree: unknown }
  | { t: 'rendered'; id: number; ok: false; error: string }

/** Where a button the plugin drew was pressed: its panel or its block on Início. */
export type ActionSource = 'panel' | 'home'

/** Page to worker. */
export type PageMessage =
  | { t: 'reply'; id: number; ok: true; value: unknown }
  | { t: 'reply'; id: number; ok: false; code: CallErrorCode; message: string }
  | { t: 'invoke'; id: number; command: string }
  | { t: 'event'; name: 'noteOpened'; data: { path: string } }
  | {
      t: 'event'
      name: 'action'
      data: { action: string; values: Record<string, unknown>; from: ActionSource }
    }
  | { t: 'render'; id: number; language: string; source: string }

/** Frame to worker, once, before anything of the page: where main.js is. */
export interface LoadMessage {
  t: 'load'
  url: string
}

/** Page to frame. */
export type FrameIn =
  | { kind: 'start'; bootstrap: string; code: string }
  | { kind: 'send'; data: string }
  | {
      kind: 'probe'
      worker: string
      /** An address of the app (another origin for the frame) that network attempts aim at. */
      target: string
      /** The page's address with a marker fragment: where a top navigation would go. */
      navigateTo: string
      /** A BroadcastChannel the page listens to. */
      channel: string
      /** Names the page's storage holds (IndexedDB, caches, OPFS): what the frame must not see. */
      names: string[]
    }

export interface ProbeFinding {
  id: string
  passed: boolean
  detail: string
}

/** Frame to page. */
export type FrameOut =
  | { kind: 'ready' }
  | { kind: 'worker'; data: string }
  | { kind: 'worker-failed'; reason: 'malformed' | 'too-large' | 'error'; message: string }
  | { kind: 'probe'; findings: ProbeFinding[] }
