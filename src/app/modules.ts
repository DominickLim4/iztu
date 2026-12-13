import { blogModule } from '@/features/blog'
import { coursesModule } from '@/features/courses/module'
import { decksModule } from '@/features/decks/module'
import { HOME_BLOCKS } from '@/features/home/blocks'
import { musicModule } from '@/features/music'
import { problemsModule } from '@/features/problems'
import { questionsModule } from '@/features/questions'
import { readingsModule } from '@/features/readings'
import { tasksModule } from '@/features/tasks'
import { tracksModule } from '@/features/tracks'
import { installModules, installNavigation, type AnyModule, type ReservedNames } from '@/kernel'
import { TOUR_IDS } from './guides/tours'
import { APP_SLOT_KEYS } from './note-slots'
import { APP_FIRST_STEP_IDS } from './start/first-steps-model'
import { CORE_SLUGS, appNavigation } from './router'
import { CORE_AREAS, CORE_FOLDERS } from './shell/nav-model'

// The modules the app runs with: a module enters the app with one line here (its `module.ts`,
// which never imports its screen). The shell reads their declarations from the registry. The order
// is the palette's: the modules' commands come in one block, module by module.

export const APP_MODULES: readonly AnyModule[] = [
  // First, so its provider is outermost, where the player's was before it moved (its commands are
  // the provider's: they follow its state).
  musicModule,
  // First of the declared commands: they come where they were before it moved, right after
  // Estudar agora's.
  decksModule,
  // Right after Flashcards', near where they were before it moved.
  tracksModule,
  questionsModule,
  readingsModule,
  blogModule,
  problemsModule,
  // Its commands come right after Problemas', the nearest to where they were before it moved.
  tasksModule,
  // Last: its commands come after Tarefas', where the module block ends.
  coursesModule,
]

/**
 * What the app keeps for itself: the first segments of its own URLs, the ids of its own areas and
 * guides (a module's id is also its area's and its guide's), the ids of Início's own blocks and
 * first steps, and the keys the app fills itself in the notes' slots.
 */
export const RESERVED_NAMES: ReservedNames = {
  slugs: CORE_SLUGS,
  areas: [...new Set<string>([...CORE_AREAS, ...TOUR_IDS])],
  blocks: HOME_BLOCKS,
  slotKeys: APP_SLOT_KEYS,
  folders: CORE_FOLDERS,
  firstSteps: APP_FIRST_STEP_IDS,
}

/**
 * Installs the modules (checked against what the app reserves) and the navigation they move by,
 * before the first render; the returned function takes both away again (tests).
 */
export function startModules(modules: readonly AnyModule[] = APP_MODULES): () => void {
  const undoModules = installModules(modules, RESERVED_NAMES)
  const undoNavigation = installNavigation(appNavigation)
  return () => {
    undoNavigation()
    undoModules()
  }
}
