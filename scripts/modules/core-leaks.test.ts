import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { APP_MODULES } from '@/app/modules'
// The app with Cursos' area as it was (its code stays until it is removed for good).
import { APP_MODULES_WITH_COURSES } from '@/app/testing/modules-with-courses'
import { INDEX_METHODS } from '@/app/workers/index-protocol'
import { moduleSlug, noteAccessorySlot, typedNotesSlot, type AnyModule } from '@/kernel'
import {
  checkLeaks,
  coreFiles,
  findCoreLeaks,
  findLeaks,
  type GuardedModule,
  type LeakException,
} from './core-leaks'

// The guard of the module registry: a module that moved to the registry is not named again by the
// app's core (src/app, src/kernel, src/main.tsx) outside the list of modules. Since the B2 no
// exception waits for a task: the core names no module, but for the few names below that are its
// own for good. A name the core gains is a failure, not an entry to add; the work that needs one
// moves that part to its module instead (the B2's last ones were the example content, which left
// src/app for src/samples: development only, written through the domain, loaded by its one file).

/**
 * Names of the core's own that are also a module's id, for good: not exceptions to remove, but the
 * core's index (src/app/workers) answering for Perfil's numbers with methods of its own (`profile`,
 * which Fechar o dia and Revisão read too, as `profileHistory` and `activity`): the index's methods
 * stay the core's (see docs/plans/2026-12-10-b1-modulos-interface.md, T42). Each with its count in
 * the file: a place more and a place less both fail.
 */
const CORE_OWN: readonly LeakException[] = [
  {
    file: 'src/app/workers/index-protocol.ts',
    token: 'profile',
    count: 2,
    until: 'core',
    why: 'the index’s method for the profile’s numbers, and the shape of its answer',
  },
  {
    file: 'src/app/workers/index-host.ts',
    token: 'profile',
    count: 5,
    until: 'core',
    why: 'the index’s method for the profile’s numbers',
  },
  {
    file: 'src/app/workers/index-client.ts',
    token: 'profile',
    count: 3,
    until: 'core',
    why: 'the index’s method for the profile’s numbers',
  },
]

/** The slots whose keys are note types: a module draws (or types) its own notes there. */
const NOTE_SLOTS: readonly string[] = [noteAccessorySlot.id, typedNotesSlot.id]

/**
 * A module's kinds: what it lists in the catalog and the note types it gives them, the note types
 * it draws or types in the notes, the kinds of finding it reports (its words for them, loaded as
 * Saúde dos dados loads them).
 */
async function kindsOf(definition: AnyModule): Promise<string[]> {
  const names = new Set<string>()
  for (const [kind, spec] of Object.entries(definition.catalog ?? {})) {
    names.add(kind)
    if (spec.note !== undefined) names.add(spec.note)
  }
  for (const { slot, key } of definition.slots ?? [])
    if (NOTE_SLOTS.includes(slot.id)) names.add(key)
  const health = await definition.health?.()
  for (const kind of Object.keys(health?.health.kinds ?? {})) names.add(kind)
  return [...names]
}

/**
 * The kernel's places of a course, for good: `lesson` and `course` (src/kernel/places.ts) are the
 * words modules send the person to a course by (Estudar agora, Questões, Roadmaps, Perfil) without
 * naming Cursos, and the module keeping the course's folder says where they are and which of its
 * screens show one (its location's `ofPlace` and `placeOf`). The shell reads them the same way: a
 * lesson's note opens in its course, a link to a lesson's note goes there. They are also Cursos'
 * kinds in the catalog and note types, so the guard counts them; these are the places that name
 * them as places, each with its count.
 */
const COURSE_PLACES: readonly LeakException[] = [
  ['src/kernel/places.ts', 'lesson', 2, 'the place of a lesson, and the type of the two'],
  ['src/kernel/places.ts', 'course', 2, 'the place of a course, and the type of the two'],
  ['src/app/router.ts', 'lesson', 2, 'a lesson’s route: its module’s, else its note'],
  ['src/app/router.ts', 'course', 1, 'a course’s route: its module’s, else its course.md'],
  ['src/app/module-host.tsx', 'lesson', 1, 'a link to a lesson’s note leads to its course'],
  ['src/app/routes.tsx', 'lesson', 1, 'a lesson’s note asked for in the notes opens in its course'],
  ['src/app/typed-notes.ts', 'lesson', 2, 'the lesson a note is, by the place its module gives it'],
].map(([file, token, count, why]) => ({
  file: String(file),
  token: String(token),
  count: Number(count),
  until: 'core',
  why: String(why),
}))

