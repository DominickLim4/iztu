import { describe, expect, it } from 'vitest'
import { createModuleRegistry, defineModule, type FirstStepSpec } from '@/kernel'
import {
  APP_FIRST_STEPS,
  allFirstSteps,
  firstStepsShown,
  visibleSteps,
  type FirstStepEntry,
} from './first-steps-model'

const ids = (steps: readonly FirstStepEntry[]) => steps.map((step) => step.id)
const done = (entries: Record<string, boolean>) => new Map(Object.entries(entries))

const step = (id: string, order: number): FirstStepSpec => ({
  id,
  label: id,
  order,
  command: `${id}.new`,
  done: () => Promise.resolve(false),
})
const module = (id: string, ...steps: FirstStepSpec[]) =>
  defineModule({
    id,
    label: id,
    commands: [{ id: `${id}.new`, title: id, run: () => undefined }],
    firstSteps: steps,
  })
const NONE = { slugs: [], areas: [] }

/** The steps of Revisão and Flashcards, as they declare them: a pack at 20, a review at 30. */
const LEARNING = [module('decks', step('decks', 20)), module('review', step('review', 30))]

/** The app's step and the modules': a note, a pack, a review. */
const withPack = allFirstSteps(createModuleRegistry(LEARNING, NONE))

describe('firstStepsShown', () => {
  const none = done({ note: false, decks: false, review: false })

  it('shows the steps only while the device says they are pending', () => {
    expect(firstStepsShown('pending', withPack, none)).toBe(true)
    expect(firstStepsShown('dismissed', withPack, none)).toBe(false)
    expect(firstStepsShown(undefined, withPack, none)).toBe(false)
    expect(firstStepsShown('done', withPack, none)).toBe(false)
  })

  it('keeps them while the index has not said what is done yet', () => {
    expect(firstStepsShown('pending', withPack, null)).toBe(true)
  })

  it('keeps them while some step is left, or not said', () => {
    expect(
      firstStepsShown('pending', withPack, done({ note: true, decks: true, review: false })),
    ).toBe(true)
    expect(firstStepsShown('pending', withPack, done({ note: true, review: true }))).toBe(true)
  })

  it('takes them away once every step happened', () => {
    expect(
      firstStepsShown('pending', withPack, done({ note: true, decks: true, review: true })),
    ).toBe(false)
  })
})

describe('first steps of hidden areas', () => {
  it('leaves out the step of an area hidden from the navigation', () => {
    expect(ids(visibleSteps(withPack, new Set()))).toEqual(['note', 'decks', 'review'])
    expect(ids(visibleSteps(withPack, new Set(['decks'])))).toEqual(['note', 'review'])
    expect(ids(visibleSteps(withPack, new Set(['notes', 'review', 'blog'])))).toEqual(['decks'])
  })

  it('does not wait for a hidden step: the others done, they go', () => {
    const shown = visibleSteps(withPack, new Set(['decks']))
    expect(firstStepsShown('pending', shown, done({ note: true }))).toBe(true)
    expect(
      firstStepsShown('pending', shown, done({ note: true, decks: false, review: true })),
    ).toBe(false)
  })

  it('shows nothing when every step is of a hidden area', () => {
    const shown = visibleSteps(withPack, new Set(['notes', 'decks', 'review']))
    expect(firstStepsShown('pending', shown, null)).toBe(false)
  })
})

describe('the steps of the app and of the modules', () => {
  it('are the app’s one alone without modules: a note', () => {
    expect(APP_FIRST_STEPS.map(({ id, area, order }) => [id, area, order])).toEqual([
      ['note', 'notes', 10],
    ])
    expect(ids(allFirstSteps(createModuleRegistry([], NONE)))).toEqual(['note'])
  })

  it('come at their order among the app’s, a tie after the app’s, then in list order', () => {
    const registry = createModuleRegistry(
      [
        module('sonda', step('sonda', 25)),
        module('blog', step('blog', 10)),
        module('a', step('a', 5)),
        ...LEARNING,
      ],
      NONE,
    )
    expect(allFirstSteps(registry).map(({ id, area, app }) => [id, area, app])).toEqual([
      ['a', 'a', false],
      ['note', 'notes', true],
      ['blog', 'blog', false],
      ['decks', 'decks', false],
      ['sonda', 'sonda', false],
      ['review', 'review', false],
    ])
  })

  it('go with their module’s area, and the others do not wait for them', () => {
    const registry = createModuleRegistry([...LEARNING, module('sonda', step('sonda', 25))], NONE)
    const shown = visibleSteps(allFirstSteps(registry), new Set(['sonda']))
    expect(ids(shown)).toEqual(['note', 'decks', 'review'])
    expect(firstStepsShown('pending', shown, done({ note: true, decks: true, review: true }))).toBe(
      false,
    )
    // Shown, the module's step is waited for like any other.
    const all = visibleSteps(allFirstSteps(registry), new Set())
    expect(firstStepsShown('pending', all, done({ note: true, decks: true, review: true }))).toBe(
      true,
    )
  })
})
