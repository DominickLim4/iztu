import { Braces, Shapes } from 'lucide-react'
import { afterEach, describe, expect, it } from 'vitest'
import type { CatalogEntry } from '@/vault'
import { catalogEntry, installCatalog } from './catalog'
import { defineModule, type AnyModule, type CatalogKindSpec } from './module'
import { createModuleRegistry, type ReservedNames } from './registry'

// The kinds of thing a module's domain part lists in the catalog (what the palette finds by name),
// as the registry checks and answers them: each kind is one module's, none is the app's own (a
// plain note), and the module says how one is shown and where it opens. And what the app knows of
// the catalog while a vault is open, which a module's places may read.

const APP: ReservedNames = { slugs: [], areas: [], catalogKinds: ['note'] }

const spec = (label: string): CatalogKindSpec => ({
  label,
  icon: Shapes,
  place: (entry) => ({ name: 'item', path: entry.path }),
})

function withKinds(id: string, catalog: Readonly<Record<string, CatalogKindSpec>>): AnyModule {
  return defineModule({ id, label: id, catalog })
}

describe('the kinds of the catalog', () => {
  it('are answered by the module that declares them, with how it shows them', () => {
    const problem: CatalogKindSpec = { ...spec('Problema'), icon: Braces, note: 'problem' }
    const registry = createModuleRegistry(
      [withKinds('quadro', { esboco: spec('Esboço') }), withKinds('pratica', { problem })],
      APP,
    )
    expect(registry.catalogKind('problem')?.module.id).toBe('pratica')
    expect(registry.catalogKind('problem')?.spec).toBe(problem)
    expect(registry.catalogKind('esboco')?.spec.label).toBe('Esboço')
    expect(registry.catalogKind('note')).toBeUndefined()
    expect(registry.catalogKind('outro')).toBeUndefined()
    // Own properties only: a kind named after something every object has is no module's.
    expect(registry.catalogKind('constructor')).toBeUndefined()
  })

  it('refuse a kind the app shows itself, another module’s, or one that is not a name', () => {
    expect(() => createModuleRegistry([withKinds('a', { note: spec('Nota') })], APP)).toThrow(
      'module "a": the catalog kind "note" is the app’s',
    )
    expect(() =>
      createModuleRegistry(
        [withKinds('a', { esboco: spec('A') }), withKinds('b', { esboco: spec('B') })],
        APP,
      ),
    ).toThrow('module "b": the catalog kind "esboco" belongs to "a"')
    expect(() => createModuleRegistry([withKinds('a', { 'Um Esboço': spec('A') })], APP)).toThrow(
      'module "a": the catalog kind "Um Esboço" must match',
    )
  })
})

describe('what the app knows of the catalog', () => {
  let undo: (() => void)[] = []
  afterEach(() => {
    for (const each of undo.reverse()) each()
    undo = []
  })

  const lesson: CatalogEntry = { kind: 'lesson', path: 'courses/a/aula.md', title: 'Aula' }
  const reading: CatalogEntry = { kind: 'reading', path: 'courses/a/aula.md', title: 'aula' }

  it('is nothing while no vault is open', () => {
    expect(catalogEntry('courses/a/aula.md', 'lesson')).toBeNull()
  })

  it('answers by the app’s latest catalog, until it is taken away', () => {
    const entries = [reading, lesson]
    undo.push(
      installCatalog({
        entry: (path, kind) =>
          entries.find((entry) => entry.path === path && entry.kind === kind) ?? null,
      }),
    )
    expect(catalogEntry('courses/a/aula.md', 'lesson')).toBe(lesson)
    expect(catalogEntry('courses/a/aula.md', 'reading')).toBe(reading)
    expect(catalogEntry('courses/a/aula.md', 'problem')).toBeNull()
    const stop = installCatalog({ entry: () => null })
    expect(catalogEntry('courses/a/aula.md', 'lesson')).toBeNull()
    stop()
    expect(catalogEntry('courses/a/aula.md', 'lesson')).toBe(lesson)
    undo.pop()?.()
    expect(catalogEntry('courses/a/aula.md', 'lesson')).toBeNull()
  })
})
