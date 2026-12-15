import type { BankQuestion } from '@/features/interview/bank/format'

// "O que este código imprime", em JavaScript (vale também para TypeScript) e em Python. O teste de
// qualidade roda cada código e confere que só a resposta certa bate com a saída. Texto original do
// Iztu.

export const linguagens: readonly BankQuestion[] = [
  {
    id: 'q-linguagens-1',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'output',
    topic: 'JavaScript',
    langs: ['js', 'ts'],
    prompt: 'O que este código imprime?',
    code: {
      lang: 'js',
      text: `const frutas = ['caju', 'pitanga', 'umbu']
frutas.push('cajá')
console.log(frutas.length)`,
    },
    options: ['3', '4', '5', 'undefined'],
    answer: 1,
    explanation: '`push` acrescenta no fim e a lista passa a ter quatro itens.',
  },
  {
    id: 'q-linguagens-2',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'output',
    topic: 'Python',
    langs: ['py'],
    prompt: 'O que este código imprime?',
    code: {
      lang: 'py',
      text: `notas = [7, 9, 10]
notas.append(8)
print(sum(notas) // len(notas))`,
    },
    options: ['8', '8.5', '9', '34'],
    answer: 0,
    explanation:
      'A soma é 34 e há quatro notas. `//` é a divisão inteira: 34 // 4 = 8 (a divisão comum daria 8.5).',
  },
  {
    id: 'q-linguagens-3',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'output',
    topic: 'JavaScript',
    langs: ['js', 'ts'],
    prompt: 'O que este código imprime?',
    code: {
      lang: 'js',
      text: `const original = { nome: 'Ana', tags: ['a'] }
const copia = { ...original }
copia.nome = 'Bia'
copia.tags.push('b')
console.log(original.nome, original.tags.length)`,
    },
    options: ['Ana 1', 'Ana 2', 'Bia 2', 'Bia 1'],
    answer: 1,
    explanation:
      'O espalhamento copia só o primeiro nível: `nome` é trocado só na cópia, mas `tags` é a mesma lista nos dois objetos.',
  },
  {
    id: 'q-linguagens-4',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'output',
    topic: 'Python',
    langs: ['py'],
    prompt: 'O que este código imprime?',
    code: {
      lang: 'py',
      text: `def anota(item, caderno=[]):
    caderno.append(item)
    return caderno

anota("a")
print(anota("b"))`,
    },
    options: ["['b']", "['a', 'b']", "['a']", 'None'],
    answer: 1,
    explanation:
      'O valor padrão `[]` é criado uma vez, quando a função é definida, e a mesma lista é usada nas duas chamadas.',
  },
  {
    id: 'q-linguagens-5',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'output',
    topic: 'JavaScript',
    langs: ['js', 'ts'],
    prompt: 'O que este código imprime?',
    code: {
      lang: 'js',
      text: `const leitores = []
for (var i = 0; i < 3; i++) {
  leitores.push(() => i)
}
console.log(leitores.map((ler) => ler()).join(' '))`,
    },
    options: ['0 1 2', '3 3 3', '2 2 2', 'undefined undefined undefined'],
    answer: 1,
    explanation:
      '`var` cria uma só variável para o laço inteiro; as funções a leem depois que o laço termina, quando ela vale 3. Com `let`, cada volta teria a sua.',
  },
  {
    id: 'q-linguagens-6',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'output',
    topic: 'Python',
    langs: ['py'],
    prompt: 'O que este código imprime?',
    code: {
      lang: 'py',
      text: `tabuleiro = [[0] * 2] * 2
tabuleiro[0][0] = 5
print(tabuleiro)`,
    },
    options: ['[[5, 0], [0, 0]]', '[[5, 0], [5, 0]]', '[[5, 5], [0, 0]]', '[[5, 5], [5, 5]]'],
    answer: 1,
    explanation:
      'Multiplicar a lista de fora repete a **mesma** linha duas vezes; mudar uma muda as duas.',
  },
]
