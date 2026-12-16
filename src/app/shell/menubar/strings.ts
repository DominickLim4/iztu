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
} as const
