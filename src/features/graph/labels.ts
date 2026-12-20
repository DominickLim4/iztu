// What the app shows of Grafo before its screen is loaded: its name, its commands and its guide.
// Small on purpose: the first load carries it (through ./module), never the screen's texts
// (./strings).
export const graphLabels = {
  name: 'Grafo',
  /** What the area is for, in the opening's list of areas. */
  about: 'Veja como suas notas se ligam umas às outras.',
  goGraph: 'Abrir o grafo das notas',
  noteGraph: 'Ver o grafo desta nota',
  tour: {
    map: {
      title: 'O mapa das notas',
      text: 'Cada ponto é uma nota. Aponte para ver as ligações, clique para escolher, arraste para girar.',
    },
    filters: {
      title: 'Filtros',
      text: 'Escolha pasta, etiqueta e o que mostrar, e ligue a física.',
    },
    list: {
      title: 'Em lista',
      text: 'As mesmas notas e ligações, em texto. No desenho, as setas andam entre vizinhas.',
    },
  },
  loading: 'Carregando o grafo…',
  loadFailed: 'Não foi possível carregar o grafo.',
}
