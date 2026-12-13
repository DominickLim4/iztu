import { BookOpenText, FileUp, GraduationCap } from 'lucide-react'
import {
  contribute,
  defineModule,
  fencedBlockSlot,
  go,
  leanFoldSlot,
  noteAccessorySlot,
  type AnyModule,
} from '@/kernel'
import { ActivityAccessory, CourseFileAccessory, LessonAccessory } from './accessories'
import { topicsFold } from './folds'
import { coursesLabels as text, coursesTours } from './labels'
import {
  COURSES_FOLDER,
  COURSES_ID,
  coursesFound,
  coursesListPlace,
  coursesOfPath,
  coursesOfPlace,
  coursesPlaceOf,
  coursesRecentKey,
  coursesScreen,
  coursesStartsTour,
  formatCourses,
  parseCourses,
  type CoursesLocation,
} from './places'
import { CoursesProvider } from './provider'
import { coursesSubjects } from './subjects'
import { importPackage, newCourse } from './requests'

// Cursos (one folder of courses/ per course) as the app sees it before its screens are loaded:
// where it lives in the address bar and which lessons and courses it shows, its commands, its place
// in the navigation, in "Novo", in the opening and in the menu bar, its two guides, its row in
// Configurações, the provider that keeps what must work without the screens, and what it draws in
// the notes (its activities, a lesson's bar, the way back from course.md). The screens come on
// demand from ./route. This file stays light: it never imports ./index, the screens, ./strings, the
// menu nor the vault's lazy readers.
//
// A course's pane is titled by the area, as before: no `title`. Two panes may show the same course
// (a lesson beside another): no `single`. Its screen shows a course or a lesson, places of the app:
// the one file it shows is a lesson's note, read in its course (`ofPath`, by what the app's catalog
// says of the note), and no location is about a note (no `pathOf`). What a focus session is about
// there, and on a lesson's or a course's note, it says itself (`subjects`).

export { COURSES_ID, type CoursesLocation } from './places'

export const coursesModule: AnyModule = defineModule<CoursesLocation>({
  id: COURSES_ID,
  label: text.name,
  route: {
    location: {
      parse: parseCourses,
      format: formatCourses,
      recentKey: coursesRecentKey,
      startsTour: coursesStartsTour,
      // A course is one screen whatever lesson, section or mode it shows.
      screen: coursesScreen,
      ofPath: coursesOfPath,
      ofPlace: coursesOfPlace,
      placeOf: coursesPlaceOf,
    },
    load: () => import('./route').then((loaded) => ({ Screen: loaded.CoursesRoute })),
    texts: { loading: text.loading, loadFailed: text.loadFailed },
  },
  provider: { Provider: CoursesProvider },
  subjects: coursesSubjects,
  nav: {
    group: 'library',
    order: 20,
    icon: GraduationCap,
    opening: { order: 20, text: text.opening },
  },
  catalog: {
    course: { label: text.found.course, icon: GraduationCap, note: 'course', place: coursesFound },
    lesson: { label: text.found.lesson, icon: BookOpenText, note: 'lesson', place: coursesFound },
  },
  menu: () => import('./menu'),
  commands: [
    {
      id: 'nav.courses',
      title: text.goCourses,
      group: 'navigation',
      area: true,
      keywords: text.keywords['nav.courses'],
      run: () => {
        go(coursesListPlace())
      },
    },
    {
      id: 'courses.new',
      title: text.newCourse,
      area: true,
      keywords: text.keywords['courses.new'],
      run: newCourse,
    },
    {
      // "Importar" of the list of Problemas runs it too.
      id: 'courses.import',
      title: text.importPackage,
      area: true,
      keywords: text.keywords['courses.import'],
      run: importPackage,
    },
  ],
  create: [
    { command: 'courses.new', label: text.newItem, section: 1, order: 40, thing: text.thing },
    { command: 'courses.import', label: text.importItem, section: 1, order: 70, icon: FileUp },
  ],
  // The ids stay 'courses' (the list's) and 'course' (a course's): the guides a device has seen
  // stay seen.
  tour: { steps: coursesTours.list },
  tours: [
    {
      id: 'course',
      area: text.courseArea,
      steps: coursesTours.course,
      at: (location) => location.screen === 'course',
    },
  ],
  settings: [
    {
      id: 'pretest',
      section: 'revisao',
      order: 20,
      title: text.settings.title,
      text: text.settings.text,
      load: () => import('./settings-row').then((loaded) => ({ Row: loaded.PretestSettingRow })),
    },
  ],
  folders: [COURSES_FOLDER],
  slots: [
    contribute(fencedBlockSlot, 'quiz', ActivityAccessory),
    contribute(fencedBlockSlot, 'exercise', ActivityAccessory),
    contribute(fencedBlockSlot, 'card', ActivityAccessory),
    contribute(noteAccessorySlot, 'lesson', LessonAccessory),
    contribute(noteAccessorySlot, 'course', CourseFileAccessory),
    contribute(leanFoldSlot, 'topics', topicsFold),
  ],
})
