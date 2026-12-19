import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { APP_MODULES, startModules } from '@/app/modules'
// The app with Cursos' area as it was (its code stays until it is removed for good).
import { APP_MODULES_WITH_COURSES } from '@/app/testing/modules-with-courses'
import { parseHash, type Route } from '@/app/router'
import { CORE_AREAS, navGroups } from '@/app/shell/nav-model'
import { createProbeModule, probeModule } from '@/app/testing/probe-module'
import { defineModule, getModules } from '@/kernel'
import { guidesStrings } from './strings'
import { TOUR_IDS, isTourId, startingArea, tourIdFor, tourOf } from './tours'

describe('the guides of the areas', () => {
  // The app as it starts: its modules installed (Leituras is one).
  let stop: () => void = () => undefined
  beforeEach(() => {
    stop = startModules()
  })
  afterEach(() => {
    stop()
  })

  it('cover every area of the navigation and Configurações', () => {
    // The app's own guides are its own areas'; a module's (and its screens') are its own.
    expect([...TOUR_IDS].sort()).toEqual([...CORE_AREAS].sort())
    expect(isTourId('courses')).toBe(false)
    expect(isTourId('course')).toBe(false)
    expect(isTourId('readings')).toBe(false)
    expect(isTourId('tracks')).toBe(false)
    expect(isTourId('music')).toBe(false)
    for (const area of navGroups().flatMap((group) => group.items)) {
      expect(tourOf(area).steps.length).toBeGreaterThanOrEqual(3)
    }
  })

  it('have 3 to 6 steps, each with a title and a text, the first one pointing at something', () => {
    for (const id of TOUR_IDS) {
      const tour = tourOf(id)
      expect(tour.steps.length).toBeGreaterThanOrEqual(3)
      expect(tour.steps.length).toBeLessThanOrEqual(6)
      // Configurações also has a step on each tab a module adds with one (Música).
      const added =
        id === 'settings'
          ? getModules().settingsSections.filter(({ section }) => section.tour !== undefined).length
          : 0
      expect(tour.steps.length).toBe(guidesStrings.tours[id].length + added)
      expect(tour.steps[0]?.target).not.toBeNull()
      expect(tour.steps[0]?.optional).toBeUndefined()
      for (const step of tour.steps) {
        expect(step.title.trim()).not.toBe('')
        expect(step.text.length).toBeGreaterThan(20)
        expect(step.text.length).toBeLessThan(260)
      }
    }
  })

  it('give Leituras its guide as it has always been: same id, steps, texts and targets', () => {
    expect(tourOf('readings')).toEqual({
      id: 'readings',
      area: 'Leituras',
      steps: [
        {
          title: 'O que ler e assistir',
          text: 'Artigos, vídeos, livros e cursos que você quer ver, separados em Lendo, Quero ler e Lidos. O botão ao lado de cada um passa para o próximo estado.',
          target: 'readings-shelves',
        },
        {
          title: 'Nova leitura',
          text: 'Guarde um título e, se tiver, o link. O app não abre nem baixa nada do link: ele só aparece aqui para você abrir numa outra aba.',
          target: 'readings-new',
        },
        {
          title: 'Anotar',
          text: 'Cada leitura é uma nota. Clique no título para escrever o que achou; ela entra na busca e nos links como qualquer outra nota.',
          target: null,
        },
      ],
    })
  })

  it('give Questões its guide: same id, steps and targets; the texts that left the screen (M4)', () => {
    expect(tourOf('questions')).toEqual({
      id: 'questions',
      area: 'Questões',
      steps: [
        {
          title: 'Temas de questões',
          text: 'Cada tema é um arquivo de questões em questions/, de múltipla escolha ou de certo ou errado; as das aulas aparecem sozinhas em Dos cursos. A barra de cada tema mostra as certas, as erradas e as que faltam.',
          target: 'questions-tree',
        },
        {
          title: 'Praticar',
          text: 'Escolha um ou mais temas e monte a prática: quantas questões, quais delas e quando ver a correção.',
          target: 'questions-practice',
        },
        {
          title: 'Escrever e importar',
          text: 'No menu ⋯ ficam Novo tema, Importar questões e Gerar com IA, que prepara um pedido para você colar numa IA de sua escolha.',
          target: 'questions-more',
          optional: true,
        },
        {
          title: 'Responder',
          text: 'Na prática, clique numa alternativa ou use as setas, de 1 a 5 ou de A a E; Enter responde. Se sair no meio, a prática fica guardada neste aparelho.',
          target: null,
        },
      ],
    })
    // It starts by itself on the bank, never on one topic's page.
    expect(startingArea(parseHash('#/questions'))).toBe('questions')
    expect(tourIdFor(parseHash('#/questions'))).toBe('questions')
    expect(startingArea(parseHash('#/questions/tema/questions/Redes.md'))).toBeNull()
  })

  it('give Blog its guide as it has always been: same id, steps, texts and targets', () => {
    expect(tourOf('blog')).toEqual({
      id: 'blog',
      area: 'Blog',
      steps: [
        {
          title: 'Escreva um post',
          text: 'Novo post abre um texto em branco. Ele começa como rascunho: só você vê.',
          target: 'blog-new',
        },
        {
          title: 'Seus posts',
          text: 'Os posts publicados aparecem aqui, por dia, como num blog. Para publicar, marque Publicado no blog na barra do post.',
          target: 'blog-posts',
        },
        {
          title: 'Rascunhos e arquivo',
          text: 'Ao lado ficam os rascunhos, o Sobre, o arquivo por mês e os marcadores, para achar posts antigos.',
          target: 'blog-sidebar',
        },
        {
          title: 'Configurar e exportar',
          text: 'No menu ⋯ você dá um nome ao blog, escreve o Sobre e exporta tudo como um site.',
          target: 'blog-more',
        },
      ],
    })
    // It starts by itself on the blog's home, filtered or not, never on a post.
    expect(startingArea(parseHash('#/blog'))).toBe('blog')
    expect(startingArea(parseHash('#/blog?marcador=estudo&pagina=2'))).toBe('blog')
    expect(startingArea(parseHash('#/blog/post/Rebase.md'))).toBeNull()
    expect(tourIdFor(parseHash('#/blog/post/Rebase.md'))).toBe('blog')
    // A post opened as a note is the blog's, and its guide does not start there.
    expect(tourIdFor(parseHash('#/notes/blog/Rebase.md'))).toBe('blog')
    expect(startingArea(parseHash('#/notes/blog/Rebase.md'))).toBeNull()
  })

  it('keep the guide of Problemas, its steps and where it starts by itself', () => {
    expect(tourOf('problems')).toEqual({
      id: 'problems',
      area: 'Problemas',
      steps: [
        {
          title: 'Treino de algoritmos',
          text: 'Cada problema tem um enunciado, uma função para você escrever e casos de teste que rodam aqui mesmo. A lista mostra a dificuldade e como foram suas tentativas.',
          target: 'problems-list',
        },
        {
          title: 'Novo problema',
          text: 'Guia você passo a passo pelo enunciado, pela função e pelos casos de teste.',
          target: 'problems-new',
        },
        {
          title: 'Achar o próximo',
          text: 'Filtre por tópico, padrão, dificuldade ou situação para escolher o que treinar agora.',
          target: 'problems-filters',
          optional: true,
        },
        {
          title: 'Importar',
          text: 'No menu ⋯, Importar problemas traz uma lista pronta.',
          target: 'problems-more',
          optional: true,
        },
        {
          title: 'Resolver',
          text: 'Abra um problema, escreva a solução e clique em Executar para rodar os testes. No fim, Concluir tentativa guarda como foi, e o problema volta na Revisão para você refazer.',
          target: null,
        },
      ],
    })
    // It starts by itself on the list, filtered or not, never in a workspace.
    expect(startingArea(parseHash('#/problems'))).toBe('problems')
    expect(startingArea(parseHash('#/problems?topico=grafos'))).toBe('problems')
    expect(startingArea(parseHash('#/problems/Two%20Sum'))).toBeNull()
    expect(tourIdFor(parseHash('#/problems/Two%20Sum'))).toBe('problems')
    // A statement opened as a note is the problem's, and its guide does not start there.
    expect(tourIdFor(parseHash('#/notes/problems/Two%20Sum/problem.md'))).toBe('problems')
    expect(startingArea(parseHash('#/notes/problems/Two%20Sum/problem.md'))).toBeNull()
  })

  it('keep the guide of Roadmaps, its steps and where it starts by itself', () => {
    expect(tourOf('tracks')).toEqual({
      id: 'tracks',
      area: 'Roadmaps',
      steps: [
        {
          title: 'Mapas do que estudar',
          text: 'Um roadmap mostra o caminho de um assunto: blocos principais em sequência, com tópicos ao lado. Cada cartão mostra quanto você já avançou e qual é o próximo bloco.',
          target: 'tracks-list',
        },
        {
          title: 'Novo roadmap',
          text: 'Comece em branco, a partir de um modelo pronto ou com a ajuda de uma IA. Antes de gravar, você vê como vai ficar.',
          target: 'tracks-new',
        },
        {
          title: 'Organizar',
          text: 'No menu ⋯ você cria categorias para agrupar seus roadmaps e importa um roadmap colando o texto dele.',
          target: 'tracks-more',
        },
        {
          title: 'Marcar o progresso',
          text: 'Dentro de um roadmap, clique num bloco para ver os detalhes e marque Feito, Estudando ou Pular. Arraste o fundo para andar pelo mapa; Ctrl e a roda do mouse aproximam.',
          target: null,
        },
      ],
    })
    // It starts by itself on the list, never on a roadmap's map.
    expect(startingArea(parseHash('#/tracks'))).toBe('tracks')
    expect(startingArea(parseHash('#/tracks/Caminhos.md'))).toBeNull()
    expect(tourIdFor(parseHash('#/tracks/Caminhos.md'))).toBe('tracks')
    // A roadmap's note is the area's, and its guide does not start there.
    expect(tourIdFor(parseHash('#/notes/tracks/Caminhos.md'))).toBe('tracks')
    expect(startingArea(parseHash('#/notes/tracks/Caminhos.md'))).toBeNull()
  })

  it('keep the guide of Configurações, its tab of Música included, as it has always been', () => {
    expect(tourOf('settings')).toEqual({
      id: 'settings',
      area: 'Configurações',
      steps: [
        {
          title: 'As partes das configurações',
          text: 'Cada aba cuida de uma coisa. O que você escolhe aqui vale neste aparelho.',
          target: 'settings-tabs',
        },
        {
          title: 'Aparência',
          text: 'Escolha um tema claro ou escuro, as fontes das notas e o jeito de navegar: barra de menus ou barra lateral.',
          target: 'settings-tab-aparencia',
        },
        {
          title: 'Acessibilidade',
          text: 'Texto maior, mais espaço entre as linhas, menos movimento, um modo para manter a atenção, e o interruptor destes guias.',
          target: 'settings-tab-acessibilidade',
        },
        {
          title: 'Música',
          text: 'Ligue um player para ouvir música enquanto estuda. Ele fica desligado até você ligar.',
          target: 'settings-tab-musica',
        },
        {
          title: 'Dados',
          text: 'Tudo o que você cria fica guardado neste navegador. Faça uma cópia de segurança de vez em quando: com ela, você leva tudo para outro aparelho.',
          target: 'settings-tab-dados',
        },
        {
          title: 'Plugins',
          text: 'Instale, ligue e desligue plugins. Eles rodam isolados: sem internet e sem os dados guardados pelo app.',
          target: 'settings-tab-plugins',
        },
      ],
    })
  })

  it('are named after their area', () => {
    expect(tourOf('tracks').area).toBe('Roadmaps')
    expect(tourOf('home').area).toBe('Início')
  })

  it('name in Início’s guide only the areas shown in the navigation', () => {
    const say = (hidden: ReadonlySet<string>, target: string) =>
      tourOf('home', hidden).steps.find((step) => step.target === target)?.text ?? ''
    expect(say(new Set(), 'nav')).toContain('Problemas, Questões, Entrevistas e Blog')
    const fewer = say(new Set(['decks', 'blog']), 'nav')
    expect(fewer).toContain('Leituras, Grafo, Quadros, Problemas, Questões e Entrevistas')
    expect(fewer).not.toContain('Flashcards')
    expect(fewer).not.toContain('Blog')
    expect(say(new Set(), 'new')).toContain('um pacote de flashcards')
    expect(say(new Set(['decks', 'references']), 'new')).not.toMatch(/flashcards|link/u)
  })

  it('start Tarefas’ guide on any of its views, and say in Início’s what "Novo" makes', () => {
    for (const hash of ['#/tasks', '#/tasks/hoje', '#/tasks/proximas', '#/tasks/por-nota']) {
      expect(startingArea(parseHash(hash)), hash).toBe('tasks')
      expect(tourIdFor(parseHash(hash)), hash).toBe('tasks')
    }
    expect(tourOf('tasks')).toEqual({
      id: 'tasks',
      area: 'Tarefas',
      steps: [
        {
          title: 'Tudo o que você tem para fazer',
          text: 'Aqui aparecem as tarefas de todas as suas notas, juntas. Clique no quadradinho para marcar como feita; o menu de cada tarefa muda a data e a prioridade.',
          target: 'tasks-list',
        },
        {
          title: 'Três jeitos de ver',
          text: 'Hoje mostra o que vence hoje e o que ficou atrasado. Próximas mostra o que vem depois. Por nota junta as tarefas pela nota onde foram escritas.',
          target: 'tasks-views',
        },
        {
          title: 'Anotar uma tarefa',
          text: 'Escreva a tarefa e ela vai para a nota do dia. Dica: dentro de qualquer nota, uma linha que começa com “[ ] ” também vira tarefa.',
          target: 'tasks-capture',
        },
        {
          title: 'Pelo teclado',
          text: 'Com uma tarefa escolhida, as setas andam pela lista, Espaço marca como feita e Enter abre a nota onde ela está.',
          target: null,
        },
      ],
    })
    const say = (hidden: ReadonlySet<string>) =>
      tourOf('home', hidden).steps.find((step) => step.target === 'new')?.text
    expect(say(new Set())).toBe(
      'O botão Novo cria uma nota, uma tarefa, um link, um desenho, um quadro, um pacote de flashcards e mais, de qualquer tela.',
    )
    expect(say(new Set(['tasks']))).toBe(
      'O botão Novo cria uma nota, um link, um desenho, um quadro, um pacote de flashcards e mais, de qualquer tela.',
    )
    expect(say(new Set(['notes', 'tasks', 'references', 'decks', 'boards']))).toBe(
      'O botão Novo cria o que você precisa, de qualquer tela.',
    )
  })

  it('name in Início’s step on "Novo" what a module’s item makes, in the order "Novo" lists it', () => {
    stop()
    stop = startModules([...APP_MODULES, probeModule])
    const say = (hidden: ReadonlySet<string>) =>
      tourOf('home', hidden).steps.find((step) => step.target === 'new')?.text
    expect(say(new Set())).toBe(
      'O botão Novo cria uma nota, uma tarefa, um link, um desenho, um quadro, um pacote de flashcards, uma sonda e mais, de qualquer tela.',
    )
    expect(say(new Set(['sonda']))).not.toContain('sonda')
  })

  it('mark the steps whose part may not be on screen', () => {
    const notes = tourOf('notes').steps
    expect(notes.map((step) => step.optional === true)).toEqual([false, true, true, false, true])
    expect(notes[3]?.target).toBeNull()
  })

  it('belong to the area of what is shown, and start only on the area’s own screen', () => {
    // Fontes' guide is its page's; a course, with no area now, is notes.
    expect(tourIdFor(parseHash('#/fontes'))).toBe('references')
    expect(tourIdFor(parseHash('#/fontes/Python'))).toBe('references')
    expect(tourIdFor({ name: 'note', path: 'courses/python/01.md' })).toBe('notes')
    expect(tourIdFor({ name: 'note', path: 'notes/a.md' })).toBe('notes')
    expect(startingArea(parseHash('#/tracks'))).toBe('tracks')
    // Leituras, a module, keeps the app's guide (until it declares its own), also at a reading.
    const readings = (path: string[]): Route => ({
      name: 'module',
      module: 'readings',
      path,
      query: '',
    })
    expect(startingArea(readings([]))).toBe('readings')
    expect(startingArea(readings(['reading', 'Redes.md']))).toBe('readings')
    expect(tourIdFor(readings(['reading', 'Redes.md']))).toBe('readings')
    const questions = (path: string[]): Route => ({
      name: 'module',
      module: 'questions',
      path,
      query: '',
    })
    expect(startingArea(questions([]))).toBe('questions')
    expect(startingArea(questions(['tema', 'questions', 'Redes.md']))).toBeNull()
    expect(startingArea({ name: 'health' })).toBeNull()
    expect(startingArea({ name: 'home' })).toBe('home')
    expect(startingArea({ name: 'settings', section: 'dados' })).toBe('settings')
    expect(startingArea(parseHash('#/blog'))).toBe('blog')
    expect(startingArea({ name: 'notes', resume: true })).toBe('notes')
    expect(startingArea({ name: 'note', path: 'notes/a.md' })).toBe('notes')
    expect(startingArea({ name: 'note', path: 'courses/python/01.md' })).toBe('notes')
    expect(startingArea(parseHash('#/review'))).toBe('review')
    expect(startingArea(parseHash('#/review?comecar'))).toBeNull()
    expect(startingArea(parseHash('#/fontes'))).toBe('references')
    expect(startingArea(parseHash('#/fontes/Python'))).toBeNull()
    expect(tourOf('references').area).toBe('Fontes')
    expect(startingArea({ name: 'trash' })).toBeNull()
  })
})

