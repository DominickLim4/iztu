import type { SeedGuide } from '@/vault/sources'
import type { SourceLink } from '@/vault/sources-format'
import { ACERVO_GROUPS } from './groups'

// O acervo pronto de Fontes: guias de links para quem estuda desenvolvimento, escritos no cofre
// como arquivos fontes/*.md quando a pessoa os pede (ou na primeira visita, para quem disse na
// abertura que estuda desenvolvimento). Depois de gravados são da pessoa. Cada endereço foi
// conferido ao ser escrito aqui (sem afiliados nem parâmetros de rastreio); o app nunca os busca.
// Carregado sob demanda: nada disto vai no primeiro carregamento.

type Link = Pick<SourceLink, 'name' | 'url' | 'about' | 'markers'>

function l(name: string, url: string, about: string, markers: string[]): Link {
  return { name, url, about, markers }
}

const SEEDS: readonly SeedGuide[] = [
  {
    file: 'Estudos gerais',
    title: 'Estudos gerais',
    icon: 'compass',
    order: 10,
    tags: ['programacao', 'fundamentos', 'iniciante', 'ciencia-da-computacao'],
    about:
      'Trilhas completas e gratuitas para aprender a programar e entender a base da computação, do primeiro código ao primeiro projeto.',
    start: {
      text: 'Abra o roadmap.sh da carreira que você quer e use-o como mapa. Para estudar de fato, escolha uma trilha só e vá até o fim: The Odin Project ou freeCodeCamp para web, CS50x para a base de computação.\nEm português, o Curso em Vídeo e o Discover da Rocketseat são ótimos para começar do zero.',
    },
    sections: [
      {
        title: 'Para se orientar',
        links: [
          l(
            'roadmap.sh',
            'https://roadmap.sh/',
            'Mapas do que estudar em cada carreira (frontend, backend, DevOps…), com links para cada tópico. Bom para decidir a ordem e não se perder.',
            ['en', 'guia', 'interativo'],
          ),
          l(
            'Teach Yourself Computer Science',
            'https://teachyourselfcs.com/',
            'Os melhores livros e aulas de cada área da ciência da computação, com a ordem para estudar sozinho.',
            ['en', 'livro', 'guia'],
          ),
          l(
            'OSSU: Computer Science',
            'https://github.com/ossu/computer-science',
            'Um currículo completo de graduação em computação montado só com cursos gratuitos.',
            ['en', 'curso', 'guia'],
          ),
        ],
      },
      {
        title: 'Trilhas completas',
        links: [
          l(
            'The Odin Project',
            'https://www.theodinproject.com/',
            'Trilha full stack gratuita baseada em projetos: você monta o ambiente, lê, constrói e entrega. Ótima para quem aprende fazendo.',
            ['en', 'curso', 'prática'],
          ),
          l(
            'freeCodeCamp',
            'https://www.freecodecamp.org/learn',
            'Currículo interativo com certificações (web, JavaScript, Python, dados), exercícios no navegador e projetos.',
            ['en', 'curso', 'prática', 'interativo'],
          ),
          l(
            'CS50x (Harvard)',
            'https://cs50.harvard.edu/x/',
            'A introdução à ciência da computação mais famosa do mundo: C, algoritmos, memória, Python, SQL e web, com listas de exercícios fortes.',
            ['en', 'curso', 'vídeo'],
          ),
          l(
            'MDN: Aprenda desenvolvimento web',
            'https://developer.mozilla.org/en-US/docs/Learn_web_development',
            'O curso da Mozilla de HTML, CSS e JavaScript, com explicações cuidadosas e exercícios. A referência que todo dev web consulta.',
            ['en', 'curso', 'guia'],
          ),
          l(
            'W3Schools',
            'https://www.w3schools.com/',
            'Referência rápida com exemplos que você edita e roda na hora. Bom para tirar uma dúvida de sintaxe em segundos.',
            ['en', 'interativo', 'guia'],
          ),
        ],
      },
      {
        title: 'Em português',
        links: [
          l(
            'Curso em Vídeo',
            'https://www.cursoemvideo.com/',
            'Cursos gratuitos do Gustavo Guanabara: algoritmos, Python, HTML e CSS, JavaScript, Git. Didático para quem está começando.',
            ['pt', 'vídeo', 'curso'],
          ),
          l(
            'Rocketseat Discover',
            'https://www.rocketseat.com.br/discover',
            'Trilha gratuita da Rocketseat para dar os primeiros passos em programação web.',
            ['pt', 'curso'],
          ),
          l(
            'Alura',
            'https://www.alura.com.br/',
            'Plataforma brasileira com formações em quase toda a stack (front, back, mobile, DevOps, dados).',
            ['pt', 'pago', 'curso'],
          ),
          l(
            'Filipe Deschamps',
            'https://www.youtube.com/@FilipeDeschamps',
            'Vídeos sobre carreira, fundamentos e como a tecnologia funciona por dentro, em português claro.',
            ['pt', 'vídeo'],
          ),
        ],
      },
    ],
  },
  {
    file: 'Treino de algoritmos',
    title: 'Treino de algoritmos',
    icon: 'dumbbell',
    order: 20,
    tags: [
      'algoritmos',
      'estruturas-de-dados',
      'leetcode',
      'neetcode',
      'treino',
      'programacao-competitiva',
    ],
    about:
      'Onde praticar algoritmos e estruturas de dados, do primeiro problema às listas que caem em entrevista.',
    start: {
      text: 'Siga o roadmap do NeetCode: ele agrupa os problemas por padrão (dois ponteiros, janela deslizante, árvores…) e explica cada um em vídeo. Resolva na LeetCode e volte aos que errou.\nSe você tem Educative, o Grokking the Coding Interview Patterns ensina os mesmos padrões em texto, com exercícios no navegador.',
    },
    sections: [
      {
        title: 'Para seguir uma ordem',
        links: [
          l(
            'NeetCode',
            'https://neetcode.io/',
            'Roadmap de padrões e a lista NeetCode 150, cada problema com explicação em vídeo. O melhor ponto de partida para entrevistas.',
            ['en', 'vídeo', 'prática'],
          ),
          l(
            'Grind 75',
            'https://www.techinterviewhandbook.org/grind75/',
            'Uma lista de 75 problemas que se ajusta às semanas e horas que você tem até a entrevista.',
            ['en', 'guia'],
          ),
          l(
            'Grokking the Coding Interview Patterns',
            'https://www.educative.io/courses/grokking-coding-interview',
            'Os padrões de problemas de entrevista explicados em texto, com exercícios no navegador em várias linguagens.',
            ['en', 'pago', 'curso', 'interativo'],
          ),
          l(
            'Grokking Dynamic Programming',
            'https://www.educative.io/courses/grokking-dynamic-programming-interview',
            'Programação dinâmica dividida em padrões, do problema da mochila às subsequências.',
            ['en', 'pago', 'curso', 'interativo'],
          ),
        ],
      },
      {
        title: 'Para praticar',
        links: [
          l(
            'LeetCode',
            'https://leetcode.com/',
            'O juiz online que as empresas usam como referência, com milhares de problemas e discussões de soluções.',
            ['en', 'prática'],
          ),
          l(
            'LeetCode: Top Interview 150',
            'https://leetcode.com/studyplan/top-interview-150/',
            'Plano de estudo da LeetCode com os 150 clássicos de entrevista, em ordem de tema.',
            ['en', 'prática'],
          ),
          l(
            'HackerRank',
            'https://www.hackerrank.com/',
            'Trilhas por linguagem e por tema; muitas empresas aplicam testes técnicos aqui.',
            ['en', 'prática'],
          ),
          l(
            'Exercism',
            'https://exercism.org/',
            'Exercícios em mais de 70 linguagens, com mentoria gratuita de pessoas que revisam o seu código.',
            ['en', 'prática'],
          ),
          l(
            'Codewars',
            'https://www.codewars.com/',
            'Desafios curtos (katas) por nível; depois de resolver, você vê as soluções de outras pessoas.',
            ['en', 'prática'],
          ),
          l(
            'Beecrowd',
            'https://judge.beecrowd.com/',
            'O antigo URI Online Judge: problemas em português, muito usados em maratonas de programação no Brasil.',
            ['pt', 'prática'],
          ),
          l(
            'Advent of Code',
            'https://adventofcode.com/',
            'Um quebra-cabeça de programação por dia em dezembro, com o arquivo de todos os anos para treinar.',
            ['en', 'prática'],
          ),
        ],
      },
      {
        title: 'Para entender',
        links: [
          l(
            'VisuAlgo',
            'https://visualgo.net/en',
            'Animações de algoritmos e estruturas de dados (ordenação, grafos, árvores) passo a passo.',
            ['en', 'interativo'],
          ),
        ],
      },
    ],
  },
  {
    file: 'Entrevistas e system design',
    title: 'Entrevistas e system design',
    icon: 'messages-square',
    order: 30,
    tags: [
      'entrevistas',
      'system-design',
      'design-de-sistemas',
      'carreira',
      'sistemas-distribuidos',
    ],
    about:
      'Preparação para entrevistas técnicas: design de sistemas, entrevistas comportamentais e o caminho até a oferta.',
    start: {
      text: 'Leia o Tech Interview Handbook para entender o processo inteiro. Para system design, comece pelo System Design Primer (gratuito) e depois faça o Grokking System Design da Educative ou o curso da ByteByteGo.\nPara ir fundo, Designing Data-Intensive Applications é o livro.',
    },
    sections: [
      {
        title: 'O processo',
        links: [
          l(
            'Tech Interview Handbook',
            'https://www.techinterviewhandbook.org/',
            'Guia gratuito do processo inteiro: currículo, algoritmos, comportamental e negociação.',
            ['en', 'guia'],
          ),
          l(
            'Grokking the Behavioral Interview',
            'https://www.educative.io/courses/grokking-the-behavioral-interview',
            'Como contar suas experiências nas perguntas comportamentais, com exemplos de boas respostas.',
            ['en', 'pago', 'curso'],
          ),
        ],
      },
      {
        title: 'System design',
        links: [
          l(
            'System Design Primer',
            'https://github.com/donnemartin/system-design-primer',
            'O repositório clássico: escalabilidade, cache, filas, bancos, com exercícios de design resolvidos.',
            ['en', 'guia'],
          ),
          l(
            'Grokking System Design Interview',
            'https://www.educative.io/courses/grokking-the-system-design-interview',
            'O curso mais conhecido de system design para entrevistas: blocos de construção e dezenas de sistemas reais.',
            ['en', 'pago', 'curso', 'interativo'],
          ),
          l(
            'System Design Deep Dive',
            'https://www.educative.io/courses/system-design-deep-dive-real-world-distributed-systems',
            'Como sistemas reais (bancos, filas, caches distribuídos) foram desenhados, para quem já passou do básico.',
            ['en', 'pago', 'curso'],
          ),
          l(
            'ByteByteGo',
            'https://bytebytego.com/',
            'O curso de Alex Xu, autor de System Design Interview, com diagramas claros de dezenas de sistemas.',
            ['en', 'pago', 'curso'],
          ),
          l(
            'ByteByteGo no YouTube',
            'https://www.youtube.com/@ByteByteGo',
            'Vídeos curtos e muito visuais sobre como as coisas funcionam: APIs, bancos, filas, protocolos.',
            ['en', 'vídeo'],
          ),
          l(
            'Hello Interview: System Design in a Hurry',
            'https://www.hellointerview.com/learn/system-design/in-a-hurry/introduction',
            'Um roteiro direto de system design escrito por entrevistadores de grandes empresas.',
            ['en', 'guia'],
          ),
          l(
            'roadmap.sh: System Design',
            'https://roadmap.sh/system-design',
            'O mapa dos tópicos de design de sistemas, cada um com links para estudar.',
            ['en', 'guia'],
          ),
        ],
      },
      {
        title: 'Para aprofundar',
        links: [
          l(
            'Designing Data-Intensive Applications',
            'https://dataintensive.net/',
            'O livro de Martin Kleppmann sobre dados em sistemas distribuídos: replicação, partição, transações, streams.',
            ['en', 'livro', 'pago'],
          ),
          l(
            'interviewing.io',
            'https://interviewing.io/',
            'Entrevistas simuladas com engenheiros de grandes empresas, e gravações de entrevistas reais para assistir.',
            ['en', 'prática', 'pago'],
          ),
        ],
      },
    ],
  },
  {
    file: 'Git e GitHub',
    title: 'Git e GitHub',
    icon: 'git-branch',
    order: 40,
    tags: ['git', 'github', 'versionamento', 'controle-de-versao'],
    about:
      'Versionar código sem medo: commits, branches, merge, rebase e o trabalho em equipe no GitHub.',
    start: {
      text: 'Faça o Learn Git Branching até o fim: ele mostra a árvore de commits mudando a cada comando. Depois use o Pro Git (em português) como referência.',
    },
    sections: [
      {
        title: 'Para aprender',
        links: [
          l(
            'Learn Git Branching',
            'https://learngitbranching.js.org/',
            'Jogo interativo que desenha o que cada comando faz com os commits. Tem versão em português.',
            ['pt', 'interativo', 'prática'],
          ),
          l(
            'Pro Git (em português)',
            'https://git-scm.com/book/pt-br/v2',
            'O livro oficial do Git, gratuito e traduzido: do básico ao funcionamento interno.',
            ['pt', 'livro'],
          ),
          l(
            'GitHub Skills',
            'https://skills.github.com/',
            'Cursos práticos dentro do próprio GitHub: pull requests, Actions, Pages, revisão de código.',
            ['en', 'prática', 'interativo'],
          ),
          l(
            'Atlassian Git Tutorials',
            'https://www.atlassian.com/git/tutorials',
            'Tutoriais bem ilustrados sobre fluxos de trabalho (Gitflow, trunk-based) e comandos avançados.',
            ['en', 'guia'],
          ),
        ],
      },
      {
        title: 'Para praticar',
        links: [
          l(
            'Oh My Git!',
            'https://ohmygit.org/',
            'Jogo de código aberto que ensina Git com cartas e um repositório de verdade.',
            ['en', 'interativo'],
          ),
          l(
            'Learn Git (Educative)',
            'https://www.educative.io/courses/learn-git',
            'Curso de Git com terminal no navegador, para praticar sem medo de estragar nada.',
            ['en', 'pago', 'curso', 'interativo'],
          ),
          l(
            'roadmap.sh: Git e GitHub',
            'https://roadmap.sh/git-github',
            'O mapa dos tópicos de Git e GitHub, do primeiro commit ao trabalho em equipe.',
            ['en', 'guia'],
          ),
        ],
      },
    ],
  },
  {
    file: 'HTML e CSS',
    title: 'HTML e CSS',
    icon: 'paintbrush',
    order: 50,
    tags: ['html', 'css', 'frontend', 'layout', 'flexbox', 'grid'],
    about:
      'A base de toda interface web: estrutura semântica, layout com Flexbox e Grid, e CSS que não vira bagunça.',
    start: {
      text: 'Faça o Learn CSS do web.dev e os guias interativos de Flexbox e Grid do Josh Comeau. Para fixar, jogue Flexbox Froggy e Grid Garden, e então faça os desafios do Frontend Mentor.',
    },
    sections: [
      {
        title: 'Para aprender',
        links: [
          l(
            'web.dev: Learn CSS',
            'https://web.dev/learn/css',
            'Curso completo de CSS do time do Chrome, do box model às camadas em cascata.',
            ['en', 'curso'],
          ),
          l(
            'Guia interativo de Flexbox',
            'https://www.joshwcomeau.com/css/interactive-guide-to-flexbox/',
            'Josh Comeau explica Flexbox com demonstrações que você mexe. Muda a forma de pensar layout.',
            ['en', 'artigo', 'interativo'],
          ),
          l(
            'Guia interativo de CSS Grid',
            'https://www.joshwcomeau.com/css/interactive-guide-to-grid/',
            'O mesmo cuidado para Grid: linhas, áreas e layouts responsivos sem media query.',
            ['en', 'artigo', 'interativo'],
          ),
          l(
            'CSS for JavaScript Developers',
            'https://css-for-js.dev/',
            'O curso do Josh Comeau para quem programa mas sofre com CSS: entender, não decorar.',
            ['en', 'pago', 'curso', 'interativo'],
          ),
          l(
            'Learn HTML, CSS, and JavaScript from Scratch',
            'https://www.educative.io/courses/learn-html-css-javascript-from-scratch',
            'Curso da Educative do zero, com editor no navegador em cada lição.',
            ['en', 'pago', 'curso'],
          ),
        ],
      },
      {
        title: 'Para praticar',
        links: [
          l(
            'Flexbox Froggy',
            'https://flexboxfroggy.com/',
            'Jogo curto que ensina as propriedades do Flexbox. Tem português.',
            ['pt', 'interativo', 'prática'],
          ),
          l('Grid Garden', 'https://cssgridgarden.com/', 'Do mesmo autor, para CSS Grid.', [
            'pt',
            'interativo',
            'prática',
          ]),
          l(
            'Frontend Mentor',
            'https://www.frontendmentor.io/',
            'Desafios com o design pronto para você reproduzir: o melhor treino de layout real.',
            ['en', 'prática'],
          ),
        ],
      },
      {
        title: 'Para consultar',
        links: [
          l(
            'A Complete Guide to Flexbox',
            'https://css-tricks.com/snippets/css/a-guide-to-flexbox/',
            'A colinha de Flexbox mais consultada da web.',
            ['en', 'guia'],
          ),
          l(
            'Kevin Powell',
            'https://www.youtube.com/@KevinPowell',
            'O canal de CSS mais didático do YouTube: layout, responsividade e truques modernos.',
            ['en', 'vídeo'],
          ),
          l(
            'roadmap.sh: Frontend',
            'https://roadmap.sh/frontend',
            'O mapa da carreira de frontend, para ver o que vem depois de HTML e CSS.',
            ['en', 'guia'],
          ),
        ],
      },
    ],
  },
  {
    file: 'JavaScript',
    title: 'JavaScript',
    icon: 'braces',
    order: 60,
    tags: ['javascript', 'linguagens', 'ecmascript'],
    about:
      'A linguagem da web, a fundo: tipos, escopo, closures, assincronia e o funcionamento por baixo.',
    start: {
      text: 'Leia o javascript.info do começo ao fim: é o tutorial mais completo e direto. Em paralelo, faça os 30 projetos do JavaScript30. Para entender o porquê das coisas, You Don’t Know JS.',
    },
    sections: [
      {
        title: 'Para aprender',
        links: [
          l(
            'javascript.info',
            'https://javascript.info/',
            'O tutorial moderno mais completo de JavaScript, do básico a eventos, módulos e assincronia, com exercícios.',
            ['en', 'guia'],
          ),
          l(
            'Eloquent JavaScript',
            'https://eloquentjavascript.net/',
            'Livro gratuito que ensina programação usando JavaScript, com exercícios no navegador.',
            ['en', 'livro'],
          ),
          l(
            'MDN: Guia de JavaScript',
            'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide',
            'O guia da Mozilla, organizado por conceito: a referência para tirar dúvidas.',
            ['en', 'guia'],
          ),
          l(
            'Learn JavaScript (Educative)',
            'https://www.educative.io/courses/learn-javascript',
            'Curso interativo de JavaScript com exercícios em cada lição.',
            ['en', 'pago', 'curso', 'interativo'],
          ),
        ],
      },
      {
        title: 'Para praticar',
        links: [
          l(
            'JavaScript30',
            'https://javascript30.com/',
            '30 projetos pequenos em 30 dias, sem framework, com vídeo do Wes Bos.',
            ['en', 'vídeo', 'prática'],
          ),
          l(
            'Execute Program',
            'https://www.executeprogram.com/',
            'Lições curtas de JavaScript, TypeScript e SQL com revisão espaçada embutida.',
            ['en', 'pago', 'interativo'],
          ),
        ],
      },
      {
        title: 'Para aprofundar',
        links: [
          l(
            'You Don’t Know JS',
            'https://github.com/getify/You-Dont-Know-JS',
            'Série de livros gratuitos de Kyle Simpson sobre escopo, closures, this e protótipos.',
            ['en', 'livro'],
          ),
          l(
            'Fireship',
            'https://www.youtube.com/@Fireship',
            'Vídeos rápidos e densos sobre JavaScript e o ecossistema web.',
            ['en', 'vídeo'],
          ),
          l(
            'roadmap.sh: JavaScript',
            'https://roadmap.sh/javascript',
            'Todos os tópicos da linguagem em um mapa, com links para cada um.',
            ['en', 'guia'],
          ),
        ],
      },
    ],
  },
  {
    file: 'TypeScript',
    title: 'TypeScript',
    icon: 'file-code',
    order: 70,
    tags: ['typescript', 'linguagens', 'tipos'],
    about:
      'Tipos que ajudam em vez de atrapalhar: do básico aos genéricos, tipos condicionais e TypeScript com React.',
    start: {
      text: 'Leia o Handbook oficial e faça os tutoriais gratuitos do Total TypeScript. Quando quiser treinar tipos de verdade, vá para o Type Challenges.\nCom Educative, o Learn TypeScript cobre a base e o Advanced TypeScript Masterclass vai fundo.',
    },
    sections: [
      {
        title: 'Para aprender',
        links: [
          l(
            'TypeScript Handbook',
            'https://www.typescriptlang.org/docs/handbook/intro.html',
            'O guia oficial, curto e bem escrito: a melhor primeira leitura.',
            ['en', 'guia'],
          ),
          l(
            'Total TypeScript',
            'https://www.totaltypescript.com/',
            'O material de Matt Pocock: tutoriais gratuitos com exercícios e workshops pagos para ir fundo.',
            ['en', 'curso', 'interativo'],
          ),
          l(
            'Total TypeScript Essentials',
            'https://www.totaltypescript.com/books/total-typescript-essentials',
            'O livro do Matt Pocock, gratuito online, para usar TypeScript no dia a dia.',
            ['en', 'livro'],
          ),
          l(
            'Learn TypeScript (Educative)',
            'https://www.educative.io/courses/learn-typescript-complete-course',
            'Curso completo para iniciantes, com exercícios no navegador.',
            ['en', 'pago', 'curso', 'interativo'],
          ),
          l(
            'Advanced TypeScript Masterclass',
            'https://www.educative.io/courses/advanced-typescript-masterclass',
            'Tipos avançados: genéricos, condicionais, mapeados e inferência.',
            ['en', 'pago', 'curso'],
          ),
        ],
      },
      {
        title: 'Para praticar',
        links: [
          l(
            'Type Challenges',
            'https://github.com/type-challenges/type-challenges',
            'Desafios de tipos do fácil ao extremo, resolvidos no playground.',
            ['en', 'prática'],
          ),
          l(
            'Execute Program: TypeScript',
            'https://www.executeprogram.com/courses/typescript',
            'Lições interativas curtas com revisão espaçada.',
            ['en', 'pago', 'interativo'],
          ),
          l(
            'TypeScript Playground',
            'https://www.typescriptlang.org/play/',
            'Teste um trecho e veja o JavaScript gerado e os tipos inferidos.',
            ['en', 'interativo'],
          ),
        ],
      },
      {
        title: 'Para aprofundar',
        links: [
          l(
            'TypeScript Deep Dive',
            'https://basarat.gitbook.io/typescript',
            'Livro gratuito de Basarat sobre o funcionamento da linguagem e boas práticas.',
            ['en', 'livro'],
          ),
          l(
            'Matt Pocock',
            'https://www.youtube.com/@mattpocockuk',
            'Vídeos curtos sobre recursos e truques de TypeScript.',
            ['en', 'vídeo'],
          ),
          l(
            'roadmap.sh: TypeScript',
            'https://roadmap.sh/typescript',
            'O mapa dos tópicos de TypeScript.',
            ['en', 'guia'],
          ),
        ],
      },
    ],
  },
  {
    file: 'Python',
    title: 'Python',
    icon: 'code',
    order: 80,
    tags: ['python', 'linguagens'],
    about:
      'Python do zero ao código idiomático: lógica, automação, orientação a objetos e boas práticas.',
    start: {
      text: 'Do zero, em português: Curso em Vídeo Python (Mundo 1 a 3). Em inglês, o CS50P é excelente. Depois, pratique no Exercism e leia o tutorial oficial.\nCom Educative: Learn Python 3 from Scratch e, em seguida, o de orientação a objetos.',
    },
    sections: [
      {
        title: 'Para começar',
        links: [
          l(
            'Curso em Vídeo: Python 3',
            'https://www.cursoemvideo.com/curso/python-3-mundo-1/',
            'O curso do Gustavo Guanabara em três “mundos”, com mais de cem exercícios.',
            ['pt', 'vídeo', 'curso'],
          ),
          l(
            'Tutorial oficial do Python',
            'https://docs.python.org/pt-br/3/tutorial/',
            'O tutorial da documentação, traduzido: curto e preciso.',
            ['pt', 'guia'],
          ),
          l(
            'CS50’s Introduction to Programming with Python',
            'https://cs50.harvard.edu/python/',
            'O CS50 focado em Python: funções, exceções, testes, bibliotecas e orientação a objetos.',
            ['en', 'curso', 'vídeo'],
          ),
          l(
            'Python for Everybody',
            'https://www.py4e.com/',
            'Curso gratuito do Dr. Chuck para quem nunca programou, com livro e vídeos.',
            ['en', 'curso', 'vídeo'],
          ),
          l(
            'Learn Python 3 from Scratch',
            'https://www.educative.io/courses/learn-python-3-from-scratch',
            'Curso da Educative com código no navegador do início ao fim.',
            ['en', 'pago', 'curso', 'interativo'],
          ),
        ],
      },
      {
        title: 'Para praticar',
        links: [
          l(
            'Exercism: Python',
            'https://exercism.org/tracks/python',
            'Exercícios com mentoria gratuita para escrever Python idiomático.',
            ['en', 'prática'],
          ),
          l(
            'Automate the Boring Stuff',
            'https://automatetheboringstuff.com/',
            'Livro gratuito de Python para automatizar tarefas reais: planilhas, arquivos, web.',
            ['en', 'livro', 'prática'],
          ),
          l(
            'Python Tutor',
            'https://pythontutor.com/',
            'Mostra, passo a passo, o que acontece com as variáveis e a memória enquanto o código roda.',
            ['en', 'interativo'],
          ),
        ],
      },
      {
        title: 'Para aprofundar',
        links: [
          l(
            'Real Python',
            'https://realpython.com/',
            'Tutoriais longos e bem feitos sobre quase tudo em Python.',
            ['en', 'artigo'],
          ),
          l(
            'Learn Object-Oriented Programming in Python',
            'https://www.educative.io/courses/learn-object-oriented-programming-in-python',
            'Classes, herança e composição em Python, com exercícios.',
            ['en', 'pago', 'curso'],
          ),
          l(
            'Fluent Python',
            'https://www.fluentpython.com/',
            'O livro de Luciano Ramalho para escrever Python como quem conhece a linguagem por dentro.',
            ['en', 'livro', 'pago'],
          ),
          l(
            'Corey Schafer',
            'https://www.youtube.com/@coreyms',
            'Os tutoriais em vídeo de Python mais claros do YouTube.',
            ['en', 'vídeo'],
          ),
        ],
      },
    ],
  },
  {
    file: 'React',
    title: 'React',
    icon: 'atom',
    order: 90,
    tags: ['react', 'hooks', 'frontend'],
    about:
      'Componentes, estado, efeitos e como pensar em React, da primeira tela às aplicações grandes.',
    start: {
      text: 'Leia o Learn do react.dev inteiro: ele foi reescrito com hooks e exercícios. Depois, faça a parte 1 do Full Stack Open. Para ir fundo, The Joy of React ou Epic React.\nCom Educative: Learn React 19 e Using TypeScript with React.',
    },
    sections: [
      {
        title: 'Para aprender',
        links: [
          l(
            'react.dev: Learn',
            'https://react.dev/learn',
            'A documentação oficial, com explicações, diagramas e exercícios. O melhor começo.',
            ['en', 'guia', 'interativo'],
          ),
          l(
            'Full Stack Open: parte 1',
            'https://fullstackopen.com/en/part1/',
            'A introdução a React do curso da Universidade de Helsinque, com exercícios entregues.',
            ['en', 'curso', 'prática'],
          ),
          l(
            'Scrimba: Learn React',
            'https://scrimba.com/learn-react-c0e',
            'Aulas em vídeo em que você pausa e edita o código na própria tela.',
            ['en', 'curso', 'interativo'],
          ),
          l(
            'Learn React 19 (Educative)',
            'https://www.educative.io/courses/learn-react',
            'Curso completo de React moderno com exercícios no navegador.',
            ['en', 'pago', 'curso', 'interativo'],
          ),
          l(
            'Using TypeScript with React',
            'https://www.educative.io/courses/using-typescript-with-react',
            'Tipar props, estado, eventos e contextos de um app React.',
            ['en', 'pago', 'curso'],
          ),
        ],
      },
      {
        title: 'Para ir fundo',
        links: [
          l(
            'The Joy of React',
            'https://www.joyofreact.com/',
            'O curso do Josh Comeau: modelo mental de React, com exercícios e projetos.',
            ['en', 'pago', 'curso', 'interativo'],
          ),
          l(
            'Epic React',
            'https://www.epicreact.dev/',
            'Os workshops de Kent C. Dodds: hooks avançados, padrões, desempenho e testes.',
            ['en', 'pago', 'curso', 'prática'],
          ),
          l(
            'Practical React Query',
            'https://tkdodo.eu/blog/practical-react-query',
            'A série de artigos de referência sobre dados do servidor com TanStack Query.',
            ['en', 'artigo'],
          ),
        ],
      },
      {
        title: 'Em português',
        links: [
          l(
            'Rocketseat: Formação React',
            'https://www.rocketseat.com.br/produtos/desenvolvimento/react-2025',
            'Formação completa de React com projetos.',
            ['pt', 'pago', 'curso'],
          ),
          l(
            'Alura: React com TypeScript',
            'https://www.alura.com.br/formacao-react-ts',
            'Formação de React com TypeScript focada em produtividade e qualidade.',
            ['pt', 'pago', 'curso'],
          ),
        ],
      },
      {
        title: 'Para consultar',
        links: [
          l(
            'Web Dev Simplified',
            'https://www.youtube.com/@WebDevSimplified',
            'Vídeos claros sobre hooks e padrões de React.',
            ['en', 'vídeo'],
          ),
          l('roadmap.sh: React', 'https://roadmap.sh/react', 'O mapa do ecossistema React.', [
            'en',
            'guia',
          ]),
        ],
      },
    ],
  },
  {
    file: 'Next.js',
    title: 'Next.js',
    icon: 'layers',
    order: 100,
    tags: ['next.js', 'nextjs', 'react', 'server-components'],
    about:
      'React no servidor: rotas, renderização, Server Components, dados e publicação com Next.js.',
    start: {
      text: 'Faça o curso oficial do Next.js Learn: você constrói um painel completo com o App Router. Para entender Server Components, leia o artigo do Josh Comeau. Para um curso completo, The Road to Next.',
    },
    sections: [
      {
        title: 'Para aprender',
        links: [
          l(
            'Next.js Learn',
            'https://nextjs.org/learn',
            'O curso oficial e gratuito: um painel completo com rotas, dados, autenticação e publicação.',
            ['en', 'curso', 'prática'],
          ),
          l(
            'Documentação do Next.js',
            'https://nextjs.org/docs',
            'A documentação oficial, organizada por tarefa (rotas, dados, cache).',
            ['en', 'guia'],
          ),
          l(
            'Making Sense of React Server Components',
            'https://www.joshwcomeau.com/react/server-components/',
            'O melhor texto para entender o que muda com os Server Components.',
            ['en', 'artigo'],
          ),
        ],
      },
      {
        title: 'Para ir fundo',
        links: [
          l(
            'The Road to Next',
            'https://www.road-to-next.com/',
            'Curso full stack de Next.js de Robin Wieruch, do zero a um app em produção.',
            ['en', 'pago', 'curso'],
          ),
          l(
            'Create T3 App',
            'https://create.t3.gg/',
            'Um ponto de partida tipado de ponta a ponta (Next.js, tRPC, Prisma) com documentação das escolhas.',
            ['en', 'guia'],
          ),
          l(
            'Vercel no YouTube',
            'https://www.youtube.com/@VercelHQ',
            'Vídeos do time que faz o Next.js sobre recursos novos e padrões.',
            ['en', 'vídeo'],
          ),
          l('roadmap.sh: Next.js', 'https://roadmap.sh/nextjs', 'O mapa dos tópicos de Next.js.', [
            'en',
            'guia',
          ]),
        ],
      },
    ],
  },
  {
    file: 'React Native',
    title: 'React Native',
    icon: 'smartphone',
    order: 110,
    tags: ['react-native', 'expo', 'mobile', 'firebase', 'redux', 'redux-toolkit'],
    about:
      'Apps para Android e iOS com React: Expo, navegação, dados no Firebase e estado com Redux Toolkit.',
    start: {
      text: 'Comece pelo tutorial do Expo: em uma tarde você tem um app no celular. Depois, a parte 10 do Full Stack Open. Para estado global, o Redux Essentials; para dados, o React Native Firebase.',
    },
    sections: [
      {
        title: 'Para aprender',
        links: [
          l(
            'Tutorial do Expo',
            'https://docs.expo.dev/tutorial/introduction/',
            'O tutorial oficial: um app completo, rodando no seu celular, passo a passo.',
            ['en', 'curso', 'prática'],
          ),
          l(
            'Expo Router',
            'https://docs.expo.dev/router/introduction/',
            'Navegação por arquivos no Expo, o jeito recomendado hoje.',
            ['en', 'guia'],
          ),
          l(
            'Documentação do React Native',
            'https://reactnative.dev/docs/getting-started',
            'Os componentes e as APIs do React Native, com exemplos que rodam no navegador.',
            ['en', 'guia'],
          ),
          l(
            'Full Stack Open: parte 10',
            'https://fullstackopen.com/en/part10/',
            'React Native com Expo, formulários, testes e integração com uma API.',
            ['en', 'curso', 'prática'],
          ),
        ],
      },
      {
        title: 'Dados e estado',
        links: [
          l(
            'Redux Essentials',
            'https://redux.js.org/tutorials/essentials/part-1-overview-concepts',
            'O tutorial oficial de Redux Toolkit e RTK Query, com um app de exemplo.',
            ['en', 'guia'],
          ),
          l(
            'React Native Firebase',
            'https://rnfirebase.io/',
            'A biblioteca e o guia para autenticação, Firestore e notificações no React Native.',
            ['en', 'guia'],
          ),
          l(
            'Ignite',
            'https://github.com/infinitered/ignite',
            'O modelo de projeto da Infinite Red, com as escolhas de quem faz apps React Native há anos.',
            ['en', 'guia'],
          ),
        ],
      },
      {
        title: 'Para ir além',
        links: [
          l(
            'Rocketseat: Formação React Native',
            'https://www.rocketseat.com.br/produtos/desenvolvimento/react-native-2025',
            'Formação completa de React Native em português.',
            ['pt', 'pago', 'curso'],
          ),
          l(
            'William Candillon',
            'https://www.youtube.com/@wcandillon',
            'Animações e gráficos avançados em React Native (Reanimated, Skia).',
            ['en', 'vídeo'],
          ),
          l(
            'roadmap.sh: React Native',
            'https://roadmap.sh/react-native',
            'O mapa dos tópicos de React Native.',
            ['en', 'guia'],
          ),
        ],
      },
    ],
  },
  {
    file: 'Node.js e Express',
    title: 'Node.js e Express',
    icon: 'server',
    order: 120,
    tags: ['node', 'nodejs', 'node.js', 'express', 'backend', 'nestjs'],
    about:
      'JavaScript no servidor: o event loop, APIs com Express, organização de projeto e boas práticas.',
    start: {
      text: 'Faça a parte 3 do Full Stack Open (uma API com Express e MongoDB) e o tutorial de Express da MDN. Leia o Node.js Best Practices quando o projeto crescer.\nCom Educative: Learn Node.js: The Complete Course for Beginners.',
    },
    sections: [
      {
        title: 'Para aprender',
        links: [
          l(
            'Learn Node.js',
            'https://nodejs.org/learn',
            'O guia oficial: módulos, assincronia, event loop, arquivos e HTTP.',
            ['en', 'guia'],
          ),
          l(
            'Full Stack Open: parte 3',
            'https://fullstackopen.com/en/part3/',
            'Uma API REST com Node, Express e MongoDB, do zero à publicação.',
            ['en', 'curso', 'prática'],
          ),
          l(
            'MDN: Express e Node',
            'https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Server-side/Express_Nodejs',
            'O tutorial da Mozilla: um site completo com Express, rotas, banco e formulários.',
            ['en', 'curso'],
          ),
          l(
            'The Odin Project: NodeJS',
            'https://www.theodinproject.com/paths/full-stack-javascript/courses/nodejs',
            'O curso de Node da Odin, com projetos para entregar.',
            ['en', 'curso', 'prática'],
          ),
          l(
            'Learn Node.js (Educative)',
            'https://www.educative.io/courses/learn-nodejs-complete-course-for-beginners',
            'Curso completo para iniciantes com código no navegador.',
            ['en', 'pago', 'curso', 'interativo'],
          ),
          l(
            'Alura: APIs com Node.js e Express',
            'https://www.alura.com.br/formacao-node-js-express',
            'Formação em português para construir APIs com Node e Express.',
            ['pt', 'pago', 'curso'],
          ),
        ],
      },
      {
        title: 'Para fazer direito',
        links: [
          l(
            'Node.js Best Practices',
            'https://github.com/goldbergyoni/nodebestpractices',
            'Mais de cem boas práticas de estrutura, erros, segurança e produção, comentadas.',
            ['en', 'guia'],
          ),
          l(
            'Guia de rotas do Express',
            'https://expressjs.com/en/guide/routing/',
            'Rotas, middlewares e tratamento de erros, direto da fonte.',
            ['en', 'guia'],
          ),
          l(
            'Node.js Design Patterns',
            'https://nodejsdesignpatterns.com/',
            'O livro sobre padrões assíncronos, streams e arquitetura em Node.',
            ['en', 'livro', 'pago'],
          ),
          l(
            'Documentação do NestJS',
            'https://docs.nestjs.com/',
            'Para quando o projeto pede estrutura: módulos, injeção de dependência e testes.',
            ['en', 'guia'],
          ),
          l('roadmap.sh: Node.js', 'https://roadmap.sh/nodejs', 'O mapa dos tópicos de Node.js.', [
            'en',
            'guia',
          ]),
        ],
      },
    ],
  },
  {
    file: 'APIs',
    title: 'APIs: REST, gRPC e GraphQL',
    icon: 'network',
    order: 130,
    tags: ['api', 'apis', 'rest', 'grpc', 'graphql', 'http', 'openapi'],
    about:
      'Como desenhar e construir APIs: HTTP a fundo, REST bem feito, GraphQL, gRPC e documentação com OpenAPI.',
    start: {
      text: 'Entenda HTTP pela MDN e leia o guia de design de APIs da Microsoft. Para GraphQL, How to GraphQL e os tutoriais da Apollo; para gRPC, a introdução e o quickstart oficiais.\nCom Educative, o Grokking the Product Architecture Interview treina o design de APIs.',
    },
    sections: [
      {
        title: 'HTTP e REST',
        links: [
          l(
            'MDN: visão geral do HTTP',
            'https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Overview',
            'Como o HTTP funciona: métodos, cabeçalhos, status, cache e conexões.',
            ['en', 'guia'],
          ),
          l(
            'Boas práticas de design de API (Microsoft)',
            'https://learn.microsoft.com/en-us/azure/architecture/best-practices/api-design',
            'Recursos, verbos, paginação, versionamento e erros numa API REST.',
            ['en', 'guia'],
          ),
          l(
            'Zalando RESTful API Guidelines',
            'https://opensource.zalando.com/restful-api-guidelines/',
            'As regras de API de uma grande empresa, com o porquê de cada uma.',
            ['en', 'guia'],
          ),
          l(
            'OpenAPI: Learn',
            'https://learn.openapis.org/',
            'O guia oficial para descrever uma API em OpenAPI.',
            ['en', 'guia'],
          ),
          l(
            'Postman Academy',
            'https://academy.postman.com/',
            'Cursos gratuitos de testes e documentação de APIs com o Postman.',
            ['en', 'curso'],
          ),
        ],
      },
      {
        title: 'GraphQL',
        links: [
          l(
            'How to GraphQL',
            'https://www.howtographql.com/',
            'O tutorial completo e gratuito de GraphQL, do esquema ao servidor e ao cliente.',
            ['en', 'curso'],
          ),
          l(
            'GraphQL: Learn',
            'https://graphql.org/learn/',
            'A introdução oficial: consultas, mutações, esquema e boas práticas.',
            ['en', 'guia'],
          ),
          l(
            'Apollo Odyssey',
            'https://www.apollographql.com/tutorials/',
            'Cursos interativos e gratuitos da Apollo de GraphQL com Node e React.',
            ['en', 'curso', 'interativo'],
          ),
        ],
      },
      {
        title: 'gRPC',
        links: [
          l(
            'Introdução ao gRPC',
            'https://grpc.io/docs/what-is-grpc/introduction/',
            'O que é gRPC, Protocol Buffers e quando usar.',
            ['en', 'guia'],
          ),
          l(
            'gRPC com Node: quickstart',
            'https://grpc.io/docs/languages/node/quickstart/',
            'Um cliente e um servidor gRPC em Node em poucos minutos.',
            ['en', 'prática'],
          ),
        ],
      },
      {
        title: 'Para desenhar',
        links: [
          l(
            'Grokking the Product Architecture Interview',
            'https://www.educative.io/courses/grokking-the-product-architecture-interview',
            'O curso de design de APIs da Educative: estilos (REST, GraphQL, gRPC), segurança e casos reais.',
            ['en', 'pago', 'curso'],
          ),
          l(
            'roadmap.sh: API Design',
            'https://roadmap.sh/api-design',
            'O mapa dos tópicos de design de APIs.',
            ['en', 'guia'],
          ),
        ],
      },
    ],
  },
  {
    file: 'Bancos de dados',
    title: 'Bancos de dados',
    icon: 'database',
    order: 140,
    tags: ['banco-de-dados', 'bancos-de-dados', 'sql', 'postgresql', 'nosql', 'mongodb', 'redis'],
    about:
      'SQL do primeiro SELECT aos índices, modelagem, PostgreSQL, NoSQL e como os bancos funcionam por dentro.',
    start: {
      text: 'Faça o SQLBolt numa tarde e depois os exercícios do PostgreSQL Exercises. Para escrever consultas rápidas, Use The Index, Luke. Para entender o motor, as aulas da CMU.\nCom Educative: Database Design Fundamentals.',
    },
    sections: [
      {
        title: 'SQL',
        links: [
          l(
            'SQLBolt',
            'https://sqlbolt.com/',
            'Lições curtas e interativas de SQL, com exercícios em cada uma.',
            ['en', 'interativo', 'prática'],
          ),
          l(
            'Select Star SQL',
            'https://selectstarsql.com/',
            'Um livro interativo de SQL com um conjunto de dados real.',
            ['en', 'interativo', 'livro'],
          ),
          l(
            'PostgreSQL Exercises',
            'https://pgexercises.com/',
            'Exercícios de SQL no PostgreSQL, de junções a funções de janela.',
            ['en', 'prática'],
          ),
          l(
            'PostgreSQL Tutorial',
            'https://neon.com/postgresql/tutorial',
            'Tutorial completo de PostgreSQL, com exemplos de cada comando.',
            ['en', 'guia'],
          ),
          l('roadmap.sh: SQL', 'https://roadmap.sh/sql', 'O mapa dos tópicos de SQL.', [
            'en',
            'guia',
          ]),
        ],
      },
      {
        title: 'Modelagem e desempenho',
        links: [
          l(
            'Use The Index, Luke',
            'https://use-the-index-luke.com/',
            'O guia de índices e desempenho de SQL para quem programa.',
            ['en', 'livro'],
          ),
          l(
            'Database Design Fundamentals',
            'https://www.educative.io/courses/database-design-fundamentals',
            'Modelagem relacional, normalização e projeto de esquemas, com exercícios.',
            ['en', 'pago', 'curso'],
          ),
          l(
            'Prisma Data Guide',
            'https://www.prisma.io/dataguide',
            'Artigos claros sobre modelagem, bancos relacionais e NoSQL.',
            ['en', 'artigo'],
          ),
        ],
      },
      {
        title: 'Por dentro e além do SQL',
        links: [
          l(
            'CMU 15-445: Database Systems',
            'https://15445.courses.cs.cmu.edu/',
            'As aulas de Andy Pavlo sobre como um banco funciona: armazenamento, índices, transações.',
            ['en', 'curso', 'vídeo'],
          ),
          l(
            'MongoDB University',
            'https://learn.mongodb.com/',
            'Cursos gratuitos e oficiais de MongoDB.',
            ['en', 'curso'],
          ),
          l(
            'Redis University',
            'https://university.redis.io/',
            'Cursos gratuitos e oficiais de Redis: estruturas, cache e filas.',
            ['en', 'curso'],
          ),
          l(
            'Designing Data-Intensive Applications',
            'https://dataintensive.net/',
            'O livro sobre replicação, partição e consistência de dados.',
            ['en', 'livro', 'pago'],
          ),
        ],
      },
    ],
  },
  {
    file: 'Full Stack',
    title: 'Full Stack',
    icon: 'layers',
    order: 150,
    tags: ['full-stack', 'fullstack', 'pos-tech', 'web'],
    about:
      'Do navegador ao servidor e ao banco: trilhas que juntam frontend, backend e publicação.',
    start: {
      text: 'Faça o Full Stack Open inteiro: é o curso gratuito mais completo (React, Node, testes, GraphQL, TypeScript, CI/CD). Use o roadmap.sh Full Stack para ver o que falta.\nEm português, Rocketseat e Full Cycle têm formações completas.',
    },
    sections: [
      {
        title: 'Trilhas completas',
        links: [
          l(
            'Full Stack Open',
            'https://fullstackopen.com/en/',
            'O curso da Universidade de Helsinque: React, Node, MongoDB, testes, GraphQL, TypeScript e CI/CD, com exercícios.',
            ['en', 'curso', 'prática'],
          ),
          l(
            'The Odin Project: Full Stack JavaScript',
            'https://www.theodinproject.com/paths/full-stack-javascript',
            'A trilha completa em JavaScript, guiada por projetos.',
            ['en', 'curso', 'prática'],
          ),
          l(
            'CS50 Web',
            'https://cs50.harvard.edu/web/',
            'Desenvolvimento web de Harvard: Python, Django, JavaScript, SQL e testes.',
            ['en', 'curso', 'vídeo'],
          ),
          l(
            'Web Dev for Beginners (Microsoft)',
            'https://github.com/microsoft/Web-Dev-For-Beginners',
            'Doze semanas de aulas de web com projetos, da Microsoft.',
            ['en', 'curso'],
          ),
          l(
            'web.dev: Learn',
            'https://web.dev/learn',
            'Cursos do time do Chrome: HTML, CSS, JavaScript, desempenho e acessibilidade.',
            ['en', 'curso'],
          ),
          l(
            'roadmap.sh: Full Stack',
            'https://roadmap.sh/full-stack',
            'O mapa da carreira full stack.',
            ['en', 'guia'],
          ),
        ],
      },
      {
        title: 'Em português',
        links: [
          l(
            'FIAP Pós Tech',
            'https://postech.fiap.com.br/',
            'A página da pós-graduação Pós Tech da FIAP, com as turmas e o conteúdo de cada uma.',
            ['pt', 'pago', 'curso'],
          ),
          l(
            'Rocketseat: Formação Full Stack',
            'https://www.rocketseat.com.br/produtos/desenvolvimento/full-stack',
            'Formação completa de front, back e mobile com projetos.',
            ['pt', 'pago', 'curso'],
          ),
          l(
            'Full Cycle',
            'https://fullcycle.com.br/',
            'Formação de Wesley Willians em arquitetura, microsserviços, DevOps e cloud.',
            ['pt', 'pago', 'curso'],
          ),
          l(
            'Full Cycle no YouTube',
            'https://www.youtube.com/@fullcycle',
            'Lives e aulas gratuitas sobre arquitetura e desenvolvimento.',
            ['pt', 'vídeo'],
          ),
          l(
            'Rocketseat no YouTube',
            'https://www.youtube.com/@rocketseat',
            'Aulas e projetos gratuitos de web e mobile.',
            ['pt', 'vídeo'],
          ),
        ],
      },
    ],
  },
  {
    file: 'Arquitetura de software',
    title: 'Arquitetura de software',
    icon: 'blocks',
    order: 160,
    tags: [
      'clean-architecture',
      'arquitetura-limpa',
      'arquitetura-de-software',
      'arquitetura-hexagonal',
      'solid',
      'design-patterns',
      'padroes-de-projeto',
    ],
    about:
      'Clean Architecture, arquitetura hexagonal, SOLID e padrões de projeto: código que aguenta mudar.',
    start: {
      text: 'Leia o artigo The Clean Architecture e o da arquitetura hexagonal (são curtos). Use o Refactoring.Guru para os padrões de projeto, em português. Depois, o livro Clean Architecture.\nCom Educative: Software Design Patterns e Grokking the Low Level Design Interview.',
    },
    sections: [
      {
        title: 'As ideias',
        links: [
          l(
            'The Clean Architecture',
            'https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html',
            'O artigo original de Robert C. Martin, com o famoso diagrama dos círculos.',
            ['en', 'artigo'],
          ),
          l(
            'Arquitetura hexagonal',
            'https://alistair.cockburn.us/hexagonal-architecture',
            'O texto de Alistair Cockburn sobre portas e adaptadores, a base da Clean Architecture.',
            ['en', 'artigo'],
          ),
          l(
            'Software Architecture Guide',
            'https://martinfowler.com/architecture/',
            'Os artigos de Martin Fowler sobre o que é arquitetura e como ela evolui.',
            ['en', 'artigo'],
          ),
          l(
            'The Twelve-Factor App (em português)',
            'https://12factor.net/pt_br/',
            'Doze princípios para apps que rodam bem em produção.',
            ['pt', 'guia'],
          ),
        ],
      },
      {
        title: 'Padrões de projeto',
        links: [
          l(
            'Refactoring.Guru: padrões de projeto',
            'https://refactoring.guru/pt-br/design-patterns',
            'Os padrões do GoF com ilustrações, problemas reais e código em várias linguagens. Em português.',
            ['pt', 'guia'],
          ),
          l(
            'Software Design Patterns',
            'https://www.educative.io/courses/software-design-patterns-best-practices',
            'Os padrões clássicos explicados com exemplos e exercícios.',
            ['en', 'pago', 'curso'],
          ),
          l(
            'Grokking the Low Level Design Interview',
            'https://www.educative.io/courses/grokking-the-low-level-design-interview-using-ood-principles',
            'Orientação a objetos e SOLID aplicados a sistemas pequenos e completos.',
            ['en', 'pago', 'curso'],
          ),
        ],
      },
      {
        title: 'Livros e cursos',
        links: [
          l(
            'Clean Architecture (livro)',
            'https://www.oreilly.com/library/view/clean-architecture-a/9780134494272/',
            'O livro de Robert C. Martin sobre camadas, dependências e limites.',
            ['en', 'livro', 'pago'],
          ),
          l(
            'Fundamentals of Software Architecture',
            'https://www.oreilly.com/library/view/fundamentals-of-software/9781098175504/',
            'O livro de Mark Richards e Neal Ford sobre estilos de arquitetura e decisões.',
            ['en', 'livro', 'pago'],
          ),
          l(
            'Software Architecture in Applications',
            'https://www.educative.io/courses/software-architecture-in-applications',
            'Estilos de arquitetura e suas trocas, com casos práticos.',
            ['en', 'pago', 'curso'],
          ),
          l(
            'Branas.io',
            'https://branas.io/',
            'Formações ao vivo de Rodrigo Branas em Clean Code, Clean Architecture e DDD, em português.',
            ['pt', 'pago', 'curso'],
          ),
        ],
      },
    ],
  },
  {
    file: 'Domain-Driven Design',
    title: 'Domain-Driven Design',
    icon: 'puzzle',
    order: 170,
    tags: ['ddd', 'domain-driven-design', 'design-orientado-a-dominio', 'event-storming'],
    about:
      'Modelar software a partir do negócio: linguagem ubíqua, contextos delimitados, agregados e eventos.',
    start: {
      text: 'Leia o resumo de Martin Fowler e depois o livro Learning Domain-Driven Design, de Vlad Khononov (o mais didático). Use os modelos do DDD Crew para praticar.\nCom Educative: Domain Driven Design Made Easy.',
    },
    sections: [
      {
        title: 'Para entender',
        links: [
          l(
            'Domain-Driven Design (Martin Fowler)',
            'https://martinfowler.com/bliki/DomainDrivenDesign.html',
            'Um resumo curto do que é DDD e por onde seguir.',
            ['en', 'artigo'],
          ),
          l(
            'Learning Domain-Driven Design',
            'https://www.oreilly.com/library/view/learning-domain-driven-design/9781098100124/',
            'O livro de Vlad Khononov: DDD estratégico e tático com exemplos atuais.',
            ['en', 'livro', 'pago'],
          ),
          l(
            'Domain Driven Design Made Easy',
            'https://www.educative.io/courses/domain-driven-design',
            'Curso da Educative com os conceitos, a modelagem e a arquitetura hexagonal.',
            ['en', 'pago', 'curso'],
          ),
          l(
            'DDD Reference (Eric Evans)',
            'https://www.domainlanguage.com/ddd/reference/',
            'O resumo gratuito do próprio Eric Evans com todos os padrões.',
            ['en', 'livro'],
          ),
        ],
      },
      {
        title: 'Para praticar',
        links: [
          l(
            'DDD Crew',
            'https://github.com/ddd-crew',
            'Modelos gratuitos para usar em equipe: Bounded Context Canvas, Context Mapping, o processo de modelagem.',
            ['en', 'guia', 'prática'],
          ),
          l(
            'EventStorming',
            'https://www.eventstorming.com/',
            'A técnica de Alberto Brandolini para descobrir o domínio com post-its.',
            ['en', 'guia'],
          ),
          l(
            'DDD e CQRS em microsserviços (Microsoft)',
            'https://learn.microsoft.com/en-us/dotnet/architecture/microservices/microservice-ddd-cqrs-patterns/',
            'Como aplicar DDD e CQRS em serviços reais, com código.',
            ['en', 'guia'],
          ),
          l(
            'Awesome DDD',
            'https://github.com/heynickc/awesome-ddd',
            'Lista curada de livros, palestras e exemplos de DDD.',
            ['en', 'guia'],
          ),
        ],
      },
    ],
  },
  {
    file: 'Microsserviços',
    title: 'Microsserviços',
    icon: 'boxes',
    order: 180,
    tags: [
      'microsservicos',
      'microservices',
      'sistemas-distribuidos',
      'mensageria',
      'kafka',
      'rabbitmq',
    ],
    about:
      'Quando e como dividir um sistema: padrões, comunicação por mensagens, dados distribuídos e operação.',
    start: {
      text: 'Leia o artigo de Martin Fowler e navegue pelos padrões do microservices.io. O livro Building Microservices é a referência. Para mensageria, os tutoriais do RabbitMQ e os cursos de Kafka da Confluent.\nCom Educative: Microservice Architecture: Practical Implementation.',
    },
    sections: [
      {
        title: 'Para entender',
        links: [
          l(
            'Microservices (Martin Fowler)',
            'https://martinfowler.com/articles/microservices.html',
            'O artigo que definiu o termo e as características de uma arquitetura de microsserviços.',
            ['en', 'artigo'],
          ),
          l(
            'microservices.io',
            'https://microservices.io/patterns/',
            'O catálogo de padrões de Chris Richardson: saga, API gateway, outbox, CQRS.',
            ['en', 'guia'],
          ),
          l(
            'Building Microservices',
            'https://samnewman.io/books/building_microservices_2nd_edition/',
            'O livro de Sam Newman, a referência para desenhar e evoluir microsserviços.',
            ['en', 'livro', 'pago'],
          ),
          l(
            '.NET Microservices (Microsoft)',
            'https://learn.microsoft.com/en-us/dotnet/architecture/microservices/',
            'Livro gratuito da Microsoft com arquitetura, contêineres e padrões aplicados.',
            ['en', 'livro'],
          ),
        ],
      },
      {
        title: 'Para construir',
        links: [
          l(
            'Microservice Architecture: Practical Implementation',
            'https://www.educative.io/courses/microservice-architecture-practical-implementation',
            'Curso da Educative que constrói microsserviços com comunicação, segurança e implantação.',
            ['en', 'pago', 'curso'],
          ),
          l(
            'Distributed Systems for Practitioners',
            'https://www.educative.io/courses/distributed-systems-practitioners',
            'Consenso, replicação e consistência para quem trabalha com sistemas distribuídos.',
            ['en', 'pago', 'curso'],
          ),
          l(
            'Tutoriais do RabbitMQ',
            'https://www.rabbitmq.com/tutorials',
            'Filas, publicação e roteamento de mensagens em várias linguagens.',
            ['en', 'prática'],
          ),
          l(
            'Confluent Developer: cursos de Kafka',
            'https://developer.confluent.io/courses/',
            'Cursos gratuitos de Kafka, do básico a streams e arquitetura orientada a eventos.',
            ['en', 'curso', 'vídeo'],
          ),
          l(
            'Full Cycle',
            'https://fullcycle.com.br/',
            'Formação brasileira forte em microsserviços, mensageria e arquitetura.',
            ['pt', 'pago', 'curso'],
          ),
        ],
      },
    ],
  },
  {
    file: 'Microfrontends',
    title: 'Microfrontends',
    icon: 'layers',
    order: 190,
    tags: ['microfrontends', 'micro-frontends', 'module-federation', 'single-spa'],
    about:
      'Dividir um frontend grande entre times: composição, Module Federation, single-spa e as armadilhas.',
    start: {
      text: 'Leia o artigo de Cam Jackson no site de Martin Fowler: ele explica quando vale a pena. Depois, o livro de Luca Mezzalira. Para fazer, compare Module Federation e single-spa.',
    },
    sections: [
      {
        title: 'Para entender',
        links: [
          l(
            'Micro Frontends (martinfowler.com)',
            'https://martinfowler.com/articles/micro-frontends.html',
            'O artigo de referência: benefícios, custos e formas de integrar.',
            ['en', 'artigo'],
          ),
          l(
            'micro-frontends.org',
            'https://micro-frontends.org/',
            'As ideias centrais com exemplos de código usando Web Components.',
            ['en', 'guia'],
          ),
          l(
            'Building Micro-Frontends',
            'https://www.buildingmicrofrontends.com/',
            'O livro de Luca Mezzalira e os artigos dele sobre a arquitetura.',
            ['en', 'livro', 'pago'],
          ),
        ],
      },
      {
        title: 'Para construir',
        links: [
          l(
            'Module Federation',
            'https://module-federation.io/',
            'A documentação do Module Federation, para compartilhar código entre apps em tempo de execução.',
            ['en', 'guia'],
          ),
          l(
            'single-spa',
            'https://single-spa.js.org/',
            'O framework para juntar apps de frameworks diferentes numa página só.',
            ['en', 'guia'],
          ),
        ],
      },
    ],
  },
  {
    file: 'Cloud',
    title: 'Cloud',
    icon: 'cloud',
    order: 200,
    tags: ['cloud', 'nuvem', 'arquitetura-cloud', 'aws', 'azure', 'gcp'],
    about:
      'Arquitetura na nuvem com AWS, Azure e Google Cloud: serviços, boas práticas e laboratórios.',
    start: {
      text: 'Escolha uma nuvem. Para Azure, o curso AZ-900 do Microsoft Learn e o Azure Architecture Center; para AWS, o Skill Builder e o Well-Architected. Faça o Cloud Resume Challenge para juntar tudo num projeto.\nCom Educative, use os Cloud Labs para praticar na AWS sem configurar nada.',
    },
    sections: [
      {
        title: 'Azure',
        links: [
          l(
            'Azure Fundamentals (AZ-900)',
            'https://learn.microsoft.com/en-us/training/courses/az-900t00',
            'O curso gratuito oficial dos fundamentos de Azure, base para a certificação.',
            ['en', 'curso'],
          ),
          l(
            'Microsoft Learn: Azure',
            'https://learn.microsoft.com/en-us/training/azure/',
            'Todas as trilhas gratuitas de Azure, por papel e por serviço. Tem versão em português.',
            ['en', 'curso'],
          ),
          l(
            'Azure Architecture Center',
            'https://learn.microsoft.com/en-us/azure/architecture/',
            'Arquiteturas de referência, padrões de nuvem e boas práticas da Microsoft.',
            ['en', 'guia'],
          ),
        ],
      },
      {
        title: 'AWS e Google Cloud',
        links: [
          l(
            'AWS Skill Builder',
            'https://skillbuilder.aws/',
            'Os cursos oficiais da AWS, com muitos gratuitos e laboratórios.',
            ['en', 'curso'],
          ),
          l(
            'AWS Well-Architected',
            'https://aws.amazon.com/architecture/well-architected/',
            'Os seis pilares de uma boa arquitetura na nuvem, com perguntas para revisar a sua.',
            ['en', 'guia'],
          ),
          l(
            'Educative Cloud Labs',
            'https://www.educative.io/cloudlabs',
            'Laboratórios guiados na AWS, direto no navegador.',
            ['en', 'pago', 'prática'],
          ),
          l(
            'Adrian Cantrill',
            'https://learn.cantrill.io/',
            'Os cursos de certificação AWS mais profundos, com diagramas e demonstrações.',
            ['en', 'pago', 'curso'],
          ),
          l(
            'Google Skills',
            'https://www.skills.google/',
            'Os cursos e laboratórios oficiais do Google Cloud.',
            ['en', 'curso', 'prática'],
          ),
        ],
      },
      {
        title: 'Para praticar',
        links: [
          l(
            'The Cloud Resume Challenge',
            'https://cloudresumechallenge.dev/',
            'Um projeto que junta front, API, banco, infraestrutura como código e CI/CD na nuvem.',
            ['en', 'prática'],
          ),
          l(
            'roadmap.sh: AWS',
            'https://roadmap.sh/aws',
            'O mapa dos serviços da AWS por ordem de importância.',
            ['en', 'guia'],
          ),
        ],
      },
    ],
  },
  {
    file: 'DevOps',
    title: 'DevOps',
    icon: 'infinity',
    order: 210,
    tags: ['devops', 'ci-cd', 'azure-devops', 'pipelines', 'github-actions', 'terraform', 'sre'],
    about:
      'Integração e entrega contínuas, infraestrutura como código e operação: Azure DevOps, GitHub Actions, Terraform.',
    start: {
      text: 'Para Azure DevOps: leia o que é o Azure DevOps, faça os Azure DevOps Labs e siga o curso AZ-400 do Microsoft Learn. Para o resto da cultura, o roadmap.sh DevOps e o DevOps Handbook.\nEm português, LINUXtips e Alura.',
    },
    sections: [
      {
        title: 'Azure DevOps',
        links: [
          l(
            'O que é o Azure DevOps',
            'https://learn.microsoft.com/en-us/azure/devops/user-guide/what-is-azure-devops?view=azure-devops',
            'Boards, Repos, Pipelines, Test Plans e Artifacts: o mapa do serviço.',
            ['en', 'guia'],
          ),
          l(
            'Azure Pipelines',
            'https://learn.microsoft.com/en-us/azure/devops/pipelines/get-started/what-is-azure-pipelines?view=azure-devops',
            'Como montar pipelines de build e deploy em YAML.',
            ['en', 'guia'],
          ),
          l(
            'Azure DevOps Labs',
            'https://azuredevopslabs.com/',
            'Laboratórios práticos passo a passo de cada parte do Azure DevOps.',
            ['en', 'prática'],
          ),
          l(
            'DevOps Engineer (AZ-400)',
            'https://learn.microsoft.com/en-us/training/courses/az-400t00',
            'O curso gratuito oficial de DevOps na Microsoft, base para a certificação AZ-400.',
            ['en', 'curso'],
          ),
        ],
      },
      {
        title: 'Pipelines e infraestrutura',
        links: [
          l(
            'GitHub Actions',
            'https://docs.github.com/en/actions',
            'A documentação de CI/CD no GitHub, com exemplos de fluxos prontos.',
            ['en', 'guia'],
          ),
          l(
            'Tutoriais do Terraform',
            'https://developer.hashicorp.com/terraform/tutorials',
            'Infraestrutura como código em Azure, AWS e Google Cloud, passo a passo.',
            ['en', 'prática'],
          ),
          l(
            'DevOps Exercises',
            'https://github.com/bregman-arie/devops-exercises',
            'Milhares de perguntas e exercícios de Linux, redes, CI/CD, nuvem e Kubernetes.',
            ['en', 'prática'],
          ),
          l(
            'KodeKloud',
            'https://kodekloud.com/',
            'Cursos de DevOps com laboratórios no navegador.',
            ['en', 'pago', 'curso', 'prática'],
          ),
        ],
      },
      {
        title: 'Cultura e referência',
        links: [
          l('roadmap.sh: DevOps', 'https://roadmap.sh/devops', 'O mapa da carreira de DevOps.', [
            'en',
            'guia',
          ]),
          l(
            'The DevOps Handbook',
            'https://itrevolution.com/product/the-devops-handbook-second-edition/',
            'O livro sobre fluxo, feedback e aprendizado contínuo.',
            ['en', 'livro', 'pago'],
          ),
          l(
            'LINUXtips',
            'https://linuxtips.io/',
            'Treinamentos de DevOps, Kubernetes e cloud do Jeferson Fernando, em português.',
            ['pt', 'pago', 'curso'],
          ),
          l(
            'Alura: Formação DevOps',
            'https://www.alura.com.br/formacao-devops',
            'Formação em português de DevOps.',
            ['pt', 'pago', 'curso'],
          ),
        ],
      },
    ],
  },
  {
    file: 'Docker e Kubernetes',
    title: 'Docker e Kubernetes',
    icon: 'container',
    order: 220,
    tags: ['docker', 'containers', 'conteineres', 'kubernetes', 'k8s'],
    about:
      'Contêineres do primeiro Dockerfile ao cluster: imagens, redes, volumes, Compose e Kubernetes.',
    start: {
      text: 'Faça o guia de primeiros passos do Docker e o Docker Curriculum; em português, o Descomplicando Docker. Depois, o tutorial Kubernetes Basics e os cenários do Killercoda.\nCom Educative: Docker for Developers e Kubernetes in Practice.',
    },
    sections: [
      {
        title: 'Docker',
        links: [
          l(
            'Docker: primeiros passos',
            'https://docs.docker.com/get-started/',
            'O guia oficial: imagens, contêineres, Compose e boas práticas.',
            ['en', 'guia'],
          ),
          l(
            'Docker Curriculum',
            'https://docker-curriculum.com/',
            'Tutorial completo de Docker para iniciantes, com uma aplicação de exemplo.',
            ['en', 'guia'],
          ),
          l(
            'Descomplicando Docker',
            'https://github.com/badtuxx/DescomplicandoDocker',
            'O livro gratuito do LINUXtips sobre Docker, em português.',
            ['pt', 'livro'],
          ),
          l(
            'Play with Docker',
            'https://labs.play-with-docker.com/',
            'Um ambiente Docker no navegador para testar sem instalar nada.',
            ['en', 'interativo'],
          ),
          l(
            'Docker for Developers',
            'https://www.educative.io/courses/docker-for-developers',
            'Docker no dia a dia de quem desenvolve, com exercícios no navegador.',
            ['en', 'pago', 'curso'],
          ),
        ],
      },
      {
        title: 'Kubernetes',
        links: [
          l(
            'Kubernetes Basics',
            'https://kubernetes.io/docs/tutorials/kubernetes-basics/',
            'O tutorial oficial: implantar, expor, escalar e atualizar uma aplicação.',
            ['en', 'guia'],
          ),
          l(
            'Descomplicando Kubernetes',
            'https://github.com/badtuxx/DescomplicandoKubernetes',
            'O livro gratuito do LINUXtips sobre Kubernetes, em português.',
            ['pt', 'livro'],
          ),
          l(
            'Killercoda',
            'https://killercoda.com/',
            'Cenários interativos de Kubernetes e Linux, com terminal de verdade no navegador.',
            ['en', 'interativo', 'prática'],
          ),
          l(
            'Kubernetes in Practice',
            'https://www.educative.io/courses/kubernetes-in-practice',
            'Kubernetes aplicado a casos reais, com laboratórios.',
            ['en', 'pago', 'curso'],
          ),
          l(
            'Livros de Nigel Poulton',
            'https://www.nigelpoulton.com/books',
            'Docker Deep Dive e The Kubernetes Book: os livros mais didáticos dos dois assuntos.',
            ['en', 'livro', 'pago'],
          ),
          l(
            'LINUXtips no YouTube',
            'https://www.youtube.com/@LINUXtips',
            'Aulas e lives gratuitas de contêineres e DevOps, em português.',
            ['pt', 'vídeo'],
          ),
        ],
      },
    ],
  },
  {
    file: 'Testes e qualidade',
    title: 'Testes e qualidade',
    icon: 'test-tube',
    order: 230,
    tags: [
      'testes',
      'qualidade',
      'qualidade-de-software',
      'tdd',
      'bdd',
      'playwright',
      'k6',
      'testes-de-contrato',
      'pact',
    ],
    about:
      'Testes de unidade, TDD, testes de contrato, ponta a ponta com Playwright, BDD e carga com k6.',
    start: {
      text: 'Leia The Practical Test Pyramid para entender os níveis, e o JavaScript Testing Best Practices para escrever bons testes. Depois, uma ferramenta por nível: Vitest ou Jest, Testing Library, Playwright, Pact e k6.\nSe puder investir, o Testing JavaScript do Kent C. Dodds.',
    },
    sections: [
      {
        title: 'Para entender',
        links: [
          l(
            'The Practical Test Pyramid',
            'https://martinfowler.com/articles/practical-test-pyramid.html',
            'Os níveis de teste, do unitário ao ponta a ponta, com exemplos.',
            ['en', 'artigo'],
          ),
          l(
            'JavaScript Testing Best Practices',
            'https://github.com/goldbergyoni/javascript-testing-best-practices',
            'Mais de 50 boas práticas de testes comentadas; tem tradução para o português.',
            ['en', 'guia'],
          ),
          l(
            'Write tests. Not too many. Mostly integration.',
            'https://kentcdodds.com/blog/write-tests',
            'O texto de Kent C. Dodds sobre onde os testes valem mais.',
            ['en', 'artigo'],
          ),
          l(
            'Testing JavaScript',
            'https://www.testingjavascript.com/',
            'O curso de Kent C. Dodds: estático, unitário, integração e ponta a ponta.',
            ['en', 'pago', 'curso'],
          ),
          l(
            'Test-Driven Development: By Example',
            'https://www.oreilly.com/library/view/test-driven-development/0321146530/',
            'O livro de Kent Beck que apresentou o TDD, com o ciclo vermelho, verde e refatorar.',
            ['en', 'livro', 'pago'],
          ),
        ],
      },
      {
        title: 'Unidade e componentes',
        links: [
          l(
            'Vitest',
            'https://vitest.dev/guide/',
            'O executor de testes rápido do ecossistema Vite.',
            ['en', 'guia'],
          ),
          l(
            'Testing Library',
            'https://testing-library.com/docs/',
            'Testar componentes do jeito que a pessoa usa, não pelos detalhes internos.',
            ['en', 'guia'],
          ),
        ],
      },
      {
        title: 'Ponta a ponta, contrato, BDD e carga',
        links: [
          l(
            'Playwright',
            'https://playwright.dev/docs/intro',
            'A documentação oficial de testes ponta a ponta em Chromium, Firefox e WebKit.',
            ['en', 'guia'],
          ),
          l(
            'Pact',
            'https://docs.pact.io/',
            'Testes de contrato guiados pelo consumidor entre serviços.',
            ['en', 'guia'],
          ),
          l(
            'Cucumber: BDD',
            'https://cucumber.io/docs/bdd/',
            'O que é BDD e como escrever cenários em Gherkin.',
            ['en', 'guia'],
          ),
          l(
            'k6',
            'https://grafana.com/docs/k6/latest/',
            'Testes de carga e desempenho escritos em JavaScript.',
            ['en', 'guia'],
          ),
          l(
            'Test Automation University',
            'https://testautomationu.applitools.com/',
            'Cursos gratuitos de automação de testes, de Selenium a testes de API.',
            ['en', 'curso'],
          ),
        ],
      },
    ],
  },
  {
    file: 'UI e UX',
    title: 'UI e UX para desenvolvedores',
    icon: 'palette',
    order: 240,
    tags: ['ui', 'ux', 'ui-e-ux', 'acessibilidade', 'wcag', 'design-systems', 'figma'],
    about:
      'Interfaces bonitas e usáveis sem ser designer: hierarquia, princípios de UX, acessibilidade (WCAG), design systems e Figma.',
    start: {
      text: 'Leia o Refactoring UI: em poucas horas suas telas melhoram muito. Depois, Laws of UX para os princípios e o Learn Accessibility do web.dev para a WCAG. Para design systems, os tutoriais do Storybook.',
    },
    sections: [
      {
        title: 'Design visual e UX',
        links: [
          l(
            'Refactoring UI',
            'https://refactoringui.com/',
            'O livro de Adam Wathan e Steve Schoger com táticas práticas de design para quem programa.',
            ['en', 'livro', 'pago'],
          ),
          l(
            'Laws of UX',
            'https://lawsofux.com/',
            'Os princípios de psicologia que explicam por que uma interface funciona.',
            ['en', 'guia'],
          ),
          l(
            'Nielsen Norman Group',
            'https://www.nngroup.com/articles/',
            'A referência em pesquisa de usabilidade, com artigos sobre quase todo padrão de interface.',
            ['en', 'artigo'],
          ),
          l(
            'Figma: design basics',
            'https://www.figma.com/resource-library/design-basics/',
            'Os fundamentos de UI, UX e protótipos explicados pelo Figma.',
            ['en', 'artigo'],
          ),
        ],
      },
      {
        title: 'Acessibilidade (WCAG)',
        links: [
          l(
            'web.dev: Learn Accessibility',
            'https://web.dev/learn/accessibility',
            'Curso gratuito de acessibilidade na web, do contraste ao leitor de tela.',
            ['en', 'curso'],
          ),
          l(
            'WCAG 2.2: referência rápida',
            'https://www.w3.org/WAI/WCAG22/quickref/',
            'Os critérios da WCAG com técnicas para cumprir cada um, filtráveis.',
            ['en', 'guia'],
          ),
          l(
            'The A11Y Project',
            'https://www.a11yproject.com/',
            'Uma checklist prática e artigos de acessibilidade.',
            ['en', 'guia'],
          ),
          l(
            'Inclusive Components',
            'https://inclusive-components.design/',
            'Como construir componentes comuns (abas, menus, cartões) acessíveis, de Heydon Pickering.',
            ['en', 'artigo'],
          ),
        ],
      },
      {
        title: 'Design systems e Figma',
        links: [
          l(
            'Tutoriais do Storybook',
            'https://storybook.js.org/tutorials/',
            'Construir e documentar componentes isolados, a base de um design system.',
            ['en', 'curso'],
          ),
          l(
            'Component Driven',
            'https://www.componentdriven.org/',
            'A metodologia de construir interfaces de baixo para cima, por componentes.',
            ['en', 'artigo'],
          ),
          l(
            'Material Design 3',
            'https://m3.material.io/',
            'O design system do Google: um exemplo completo de tokens, componentes e diretrizes.',
            ['en', 'guia'],
          ),
          l(
            'Figma Learn',
            'https://help.figma.com/hc/en-us',
            'A central do Figma com cursos e guias de cada recurso.',
            ['en', 'guia'],
          ),
        ],
      },
    ],
  },
  {
    file: 'Low code e no code',
    title: 'Low code e no code',
    icon: 'workflow',
    order: 250,
    tags: ['low-code', 'no-code', 'flutterflow', 'outsystems', 'flutter', 'dart'],
    about:
      'Apps rápidos com FlutterFlow e OutSystems, e a base de Flutter e Dart que faz a diferença quando o visual não basta.',
    start: {
      text: 'Para FlutterFlow, siga a documentação oficial e os vídeos do canal. Quando precisar de código próprio, faça o caminho de aprendizado do Flutter e o tour do Dart. Para OutSystems, os cursos gratuitos do OutSystems Training.',
    },
    sections: [
      {
        title: 'FlutterFlow',
        links: [
          l(
            'Documentação do FlutterFlow',
            'https://docs.flutterflow.io/',
            'Do primeiro app a dados, ações, integrações e código próprio.',
            ['en', 'guia'],
          ),
          l(
            'FlutterFlow no YouTube',
            'https://www.youtube.com/@FlutterFlow',
            'Os vídeos oficiais, com séries para iniciantes.',
            ['en', 'vídeo'],
          ),
          l(
            'Comunidade do FlutterFlow',
            'https://community.flutterflow.io/',
            'O fórum oficial para tirar dúvidas e ver soluções de outras pessoas.',
            ['en'],
          ),
          l(
            'Flutter: caminho de aprendizado',
            'https://docs.flutter.dev/learn/pathway',
            'O caminho oficial para aprender Flutter, útil para ir além do que o FlutterFlow gera.',
            ['en', 'curso'],
          ),
          l(
            'A linguagem Dart',
            'https://dart.dev/language',
            'O tour oficial da linguagem usada pelo Flutter.',
            ['en', 'guia'],
          ),
          l('DartPad', 'https://dartpad.dev/', 'Escreva e rode Dart e Flutter no navegador.', [
            'en',
            'interativo',
          ]),
        ],
      },
      {
        title: 'OutSystems',
        links: [
          l(
            'OutSystems Training',
            'https://learn.outsystems.com/training',
            'Os cursos e trilhas oficiais e gratuitos, com certificações.',
            ['en', 'curso'],
          ),
          l(
            'Documentação do OutSystems',
            'https://success.outsystems.com/documentation/',
            'A documentação oficial da plataforma.',
            ['en', 'guia'],
          ),
          l(
            'OutSystems Forge',
            'https://www.outsystems.com/forge/',
            'Componentes e conectores prontos da comunidade.',
            ['en'],
          ),
          l(
            'Comunidade do OutSystems',
            'https://www.outsystems.com/community/',
            'O fórum de desenvolvedores OutSystems.',
            ['en'],
          ),
          l(
            'OutSystems no YouTube',
            'https://www.youtube.com/@OutSystems',
            'Vídeos oficiais com demonstrações e boas práticas.',
            ['en', 'vídeo'],
          ),
        ],
      },
    ],
  },
]

/** The collection as it is written: each category with its theme group (see ./groups). */
export const ACERVO: readonly SeedGuide[] = SEEDS.map((seed) => {
  const group = ACERVO_GROUPS[seed.file]
  return group === undefined ? seed : { ...seed, group }
})
