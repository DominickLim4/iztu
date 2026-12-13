import type { ModuleRegistry } from '@/kernel'

// When Início shows the first steps: while the device says they are pending (set when the vault
// was created here), until they are dismissed or every step has happened. The steps are the app's
// own and those the modules in use declare (`firstSteps`), each at its order; a step of an area
// hidden from the navigation is left out, and the others do not wait for it.

/** A step as the list holds it, whoever declared it. */
export interface FirstStepEntry {
  /** The app's own id ('note'), or the module's step id. */
  id: string
  /** The area it belongs to: the step goes while that area is hidden. */
  area: string
  /** Its place among the steps, smaller first. */
  order: number
  /** Whether it is the app's own: in a tie of order, the app's comes first. */
  app: boolean
}

/** What the index already says of each step, by id; a step left out is not done. */
export type FirstStepsDone = ReadonlyMap<string, boolean>

/** The app's own steps, at 10, 20, 30… so a module's step can go between (a pack, at 20). */
export const APP_FIRST_STEPS: readonly FirstStepEntry[] = [
  { id: 'note', area: 'notes', order: 10, app: true },
  { id: 'review', area: 'review', order: 30, app: true },
]

/** The ids of the app's own steps: no module may declare one. */
export const APP_FIRST_STEP_IDS: readonly string[] = APP_FIRST_STEPS.map((step) => step.id)

function byOrder(a: FirstStepEntry, b: FirstStepEntry): number {
  if (a.order !== b.order) return a.order - b.order
  if (a.app !== b.app) return a.app ? -1 : 1
  return 0
}

/**
 * Every step, in the order a person new to the app takes them: the app's and those of the modules
 * of `registry` (a module's step belongs to its area), each at its order; a tie keeps the app's
 * first, then the list's order.
 */
export function allFirstSteps(registry: Pick<ModuleRegistry, 'firstSteps'>): FirstStepEntry[] {
  const fromModules = registry.firstSteps.map(({ module, step }) => ({
    id: step.id,
    area: module.id,
    order: step.order,
    app: false,
  }))
  return [...APP_FIRST_STEPS, ...fromModules].sort(byOrder)
}

/** The steps whose area is shown (`hidden`: the ids of the areas hidden from the navigation). */
export function visibleSteps(
  steps: readonly FirstStepEntry[],
  hidden: ReadonlySet<string>,
): FirstStepEntry[] {
  return steps.filter((step) => !hidden.has(step.area))
}

/**
 * Whether the first steps are shown, from what the device store holds for them, the steps shown
 * (visibleSteps) and what the index says is done (null until it has answered: they stay while it
 * reads).
 */
export function firstStepsShown(
  stored: unknown,
  steps: readonly FirstStepEntry[],
  done: FirstStepsDone | null,
): boolean {
  if (stored !== 'pending') return false
  if (steps.length === 0) return false
  if (done === null) return true
  return !steps.every((step) => done.get(step.id) === true)
}
