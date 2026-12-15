import type { BankChallenge } from '@/features/interview/bank/format'

export const duplaDePresentes: BankChallenge = {
  id: 'd-dupla-de-presentes',
  origem: 'iztu',
  difficulty: 'medium',
  title: 'Dupla de presentes no vale',
  statement: `Você ganhou um vale-presente de \`vale\` reais e quer gastar **exatamente** esse valor em dois produtos diferentes da vitrine. Escreva \`contarDuplas(precos, vale)\`, que devolve de quantas maneiras dá para escolher **dois produtos** (duas posições diferentes da lista, sem importar a ordem) cujos preços somam \`vale\`.

Produtos diferentes podem ter o mesmo preço, e cada posição conta como um produto. Os preços são inteiros e, por causa de créditos de devolução, podem ser zero ou negativos. A vitrine pode ter dezenas de milhares de produtos.`,
  entry: 'contarDuplas',
  params: ['precos', 'vale'],
  examples: 2,
  cases: [
    { args: [[10, 30, 20, 40, 20], 50], expected: 3 },
    { args: [[25, 25, 25], 50], expected: 3 },
    { args: [[], 10], expected: 0 },
    { args: [[10], 20], expected: 0 },
    { args: [[1, 2, 3], 100], expected: 0 },
    { args: [[-5, 15, 10, 0], 10], expected: 2 },
    { args: [[0, 0, 0, 0], 0], expected: 6 },
    { args: [[7, 3, 7, 3], 10], expected: 4 },
    { args: [Array.from({ length: 20000 }, (_, i) => i % 100), 99], expected: 2000000 },
  ],
  starter: {
    js: `function contarDuplas(precos, vale) {
  // Seu código aqui
  return 0
}
`,
    ts: `function contarDuplas(precos: number[], vale: number): number {
  // Seu código aqui
  return 0
}
`,
    py: `def contarDuplas(precos, vale):
    # Seu código aqui
    return 0
`,
  },
  solution: {
    js: `function contarDuplas(precos, vale) {
  const vistos = new Map()
  let duplas = 0
  for (const preco of precos) {
    duplas += vistos.get(vale - preco) ?? 0
    vistos.set(preco, (vistos.get(preco) ?? 0) + 1)
  }
  return duplas
}
`,
    ts: `function contarDuplas(precos: number[], vale: number): number {
  const vistos = new Map<number, number>()
  let duplas = 0
  for (const preco of precos) {
    duplas += vistos.get(vale - preco) ?? 0
    vistos.set(preco, (vistos.get(preco) ?? 0) + 1)
  }
  return duplas
}
`,
    py: `def contarDuplas(precos, vale):
    vistos = {}
    duplas = 0
    for preco in precos:
        duplas += vistos.get(vale - preco, 0)
        vistos[preco] = vistos.get(preco, 0) + 1
    return duplas
`,
  },
}
