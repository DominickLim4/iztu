import { afterEach, describe, expect, it } from 'vitest'
import { createMemoryVaultFS } from '@/platform/memory/memory'
import type { VaultFS } from '@/platform/types'
import { PluginCallError, type Broker, type BrokerContext, type PluginManifest } from '@/plugins'
import { createMemoryIndexCache } from '@/vault'
import { createIndex, whenIdle } from '@/vault/indexer/core'
import type { VaultIndexHandle } from '@/vault/indexer/types'
import { createReadBroker, revisionOf } from './broker'

// What a plugin may read (plan decision 11): notes inside its notesRead folders, from the vault
// itself; everything else is refused before the vault is touched, with a code the plugin can read.

const VAULT_ID = '01JE5Z1AXRQ2N4V6B8D0F2H4K6'
const open: VaultIndexHandle[] = []
afterEach(() => {
  for (const index of open.splice(0)) index.dispose()
})

function manifest(notesRead: string[]): PluginManifest {
  return {
    id: 'contador',
    name: 'Contador',
    version: '1.0.0',
    apiVersion: 1,
    permissions: { notesRead, commands: true, panel: true },
  }
}

function context(notesRead: string[], signal = new AbortController().signal): BrokerContext {
  return {
    pluginId: 'contador',
    manifest: manifest(notesRead),
    signal,
    run: null,
    asking: (work) => work,
  }
}

const FILES: Record<string, string> = {
  'Estudos/grafos.md': '# Grafos\n\nBusca em largura. #algoritmos\n',
  'Estudos/sub/heaps.md': '# Heaps\n\nFila de prioridade.\n',
  'Estudos/desenho.excalidraw': '{}',
  'Diário/hoje.md': 'Busca de hoje, secreto.\n',
  '.studydom/vault.json': '{}',
  '.studydom/plugins/contador/main.js': 'x',
}

async function setup(): Promise<{ fs: VaultFS; broker: Broker; touched: string[] }> {
  const base = createMemoryVaultFS()
  for (const [path, text] of Object.entries(FILES)) await base.write(path, text)
  const index = createIndex(base, VAULT_ID, createMemoryIndexCache(), {
    settleMs: 0,
    maxSettleMs: 0,
    saveDelayMs: 0,
    retryDelayMs: 5,
    progressIntervalMs: 0,
  })
  open.push(index)
  await whenIdle(index)
  // Every read the broker makes of the vault, after the index read it.
  const touched: string[] = []
  const fs: VaultFS = {
    ...base,
    readText: (path) => {
      touched.push(path)
      return base.readText(path)
    },
    readBytes: (path) => {
      touched.push(path)
      return base.readBytes(path)
    },
  }
  const broker = createReadBroker({
    fs,
    index: () => index,
    onCommand: () => undefined,
    onShow: () => undefined,
    onNotify: () => undefined,
  })
  return { fs, broker, touched }
}

async function refused(call: () => unknown): Promise<string> {
  try {
    await call()
  } catch (error) {
    if (error instanceof PluginCallError) return error.code
    throw error
  }
  throw new Error('the call was answered')
}

describe('notes.read', () => {
  it('gives a note inside the folders, with a revision of its text', async () => {
    const { broker } = await setup()
    const note = await broker['notes.read']?.({ path: 'Estudos/grafos.md' }, context(['Estudos']))

    expect(note).toEqual({
      path: 'Estudos/grafos.md',
      text: FILES['Estudos/grafos.md'],
      revision: await revisionOf(FILES['Estudos/grafos.md'] ?? ''),
    })
    expect(note?.revision).toMatch(/^[0-9a-f]{32}$/u)
  })

  it.each([
    ['outside the folders', 'Diário/hoje.md', 'not-allowed'],
    ['climbing out of them', 'Estudos/../Diário/hoje.md', 'invalid'],
    ['a dot segment', './Estudos/grafos.md', 'invalid'],
    ['an absolute path', '/Estudos/grafos.md', 'invalid'],
    ['a drive', 'C:/Estudos/grafos.md', 'invalid'],
    ['a backslash', 'Estudos\\grafos.md', 'invalid'],
    ["the app's folder", '.studydom/vault.json', 'not-allowed'],
    ["the app's folder in another case", '.StudyDom/plugins/contador/main.js', 'not-allowed'],
    ['a file that is not a note', 'Estudos/desenho.excalidraw', 'invalid'],
  ])('refuses %s before reading anything', async (_, path, code) => {
    const { broker, touched } = await setup()

    expect(await refused(() => broker['notes.read']?.({ path }, context(['Estudos'])))).toBe(code)
    expect(touched).toEqual([])
  })

  it('refuses .studydom even to a plugin that may read the whole vault', async () => {
    const { broker, touched } = await setup()

    expect(
      await refused(() => broker['notes.read']?.({ path: '.studydom/vault.json' }, context(['']))),
    ).toBe('not-allowed')
    expect(touched).toEqual([])
  })

  it('says not-found for a note that is not there', async () => {
    const { broker } = await setup()

    expect(
      await refused(() => broker['notes.read']?.({ path: 'Estudos/nada.md' }, context(['']))),
    ).toBe('not-found')
  })
})

