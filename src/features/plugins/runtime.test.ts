import { afterEach, describe, expect, it } from 'vitest'
import { createMemoryPlatform, createMemoryVaultFS } from '@/platform/memory/memory'
import type { LocalStore, VaultFS } from '@/platform/types'
import type {
  Broker,
  PluginEvent,
  PluginHandle,
  PluginStatus,
  ProbeResult,
  StartPluginOptions,
} from '@/plugins'
import type { Command } from '@/kernel'
import { consentKey, DEVICE_OFF_KEY, PROBE_KEY } from './ids'
import { pickPackage } from './packages'
import { pluginBlockDrawers, pluginBlocks } from './live-blocks'
import { createPluginRuntime, type PluginRuntime, type RuntimeDeps } from './runtime'

// The plugins of the open vault on a page: which run, and when. A fake host stands for the isolated
// frame (src/plugins has its own tests in real browsers); what is checked here is the app's side:
// consent bound to the code, the self-test before the first plugin, plugins off on the device,
// commands in and out of the palette, the panel and the events a plugin is told.

const VAULT = '01JE5Z1AXRQ2N4V6B8D0F2H4K6'
const VERSION = '9.9.9'

const MANIFEST = JSON.stringify({
  id: 'contador',
  name: 'Contador',
  version: '1.0.0',
  apiVersion: 1,
  permissions: { commands: true, panel: true, notesRead: ['Estudos'] },
})

interface FakeHandle extends PluginHandle {
  broker: Broker
  events: PluginEvent[]
  set(status: PluginStatus): void
}

const PASSED: ProbeResult = { passed: true, checks: [], failed: [] }
const FAILED: ProbeResult = {
  passed: false,
  checks: [],
  failed: [{ id: 'network.fetch', label: 'Rede: fetch', passed: false, detail: 'respondeu' }],
}

interface Setup {
  runtime: PluginRuntime
  fs: VaultFS
  local: LocalStore
  started: FakeHandle[]
  commands: Map<string, Command>
  probes: number
  notices: string[]
}

const made: PluginRuntime[] = []
afterEach(() => {
  for (const runtime of made.splice(0)) runtime.dispose()
})