/**
 * Every module the app has code for: the ones it runs with, and Cursos' area as it was (its code
 * stays until it is removed for good, and the core names it no more than the others).
 */
const GUARDED_MODULES: readonly AnyModule[] = [
  ...APP_MODULES_WITH_COURSES,
  ...APP_MODULES.filter(
    (module) => !APP_MODULES_WITH_COURSES.some((other) => other.id === module.id),
  ),
]

const guarded: GuardedModule[] = await Promise.all(
  GUARDED_MODULES.map(async (definition) => ({
    id: definition.id,
    slug: moduleSlug(definition),
    names: await kindsOf(definition),
  })),
)

const readings: GuardedModule[] = [{ id: 'readings', slug: 'leituras' }]
const tokens = (text: string, file = 'src/app/x.ts') =>
  findLeaks(file, text, readings).map((leak) => leak.token)

describe('the core of the app and the modules of the registry', () => {
  it('reads the whole core', () => {
    const files = coreFiles(ts.sys.getCurrentDirectory())
    expect(files).toContain('src/main.tsx')
    expect(files).toContain('src/app/router.ts')
    expect(files).toContain('src/kernel/registry.ts')
    expect(files.some((file) => file.includes('.test.') || file.startsWith('src/features/'))).toBe(
      false,
    )
    expect(files.some((file) => file.startsWith('src/app/testing/'))).toBe(false)
  })

  it('names a module of the registry only in the list of modules and the listed exceptions', () => {
    expect(guarded.map((module) => module.id)).toContain('readings')
    expect(guarded.map((module) => module.id)).toContain('questions')
    expect(guarded.map((module) => module.id)).toContain('problems')
    expect(guarded.map((module) => module.id)).toContain('tracks')
    expect(guarded.map((module) => module.id)).toContain('tasks')
    expect(guarded.map((module) => module.id)).toContain('courses')
    expect(guarded.map((module) => module.id)).toContain('decks')
    expect(guarded.map((module) => module.id)).toContain('review')
    expect(guarded.map((module) => module.id)).toContain('day-close')
    expect(guarded.map((module) => module.id)).toContain('focus')
    expect(guarded.map((module) => module.id)).toContain('study')
    expect(guarded.map((module) => module.id)).toContain('profile')
    expect(guarded.map((module) => module.id)).toContain('attention')
    expect(guarded.map((module) => module.id)).toContain('references')
    const leaks = findCoreLeaks(ts.sys.getCurrentDirectory(), guarded)
    expect(checkLeaks(leaks, [...CORE_OWN, ...COURSE_PLACES])).toEqual({
      unlisted: [],
      leftover: [],
    })
  })

  it('knows the kinds of each module: of the catalog, of its notes, of its findings', () => {
    const kinds = new Map(guarded.map((module) => [module.id, [...(module.names ?? [])].sort()]))
    expect(kinds.get('problems')).toEqual(['problem'])
    expect(kinds.get('courses')).toEqual(['course', 'lesson'])
    expect(kinds.get('tracks')).toEqual(['roadmap', 'track', 'track-item'])
    expect(kinds.get('readings')).toEqual(['reading'])
    expect(kinds.get('decks')).toEqual(['deck'])
    expect(kinds.get('blog')).toEqual(['post'])
  })

  it('names no module among the methods of the index: every area asks its module’s queries', () => {
    // Each area's method left INDEX_METHODS for a query of its module (index.contribution) in
    // T-B2-2 and T-B2-3; what is left are the core's own, Perfil's numbers among them (CORE_OWN).
    const ids = new Set(guarded.map((module) => module.id).filter((id) => id !== 'profile'))
    const named = INDEX_METHODS.filter((method) => ids.has(method))
    for (const moved of [
      'readings',
      'tasks',
      'problems',
      'questions',
      'courses',
      'tracks',
      'decks',
    ]) {
      expect(INDEX_METHODS).not.toContain(moved)
    }
    expect(INDEX_METHODS).not.toContain('deck')
    expect(named).toEqual([])
  })

  it('keeps the index’s method for the profile’s numbers among the core’s own', () => {
    expect(INDEX_METHODS).toContain('profile')
    expect(INDEX_METHODS).toContain('profileHistory')
    expect(INDEX_METHODS).toContain('activity')
    for (const entry of CORE_OWN) {
      expect(entry.file).toMatch(/^src\/app\/workers\/index-(protocol|host|client)\.ts$/u)
      expect(entry.until).toBe('core')
    }
  })

  it('lists each of the core’s own names once, and none waits for a task (no B2 left)', () => {
    const own = [...CORE_OWN, ...COURSE_PLACES]
    const keys = own.map((entry) => `${entry.file} ${entry.token}`)
    expect(new Set(keys).size).toBe(keys.length)
    expect(own.filter((entry) => entry.until !== 'core')).toEqual([])
    for (const entry of own) {
      expect(entry.count).toBeGreaterThan(0)
      expect(entry.why.trim()).not.toBe('')
    }
  })
})

