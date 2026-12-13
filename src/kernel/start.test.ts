import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LocalStore } from '@/platform/types'
import { defineModule, defineProvider, type AnyModule } from './module'
import { installNavigation, type Place } from './places'
import { createModuleRegistry } from './registry'
import {
  captureAddress,
  makeModuleStarts,
  readModuleStarts,
  type ModuleStart,
  type PageAddress,
  type StartSource,
} from './start'

// What a module makes before the app's first render, for its provider alone: what it took out of
// the page's address at the entry, what it read from the device with the app's preferences, and
// the state it makes of both.

const Provider = ({ children }: { children: ReactNode }) => children

function starting<S, R, C>(id: string, start: ModuleStart<S, R, C>): AnyModule {
  return defineModule({ id, label: id, provider: defineProvider<S>({ Provider, start }) })
}

function store(values: Record<string, unknown> = {}): LocalStore {
  return {
    get: <T>(key: string) => Promise.resolve(values[key] as T | undefined),
    set: (key, value) => {
      values[key] = value
      return Promise.resolve()
    },
    delete: (key) => {
      Reflect.deleteProperty(values, key)
      return Promise.resolve()
    },
  }
}

const source: StartSource = {
  local: store(),
  desktop: null,
  flush: () => Promise.resolve(true),
}

function bar(href: string): PageAddress & { replaced: string[] } {
  let now = href
  const replaced: string[] = []
  return {
    replaced,
    href: () => now,
    replace: (url) => {
      replaced.push(url)
      now = url
    },
  }
}

let undoNavigation: () => void = () => undefined
beforeEach(() => {
  undoNavigation = installNavigation({
    href: (place: Place) =>
      place.name === 'settings' ? `#/configuracoes/${place.section ?? ''}` : '#/',
    go: () => undefined,
    focused: () => null,
  })
})
afterEach(() => {
  undoNavigation()
})

/** A start that takes `?code=…` out of the address and goes to its settings. */
function loginStart(
  made: string[] = [],
  seen: string[] = [],
): ModuleStart<string, boolean, string> {
  return {
    capture: {
      query: ['code', 'state'],
      fragment: ['access_token', 'state'],
      take: (href) => {
        seen.push(href)
        const code = new URL(href).searchParams.get('code')
        return code === null ? null : { value: code, show: { name: 'settings', section: 'musica' } }
      },
    },
    read: (local) => local.get<boolean>('on').then((on) => on === true),
    unread: false,
    make: (on, _source, code) => {
      const state = `${on ? 'on' : 'off'}:${code ?? 'none'}`
      made.push(state)
      return state
    },
  }
}

