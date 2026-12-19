import type { KnownMarker } from '@/vault/sources-format'

/** Texts of Fontes' screens (pt-BR). */

function plural(count: number, one: string, many: string): string {
  return count === 1 ? `1 ${one}` : `${String(count)} ${many}`
}

export const sourcesStrings = {
  title: 'Fontes',
  guides: (count: number) =>
    count === 0 ? 'Nenhuma categoria' : plural(count, 'categoria', 'categorias'),
  links: (count: number) => (count === 0 ? 'Nenhum link' : plural(count, 'link', 'links')),
  lead: 'Os sites que ensinam bem, organizados por assunto. Cada link diz para que serve; abrir é sempre um clique seu.',
  addLink: 'Adicionar link',
  newGuide: 'Nova categoria',
  seed: 'Adicionar o acervo pronto',
  more: 'Mais ações de Fontes',
  loading: 'Lendo suas fontes…',
  loadError: 'Não foi possível ler as fontes.',
  retry: 'Tentar de novo',
  empty: {
    title: 'Nenhuma fonte ainda',
    body: 'Guarde aqui os sites que ensinam bem cada assunto. Comece pelo acervo pronto (mais de 250 links de cursos, vídeos, livros e treinos, escolhidos para quem estuda desenvolvimento) ou crie a sua primeira categoria.',
  },
  search: {
    label: 'Buscar nas fontes',
    placeholder: 'Buscar por site, assunto ou descrição…',
    clear: 'Limpar a busca',
  },
  filter: {
    label: 'Mostrar só',
    clear: 'Limpar filtros',
    free: 'Gratuito',
  },
  found: (count: number) =>
    count === 0 ? 'Nenhum link encontrado' : plural(count, 'link encontrado', 'links encontrados'),
  noMatch: 'Nenhum link com essa busca e esses filtros.',
  guideCard: {
    open: (title: string) => `Abrir ${title}`,
    inside: (names: string[], rest: number) =>
      rest > 0 ? `${names.join(', ')} e mais ${String(rest)}` : names.join(', '),
  },
  /** What a known marker is called on screen. */
  marker: {
    pago: 'Pago',
    pt: 'Português',
    en: 'Inglês',
    curso: 'Curso',
    vídeo: 'Vídeo',
    prática: 'Prática',
    interativo: 'Interativo',
    livro: 'Livro',
    artigo: 'Artigo',
    guia: 'Guia',
  } satisfies Record<KnownMarker, string>,
  guide: {
    back: 'Fontes',
    backLabel: 'Voltar para Fontes',
    start: 'Por onde começar',
    untitled: 'Links',
    more: (title: string) => `Mais ações de ${title}`,
    edit: 'Editar categoria',
    openFile: 'Editar o arquivo',
    trash: 'Mover para a lixeira',
    emptyGuide: 'Nenhum link nesta categoria ainda.',
    missing: 'Esta categoria não existe mais.',
    missingHint: 'O arquivo foi apagado, renomeado ou movido.',
    notAGuide: 'Este arquivo não é uma categoria de fontes.',
    notAGuideHint: 'Para ser uma, o cabeçalho da nota precisa dizer type: sources.',
    problems: (count: number) =>
      count === 1
        ? '1 linha parece um link mas não abre aqui: só endereços http e https contam.'
        : `${String(count)} linhas parecem links mas não abrem aqui: só endereços http e https contam.`,
    opens: (site: string) => `abre ${site} numa nova aba`,
  },
  link: {
    more: (name: string) => `Mais ações de ${name}`,
    edit: 'Editar link',
    up: 'Subir',
    down: 'Descer',
    moveTo: 'Mover para…',
    remove: 'Apagar link',
  },
  linkDialog: {
    addTitle: 'Adicionar link',
    editTitle: 'Editar link',
    description: 'O app guarda o endereço e nunca abre o site sozinho.',
    name: 'Nome',
    nameHint: 'Como você chama o site ou o curso.',
    nameMissing: 'Dê um nome ao link.',
    url: 'Endereço',
    urlHint: 'Começa com https:// ou http://.',
    urlInvalid: 'Use um endereço que comece com https:// ou http://.',
    about: 'Para que serve',
    aboutHint: 'Uma ou duas frases: o que tem lá e quando usar.',
    markers: 'Marcadores',
    guide: 'Categoria',
    section: 'Seção',
    sectionNone: 'Sem seção',
    sectionNew: 'Nova seção…',
    sectionNewLabel: 'Nome da nova seção',
    noGuides: 'Crie uma categoria primeiro.',
    cancel: 'Cancelar',
    add: 'Adicionar',
    save: 'Salvar',
    failed: 'Não foi possível gravar o link. Tente de novo.',
  },
  moveDialog: {
    title: (name: string) => `Mover ${name}`,
    description: 'Para outra categoria; o link vai para o fim dela.',
    move: 'Mover',
  },
  guideDialog: {
    newTitle: 'Nova categoria',
    editTitle: 'Editar categoria',
    description: 'Um assunto que junta os sites que ensinam ele.',
    title: 'Nome',
    titleHint: 'O assunto: Python, Treino, Bancos de dados…',
    titleMissing: 'Dê um nome à categoria.',
    about: 'Uma frase do que é',
    tags: 'Assuntos para os roadmaps',
    tagsHint:
      'Separados por vírgula. Um roadmap mostra esta categoria quando o nome dele fala de um destes assuntos.',
    icon: 'Ícone',
    iconNamed: (name: string) => `Ícone ${name}`,
    create: 'Criar',
    save: 'Salvar',
    cancel: 'Cancelar',
    failed: 'Não foi possível gravar a categoria. Tente de novo.',
  },
  outcome: {
    added: (name: string, guide: string) => `${name} adicionado a ${guide}.`,
    saved: (name: string) => `${name} salvo.`,
    moved: (name: string, guide: string) => `${name} foi para ${guide}.`,
    removed: (name: string) => `${name} apagado.`,
    undo: 'Desfazer',
    guideCreated: (title: string) => `Categoria ${title} criada.`,
    guideSaved: (title: string) => `Categoria ${title} salva.`,
    trashed: (title: string) => `${title} foi para a lixeira.`,
    restored: (title: string) => `${title} voltou da lixeira.`,
    trashFailed: 'Não foi possível mover a categoria para a lixeira.',
    gone: 'Esse link mudou em outro lugar. Veja a categoria de novo e tente outra vez.',
    changed: 'A categoria mudou em outro lugar várias vezes seguidas. Tente de novo.',
    missing: 'Esta categoria não existe mais.',
    refused:
      'O cabeçalho desta categoria foi escrito de um jeito que o app não edita. Edite o arquivo.',
    unsaved: 'Salve a nota desta categoria antes.',
    failed: 'Não foi possível gravar. Tente de novo.',
    seeded: (created: number, skipped: number) =>
      skipped === 0
        ? `${plural(created, 'categoria adicionada', 'categorias adicionadas')} do acervo pronto.`
        : `${plural(created, 'categoria adicionada', 'categorias adicionadas')}; ${plural(skipped, 'pulada porque já existia', 'puladas porque já existiam')} com o mesmo nome.`,
    seedFailed: 'Não foi possível adicionar o acervo pronto.',
  },
  confirmTrash: {
    title: (title: string) => `Mover ${title} para a lixeira?`,
    body: 'A categoria e os links dela vão para a lixeira do app, de onde você pode restaurar.',
    confirm: 'Mover para a lixeira',
  },
  related: {
    title: 'Onde estudar',
    open: (title: string) => `Abrir ${title} ao lado`,
  },
} as const
