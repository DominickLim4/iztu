import type { BankChallenge } from '@/features/interview/bank/format'

export const encomendasComPrazo: BankChallenge = {
  id: 'd-encomendas-com-prazo',
  origem: 'iztu',
  difficulty: 'hard',
  title: 'Bolos sob encomenda',
  statement: `Uma confeiteira recebeu pedidos de bolo, cada um \`[prazo, valor]\`: o bolo leva um dia inteiro para ficar pronto e só é pago se ficar pronto até o dia \`prazo\` (os dias contam a partir de 1). Ela faz um bolo por dia e pode recusar pedidos.

Escreva \`maiorLucro(encomendas)\`, que devolve o **maior valor total** que ela consegue receber. Prazos são inteiros de pelo menos 1; valores, inteiros nunca negativos. Podem ser dezenas de milhares de pedidos.`,
  entry: 'maiorLucro',
  params: ['encomendas'],
  examples: 2,
  cases: [
    {
      args: [
        [
          [1, 50],
          [2, 10],
          [2, 40],
          [3, 20],
        ],
      ],
      expected: 110,
    },
    {
      args: [
        [
          [1, 10],
          [1, 30],
          [1, 20],
        ],
      ],
      expected: 30,
    },
    { args: [[]], expected: 0 },
    { args: [[[5, 7]]], expected: 7 },
    {
      args: [
        [
          [2, 5],
          [2, 6],
          [2, 7],
        ],
      ],
      expected: 13,
    },
    {
      args: [
        [
          [3, 4],
          [1, 9],
          [1, 8],
          [2, 1],
        ],
      ],
      expected: 14,
    },
    { args: [Array.from({ length: 5 }, () => [4, 10])], expected: 40 },
    {
      args: [
        [
          [2, 0],
          [1, 0],
        ],
      ],
      expected: 0,
    },
    {
      args: [
        [
          [3, 3],
          [3, 3],
          [3, 3],
          [1, 2],
          [2, 2],
        ],
      ],
      expected: 9,
    },
    {
      args: [Array.from({ length: 20000 }, (_, i) => [(i % 1000) + 1, i])],
      expected: 19499500,
    },
  ],
  starter: {
    js: `function maiorLucro(encomendas) {
  // Seu código aqui
  return 0
}
`,
    ts: `function maiorLucro(encomendas: [number, number][]): number {
  // Seu código aqui
  return 0
}
`,
    py: `def maiorLucro(encomendas):
    # Seu código aqui
    return 0
`,
  },
  solution: {
    js: `function maiorLucro(encomendas) {
  // Pelo prazo, do mais curto ao mais longo: aceita cada pedido; se os aceitos passam do número
  // de dias disponíveis, recusa o de menor valor (um heap de mínimo diz qual é).
  const aceitos = []
  const sobe = (valor) => {
    aceitos.push(valor)
    let i = aceitos.length - 1
    while (i > 0 && aceitos[i] < aceitos[(i - 1) >> 1]) {
      const pai = (i - 1) >> 1
      ;[aceitos[i], aceitos[pai]] = [aceitos[pai], aceitos[i]]
      i = pai
    }
  }
  const tiraMenor = () => {
    const ultimo = aceitos.pop()
    if (aceitos.length === 0) return
    aceitos[0] = ultimo
    let i = 0
    for (;;) {
      let menor = i
      for (const filho of [2 * i + 1, 2 * i + 2]) {
        if (filho < aceitos.length && aceitos[filho] < aceitos[menor]) menor = filho
      }
      if (menor === i) break
      ;[aceitos[i], aceitos[menor]] = [aceitos[menor], aceitos[i]]
      i = menor
    }
  }
  for (const [prazo, valor] of [...encomendas].sort((a, b) => a[0] - b[0])) {
    sobe(valor)
    if (aceitos.length > prazo) tiraMenor()
  }
  return aceitos.reduce((total, valor) => total + valor, 0)
}
`,
    ts: `function maiorLucro(encomendas: [number, number][]): number {
  // Pelo prazo, do mais curto ao mais longo: aceita cada pedido; se os aceitos passam do número
  // de dias disponíveis, recusa o de menor valor (um heap de mínimo diz qual é).
  const aceitos: number[] = []
  const sobe = (valor: number): void => {
    aceitos.push(valor)
    let i = aceitos.length - 1
    while (i > 0 && aceitos[i] < aceitos[(i - 1) >> 1]) {
      const pai = (i - 1) >> 1
      ;[aceitos[i], aceitos[pai]] = [aceitos[pai], aceitos[i]]
      i = pai
    }
  }
  const tiraMenor = (): void => {
    const ultimo = aceitos.pop() as number
    if (aceitos.length === 0) return
    aceitos[0] = ultimo
    let i = 0
    for (;;) {
      let menor = i
      for (const filho of [2 * i + 1, 2 * i + 2]) {
        if (filho < aceitos.length && aceitos[filho] < aceitos[menor]) menor = filho
      }
      if (menor === i) break
      ;[aceitos[i], aceitos[menor]] = [aceitos[menor], aceitos[i]]
      i = menor
    }
  }
  for (const [prazo, valor] of [...encomendas].sort((a, b) => a[0] - b[0])) {
    sobe(valor)
    if (aceitos.length > prazo) tiraMenor()
  }
  return aceitos.reduce((total, valor) => total + valor, 0)
}
`,
    py: `import heapq

def maiorLucro(encomendas):
    # Pelo prazo, do mais curto ao mais longo: aceita cada pedido; se os aceitos passam do número
    # de dias disponíveis, recusa o de menor valor (um heap de mínimo diz qual é).
    aceitos = []
    for prazo, valor in sorted(encomendas, key=lambda encomenda: encomenda[0]):
        heapq.heappush(aceitos, valor)
        if len(aceitos) > prazo:
            heapq.heappop(aceitos)
    return sum(aceitos)
`,
  },
}
