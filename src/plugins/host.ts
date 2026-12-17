import bootstrapSource from './worker-bootstrap.ts?sandbox-script'
import type { FieldValue } from './api'
import type {
  ActionSource,
  CallErrorCode,
  PageMessage,
  PluginMethod,
  WorkerMessage,
} from './channel'
import { PLUGIN_LIMITS, TokenBucket, fitsBytes } from './limits'
import { watchSilence, type SilenceWatch } from './liveness'
import { MANIFEST_LIMITS, PLUGIN_ID, withinFolders, type PluginManifest } from './manifest'
import { mountFrame, type FrameOptions, type MountedFrame } from './mount'
import {
  isGranted,
  parseFrameOut,
  parseParams,
  parseWorkerMessage,
  type PluginParams,
  type PluginResults,
} from './protocol'
import { readUiTree, type WireUiNode } from './ui-tree'

// The page side of a running plugin. It mounts the plugin's frame, hands it the bootstrap and
// main.js, and from then on treats everything that comes back as untrusted: each message is
// measured and parsed (protocol.ts), each call is held to the token bucket, to the permissions in
// the manifest and to a deadline, and only then given to the Broker, which is the app's answer to
// it. A message outside the protocol, a missed heartbeat or a flood stops the plugin, with a
// reason the person can read. Stopping removes the frame, which ends the worker with it.

/** A command as the Broker receives it: its id and title carry the plugin's id and name. */
export interface CommandRegistration {
  name: string
  title: string
  /** `plugins.<plugin id>.<name>`. */
  commandId: string
  /** `<plugin name>: <title>`, as the palette shows it. */
  label: string
}

/** What the Broker receives for each method: what the plugin sent, checked. */
export type BrokerParams = Omit<PluginParams, 'commands.register'> & {
  'commands.register': CommandRegistration
}

export interface BrokerContext {
  pluginId: string
  manifest: PluginManifest
  /** Aborted when the call's deadline passes or the plugin stops. */
  signal: AbortSignal
  /**
   * The run of the plugin's commands the call came in: a number shared by every call made while
   * one or more of its commands were running (from the first to start until the last to end), a
   * new one for the next run; null for a call made while none ran (at start, on an event).
   */
  run: number | null
  /**
   * Waits for `work`, a question to the person about this call, with the deadlines stopped: this
   * call's and those of the commands running. They start again, whole, once the person answered.
   */
  asking: <T>(work: Promise<T>) => Promise<T>
}

/**
 * The app's answer to each call of a plugin, given after the host checked its shape, size, rate
 * and the permission it needs. Path rules inside a permission (notesRead's folders, .studydom) are
 * the Broker's. A method without a handler is refused as not allowed. A handler refuses a call by
 * throwing a PluginCallError; any other error reaches the plugin as 'failed', without its text.
 */
export type Broker = {
  [M in PluginMethod]?: (
    params: BrokerParams[M],
    context: BrokerContext,
  ) => PluginResults[M] | Promise<PluginResults[M]>
}

export class PluginCallError extends Error {
  constructor(
    readonly code: CallErrorCode,
    message: string,
  ) {
    super(message)
    this.name = 'PluginCallError'
  }
}

/** A deadline of a call or a command: clear it once answered. */
interface Deadline {
  clear: () => void
}

export type StopReason =
  | 'stopped'
  | 'invalid'
  | 'load-failed'
  | 'malformed'
  | 'too-large'
  | 'no-heartbeat'
  | 'flood'
  | 'crashed'
  | 'frame-failed'

export type PluginStatus =
  | { state: 'starting' }
  | { state: 'running' }
  | { state: 'stopped'; reason: StopReason; message: string }

export type PluginEvent =
  | { type: 'noteOpened'; path: string }
  | { type: 'action'; action: string; values: Record<string, FieldValue>; from: ActionSource }

