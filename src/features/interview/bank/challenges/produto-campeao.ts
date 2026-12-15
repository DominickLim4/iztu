import type { BankChallenge } from '@/features/interview/bank/format'

export const produtoCampeao: BankChallenge = {
  id: 'd-produto-campeao',
  origem: 'iztu',
  difficulty: 'easy',
  title: 'Produto campeão da quitanda',
  statement: `A quitanda guarda as vendas numa tabela: cada linha é um dia e cada coluna é um produto, sempre na mesma ordem. Escreva \`colunaCampea(vendas)\`, que devolve o **índice da coluna** (começando em 0) com o maior total somando todos os dias.

Em caso de empate, vale o menor índice. A tabela tem pelo menos uma linha e uma coluna, e todas as linhas têm o mesmo tamanho. Um valor pode ser negativo (devoluções).`,
  entry: 'colunaCampea',
  params: ['vendas'],
  examples: 2,
  cases: [
    {
      args: [
        [
          [3, 1, 2],
          [0, 5, 1],
        ],
      ],
      expected: 1,
    },
    {
      args: [
        [
          [2, 2],
          [1, 1],
        ],
      ],
      expected: 0,
    },
    { args: [[[7]]], expected: 0 },
    {
      args: [
        [
          [-1, -2],
          [-3, -1],
        ],
      ],
      expected: 1,
    },
    {
      args: [
        [
          [0, 0, 4],
          [0, 0, 0],
          [1, 1, 0],
        ],
      ],
      expected: 2,
    },
    { args: [[[5, 1, 5]]], expected: 0 },
    { args: [[[1], [2], [3]]], expected: 0 },
    {
      args: [Array.from({ length: 200 }, () => Array.from({ length: 50 }, (_, j) => j % 7))],
      expected: 6,
    },
  ],
  starter: {
    js: `function colunaCampea(vendas) {
  // Seu código aqui
  return 0
}
`,
    ts: `function colunaCampea(vendas: number[][]): number {
  // Seu código aqui
  return 0
}
`,
    py: `def colunaCampea(vendas):
    # Seu código aqui
    return 0
`,
  },
  solution: {
    js: `function colunaCampea(vendas) {
  const totais = new Array(vendas[0].length).fill(0)
  for (const dia of vendas) {
    dia.forEach((valor, coluna) => {
      totais[coluna] += valor
    })
  }
  let melhor = 0
  for (let coluna = 1; coluna < totais.length; coluna++) {
    if (totais[coluna] > totais[melhor]) melhor = coluna
  }
  return melhor
}
`,
    ts: `function colunaCampea(vendas: number[][]): number {
  const totais: number[] = new Array<number>(vendas[0].length).fill(0)
  for (const dia of vendas) {
    dia.forEach((valor, coluna) => {
      totais[coluna] += valor
    })
  }
  let melhor = 0
  for (let coluna = 1; coluna < totais.length; coluna++) {
    if (totais[coluna] > totais[melhor]) melhor = coluna
  }
  return melhor
}
`,
    py: `def colunaCampea(vendas):
    totais = [sum(coluna) for coluna in zip(*vendas)]
    return totais.index(max(totais))
`,
  },
}
