import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { VaultPath } from '@/platform/types'
import type { SubjectSpec } from '@/kernel'
import {
  FOCUS_SUBJECT_KINDS,
  pathKey,
  type FocusSubject,
  type IndexedProblem,
  type VaultIndex,
} from '@/vault'
import { PROBLEMS_LIST } from '@/vault/contrib/problems-queries'
import { APP_SUBJECT_KINDS, topicOfRoute, type FocusCatalog } from './focus-subject'
import { startModules } from './modules'
// The app with Cursos' area as it was (its code stays until it is removed for good).
import { APP_MODULES_WITH_COURSES as APP_MODULES } from '@/app/testing/modules-with-courses'
import { parseHash } from './router'
import { createProbeModule, probeModule, type ProbeLocation } from './testing/probe-module'

// The subject of a focus session started on what the focused pane shows: here, a problem, by its
// address, as the timer records it.

let stop: () => void = () => undefined
beforeEach(() => {
  stop = startModules(APP_MODULES)
})
afterEach(() => {
  stop()
})

const STATEMENT = 'problems/Two Sum/problem.md'

function catalogOf(typed: Readonly<Record<string, { type: string; title: string }>>): FocusCatalog {
  return { get: (path: VaultPath) => typed[pathKey(path)] ?? null }
}

/** An index that knows the problems given, and no note's id. */
function indexOf(problems: Partial<IndexedProblem>[]): VaultIndex {
  return {
    contribution: (query: unknown) =>
      query === PROBLEMS_LIST
        ? Promise.resolve(problems as IndexedProblem[])
        : Promise.reject(new Error('not asked here')),
    note: () => Promise.resolve(null),
  } as unknown as VaultIndex
}

const known = { path: STATEMENT, dir: 'problems/Two Sum', id: 'p-1', title: 'Soma de dois' }

describe('the focus subject of a problem', () => {
  it('is the problem, its statement and its id, from its workspace', async () => {
    const typed = catalogOf({ [pathKey(STATEMENT)]: { type: 'problem', title: 'Soma de dois' } })
    expect(await topicOfRoute(parseHash('#/problems/Two%20Sum'), typed, indexOf([known]))).toEqual({
      subject: { kind: 'problem', id: 'p-1', path: STATEMENT },
      label: 'Soma de dois',
    })
  })

  it('is the same before the typed notes are known', async () => {
    expect(
      await topicOfRoute(parseHash('#/problems/Two%20Sum'), catalogOf({}), indexOf([known])),
    ).toEqual({
      subject: { kind: 'problem', id: 'p-1', path: STATEMENT },
      label: 'problem',
    })
  })

  it('is the problem from its statement, opened as a note', async () => {
    const typed = catalogOf({ [pathKey(STATEMENT)]: { type: 'problem', title: 'Soma de dois' } })
    expect(
      await topicOfRoute(
        parseHash('#/notes/problems/Two%20Sum/problem.md'),
        typed,
        indexOf([known]),
      ),
    ).toEqual({
      subject: { kind: 'problem', id: 'p-1', path: STATEMENT },
      label: 'Soma de dois',
    })
  })

  it('is nothing on the list', async () => {
    expect(await topicOfRoute(parseHash('#/problems'), catalogOf({}), indexOf([known]))).toBeNull()
  })
})

describe('the focus subject of a module’s place', () => {
  it('is the note the place is about (its pathOf), as that note is a subject', async () => {
    const undo = startModules([...APP_MODULES, probeModule])
    try {
      expect(await topicOfRoute(parseHash('#/sonda/item/A'), catalogOf({}), indexOf([]))).toEqual({
        subject: { kind: 'note', path: 'sonda/A.md' },
        label: 'A',
      })
      const typed = catalogOf({ 'sonda/a.md': { type: 'sonda', title: 'Item A' } })
      expect(await topicOfRoute(parseHash('#/sonda/item/A'), typed, indexOf([]))).toEqual({
        subject: { kind: 'note', path: 'sonda/A.md' },
        label: 'Item A',
      })
      // A place about no note has no subject.
      expect(await topicOfRoute(parseHash('#/sonda'), catalogOf({}), indexOf([]))).toBeNull()
    } finally {
      undo()
    }
  })
})

describe('the focus subject of a roadmap', () => {
  const ROADMAP = 'tracks/Sub/Caminhos.md'
  /** An index that knows the id of the roadmap's note, and no problem. */
  const index = {
    contribution: () => Promise.resolve([]),
    note: (path: VaultPath) =>
      Promise.resolve(pathKey(path) === pathKey(ROADMAP) ? { id: 't-caminhos' } : null),
  } as unknown as VaultIndex

  it('is its note, named by the title the typed notes give it', async () => {
    const typed = catalogOf({ [pathKey(ROADMAP)]: { type: 'track', title: 'Caminhos do grafo' } })
    expect(await topicOfRoute(parseHash('#/notes/tracks/Sub/Caminhos.md'), typed, index)).toEqual({
      subject: { kind: 'note', id: 't-caminhos', path: ROADMAP },
      label: 'Caminhos do grafo',
    })
  })

  it('is nothing on its map or on the list', async () => {
    const typed = catalogOf({ [pathKey(ROADMAP)]: { type: 'track', title: 'Caminhos do grafo' } })
    expect(await topicOfRoute(parseHash('#/tracks/Sub/Caminhos.md'), typed, index)).toBeNull()
    expect(await topicOfRoute(parseHash('#/tracks'), typed, index)).toBeNull()
  })
})