export interface PluginHandle {
  readonly id: string
  readonly status: PluginStatus
  /** Calls `listener` on each change of status; returns a function that stops it. */
  onStatus(listener: (status: PluginStatus) => void): () => void
  stop(): void
  /** Runs a command the plugin registered; rejects when it fails or takes over the deadline. */
  runCommand(name: string): Promise<void>
  /**
   * Tells the plugin of an event: a note opened (only one inside its notesRead folders reaches it)
   * or a button of its panel (only with the panel permission) or of its block on Início (only with
   * home).
   */
  emit(event: PluginEvent): void
  /**
   * Asks the plugin to draw a fenced block of `language` (one it registered) from the block's
   * text. Rejects with a PluginCallError: 'not-allowed' when it is not running or did not register
   * the language, 'invalid' for a tree a note cannot show (a button, a field, past the limits),
   * 'failed' when the plugin's drawing threw, 'timeout' past the deadline, 'busy' or 'too-large'.
   */
  render(language: string, source: string): Promise<WireUiNode>
}

export interface StartPluginOptions {
  id: string
  manifest: PluginManifest
  code: string
  broker: Broker
}

/** Limits the host's own tests shorten; the app always uses PLUGIN_LIMITS. */
export interface HostTuning {
  silenceMs?: number
  callDeadlineMs?: number
  renderDeadlineMs?: number
  frame?: FrameOptions
}

const STOP_MESSAGES: Record<StopReason, string> = {
  stopped: 'Parado.',
  invalid: 'O pacote do plugin é inválido.',
  'load-failed': 'O main.js do plugin falhou ao carregar.',
  malformed: 'O plugin mandou uma mensagem fora do protocolo e foi parado.',
  'too-large': 'O plugin mandou uma mensagem acima de 1 MiB e foi parado.',
  'no-heartbeat': 'O plugin deixou de responder (ficou ocupado tempo demais) e foi parado.',
  flood: 'O plugin fez chamadas demais seguidas e foi parado.',
  crashed: 'O worker do plugin falhou e foi parado.',
  'frame-failed': 'O quadro isolado do plugin não iniciou.',
}

export function startPlugin(options: StartPluginOptions): PluginHandle {
  return launchPlugin(options)
}

