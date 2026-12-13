import { describe, expect, it } from 'vitest'
import { defineModule, type AnyModule, type EntrySpec, type ModuleIcon } from './module'
import { createModuleRegistry } from './registry'

// A module's way in outside the navigation's groups (peça 5): one link the shell draws at the foot
// of the sidebar, at the end of the menu bar's row and at the foot of the phone's menu (Perfil's
// chip). One module of the set may have it, one with no place in the navigation, and it leads to
// the module's own screen.

const Icon: ModuleIcon = () => null
const Entry: EntrySpec['Entry'] = () => null
const RESERVED = { slugs: [], areas: ['home'], parentAreas: ['home'] }

const route = {
  location: { parse: () => null, format: () => ({ path: [], query: '' }) },
  load: () => Promise.resolve({ Screen: () => null }),
  texts: { loading: 'Carregando…', loadFailed: 'Não carregou.' },
}

function withEntry(id: string, extra: Partial<Parameters<typeof defineModule>[0]> = {}): AnyModule {
  return defineModule({ id, label: id, route, entry: { Entry }, ...extra })
}

describe('a way in outside the navigation’s groups', () => {
  it('is the registry’s, with its module; none when no module has one', () => {
    const profile = withEntry('profile')
    const registry = createModuleRegistry([profile], RESERVED)
    expect(registry.entry?.module).toBe(profile)
    expect(registry.entry?.entry.Entry).toBe(Entry)
    expect(createModuleRegistry([], RESERVED).entry).toBeNull()
    const plain = defineModule({ id: 'plain', label: 'plain', route })
    expect(createModuleRegistry([plain], RESERVED).entry).toBeNull()
  })

  it('is one: a second module with one is refused', () => {
    expect(() =>
      createModuleRegistry([withEntry('profile'), withEntry('other')], RESERVED),
    ).toThrow('module "other": its entry outside the groups is a second one, after "profile"’s')
  })

  it('is refused to a module with a place in the navigation', () => {
    const both = withEntry('profile', { nav: { group: 'today', order: 40, icon: Icon } })
    expect(() => createModuleRegistry([both], RESERVED)).toThrow(
      'module "profile": a module with a place in the navigation has no entry outside the groups',
    )
  })

  it('needs a route: it leads to the module’s screen', () => {
    const nowhere = defineModule({ id: 'profile', label: 'Perfil', entry: { Entry } })
    expect(() => createModuleRegistry([nowhere], RESERVED)).toThrow(
      'module "profile": its entry outside the groups needs a route',
    )
  })

  it('is refused to a module that belongs to another area (it would never be the page shown)', () => {
    const under = withEntry('profile', { parent: 'home' })
    expect(() => createModuleRegistry([under], RESERVED)).toThrow(
      'module "profile": a module with an entry outside the groups has no parent area',
    )
  })
})
