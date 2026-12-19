import { contribute, defineModule, fencedBlockSlot, type AnyModule } from '@/kernel'
import { ActivityAccessory } from './accessories'
import { COURSES_ID, coursesLabels as text } from './labels'
import { CoursesProvider } from './provider'

// What stays of Cursos, whose area was removed for good on 2026-12-19 (Fontes took its place in
// the app): the courses in courses/ are the person's files and open as notes (no module keeps the
// folder, so a lesson's link and a roadmap's step lead to the file).
//
// Kept, because the person's notes and history count on them:
// - the activities written in notes and lessons (```quiz, ```exercise, ```card), drawn by the same
//   blocks as before, with their answers recorded in the log as before (Revisão reviews the cards
//   that came from lessons, Questões reads those records);
// - the provider, which those blocks need (the log's records, the status line), and which keeps
//   "Concluir aula" in the palette on a lesson's note.
//
// Same id as the area had: the log's events and what the device keeps under 'courses' stay where
// they were. No route, no place in the navigation: nothing to show of its own.

export const courseActivitiesModule: AnyModule = defineModule({
  id: COURSES_ID,
  label: text.name,
  provider: { Provider: CoursesProvider },
  slots: [
    contribute(fencedBlockSlot, 'quiz', ActivityAccessory),
    contribute(fencedBlockSlot, 'exercise', ActivityAccessory),
    contribute(fencedBlockSlot, 'card', ActivityAccessory),
  ],
})
