import type { BankChallenge } from '@/features/interview/bank/format'

export const janelaDeVendas: BankChallenge = {
  id: 'd-janela-de-vendas',
  origem: 'iztu',
  difficulty: 'medium',
  title: 'Melhor sequência de dias',
  statement: `Uma loja anota o saldo de vendas de cada dia, em ordem. Escreva \`maiorJanela(vendas, dias)\`, que devolve a **maior soma** de \`dias\` dias seguidos.

Sempre há pelo menos \`dias\` valores, e \`dias\` vale pelo menos 1. Um saldo pode ser negativo (um dia de mais devoluções do que vendas). Tente não somar a mesma janela do zero a cada passo.`,
  entry: 'maiorJanela',
  params: ['vendas', 'dias'],
  examples: 2,
  cases: [
    { args: [[2, 1, 5, 1, 3, 2], 3], expected: 9 },
    { args: [[-3, -1, -2], 2], expected: -3 },
    { args: [[4], 1], expected: 4 },
    { args: [[1, 2, 3, 4, 5], 5], expected: 15 },
    { args: [[5, -10, 6, 7, -1], 2], expected: 13 },
    { args: [[0, 0, 0, 0], 2], expected: 0 },
    { args: [[3, -2, 9, -9, 9, 9], 3], expected: 10 },
  ],
  starter: {
    js: `function maiorJanela(vendas, dias) {
  // Seu código aqui
  return 0
}
`,
    ts: `function maiorJanela(vendas: number[], dias: number): number {
  // Seu código aqui
  return 0
}
`,
    py: `def maiorJanela(vendas, dias):
    # Seu código aqui
    return 0
`,
  },
  solution: {
    js: `function maiorJanela(vendas, dias) {
  let soma = 0
  for (let i = 0; i < dias; i++) soma += vendas[i]
  let melhor = soma
  for (let i = dias; i < vendas.length; i++) {
    soma += vendas[i] - vendas[i - dias]
    if (soma > melhor) melhor = soma
  }
  return melhor
}
`,
    ts: `function maiorJanela(vendas: number[], dias: number): number {
  let soma = 0
  for (let i = 0; i < dias; i++) soma += vendas[i]
  let melhor = soma
  for (let i = dias; i < vendas.length; i++) {
    soma += vendas[i] - vendas[i - dias]
    if (soma > melhor) melhor = soma
  }
  return melhor
}
`,
    py: `def maiorJanela(vendas, dias):
    soma = sum(vendas[:dias])
    melhor = soma
    for i in range(dias, len(vendas)):
        soma += vendas[i] - vendas[i - dias]
        melhor = max(melhor, soma)
    return melhor
`,
  },
}
