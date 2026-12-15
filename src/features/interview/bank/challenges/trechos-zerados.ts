import type { BankChallenge } from '@/features/interview/bank/format'

export const trechosZerados: BankChallenge = {
  id: 'd-trechos-zerados',
  origem: 'iztu',
  difficulty: 'medium',
  title: 'Trechos que zeram o caixa',
  statement: `A barraca de pastel anota o saldo de cada hora da feira (positivo, negativo ou zero). Escreva \`trechosZerados(saldos)\`, que conta quantos **trechos de horas seguidas** (de uma hora até outra, pelo menos uma) somam exatamente zero.

Trechos diferentes podem se sobrepor; cada par de começo e fim conta uma vez. A feira pode ter dezenas de milhares de registros: testar todos os trechos é lento demais.`,
  entry: 'trechosZerados',
  params: ['saldos'],
  examples: 2,
  cases: [
    { args: [[3, -3, 2, -2]], expected: 3 },
    { args: [[1, 2, 3]], expected: 0 },
    { args: [[]], expected: 0 },
    { args: [[0]], expected: 1 },
    { args: [[7]], expected: 0 },
    { args: [[0, 0, 0]], expected: 6 },
    { args: [[5, -5, 5, -5]], expected: 4 },
    { args: [[-1, 1, -1, 1, 4]], expected: 4 },
    { args: [[2, -1, -1, 3, -3]], expected: 3 },
    {
      args: [Array.from({ length: 20000 }, (_, i) => (i % 2 === 0 ? 1 : -1))],
      expected: 100000000,
    },
  ],
  starter: {
    js: `function trechosZerados(saldos) {
  // Seu código aqui
  return 0
}
`,
    ts: `function trechosZerados(saldos: number[]): number {
  // Seu código aqui
  return 0
}
`,
    py: `def trechosZerados(saldos):
    # Seu código aqui
    return 0
`,
  },
  solution: {
    js: `function trechosZerados(saldos) {
  // Um trecho soma zero quando o acumulado no fim é igual ao acumulado antes do começo.
  const vezes = new Map([[0, 1]])
  let acumulado = 0
  let trechos = 0
  for (const saldo of saldos) {
    acumulado += saldo
    const antes = vezes.get(acumulado) ?? 0
    trechos += antes
    vezes.set(acumulado, antes + 1)
  }
  return trechos
}
`,
    ts: `function trechosZerados(saldos: number[]): number {
  // Um trecho soma zero quando o acumulado no fim é igual ao acumulado antes do começo.
  const vezes = new Map<number, number>([[0, 1]])
  let acumulado = 0
  let trechos = 0
  for (const saldo of saldos) {
    acumulado += saldo
    const antes = vezes.get(acumulado) ?? 0
    trechos += antes
    vezes.set(acumulado, antes + 1)
  }
  return trechos
}
`,
    py: `def trechosZerados(saldos):
    # Um trecho soma zero quando o acumulado no fim é igual ao acumulado antes do começo.
    vezes = {0: 1}
    acumulado = trechos = 0
    for saldo in saldos:
        acumulado += saldo
        trechos += vezes.get(acumulado, 0)
        vezes[acumulado] = vezes.get(acumulado, 0) + 1
    return trechos
`,
  },
}
