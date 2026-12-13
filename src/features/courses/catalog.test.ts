import { afterEach, describe, expect, it, vi } from 'vitest'
import type { IndexEvent, IndexedCourse, VaultIndex } from '@/vault'
import { createCoursesCatalog } from './catalog'
import { COURSES_LIST } from '@/vault/contrib/courses-queries'

// What Cursos' provider knows of the courses before its screens are loaded: the lesson a note is,
// and a course's lesson by its outline target, read from the index again when it changes.

const READY: IndexEvent['status'] = { phase: 'ready' } as IndexEvent['status']

function course(dir: string, lessons: { target: string; path: string | null }[]): IndexedCourse {
  return {
    path: `${dir}/course.md`,
    dir,
    title: dir,
    modules: [],
    lessons: lessons.map(({ target, path }) => ({
      target,
      path,
      title: target,
      module: -1,
      done: false,
      activities: [],
    })),
  } as unknown as IndexedCourse
}

function fakeIndex(first: IndexedCourse[]) {
  let courses = first
  const listeners = new Set<(event: IndexEvent) => void>()
  const index = {
    contribution: vi.fn((query: unknown) => Promise.resolve(query === COURSES_LIST ? courses : [])),
    subscribe: (listener: (event: IndexEvent) => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  } as unknown as VaultIndex
  return {
    index,
    reads: () => (index.contribution as ReturnType<typeof vi.fn>).mock.calls.length,
    change(next: IndexedCourse[], changed: string[] = ['courses/py/02.md']) {
      courses = next
      for (const listener of [...listeners]) listener({ changed, status: READY })
    },
  }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('the courses Cursos knows before its screens', () => {
  it('finds the lesson a note is, and a course’s lesson by its target, in any case', async () => {
    const source = fakeIndex([
      course('courses/py', [{ target: '01-A', path: 'courses/py/01-A.md' }]),
    ])
    const catalog = createCoursesCatalog({
      index: () => source.index,
      subscribeIndex: () => () => undefined,
    })
    const stop = catalog.start()
    await vi.waitFor(() => {
      expect(catalog.version()).toBe(1)
    })
    expect(catalog.lessonAt('courses/py/01-a.md')?.lesson.target).toBe('01-A')
    expect(catalog.lessonIn('Courses/PY', '01-a')?.lesson.path).toBe('courses/py/01-A.md')
    expect(catalog.lessonAt('notes/a.md')).toBeNull()
    expect(catalog.lessonIn('courses/py', '02')).toBeNull()
    stop()
  })

  it('reads again after a change of the index, once for a run of changes, and tells its listeners', async () => {
    vi.useFakeTimers()
    const source = fakeIndex([course('courses/py', [])])
    const catalog = createCoursesCatalog({
      index: () => source.index,
      subscribeIndex: () => () => undefined,
    })
    const heard = vi.fn()
    catalog.subscribe(heard)
    const stop = catalog.start()
    await vi.runAllTimersAsync()
    expect(source.reads()).toBe(1)
    expect(heard).toHaveBeenCalledTimes(1)

    const next = [course('courses/py', [{ target: '02', path: 'courses/py/02.md' }])]
    source.change(next)
    source.change(next)
    await vi.runAllTimersAsync()
    expect(source.reads()).toBe(2)
    expect(catalog.version()).toBe(2)
    expect(catalog.lessonIn('courses/py', '02')?.lesson.path).toBe('courses/py/02.md')

    // The progress of a scan names nothing: nothing is read for it.
    source.change(next, [])
    await vi.runAllTimersAsync()
    expect(source.reads()).toBe(2)
    stop()
  })

  it('stops following the index, and knows nothing without one', async () => {
    vi.useFakeTimers()
    const source = fakeIndex([course('courses/py', [])])
    const catalog = createCoursesCatalog({
      index: () => source.index,
      subscribeIndex: () => () => undefined,
    })
    const stop = catalog.start()
    await vi.runAllTimersAsync()
    stop()
    source.change([course('courses/py', [{ target: '02', path: 'courses/py/02.md' }])])
    await vi.runAllTimersAsync()
    expect(source.reads()).toBe(1)

    const none = createCoursesCatalog({ index: () => null, subscribeIndex: () => () => undefined })
    const stopNone = none.start()
    await vi.runAllTimersAsync()
    expect(none.version()).toBe(0)
    expect(none.lessonAt('courses/py/01.md')).toBeNull()
    stopNone()
  })
})
