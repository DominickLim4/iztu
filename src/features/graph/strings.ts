// The texts of Grafo's screen, loaded with it.

const notes = (n: number) => (n === 1 ? '1 nota' : `${n.toLocaleString('pt-BR')} notas`)
const links = (n: number) => (n === 1 ? '1 ligação' : `${n.toLocaleString('pt-BR')} ligações`)

export const graphStrings = {
  title: 'Grafo',
  /** The button in every note's header (also the command's name, in ./labels). */
  noteGraph: 'Ver o grafo desta nota',
  localTitle: (note: string) => `Grafo de ${note}`,
  notes,
  links,
  /** The line under the title, and what a screen reader hears of the drawing. */
  summary: (n: number, m: number, loose: number) =>
    loose === 0
      ? `${notes(n)} e ${links(m)}`
      : `${notes(n)} e ${links(m)}, ${loose === 1 ? '1 solta' : `${String(loose)} soltas`}`,
  ofTotal: (total: number) => `de ${notes(total)} no total`,
  search: 'Destacar notas',
  searchPlaceholder: 'Destacar notas…',
  found: (n: number) =>
    n === 0
      ? 'Nenhuma nota com esse nome'
      : n === 1
        ? '1 nota destacada'
        : `${String(n)} notas destacadas`,
  view: 'Mostrar como',
  asGraph: 'Grafo',
  asList: 'Lista',
  filters: 'Filtros',
  filtersActive: (n: number) => `Filtros (${String(n)})`,
  filtersTitle: 'Filtros do grafo',
  folder: 'Pasta',
  allFolders: 'Todas as pastas',
  tag: 'Etiqueta',
  allTags: 'Todas as etiquetas',
  depth: 'Vizinhas até',
  depthHint: 'Com uma pasta ou etiqueta, mostra também as notas ligadas a elas.',
  depthOption: (n: number) =>
    n === 0 ? 'Nenhuma' : n === 1 ? '1 ligação' : `${String(n)} ligações`,
  localDepth: 'Distância',
  localDepthOption: (n: number) => (n === 1 ? 'Vizinhas' : 'Vizinhas das vizinhas'),
  orphans: 'Notas soltas',
  orphansText: 'Notas sem nenhuma ligação.',
  areas: 'Cursos e roadmaps',
  areasText: 'As aulas, os cursos e os roadmaps entre as notas.',
  physics: 'Física',
  physicsText: 'As notas se acomodam na esfera enquanto você olha.',
  physicsReduced: 'Com movimento reduzido, a física só liga aqui.',
  resetFilters: 'Limpar filtros',
  whole: 'Abrir o grafo inteiro',
  zoomIn: 'Aproximar',
  zoomOut: 'Afastar',
  fit: 'Ajustar à tela',
  legend: 'Legenda',
  legendNote: 'Nota',
  legendCourse: 'Curso ou aula',
  legendRoadmap: 'Roadmap',
  legendCurrent: 'Esta nota',
  canvas: 'Grafo das notas',
  canvasRole: 'grafo',
  canvasLocal: (note: string) => `Grafo de ${note}`,
  keys: 'Setas andam entre vizinhas, Enter abre a nota, Tab chega ao cartão dela e Esc o fecha; + e − aproximam e afastam, 0 ajusta à tela.',
  focusNode: (label: string, degree: number, near: readonly string[]) => {
    const linked = degree === 0 ? 'sem ligações' : links(degree)
    const listed = near.slice(0, 5).join(', ')
    const more = near.length > 5 ? ` e mais ${String(near.length - 5)}` : ''
    return near.length === 0 ? `${label}, ${linked}.` : `${label}, ${linked}: ${listed}${more}.`
  },
  noNeighbour: 'Nenhuma vizinha para esse lado.',
  // The card of the note chosen.
  kindNote: 'Nota',
  kindCourse: 'Curso',
  kindLesson: 'Aula',
  kindRoadmap: 'Roadmap',
  cardLinks: (n: number) => (n === 0 ? 'Sem ligações' : links(n)),
  cardFolder: 'Pasta',
  cardRoot: 'Fora de pastas',
  cardUpdated: 'Atualizada',
  cardLinked: 'Ligada a',
  cardMore: (n: number) => `e mais ${String(n)}`,
  cardTags: 'Etiquetas',
  cardOpen: 'Abrir nota',
  cardClose: 'Fechar',
  updatedOn: (time: number) =>
    new Date(time).toLocaleString('pt-BR', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
  loading: 'Lendo as notas…',
  building: (done: number, total: number) =>
    `Lendo as notas (${String(done)} de ${String(total)})…`,
  laying: 'Organizando o grafo…',
  failed: 'Não foi possível ler o grafo.',
  retry: 'Tentar de novo',
  emptyVault: 'Escreva notas e ligue umas às outras com [[ ]] para ver o mapa delas aqui.',
  emptyFiltered: 'Nenhuma nota passa por esses filtros.',
  missing: 'Essa nota não existe mais, ou ainda não foi lida.',
  // The list.
  listTitle: 'Notas e ligações',
  listLinks: (n: number) => (n === 0 ? 'Sem ligações' : links(n)),
  /** After the count of a note's links, for a screen reader: whose they are. */
  listLinksOf: (label: string) => ` de ${label}`,
  listMore: (n: number) => `Mostrar mais ${String(n)}`,
  listShown: (shown: number, total: number) => `Mostrando ${String(shown)} de ${String(total)}`,
}
