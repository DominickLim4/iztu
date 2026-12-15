import type { BankChallenge } from '@/features/interview/bank/format'

export const cofrinho: BankChallenge = {
  id: 'd-cofrinho',
  origem: 'iztu',
  difficulty: 'easy',
  title: 'Conta no vermelho',
  statement: `Uma conta digital começa o mês com \`saldo\` reais (nunca negativo) e recebe um movimento por dia: positivo é depósito, negativo é saque. Escreva \`diaNoVermelho(saldo, movimentos)\`, que devolve o **número do primeiro dia** em que o saldo fica abaixo de zero (o primeiro movimento é o dia 1).

Se o saldo nunca fica negativo, devolva \`-1\`. Saldo exatamente zero não é vermelho.`,
  entry: 'diaNoVermelho',
  params: ['saldo', 'movimentos'],
  examples: 2,
  cases: [
    { args: [10, [-3, -5, -4, 6]], expected: 3 },
    { args: [0, [5, -5, 0]], expected: -1 },
    { args: [0, []], expected: -1 },
    { args: [3, [-4]], expected: 1 },
    { args: [100, [-50, 20, -70, -1, 5]], expected: 4 },
    { args: [1, [1, 1, 1]], expected: -1 },
    { args: [0, [-1, 5, -10]], expected: 1 },
    {
      args: [0, Array.from({ length: 5000 }, (_, i) => (i < 4999 ? 1 : -5000))],
      expected: 5000,
    },
  ],
  starter: {
    js: `function diaNoVermelho(saldo, movimentos) {
  // Seu código aqui
  return -1
}
`,
    ts: `function diaNoVermelho(saldo: number, movimentos: number[]): number {
  // Seu código aqui
  return -1
}
`,
    py: `def diaNoVermelho(saldo, movimentos):
    # Seu código aqui
    return -1
`,
  },
  solution: {
    js: `function diaNoVermelho(saldo, movimentos) {
  for (let dia = 0; dia < movimentos.length; dia++) {
    saldo += movimentos[dia]
    if (saldo < 0) return dia + 1
  }
  return -1
}
`,
    ts: `function diaNoVermelho(saldo: number, movimentos: number[]): number {
  for (let dia = 0; dia < movimentos.length; dia++) {
    saldo += movimentos[dia]
    if (saldo < 0) return dia + 1
  }
  return -1
}
`,
    py: `def diaNoVermelho(saldo, movimentos):
    for dia, movimento in enumerate(movimentos, start=1):
        saldo += movimento
        if saldo < 0:
            return dia
    return -1
`,
  },
}
