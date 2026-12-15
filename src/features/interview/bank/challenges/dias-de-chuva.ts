import type { BankChallenge } from '@/features/interview/bank/format'

export const diasDeChuva: BankChallenge = {
  id: 'd-dias-de-chuva',
  origem: 'iztu',
  difficulty: 'easy',
  title: 'Dias seguidos de chuva',
  statement: `A estação meteorológica do bairro anota quantos milímetros choveu em cada dia, em ordem. Escreva \`maiorSequencia(chuva)\`, que devolve o maior número de **dias seguidos** em que choveu (mais de 0 mm).

Os valores são inteiros, nunca negativos. Sem nenhum dia de chuva, ou com a lista vazia, a resposta é 0.`,
  entry: 'maiorSequencia',
  params: ['chuva'],
  examples: 2,
  cases: [
    { args: [[0, 3, 5, 0, 2, 2, 2, 0]], expected: 3 },
    { args: [[0, 0, 0]], expected: 0 },
    { args: [[]], expected: 0 },
    { args: [[7]], expected: 1 },
    { args: [[1, 1, 0, 1, 1, 1, 1]], expected: 4 },
    { args: [[4, 4, 4, 4]], expected: 4 },
    { args: [Array.from({ length: 5000 }, (_, i) => (i % 100 === 99 ? 0 : 12))], expected: 99 },
    { args: [Array.from({ length: 5000 }, (_, i) => (i < 4000 ? i % 2 : 1))], expected: 1001 },
  ],
  starter: {
    js: `function maiorSequencia(chuva) {
  // Seu código aqui
  return 0
}
`,
    ts: `function maiorSequencia(chuva: number[]): number {
  // Seu código aqui
  return 0
}
`,
    py: `def maiorSequencia(chuva):
    # Seu código aqui
    return 0
`,
  },
  solution: {
    js: `function maiorSequencia(chuva) {
  let atual = 0
  let maior = 0
  for (const mm of chuva) {
    atual = mm > 0 ? atual + 1 : 0
    if (atual > maior) maior = atual
  }
  return maior
}
`,
    ts: `function maiorSequencia(chuva: number[]): number {
  let atual = 0
  let maior = 0
  for (const mm of chuva) {
    atual = mm > 0 ? atual + 1 : 0
    if (atual > maior) maior = atual
  }
  return maior
}
`,
    py: `def maiorSequencia(chuva):
    atual = maior = 0
    for mm in chuva:
        atual = atual + 1 if mm > 0 else 0
        maior = max(maior, atual)
    return maior
`,
  },
}
