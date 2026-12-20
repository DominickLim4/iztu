// What the app says of Fontes before its code is loaded (pt-BR): the area's name, its commands,
// its items in "Novo", its guide and the shell's waiting lines. Light: the definition imports it;
// everything the screens say is in ./strings.

export const sourcesLabels = {
  name: 'Fontes',
  goSources: 'Ir para Fontes',
  addLink: 'Adicionar link às fontes',
  newGuide: 'Nova categoria de fontes',
  acervos: 'Abrir acervos de fontes',
  /** Items of "Novo". */
  linkItem: 'Link',
  guideItem: 'Categoria de fontes',
  /** What "Novo" makes, as Início's guide names it. */
  linkThing: 'um link',
  /** Its balloon in the opening. */
  opening:
    'Fontes guarda os sites que ensinam bem, organizados por assunto: cursos, vídeos, livros e lugares para praticar.',
  keywords: {
    nav: ['fontes', 'links', 'sites', 'referências', 'cursos', 'onde estudar', 'repositório'],
    addLink: ['link', 'site', 'adicionar', 'salvar', 'fonte', 'referência', 'url'],
    newGuide: ['categoria', 'nova', 'guia', 'fontes', 'assunto'],
    acervos: [
      'acervos',
      'acervo',
      'pronto',
      'coleção',
      'adicionar',
      'fontes',
      'leetcode',
      'cursos',
    ],
  },
  tour: {
    acervos: {
      title: 'Acervos',
      text: 'Coleções prontas de links, escolhidos um a um. Adicionar uma cria as categorias dela aqui; uma categoria que você já tem com o mesmo nome fica como está. Nada entra sem você pedir.',
    },
    guides: {
      title: 'Suas categorias',
      text: 'Cada cartão é uma categoria: os sites que ensinam aquele assunto, com uma frase do que é cada um. Elas ficam juntas por tema, cada tema com a sua cor. Busque por nome ou filtre por gratuito, em português, prática…',
    },
    add: {
      title: 'Adicionar link',
      text: 'Guarde um site numa categoria, com uma descrição e marcadores (pago, vídeo, livro…). O app nunca abre o site sozinho: só você, num clique.',
    },
    file: {
      title: 'Um arquivo seu',
      text: 'Cada categoria é uma nota em Markdown na pasta Fontes, que o Obsidian também abre. Os roadmaps mostram as categorias do assunto deles em “Onde estudar”.',
    },
  },
  loading: 'Carregando as fontes…',
  loadFailed: 'Não foi possível carregar as fontes.',
}
