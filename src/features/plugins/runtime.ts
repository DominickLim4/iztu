import {
  runIsolationProbe,
  startPlugin,
  type Broker,
  type BrokerContext,
  type CommandRegistration,
  type PluginEvent,
  type PluginMethod,
  type PluginHandle,
  type PluginStatus,
  type ProbeResult,
  type StartPluginOptions,
  type WireUiNode,
} from '@/plugins'
import { getModules, go, registerModuleCommands, type Command } from '@/kernel'
import type { LocalStore, VaultFS, VaultPath } from '@/platform/types'
import type { Session } from '@/session'
import type { VaultIndex } from '@/vault'
import { onPluginsOffThisPage, pluginNames, pluginsOffThisPage } from './boot'
import { createReadBroker } from './broker'
import type { WriteBrokerDeps } from './write'
import {
  consentState,
  grantConsent,
  readConsents,
  revokeConsent,
  type Consent,
  type Consents,
} from './consent'
import { DEVICE_OFF_KEY, PLUGINS_DIR, PLUGINS_ID } from './ids'
import {
  installPackage,
  listPackages,
  removePackage,
  SETTINGS_FILE,
  type InstallResult,
  type PickedPackage,
  type PluginPackage,
} from './packages'
import { readProbeRecord, runSelfTest, type ProbeRecord } from './self-test'
import { pluginStrings as text } from './strings'

export { PluginsWatcher } from './watcher'

/**
 * The mount that shows `path` in the open vault of `session` (content of a class), or null: what
 * the runtime's `mountAt` asks. Loaded here, with the runtime, never in the first load.
 */
export async function mountAtIn(
  session: Pick<Session, 'mounts' | 'vaultFs'>,
  path: VaultPath,
): Promise<object | null> {
  const code = await import('./write')
  return code.mountAtIn(session, path)
}

/** The methods that write (./write), whose code loads with the first of them a plugin calls. */
const WRITE_METHODS = ['notes.write', 'log.append', 'settings.get', 'settings.set'] as const

/** A Broker for `methods` whose handlers come from `load`, called once, at the first call. */
function lazyBroker(load: () => Promise<Broker>, methods: readonly PluginMethod[]): Broker {
  let loading: Promise<Broker> | null = null
  const broker: Record<string, (params: unknown, context: BrokerContext) => Promise<unknown>> = {}
  for (const method of methods) {
    broker[method] = async (params, context) => {
      loading ??= load().catch((error: unknown) => {
        loading = null
        throw error
      })
      const handler = (await loading)[method] as
        ((params: unknown, context: BrokerContext) => unknown) | undefined
      if (handler === undefined) throw new Error(`no handler for ${method}`)
      return handler(params, context)
    }
  }
  return broker
}

// The plugins of the open vault on this page: what the vault holds, what the person turned on here,
// and the ones running. One per open vault, made when the app is idle with a plugin on (the
// provider's boot) or when a screen of the module shows. Nothing runs until booted or until the
// person turns one on; then a plugin runs only while all of these hold: its package is valid, the
// person's consent is for the code it has now, plugins are not off on this device nor on this page,
// and the isolation self-test passed on this device in this version of the app (run once first).

export type PluginState =
  /** The package breaks a rule: `reason`. */
  | 'invalid'
  /** Not turned on here. */
  | 'off'
  /** Turned on for other code: the person must look at it again. */
  | 'changed'
  /** On, but plugins are off on this device or page, or the self-test failed: `reason`. */
  | 'held'
  /** On, waiting for the self-test or for the page to be idle. */
  | 'waiting'
  | 'starting'
  | 'running'
  /** It stopped by itself or was stopped by the host: `reason`. */
  | 'stopped'

export interface PluginView {
  id: string
  /** Its name, or its id when the package cannot be read. */
  name: string
  pkg: PluginPackage
  consent: Consent | undefined
  state: PluginState
  reason: string | null
}

export interface RuntimeSnapshot {
  /** Until the vault's plugins were first read. */
  loading: boolean
  /** Why they could not be read, when they could not. */
  error: string | null
  plugins: readonly PluginView[]
  deviceOff: boolean
  pageOff: boolean
  /** The last self-test on this device; null when it never ran. */
  probe: ProbeRecord | null
  probing: boolean
}

