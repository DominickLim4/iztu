// Configurações › Dados › Conteúdo de turma: loaded with the panel, never with the first page.

export const mountsStrings = {
  title: 'Conteúdo de turma',
  text: 'Cursos e questões que chegaram neste aparelho para estudar, só para leitura. Não fazem parte do seu cofre: não entram na exportação nem nas cópias.',
  listLabel: 'Conteúdo de turma neste aparelho',
  meta: (publication: number, files: string, size: string, date: string) =>
    `Publicação ${String(publication)} · ${files} · ${size} · desde ${date}`,
  file: 'arquivo',
  files: 'arquivos',
  remove: 'Remover',
  removeLabel: (folder: string) => `Remover “${folder}” deste aparelho`,
  conflict: {
    vault: (path: string) =>
      `“${path}” não aparece: você já tem uma pasta com esse nome, e a sua fica.`,
    mount: (path: string) => `“${path}” não aparece: outro conteúdo de turma já usa esse nome.`,
    name: 'Não aparece: o nome da pasta não serve para o cofre.',
    files: (count: number) =>
      count === 1
        ? '1 arquivo não aparece: o nome ou o lugar dele não seguem o formato do cofre.'
        : `${String(count)} arquivos não aparecem: o nome ou o lugar deles não seguem o formato do cofre.`,
  },
  removeDialog: {
    title: (folder: string) => `Remover “${folder}” deste aparelho?`,
    body: 'Os cursos e as questões que vieram dele saem do app neste aparelho. Seu progresso, marcas e comentários ficam nos seus dados, e nada do seu cofre muda.',
    action: 'Remover',
  },
  removed: (folder: string) => `“${folder}” saiu deste aparelho.`,
  removeFailed: 'Não deu para remover agora; nada mudou. Tente de novo.',
  readFailed:
    'Não deu para ler o conteúdo de turma deste aparelho. Feche Configurações e abra Dados de novo.',
} as const
