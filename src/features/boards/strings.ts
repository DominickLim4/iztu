import type { BoardProblem } from '@/vault/board-format'

/** Texts of the boards' screens (pt-BR). */
export const boardsStrings = {
  /** The name a new board gets ('Quadro', 'Quadro 2'…). */
  untitled: 'Quadro',
  retry: 'Tentar de novo',
  loadFailed: 'Não foi possível abrir o quadro.',
  createFailed: 'Não foi possível criar o quadro.',
  renameLabel: 'Nome do quadro',
  recovered: (name: string) => `Alterações recuperadas e salvas no quadro ${name}.`,
  recoveryNeedsYou: (name: string) =>
    `O quadro ${name} tem alterações recuperadas que precisam da sua escolha: abra-o.`,
  list: {
    title: 'Quadros',
    count: (count: number) =>
      count === 0 ? 'Nenhum quadro' : count === 1 ? '1 quadro' : `${String(count)} quadros`,
    newBoard: 'Novo quadro',
    empty: 'Nenhum quadro ainda. Num quadro você junta ideias em post-its e liga umas às outras.',
    searchLabel: 'Buscar quadros',
    searchPlaceholder: 'Buscar quadros…',
    noMatch: (query: string) => `Nenhum quadro com “${query}”.`,
    found: (count: number) =>
      count === 0
        ? 'Nenhum quadro encontrado'
        : count === 1
          ? '1 quadro encontrado'
          : `${String(count)} quadros encontrados`,
    loading: 'Lendo seus quadros…',
    building: (done: number, total: number) =>
      `Lendo seus dados: ${String(done)} de ${String(total)}…`,
    loadError: 'Não foi possível ler a lista de quadros.',
    retry: 'Tentar de novo',
    openBeside: 'Abrir ao lado',
    openBesideLabel: (name: string) => `Abrir ${name} ao lado`,
    /** Where a board is, as the notes call their folders. */
    folder: {
      root: 'Pasta principal',
      boards: 'Quadros',
      notes: 'Minhas notas',
    },
    changed: {
      today: (time: string) => `Hoje, ${time}`,
      yesterday: (time: string) => `Ontem, ${time}`,
    },
    changedLabel: (when: string) => `Alterado: ${when}`,
  },
  board: {
    canvas: (name: string) => `Quadro ${name}`,
    loading: 'Abrindo o quadro…',
    loadingCanvas: 'Carregando a tela do quadro…',
    canvasFailed: 'Não foi possível carregar a tela do quadro.',
    empty: 'Quadro vazio',
    objectRole: 'objeto',
    arrowRole: 'seta',
    objectEmpty: 'Texto vazio',
    objectFile: (name: string) => `Arquivo ${name}`,
    objectLink: (url: string) => `Link ${url}`,
    objectGroup: (label: string) => (label === '' ? 'Moldura' : `Moldura ${label}`),
    arrow: (from: string, to: string) => `Seta de “${from}” para “${to}”`,
    moved: (x: number, y: number) => `Objeto movido para ${String(x)}, ${String(y)}.`,
    zoomIn: 'Aproximar',
    zoomOut: 'Afastar',
    fit: 'Ajustar à tela',
    controls: 'Câmera do quadro',
    minimap: 'Minimapa',
    handle: 'Ponto de ligação',
  },
  status: {
    saved: 'Salvo',
    savedAt: (time: string) => `Salvo às ${time}`,
    dirty: 'Alterações não salvas',
    saving: 'Salvando…',
    missing: 'Arquivo ausente',
    readOnly: 'Somente leitura',
    error: 'Não foi possível salvar',
    draftTooLarge:
      'Grande demais para a cópia de reserva deste aparelho: fica salvo só com seus dados.',
    draftFailedDetail: (code: 'quota' | 'unavailable') =>
      code === 'quota'
        ? 'O navegador recusou espaço para a cópia de segurança das alterações.'
        : 'Este navegador não guarda a cópia de segurança das alterações.',
  },
  merged: (doubled: number) =>
    doubled === 0
      ? 'Juntado com uma mudança de outro aparelho.'
      : doubled === 1
        ? 'Juntado com uma mudança de outro aparelho. 1 objeto mudou nos dois e ficou duplicado.'
        : `Juntado com uma mudança de outro aparelho. ${String(doubled)} objetos mudaram nos dois e ficaram duplicados.`,
  missing: {
    title: 'O arquivo deste quadro sumiu',
    body: 'Foi apagado ou movido em outro lugar. Suas alterações continuam aqui.',
    bodyClean: 'Foi apagado ou movido em outro lugar.',
  },
  replaced: {
    title: 'O arquivo deste quadro foi trocado',
    body: 'Agora ele guarda algo que o app não abre como quadro, e nada foi gravado por cima. Suas alterações continuam aqui.',
  },
  keep: {
    saveCopy: 'Salvar como cópia',
    discard: 'Descartar alterações',
    failed: 'Não foi possível gravar a cópia. Tente de novo.',
    kept: (name: string) => `Suas alterações foram gravadas em “${name}”.`,
  },
  error: {
    title: 'Não foi possível abrir este quadro',
    notFound: 'O arquivo não existe mais.',
    read: 'O arquivo não pôde ser lido agora.',
    retry: 'Tentar de novo',
    keepsFile: 'Nada foi alterado no arquivo.',
    problem: (problem: BoardProblem): string => {
      switch (problem) {
        case 'too-large':
          return 'O arquivo passa de 20 MB, o limite que o app abre.'
        case 'too-many':
          return 'O quadro passa de 10.000 objetos e setas, o limite que o app abre.'
        case 'not-json':
          return 'O arquivo não é um quadro: o conteúdo não é JSON válido.'
        case 'not-canvas':
          return 'O arquivo não é um quadro no formato JSON Canvas (o do Obsidian).'
      }
    },
  },
  elsewhere: {
    body: 'Este quadro está aberto em outro painel.',
    go: 'Ir para o painel',
  },
} as const