describe('the address at the page’s entry', () => {
  it('lets a module take its part, cleaning the address to its place, without a new entry', () => {
    const music = starting('music', loginStart())
    const address = bar('https://app.test/study-dom/app/?code=abc#/notes')
    const captures = captureAddress([music], address)
    // Its parameters leave first, before it is asked; then the address goes to its place.
    expect(address.replaced).toEqual([
      'https://app.test/study-dom/app/#/notes',
      'https://app.test/study-dom/app/#/configuracoes/musica',
    ])
    expect(captures.get(music)).toBe('abc')
  })

  it('leaves an address nobody takes as it is', () => {
    const music = starting('music', loginStart())
    const plain = defineModule({ id: 'plain', label: 'plain' })
    const address = bar('https://app.test/app/#/notes?x=1')
    const captures = captureAddress([plain, music], address)
    expect(address.replaced).toEqual([])
    expect(captures.size).toBe(0)
  })

  it('shows each module only its own parameters, as the address came, whatever the list order', () => {
    // A module listed before the player, which keeps everything it is shown.
    const nosySeen: string[] = []
    const nosy = starting<string, null, string>('nosy', {
      capture: {
        query: ['sonda'],
        fragment: [],
        take: (href) => {
          nosySeen.push(href)
          return { value: 'sonda', show: { name: 'home' } }
        },
      },
      read: () => Promise.resolve(null),
      unread: null,
      make: () => 'nosy',
    })
    const musicSeen: string[] = []
    const music = starting('music', loginStart([], musicSeen))
    const address = bar('https://app.test/app/?code=abc&sonda=1&state=S&utm=x#/notes')

    const captures = captureAddress([nosy, music], address)

    expect(nosySeen).toEqual(['https://app.test/app/?sonda=1'])
    expect(musicSeen).toEqual(['https://app.test/app/?code=abc&state=S'])
    expect([...captures]).toEqual([
      [nosy, 'sonda'],
      [music, 'abc'],
    ])
    // Cleaned to the place of the first module in the list that took its part.
    expect(address.href()).toBe('https://app.test/app/#/')
  })

  it('asks no module whose parameters the address does not carry, and never shows it a route', () => {
    const nosySeen: string[] = []
    const nosy = starting<string, null, string>('nosy', {
      capture: {
        query: ['sonda'],
        fragment: ['sonda'],
        take: (href) => {
          nosySeen.push(href)
          return null
        },
      },
      read: () => Promise.resolve(null),
      unread: null,
      make: () => 'nosy',
    })
    const musicSeen: string[] = []
    const music = starting('music', loginStart([], musicSeen))

    captureAddress([nosy, music], bar('https://app.test/app/#access_token=t&state=S&scope=x'))
    captureAddress([nosy, music], bar('https://app.test/app/?code=abc#/notes?sonda=1'))

    expect(nosySeen).toEqual([])
    expect(musicSeen).toEqual([
      'https://app.test/app/#access_token=t&state=S',
      'https://app.test/app/?code=abc',
    ])
  })

  it('takes every module’s parameters out of the address before any module is asked', () => {
    // Each start reads the address bar itself, as an impure one could: listed before the player
    // or after it, none finds the player's code there, nor its own parameter.
    const address = bar('https://app.test/app/?code=abc&sonda=1&state=S&utm=x#/notes')
    const bars: string[] = []
    const reading = (id: string, owns: string, taken: boolean) =>
      starting<string, null, string>(id, {
        capture: {
          query: [owns],
          fragment: [],
          take: () => {
            bars.push(address.href())
            return taken ? { value: id, show: { name: 'home' } } : null
          },
        },
        read: () => Promise.resolve(null),
        unread: null,
        make: () => id,
      })
    const before = reading('before', 'sonda', false)
    const music = starting('music', loginStart())
    const after = reading('after', 'utm', false)

    const captures = captureAddress([before, music, after], address)

    expect(bars).toEqual(['https://app.test/app/#/notes', 'https://app.test/app/#/notes'])
    expect([...captures]).toEqual([[music, 'abc']])
    expect(address.href()).toBe('https://app.test/app/#/configuracoes/musica')
  })

  it('takes the parameters out even when no module takes them, leaving the rest as it was', () => {
    const music = starting('music', loginStart())
    const address = bar('https://app.test/app/?state=S&utm=x#/notes')
    expect(captureAddress([music], address).size).toBe(0)
    expect(address.href()).toBe('https://app.test/app/?utm=x#/notes')
  })

  it('keeps a repeated parameter as it came, for the module to refuse', () => {
    const seen: string[] = []
    const music = starting('music', loginStart([], seen))
    captureAddress([music], bar('https://app.test/app/?code=a&code=b'))
    expect(seen).toEqual(['https://app.test/app/?code=a&code=b'])
  })
})

