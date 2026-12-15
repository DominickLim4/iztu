import type { BankChallenge } from '@/features/interview/bank/format'

export const menosMoedas: BankChallenge = {
  id: 'd-menos-moedas',
  origem: 'iztu',
  difficulty: 'hard',
  title: 'Troco com menos moedas',
  statement: `Uma máquina de troco tem moedas de alguns valores, em quantidade sem fim. Escreva \`menosMoedas(moedas, valor)\`, que devolve o **menor número de moedas** que somam exatamente \`valor\`, ou \`-1\` quando não há jeito.

Os valores das moedas são inteiros positivos e diferentes entre si; \`valor\` 0 precisa de 0 moedas. Cuidado: pegar sempre a maior moeda que cabe nem sempre dá o menor número.`,
  entry: 'menosMoedas',
  params: ['moedas', 'valor'],
  examples: 2,
  cases: [
    { args: [[1, 5, 10, 25], 30], expected: 2 },
    { args: [[1, 3, 4], 6], expected: 2 },
    { args: [[2], 3], expected: -1 },
    { args: [[1], 0], expected: 0 },
    { args: [[5, 7], 1], expected: -1 },
    { args: [[2, 5, 10], 27], expected: 4 },
    { args: [[3, 7, 11], 25], expected: 3 },
    { args: [[9, 6, 5, 1], 11], expected: 2 },
  ],
  starter: {
    js: `function menosMoedas(moedas, valor) {
  // Seu código aqui
  return -1
}
`,
    ts: `function menosMoedas(moedas: number[], valor: number): number {
  // Seu código aqui
  return -1
}
`,
    py: `def menosMoedas(moedas, valor):
    # Seu código aqui
    return -1
`,
  },
  solution: {
    js: `function menosMoedas(moedas, valor) {
  const menor = new Array(valor + 1).fill(Infinity)
  menor[0] = 0
  for (let total = 1; total <= valor; total++) {
    for (const moeda of moedas) {
      if (moeda <= total && menor[total - moeda] + 1 < menor[total]) {
        menor[total] = menor[total - moeda] + 1
      }
    }
  }
  return menor[valor] === Infinity ? -1 : menor[valor]
}
`,
    ts: `function menosMoedas(moedas: number[], valor: number): number {
  const menor: number[] = new Array<number>(valor + 1).fill(Infinity)
  menor[0] = 0
  for (let total = 1; total <= valor; total++) {
    for (const moeda of moedas) {
      if (moeda <= total && menor[total - moeda] + 1 < menor[total]) {
        menor[total] = menor[total - moeda] + 1
      }
    }
  }
  return menor[valor] === Infinity ? -1 : menor[valor]
}
`,
    py: `def menosMoedas(moedas, valor):
    infinito = float("inf")
    menor = [0] + [infinito] * valor
    for total in range(1, valor + 1):
        for moeda in moedas:
            if moeda <= total and menor[total - moeda] + 1 < menor[total]:
                menor[total] = menor[total - moeda] + 1
    return -1 if menor[valor] == infinito else menor[valor]
`,
  },
}