describe('notes.list', () => {
  it('lists the notes of a folder inside the ones it may read, never other files', async () => {
    const { broker } = await setup()

    expect(await broker['notes.list']?.({ folder: 'Estudos' }, context(['Estudos']))).toEqual([
      { path: 'Estudos/grafos.md', title: 'grafos' },
      { path: 'Estudos/sub/heaps.md', title: 'heaps' },
    ])
    expect(await broker['notes.list']?.({ folder: 'Estudos/sub' }, context(['Estudos']))).toEqual([
      { path: 'Estudos/sub/heaps.md', title: 'heaps' },
    ])
  })

  it('lists the whole vault only with "" among its folders, never .studydom', async () => {
    const { broker } = await setup()

    expect(await refused(() => broker['notes.list']?.({ folder: '' }, context(['Estudos'])))).toBe(
      'not-allowed',
    )
    const all = await broker['notes.list']?.({ folder: '' }, context(['']))
    expect(all?.map((note) => note.path)).toEqual([
      'Diário/hoje.md',
      'Estudos/grafos.md',
      'Estudos/sub/heaps.md',
    ])
  })

  it.each([
    ['outside', 'Diário', 'not-allowed'],
    ['climbing', 'Estudos/..', 'invalid'],
    ["the app's folder", '.studydom', 'not-allowed'],
  ])('refuses a folder %s', async (_, folder, code) => {
    const { broker } = await setup()

    expect(await refused(() => broker['notes.list']?.({ folder }, context(['Estudos'])))).toBe(code)
  })
})

describe('notes.query', () => {
  it('searches only the notes it may read', async () => {
    const { broker } = await setup()

    const found = await broker['notes.query']?.({ text: 'busca' }, context(['Estudos']))
    expect(found).toEqual([{ path: 'Estudos/grafos.md', title: 'grafos' }])
  })

  it('finds by tag and keeps to the limit', async () => {
    const { broker } = await setup()

    expect(await broker['notes.query']?.({ tag: '#Algoritmos' }, context(['']))).toEqual([
      { path: 'Estudos/grafos.md', title: 'grafos' },
    ])
    expect(await broker['notes.query']?.({ limit: 1 }, context(['']))).toHaveLength(1)
  })

  it('refuses a folder outside the ones it may read', async () => {
    const { broker } = await setup()

    expect(
      await refused(() => broker['notes.query']?.({ folder: 'Diário' }, context(['Estudos']))),
    ).toBe('not-allowed')
  })
})

describe('the calls that reach the app', () => {
  it('registers no command once the call is past its deadline', async () => {
    const commands: string[] = []
    const broker = createReadBroker({
      fs: createMemoryVaultFS(),
      index: () => null,
      onCommand: (command) => commands.push(command.commandId),
      onShow: () => undefined,
      onNotify: () => undefined,
    })
    const late = new AbortController()
    late.abort()
    const command = {
      name: 'contar',
      title: 'Contar',
      commandId: 'plugins.contador.contar',
      label: 'Contador: Contar',
    }

    expect(
      await refused(() => broker['commands.register']?.(command, context([''], late.signal))),
    ).toBe('timeout')
    await broker['commands.register']?.(command, context(['']))
    expect(commands).toEqual(['plugins.contador.contar'])
  })

  it('answers busy while the index is not ready', async () => {
    const broker = createReadBroker({
      fs: createMemoryVaultFS(),
      index: () => null,
      onCommand: () => undefined,
      onShow: () => undefined,
      onNotify: () => undefined,
    })

    expect(await refused(() => broker['notes.list']?.({ folder: '' }, context([''])))).toBe('busy')
  })
})
