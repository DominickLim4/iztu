import { Shapes } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { defineModule, type AnyModule, type ModuleRoute, type SubjectSpec } from './module'
import { createModuleRegistry, type ReservedNames } from './registry'

// What a focus session started on a module's things is about (peça 13), as the registry checks it:
// kinds of the module's own (none the app gives itself, none of another module, a kind of file
// counting as its module's), asked at a place of its route or of a note of its folders.

const APP: ReservedNames = { slugs: [], areas: [], subjects: ['note'] }

type Spot = string | null

const route: ModuleRoute<Spot> = {
  location: {
    parse: (path) => (path.length === 0 ? null : path.join('/')),
    format: (location) => ({ path: location === null ? [] : location.split('/'), query: '' }),
    fileOf: (location) => location,
  },
  load: () => Promise.reject(new Error('not in these tests')),
  texts: { loading: 'Abrindo…', loadFailed: 'Não abriu.' },
}

const nothing = () => Promise.resolve(null)

function withSubjects(
  id: string,
  subjects: SubjectSpec<Spot>,
  more: { route?: false; folders?: readonly string[]; drawing?: true } = {},
): AnyModule {
  return defineModule<Spot>({
    id,
    label: id,
    ...(more.route === false
      ? {}
      : { route: { ...route, location: { ...route.location, slug: id } } }),
    folders: more.folders ?? [id],
    subjects,
    ...(more.drawing === true
      ? {
          files: [
            {
              extension: `.${id}`,
              label: 'Esboço',
              icon: Shapes,
              open: (path: string) => path,
              subject: 'drawing' as const,
            },
          ],
        }
      : {}),
  })
}

/** A module that gives `drawing` by a kind of file only. */
function drawingFiles(id: string): AnyModule {
  return defineModule<Spot>({
    id,
    label: id,
    route: { ...route, location: { ...route.location, slug: id } },
    files: [
      {
        extension: `.${id}`,
        label: 'Esboço',
        icon: Shapes,
        open: (path) => path,
        subject: 'drawing',
      },
    ],
  })
}

describe('the subjects a module gives the focus timer', () => {
  it('takes a module that gives kinds of its own at its places and on its notes', () => {
    const exercises = withSubjects('exercicios', { kinds: ['problem'], at: nothing, note: nothing })
    const classes = withSubjects('aulas', { kinds: ['lesson', 'course'], at: nothing })
    const registry = createModuleRegistry([exercises, classes], APP)
    expect(registry.byId('aulas')?.subjects?.kinds).toEqual(['lesson', 'course'])
  })

  it('takes a kind of its own given both by its places and by a kind of file', () => {
    const board = withSubjects('quadro', { kinds: ['drawing'], at: nothing }, { drawing: true })
    expect(() => createModuleRegistry([board], APP)).not.toThrow()
  })

  it('refuses a kind the app gives itself', () => {
    const notes = withSubjects('cadernos', { kinds: ['note'], note: nothing })
    expect(() => createModuleRegistry([notes], APP)).toThrow(
      'module "cadernos": the subject kind "note" is the app’s',
    )
  })

  it('refuses a kind another module gives, by its places or by a kind of file', () => {
    const first = withSubjects('exercicios', { kinds: ['problem'], note: nothing })
    const second = withSubjects('desafios', { kinds: ['course', 'problem'], at: nothing })
    expect(() => createModuleRegistry([first, second], APP)).toThrow(
      'module "desafios": the subject kind "problem" belongs to "exercicios"',
    )

    const files = drawingFiles('esboco')
    const board = withSubjects('quadro', { kinds: ['drawing'], at: nothing })
    expect(() => createModuleRegistry([files, board], APP)).toThrow(
      'module "quadro": the subject kind "drawing" belongs to "esboco"',
    )
    expect(() => createModuleRegistry([board, files], APP)).toThrow(
      'module "esboco": the subject kind "drawing" belongs to "quadro"',
    )
    expect(() => createModuleRegistry([files, drawingFiles('lousa')], APP)).toThrow(
      'module "lousa": the subject kind "drawing" belongs to "esboco"',
    )
  })

  it('refuses a kind of file whose subject is the app’s', () => {
    const notes = defineModule<Spot>({
      id: 'folhas',
      label: 'folhas',
      route: { ...route, location: { ...route.location, slug: 'folhas' } },
      files: [
        {
          extension: '.folha',
          label: 'Folha',
          icon: Shapes,
          open: (path) => path,
          subject: 'note',
        },
      ],
    })
    expect(() => createModuleRegistry([notes], APP)).toThrow(
      'module "folhas": the subject kind "note" is the app’s',
    )
  })

  it('refuses a kind declared twice, no kind, and a kind out of the rule', () => {
    expect(() =>
      createModuleRegistry(
        [withSubjects('aulas', { kinds: ['lesson', 'lesson'], at: nothing })],
        APP,
      ),
    ).toThrow('module "aulas": the subject kind "lesson" is declared twice')
    expect(() =>
      createModuleRegistry([withSubjects('aulas', { kinds: [], at: nothing })], APP),
    ).toThrow('module "aulas": its subjects need a kind')
    const odd = withSubjects('aulas', {
      kinds: ['Lesson' as 'lesson'],
      at: nothing,
    })
    expect(() => createModuleRegistry([odd], APP)).toThrow(
      'module "aulas": the subject kind "Lesson" must match',
    )
  })

  it('refuses subjects asked nowhere: at places without a route, on notes without folders', () => {
    expect(() => createModuleRegistry([withSubjects('aulas', { kinds: ['lesson'] })], APP)).toThrow(
      'module "aulas": its subjects need `at` or `note`',
    )
    expect(() =>
      createModuleRegistry(
        [withSubjects('aulas', { kinds: ['lesson'], at: nothing }, { route: false })],
        APP,
      ),
    ).toThrow('module "aulas": its subjects `at` need a route')
    expect(() =>
      createModuleRegistry(
        [withSubjects('aulas', { kinds: ['lesson'], note: nothing }, { folders: [] })],
        APP,
      ),
    ).toThrow('module "aulas": its subjects `note` need folders')
  })

  it('without the app’s list, refuses no kind for being the app’s', () => {
    const notes = withSubjects('cadernos', { kinds: ['note'], note: nothing })
    expect(() => createModuleRegistry([notes], { slugs: [], areas: [] })).not.toThrow()
  })
})
