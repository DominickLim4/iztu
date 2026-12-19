// What the app shows of the activities' module before their code is loaded: its id, its name (the
// palette's group of "Concluir aula"), that command, and what is said when a lesson is done or a
// link leads nowhere. Small on purpose: the first load carries it, never the activities' own
// texts (./strings).

/**
 * The module's id. It stays 'courses', the id of the area Cursos was until 2026-12-19: the log's
 * events ('activity', 'lesson-done') and what the device keeps (an exercise's code) stay where
 * they were.
 */
export const COURSES_ID = 'courses'

export const coursesLabels = {
  name: 'Aulas',
  concludeLesson: 'Concluir aula',
  /** The words the palette also finds each command by, by its id. */
  keywords: {
    'courses.conclude': ['concluir', 'aula', 'terminar', 'lesson'],
  },
  loadFailed: 'Não foi possível carregar as atividades.',
  lessonDone: (title: string) => `Aula “${title}” concluída.`,
  lessonDoneQueued:
    'Aula concluída. O registro ficou neste aparelho e vai para seus dados em seguida.',
  recordFailed: 'Não foi possível registrar. Tente de novo.',
  linkMissing: (target: string) => `Nenhuma nota chamada “${target}”.`,
}
