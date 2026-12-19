import { contribute, defineModule, fencedBlockSlot, type AnyModule } from '@/kernel'
import { ActivityAccessory } from './accessories'
import { coursesLabels as text } from './labels'
import { COURSES_ID, type CoursesLocation } from './places'
import { CoursesProvider } from './provider'
import { importPackage } from './requests'

// What stays of Cursos now that Fontes took its place in the app (2026-12-19): the area, its
// screens, its place in the navigation, in "Novo", in the opening, in the menu bar, its guides and
// its row in Configurações are gone; the courses in courses/ are the person's files and open as
// notes (no module keeps the folder, so a lesson's link and a roadmap's step lead to the file).
//
// Kept, because other parts of the app and the person's history count on them:
// - the activities written in notes and lessons (```quiz, ```exercise, ```card), drawn by the same
//   blocks as before, with their answers recorded in the log as before (Revisão reviews the cards
//   that came from lessons, Questões and Estudar agora read those records);
// - the provider, which those blocks need (the log's records, the status line) and which keeps
//   "Concluir aula" in the palette on a lesson's note;
// - "Importar curso ou problema", which the list of Problemas runs for its "Importar" (a problem's
//   package comes in by it), out of "Novo".
//
// The full definition stays in ./module, unused by the app, until Cursos' code is removed for good.
// Same id: the log's events and what the device keeps under 'courses' stay where they were.

export const courseActivitiesModule: AnyModule = defineModule<CoursesLocation>({
  id: COURSES_ID,
  label: text.name,
  provider: { Provider: CoursesProvider },
  commands: [
    {
      // "Importar" of the list of Problemas runs it.
      id: 'courses.import',
      title: text.importPackage,
      keywords: text.keywords['courses.import'],
      run: importPackage,
    },
  ],
  slots: [
    contribute(fencedBlockSlot, 'quiz', ActivityAccessory),
    contribute(fencedBlockSlot, 'exercise', ActivityAccessory),
    contribute(fencedBlockSlot, 'card', ActivityAccessory),
  ],
})
