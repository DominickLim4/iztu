import { describe, expect, it } from 'vitest'
import { PLUGIN_LIMITS } from './limits'
import { isGranted, parseParams, parseWorkerMessage } from './protocol'

// What a plugin's worker sends arrives as JSON text. The envelope is checked strictly (anything
// else stops the plugin); the arguments of a known method are checked per method (a mistake there
// is answered, not punished).

const message = (value: unknown) => JSON.stringify(value)

describe('parseWorkerMessage', () => {
  it('accepts the messages of the protocol', () => {
    expect(parseWorkerMessage(message({ t: 'ready' }))).toEqual({ t: 'ready' })
    expect(parseWorkerMessage(message({ t: 'beat' }))).toEqual({ t: 'beat' })
    expect(parseWorkerMessage(message({ t: 'load-failed', message: 'SyntaxError' }))).toEqual({
      t: 'load-failed',
      message: 'SyntaxError',
    })
    expect(
      parseWorkerMessage(
        message({ t: 'call', id: 1, method: 'notes.read', params: { path: 'a' } }),
      ),
    ).toEqual({ t: 'call', id: 1, method: 'notes.read', params: { path: 'a' } })
    expect(parseWorkerMessage(message({ t: 'result', id: 3, ok: true }))).toEqual({
      t: 'result',
      id: 3,
      ok: true,
    })
    expect(parseWorkerMessage(message({ t: 'result', id: 3, ok: false, error: 'x' }))).toEqual({
      t: 'result',
      id: 3,
      ok: false,
      error: 'x',
    })
    expect(parseWorkerMessage(message({ t: 'rendered', id: 2, ok: true, tree: {} }))).toEqual({
      t: 'rendered',
      id: 2,
      ok: true,
      tree: {},
    })
    expect(parseWorkerMessage(message({ t: 'rendered', id: 2, ok: false, error: 'x' }))).toEqual({
      t: 'rendered',
      id: 2,
      ok: false,
      error: 'x',
    })
  })

  it.each([
    ['text that is not JSON', '{"t":'],
    ['a value that is not an object', '42'],
    ['an unknown kind', message({ t: 'eval', code: '1' })],
    ['an unknown method', message({ t: 'call', id: 1, method: 'fs.read', params: {} })],
    ['a method from the prototype', message({ t: 'call', id: 1, method: 'toString', params: {} })],
    ['an id that is not a positive integer', message({ t: 'call', id: -1, method: 'ui.notify' })],
    ['a fractional id', message({ t: 'result', id: 1.5, ok: true })],
    ['extra keys', message({ t: 'beat', extra: 1 })],
    [
      'an error that is too long',
      message({ t: 'result', id: 1, ok: false, error: 'x'.repeat(5000) }),
    ],
  ])('refuses %s', (_label, text) => {
    expect(parseWorkerMessage(text)).toBeNull()
  })

  it('refuses a message above 1 MiB of UTF-8 before parsing it', () => {
    const params = { text: 'ç'.repeat(PLUGIN_LIMITS.maxMessageBytes / 2) }
    expect(
      parseWorkerMessage(message({ t: 'call', id: 1, method: 'ui.notify', params })),
    ).toBeNull()
  })
})

describe('parseParams', () => {
  it('accepts the arguments of each method', () => {
    expect(parseParams('commands.register', { name: 'contar', title: 'Contar' })).toEqual({
      ok: true,
      value: { name: 'contar', title: 'Contar' },
    })
    expect(parseParams('notes.query', { text: 'rust', limit: 200 })).toMatchObject({ ok: true })
    expect(parseParams('settings.get', {})).toMatchObject({ ok: true })
    expect(parseParams('settings.set', { value: { a: [1, 'b', null] } })).toMatchObject({
      ok: true,
    })
    expect(parseParams('log.append', { kind: 'contou', data: { n: 3 } })).toMatchObject({
      ok: true,
    })
  })

  it('refuses arguments of the wrong shape or past their limits', () => {
    expect(parseParams('commands.register', { name: 'Contar!', title: 'x' }).ok).toBe(false)
    expect(parseParams('commands.register', { name: 'a', title: 'x'.repeat(81) }).ok).toBe(false)
    expect(parseParams('notes.read', { path: 42 }).ok).toBe(false)
    expect(parseParams('notes.query', { limit: 201 }).ok).toBe(false)
    expect(parseParams('ui.notify', { text: 'x'.repeat(501) }).ok).toBe(false)
    expect(parseParams('ui.show', { tree: { type: 'html', html: '<b>' } }).ok).toBe(false)
    expect(parseParams('log.append', { kind: 'x', data: 'y'.repeat(2049) }).ok).toBe(false)
    expect(parseParams('settings.set', { value: 'y'.repeat(65_537) }).ok).toBe(false)
    expect(parseParams('notes.list', undefined).ok).toBe(false)
    expect(parseParams('home.show', { tree: { type: 'html', html: '<b>' } }).ok).toBe(false)
    expect(parseParams('blocks.register', { language: 'Contagem' }).ok).toBe(false)
    expect(parseParams('blocks.register', { language: 'a'.repeat(33) }).ok).toBe(false)
  })

  it('reads the home block as a tree and a block language as a fence word', () => {
    expect(parseParams('home.show', { tree: { type: 'text', text: 'oi' } })).toEqual({
      ok: true,
      value: { tree: { type: 'text', text: 'oi' } },
    })
    expect(parseParams('blocks.register', { language: 'contagem' })).toEqual({
      ok: true,
      value: { language: 'contagem' },
    })
  })
})

describe('isGranted', () => {
  it('ties each method to the permission it needs', () => {
    expect(isGranted('commands.register', {})).toBe(false)
    expect(isGranted('commands.register', { commands: true })).toBe(true)
    expect(isGranted('ui.show', { commands: true })).toBe(false)
    expect(isGranted('ui.show', { panel: true })).toBe(true)
    expect(isGranted('ui.notify', {})).toBe(true)
    expect(isGranted('notes.read', { notesRead: [] })).toBe(false)
    expect(isGranted('notes.query', { notesRead: ['Estudos'] })).toBe(true)
    expect(isGranted('notes.write', { notesRead: [''] })).toBe(false)
    expect(isGranted('notes.write', { notesWrite: ['Estudos'] })).toBe(true)
    expect(isGranted('log.append', { commands: true })).toBe(false)
    expect(isGranted('settings.set', { settings: true })).toBe(true)
    expect(isGranted('home.show', { panel: true })).toBe(false)
    expect(isGranted('home.show', { home: true })).toBe(true)
    expect(isGranted('blocks.register', { blocks: [] })).toBe(false)
    expect(isGranted('blocks.register', { blocks: ['contagem'] })).toBe(true)
  })
})
