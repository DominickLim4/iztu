import { afterEach, describe, expect, it } from 'vitest'
import { commands } from 'vitest/browser'
import {
  launchPlugin,
  PluginCallError,
  type Broker,
  type HostTuning,
  type PluginHandle,
} from './host'
import type { PluginManifest, PluginPermissions } from './manifest'

// A plugin runs in a worker inside a sandboxed frame and reaches the app only through checked
// messages. These tests run real plugins (main.js texts) against a recording Broker: what the
// plugin may do arrives, what it may not is refused or stops it, with a reason.

declare module 'vitest/browser' {
  interface BrowserCommands {
    probeHits: (prefix: string) => Promise<string[]>
  }
}

const running: PluginHandle[] = []

afterEach(() => {
  for (const plugin of running.splice(0)) plugin.stop()
})

function manifestOf(permissions: PluginPermissions): PluginManifest {
  return { id: 'teste', name: 'Teste', version: '1.0.0', apiVersion: 1, permissions }
}

interface Recorder {
  broker: Broker
  notes: string[]
  registered: string[]
  trees: unknown[]
}

function recorder(extra: Broker = {}): Recorder {
  const notes: string[] = []
  const registered: string[] = []
  const trees: unknown[] = []
  const broker: Broker = {
    'ui.notify': ({ text }) => {
      notes.push(text)
      return null
    },
    'commands.register': ({ commandId, label }) => {
      registered.push(`${commandId} | ${label}`)
      return null
    },
    'ui.show': ({ tree }) => {
      trees.push(tree)
      return null
    },
    'notes.read': ({ path }) => ({ path, text: `texto de ${path}`, revision: 'r1' }),
    ...extra,
  }
  return { broker, notes, registered, trees }
}

function start(
  code: string,
  permissions: PluginPermissions,
  broker: Broker,
  tuning: HostTuning = {},
): PluginHandle {
  const plugin = launchPlugin(
    { id: 'teste', manifest: manifestOf(permissions), code, broker },
    tuning,
  )
  running.push(plugin)
  return plugin
}

