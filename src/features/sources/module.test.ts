import { describe, expect, it } from 'vitest'
import { createModuleRegistry, type ModuleLocation } from '@/kernel'
import { sourcesModule, type SourcesLocation } from './module'
import { guidePath } from './places'

function location(): ModuleLocation<SourcesLocation> {
  const route = sourcesModule.route
  if (route === undefined) throw new Error('Fontes has a route')
  return route.location as ModuleLocation<SourcesLocation>
}

const parse = (path: readonly string[], query = '') => location().parse(path, query)

describe('Fontes as a module', () => {
  it('has its name, its address and its folder, in Biblioteca where Cursos was', () => {
    expect(sourcesModule.label).toBe('Fontes')
    expect(location().slug).toBe('fontes')
    expect(sourcesModule.folders).toEqual(['fontes'])
    expect(sourcesModule.nav).toMatchObject({ group: 'library', order: 20 })
    expect(() => createModuleRegistry([sourcesModule], { slugs: [], areas: [] })).not.toThrow()
  })

  it('reads its page and a guide by its file’s name, and nothing else', () => {
    expect(parse([])).toEqual({ guide: null })
    expect(parse(['Python'])).toEqual({ guide: 'Python' })
    expect(parse(['Bancos de dados'])).toEqual({ guide: 'Bancos de dados' })
    expect(parse(['a', 'b'])).toEqual({ guide: null })
    expect(parse(['..'])).toEqual({ guide: null })
    expect(parse(['a/b'])).toEqual({ guide: null })
    expect(parse(['  '])).toEqual({ guide: null })
    expect(location().format({ guide: 'Python' })).toEqual({ path: ['Python'], query: '' })
    expect(location().format({ guide: null })).toEqual({ path: [], query: '' })
    expect(guidePath('Python')).toBe('fontes/Python.md')
  })

  it('shows a guide’s file as the guide, and leaves every other file to the app', () => {
    const ofPath = (path: string) => location().ofPath?.(path)
    expect(ofPath('fontes/Python.md')).toEqual({ guide: 'Python' })
    expect(ofPath('Fontes/Python.MD')).toEqual({ guide: 'Python' })
    expect(ofPath('fontes/sub/Python.md')).toBeNull()
    expect(ofPath('fontes/foto.png')).toBeNull()
    expect(ofPath('notes/Python.md')).toBeNull()
  })

  it('remembers a guide shown, and starts its guide only on the page of every guide', () => {
    expect(location().recentKey?.({ guide: 'Python' })).toBe('references:Python')
    expect(location().recentKey?.({ guide: null })).toBeNull()
    expect(location().startsTour?.({ guide: null })).toBe(true)
    expect(location().startsTour?.({ guide: 'Python' })).toBe(false)
  })

  it('guides first to Acervos, and to the cards only when there are cards', () => {
    expect(
      sourcesModule.tour?.steps.map((step) => [step.title, step.target, step.optional === true]),
    ).toEqual([
      ['Acervos', 'sources-acervos', false],
      ['Suas categorias', 'sources-guides', true],
      ['Adicionar link', 'sources-add', false],
      ['Um arquivo seu', null, false],
    ])
  })

  it('offers "Link" and "Categoria de fontes" in "Novo", and its commands', () => {
    expect(sourcesModule.create?.map((entry) => [entry.command, entry.label])).toEqual([
      ['references.addLink', 'Link'],
      ['references.newGuide', 'Categoria de fontes'],
    ])
    expect(sourcesModule.commands?.map((command) => command.id)).toEqual([
      'nav.references',
      'references.addLink',
      'references.newGuide',
      'references.acervos',
    ])
  })
})
