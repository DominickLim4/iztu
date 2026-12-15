import type { BankChallenge } from '@/features/interview/bank/format'

export const filaDaPadaria: BankChallenge = {
  id: 'd-fila-da-padaria',
  origem: 'iztu',
  difficulty: 'easy',
  title: 'Fila do pão quentinho',
  statement: `Às 6h a padaria tira uma fornada e forma uma fila: a pessoa \`i\` quer \`paes[i]\` pães (pelo menos 1). Para ser justo, o balconista entrega **um pão por vez**: quem está na frente recebe um pão e, se ainda quer mais, volta para o fim da fila; se já tem tudo, vai embora.

Escreva \`ordemDeSaida(paes)\`, que devolve os índices das pessoas na ordem em que vão embora. Simular a fila funciona, mas dá para descobrir a ordem sem simular pão por pão.`,
  entry: 'ordemDeSaida',
  params: ['paes'],
  examples: 2,
  cases: [
    { args: [[2, 1, 3]], expected: [1, 0, 2] },
    { args: [[4, 2, 1, 2]], expected: [2, 1, 3, 0] },
    { args: [[]], expected: [] },
    { args: [[5]], expected: [0] },
    { args: [[1, 1, 1]], expected: [0, 1, 2] },
    { args: [[3, 1, 3]], expected: [1, 0, 2] },
    { args: [[2, 3, 2, 1]], expected: [3, 0, 2, 1] },
    {
      args: [Array.from({ length: 300 }, (_, i) => 300 - i)],
      expected: Array.from({ length: 300 }, (_, k) => 299 - k),
    },
  ],
  starter: {
    js: `function ordemDeSaida(paes) {
  // Seu código aqui
  return []
}
`,
    ts: `function ordemDeSaida(paes: number[]): number[] {
  // Seu código aqui
  return []
}
`,
    py: `def ordemDeSaida(paes):
    # Seu código aqui
    return []
`,
  },
  solution: {
    js: `function ordemDeSaida(paes) {
  // Quem quer menos pães sai numa volta anterior; na mesma volta, sai antes quem está mais à frente.
  return paes.map((_, pessoa) => pessoa).sort((a, b) => paes[a] - paes[b] || a - b)
}
`,
    ts: `function ordemDeSaida(paes: number[]): number[] {
  // Quem quer menos pães sai numa volta anterior; na mesma volta, sai antes quem está mais à frente.
  return paes.map((_, pessoa) => pessoa).sort((a, b) => paes[a] - paes[b] || a - b)
}
`,
    py: `def ordemDeSaida(paes):
    # Quem quer menos pães sai numa volta anterior; na mesma volta, sai antes quem está mais à frente.
    return sorted(range(len(paes)), key=lambda pessoa: (paes[pessoa], pessoa))
`,
  },
}
