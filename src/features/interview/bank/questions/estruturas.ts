import type { BankQuestion } from '@/features/interview/bank/format'

// Estruturas de dados e algoritmos: escolha e certo ou errado. Texto original do Iztu.

export const estruturas: readonly BankQuestion[] = [
  {
    id: 'q-estruturas-1',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Estruturas de dados',
    prompt:
      'Você empilha pratos para lavar e sempre pega o de cima. Que estrutura funciona desse jeito, devolvendo primeiro o último que entrou?',
    options: ['Fila', 'Pilha', 'Árvore binária de busca', 'Tabela de hash'],
    answer: 1,
    explanation:
      'A pilha devolve primeiro o último elemento colocado (LIFO). A fila devolve primeiro o mais antigo.',
  },
  {
    id: 'q-estruturas-2',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'truefalse',
    topic: 'Estruturas de dados',
    prompt:
      'Num mapa de hash com uma boa função de espalhamento, achar o valor de uma chave leva, em média, tempo constante.',
    options: ['Verdadeiro', 'Falso'],
    answer: 0,
    explanation:
      'A chave vira um índice pela função de hash; com poucas colisões, a busca não depende do número de chaves.',
  },
  {
    id: 'q-estruturas-3',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Algoritmos',
    prompt:
      'Uma lista **ordenada** tem 1.000 números. Usando busca binária, quantas comparações bastam, no pior caso, para saber se um valor está nela?',
    options: ['Cerca de 10', 'Cerca de 100', 'Cerca de 500', 'Cerca de 1.000'],
    answer: 0,
    explanation: 'Cada comparação corta a lista pela metade: 2¹⁰ = 1.024 já cobre 1.000 elementos.',
  },
  {
    id: 'q-estruturas-4',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Estruturas de dados',
    prompt:
      'Um sistema recebe tarefas o tempo todo e precisa sempre tirar a de menor prazo, com inserir e retirar em O(log n). Qual estrutura atende?',
    options: ['Heap binário', 'Pilha', 'Fila simples', 'Tabela de hash'],
    answer: 0,
    explanation:
      'Um heap mínimo mantém o menor no topo: inserir e retirar o menor custam O(log n). As outras não sabem qual é o menor sem percorrer tudo.',
  },
  {
    id: 'q-estruturas-5',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'truefalse',
    topic: 'Estruturas de dados',
    prompt:
      'Inserir n chaves numa tabela de hash que dobra de tamanho quando enche custa O(n) no total, em média.',
    options: ['Verdadeiro', 'Falso'],
    answer: 0,
    explanation:
      'Cada redimensionamento copia tudo, mas eles ficam cada vez mais raros: somados, custam O(n), e cada inserção sai O(1) amortizado.',
  },
  {
    id: 'q-estruturas-6',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Grafos',
    prompt:
      'Um grafo dirigido tem arestas com peso negativo, mas nenhum ciclo de peso negativo. Qual algoritmo acha os menores caminhos a partir de um vértice?',
    options: ['Bellman-Ford', 'Dijkstra', 'Busca em largura', 'Prim'],
    answer: 0,
    explanation:
      'Bellman-Ford relaxa todas as arestas n − 1 vezes e aceita pesos negativos. Dijkstra pode errar com eles; busca em largura ignora pesos; Prim monta árvore geradora, não caminhos.',
  },
  {
    id: 'q-estruturas-7',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'truefalse',
    topic: 'Estruturas de dados',
    prompt: 'Num heap binário, achar um valor qualquer (não o do topo) custa O(log n).',
    options: ['Verdadeiro', 'Falso'],
    answer: 1,
    explanation:
      'O heap só ordena pai e filhos; um valor qualquer pode estar em qualquer ramo, e a busca custa O(n).',
  },
]
