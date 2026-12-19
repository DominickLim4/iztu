import { attentionModule } from '@/features/attention/module'
import { blogModule } from '@/features/blog'
import { boardsModule } from '@/features/boards/module'
import { courseActivitiesModule } from '@/features/courses/activities-module'
import { dayCloseModule } from '@/features/day-close'
import { decksModule } from '@/features/decks/module'
import { drawingsModule } from '@/features/drawings/module'
import { focusModule } from '@/features/focus/module'
import { graphModule } from '@/features/graph'
import { HOME_BLOCKS } from '@/features/home/blocks'
import { interviewModule } from '@/features/interview'
import { musicModule } from '@/features/music'
import { pluginsModule } from '@/features/plugins'
import { problemsModule } from '@/features/problems'
import { profileModule } from '@/features/profile/module'
import { questionsModule } from '@/features/questions'
import { readingsModule } from '@/features/readings'
import { reviewModule } from '@/features/review/module'
import { sourcesModule } from '@/features/sources/module'
import { studyModule } from '@/features/study/module'
import { tasksModule } from '@/features/tasks'
import { tracksModule } from '@/features/tracks'
import { installModules, installNavigation, type AnyModule, type ReservedNames } from '@/kernel'
import { TOUR_IDS } from './guides/tours'
import { APP_SUBJECT_KINDS } from './focus-subject'
import { APP_SLOT_KEYS } from './note-slots'
import { APP_FIRST_STEP_IDS } from './start/first-steps-model'
import { APP_EXTENSIONS, CORE_SLUGS, appNavigation } from './router'
import { CORE_AREAS, CORE_FOLDERS } from './shell/nav-model'

// The modules the app runs with: a module enters the app with one line here (its `module.ts`,
// which never imports its screen). The shell reads their declarations from the registry. The order
// is the palette's: the modules' commands come in one block, module by module.

export const APP_MODULES: readonly AnyModule[] = [
  // First, so its provider is outermost, where its host was before it moved (outside every module's
  // provider): its commands are the provider's, follow its state and come after theirs, as before.
  attentionModule,
  // Next, so its provider is the outermost after Atenção's, where the player's was before it moved
  // (its commands are the provider's: they follow its state).
  musicModule,
  // Its provider makes the timer, outside the others, where its host was before it moved; its
  // commands are the provider's and come when the timer's code arrives, as before.
  focusModule,
  // Its provider is next, the outermost after those two (its host was outside every module's before
  // it moved); its command comes first of the declared ones, under "Navegação" right after Notas',
  // as before. No place in the navigation: its way in is the one outside the groups (its chip).
  profileModule,
  // Its command comes right after Perfil's, where the shell registered it before it moved (right
  // before the modules' block). No place in the navigation: it belongs to Início.
  studyModule,
  // Its commands come right after Estudar agora's, as before. Its area stands in Hoje by its order.
  reviewModule,
  // Its command comes right after Revisão's, the nearest to where it was before it moved (under
  // Notas, where it stays). No place in the navigation: its drawings are listed among the notes.
  drawingsModule,
  // Then Flashcards', where they were before it moved (right after Desenhos').
  decksModule,
  // Right after Flashcards', near where they were before it moved.
  tracksModule,
  questionsModule,
  readingsModule,
  blogModule,
  problemsModule,
  // Its commands come right after Problemas', the nearest to where they were before it moved.
  tasksModule,
  // Fontes (2026-12-19): in Biblioteca where Cursos was, its commands where Cursos' were.
  sourcesModule,
  // What stays of Cursos since its area went (2026-12-19): the activities written in notes (quiz,
  // exercise, card) and "Concluir aula" on a lesson's note. No area, no screen.
  courseActivitiesModule,
  graphModule,
  // Entrevistas (M6): its commands come after Cursos', at the end of the modules' block.
  interviewModule,
  // Quadros: its commands come after Entrevistas', at the end of the modules' block.
  boardsModule,
  // Plugins: its provider starts the plugins that are on once the app is idle; its commands (the
  // plugins', registered as they start) come after the other modules'.
  pluginsModule,
  // Last, so its provider is innermost: its command registers right after the shell's own, under
  // Início with "Organizar Início", where it was before it moved.
  dayCloseModule,
]

/** The kind of catalog entry the app shows itself: a note (the palette's own rows). */
const APP_CATALOG_KINDS: readonly string[] = ['note']

/**
 * What the app keeps for itself: the first segments of its own URLs, the ids of its own areas and
 * guides (a module's id is also its area's and its guide's), the ids of Início's own blocks and
 * first steps, the keys the app fills itself in the notes' slots, the extension of the files it
 * opens itself (notes), the kind of catalog entry and of focus subject it gives itself (a note) and its areas a module
 * with no place in the navigation may belong to (Início, for Estudar agora). Also the blocks
 * that were Início's own before a module took them over, each with the module it goes to:
 * arrangements saved in the vault keep them by these ids.
 */
export const RESERVED_NAMES: ReservedNames = {
  slugs: CORE_SLUGS,
  areas: [...new Set<string>([...CORE_AREAS, ...TOUR_IDS])],
  blocks: HOME_BLOCKS,
  inheritedBlocks: { 'study-now': studyModule.id, 'close-day': dayCloseModule.id },
  extensions: APP_EXTENSIONS,
  slotKeys: APP_SLOT_KEYS,
  folders: CORE_FOLDERS,
  catalogKinds: APP_CATALOG_KINDS,
  firstSteps: APP_FIRST_STEP_IDS,
  subjects: APP_SUBJECT_KINDS,
  parentAreas: CORE_AREAS,
}

/**
 * Installs the modules (checked against what the app reserves) and the navigation they move by,
 * before the first render; the returned function takes both away again (tests).
 */
export function startModules(
  modules: readonly AnyModule[] = APP_MODULES,
  reserved: ReservedNames = RESERVED_NAMES,
): () => void {
  const undoModules = installModules(modules, reserved)
  const undoNavigation = installNavigation(appNavigation)
  return () => {
    undoNavigation()
    undoModules()
  }
}
