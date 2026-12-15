import type { BankChallenge } from '@/features/interview/bank/format'

export const somaDosPares: BankChallenge = {
  id: 'd-soma-dos-pares',
  origem: 'iztu',
  difficulty: 'easy',
  title: 'Soma dos pares',
  statement: `Um caixa anota valores inteiros ao longo do dia. Escreva \`somaDosPares(numeros)\`, que devolve a soma só dos valores **pares** da lista.

Uma lista vazia, ou sem nenhum par, soma 0. Os valores podem ser negativos, e zero é par.`,
  entry: 'somaDosPares',
  params: ['numeros'],
  examples: 2,
  cases: [
    { args: [[1, 2, 3, 4]], expected: 6 },
    { args: [[-4, 3, -2]], expected: -6 },
    { args: [[]], expected: 0 },
    { args: [[7, 9, 11]], expected: 0 },
    { args: [[0, 5]], expected: 0 },
    { args: [[10, 10, 1]], expected: 20 },
    { args: [[1000000, 2, 3]], expected: 1000002 },
  ],
  starter: {
    js: `function somaDosPares(numeros) {
  // Seu código aqui
  return 0
}
`,
    ts: `function somaDosPares(numeros: number[]): number {
  // Seu código aqui
  return 0
}
`,
    py: `def somaDosPares(numeros):
    # Seu código aqui
    return 0
`,
  },
  solution: {
    js: `function somaDosPares(numeros) {
  let total = 0
  for (const numero of numeros) {
    if (numero % 2 === 0) total += numero
  }
  return total
}
`,
    ts: `function somaDosPares(numeros: number[]): number {
  let total = 0
  for (const numero of numeros) {
    if (numero % 2 === 0) total += numero
  }
  return total
}
`,
    py: `def somaDosPares(numeros):
    return sum(numero for numero in numeros if numero % 2 == 0)
`,
  },
}
