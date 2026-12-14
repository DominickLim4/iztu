// The words of the tree of files and of a note's menu in it: the sidebar draws them from the
// first load, so they live apart from the rest of the notes' words (./strings, which comes with
// the notes' screens).

const plural = (count: number, one: string, many: string) =>
  count === 1 ? `1 ${one}` : `${count.toLocaleString('pt-BR')} ${many}`

export const filesStrings = {
  heading: { notes: 'Minhas notas', all: 'Todos os arquivos' },
  treeLabel: { notes: 'Minhas notas', all: 'Todos os arquivos' },
  options: (heading: string) => `Opções de ${heading}`,
  view: {
    label: 'Mostrar',
    notes: 'Minhas notas',
    notesHint: 'Notas, diário e desenhos',
    all: 'Todos os arquivos',
    allHint: 'Tudo o que está guardado, com cursos, problemas, roadmaps e anexos',
  },
  fixed: { daily: 'Diário', drawings: 'Desenhos', readings: 'Leituras' },
  collapseAll: 'Recolher pastas',
  newFolder: 'Nova pasta',
  openTrash: 'Abrir lixeira',
  root: 'Pasta principal',
  emptyNotes: 'Suas notas e desenhos aparecem aqui.',
  emptyVault: 'Ainda não há nada guardado.',
  emptyVaultAction: 'Criar a primeira nota',
  emptyFolder: 'Pasta vazia',
  /** Beside the tree's heading while the vault is read; `scanning` is what is said. */
  reading: 'Lendo…',
  scanning: (done: number, total: number) =>
    total === 0
      ? 'Lendo seus dados…'
      : `Lendo seus dados: ${done.toLocaleString('pt-BR')} de ${total.toLocaleString('pt-BR')} notas`,
  indexFailed: 'Não foi possível ler seus dados.',
  indexFailedDetail: (detail: string) => `Detalhe: ${detail}`,
  rebuild: 'Reconstruir',
  issue: {
    unreadable: 'Não foi possível ler esta nota; ela fica fora da busca e das menções.',
    'too-large':
      'Nota grande demais para a busca: aparece pelo título, mas o texto não entra na busca.',
    frontmatter:
      'O cabeçalho desta nota está escrito de um jeito que o app não entende; o texto entrou na busca mesmo assim.',
  },
  kind: {
    dir: 'pasta',
    note: 'nota',
    file: 'arquivo',
  },
  newNoteName: 'Nome da nova nota',
  newFolderName: 'Nome da nova pasta',
  renameLabel: (name: string) => `Novo nome para ${name}`,
  savesAs: (fileName: string) => `Vai ficar ${fileName}`,
  /** Under a note's name that a file name cannot hold: the title stays as typed. */
  noteSavesAs: (fileName: string) => `O título fica assim; o arquivo vai se chamar ${fileName}`,
  nameEmpty: 'Escreva um nome.',
  nameUnusable:
    'Esse nome não tem nenhum caractere que um arquivo possa ter. Use letras ou números.',
  menu: {
    label: (name: string) => `Ações de ${name}`,
    open: 'Abrir',
    openBackground: 'Abrir em nova aba',
    openBeside: 'Abrir ao lado',
    newNote: 'Nova nota aqui',
    newFolder: 'Nova pasta aqui',
    rename: 'Renomear',
    move: 'Mover para…',
    delete: 'Mover para a lixeira',
  },
  move: {
    title: (name: string) => `Mover ${name}`,
    description: 'Escolha a pasta de destino. Os links para o que for movido continuam valendo.',
    filter: 'Buscar pasta…',
    empty: 'Nenhuma pasta com esse nome.',
    here: 'pasta atual',
  },
  drag: {
    hint: 'Solte numa pasta para mover',
  },
  status: {
    renamed: (from: string, to: string) => `${from} agora se chama ${to}.`,
    moved: (name: string, folder: string) => `${name} foi para ${folder}.`,
    links: (links: number, notes: number) =>
      links === 0
        ? 'Nenhum link precisou mudar.'
        : `${plural(links, 'link atualizado', 'links atualizados')} em ${plural(notes, 'nota', 'notas')}.`,
    skipped: (count: number) =>
      count === 1
        ? '1 nota não foi atualizada; veja os detalhes.'
        : `${count.toLocaleString('pt-BR')} notas não foram atualizadas; veja os detalhes.`,
    skippedTitle: 'Notas com links não atualizados',
    skippedReason: {
      changed: 'mudou durante a renomeação; os links nela ainda apontam para o nome antigo',
      unreadable: 'não pôde ser lida',
      unlinkable: 'tem um link que não pôde ser reescrito sem ficar ambíguo',
      failed: 'o armazenamento recusou a gravação',
    },
    sameName: 'O nome continua o mesmo.',
    sameFolder: (name: string) => `${name} já está nessa pasta.`,
    trashed: (name: string) => `${name} foi para a lixeira.`,
    restored: (name: string) => `${name} voltou da lixeira.`,
    restoredAs: (name: string, path: string) =>
      `${name} voltou da lixeira como ${path}, porque o lugar original estava ocupado.`,
    previousBeside: (name: string, path: string) =>
      `A versão anterior de ${name} voltou como ${path}, ao lado da atual.`,
    previousBack: (name: string, path: string) =>
      `A versão anterior de ${name} voltou para ${path}.`,
    created: (name: string) => `${name} criada.`,
    folderCreated: (name: string) => `Pasta ${name} criada.`,
    emptied: 'Lixeira esvaziada.',
    rebuilt: 'Índice reconstruído.',
    rebuildFailed: 'Não foi possível reconstruir o índice.',
    undo: 'Desfazer',
    unsaved: (name: string) =>
      `${name} tem texto que não pôde ser salvo. Resolva na nota antes de renomear, mover ou excluir.`,
    exists: (name: string) => `Já existe ${name} nesse lugar. Escolha outro nome.`,
    notFound: (name: string) => `${name} não existe mais; a lista vai se atualizar.`,
    intoItself: 'Uma pasta não pode ir para dentro dela mesma.',
    invalid: 'Esse nome não pode ser usado num arquivo.',
    failed: (what: string) => `Não foi possível ${what}. Nada foi alterado.`,
    what: {
      rename: 'renomear',
      move: 'mover',
      trash: 'mover para a lixeira',
      restore: 'restaurar da lixeira',
      create: 'criar',
      empty: 'esvaziar a lixeira',
      dress: 'mudar a aparência da pasta',
    },
    marked: (name: string, marker: string) => `${name}: ${marker}.`,
    markRefused: (name: string) =>
      `Não foi possível marcar ${name}: o cabeçalho dela está escrito de um jeito que o app não muda sozinho. Nada foi alterado.`,
    markUnsaved: (name: string) =>
      `${name} tem texto que não pôde ser salvo. Resolva na nota antes de marcá-la.`,
    markChanged: (name: string) => `${name} mudou enquanto era marcada. Tente de novo.`,
    titleRefused: (name: string) =>
      `O título de ${name} não pôde ser gravado: o cabeçalho dela está escrito de um jeito que o app não muda sozinho.`,
    titleChanged: (name: string) => `${name} mudou enquanto o título era gravado. Tente de novo.`,
    dressed: (name: string) => `A pasta ${name} mudou de ícone e cor.`,
    dressUnreadable: (name: string) =>
      `A aparência da pasta ${name} está num arquivo que o app não entende. Nada foi alterado.`,
  },
  /** A note's importance marker, in words: how a sign is named and how a change is told. */
  marker: {
    menu: 'Importância',
    level: { alta: 'Importância alta', media: 'Importância média', baixa: 'Importância baixa' },
    choice: { alta: 'Alta', media: 'Média', baixa: 'Baixa', none: 'Sem importância' },
    pinned: 'Fixada',
    pin: 'Fixar no topo',
    unpin: 'Desafixar',
    none: 'sem importância',
    describe: (importance: 'alta' | 'media' | 'baixa' | null, pinned: boolean) => {
      const level =
        importance === null
          ? null
          : { alta: 'importância alta', media: 'importância média', baixa: 'importância baixa' }[
              importance
            ]
      if (pinned) return level === null ? 'fixada' : `fixada, ${level}`
      return level ?? 'sem importância'
    },
  },
  look: {
    menu: 'Ícone e cor…',
    title: (name: string) => `Ícone e cor de ${name}`,
    description:
      'A escolha fica guardada dentro da pasta e vai junto quando ela muda de nome ou de lugar.',
    search: 'Buscar ícone',
    searchHint: 'Ex.: livro, química, código…',
    icons: 'Ícones',
    none: (query: string) => `Nenhum ícone para “${query}”. Tente outra palavra.`,
    loading: 'Carregando ícones…',
    color: 'Cor',
    defaultColor: 'Padrão',
    hues: {
      red: 'Vermelho',
      orange: 'Laranja',
      yellow: 'Amarelo',
      green: 'Verde',
      teal: 'Verde-azulado',
      blue: 'Azul',
      purple: 'Roxo',
    },
    defaultIcon: 'Pasta',
    preview: 'Prévia',
    save: 'Salvar',
    cancel: 'Cancelar',
    reset: 'Voltar ao padrão',
    found: (count: number) => (count === 1 ? '1 ícone' : `${count.toLocaleString('pt-BR')} ícones`),
  },
  sections: {
    pinned: 'Fixadas',
    newSection: 'Novo separador',
    newSectionName: 'Nome do novo separador',
    renameSection: 'Renomear separador',
    renameLabel: (name: string) => `Novo nome para o separador ${name}`,
    remove: 'Remover separador',
    removed: (name: string) =>
      `Separador “${name}” removido; as pastas dele ficaram sem separador.`,
    moveUp: 'Mover para cima',
    moveDown: 'Mover para baixo',
    placeIn: 'Separador',
    noSection: 'Sem separador',
    emptyHint: 'Arraste pastas para cá',
    errors: {
      invalid: 'Escreva um nome de até 60 letras, numa linha só.',
      duplicate: 'Já existe um separador com esse nome.',
      'not-found': 'Esse separador não existe mais.',
      full: 'Não cabem mais separadores ou pastas nesta lista.',
      unreadable:
        'As configurações guardadas estão num arquivo que o app não entende; a ordem não foi salva.',
      failed: 'Não foi possível salvar a ordem agora.',
    },
    /** Said after a separator's name, so it is not taken for a folder. */
    sectionKind: 'separador',
    reorderHint: 'Alt+setas para mudar a ordem',
  },
  filter: {
    important: 'Só importantes',
    showing: 'Mostrando só as notas importantes.',
    showAll: 'Mostrar tudo',
    nothing: 'Nenhuma nota marcada como importante ou fixada ainda.',
  },
  count: (count: number) => (count === 1 ? '1 nota' : `${count.toLocaleString('pt-BR')} notas`),
} as const

export const noteMenuStrings = {
  label: (title: string) => `Mais ações: ${title}`,
  rename: 'Renomear',
  move: 'Mover para…',
  trash: 'Mover para a lixeira',
  explain: 'Explicar de memória',
} as const
