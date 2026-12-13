import { describe, expect, it } from 'vitest'
import type { VaultIndex } from '@/vault'
import { defineModule, type AnyModule, type GreetingPartSpec } from './module'
import { createModuleRegistry } from './registry'

// The parts a module adds to Início's greeting, as the registry checks them: each a part of the
// module's own, at an order no other part has, handed to Início in the order of the sentence.

const NONE = { slugs: [], areas: [] }

function part(id: string, overrides: Partial<GreetingPartSpec> = {}): GreetingPartSpec {
  return {
    id,
    order: 20,
    read: () => Promise.resolve({ count: 0, text: '' }),
    ...overrides,
  }
}

function withParts(id: string, parts: readonly GreetingPartSpec[]): AnyModule {
  return defineModule({ id, label: id, greeting: parts })
}

describe('greeting parts in the registry', () => {
  it('has none for a set that declares none', () => {
    const quiet = defineModule({ id: 'quiet', label: 'quiet' })
    expect(createModuleRegistry([quiet, withParts('tasks', [])], NONE).greeting).toEqual([])
  })

  it('hands them in the order of the sentence, whatever the order of the list', () => {
    const tasks = withParts('tasks', [part('tasks', { order: 10 })])
    const review = withParts('review', [
      part('review', { order: 20 }),
      part('review-late', { order: 5 }),
    ])

    const registry = createModuleRegistry([review, tasks], NONE)

    expect(registry.greeting.map(({ module, part: given }) => [module.id, given.id])).toEqual([
      ['review', 'review-late'],
      ['tasks', 'tasks'],
      ['review', 'review'],
    ])
    expect(registry.greeting[1]?.module).toBe(tasks)
    expect(Object.isFrozen(registry.greeting)).toBe(true)
  })

  it('refuses an id that is not the module’s nor starts with "<module>-"', () => {
    for (const id of ['', 'task', 'Tasks', 'tasks-', 'review', 'tasksx', 'tasks_a']) {
      expect(() => createModuleRegistry([withParts('tasks', [part(id)])], NONE)).toThrow(
        `module "tasks": the greeting part "${id}" must be "tasks" or "tasks-<name>"`,
      )
    }
  })

  it('refuses an id given twice, within a module or across modules', () => {
    expect(() =>
      createModuleRegistry(
        [withParts('tasks', [part('tasks-a'), part('tasks-a', { order: 30 })])],
        NONE,
      ),
    ).toThrow('module "tasks": the greeting part "tasks-a" is declared twice')
    // A module called "tasks-a" owns "tasks-a" too.
    expect(() =>
      createModuleRegistry(
        [
          withParts('tasks', [part('tasks-a')]),
          withParts('tasks-a', [part('tasks-a', { order: 30 })]),
        ],
        NONE,
      ),
    ).toThrow('module "tasks-a": the greeting part "tasks-a" is taken by "tasks"')
  })

  it('refuses an order that is not a finite number, or that another part has', () => {
    for (const order of [Number.NaN, Number.NEGATIVE_INFINITY, '10' as unknown as number]) {
      expect(() =>
        createModuleRegistry([withParts('tasks', [part('tasks', { order })])], NONE),
      ).toThrow('module "tasks": the greeting part "tasks" needs a finite order')
    }
    expect(() =>
      createModuleRegistry(
        [
          withParts('tasks', [part('tasks', { order: 15 })]),
          withParts('review', [part('review', { order: 15 })]),
        ],
        NONE,
      ),
    ).toThrow('module "review": the order 15 of the greeting is taken by "tasks"')
    expect(() =>
      createModuleRegistry(
        [withParts('tasks', [part('tasks', { order: 15 }), part('tasks-b', { order: 15 })])],
        NONE,
      ),
    ).toThrow('module "tasks": the order 15 of the greeting is taken by "tasks"')
  })

  it('hands the part what it reads its count from: the index and the day', async () => {
    const asked: string[] = []
    const index = {
      noteList: () => {
        asked.push('noteList')
        return Promise.resolve([{}, {}])
      },
    } as unknown as VaultIndex
    const tasks = withParts('tasks', [
      part('tasks', {
        read: async (given, today) => {
          const count = (await given.noteList()).length
          return { count, text: `${String(count)} em ${today}` }
        },
      }),
    ])
    const [entry] = createModuleRegistry([tasks], NONE).greeting
    expect(await entry?.part.read(index, '2026-12-13')).toEqual({
      count: 2,
      text: '2 em 2026-12-13',
    })
    expect(asked).toEqual(['noteList'])
  })
})