async function setup(
  options: {
    probe?: ProbeResult
    files?: Record<string, string>
    appLanguages?: readonly string[]
  } = {},
): Promise<Setup> {
  const fs = createMemoryVaultFS()
  const files = options.files ?? {
    '.studydom/plugins/contador/plugin.json': MANIFEST,
    '.studydom/plugins/contador/main.js': 'v1',
  }
  for (const [path, text] of Object.entries(files)) await fs.write(path, text)
  const { local } = createMemoryPlatform()
  const started: FakeHandle[] = []
  const commands = new Map<string, Command>()
  const state: Setup = {
    fs,
    local,
    started,
    commands,
    probes: 0,
    notices: [],
    runtime: undefined as unknown as PluginRuntime,
  }
  const deps: RuntimeDeps = {
    vaultId: VAULT,
    fs: () => fs,
    index: () => null,
    local,
    announce: (message) => state.notices.push(message),
    version: VERSION,
    appLanguages: () => new Set(options.appLanguages ?? ['quiz', 'python']),
    probe: () => {
      state.probes += 1
      return Promise.resolve(options.probe ?? PASSED)
    },
    register: (list) => {
      for (const command of list) commands.set(command.id, command)
      return () => {
        for (const command of list) commands.delete(command.id)
      }
    },
    start: (start: StartPluginOptions) => {
      let status: PluginStatus = { state: 'running' }
      const listeners = new Set<(status: PluginStatus) => void>()
      const handle: FakeHandle = {
        id: start.id,
        broker: start.broker,
        events: [],
        get status() {
          return status
        },
        onStatus(listener) {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
        stop() {
          handle.set({ state: 'stopped', reason: 'stopped', message: 'Parado.' })
        },
        runCommand: () => Promise.resolve(),
        render: (language, source) =>
          Promise.resolve({ type: 'text', text: `${language}:${source}` }),
        emit(event) {
          handle.events.push(event)
        },
        set(next) {
          status = next
          for (const listener of [...listeners]) listener(next)
        },
      }
      started.push(handle)
      return handle
    },
  }
  state.runtime = createPluginRuntime(deps)
  made.push(state.runtime)
  await state.runtime.refresh()
  return state
}

const stateOf = (runtime: PluginRuntime) => runtime.getSnapshot().plugins[0]?.state

async function settle(): Promise<void> {
  for (let n = 0; n < 5; n++) await new Promise((resolve) => setTimeout(resolve, 0))
}

describe('turning a plugin on', () => {
  it('lists it off, and runs nothing until the person turns it on', async () => {
    const { runtime, started } = await setup()
    runtime.boot()

    expect(stateOf(runtime)).toBe('off')
    expect(started).toHaveLength(0)
  })

  it('runs the self-test first, then the plugin, and keeps the consent on the device', async () => {
    const { runtime, started, local, probes } = await setup()
    expect(probes).toBe(0)
    await runtime.enable('contador')
    await settle()

    expect(started).toHaveLength(1)
    expect(stateOf(runtime)).toBe('running')
    expect(await local.get(PROBE_KEY)).toMatchObject({ version: VERSION, passed: true })
    expect(Object.keys((await local.get<object>(consentKey(VAULT))) ?? {})).toEqual(['contador'])
  })

  it('keeps every plugin off on a device where the self-test failed', async () => {
    const { runtime, started } = await setup({ probe: FAILED })
    await runtime.enable('contador')
    await settle()

    expect(started).toHaveLength(0)
    expect(runtime.getSnapshot().plugins[0]).toMatchObject({ state: 'held' })
    expect(runtime.getSnapshot().plugins[0]?.reason).toContain('Rede: fetch')
  })

  it('does not run the self-test again in the same version', async () => {
    const first = await setup()
    await first.runtime.enable('contador')
    await settle()
    expect(first.probes).toBe(1)
    first.runtime.dispose()

    // Another page of the same device: consent and self-test are kept.
    const again = createPluginRuntime({
      vaultId: VAULT,
      fs: () => first.fs,
      index: () => null,
      local: first.local,
      announce: () => undefined,
      version: VERSION,
      probe: () => Promise.reject(new Error('must not run')),
      register: () => () => undefined,
      start: (options) => {
        first.started.push({ id: options.id } as FakeHandle)
        return {
          id: options.id,
          status: { state: 'running' },
          onStatus: () => () => undefined,
          stop: () => undefined,
          runCommand: () => Promise.resolve(),
          render: () => Promise.reject(new Error('no blocks')),
          emit: () => undefined,
        }
      },
    })
    made.push(again)
    await again.refresh()
    again.boot()
    await settle()
    expect(first.started).toHaveLength(2)
  })
})

describe('what stops a plugin', () => {
  it('asks again when the code changes, and stops the running one', async () => {
    const { runtime, started, fs } = await setup()
    await runtime.enable('contador')
    await settle()
    await fs.write('.studydom/plugins/contador/main.js', 'v2')
    await runtime.refresh()

    expect(started[0]?.status.state).toBe('stopped')
    expect(stateOf(runtime)).toBe('changed')
    expect(started).toHaveLength(1)
  })

  it('stops them all when plugins are turned off on the device, and starts them again', async () => {
    const { runtime, started, local } = await setup()
    await runtime.enable('contador')
    await settle()
    await runtime.setDeviceOff(true)

    expect(started[0]?.status.state).toBe('stopped')
    expect(stateOf(runtime)).toBe('held')
    expect(await local.get(DEVICE_OFF_KEY)).toBe(true)

    await runtime.setDeviceOff(false)
    await settle()
    expect(started).toHaveLength(2)
    expect(stateOf(runtime)).toBe('running')
  })

  it('stops one turned off, forgetting the consent', async () => {
    const { runtime, started, local } = await setup()
    await runtime.enable('contador')
    await settle()
    await runtime.disable('contador')

    expect(started[0]?.status.state).toBe('stopped')
    expect(stateOf(runtime)).toBe('off')
    expect(await local.get(consentKey(VAULT))).toBeUndefined()
  })

  it('says why a plugin that stopped by itself stopped', async () => {
    const { runtime, started, notices } = await setup()
    await runtime.enable('contador')
    await settle()
    started[0]?.set({ state: 'stopped', reason: 'no-heartbeat', message: 'Deixou de responder.' })

    expect(runtime.getSnapshot().plugins[0]).toMatchObject({
      state: 'stopped',
      reason: 'Deixou de responder.',
    })
    expect(notices.at(-1)).toContain('Contador parou')
  })
})

describe('what a running plugin reaches', () => {
  it('puts its commands and its panel in the palette, and takes them out when it stops', async () => {
    const { runtime, started, commands } = await setup()
    await runtime.enable('contador')
    await settle()
    const broker = started[0]?.broker
    await broker?.['commands.register']?.(
      {
        name: 'contar',
        title: 'Contar',
        commandId: 'plugins.contador.contar',
        label: 'Contador: Contar',
      },
      {
        pluginId: 'contador',
        manifest: JSON.parse(MANIFEST) as never,
        signal: new AbortController().signal,
        run: null,
        asking: (work) => work,
      },
    )

    expect([...commands.keys()].sort()).toEqual([
      'plugins.contador.contar',
      'plugins.contador:painel',
    ])
    expect(commands.get('plugins.contador.contar')?.title).toBe('Contador: Contar')
    await runtime.disable('contador')
    expect([...commands.keys()]).toEqual([])
  })

  it('keeps the panel it draws, and tells it of notes opened and of its buttons', async () => {
    const { runtime, started } = await setup()
    runtime.noteOpened('Estudos/grafos.md')
    await runtime.enable('contador')
    await settle()
    const handle = started[0]
    const context = {
      pluginId: 'contador',
      manifest: JSON.parse(MANIFEST) as never,
      signal: new AbortController().signal,
      run: null,
      asking: <T>(work: Promise<T>) => work,
    }
    await handle?.broker['ui.show']?.({ tree: { type: 'text', text: 'oi' } }, context)
    expect(runtime.panel('contador')).toEqual({ type: 'text', text: 'oi' })

    runtime.noteOpened('Diário/hoje.md')
    runtime.action('contador', 'contar', { pasta: 'Estudos' }, 'panel')
    // The note open when it started reaches it first; the host filters by notesRead.
    expect(handle?.events).toEqual([
      { type: 'noteOpened', path: 'Estudos/grafos.md' },
      { type: 'noteOpened', path: 'Diário/hoje.md' },
      { type: 'action', action: 'contar', values: { pasta: 'Estudos' }, from: 'panel' },
    ])
  })

  it('moves a removed plugin to the trash and forgets it', async () => {
    const { runtime, fs } = await setup()
    await runtime.enable('contador')
    await settle()
    await runtime.remove('contador')

    expect(runtime.getSnapshot().plugins).toEqual([])
    expect(await fs.stat('.studydom/plugins/contador')).toBeNull()
  })
})

describe('installing and checking', () => {
  const picked = (code: string) =>
    pickPackage(
      [
        ['contador/plugin.json', MANIFEST],
        ['contador/main.js', code],
      ].map(([path = '', text = '']) => {
        const bytes = new TextEncoder().encode(text)
        return { path, size: bytes.length, read: () => Promise.resolve(bytes) }
      }),
    )

  it('installs a plugin off, and a new version of one on asks again', async () => {
    const { runtime, started } = await setup({ files: {} })
    expect(runtime.getSnapshot().plugins).toEqual([])

    expect(await runtime.install(await picked('v1'))).toEqual({
      ok: true,
      id: 'contador',
      name: 'Contador',
      replaced: false,
    })
    expect(stateOf(runtime)).toBe('off')
    await runtime.enable('contador')
    await settle()
    expect(stateOf(runtime)).toBe('running')

    expect(await runtime.install(await picked('v2'))).toMatchObject({ ok: true, replaced: true })
    expect(stateOf(runtime)).toBe('changed')
    expect(started[0]?.status.state).toBe('stopped')
  })

  it('refuses a package that did not read well', async () => {
    const { runtime } = await setup({ files: {} })
    expect(await runtime.install({ ok: false, reason: 'Ruim.' })).toEqual({
      ok: false,
      reason: 'Ruim.',
    })
  })

  it('starts again a plugin that stopped, when asked', async () => {
    const { runtime, started } = await setup()
    await runtime.enable('contador')
    await settle()
    started[0]?.set({ state: 'stopped', reason: 'crashed', message: 'Quebrou.' })
    expect(stateOf(runtime)).toBe('stopped')

    runtime.restart('contador')
    await settle()
    expect(stateOf(runtime)).toBe('running')
    expect(started).toHaveLength(2)
  })

  it('runs the self-test when asked, and keeps a failure as the reason', async () => {
    const { runtime, local } = await setup({ probe: FAILED })
    const record = await runtime.runProbe()
    expect(record).toMatchObject({ version: VERSION, passed: false })
    expect(runtime.getSnapshot().probe).toEqual(record)
    expect(await local.get(PROBE_KEY)).toEqual(record)
  })
})

const WRITER = JSON.stringify({
  id: 'resumo',
  name: 'Resumo do dia',
  version: '1.0.0',
  apiVersion: 1,
  permissions: { commands: true, notesWrite: ['Diário'], settings: true },
})

function writerContext(run: number | null = 1) {
  return {
    pluginId: 'resumo',
    manifest: JSON.parse(WRITER) as never,
    signal: new AbortController().signal,
    run,
    asking: <T>(work: Promise<T>) => work,
  }
}

describe('a plugin that writes', () => {
  const files = {
    '.studydom/plugins/resumo/plugin.json': WRITER,
    '.studydom/plugins/resumo/main.js': 'v1',
  }

  it('keeps its settings in data.json without asking for consent again nor restarting', async () => {
    const { runtime, started, fs } = await setup({ files })
    await runtime.enable('resumo')
    await settle()
    const consent = runtime.getSnapshot().plugins[0]?.consent

    await started[0]?.broker['settings.set']?.({ value: { ultima: 'ontem' } }, writerContext())
    expect(await fs.stat('.studydom/plugins/resumo/data.json')).not.toBeNull()
    await runtime.refresh()
    await settle()

    expect(stateOf(runtime)).toBe('running')
    expect(started).toHaveLength(1)
    expect(runtime.getSnapshot().plugins[0]?.consent).toEqual(consent)
  })

  it('asks the person, with the plugin’s name, past 20 notes in a run', async () => {
    const { runtime, started, fs } = await setup({ files })
    await runtime.enable('resumo')
    await settle()
    const broker = started[0]?.broker
    for (let i = 0; i < 20; i++) {
      await broker?.['notes.write']?.(
        { path: `Diário/${String(i)}.md`, text: 'x' },
        writerContext(),
      )
    }
    expect(runtime.question()).toBeNull()

    const waiting = broker?.['notes.write']?.(
      { path: 'Diário/mais.md', text: 'x' },
      writerContext(),
    )
    await settle()
    expect(runtime.question()).toMatchObject({
      plugin: 'Resumo do dia',
      written: 20,
      next: 'Diário/mais.md',
    })
    runtime.answer(false)
    await expect(waiting).rejects.toMatchObject({ code: 'not-allowed' })
    expect(runtime.question()).toBeNull()
    expect(await fs.stat('Diário/mais.md')).toBeNull()
  })

  it('takes its question away when it stops, answering it with "Não"', async () => {
    const { runtime, started, fs } = await setup({ files })
    await runtime.enable('resumo')
    await settle()
    const broker = started[0]?.broker
    for (let i = 0; i < 20; i++) {
      await broker?.['notes.write']?.(
        { path: `Diário/${String(i)}.md`, text: 'x' },
        writerContext(),
      )
    }
    const waiting = broker?.['notes.write']?.(
      { path: 'Diário/mais.md', text: 'x' },
      writerContext(),
    )
    await settle()
    expect(runtime.question()).not.toBeNull()

    await runtime.disable('resumo')
    await expect(waiting).rejects.toMatchObject({ code: 'not-allowed' })
    expect(runtime.question()).toBeNull()
    expect(await fs.stat('Diário/mais.md')).toBeNull()
  })
})

const BLOCKS_MANIFEST = (id: string, name: string, blocks: string[]) =>
  JSON.stringify({
    id,
    name,
    version: '1.0.0',
    apiVersion: 1,
    permissions: { home: true, blocks },
  })

function contextOf(id: string, manifest: string) {
  return {
    pluginId: id,
    manifest: JSON.parse(manifest) as never,
    signal: new AbortController().signal,
    run: null,
    asking: <T>(work: Promise<T>) => work,
  }
}

describe('a block on Início and fenced blocks in notes (P2)', () => {
  const files = {
    '.studydom/plugins/contagem/plugin.json': BLOCKS_MANIFEST('contagem', 'Contagem', [
      'contagem',
      'quiz',
      'python',
    ]),
    '.studydom/plugins/contagem/main.js': 'v1',
    '.studydom/plugins/outro/plugin.json': BLOCKS_MANIFEST('outro', 'Outro', ['contagem']),
    '.studydom/plugins/outro/main.js': 'v1',
  }

  it('says which languages it declared the app keeps, before it runs', async () => {
    const { runtime } = await setup({ files })
    const view = runtime.getSnapshot().plugins.find((plugin) => plugin.id === 'contagem')
    expect(view?.blocked).toEqual(['quiz', 'python'])
  })

  it('draws its language in notes while it runs, never one the app keeps', async () => {
    const { runtime, started } = await setup({ files })
    await runtime.enable('contagem')
    await settle()
    const handle = started[0]
    const context = contextOf('contagem', files['.studydom/plugins/contagem/plugin.json'])
    const register = handle?.broker['blocks.register']
    await expect(register?.({ language: 'quiz' }, context)).rejects.toMatchObject({
      code: 'not-allowed',
    })
    await expect(register?.({ language: 'python' }, context)).rejects.toMatchObject({
      code: 'not-allowed',
    })
    expect(pluginBlocks.has('quiz')).toBe(false)

    const before = pluginBlocks.version()
    await register?.({ language: 'contagem' }, context)
    expect(pluginBlocks.has('contagem')).toBe(true)
    expect(pluginBlocks.version()).toBeGreaterThan(before)
    expect(await pluginBlockDrawers.get('contagem')?.draw('um dois')).toEqual({
      type: 'text',
      text: 'contagem:um dois',
    })

    // Another plugin does not take it while the first draws it.
    await runtime.enable('outro')
    await settle()
    const other = started.find((found) => found.id === 'outro')
    await expect(
      other?.broker['blocks.register']?.(
        { language: 'contagem' },
        contextOf('outro', files['.studydom/plugins/outro/plugin.json']),
      ),
    ).rejects.toMatchObject({ code: 'conflict' })

    handle?.set({ state: 'stopped', reason: 'crashed', message: 'Falhou.' })
    expect(pluginBlocks.has('contagem')).toBe(false)
  })

  it('keeps the block it shows on Início while it runs, and hears its buttons', async () => {
    const { runtime, started } = await setup({ files })
    await runtime.enable('contagem')
    await settle()
    const handle = started[0]
    const context = contextOf('contagem', files['.studydom/plugins/contagem/plugin.json'])
    expect(runtime.homes()).toEqual([])
    await handle?.broker['home.show']?.({ tree: { type: 'text', text: 'oi' } }, context)
    expect(runtime.homes()).toEqual([
      expect.objectContaining({
        id: 'contagem',
        name: 'Contagem',
        tree: { type: 'text', text: 'oi' },
      }),
    ])
    runtime.action('contagem', 'somar', {}, 'home')
    expect(handle?.events).toEqual([{ type: 'action', action: 'somar', values: {}, from: 'home' }])

    await runtime.disable('contagem')
    expect(runtime.homes()).toEqual([])
  })

  it('reloads a running plugin: the old one stops and the same code starts again', async () => {
    const { runtime, started } = await setup({ files })
    await runtime.enable('contagem')
    await settle()
    await runtime.reload('contagem')
    await settle()
    expect(started.filter((found) => found.id === 'contagem')).toHaveLength(2)
    expect(started[0]?.status.state).toBe('stopped')
    expect(runtime.getSnapshot().plugins.find((plugin) => plugin.id === 'contagem')?.state).toBe(
      'running',
    )
  })
})