describe('what counts as naming a module', () => {
  it('an import of its feature', () => {
    expect(tokens("import { a } from '@/features/readings'")).toEqual(['@/features/readings'])
    expect(tokens("import type { A } from '@/features/readings/module'")).toEqual([
      '@/features/readings/module',
    ])
    expect(tokens("export { a } from '@/features/readings/route'")).toEqual([
      '@/features/readings/route',
    ])
    expect(tokens("const m = import('@/features/readings/route')")).toEqual([
      '@/features/readings/route',
    ])
    expect(tokens("type M = typeof import('@/features/readings')")).toEqual(['@/features/readings'])
    expect(tokens("import { a } from '@/features/readingsx'")).toEqual([])
  })

  it('an import of its domain part in the vault: what the index runs, the keys of its queries', () => {
    expect(tokens("import { a } from '@/vault/contrib/readings'")).toEqual([
      '@/vault/contrib/readings',
    ])
    expect(tokens("import { READINGS_LIST } from '@/vault/contrib/readings-queries'")).toEqual([
      '@/vault/contrib/readings-queries',
    ])
    expect(tokens("import type { A } from '@/vault/contrib/readings-queries'")).toEqual([
      '@/vault/contrib/readings-queries',
    ])
    expect(tokens("const q = import('@/vault/contrib/readings-queries')")).toEqual([
      '@/vault/contrib/readings-queries',
    ])
    // The contract and the list of every module name none of them.
    expect(tokens("import { defineQuery } from '@/vault/contrib'")).toEqual([])
    expect(tokens("import { DOMAIN_CONTRIBUTIONS } from '@/vault/contrib/list'")).toEqual([])
    expect(tokens("import { a } from '@/vault/contrib/readingsx'")).toEqual([])
    expect(tokens("import { a } from '@/vault/readings'")).toEqual([])
  })

  it('its id, a command of it, its address, as text', () => {
    expect(tokens("const a = 'readings'")).toEqual(['readings'])
    expect(tokens('const a = `readings`')).toEqual(['readings'])
    expect(tokens("type A = 'home' | 'readings'")).toEqual(['readings'])
    expect(tokens("run('nav.readings')")).toEqual(['nav.readings'])
    expect(tokens("run('readings.new')")).toEqual(['readings.new'])
    expect(tokens("const a = '/leituras'")).toEqual(['/leituras'])
    expect(tokens("const a = '#/leituras'")).toEqual(['#/leituras'])
    expect(tokens("const a = '/leituras/notes/a.md'")).toEqual(['/leituras/notes/a.md'])
    expect(tokens("const a = '#/leituras?x=1'")).toEqual(['#/leituras?x=1'])
    expect(tokens('const a = `#/leituras/${path}`')).toEqual(['#/leituras/'])
  })

  it('its id as the name of a property', () => {
    expect(tokens('const icons = { readings: Icon }')).toEqual(['readings'])
    expect(tokens('const a = { readings }')).toEqual(['readings'])
    expect(tokens('interface A { readings: string }')).toEqual(['readings'])
    expect(tokens('index.readings()')).toEqual(['readings'])
    expect(tokens('const { readings } = strings.nav')).toEqual(['readings'])
    expect(tokens("const a = { 'readings': 1 }")).toEqual(['readings'])
  })

  it('not a word that only resembles it, nor a comment', () => {
    expect(tokens("const a = 'reading'")).toEqual([])
    expect(tokens('function ReadingProvider() {}')).toEqual([])
    expect(tokens('const readings = 1; use(readings)')).toEqual([])
    expect(tokens("const a = 'Leituras'")).toEqual([])
    expect(tokens("const a = 'notes/leituras/a.md'")).toEqual([])
    expect(tokens("const a = '/leiturasx'")).toEqual([])
    expect(tokens("const a = 'nav.readingsx'")).toEqual([])
    expect(tokens("const a = 'readings-new'")).toEqual([])
    expect(tokens("// 'readings' and '#/leituras'\nconst a = 1")).toEqual([])
  })

  it('one of its kinds as text, not as the name of a property', () => {
    const kinds: GuardedModule[] = [{ id: 'readings', slug: 'leituras', names: ['reading'] }]
    const found = (text: string) => findLeaks('src/app/x.ts', text, kinds).map((l) => l.token)
    expect(found("case 'reading': return 1")).toEqual(['reading'])
    expect(found("type K = 'note' | 'reading'")).toEqual(['reading'])
    expect(found("const a = { reading: 1 }; b.reading; const c = 'readingx'")).toEqual([])
  })

  it('anything in the list of modules but its import', () => {
    const file = 'src/app/modules.ts'
    expect(tokens("import { readingsModule } from '@/features/readings'", file)).toEqual([])
    expect(tokens("const AREAS = ['readings']", file)).toEqual(['readings'])
  })

  it('a module whose id the platform and the shell use as a property: no property counts', () => {
    const focus: GuardedModule[] = [{ id: 'focus', slug: null }]
    const found = (text: string) => findLeaks('src/app/x.ts', text, focus).map((leak) => leak.token)
    expect(found('title.current?.focus({ preventScroll: true }); panes.focus(id)')).toEqual([])
    expect(found('const a = { focus: 1 }; interface B { focus: string }; strings.focus')).toEqual(
      [],
    )
    expect(found("import { a } from '@/features/focus/module'")).toEqual([
      '@/features/focus/module',
    ])
    expect(found("run('focus.start'); const a = 'focus'")).toEqual(['focus.start', 'focus'])
  })

  it('in a module without an address, only its id and commands', () => {
    const quiet: GuardedModule[] = [{ id: 'quieto', slug: null }]
    expect(findLeaks('src/app/x.ts', "'/quieto'; 'quieto'", quiet).map((l) => l.token)).toEqual([
      'quieto',
    ])
  })
})