describe('the parameters of the address in the registry', () => {
  const NONE = { slugs: [], areas: [] }
  const taking = (id: string, query: string[], fragment: string[] = []) =>
    starting<null, null, null>(id, {
      capture: { query, fragment, take: () => null },
      read: () => Promise.resolve(null),
      unread: null,
      make: () => null,
    })

  it('lets each module own its parameters', () => {
    expect(() =>
      createModuleRegistry(
        [taking('music', ['code', 'state'], ['state']), taking('sonda', ['sonda'])],
        NONE,
      ),
    ).not.toThrow()
  })

  it('refuses a parameter another module owns, a repeated one, an empty one, or none at all', () => {
    expect(() =>
      createModuleRegistry([taking('music', ['code']), taking('sonda', ['code'])], NONE),
    ).toThrow('module "sonda": the parameter "code" of the address\'s query is taken by "music"')
    expect(() => createModuleRegistry([taking('music', [], ['state', 'state'])], NONE)).toThrow(
      'module "music": the parameter "state" of the address\'s fragment is declared twice',
    )
    expect(() => createModuleRegistry([taking('music', [' '])], NONE)).toThrow('needs a name')
    expect(() => createModuleRegistry([taking('music', [])], NONE)).toThrow(
      'module "music": its capture needs the name of a parameter of the address',
    )
  })
})

describe('what the starts read and make', () => {
  it('reads each module’s start from the device, leaving out a read that fails', async () => {
    const music = starting('music', loginStart())
    const broken = starting<string, boolean, never>('broken', {
      read: () => Promise.reject(new Error('device')),
      unread: false,
      make: () => 'broken',
    })
    const plain = defineModule({ id: 'plain', label: 'plain' })
    const reads = await readModuleStarts([music, broken, plain], store({ on: true }))
    expect([...reads]).toEqual([[music, true]])
  })

  it('makes the given modules’ starts at once, from what was read and captured', () => {
    const made: string[] = []
    const music = starting('music', loginStart(made))
    const starts = makeModuleStarts([music], source, {
      reads: new Map([[music, true]]),
      captures: new Map([[music, 'abc']]),
    })
    expect(made).toEqual(['on:abc'])
    expect(starts.of(music)).toBe('on:abc')
    expect(starts.of(music)).toBe('on:abc')
    expect(made).toEqual(['on:abc'])
  })

  it('hands what the address brought to the module’s start alone, and keeps no copy', () => {
    const music = starting('music', loginStart())
    const later = starting('later', loginStart())
    const captures = new Map<AnyModule, unknown>([
      [music, 'abc'],
      [later, 'def'],
    ])
    const starts = makeModuleStarts([music], source, { captures })
    // Made at once: the code is in the player's start and nowhere else.
    expect(starts.of(music)).toBe('off:abc')
    expect(captures.has(music)).toBe(false)
    // A module installed later gets its own when its start is first made, and the same then.
    expect(captures.has(later)).toBe(true)
    expect(starts.of(later)).toBe('off:def')
    expect(captures.size).toBe(0)
  })

  it('stands `unread` for what was not read, and nothing for what was not captured', () => {
    const music = starting('music', loginStart())
    expect(makeModuleStarts([music], source).of(music)).toBe('off:none')
  })

  it('makes the start of a module it was not given when first asked, once', () => {
    const made: string[] = []
    const music = starting('music', loginStart(made))
    const starts = makeModuleStarts([], source)
    expect(made).toEqual([])
    expect(starts.of(music)).toBe('off:none')
    starts.of(music)
    expect(made).toEqual(['off:none'])
  })

  it('has nothing for a module without a start', () => {
    const plain = defineModule({ id: 'plain', label: 'plain', provider: { Provider } })
    const make = vi.fn()
    expect(makeModuleStarts([plain], source).of(plain)).toBeUndefined()
    expect(make).not.toHaveBeenCalled()
  })

  it('lends the start the source it was given', () => {
    let lent: StartSource | null = null
    const module = starting<null, null, never>('lent', {
      read: () => Promise.resolve(null),
      unread: null,
      make: (_read, given) => {
        lent = given
        return null
      },
    })
    makeModuleStarts([module], source)
    expect(lent).toBe(source)
  })
})
