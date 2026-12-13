import {
  getModules,
  SETTINGS_SECTION_IDS,
  settingsSectionOrder,
  type AnyModule,
  type ScreenTour,
} from '@/kernel'
import type { Route } from '@/app/router'
import { areaCommands, areaLabel, areaOf, navGroups, type AreaId } from '@/app/shell/nav-model'
import { newThings } from '@/app/shell/new-items'
import { guidesStrings, type StepText } from './strings'

// Each area's guide: its steps, in order, each pointing at a part of the screen marked with
// `data-tour="<target>"`. A step without a target is a balloon in the middle of the screen. A step
// marked optional is left out when its part is not on screen (the filters of an empty list); any
// other step whose part is missing (the tree of notes, folded into the phone's menu) is shown in
// the middle instead.

/** The app's own guides, those it has texts for: its areas. */
type CoreTourId = keyof typeof guidesStrings.tours

/**
 * A guide: one of the app's (CoreTourId), a module's (its id, the steps it declares), or one of a
 * module's screens (the id it declares in `tours`).
 */
export type TourId = AreaId

export interface TourStep extends StepText {
  /** The `data-tour` value of the part it points at; null for a balloon in the middle. */
  target: string | null
  /** Left out when its part is not on screen. */
  optional?: boolean
}

export interface Tour {
  id: TourId
  /** The area's name, for the balloon's label. */
  area: string
  steps: readonly TourStep[]
}

type Targets = readonly (string | null | { target: string; optional: true })[]

/** Where each step of each tour points, in the order of its texts in guidesStrings.tours. */
const TARGETS: Record<CoreTourId, Targets> = {
  home: [
    'home-greeting',
    { target: 'home-study', optional: true },
    'home-today',
    'nav',
    'new',
    'help',
  ],
  review: ['review-counts', 'review-start', null, null],
  notes: [
    'notes-tree',
    { target: 'notes-new', optional: true },
    { target: 'notes-list', optional: true },
    null,
    { target: 'notes-more', optional: true },
  ],
  decks: ['decks-library', 'decks-new', 'decks-search', 'decks-more', null],
  settings: [
    'settings-tabs',
    'settings-tab-aparencia',
    'settings-tab-acessibilidade',
    'settings-tab-dados',
  ],
  profile: ['profile-head', 'profile-banner', 'profile-edit', 'profile-goals', 'profile-grid'],
}

/** The app's own guides. */
export const TOUR_IDS = Object.keys(TARGETS) as CoreTourId[]

export function isTourId(value: string): value is CoreTourId {
  return (TOUR_IDS as string[]).includes(value)
}

/** Início's steps on the navigation and on "Novo" name only the areas shown. */
function homeText(target: string | null, text: StepText, hidden: ReadonlySet<string>): StepText {
  if (target === 'nav') {
    const names = navGroups()
      .flatMap((group) => group.items)
      .filter((area) => area !== 'home' && !hidden.has(area))
      .map((area) => areaLabel(area))
    return { ...text, text: guidesStrings.homeAreas(names) }
  }
  if (target === 'new') {
    // What the items of "Novo" make, in its order, without those of the hidden areas.
    const things = newThings(new Set([...hidden].flatMap((area) => areaCommands(area))))
    return { ...text, text: guidesStrings.homeNew(things) }
  }
  return text
}

const NO_AREAS: ReadonlySet<string> = new Set()

/**
 * An area's guide, its texts and its targets together. `hidden`: the areas hidden from the
 * navigation, which Início's guide does not name.
 */
