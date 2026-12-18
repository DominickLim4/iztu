// What the app says of Quadros before its code is loaded (pt-BR): the area's name, its commands,
// its item in "Novo" and in the tree, its guide and the shell's waiting lines for its screen.
// Light: the definition imports it; everything the screens say is in ./strings.

export const boardsLabels = {
  name: 'Quadros',
  /** What one is called. */
  kind: 'Quadro',
  newBoard: 'Novo quadro',
  /** The tree's item on a folder. */
  newHere: 'Novo quadro aqui',
  /** What "Novo" makes, as Início's guide names it. */
  thing: 'um quadro',
  goBoards: 'Ir para Quadros',
  /** What the area is for, in the opening's list of areas. */
  about: 'Junte ideias em post-its, ligue com setas e organize numa tela livre.',
  keywords: ['post-it', 'canvas', 'brainstorm', 'ideias'],
  tour: {
    list: {
      title: 'Seus quadros',
      text: 'Todos os quadros do cofre, de qualquer pasta, o mais recente primeiro. Cada um abre aqui ou ao lado de uma nota.',
    },
    create: {
      title: 'Novo quadro',
      text: 'Começa um quadro vazio na pasta Quadros. Na árvore de notas, “Novo quadro aqui” cria um na pasta que você escolher.',
    },
    file: {
      title: 'Um arquivo seu',
      text: 'Cada quadro é um arquivo .canvas, o formato que o Obsidian também abre. Mudanças feitas em outro aparelho se juntam às suas.',
    },
  },
  loading: 'Carregando os quadros…',
  loadFailed: 'Não foi possível carregar os quadros.',
  createFailed: 'Não foi possível criar o quadro.',
}
