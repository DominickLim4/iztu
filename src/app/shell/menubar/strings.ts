// The words of the menu bar's menus, loaded with them (not in the first load).

export const menubarStrings = {
  label: 'Áreas',
  /** A group shown as one menu: the right-click on its areas and on it, and its menu's end. */
  foldGroup: (group: string) => `Recolher o grupo ${group}`,
  unfoldGroup: (group: string) => `Mostrar ${group} na barra`,
  loading: 'Lendo…',
  seeAll: (n: number) => `Ver todos (${n.toLocaleString('pt-BR')})…`,
  home: 'Início',
  daily: 'Nota de hoje',
  myNotes: 'Minhas notas',
  recent: 'Recentes',
  allNotes: 'Todas as notas recentes',
  noNotes: 'Nenhuma nota ainda',
  noCourses: 'Nenhum curso ainda',
  noCategory: 'Sem categoria',
  nextLesson: 'Próxima aula',
  lessons: 'Aulas',
  allDone: 'Todas as aulas concluídas',
  noLessons: 'O sumário ainda não tem aulas',
  lessonDone: 'concluída',
  lessonPending: 'a gerar',
  openCourse: 'Ver o curso inteiro…',
  progress: (done: number, total: number) =>
    `${done.toLocaleString('pt-BR')}/${total.toLocaleString('pt-BR')}`,
  progressSpoken: (label: string, done: number, total: number) =>
    `${label}, ${done.toLocaleString('pt-BR')} de ${total.toLocaleString('pt-BR')}`,
} as const
