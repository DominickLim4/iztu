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
    emptyHint: 'Clique duas vezes no fundo, ou aperte N, para criar um post-it.',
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
    /** What a screen reader calls each kind of object. */
    kinds: {
      sticky: 'post-it',
      text: 'texto',
      shape: 'forma',
      card: 'cartão',
      code: 'código',
      ink: 'desenho',
      file: 'arquivo',
      link: 'link',
      group: 'moldura',
    },
    looseArrow: (from: string | null, to: string | null) =>
      from !== null && to !== null
        ? `Seta de “${from}” para “${to}”`
        : from !== null
          ? `Seta de “${from}” para um ponto`
          : to !== null
            ? `Seta de um ponto para “${to}”`
            : 'Seta solta',
    surface: 'quadro',
    hint: 'Tab percorre os objetos e Enter edita o texto. Setas movem o que está selecionado. N cria um post-it, T um texto, S uma forma; L liga o objeto selecionado a outro com uma seta. Esc sai.',
    textPlaceholder: 'Texto',
    textLabel: (role: string) => `Texto do ${role}`,
    arrowLabel: 'Rótulo da seta',
    tools: {
      label: 'Ferramentas do quadro',
      select: 'Selecionar',
      hand: 'Mover a tela',
      sticky: 'Post-it',
      text: 'Texto',
      shape: 'Forma',
      arrow: 'Seta',
      undo: 'Desfazer',
      redo: 'Refazer',
    },
    properties: {
      label: 'Propriedades da seleção',
      color: 'Cor',
      none: 'Sem cor',
      colors: {
        '1': 'Vermelho',
        '2': 'Laranja',
        '3': 'Amarelo',
        '4': 'Verde',
        '5': 'Verde-água',
        '6': 'Roxo',
      },
      size: 'Tamanho',
      sizes: { s: 'Pequeno', m: 'Médio', l: 'Grande' },
      shape: 'Formato',
      shapes: {
        rect: 'Retângulo',
        round: 'Retângulo arredondado',
        ellipse: 'Elipse',
        diamond: 'Losango',
        parallelogram: 'Paralelogramo',
      },
      route: 'Traçado',
      routes: { straight: 'Reta', curve: 'Curva', elbow: 'Cotovelo' },
      ends: 'Pontas',
      endsOptions: { none: 'Sem ponta', end: 'Ponta no fim', both: 'Pontas nas duas' },
      dash: 'Tracejada',
      lock: 'Travar',
      unlock: 'Destravar',
      duplicate: 'Duplicar',
      front: 'Trazer para a frente',
      back: 'Enviar para trás',
      remove: 'Apagar',
      open: 'Abrir',
      openNamed: (name: string) => `Abrir ${name}`,
      links: 'Links do texto',
    },
    said: {
      selected: (role: string, name: string, joined: string[]) =>
        `${role.charAt(0).toUpperCase()}${role.slice(1)} “${name}”. ${
          joined.length === 0
            ? 'Sem setas.'
            : `Ligado a ${joined
                .slice(0, 5)
                .map((each) => `“${each}”`)
                .join(', ')}${joined.length > 5 ? ` e mais ${String(joined.length - 5)}` : ''}.`
        }`,
      many: (count: number) => `${String(count)} itens selecionados.`,
      arrow: (name: string) => `${name}.`,
      created: (role: string) =>
        `${role.charAt(0).toUpperCase()}${role.slice(1)} criado. Digite o texto; Esc termina.`,
      removed: (count: number) =>
        count === 1 ? '1 item apagado.' : `${String(count)} itens apagados.`,
      duplicated: (count: number) =>
        count === 1 ? '1 objeto duplicado.' : `${String(count)} objetos duplicados.`,
      pasted: (count: number) =>
        count === 1 ? '1 objeto colado.' : `${String(count)} objetos colados.`,
      undone: 'Desfeito.',
      redone: 'Refeito.',
      nothingToUndo: 'Nada para desfazer.',
      nothingToRedo: 'Nada para refazer.',
      locked: 'Travado.',
      unlocked: 'Destravado.',
      lockedObject: 'Este objeto está travado: destrave para mudá-lo.',
      front: 'Na frente.',
      back: 'Atrás.',
      linkFrom: (name: string) =>
        `Ligar “${name}”: vá até o destino com Tab e confirme com Enter. Esc cancela.`,
      linkPick: 'Clique no objeto de onde a seta sai.',
      linkTo: 'Clique no destino da seta, ou num ponto vazio.',
      linked: (from: string, to: string) => `Seta criada de “${from}” para “${to}”.`,
      linkCancelled: 'Seta cancelada.',
      tool: (name: string) => `Ferramenta: ${name}.`,
      edited: 'Texto guardado.',
    },
    full: 'Este quadro chegou ao limite de 10.000 objetos e setas: apague algo antes de criar mais.',
    fileOutside: 'Este arquivo não abre: o caminho sai do cofre ou entra numa pasta oculta.',
    linkRefused: 'Este link não abre: só endereços da web (http ou https) abrem.',
    noteMissing: (name: string) => `Nenhuma nota “${name}” no cofre.`,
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
        ? 'Juntado com uma mudança de outro aparelho. 1 objeto foi editado nos dois e ficou duplicado.'
        : `Juntado com uma mudança de outro aparelho. ${String(doubled)} objetos foram editados nos dois e ficaram duplicados.`,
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