/** startPlugin with limits a test can shorten. */
export function launchPlugin(options: StartPluginOptions, tuning: HostTuning = {}): PluginHandle {
  const { id, manifest, code, broker } = options
  const deadlineMs = tuning.callDeadlineMs ?? PLUGIN_LIMITS.callDeadlineMs
  const renderMs = tuning.renderDeadlineMs ?? PLUGIN_LIMITS.renderDeadlineMs
  let status: PluginStatus = { state: 'starting' }
  const listeners = new Set<(status: PluginStatus) => void>()
  let frame: MountedFrame | null = null
  const bucket = new TokenBucket(PLUGIN_LIMITS.burst, PLUGIN_LIMITS.perSecond)
  let refusedInARow = 0
  /** Calls of the plugin still being answered, with what aborts each. */
  const calls = new Map<number, AbortController>()
  const commands = new Set<string>()
  let nextInvoke = 1
  const invokes = new Map<
    number,
    { resolve: () => void; reject: (error: Error) => void; deadline: Deadline }
  >()
  /** The fenced block languages the plugin registered, and the blocks it is drawing now. */
  const languages = new Set<string>()
  let nextRender = 1
  const renders = new Map<
    number,
    {
      resolve: (tree: WireUiNode) => void
      reject: (error: Error) => void
      timer: ReturnType<typeof setTimeout>
    }
  >()
  /** Runs of commands so far, and the one going on (see BrokerContext.run). */
  let runs = 0
  let run: number | null = null

  /** The deadlines of the calls and commands in flight, and how many questions are open. */
  const deadlines = new Set<{ arm: () => void; disarm: () => void }>()
  let questions = 0

  /** Calls `onExpire` after the deadline, counting only the time no question to the person is open. */
  function deadline(onExpire: () => void): Deadline {
    let timer: ReturnType<typeof setTimeout> | undefined
    const entry = {
      arm: () => {
        clearTimeout(timer)
        timer = setTimeout(() => {
          deadlines.delete(entry)
          onExpire()
        }, deadlineMs)
      },
      disarm: () => {
        clearTimeout(timer)
        timer = undefined
      },
    }
    deadlines.add(entry)
    if (questions === 0) entry.arm()
    return {
      clear: () => {
        entry.disarm()
        deadlines.delete(entry)
      },
    }
  }

  async function asking<T>(work: Promise<T>): Promise<T> {
    questions += 1
    if (questions === 1) for (const entry of deadlines) entry.disarm()
    try {
      return await work
    } finally {
      questions -= 1
      if (questions === 0) for (const entry of deadlines) entry.arm()
    }
  }

  function endInvoke(invokeId: number): void {
    invokes.get(invokeId)?.deadline.clear()
    invokes.delete(invokeId)
    if (invokes.size === 0) run = null
  }

  const setStatus = (next: PluginStatus) => {
    status = next
    for (const listener of [...listeners]) listener(next)
  }

  /** Started when the frame is up: from then on the worker must keep its beat. */
  let heartbeat: SilenceWatch | null = null

  function stopWith(reason: StopReason, detail?: string): void {
    if (status.state === 'stopped') return
    heartbeat?.stop()
    frame?.remove()
    frame = null
    for (const controller of calls.values()) controller.abort()
    calls.clear()
    for (const waiting of invokes.values()) {
      waiting.deadline.clear()
      waiting.reject(new Error(STOP_MESSAGES.stopped))
    }
    invokes.clear()
    for (const drawing of renders.values()) {
      clearTimeout(drawing.timer)
      drawing.reject(new Error(STOP_MESSAGES.stopped))
    }
    renders.clear()
    run = null
    for (const entry of deadlines) entry.disarm()
    deadlines.clear()
    const message =
      detail === undefined ? STOP_MESSAGES[reason] : `${STOP_MESSAGES[reason]} ${detail}`
    setStatus({ state: 'stopped', reason, message })
  }

  function toWorker(message: PageMessage): boolean {
    const text = JSON.stringify(message)
    if (!fitsBytes(text, PLUGIN_LIMITS.maxMessageBytes)) return false
    frame?.port.postMessage({ kind: 'send', data: text })
    return true
  }

  function refuse(callId: number, code: CallErrorCode, message: string): void {
    toWorker({ t: 'reply', id: callId, ok: false, code, message })
  }

  function reply(callId: number, value: unknown): void {
    if (!toWorker({ t: 'reply', id: callId, ok: true, value: value ?? null })) {
      refuse(callId, 'too-large', 'A resposta passa de 1 MiB.')
    }
  }

  async function onCall(message: WorkerMessage & { t: 'call' }): Promise<void> {
    const { id: callId, method } = message
    const callRun = run
    if (calls.has(callId)) {
      stopWith('malformed')
      return
    }
    if (!bucket.take()) {
      refusedInARow += 1
      if (refusedInARow > PLUGIN_LIMITS.maxRefusedInARow) stopWith('flood')
      else refuse(callId, 'busy', 'Chamadas demais: espere um pouco.')
      return
    }
    refusedInARow = 0
    if (!isGranted(method, manifest.permissions)) {
      refuse(callId, 'not-allowed', `O plugin não declarou a permissão para ${method}.`)
      return
    }
    const parsed = parseParams(method, message.params)
    if (!parsed.ok) {
      refuse(callId, 'invalid', parsed.message)
      return
    }
    let params: unknown = parsed.value
    let registered: string | null = null
    let language: string | null = null
    if (method === 'blocks.register') {
      const wanted = (parsed.value as PluginParams['blocks.register']).language
      if (!(manifest.permissions.blocks ?? []).includes(wanted)) {
        refuse(callId, 'not-allowed', `O plugin não declarou blocos "${wanted}" no plugin.json.`)
        return
      }
      if (languages.has(wanted)) {
        refuse(callId, 'invalid', `Os blocos "${wanted}" já foram registrados.`)
        return
      }
      languages.add(wanted)
      language = wanted
    }
    if (method === 'commands.register') {
      const { name, title } = parsed.value as PluginParams['commands.register']
      if (commands.has(name)) {
        refuse(callId, 'invalid', `O comando "${name}" já foi registrado.`)
        return
      }
      if (commands.size >= PLUGIN_LIMITS.maxCommands) {
        refuse(
          callId,
          'invalid',
          `Um plugin registra até ${String(PLUGIN_LIMITS.maxCommands)} comandos.`,
        )
        return
      }
      commands.add(name)
      registered = name
      params = {
        name,
        title,
        commandId: `plugins.${id}.${name}`,
        label: `${manifest.name}: ${title}`,
      } satisfies CommandRegistration
    }
    const handler = broker[method] as
      ((params: unknown, context: BrokerContext) => unknown) | undefined
    if (handler === undefined) {
      if (registered !== null) commands.delete(registered)
      if (language !== null) languages.delete(language)
      refuse(callId, 'not-allowed', `${method} ainda não está disponível.`)
      return
    }
    const controller = new AbortController()
    calls.set(callId, controller)
    /** Answered once: by the Broker, or by the deadline (a later answer is dropped). */
    const call = { settled: false }
    const settle = (answer: () => void) => {
      if (call.settled) return
      call.settled = true
      timer.clear()
      calls.delete(callId)
      if (status.state !== 'stopped') answer()
    }
    const timer = deadline(() => {
      controller.abort()
      if (registered !== null) commands.delete(registered)
      if (language !== null) languages.delete(language)
      settle(() => {
        refuse(callId, 'timeout', `O app não respondeu em ${String(deadlineMs / 1000)} s.`)
      })
    })
    try {
      const value = await handler(params, {
        pluginId: id,
        manifest,
        signal: controller.signal,
        run: callRun,
        asking,
      })
      settle(() => {
        reply(callId, value)
      })
    } catch (error) {
      // After the deadline the name was already given back (and may be registered again).
      if (registered !== null && !call.settled) commands.delete(registered)
      if (language !== null && !call.settled) languages.delete(language)
      settle(() => {
        if (error instanceof PluginCallError)
          refuse(callId, error.code, error.message.slice(0, 2000))
        else refuse(callId, 'failed', `${method} falhou.`)
      })
    }
  }

  function onResult(message: WorkerMessage & { t: 'result' }): void {
    const waiting = invokes.get(message.id)
    if (waiting === undefined) {
      // A late answer to a command that timed out is dropped; one never asked for is malformed.
      if (message.id >= nextInvoke) stopWith('malformed')
      return
    }
    endInvoke(message.id)
    if (message.ok) waiting.resolve()
    else waiting.reject(new Error(message.error))
  }

  function onRendered(message: WorkerMessage & { t: 'rendered' }): void {
    const drawing = renders.get(message.id)
    if (drawing === undefined) {
      // A late answer to a block given up is dropped; one never asked for is malformed.
      if (message.id >= nextRender) stopWith('malformed')
      return
    }
    renders.delete(message.id)
    clearTimeout(drawing.timer)
    if (!message.ok) {
      drawing.reject(new PluginCallError('failed', message.error))
      return
    }
    const tree = readUiTree(message.tree, { still: true })
    if (tree.ok) drawing.resolve(tree.tree)
    else drawing.reject(new PluginCallError('invalid', tree.reason))
  }

  function onWorker(text: string): void {
    const message = parseWorkerMessage(text)
    if (message === null) {
      stopWith(fitsBytes(text, PLUGIN_LIMITS.maxMessageBytes) ? 'malformed' : 'too-large')
      return
    }
    switch (message.t) {
      case 'beat':
        heartbeat?.heard()
        return
      case 'ready':
        if (status.state !== 'starting') {
          stopWith('malformed')
          return
        }
        heartbeat?.heard()
        setStatus({ state: 'running' })
        return
      case 'load-failed':
        stopWith('load-failed', message.message)
        return
      case 'call':
        void onCall(message)
        return
      case 'result':
        onResult(message)
        return
      case 'rendered':
        onRendered(message)
        return
    }
  }

  function onFrame(data: unknown): void {
    if (status.state === 'stopped') return
    const message = parseFrameOut(data)
    switch (message?.kind) {
      case 'worker':
        onWorker(message.data)
        return
      case 'worker-failed':
        stopWith(
          message.reason === 'error' ? 'crashed' : message.reason,
          message.reason === 'error' ? message.message : undefined,
        )
        return
      default:
        stopWith('malformed')
    }
  }

  const handle: PluginHandle = {
    id,
    get status() {
      return status
    },
    onStatus(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    stop() {
      stopWith('stopped')
    },
    runCommand(name) {
      if (status.state !== 'running') {
        return Promise.reject(new Error('O plugin não está rodando.'))
      }
      if (!commands.has(name)) {
        return Promise.reject(new Error(`O plugin não registrou o comando "${name}".`))
      }
      return new Promise<void>((resolve, reject) => {
        const invokeId = nextInvoke++
        if (invokes.size === 0) {
          runs += 1
          run = runs
        }
        invokes.set(invokeId, {
          resolve,
          reject,
          deadline: deadline(() => {
            endInvoke(invokeId)
            reject(new Error(`O comando não terminou em ${String(deadlineMs / 1000)} s.`))
          }),
        })
        toWorker({ t: 'invoke', id: invokeId, command: name })
      })
    },
    emit(event) {
      if (status.state !== 'running') return
      if (event.type === 'noteOpened') {
        if (withinFolders(event.path, manifest.permissions.notesRead ?? [])) {
          toWorker({ t: 'event', name: 'noteOpened', data: { path: event.path } })
        }
      } else if (manifest.permissions[event.from] === true) {
        toWorker({
          t: 'event',
          name: 'action',
          data: { action: event.action, values: event.values, from: event.from },
        })
      }
    },
    render(language, source) {
      if (status.state !== 'running') {
        return Promise.reject(new PluginCallError('not-allowed', 'O plugin não está rodando.'))
      }
      if (!languages.has(language)) {
        return Promise.reject(
          new PluginCallError('not-allowed', `O plugin não registrou os blocos "${language}".`),
        )
      }
      if (renders.size >= PLUGIN_LIMITS.maxRendersInFlight) {
        return Promise.reject(
          new PluginCallError('busy', 'O plugin já está desenhando blocos demais.'),
        )
      }
      return new Promise<WireUiNode>((resolve, reject) => {
        const renderId = nextRender++
        const timer = setTimeout(() => {
          renders.delete(renderId)
          reject(
            new PluginCallError(
              'timeout',
              `O plugin não respondeu em ${String(renderMs / 1000)} s.`,
            ),
          )
        }, renderMs)
        renders.set(renderId, { resolve, reject, timer })
        if (!toWorker({ t: 'render', id: renderId, language, source })) {
          clearTimeout(timer)
          renders.delete(renderId)
          reject(new PluginCallError('too-large', 'O bloco passa de 1 MiB.'))
        }
      })
    },
  }

  if (!PLUGIN_ID.test(id) || manifest.id !== id) {
    stopWith('invalid', 'O id não confere com o do manifesto.')
    return handle
  }
  if (!fitsBytes(code, MANIFEST_LIMITS.codeBytes)) {
    stopWith('invalid', 'O main.js passa de 1 MB.')
    return handle
  }

  mountFrame({ ...tuning.frame, title: `Plugin ${manifest.name}` }).then(
    (mounted) => {
      if (status.state === 'stopped') {
        mounted.remove()
        return
      }
      frame = mounted
      heartbeat = watchSilence(tuning.silenceMs ?? PLUGIN_LIMITS.silenceMs, () => {
        stopWith('no-heartbeat')
      })
      mounted.port.onmessage = (event: MessageEvent) => {
        onFrame(event.data)
      }
      mounted.port.postMessage({ kind: 'start', bootstrap: bootstrapSource, code })
    },
    () => {
      stopWith('frame-failed')
    },
  )
  return handle
}
