import type { BankQuestion } from '@/features/interview/bank/format'

// "Qual a complexidade": o custo de tempo descrito em palavras, sem depender de linguagem. Texto
// original do Iztu.

export const complexidade: readonly BankQuestion[] = [
  {
    id: 'q-complexidade-1',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'complexity',
    topic: 'Complexidade',
    prompt:
      'Uma função percorre uma lista de n números uma única vez, somando cada um a um total. Qual o custo de tempo?',
    options: ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'],
    answer: 2,
    explanation: 'Cada elemento é visitado uma vez, com trabalho constante: tempo linear.',
  },
  {
    id: 'q-complexidade-2',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'complexity',
    topic: 'Complexidade',
    prompt:
      'Dois laços aninhados sobre uma lista de n itens: o de fora vai de `i = 0` a `n − 1`; o de dentro começa em `i` e vai até `n − 1`. Qual o custo de tempo?',
    options: ['O(n)', 'O(n log n)', 'O(n²)', 'O(2ⁿ)'],
    answer: 2,
    explanation:
      'O laço de dentro roda n, n − 1, …, 1 vezes: a soma é n(n + 1)/2, que cresce como n².',
  },
  {
    id: 'q-complexidade-3',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'complexity',
    topic: 'Complexidade',
    prompt:
      'Qual o menor custo possível, no pior caso, de um algoritmo que ordena n elementos só comparando-os dois a dois?',
    options: ['O(n)', 'O(n log n)', 'O(n²)', 'O(log n)'],
    answer: 1,
    explanation:
      'Há n! ordens possíveis e cada comparação dá só duas saídas: são precisas cerca de log₂(n!) ≈ n log n comparações.',
  },
  {
    id: 'q-complexidade-4',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'complexity',
    topic: 'Complexidade',
    prompt:
      'Um quicksort sempre escolhe o **primeiro** elemento como pivô. Qual o custo de tempo ao ordenar uma lista que já está ordenada?',
    options: ['O(n)', 'O(n log n)', 'O(n²)', 'O(log n)'],
    answer: 2,
    explanation:
      'Com a lista já ordenada, cada partição separa só o pivô: n níveis de recursão, cada um percorrendo o que sobra.',
  },
  {
    id: 'q-complexidade-5',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'complexity',
    topic: 'Complexidade',
    prompt:
      'Uma trie guarda n palavras. Qual o custo de tempo para saber se uma palavra de k letras está nela?',
    options: ['O(k)', 'O(n)', 'O(k log n)', 'O(n·k)'],
    answer: 0,
    explanation:
      'A busca desce um nível por letra, sem olhar as outras palavras: depende só do tamanho da palavra.',
  },
  {
    id: 'q-complexidade-6',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'complexity',
    topic: 'Complexidade',
    prompt:
      'A função recursiva ingênua de Fibonacci chama a si mesma duas vezes. Guardando cada resultado numa tabela (memoização), qual passa a ser o custo de tempo para calcular F(n)?',
    options: ['O(log n)', 'O(n)', 'O(n²)', 'O(2ⁿ)'],
    answer: 1,
    explanation:
      'Cada F(i), de 0 a n, é calculado uma vez e depois lido da tabela: n valores, cada um em tempo constante.',
  },
  {
    id: 'q-complexidade-7',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'complexity',
    topic: 'Complexidade',
    prompt:
      'Um array tem n elementos e você lê o elemento do meio pelo índice (`n / 2`). Qual o custo de tempo?',
    options: ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'],
    answer: 0,
    explanation: 'O acesso por índice vai direto à posição, sem depender do tamanho do array.',
  },
  {
    id: 'q-complexidade-8',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'complexity',
    topic: 'Complexidade',
    prompt: 'Qual o custo de tempo de uma busca binária numa lista **ordenada** de n elementos?',
    options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
    answer: 1,
    explanation:
      'Cada comparação descarta metade do que sobra; depois de log₂ n passos resta um elemento.',
  },
  {
    id: 'q-complexidade-9',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'complexity',
    topic: 'Complexidade',
    prompt:
      'Para cada um dos n alunos de uma turma, o programa compara a nota dele com a de **todos** os n alunos. Qual o custo de tempo?',
    options: ['O(n)', 'O(n log n)', 'O(n²)', 'O(2ⁿ)'],
    answer: 2,
    explanation: 'São n comparações para cada um dos n alunos: n × n operações.',
  },
  {
    id: 'q-complexidade-10',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'truefalse',
    topic: 'Complexidade',
    prompt: 'Na notação O, um custo de 2n + 10 operações é O(n).',
    options: ['Verdadeiro', 'Falso'],
    answer: 0,
    explanation:
      'A notação O ignora constantes multiplicativas e termos menores: o que cresce com a entrada é n.',
  },
  {
    id: 'q-complexidade-11',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'complexity',
    topic: 'Complexidade',
    prompt:
      'Um laço começa com `x = n` e, a cada volta, faz `x = x / 2` (divisão inteira), parando quando `x` chega a 1. Qual o custo de tempo?',
    options: ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'],
    answer: 1,
    explanation: 'O valor cai pela metade a cada volta: são cerca de log₂ n voltas até chegar a 1.',
  },
  {
    id: 'q-complexidade-12',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'complexity',
    topic: 'Complexidade',
    prompt:
      'Um programa percorre uma lista de n pedidos e, **depois**, uma lista de m clientes, cada uma uma vez. Qual o custo de tempo?',
    options: ['O(n)', 'O(n + m)', 'O(n·m)', 'O(n²)'],
    answer: 1,
    explanation:
      'Os dois laços vêm um depois do outro, não um dentro do outro: os custos se somam.',
  },
  {
    id: 'q-complexidade-13',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Complexidade',
    prompt: 'Quando n fica muito grande, qual destes custos cresce mais depressa?',
    options: ['n log n', '1000·n', 'log n', 'n²'],
    answer: 3,
    explanation:
      'n² passa de qualquer múltiplo de n (e de n log n) a partir de algum tamanho; constantes como 1000 só adiam esse ponto.',
  },
  {
    id: 'q-complexidade-14',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'complexity',
    topic: 'Complexidade',
    prompt:
      'Uma pilha é feita sobre um array dinâmico que dobra de tamanho quando enche. Qual o custo **amortizado** de empilhar um item?',
    options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
    answer: 0,
    explanation:
      'As cópias ao dobrar ficam cada vez mais raras; repartidas entre todas as inserções, cada uma custa uma constante em média.',
  },
  {
    id: 'q-complexidade-15',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'complexity',
    topic: 'Complexidade',
    prompt:
      'Uma planilha tem n linhas e m colunas, e o programa lê todas as células uma vez. Qual o custo de tempo?',
    options: ['O(n + m)', 'O(n·m)', 'O(n²)', 'O(n)'],
    answer: 1,
    explanation: 'São n linhas com m células cada: n × m leituras.',
  },
  {
    id: 'q-complexidade-16',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'complexity',
    topic: 'Complexidade',
    prompt:
      'O laço de fora vai de `i = 1` a `n`. O de dentro começa em `j = 1` e dobra (`j = j * 2`) enquanto `j <= n`. Qual o custo de tempo?',
    options: ['O(n)', 'O(n log n)', 'O(n²)', 'O(log n)'],
    answer: 1,
    explanation:
      'O laço de dentro roda cerca de log₂ n vezes, independentemente de `i`; repetido n vezes, dá n log n.',
  },
  {
    id: 'q-complexidade-17',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'complexity',
    topic: 'Complexidade',
    prompt:
      'Começando de um heap binário vazio, você insere n elementos, um por vez. Qual o custo total?',
    options: ['O(n)', 'O(n log n)', 'O(n²)', 'O(log n)'],
    answer: 1,
    explanation:
      'Cada inserção sobe o elemento por no máximo a altura do heap, O(log n); n inserções somam O(n log n).',
  },
  {
    id: 'q-complexidade-18',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'complexity',
    topic: 'Complexidade',
    prompt:
      'Um heap mínimo tem n elementos e você retira o menor k vezes seguidas. Qual o custo de tempo?',
    options: ['O(k)', 'O(k log n)', 'O(n·k)', 'O(n log n)'],
    answer: 1,
    explanation: 'Cada retirada custa O(log n) para rearrumar o heap; k retiradas custam k log n.',
  },
  {
    id: 'q-complexidade-19',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'truefalse',
    topic: 'Complexidade',
    prompt:
      'Um algoritmo O(n²) é sempre mais lento que um O(n log n), qualquer que seja o tamanho da entrada.',
    options: ['Verdadeiro', 'Falso'],
    answer: 1,
    explanation:
      'A notação O fala do crescimento para n grande e esconde constantes; para entradas pequenas, o O(n²) pode ganhar (por isso muitas ordenações usam inserção em trechos curtos).',
  },
  {
    id: 'q-complexidade-20',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'complexity',
    topic: 'Complexidade',
    prompt:
      'Uma função recursiva divide a entrada em duas metades, chama a si mesma em cada uma e depois junta os resultados em tempo linear: T(n) = 2T(n/2) + O(n). Qual o custo?',
    options: ['O(n)', 'O(n log n)', 'O(n²)', 'O(log n)'],
    answer: 1,
    explanation:
      'São log₂ n níveis de divisão, e o trabalho de juntar em cada nível soma n: n log n.',
  },
  {
    id: 'q-complexidade-21',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'complexity',
    topic: 'Complexidade',
    prompt:
      'Para inverter um array no próprio lugar, um algoritmo troca o primeiro com o último, o segundo com o penúltimo, e assim por diante. Quanta memória **extra** ele usa?',
    options: ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'],
    answer: 0,
    explanation:
      'Ele só precisa de dois índices e de uma variável para a troca, qualquer que seja o tamanho do array.',
  },
  {
    id: 'q-complexidade-22',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'complexity',
    topic: 'Complexidade',
    prompt:
      'A função `soma(n)` devolve `n + soma(n - 1)` e para em `soma(0) = 0`, sem otimização de chamada de cauda. Quanta memória a pilha de chamadas usa?',
    options: ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'],
    answer: 2,
    explanation:
      'Cada chamada espera a seguinte terminar: no fundo da recursão há n + 1 chamadas abertas ao mesmo tempo.',
  },
  {
    id: 'q-complexidade-23',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Complexidade',
    prompt: 'O que quer dizer o custo **amortizado** de uma operação?',
    options: [
      'O custo médio por operação numa sequência longa delas, mesmo que algumas saiam caras',
      'O custo do pior caso de uma operação isolada',
      'O custo médio sobre entradas sorteadas ao acaso',
      'O custo depois das otimizações do compilador',
    ],
    answer: 0,
    explanation:
      'A análise amortizada reparte as operações caras e raras entre todas da sequência; não depende de probabilidade sobre as entradas.',
  },
  {
    id: 'q-complexidade-24',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'complexity',
    topic: 'Complexidade',
    prompt:
      'Uma recursão divide o problema em duas metades, resolve cada uma e junta em tempo constante: T(n) = 2T(n/2) + O(1). Qual o custo?',
    options: ['O(log n)', 'O(n)', 'O(n log n)', 'O(n²)'],
    answer: 1,
    explanation:
      'A árvore de chamadas tem cerca de 2n nós e cada um faz trabalho constante: o total é linear (o trabalho dobra por nível, e o último nível domina).',
  },
  {
    id: 'q-complexidade-25',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'complexity',
    topic: 'Complexidade',
    prompt:
      'Um programa visita todos os subconjuntos de um conjunto de n itens, fazendo trabalho constante em cada um. Qual o custo de tempo?',
    options: ['O(n²)', 'O(n³)', 'O(2ⁿ)', 'O(n log n)'],
    answer: 2,
    explanation: 'Cada item está ou não está num subconjunto: são 2ⁿ subconjuntos.',
  },
  {
    id: 'q-complexidade-26',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'complexity',
    topic: 'Complexidade',
    prompt:
      'Um grafo tem n vértices e m arestas, guardado em listas de adjacência. Qual o custo de uma busca em largura que alcança todo o grafo?',
    options: ['O(n)', 'O(n + m)', 'O(n·m)', 'O(n²)'],
    answer: 1,
    explanation:
      'Cada vértice entra na fila uma vez e cada lista de adjacência é lida uma vez: n + m.',
  },
  {
    id: 'q-complexidade-27',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'complexity',
    topic: 'Complexidade',
    prompt:
      'O algoritmo de Floyd-Warshall calcula as menores distâncias entre todos os pares de n vértices. Qual o custo de tempo?',
    options: ['O(n²)', 'O(n³)', 'O(n log n)', 'O(2ⁿ)'],
    answer: 1,
    explanation:
      'Três laços aninhados sobre os vértices: para cada intermediário k, testa todo par (i, j).',
  },
  {
    id: 'q-complexidade-28',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'complexity',
    topic: 'Complexidade',
    prompt:
      'Um laço faz `texto = texto + letra` n vezes, e cada concatenação copia a string inteira para uma nova. Qual o custo de tempo total?',
    options: ['O(n)', 'O(n log n)', 'O(n²)', 'O(2ⁿ)'],
    answer: 2,
    explanation:
      'A i-ésima concatenação copia cerca de i caracteres: 1 + 2 + … + n cresce como n². Juntar as partes numa lista e unir no fim evita isso.',
  },
  {
    id: 'q-complexidade-29',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'truefalse',
    topic: 'Complexidade',
    prompt:
      'Numa lista **ligada** ordenada de n elementos, a busca binária continua custando O(log n).',
    options: ['Verdadeiro', 'Falso'],
    answer: 1,
    explanation:
      'As comparações continuam sendo log n, mas chegar ao meio de uma lista ligada exige andar nó a nó: o custo total vira O(n).',
  },
  {
    id: 'q-complexidade-30',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'complexity',
    topic: 'Complexidade',
    prompt:
      'Uma recursão trata um elemento por vez, mas antes percorre todos os que restam: T(n) = T(n − 1) + O(n). Qual o custo?',
    options: ['O(n)', 'O(n log n)', 'O(n²)', 'O(2ⁿ)'],
    answer: 2,
    explanation: 'Os níveis custam n, n − 1, …, 1: a soma é n(n + 1)/2, que cresce como n².',
  },
]