export interface RuntimeDeps {
  vaultId: string
  /** The open vault's own files (never the view with mounts); null when no vault is open. */
  fs: () => VaultFS | null
  index: () => VaultIndex | null
  local: LocalStore
  announce: (message: string, tone: 'positive' | 'negative') => void
  /**
   * The mount that shows `path` (content of a class, read-only), which no plugin writes; null for
   * the vault's own paths. Without it nothing is taken as mounted.
   */
  mountAt?: (path: VaultPath) => Promise<object | null>
  /** Saves what an editor holds unsaved for `path`, before a plugin writes it. */
  flushPending?: (path: VaultPath) => Promise<boolean>
  /** This device's id in the event log, for a plugin's events. */
  device?: () => Promise<string>
  /** Tests only: another host, self-test or palette. */
  start?: (options: StartPluginOptions) => PluginHandle
  probe?: () => Promise<ProbeResult>
  register?: (commands: Command[]) => () => void
  version?: string
}

interface Running {
  handle: PluginHandle
  hash: string
  name: string
  commands: Map<string, () => void>
  panelCommand: (() => void) | null
  stopStatus: () => void
}

/** What the person is asked when a plugin wants to change more notes than its cap (write-budget). */
export interface WriteQuestionView {
  /** Changes with each question. */
  key: number
  pluginId: string
  /** The plugin's name. */
  plugin: string
  /** Notes the run already created or changed. */
  written: number
  /** The note it wants next. */
  next: VaultPath
  /** In a run of its commands; false: on its own, in the last hour. */
  command: boolean
  /** How many more notes "Sim" allows. */
  more: number
}

export interface PluginRuntime {
  getSnapshot: () => RuntimeSnapshot
  subscribe: (listener: () => void) => () => void
  /** The panel the plugin drew last; null when none. */
  panel: (id: string) => WireUiNode | null
  subscribePanels: (listener: () => void) => () => void
  /** Starts the plugins that are on (the provider's boot, once the app is idle). */
  boot: () => void
  refresh: () => Promise<void>
  /** Gives consent to the plugin's code as it is now, and starts it. */
  enable: (id: string) => Promise<void>
  disable: (id: string) => Promise<void>
  /** Starts again a plugin that stopped. */
  restart: (id: string) => void
  setDeviceOff: (off: boolean) => Promise<void>
  install: (picked: PickedPackage) => Promise<InstallResult>
  remove: (id: string) => Promise<void>
  runProbe: () => Promise<ProbeRecord>
  noteOpened: (path: VaultPath | null) => void
  action: (id: string, action: string, values: Record<string, string | number | boolean>) => void
  /** The question to the person now (the first of those waiting); null when none. */
  question: () => WriteQuestionView | null
  subscribeQuestions: (listener: () => void) => () => void
  /** The person's answer to the question shown now. */
  answer: (yes: boolean) => void
  dispose: () => void
}

function defaultRegister(commands: Command[]): () => void {
  const definition = getModules().byId(PLUGINS_ID)
  if (definition === undefined) return () => undefined
  return registerModuleCommands(definition, commands)
}

function stateOf(
  pkg: PluginPackage,
  consents: Consents,
  held: string | null,
  running: Running | undefined,
  stopped: Map<string, string>,
): { state: PluginState; reason: string | null } {
  if (!pkg.ok) return { state: 'invalid', reason: pkg.reason }
  const consent = consentState(consents[pkg.id], pkg.hash)
  if (consent === 'none') return { state: 'off', reason: null }
  if (consent === 'changed') return { state: 'changed', reason: text.states.changedReason }
  if (running?.hash === pkg.hash) {
    const status = running.handle.status
    if (status.state === 'running') return { state: 'running', reason: null }
    if (status.state === 'starting') return { state: 'starting', reason: null }
    return { state: 'stopped', reason: status.message }
  }
  const stop = stopped.get(pkg.id)
  if (stop !== undefined) return { state: 'stopped', reason: stop }
  if (held !== null) return { state: 'held', reason: held }
  return { state: 'waiting', reason: null }
}