describe('the comparison with the exceptions', () => {
  const at = (file: string, token: string, line = 1) => ({ file, token, line })
  const exception = (file: string, token: string, count: number): LeakException => ({
    file,
    token,
    count,
    until: 'T6',
    why: 'test',
  })

  it('passes when each file names a module as often as listed', () => {
    const leaks = [at('a.ts', 'readings', 1), at('a.ts', 'readings', 9)]
    expect(checkLeaks(leaks, [exception('a.ts', 'readings', 2)])).toEqual({
      unlisted: [],
      leftover: [],
    })
  })

  it('fails with a place that is not listed, or one more than listed', () => {
    const leaks = [at('a.ts', 'readings', 1), at('a.ts', 'readings', 9), at('b.ts', 'x', 3)]
    expect(checkLeaks(leaks, [exception('a.ts', 'readings', 1)])).toEqual({
      unlisted: [
        { file: 'a.ts', token: 'readings', found: 2, listed: 1, lines: [1, 9] },
        { file: 'b.ts', token: 'x', found: 1, listed: 0, lines: [3] },
      ],
      leftover: [],
    })
  })

  it('fails with an exception that is left over, whole or in part', () => {
    const leaks = [at('a.ts', 'readings', 4)]
    expect(
      checkLeaks(leaks, [exception('a.ts', 'readings', 2), exception('c.ts', 'readings', 1)]),
    ).toEqual({
      unlisted: [],
      leftover: [
        { file: 'a.ts', token: 'readings', found: 1, listed: 2, until: 'T6' },
        { file: 'c.ts', token: 'readings', found: 0, listed: 1, until: 'T6' },
      ],
    })
  })
})
