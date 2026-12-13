import { getModules, reviewSlot, type Place, type ReviewService } from '@/kernel'
import { pathKey } from '@/vault'
import type { StudyStep } from './plan'

// Where a step of Estudar agora is done, and whether a place shows it: each step is done in the
// screen that exists for it, reached by its place. Revisão by its service (`reviewSlot`); a problem
// by the place of its statement, a lesson by its own place, each shown by the module that keeps
// it. No other module is named here: a place's module says what it is about (`pathOf`, `placeOf`).

/** Revisão's service, when its module is on. */
export function reviewService(): ReviewService | null {
  return getModules().slot(reviewSlot).get('queue')?.value ?? null
}

/** Where a step is done; null for an empty step, and for the reviews without Revisão. */
export function stepPlace(step: StudyStep): Place | null {
  switch (step.kind) {
    case 'review':
      return reviewService()?.place(true) ?? null
    case 'problem':
      return { name: 'item', path: `${step.dir}/problem.md` }
    case 'lesson':
      return { name: 'lesson', course: step.dir, lesson: step.target }
    case 'empty':
      return null
  }
}

/** A module's place as its module reads it; null for any other place. */
function moduleRead(place: Place) {
  if (place.name !== 'module') return null
  const location = getModules().byId(place.module)?.route?.location
  if (location === undefined) return null
  return { location, at: location.parse(place.path ?? [], place.query ?? '') }
}

/** Whether `place` (what the focused pane shows) shows the step: Revisão, its problem, its lesson. */
export function showsStep(place: Place | null, step: StudyStep): boolean {
  if (place === null) return false
  switch (step.kind) {
    case 'review':
      return reviewService()?.shows(place) ?? false
    case 'problem': {
      // Its workspace: the module's place about the problem's statement.
      const read = moduleRead(place)
      const shown = read?.location.pathOf?.(read.at) ?? null
      return shown !== null && pathKey(shown) === pathKey(`${step.dir}/problem.md`)
    }
    case 'lesson': {
      const read = moduleRead(place)
      const shown = read?.location.placeOf?.(read.at) ?? null
      return (
        shown?.name === 'lesson' &&
        pathKey(shown.course) === pathKey(step.dir) &&
        shown.lesson === step.target
      )
    }
    case 'empty':
      return false
  }
}