export function createPluginRuntime(deps: RuntimeDeps): PluginRuntime {
  const start = deps.start ?? startPlugin
  const probe = deps.probe ?? runIsolationProbe
  const register = deps.register ?? defaultRegister
  const version = deps.version ?? __APP_VERSION__

  let packages: PluginPackage[] = []
  let consents: Consents = {}
  let deviceOff = false
  let probeRecord: ProbeRecord | null = null
  let probing: Promise<ProbeRecord> | null = null
  let loading = true
  let error: string | null = null
  let active = false
  let disposed = false
  const running = new Map<string, Running>()
  /** Plugins that stopped by themselves, with why, until they are turned off or started again. */
  const stopped = new Map<string, string>()
  const panels = new Map<string, WireUiNode>()
  let currentNote: VaultPath | null = null
  /** Questions to the person, first come first shown. */
  let questions: { view: WriteQuestionView; resolve: (yes: boolean) => void }[] = []
  let questionKey = 0
  const questionListeners = new Set<() => void>()

  const listeners = new Set<() => void>()
  const panelListeners = new Set<() => void>()
  let snapshot: RuntimeSnapshot = {
    loading: true,
    error: null,
    plugins: [],
    deviceOff: false,
    pageOff: pluginsOffThisPage(),
    probe: null,
    probing: false,
  }

  /** Why plugins that are on do not run now, or null when they may. */
  function heldReason(): string | null {
    if (pluginsOffThisPage()) return text.states.pageOff
    if (deviceOff) return text.states.deviceOff
    if (probeRecord !== null && probeRecord.version === version && !probeRecord.passed) {
      return text.states.probeFailed(probeRecord.failed[0]?.label ?? '')
    }
    return null
  }

  function publish(): void {
    const held = heldReason()
    snapshot = {
      loading,
      error,
      plugins: packages.map((pkg) => {
        const { state, reason } = stateOf(pkg, consents, held, running.get(pkg.id), stopped)
        return {
          id: pkg.id,
          name: pkg.ok ? pkg.manifest.name : pkg.id,
          pkg,
          consent: consents[pkg.id],
          state,
          reason,
        }
      }),
      deviceOff,
      pageOff: pluginsOffThisPage(),
      probe: probeRecord,
      probing: probing !== null,
    }
    for (const pkg of packages) if (pkg.ok) pluginNames.set(pkg.id, pkg.manifest.name)
    for (const listener of [...listeners]) listener()
  }

  function publishPanels(): void {
    for (const listener of [...panelListeners]) listener()
  }

  function publishQuestions(): void {
    for (const listener of [...questionListeners]) listener()
  }

  /** Takes away the questions of `id` (stopped), or all of them, answered with "Não". */
  function dropQuestions(id?: string): void {
    const dropped = questions.filter(
      (question) => id === undefined || question.view.pluginId === id,
    )
    if (dropped.length === 0) return
    questions = questions.filter((question) => !dropped.includes(question))
    for (const question of dropped) question.resolve(false)
    publishQuestions()
  }

  function stopRunning(id: string): void {
    const entry = running.get(id)
    if (entry === undefined) return
    running.delete(id)
    entry.stopStatus()
    entry.handle.stop()
    for (const unregister of entry.commands.values()) unregister()
    entry.panelCommand?.()
    if (panels.delete(id)) publishPanels()
    dropQuestions(id)
  }

  function launch(pkg: Extract<PluginPackage, { ok: true }>): void {
    const fs = deps.fs()
    if (fs === null) return
    const { manifest } = pkg
    const id = pkg.id
    stopped.delete(id)
    const entry: Running = {
      handle: undefined as unknown as PluginHandle,
      hash: pkg.hash,
      name: manifest.name,
      commands: new Map(),
      panelCommand: null,
      stopStatus: () => undefined,
    }
    const onCommand = (command: CommandRegistration) => {
      if (running.get(id) !== entry) return
      entry.commands.set(
        command.name,
        register([
          {
            id: command.commandId,
            title: command.label,
            keywords: [manifest.name, 'plugin'],
            run: () => {
              runCommand(entry, command.name)
            },
          },
        ]),
      )
    }
    const writeDeps: WriteBrokerDeps = {
      fs,
      mountAt: deps.mountAt ?? (() => Promise.resolve(null)),
      flushPending: deps.flushPending ?? (() => Promise.resolve(true)),
      device: deps.device ?? (() => Promise.reject(new Error('no device id'))),
      ask: (question, signal) =>
        new Promise<boolean>((resolve) => {
          if (running.get(id) !== entry || signal.aborted) {
            resolve(false)
            return
          }
          questionKey += 1
          const asked = { view: { ...question, key: questionKey, pluginId: id }, resolve }
          questions = [...questions, asked]
          signal.addEventListener(
            'abort',
            () => {
              if (!questions.includes(asked)) return
              questions = questions.filter((each) => each !== asked)
              resolve(false)
              publishQuestions()
            },
            { once: true },
          )
          publishQuestions()
        }),
    }
    const broker: Broker = {
      ...createReadBroker({
        fs,
        index: deps.index,
        onCommand,
        onShow: (tree) => {
          if (running.get(id) !== entry) return
          panels.set(id, tree)
          publishPanels()
        },
        onNotify: (message) => {
          if (running.get(id) !== entry) return
          deps.announce(text.notice(manifest.name, message), 'positive')
        },
      }),
      ...lazyBroker(
        () => import('./write').then((code) => code.createWriteBroker(writeDeps)),
        WRITE_METHODS,
      ),
    }
    entry.handle = start({ id, manifest, code: pkg.code, broker })
    running.set(id, entry)
    if (manifest.permissions.panel === true) {
      entry.panelCommand = register([
        {
          id: `plugins.${id}:painel`,
          title: text.openPanel(manifest.name),
          keywords: [manifest.name, 'plugin', 'painel'],
          run: () => {
            openPanel(id)
          },
        },
      ])
    }
    const onStatus = (status: PluginStatus) => {
      if (running.get(id) !== entry) return
      if (status.state === 'running') {
        if (currentNote !== null) entry.handle.emit({ type: 'noteOpened', path: currentNote })
      } else if (status.state === 'stopped') {
        running.delete(id)
        stopped.set(id, status.message)
        for (const unregister of entry.commands.values()) unregister()
        entry.commands.clear()
        entry.panelCommand?.()
        entry.panelCommand = null
        if (panels.delete(id)) publishPanels()
        dropQuestions(id)
        deps.announce(text.stoppedNotice(manifest.name), 'negative')
      }
      publish()
    }
    entry.stopStatus = entry.handle.onStatus(onStatus)
    // A host that stops at once (an invalid package) reports before the listener is there.
    if (entry.handle.status.state !== 'starting') onStatus(entry.handle.status)
  }

  function runCommand(entry: Running, name: string): void {
    entry.handle.runCommand(name).catch((failure: unknown) => {
      deps.announce(
        text.commandFailed(entry.name, failure instanceof Error ? failure.message : ''),
        'negative',
      )
    })
  }

  function openPanel(id: string): void {
    go({ name: 'module', module: PLUGINS_ID, path: [id] })
  }

  /** Starts what should run and stops what should not, after any change. */
  function reconcile(): void {
    if (disposed) return
    const held = heldReason()
    const wanted = new Map<string, Extract<PluginPackage, { ok: true }>>()
    for (const pkg of packages) {
      if (!pkg.ok || consentState(consents[pkg.id], pkg.hash) !== 'given') continue
      wanted.set(pkg.id, pkg)
    }
    for (const [id, entry] of running) {
      const pkg = wanted.get(id)
      if (held !== null || pkg?.hash !== entry.hash) stopRunning(id)
    }
    if (!active || held !== null || wanted.size === 0) {
      publish()
      return
    }
    const tested = probeRecord !== null && probeRecord.version === version
    if (!tested) {
      void runProbe().catch(() => undefined)
      publish()
      return
    }
    for (const [id, pkg] of wanted) {
      if (!running.has(id) && !stopped.has(id)) launch(pkg)
    }
    publish()
  }

  async function read(): Promise<void> {
    const fs = deps.fs()
    if (fs === null) return
    try {
      const [found, kept, off, record] = await Promise.all([
        listPackages(fs),
        readConsents(deps.local, deps.vaultId),
        deps.local.get<unknown>(DEVICE_OFF_KEY),
        readProbeRecord(deps.local),
      ])
      packages = found
      consents = kept
      deviceOff = off === true
      probeRecord = record
      error = null
    } catch {
      error = text.readFailed
    }
    loading = false
  }

  let refreshing: Promise<void> | null = null
  /** Reads asked for, and done: a change heard while reading is read once more after. */
  let asked = 0
  function refresh(): Promise<void> {
    asked += 1
    refreshing ??= (async () => {
      for (let done = 0; done < asked;) {
        done = asked
        await read()
        reconcile()
      }
    })().finally(() => {
      refreshing = null
    })
    return refreshing
  }

  function runProbe(): Promise<ProbeRecord> {
    probing ??= runSelfTest(deps.local, probe, version)
      .then((record) => {
        probeRecord = record
        return record
      })
      .finally(() => {
        probing = null
        reconcile()
      })
    publish()
    return probing
  }

  // Changes to the plugins folder (another tab, sync, the trash) are read again shortly after.
  let watchTimer: ReturnType<typeof setTimeout> | undefined
  let stopWatch: (() => void) | null = null
  const watched = deps.fs()
  if (watched !== null) {
    stopWatch = watched.watch((paths) => {
      // A plugin's own data.json is not part of its package: writing it reads nothing again.
      const touches = paths.some(
        (path) =>
          path === '' ||
          path === '.studydom' ||
          path === PLUGINS_DIR ||
          (path.startsWith(`${PLUGINS_DIR}/`) && !path.endsWith(`/${SETTINGS_FILE}`)),
      )
      if (!touches) return
      clearTimeout(watchTimer)
      watchTimer = setTimeout(() => {
        void refresh()
      }, 300)
    })
  }
  const stopPageOff = onPluginsOffThisPage(reconcile)

  void refresh()

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    panel: (id) => panels.get(id) ?? null,
    subscribePanels(listener) {
      panelListeners.add(listener)
      return () => {
        panelListeners.delete(listener)
      }
    },
    boot() {
      if (active) return
      active = true
      reconcile()
    },
    refresh,
    async enable(id) {
      await read()
      const pkg = packages.find((found) => found.id === id)
      if (pkg?.ok !== true) {
        reconcile()
        return
      }
      consents = await grantConsent(deps.local, deps.vaultId, pkg.manifest, pkg.hash)
      stopped.delete(id)
      active = true
      reconcile()
    },
    async disable(id) {
      stopRunning(id)
      stopped.delete(id)
      consents = await revokeConsent(deps.local, deps.vaultId, id)
      reconcile()
    },
    restart(id) {
      stopped.delete(id)
      active = true
      reconcile()
    },
    async setDeviceOff(off) {
      if (off) await deps.local.set(DEVICE_OFF_KEY, true)
      else await deps.local.delete(DEVICE_OFF_KEY)
      deviceOff = off
      if (!off) {
        stopped.clear()
        active = true
      }
      reconcile()
    },
    async install(picked) {
      const fs = deps.fs()
      if (fs === null) return { ok: false, reason: text.readFailed }
      const result = await installPackage(fs, picked)
      if (result.ok) stopped.delete(result.id)
      await refresh()
      return result
    },
    async remove(id) {
      const fs = deps.fs()
      if (fs === null) return
      stopRunning(id)
      stopped.delete(id)
      consents = await revokeConsent(deps.local, deps.vaultId, id)
      await removePackage(fs, id)
      await refresh()
    },
    runProbe,
    noteOpened(path) {
      currentNote = path
      if (path === null) return
      const event: PluginEvent = { type: 'noteOpened', path }
      for (const entry of running.values()) entry.handle.emit(event)
    },
    action(id, action, values) {
      running.get(id)?.handle.emit({ type: 'action', action, values })
    },
    question: () => questions[0]?.view ?? null,
    subscribeQuestions(listener) {
      questionListeners.add(listener)
      return () => {
        questionListeners.delete(listener)
      }
    },
    answer(yes) {
      const [first, ...rest] = questions
      if (first === undefined) return
      questions = rest
      first.resolve(yes)
      publishQuestions()
    },
    dispose() {
      disposed = true
      clearTimeout(watchTimer)
      stopWatch?.()
      stopPageOff()
      for (const id of [...running.keys()]) stopRunning(id)
      dropQuestions()
      listeners.clear()
      panelListeners.clear()
      questionListeners.clear()
    },
  }
}
