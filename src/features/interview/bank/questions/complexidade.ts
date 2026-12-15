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
]
