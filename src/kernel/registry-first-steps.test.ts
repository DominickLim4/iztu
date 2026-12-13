import { describe, expect, it } from 'vitest'
import type { VaultIndex } from '@/vault'
import { defineModule, type AnyModule, type CommandSpec, type FirstStepSpec } from './module'
import { createModuleRegistry } from './registry'

// The steps a module adds to Início's first steps, as the registry checks them: each a step of the
// module's own, at an order no other module's step has, running one of the module's commands.

const NONE = { slugs: [], areas: [] }

function step(id: string, overrides: Partial<FirstStepSpec> = {}): FirstStepSpec {
  const module = id.split('-')[0] ?? id
  return {
    id,
    label: `Passo ${id}`,
    order: 20,
    command: `${module}.new`,
    done: () => Promise.resolve(false),
    ...overrides,
  }
}

function command(id: string): CommandSpec<unknown> {
  return { id, title: id, run: () => undefined }
}

function withSteps(id: string, steps: readonly FirstStepSpec[]): AnyModule {
  return defineModule({ id, label: id, commands: [command(`${id}.new`)], firstSteps: steps })
}

describe('first steps in the registry', () => {
  it('has none for a set that declares none', () => {
    expect(createModuleRegistry([withSteps('decks', [])], NONE).firstSteps).toEqual([])
  })

  it('keeps them in the order of the module list, each module in its declared order', () => {
    const decks = withSteps('decks', [step('decks', { order: 20 }), step('decks-b', { order: 5 })])
    const quiet = defineModule({ id: 'quiet', label: 'quiet' })
    const blog = withSteps('blog', [step('blog', { order: 40 })])

    const registry = createModuleRegistry([blog, quiet, decks], NONE)

    expect(registry.firstSteps.map(({ module, step: given }) => [module.id, given.id])).toEqual([
      ['blog', 'blog'],
      ['decks', 'decks'],
      ['decks', 'decks-b'],
    ])
    expect(registry.firstSteps[0]?.module).toBe(blog)
    expect(Object.isFrozen(registry.firstSteps)).toBe(true)
  })

  it('refuses an id that is not the module’s nor starts with "<module>-"', () => {
    for (const id of ['', 'deck', 'Decks', 'decks-', 'blog', 'decksx', 'decks_a']) {
      expect(() => createModuleRegistry([withSteps('decks', [step(id)])], NONE)).toThrow(
        `module "decks": the first step "${id}" must be "decks" or "decks-<name>"`,
      )
    }
  })

  it('refuses an id given twice, within a module or across modules', () => {
    expect(() =>
      createModuleRegistry(
        [withSteps('decks', [step('decks-a'), step('decks-a', { order: 30 })])],
        NONE,
      ),
    ).toThrow('module "decks": the first step "decks-a" is declared twice')
    // A module called "decks-a" owns "decks-a" too.
    expect(() =>
      createModuleRegistry(
        [
          withSteps('decks', [step('decks-a')]),
          withSteps('decks-a', [step('decks-a', { order: 30 })]),
        ],
        NONE,
      ),
    ).toThrow('module "decks-a": the first step "decks-a" is taken by "decks"')
  })

  it('refuses one of the app’s own steps', () => {
    const note = defineModule({
      id: 'note',
      label: 'note',
      commands: [command('note.new')],
      firstSteps: [step('note', { command: 'note.new' })],
    })
    expect(() => createModuleRegistry([note], { ...NONE, firstSteps: ['note', 'review'] })).toThrow(
      'module "note": the first step "note" is one of the app’s',
    )
  })

  it('refuses an order that is not a finite number, or that another module’s step has', () => {
    for (const order of [Number.NaN, Number.POSITIVE_INFINITY, '20' as unknown as number]) {
      expect(() =>
        createModuleRegistry([withSteps('decks', [step('decks', { order })])], NONE),
      ).toThrow('module "decks": the first step "decks" needs a finite order')
    }
    expect(() =>
      createModuleRegistry(
        [
          withSteps('decks', [step('decks', { order: 25 })]),
          withSteps('blog', [step('blog', { order: 25 })]),
        ],
        NONE,
      ),
    ).toThrow('module "blog": the order 25 of the first steps is taken by "decks"')
  })

  it('refuses a step without a label', () => {
    expect(() =>
      createModuleRegistry([withSteps('decks', [step('decks', { label: '  ' })])], NONE),
    ).toThrow('module "decks": the first step "decks" needs a label')
  })

  it('refuses a step whose command is not one of the module’s', () => {
    expect(() =>
      createModuleRegistry([withSteps('decks', [step('decks', { command: 'notes.new' })])], NONE),
    ).toThrow(
      'module "decks": the first step "decks" runs "notes.new", which is not a command of this module',
    )
  })

  it('hands the step what it reads its state from', async () => {
    const read: string[] = []
    const index = {
      noteList: () => {
        read.push('noteList')
        return Promise.resolve([])
      },
    } as unknown as VaultIndex
    const decks = withSteps('decks', [
      step('decks', {
        done: async (given) => (await given.noteList()).length === 0,
      }),
    ])
    const [entry] = createModuleRegistry([decks], NONE).firstSteps
    expect(await entry?.step.done(index)).toBe(true)
    expect(read).toEqual(['noteList'])
  })
})
