import type { BankQuestion } from '@/features/interview/bank/format'

// Padrões: design de código, testes e git. Valem para qualquer linguagem. Texto original do Iztu.

export const padroes: readonly BankQuestion[] = [
  {
    id: 'q-padroes-1',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Git',
    prompt: 'Que comando grava no histórico as mudanças já preparadas?',
    options: ['git add', 'git commit', 'git push', 'git status'],
    answer: 1,
    explanation:
      '`git commit` cria um commit com o que está preparado. `add` prepara, `push` envia e `status` só mostra a situação.',
  },
  {
    id: 'q-padroes-2',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Git',
    prompt: 'Que comando envia os commits do seu ramo local para o repositório remoto?',
    options: ['git push', 'git pull', 'git clone', 'git log'],
    answer: 0,
    explanation:
      '`push` sobe os commits; `pull` traz e junta os do remoto, `clone` copia um repositório e `log` lista o histórico.',
  },
  {
    id: 'q-padroes-3',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'truefalse',
    topic: 'Git',
    prompt:
      '`git add` prepara as mudanças para o próximo commit, mas ainda não as grava no histórico.',
    options: ['Verdadeiro', 'Falso'],
    answer: 0,
    explanation:
      'O `add` põe as mudanças na área de preparação; elas só entram no histórico com o `commit`.',
  },
  {
    id: 'q-padroes-4',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Testes',
    prompt: 'O que é um teste de unidade?',
    options: [
      'Um teste que abre o app inteiro num navegador',
      'Um teste feito à mão por uma pessoa',
      'Um teste de uma parte pequena do código, como uma função, isolada do resto do sistema',
      'Um teste que mede o tempo de resposta do servidor',
    ],
    answer: 2,
    explanation:
      'Por ser pequeno e isolado, ele roda rápido e aponta com precisão onde está o defeito.',
  },
  {
    id: 'q-padroes-5',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'truefalse',
    topic: 'Testes',
    prompt:
      'Um teste que às vezes passa e às vezes falha, sem nenhuma mudança no código, é tão confiável quanto um que sempre passa.',
    options: ['Verdadeiro', 'Falso'],
    answer: 1,
    explanation:
      'Um teste instável esconde defeitos reais (a falha parece acaso) e ensina a ignorar o vermelho; precisa ter a causa achada.',
  },
  {
    id: 'q-padroes-6',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Design de código',
    prompt: 'O que pede o princípio DRY ("não se repita")?',
    options: [
      'Que cada regra do sistema tenha um só lugar no código, em vez de cópias espalhadas',
      'Que nenhuma variável tenha o mesmo nome de outra',
      'Que nenhuma função seja chamada duas vezes',
      'Que o código não tenha comentários',
    ],
    answer: 0,
    explanation:
      'Com a regra num só lugar, uma mudança nela é feita uma vez; cópias acabam divergindo.',
  },
  {
    id: 'q-padroes-7',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Design de código',
    prompt:
      'Uma função recebe nove parâmetros soltos, e é fácil trocar a ordem deles na chamada. O que costuma deixar a chamada mais clara e segura?',
    options: [
      'Encurtar os nomes dos parâmetros',
      'Transformar os parâmetros em variáveis globais',
      'Passar tudo como uma única string separada por vírgulas',
      'Agrupar os dados relacionados num objeto com campos nomeados',
    ],
    answer: 3,
    explanation:
      'Com campos nomeados, quem chama diz o que é cada valor e a ordem deixa de importar.',
  },
  {
    id: 'q-padroes-8',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Testes',
    prompt:
      'Num teste organizado em Arrange, Act e Assert (preparar, agir, conferir), o que vai no Assert?',
    options: [
      'A criação dos dados de entrada',
      'A chamada do código testado',
      'A conferência de que o resultado é o esperado',
      'A limpeza do banco depois do teste',
    ],
    answer: 2,
    explanation: 'Arrange monta o cenário, Act executa a ação e Assert verifica o resultado.',
  },
  {
    id: 'q-padroes-9',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Git',
    prompt: 'Para que serve o arquivo `.gitignore`?',
    options: [
      'Listar os commits que devem ser desfeitos',
      'Listar arquivos e pastas que o git não deve acompanhar',
      'Guardar a senha do repositório remoto',
      'Esconder o histórico de outras pessoas',
    ],
    answer: 1,
    explanation:
      'Arquivos gerados, dependências baixadas e segredos locais ficam fora do repositório listando-os ali.',
  },
  {
    id: 'q-padroes-10',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Design de código',
    prompt: 'O que é encapsulamento?',
    options: [
      'Juntar todo o código num arquivo só',
      'Compactar o programa para ocupar menos espaço',
      'Copiar uma classe para outro projeto',
      'Esconder o estado interno de um objeto e expor só as operações que o mantêm válido',
    ],
    answer: 3,
    explanation:
      'Se ninguém mexe no saldo direto, só por `depositar` e `sacar`, as regras do saldo valem sempre.',
  },
  {
    id: 'q-padroes-11',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Design de código',
    prompt:
      'A classe `Relatorio` busca dados no banco, calcula os totais e gera o PDF. Que princípio ela fere?',
    options: [
      'Responsabilidade única',
      'Substituição de Liskov',
      'Segregação de interfaces',
      'Inversão de dependência',
    ],
    answer: 0,
    explanation:
      'Ela tem três motivos diferentes para mudar (banco, regras, formato); separar cada um deixa as mudanças independentes.',
  },
  {
    id: 'q-padroes-12',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Design de código',
    prompt:
      'O cálculo do frete muda conforme a transportadora, e novas transportadoras vão aparecer. Que padrão deixa trocar o cálculo sem mudar o código que o chama?',
    options: ['Singleton', 'Strategy', 'Observer', 'Builder'],
    answer: 1,
    explanation:
      'Cada transportadora vira uma implementação da mesma interface de cálculo, e quem chama recebe a que vale no caso.',
  },
  {
    id: 'q-padroes-13',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Design de código',
    prompt:
      'Quando o status de um pedido muda, o e-mail, o painel e o estoque precisam saber, sem que o pedido conheça cada um deles. Que padrão resolve?',
    options: ['Strategy', 'Builder', 'Observer', 'Adapter'],
    answer: 2,
    explanation:
      'Os interessados se inscrevem, e o pedido só avisa "mudei" a quem estiver inscrito; incluir um novo interessado não muda o pedido.',
  },
  {
    id: 'q-padroes-14',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Testes',
    prompt:
      'Para testar o cadastro sem mandar e-mail de verdade, o teste troca o serviço de e-mail por um falso e confere que ele foi chamado com o endereço certo. Como se chama esse falso?',
    options: ['Fixture', 'Snapshot', 'Benchmark', 'Mock'],
    answer: 3,
    explanation:
      'O mock substitui a dependência e registra as chamadas, para o teste conferir a interação. Fixture são dados de preparo; snapshot compara saídas gravadas.',
  },
  {
    id: 'q-padroes-15',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'truefalse',
    topic: 'Testes',
    prompt: 'Cobertura de 100% das linhas garante que o código não tem defeitos.',
    options: ['Verdadeiro', 'Falso'],
    answer: 1,
    explanation:
      'Cobertura diz só que a linha rodou, não que o resultado foi conferido nem que todos os casos foram testados.',
  },
  {
    id: 'q-padroes-16',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Git',
    prompt: 'No seu ramo de trabalho, o que `git rebase main` faz?',
    options: [
      'Cria um commit de merge juntando `main` no seu ramo',
      'Reaplica os seus commits, um a um, sobre a ponta atual de `main`, criando commits novos',
      'Apaga o seu ramo e cria outro a partir de `main`',
      'Envia o seu ramo para o remoto com o nome `main`',
    ],
    answer: 1,
    explanation:
      'O histórico fica linear, mas os commits ganham novos identificadores; por isso não se faz rebase de commits que outras pessoas já baixaram.',
  },
  {
    id: 'q-padroes-17',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Git',
    prompt:
      'Um commit com defeito já foi enviado, e outras pessoas já o baixaram. Qual a forma segura de desfazê-lo?',
    options: [
      '`git reset --hard` para o commit anterior e `git push --force`',
      'Apagar o repositório remoto e criar de novo',
      '`git revert`, que cria um commit novo desfazendo as mudanças daquele',
      'Editar os arquivos no remoto pelo navegador sem commit',
    ],
    answer: 2,
    explanation:
      'O `revert` acrescenta história sem reescrever a que os outros têm; o `reset` com `push --force` apaga commits de quem já baixou.',
  },
  {
    id: 'q-padroes-18',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Testes',
    prompt: 'Qual o ciclo do desenvolvimento guiado por testes (TDD)?',
    options: [
      'Escrever todo o código e depois todos os testes',
      'Escrever os testes só para o código que deu defeito em produção',
      'Escrever o teste e o código juntos e rodar só no fim do projeto',
      'Escrever um teste que falha, fazer ele passar com o mínimo de código e depois melhorar o código',
    ],
    answer: 3,
    explanation:
      'Vermelho, verde, refatorar: ver o teste falhar prova que ele testa algo, e a refatoração acontece com a rede de testes passando.',
  },
  {
    id: 'q-padroes-19',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Design de código',
    prompt: 'O que é injeção de dependência?',
    options: [
      'A classe recebe de fora (pelo construtor ou por parâmetro) os objetos de que precisa, em vez de criá-los dentro',
      'Um ataque que insere código na aplicação',
      'Instalar bibliotecas com o gerenciador de pacotes',
      'Copiar o código de uma dependência para dentro do projeto',
    ],
    answer: 0,
    explanation:
      'Recebendo as dependências, a classe não fica presa a uma implementação, e o teste pode passar uma falsa.',
  },
  {
    id: 'q-padroes-20',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'truefalse',
    topic: 'Git',
    prompt:
      '`git fetch` traz os commits do remoto e já os junta ao ramo em que você está trabalhando.',
    options: ['Verdadeiro', 'Falso'],
    answer: 1,
    explanation:
      'O `fetch` só atualiza as referências remotas (como `origin/main`); juntar ao seu ramo é outro passo, que o `pull` faz em seguida.',
  },
  {
    id: 'q-padroes-21',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Design de código',
    prompt:
      'A classe `ArquivoSomenteLeitura` herda de `Arquivo` e faz `gravar()` sempre lançar erro. Um código escrito para qualquer `Arquivo` quebra quando recebe essa subclasse. Que princípio foi ferido?',
    options: [
      'Aberto/fechado',
      'Responsabilidade única',
      'Inversão de dependência',
      'Substituição de Liskov',
    ],
    answer: 3,
    explanation:
      'Uma subclasse deve funcionar onde a classe mãe funciona; se não cumpre o contrato de `gravar`, ela não é um `Arquivo` de verdade para quem a usa.',
  },
  {
    id: 'q-padroes-22',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Design de código',
    prompt:
      'O serviço de matrículas depende de uma interface `Repositorio`, definida junto dele, e as classes de banco de dados a implementam. Que princípio isso aplica?',
    options: [
      'Substituição de Liskov',
      'Segregação de interfaces',
      'Inversão de dependência',
      'Responsabilidade única',
    ],
    answer: 2,
    explanation:
      'A regra de negócio não depende do banco: os dois dependem da abstração, e é o detalhe (o banco) que se adapta a ela.',
  },
  {
    id: 'q-padroes-23',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Testes',
    prompt: 'Como funciona o teste de mutação?',
    options: [
      'Os testes são reescritos ao acaso a cada execução',
      'Uma ferramenta altera o código de propósito (troca `<` por `<=`, por exemplo) e vê se algum teste falha',
      'O teste roda com dados de produção alterados',
      'O código é executado em várias versões da linguagem',
    ],
    answer: 1,
    explanation:
      'Se nenhuma mudança proposital derruba um teste, a suíte não confere aquele comportamento, por mais cobertura que tenha.',
  },
  {
    id: 'q-padroes-24',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Testes',
    prompt: 'O que caracteriza um teste baseado em propriedades?',
    options: [
      'Gera muitas entradas e confere uma regra que vale para todas, como "ordenar duas vezes dá o mesmo que ordenar uma"',
      'Testa só as propriedades (getters) de uma classe',
      'Compara a saída com um arquivo gravado da última execução',
      'Mede o tempo de execução de cada função',
    ],
    answer: 0,
    explanation:
      'Em vez de exemplos escolhidos à mão, ele procura um contraexemplo e, ao achar, reduz a entrada ao menor caso que falha.',
  },
  {
    id: 'q-padroes-25',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Git',
    prompt:
      'Um defeito apareceu em algum dos últimos 200 commits. Que comando ajuda a achar o commit culpado por busca binária?',
    options: ['git blame', 'git cherry-pick', 'git stash', 'git bisect'],
    answer: 3,
    explanation:
      'Você marca um commit bom e um ruim, e o `bisect` testa o do meio a cada passo: cerca de 8 testes bastam para 200 commits.',
  },
  {
    id: 'q-padroes-26',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'truefalse',
    topic: 'Git',
    prompt:
      'Depois de um `git reset --hard` para um commit anterior, os commits que ficaram para trás ainda podem ser recuperados pelo `git reflog`, por um tempo.',
    options: ['Verdadeiro', 'Falso'],
    answer: 0,
    explanation:
      'O reflog registra por onde o HEAD passou; os commits continuam no repositório até essas entradas expirarem e a coleta de lixo removê-los (por padrão, 30 dias para commits que nenhum ramo alcança).',
  },
  {
    id: 'q-padroes-27',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Git',
    prompt: 'O que acontece num merge do tipo fast-forward?',
    options: [
      'O git cria um commit de merge com dois pais',
      'O ramo só avança o ponteiro até o outro, porque não há commits divergentes; nenhum commit de merge é criado',
      'Os commits do outro ramo são reescritos sobre o atual',
      'Os conflitos são resolvidos automaticamente a favor do ramo atual',
    ],
    answer: 1,
    explanation:
      'Se o ramo atual é ancestral do outro, juntar é só mover a referência para a frente; o histórico continua linear.',
  },
  {
    id: 'q-padroes-28',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Design de código',
    prompt: 'Por que se recomenda, em geral, preferir composição a herança?',
    options: [
      'A composição junta comportamentos trocáveis sem amarrar a classe aos detalhes internos e à hierarquia da classe mãe',
      'Porque a herança não existe na maioria das linguagens',
      'Porque a composição sempre roda mais rápido',
      'Porque classes com herança não podem ser testadas',
    ],
    answer: 0,
    explanation:
      'Na herança, uma mudança na classe mãe atinge todas as filhas; na composição, cada parte tem sua interface e pode ser trocada.',
  },
  {
    id: 'q-padroes-29',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Testes',
    prompt: 'Que proporção de testes a "pirâmide de testes" recomenda?',
    options: [
      'Muitos de ponta a ponta, menos de integração e poucos de unidade',
      'A mesma quantidade de cada tipo',
      'Só testes de ponta a ponta, que cobrem todo o resto',
      'Muitos testes de unidade, menos de integração e poucos de ponta a ponta',
    ],
    answer: 3,
    explanation:
      'Os de baixo são rápidos e precisos; os de ponta a ponta pegam problemas de integração, mas são lentos e mais instáveis.',
  },
  {
    id: 'q-padroes-30',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Design de código',
    prompt:
      'Você quer medir o tempo de qualquer função de acesso ao banco sem mudar o código delas, embrulhando cada uma em outra com a mesma interface. Que padrão é esse?',
    options: ['Factory', 'Decorator', 'Singleton', 'Iterator'],
    answer: 1,
    explanation:
      'O decorator envolve o objeto (ou a função), acrescenta comportamento antes e depois e repassa a chamada, sem que quem usa perceba.',
  },
]
