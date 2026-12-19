import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { StudyStep } from '@/features/study'
import { showsStep, stepPlace } from '@/features/study/steps'
import { startModules } from './modules'
import { parseHash, placeOfRoute, routeHref, routeOfPlace } from './router'

const hrefOf = (step: StudyStep) => {
  const place = stepPlace(step)
  return place === null ? null : routeHref(routeOfPlace(place))
}
const shows = (address: string, step: StudyStep) =>
  showsStep(placeOfRoute(parseHash(address)), step)

// Where a step of Estudar agora is done, and whether the screen shown is that step: here, a
// problem's step and the reviews' step, by addresses.

let stop: () => void = () => undefined
beforeEach(() => {
  stop = startModules()
})
afterEach(() => {
  stop()
})

const step: StudyStep = {
  kind: 'problem',
  dir: 'problems/Two Sum',
  path: 'problems/Two Sum/problem.md',
  title: 'Soma de dois',
  reason: 'due',
}

describe('a problem’s step of Estudar agora', () => {
  it('is done in the problem’s workspace', () => {
    expect(hrefOf(step)).toBe('#/problems/Two%20Sum')
  })

  it('is shown by its workspace, in any case, and by nothing else', () => {
    expect(shows('#/problems/Two%20Sum', step)).toBe(true)
    expect(shows('#/problems/two%20sum', step)).toBe(true)
    expect(shows('#/problems/Outro', step)).toBe(false)
    expect(shows('#/problems', step)).toBe(false)
    expect(shows('#/notes/problems/Two%20Sum/problem.md', step)).toBe(false)
  })
})

describe('the reviews’ step of Estudar agora', () => {
  const reviews: StudyStep = { kind: 'review', due: 3, fresh: 2 }

  it('is done in Revisão, with a session started at once', () => {
    expect(hrefOf(reviews)).toBe('#/review?comecar')
  })

  it('is shown by Revisão, the queue or the session, and by nothing else', () => {
    expect(shows('#/review', reviews)).toBe(true)
    expect(shows('#/review?comecar', reviews)).toBe(true)
    expect(shows('#/estudar', reviews)).toBe(false)
    expect(shows('#/', reviews)).toBe(false)
    expect(shows('#/flashcards', reviews)).toBe(false)
  })
})

describe('a step with nothing to do', () => {
  it('is done nowhere and shown by nothing', () => {
    const empty: StudyStep = { kind: 'empty', of: 'problem', reason: 'no-problem' }
    expect(hrefOf(empty)).toBeNull()
    expect(shows('#/estudar', empty)).toBe(false)
    expect(showsStep(null, step)).toBe(false)
  })
})