async function until<T>(read: () => T | undefined, timeoutMs = 20_000): Promise<T> {
  const end = performance.now() + timeoutMs
  for (;;) {
    const value = read()
    if (value !== undefined) return value
    if (performance.now() > end) throw new Error('timed out waiting')
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
}

const stopped = (plugin: PluginHandle) =>
  until(() => (plugin.status.state === 'stopped' ? plugin.status : undefined))

const ran = (plugin: PluginHandle) =>
  until(() => (plugin.status.state === 'running' ? true : undefined))

describe('a plugin that keeps to its permissions', () => {
  it('registers a command, reads a note, draws its panel and hears events', async () => {
    const record = recorder()
    const plugin = start(
      `
      iztu.on('noteOpened', ({ path }) => { iztu.ui.notify('aberta ' + path) })
      iztu.on('action', ({ action, values }) => { iztu.ui.notify(action + '=' + values.min) })
      iztu.commands.register({
        name: 'contar',
        title: 'Contar a nota',
        async run() {
          const note = await iztu.notes.read('Estudos/Rust.md')
          await iztu.ui.show({ type: 'stack', children: [
            { type: 'heading', level: 2, text: note.text },
            { type: 'image', format: 'png', alt: 'x',
              bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]) },
          ] })
        },
      })
      `,
      { commands: true, panel: true, notesRead: ['Estudos'] },
      record.broker,
    )
    expect(plugin.status.state).toBe('starting')
    await ran(plugin)
    await until(() => record.registered[0])
    expect(record.registered).toEqual(['plugins.teste.contar | Teste: Contar a nota'])
    await plugin.runCommand('contar')
    expect(record.trees).toEqual([
      {
        type: 'stack',
        children: [
          { type: 'heading', level: 2, text: 'texto de Estudos/Rust.md' },
          { type: 'image', format: 'png', alt: 'x', bytes: 'iVBORw0KGgoAAA==' },
        ],
      },
    ])
    plugin.emit({ type: 'noteOpened', path: 'Outros/Segredo.md' })
    plugin.emit({ type: 'noteOpened', path: '.studydom/settings.json' })
    plugin.emit({ type: 'noteOpened', path: 'Estudos/Go.md' })
    plugin.emit({ type: 'action', action: 'contar', values: { min: 3 }, from: 'panel' })
    await until(() => (record.notes.length >= 2 ? true : undefined))
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(record.notes).toEqual(['aberta Estudos/Go.md', 'contar=3'])
    expect(plugin.status.state).toBe('running')
  })

  it('runs in a sandboxed frame that stopping removes', async () => {
    const before = document.querySelectorAll('iframe').length
    const plugin = start('', {}, recorder().broker)
    await ran(plugin)
    const frames = [...document.querySelectorAll('iframe')]
    expect(frames).toHaveLength(before + 1)
    expect(frames.at(-1)?.getAttribute('sandbox')).toBe('allow-scripts')
    expect(frames.at(-1)?.contentDocument).toBeNull()
    const statuses: string[] = []
    plugin.onStatus((status) => statuses.push(status.state))
    plugin.stop()
    expect(plugin.status).toMatchObject({ state: 'stopped', reason: 'stopped' })
    expect(statuses).toEqual(['stopped'])
    expect(document.querySelectorAll('iframe')).toHaveLength(before)
  })
})

describe('what the app refuses and answers', () => {
  it('refuses methods whose permission was not declared, P2 ones included', async () => {
    const record = recorder()
    start(
      `
      const codes = []
      const tryIt = (call) => call().then(() => 'ok', (error) => error.name + ':' + error.code)
      Promise.all([
        tryIt(() => iztu.notes.read('Estudos/a.md')),
        tryIt(() => iztu.commands.register({ name: 'x', title: 'x', run() {} })),
        tryIt(() => iztu.ui.show({ type: 'divider' })),
        tryIt(() => iztu.notes.write('Estudos/a.md', 'x')),
        tryIt(() => iztu.log.append('contou', { n: 1 })),
        tryIt(() => iztu.settings.get()),
        tryIt(() => iztu.settings.set({ a: 1 })),
      ]).then((codes) => iztu.ui.notify(codes.join(',')))
      `,
      {},
      record.broker,
    )
    const line = await until(() => record.notes[0])
    expect(line.split(',')).toEqual(Array(7).fill('IztuError:not-allowed'))
  })

  it('answers wrong arguments and a tree outside version 1 with "invalid"', async () => {
    const record = recorder()
    start(
      `
      const codeOf = (call) => call().then(() => 'ok', (error) => error.code)
      Promise.all([
        codeOf(() => iztu.notes.read(42)),
        codeOf(() => iztu.ui.show({ type: 'html', html: '<img src=x onerror=alert(1)>' })),
        codeOf(() => iztu.ui.show({ type: 'field', name: 'p', label: 'Senha', kind: 'password' })),
        codeOf(() => iztu.commands.register({ name: 'Nome Ruim', title: 'x', run() {} })),
      ]).then((codes) => iztu.ui.notify(codes.join(',')))
      `,
      { notesRead: [''], panel: true, commands: true },
      record.broker,
    )
    expect(await until(() => record.notes[0])).toBe('invalid,invalid,invalid,invalid')
    expect(record.trees).toEqual([])
  })

  it("passes on the Broker's refusals and hides its other errors", async () => {
    const record = recorder({
      'notes.read': ({ path }) => {
        if (path.startsWith('Fora')) throw new PluginCallError('not-allowed', 'Fora das pastas.')
        throw new Error('internal detail /Users/someone/vault')
      },
    })
    start(
      `
      const describe = (call) => call().then(() => 'ok', (error) => error.code + ' ' + error.message)
      Promise.all([describe(() => iztu.notes.read('Fora/a.md')), describe(() => iztu.notes.read('a.md'))])
        .then((lines) => iztu.ui.notify(lines.join(' | ')))
      `,
      { notesRead: [''] },
      record.broker,
    )
    const line = await until(() => record.notes[0])
    expect(line).toBe('not-allowed Fora das pastas. | failed notes.read falhou.')
  })

  it('answers a call the app does not answer in time with "timeout"', async () => {
    const record = recorder({ 'notes.read': () => new Promise(() => undefined) })
    start(
      `iztu.notes.read('a.md').catch((error) => iztu.ui.notify(error.code))`,
      { notesRead: [''] },
      record.broker,
      { callDeadlineMs: 500 },
    )
    expect(await until(() => record.notes[0])).toBe('timeout')
  })

  it('stops the deadlines while the person answers a question about a call', async () => {
    const seen: (number | null)[] = []
    const record = recorder({
      'notes.write': async ({ path }, { run, asking }) => {
        seen.push(run)
        // The person takes three deadlines to answer: neither the call nor the command fails.
        if (path === 'pergunta.md')
          await asking(new Promise((resolve) => setTimeout(resolve, 1500)))
        return { revision: 'r' }
      },
    })
    const plugin = start(
      `
      iztu.notes.write('fora.md', '')
      iztu.commands.register({
        name: 'escrever',
        title: 'Escrever',
        async run() {
          await iztu.notes.write('a.md', '')
          await iztu.notes.write('pergunta.md', '')
          await iztu.ui.notify('escreveu')
        },
      })
      `,
      { commands: true, notesWrite: [''] },
      record.broker,
      { callDeadlineMs: 500 },
    )
    await until(() => record.registered[0])
    await plugin.runCommand('escrever')
    expect(record.notes).toEqual(['escreveu'])
    await plugin.runCommand('escrever')
    // Outside a command: no run. Each command run has its own number, the same for its calls.
    const [outside, first, second, third, fourth] = seen
    expect(outside).toBeNull()
    expect(first).toEqual(expect.any(Number))
    expect(second).toBe(first)
    expect(third).toEqual(expect.any(Number))
    expect(third).not.toBe(first)
    expect(fourth).toBe(third)
  })

  it('holds calls to the token bucket: 100 at once, then "busy"', async () => {
    let count = 0
    const record = recorder({
      'notes.read': ({ path }) => {
        count += 1
        return { path, text: '', revision: 'r' }
      },
    })
    start(
      `
      const calls = Array.from({ length: 150 }, (_, i) => iztu.notes.read('n' + i + '.md').then(() => 'ok', (e) => e.code))
      Promise.all(calls).then(async (codes) => {
        await new Promise((resolve) => setTimeout(resolve, 200))
        const busy = codes.filter((code) => code === 'busy').length
        iztu.ui.notify('ok=' + codes.filter((code) => code === 'ok').length + ' busy=' + busy)
      })
      `,
      { notesRead: [''] },
      record.broker,
    )
    const line = await until(() => record.notes[0])
    const [ok = 0, busy = 0] = /ok=(\d+) busy=(\d+)/u.exec(line)?.slice(1).map(Number) ?? []
    expect(ok + busy).toBe(150)
    expect(ok).toBeGreaterThanOrEqual(100)
    expect(ok).toBeLessThan(110)
    expect(count).toBe(ok)
  })
})

describe('a block on Início and fenced blocks in notes (P2)', () => {
  const COUNT = `
    iztu.blocks.render('contagem', (text) => ({
      type: 'text', text: text.trim().split(/\\s+/u).length + ' palavras',
    }))
  `

  it('draws a fenced block of a language it declared, from the text inside it', async () => {
    const languages: string[] = []
    const record = recorder({
      'blocks.register': ({ language }) => {
        languages.push(language)
        return null
      },
    })
    const plugin = start(COUNT, { blocks: ['contagem'] }, record.broker)
    await until(() => languages[0])
    expect(languages).toEqual(['contagem'])
    expect(await plugin.render('contagem', 'um dois três')).toEqual({
      type: 'text',
      text: '3 palavras',
    })
  })

  it('refuses a language the manifest does not declare, and a block it never registered', async () => {
    const languages: string[] = []
    const record = recorder({
      'blocks.register': ({ language }) => {
        languages.push(language)
        return null
      },
    })
    const plugin = start(
      `iztu.blocks.render('mermaid', () => ({ type: 'divider' }))
        .catch((error) => iztu.ui.notify(error.code))`,
      { blocks: ['contagem'] },
      record.broker,
    )
    expect(await until(() => record.notes[0])).toBe('not-allowed')
    expect(languages).toEqual([])
    await expect(plugin.render('contagem', 'x')).rejects.toThrow()
    await expect(plugin.render('mermaid', 'x')).rejects.toThrow()
  })

  it('gives up a block that does not answer in time, and the plugin keeps running', async () => {
    const record = recorder({ 'blocks.register': () => null })
    const plugin = start(
      `iztu.blocks.render('lento', () => new Promise(() => {})).then(() => iztu.ui.notify('pronto'))`,
      { blocks: ['lento'] },
      record.broker,
      { renderDeadlineMs: 300 },
    )
    await until(() => record.notes[0])
    const began = performance.now()
    await expect(plugin.render('lento', 'x')).rejects.toThrow(/não respondeu/u)
    expect(performance.now() - began).toBeLessThan(2000)
    expect(plugin.status.state).toBe('running')
  })

  it('refuses a block tree with a button, and a block that throws', async () => {
    const record = recorder({ 'blocks.register': () => null })
    const plugin = start(
      `
      iztu.blocks.render('botao', () => ({ type: 'button', label: 'Ir', action: 'go' }))
      iztu.blocks.render('erro', () => { throw new Error('quebrou') })
        .then(() => iztu.ui.notify('pronto'))
      `,
      { blocks: ['botao', 'erro'] },
      record.broker,
    )
    await until(() => record.notes[0])
    await expect(plugin.render('botao', 'x')).rejects.toThrow(/botões nem campos/u)
    await expect(plugin.render('erro', 'x')).rejects.toThrow(/quebrou/u)
    expect(plugin.status.state).toBe('running')
  })

  it('shows a tree on Início only with home, and hears its buttons only with home', async () => {
    const homes: unknown[] = []
    const record = recorder({
      'home.show': ({ tree }) => {
        homes.push(tree)
        return null
      },
    })
    const plugin = start(
      `
      iztu.on('action', ({ action, from }) => { iztu.ui.notify(action + '@' + from) })
      iztu.home.show({ type: 'button', label: 'Somar', action: 'somar' })
      `,
      { home: true },
      record.broker,
    )
    await until(() => homes[0])
    expect(homes).toEqual([{ type: 'button', label: 'Somar', action: 'somar' }])
    plugin.emit({ type: 'action', action: 'painel', values: {}, from: 'panel' })
    plugin.emit({ type: 'action', action: 'somar', values: {}, from: 'home' })
    expect(await until(() => record.notes[0])).toBe('somar@home')
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(record.notes).toEqual(['somar@home'])

    const without = recorder({ 'home.show': () => null })
    start(
      `iztu.home.show({ type: 'divider' }).catch((error) => iztu.ui.notify(error.code))`,
      { panel: true },
      without.broker,
    )
    expect(await until(() => without.notes[0])).toBe('not-allowed')
  })
})

describe('what stops a plugin', () => {
  it('stops a plugin that keeps calling after being told to wait', async () => {
    const plugin = start(
      `for (let i = 0; i < 1000; i++) iztu.ui.notify('x').catch(() => {})`,
      {},
      recorder().broker,
    )
    expect(await stopped(plugin)).toMatchObject({ reason: 'flood' })
  })

  it.each([
    ['an object instead of text', `postMessage({ t: 'beat' })`],
    ['a kind the protocol does not have', `postMessage(JSON.stringify({ t: 'eval', code: '1' }))`],
    ['text that is not JSON', `postMessage('{"t":')`],
    [
      'an unknown method',
      `postMessage(JSON.stringify({ t: 'call', id: 1, method: 'fs.read', params: {} }))`,
    ],
    ['a port', `postMessage('x', [new MessageChannel().port1])`],
    ['a second ready', `postMessage(JSON.stringify({ t: 'ready' }))`],
    ['a result never asked for', `postMessage(JSON.stringify({ t: 'result', id: 99, ok: true }))`],
    [
      'a block never asked for',
      `postMessage(JSON.stringify({ t: 'rendered', id: 99, ok: true, tree: {} }))`,
    ],
  ])('stops a plugin that sends %s', async (_label, code) => {
    const plugin = start(`setTimeout(() => { ${code} }, 50)`, {}, recorder().broker)
    expect(await stopped(plugin)).toMatchObject({ reason: 'malformed' })
  })

  it('stops a plugin that sends a message above 1 MiB', async () => {
    const plugin = start(
      `setTimeout(() => postMessage('x'.repeat(1024 * 1024 + 1)), 50)`,
      {},
      recorder().broker,
    )
    expect(await stopped(plugin)).toMatchObject({ reason: 'too-large' })
  })

  it('stops a plugin whose worker blocks and misses its beat', { timeout: 30_000 }, async () => {
    const plugin = start(`setTimeout(() => { for (;;) {} }, 100)`, {}, recorder().broker, {
      silenceMs: 3000,
    })
    await ran(plugin)
    const status = await stopped(plugin)
    expect(status).toMatchObject({ reason: 'no-heartbeat' })
    expect(document.querySelectorAll('iframe[sandbox]')).toHaveLength(0)
  })

  it('stops a plugin whose main.js does not load, with the error', async () => {
    const plugin = start('this is not javascript', {}, recorder().broker)
    const status = await stopped(plugin)
    expect(status).toMatchObject({ reason: 'load-failed' })
    expect(status.message).toMatch(/SyntaxError/u)
  })

  it("refuses a plugin whose id is not the manifest's", () => {
    const plugin = launchPlugin({
      id: 'outro',
      manifest: manifestOf({}),
      code: '',
      broker: {},
    })
    expect(plugin.status).toMatchObject({ state: 'stopped', reason: 'invalid' })
  })
})

describe("the plugin's worker has no network and no eval", () => {
  it('refuses fetch and eval from inside the plugin, and nothing reaches the server', async () => {
    const tag = `plugin-${crypto.randomUUID()}`
    const base = `${location.origin}/__probe/${tag}`
    const record = recorder()
    start(
      `
      const seen = []
      const attempt = async (name, action) => {
        try { await action(); seen.push(name + ':allowed') } catch { seen.push(name + ':refused') }
      }
      ;(async () => {
        await attempt('fetch', () => fetch(${JSON.stringify(base)} + '/fetch', { mode: 'no-cors' }))
        await attempt('eval', () => eval('1'))
        await attempt('function', () => new Function('return 1')())
        await attempt('import', () => importScripts(${JSON.stringify(base)} + '/x.js'))
        iztu.ui.notify(seen.join(','))
      })()
      `,
      {},
      record.broker,
    )
    expect(await until(() => record.notes[0])).toBe(
      'fetch:refused,eval:refused,function:refused,import:refused',
    )
    expect([
      ...(await commands.probeHits(`/__probe/${tag}`)),
      ...(await commands.probeHits(`ws:/__probe/${tag}`)),
    ]).toEqual([])
  })
})
