import { describe, expect, it } from 'vitest'
import { defineModule, type AnyModule, type ModuleIcon } from './module'
import { createModuleRegistry } from './registry'

// The area a module without a place in the navigation belongs to (`parent`): an area of the app the
// shell lends it (Estudar agora under Início), or a module's area with a place of its own. The
// shell marks that area while the module's screen is shown.

const Icon: ModuleIcon = () => null
const APP = { slugs: [], areas: ['home', 'notes', 'settings', 'profile', 'course'] }
const RESERVED = { ...APP, parentAreas: ['home', 'notes', 'settings', 'profile'] }

function child(parent: string, id = 'study'): AnyModule {
  return defineModule({ id, label: id, parent })
}

const library = defineModule({
  id: 'library',
  label: 'Biblioteca',
  nav: { group: 'library', order: 20, icon: Icon },
})

describe('the area a module without a place in the navigation belongs to', () => {
  it('may be one of the app’s areas the app lends', () => {
    const registry = createModuleRegistry([child('home')], RESERVED)
    expect(registry.byId('study')?.parent).toBe('home')
  })

  it('may be the area of a module of the set, before it in the list or after', () => {
    expect(() => createModuleRegistry([library, child('library')], RESERVED)).not.toThrow()
    expect(() => createModuleRegistry([child('library'), library], RESERVED)).not.toThrow()
  })

  it('refuses an area nobody has, and a name the app keeps that is not an area it lends', () => {
    for (const parent of ['nowhere', 'Home', '', 'course']) {
      expect(() => createModuleRegistry([child(parent)], RESERVED)).toThrow(
        `module "study": its parent area "${parent}" is not an area of the app nor of a module`,
      )
    }
    // Without areas lent by the app, none of the app's is one.
    expect(() => createModuleRegistry([child('home')], APP)).toThrow(
      'module "study": its parent area "home" is not an area of the app nor of a module',
    )
  })

  it('refuses its own id', () => {
    expect(() => createModuleRegistry([child('study')], RESERVED)).toThrow(
      'module "study": its parent area is itself',
    )
  })

  it('refuses a module of the set that has no place in the navigation', () => {
    const quiet = defineModule({ id: 'quiet', label: 'quiet' })
    expect(() => createModuleRegistry([quiet, child('quiet')], RESERVED)).toThrow(
      'module "study": its parent area "quiet" is a module with no place in the navigation',
    )
  })

  it('refuses one for a module with a place of its own in the navigation', () => {
    const both = defineModule({
      id: 'study',
      label: 'study',
      parent: 'home',
      nav: { group: 'today', order: 40, icon: Icon },
    })
    expect(() => createModuleRegistry([both], RESERVED)).toThrow(
      'module "study": a module with a place in the navigation has no parent area',
    )
  })
})
