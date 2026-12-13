import { Shapes } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { defineModule, type AnyModule, type FileKindSpec, type ModuleRoute } from './module'
import { createModuleRegistry, type ReservedNames } from './registry'

// The kinds of file a module declares it owns (peça 6), as the registry checks them: an extension
// of its own (a dot and a lower-case name), none of the app's nor another module's, opened at a
// place of the module's route, whose location says which file it edits.

const NONE: ReservedNames = { slugs: [], areas: [] }
const APP: ReservedNames = { slugs: [], areas: [], extensions: ['.md'] }

type Shown = string | null

const route: ModuleRoute<Shown> = {
  location: {
    parse: (path) => (path.length === 0 ? null : path.join('/')),
    format: (location) => ({ path: location === null ? [] : location.split('/'), query: '' }),
    fileOf: (location) => location,
  },
  load: () => Promise.reject(new Error('not in these tests')),
  texts: { loading: 'Abrindo…', loadFailed: 'Não abriu.' },
}

function kind(
  extension: string,
  overrides: Partial<FileKindSpec<Shown>> = {},
): FileKindSpec<Shown> {
  return { extension, label: 'Esboço', icon: Shapes, open: (path) => path, ...overrides }
}

function withKinds(
  id: string,
  files: readonly FileKindSpec<Shown>[],
  given: ModuleRoute<Shown> | null = route,
): AnyModule {
  return defineModule<Shown>({
    id,
    label: id,
    ...(given === null ? {} : { route: { ...given, location: { ...given.location, slug: id } } }),
    files,
  })
}

describe('file kinds in the registry', () => {
  it('has none for a set that declares none', () => {
    const registry = createModuleRegistry([withKinds('esboco', [])], APP)
    expect(registry.files).toEqual([])
    expect(registry.fileKind('notes/a.esboco')).toBeUndefined()
  })

  it('keeps them in the order of the module list, each module in its declared order', () => {
    const sketch = withKinds('esboco', [kind('.esboco'), kind('.rascunho')])
    const quiet = defineModule({ id: 'quieto', label: 'quieto' })
    const board = withKinds('quadro', [kind('.quadro')])

    const registry = createModuleRegistry([board, quiet, sketch], APP)

    expect(registry.files.map(({ module, kind: given }) => [module.id, given.extension])).toEqual([
      ['quadro', '.quadro'],
      ['esboco', '.esboco'],
      ['esboco', '.rascunho'],
    ])
    expect(Object.isFrozen(registry.files)).toBe(true)
  })

  it('finds the kind of a file by its extension, in any folder and in any case', () => {
    const sketch = withKinds('esboco', [kind('.esboco')])
    const registry = createModuleRegistry([sketch], APP)

    for (const path of ['a.esboco', 'notes/Aula/Mapa.esboco', 'x/Mapa.ESBOCO', 'x/.esboco']) {
      expect(registry.fileKind(path)?.module, path).toBe(sketch)
    }
    for (const path of ['a.md', 'a.esboco.md', 'a.esbocos', 'esboco', 'a.esboco/b.png', '']) {
      expect(registry.fileKind(path), path).toBeUndefined()
    }
  })

  it('refuses an extension that is not a dot and a lower-case name', () => {
    for (const extension of ['', '.', 'esboco', '..esboco', '.Esboco', '.es boco', '.es.boco']) {
      expect(() => createModuleRegistry([withKinds('esboco', [kind(extension)])], APP)).toThrow(
        `module "esboco": the file kind "${extension}" must be a dot and a name`,
      )
    }
  })

  it('refuses an extension of the app’s own', () => {
    expect(() => createModuleRegistry([withKinds('esboco', [kind('.md')])], APP)).toThrow(
      'module "esboco": the file kind ".md" is the app’s',
    )
  })

  it('refuses an extension declared twice, within a module or across modules', () => {
    expect(() =>
      createModuleRegistry([withKinds('esboco', [kind('.esboco'), kind('.esboco')])], NONE),
    ).toThrow('module "esboco": the file kind ".esboco" is declared twice')
    expect(() =>
      createModuleRegistry(
        [withKinds('esboco', [kind('.esboco')]), withKinds('quadro', [kind('.esboco')])],
        NONE,
      ),
    ).toThrow('module "quadro": the file kind ".esboco" belongs to "esboco"')
  })

  it('refuses a kind without a place to open it: no route, or a location that names no file', () => {
    expect(() =>
      createModuleRegistry([withKinds('esboco', [kind('.esboco')], null)], NONE),
    ).toThrow(
      'module "esboco": the file kind ".esboco" needs a route whose location says its file (fileOf)',
    )
    const blind = { ...route.location }
    delete blind.fileOf
    expect(() =>
      createModuleRegistry(
        [withKinds('esboco', [kind('.esboco')], { ...route, location: blind })],
        NONE,
      ),
    ).toThrow(
      'module "esboco": the file kind ".esboco" needs a route whose location says its file (fileOf)',
    )
  })

  it('refuses a kind without a label, or whose item to create one has no text', () => {
    expect(() =>
      createModuleRegistry([withKinds('esboco', [kind('.esboco', { label: ' ' })])], NONE),
    ).toThrow('module "esboco": the file kind ".esboco" needs a label')
    const make = () => Promise.resolve('a.esboco')
    for (const create of [
      { here: ' ', failed: 'Não deu.', make },
      { here: 'Novo esboço aqui', failed: '', make },
    ]) {
      expect(() =>
        createModuleRegistry([withKinds('esboco', [kind('.esboco', { create })])], NONE),
      ).toThrow(
        'module "esboco": the file kind ".esboco" needs the texts of its item to create one',
      )
    }
  })
})