export function tourOf(id: TourId, hidden: ReadonlySet<string> = NO_AREAS): Tour {
  if (!isTourId(id)) {
    // The guide of a module's screen, as it declares it.
    const screen = screenTourById(id)
    if (screen !== null) return { id, area: screen.area, steps: screen.steps }
    // A module's guide as it declares it; a module without one has a guide with nothing to show.
    const definition = getModules().byId(id)
    return { id, area: definition?.label ?? id, steps: definition?.tour?.steps ?? [] }
  }
  const texts = guidesStrings.tours[id]
  const targets = TARGETS[id]
  const steps = texts.map((given, index): TourStep => {
    const target = targets[index] ?? null
    const name = target === null || typeof target === 'string' ? target : target.target
    const text = id === 'home' ? homeText(name, given, hidden) : given
    if (target === null || typeof target === 'string') return { ...text, target }
    return { ...text, target: target.target, optional: true }
  })
  return { id, area: areaLabel(id), steps: id === 'settings' ? withModuleTabs(steps) : steps }
}

const TAB_TARGET = 'settings-tab-'

/**
 * The guide of Configurações with a step on each tab a module adds with one, at its tab's order
 * among the app's (after the app's, and after the steps of the modules before it, on a tie).
 */
function withModuleTabs(steps: readonly TourStep[]): TourStep[] {
  const orders = new Map<string, number>(
    SETTINGS_SECTION_IDS.map((id) => [`${TAB_TARGET}${id}`, settingsSectionOrder(id)]),
  )
  // The steps before the tabs' (the tabs as a whole) stand first.
  const orderOf = (step: TourStep) =>
    (step.target === null ? undefined : orders.get(step.target)) ?? Number.NEGATIVE_INFINITY
  const merged = [...steps]
  for (const { section } of getModules().settingsSections) {
    if (section.tour === undefined) continue
    const target = `${TAB_TARGET}${section.id}`
    orders.set(target, section.order)
    const after = merged.findIndex((other) => orderOf(other) > section.order)
    merged.splice(after === -1 ? merged.length : after, 0, { ...section.tour, target })
  }
  return merged
}

/**
 * The guide of what a route shows: a module's screen's own (a course's), else its area's (a lesson
 * opened for editing is Cursos', a note's is Notas').
 */
export function tourIdFor(route: Route): TourId {
  if (route.name === 'module') {
    const screen = screenTourAt(route)
    if (screen !== null) return screen.id
  }
  return areaOf(route)
}

/** The guide of a module's screen with this id, among the modules in use; null for none. */
function screenTourById(id: string): ScreenTour<unknown> | null {
  for (const definition of getModules().modules) {
    const found = definition.tours?.find((tour) => tour.id === id)
    if (found !== undefined) return found
  }
  return null
}

/** The guide of the module's screen a module route shows (the first whose `at` says so). */
function screenTourAt(
  route: Extract<Route, { name: 'module' }>,
  definition: AnyModule | undefined = getModules().byId(route.module),
): ScreenTour<unknown> | null {
  const location = definition?.route?.location
  if (definition?.tours === undefined || location === undefined) return null
  const here = location.parse(route.path, route.query)
  return definition.tours.find((tour) => tour.at(here)) ?? null
}

/**
 * The area whose guide may start by itself on this route: only an area's own main screen (the
 * list of courses, not a lesson's note; the course screen, which has its own; Revisão before a
 * session, not in one). Null elsewhere: a guide
 * of the list over a lesson would point at parts that are not there.
 */
export function startingArea(route: Route): TourId | null {
  switch (route.name) {
    case 'module': {
      // A module's guide, where its location says (by default, at its empty path).
      // Whether it starts is the location's to say; which guide, the screens' (`tours`).
      const definition = getModules().byId(route.module)
      const location = definition?.route?.location
      if (location === undefined) return null
      const screen = screenTourAt(route, definition)
      if (screen === null && definition?.tour === undefined) return null
      const here = location.startsTour?.(location.parse(route.path, route.query))
      if (!(here ?? route.path.length === 0)) return null
      return screen?.id ?? route.module
    }
    case 'home':
    case 'decks':
    case 'settings':
    case 'profile':
      return route.name
    case 'review':
      return route.start ? null : 'review'
    case 'notes':
      return 'notes'
    case 'note':
      // A note of the person's own, not a lesson, a statement or a post.
      return areaOf(route) === 'notes' ? 'notes' : null
    default:
      return null
  }
}