describe('the kinds of subject of the app’s modules', () => {
  it('gives each kind the log keeps to one giver: the note to the app, the others to their modules', () => {
    const givers: Record<string, string> = {}
    for (const kind of APP_SUBJECT_KINDS) givers[kind] = 'app'
    for (const definition of APP_MODULES) {
      const kinds = [
        ...(definition.subjects?.kinds ?? []),
        ...(definition.files ?? []).flatMap((file) =>
          file.subject === undefined ? [] : [file.subject],
        ),
      ]
      for (const kind of new Set(kinds)) givers[kind] = definition.id
    }
    expect(givers).toEqual({
      note: 'app',
      problem: 'problems',
      lesson: 'courses',
      course: 'courses',
      drawing: 'drawings',
    })
    expect(Object.keys(givers).sort()).toEqual([...FOCUS_SUBJECT_KINDS].sort())
  })
})

describe('the subject a module gives at its places and on its notes (peça 13)', () => {
  // The probe keeps sonda/ and gives problems here (Problemas, which gives them in the app, is left
  // out): an item is the problem of its folder; a note named 'Exercício' in sonda/ is one too.
  const problemAt = (location: ProbeLocation): Promise<FocusSubject | null> =>
    Promise.resolve(
      location.item === null
        ? null
        : { kind: 'problem', id: `p-${location.item}`, path: `sonda/${location.item}/problem.md` },
    )
  const problemNote = (path: string): Promise<FocusSubject | null> =>
    Promise.resolve(path.endsWith('/Exercício.md') ? { kind: 'problem', path } : null)

  function install(subjects: SubjectSpec<ProbeLocation>): () => void {
    return startModules([
      ...APP_MODULES.filter((definition) => definition.id !== 'problems'),
      createProbeModule({ subjects }),
    ])
  }

  const noteIndex = {
    contribution: () => Promise.resolve([]),
    note: (path: VaultPath) =>
      Promise.resolve(pathKey(path) === pathKey('notes/Solta.md') ? { id: 'n-solta' } : null),
  } as unknown as VaultIndex

  it('is the module’s at its place, named by its note’s title or its file', async () => {
    const undo = install({ kinds: ['problem'], at: problemAt })
    try {
      expect(await topicOfRoute(parseHash('#/sonda/item/A'), catalogOf({}), noteIndex)).toEqual({
        subject: { kind: 'problem', id: 'p-A', path: 'sonda/A/problem.md' },
        label: 'problem',
      })
      const typed = catalogOf({ 'sonda/a/problem.md': { type: 'problem', title: 'Problema A' } })
      expect(await topicOfRoute(parseHash('#/sonda/item/A'), typed, noteIndex)).toMatchObject({
        label: 'Problema A',
      })
      // Where it gives none and the place is about no note: no subject.
      expect(await topicOfRoute(parseHash('#/sonda'), catalogOf({}), noteIndex)).toBeNull()
    } finally {
      undo()
    }
  })

  it('is the note the place is about where the module gives none, as that note is', async () => {
    const undo = install({ kinds: ['problem'], at: () => Promise.resolve(null), note: problemNote })
    try {
      expect(await topicOfRoute(parseHash('#/sonda/item/A'), catalogOf({}), noteIndex)).toEqual({
        subject: { kind: 'note', path: 'sonda/A.md' },
        label: 'A',
      })
      expect(
        await topicOfRoute(parseHash('#/sonda/item/Exercício'), catalogOf({}), noteIndex),
      ).toEqual({ subject: { kind: 'problem', path: 'sonda/Exercício.md' }, label: 'Exercício' })
    } finally {
      undo()
    }
  })

  it('is the module’s for a note of its folders shown in the notes, and a note elsewhere', async () => {
    const undo = install({ kinds: ['problem'], note: problemNote })
    try {
      expect(
        await topicOfRoute(parseHash('#/notes/sonda/Exercício.md'), catalogOf({}), noteIndex),
      ).toEqual({ subject: { kind: 'problem', path: 'sonda/Exercício.md' }, label: 'Exercício' })
      expect(
        await topicOfRoute(parseHash('#/notes/sonda/Outra.md'), catalogOf({}), noteIndex),
      ).toEqual({ subject: { kind: 'note', path: 'sonda/Outra.md' }, label: 'Outra' })
      // A note outside its folders is never asked to it.
      expect(
        await topicOfRoute(parseHash('#/notes/notes/Solta.md'), catalogOf({}), noteIndex),
      ).toEqual({
        subject: { kind: 'note', id: 'n-solta', path: 'notes/Solta.md' },
        label: 'Solta',
      })
    } finally {
      undo()
    }
  })

  it('drops an answer of a kind not its own, without an id or a path, or that fails', async () => {
    const answers: (() => Promise<FocusSubject | null>)[] = [
      () => Promise.resolve({ kind: 'lesson', path: 'sonda/A/aula.md' }),
      () => Promise.resolve({ kind: 'problem' }),
      () => Promise.reject(new Error('index gone')),
      () => {
        throw new Error('broken')
      },
    ]
    for (const answer of answers) {
      const undo = install({ kinds: ['problem'], at: answer, note: answer })
      try {
        // The note the item is about, as a plain note: the module's answers on it are dropped too.
        expect(await topicOfRoute(parseHash('#/sonda/item/A'), catalogOf({}), noteIndex)).toEqual({
          subject: { kind: 'note', path: 'sonda/A.md' },
          label: 'A',
        })
      } finally {
        undo()
      }
    }
  })

  it('is asked with a null index while the vault’s index is not ready', async () => {
    const seen: (VaultIndex | null)[] = []
    const undo = install({
      kinds: ['problem'],
      at: (location, index) => {
        seen.push(index)
        return problemAt(location)
      },
    })
    try {
      expect(await topicOfRoute(parseHash('#/sonda/item/A'), catalogOf({}), null)).toMatchObject({
        subject: { kind: 'problem', id: 'p-A' },
      })
      expect(seen).toEqual([null])
    } finally {
      undo()
    }
  })
})
