// What the app says of Desenhos before its code is loaded (pt-BR): the module's name, its command,
// its item in "Novo" and in the tree, its waiting lines and what its provider announces. Light: the
// definition and the provider import it; the screens' own texts are in ./strings.

export const drawingsLabels = {
  name: 'Desenhos',
  /** What one is called. */
  kind: 'Desenho',
  newDrawing: 'Novo desenho',
  /** The tree's item on a folder. */
  newHere: 'Novo desenho aqui',
  /** What "Novo" makes, as Início's guide names it. */
  thing: 'um desenho',
  keywords: ['desenho', 'diagrama', 'excalidraw', 'novo', 'criar', 'drawing'],
  loading: 'Carregando os desenhos…',
  loadFailed: 'Não foi possível carregar os desenhos.',
  retry: 'Tentar de novo',
  renameLabel: 'Nome do desenho',
  createFailed: 'Não foi possível criar o desenho.',
  previewFailed: 'Não foi possível mostrar o desenho.',
  recovered: (name: string) => `Alterações recuperadas e salvas no desenho ${name}.`,
  recoveryNeedsYou: (name: string) =>
    `O desenho ${name} tem alterações recuperadas que precisam da sua escolha: abra-o.`,
}