describe('the guide of a module’s screen (`tours`)', () => {
  let stop: () => void = () => undefined
  afterEach(() => {
    stop()
  })

  it('is the guide where its `at` says, and the module’s elsewhere', () => {
    stop = startModules([...APP_MODULES, createProbeModule({ screenTour: true })])
    expect(tourIdFor(parseHash('#/sonda/item/A'))).toBe('sonda-item')
    expect(tourIdFor(parseHash('#/sonda/item/A?aba=detalhe'))).toBe('sonda-item')
    expect(tourIdFor(parseHash('#/sonda'))).toBe('sonda')
    expect(tourOf('sonda-item')).toEqual({
      id: 'sonda-item',
      area: 'Item da sonda',
      steps: [{ title: 'O item', text: 'Um item da sonda.', target: 'probe-heading' }],
    })
    expect(tourOf('sonda').area).toBe('Sonda')
  })

  it('starts by itself only where the location’s `startsTour` says', () => {
    stop = startModules([...APP_MODULES, createProbeModule({ screenTour: true })])
    // The probe's guide starts on its list only: its item's guide is there, and waits for "?".
    expect(startingArea(parseHash('#/sonda'))).toBe('sonda')
    expect(startingArea(parseHash('#/sonda/item/A'))).toBeNull()

    stop()
    const everywhere = defineModule<string>({
      id: 'telas',
      label: 'Telas',
      route: {
        location: {
          parse: (path) => path.join('/'),
          format: (location) => ({ path: location === '' ? [] : [location], query: '' }),
          startsTour: () => true,
        },
        load: () => Promise.reject(new Error('not in this test')),
        texts: { loading: 'Carregando…', loadFailed: 'Não carregou.' },
      },
      tours: [{ id: 'tela', area: 'Tela', steps: [], at: (location) => location === 'uma' }],
    })
    stop = startModules([...APP_MODULES, everywhere])
    expect(startingArea(parseHash('#/telas/uma'))).toBe('tela')
    // No guide of the module's own: none elsewhere.
    expect(startingArea(parseHash('#/telas/outra'))).toBeNull()
    expect(tourIdFor(parseHash('#/telas/outra'))).toBe('telas')
  })

  it('takes its id from the namespace of the app’s areas and guides', () => {
    const declaring = (id: string) =>
      defineModule({
        id: 'telas',
        label: 'Telas',
        tours: [{ id, area: 'X', steps: [], at: () => true }],
      })
    expect(() => startModules([...APP_MODULES, declaring('notes')])).toThrow(
      'the guide "notes" is an area of the app',
    )
    // The course screen's guide is Cursos', while its area is in the app.
    expect(() => startModules([...APP_MODULES_WITH_COURSES, declaring('course')])).toThrow(
      'the guide "course" is taken by "courses"',
    )
  })
})
