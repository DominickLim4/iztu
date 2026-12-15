import type { BankChallenge } from '@/features/interview/bank/format'

export const catraca: BankChallenge = {
  id: 'd-catraca',
  origem: 'iztu',
  difficulty: 'medium',
  title: 'Movimento da catraca',
  statement: `A catraca da estação de metrô conta quantas pessoas entraram em cada hora do dia: \`entradas[h]\`. A gerência faz muitas perguntas do tipo \`[a, b]\`: quantas pessoas entraram da hora \`a\` até a hora \`b\`, as duas incluídas (\`0 ≤ a ≤ b\`, dentro da lista).

Escreva \`totaisDosIntervalos(entradas, consultas)\`, que devolve a resposta de cada consulta, na ordem. Podem ser milhares de horas e milhares de consultas: somar o intervalo do zero a cada pergunta fica lento.`,
  entry: 'totaisDosIntervalos',
  params: ['entradas', 'consultas'],
  examples: 2,
  cases: [
    {
      args: [
        [5, 3, 8, 6],
        [
          [0, 1],
          [1, 3],
          [2, 2],
        ],
      ],
      expected: [8, 17, 8],
    },
    {
      args: [
        [0, 0, 7, 0],
        [
          [0, 3],
          [0, 1],
        ],
      ],
      expected: [7, 0],
    },
    { args: [[10], [[0, 0]]], expected: [10] },
    { args: [[1, 2, 3], []], expected: [] },
    { args: [[], []], expected: [] },
    {
      args: [
        [4, 4, 4, 4, 4],
        [
          [0, 4],
          [4, 4],
          [1, 3],
        ],
      ],
      expected: [20, 4, 12],
    },
    {
      args: [
        Array.from({ length: 10000 }, (_, h) => h),
        Array.from({ length: 2000 }, (_, i) => [i, 9999 - i]),
      ],
      expected: Array.from({ length: 2000 }, (_, i) => 9999 * (5000 - i)),
    },
  ],
  starter: {
    js: `function totaisDosIntervalos(entradas, consultas) {
  // Seu código aqui
  return []
}
`,
    ts: `function totaisDosIntervalos(entradas: number[], consultas: [number, number][]): number[] {
  // Seu código aqui
  return []
}
`,
    py: `def totaisDosIntervalos(entradas, consultas):
    # Seu código aqui
    return []
`,
  },
  solution: {
    js: `function totaisDosIntervalos(entradas, consultas) {
  // acumulado[h] é a soma das horas antes de h
  const acumulado = [0]
  for (const valor of entradas) acumulado.push(acumulado[acumulado.length - 1] + valor)
  return consultas.map(([a, b]) => acumulado[b + 1] - acumulado[a])
}
`,
    ts: `function totaisDosIntervalos(entradas: number[], consultas: [number, number][]): number[] {
  // acumulado[h] é a soma das horas antes de h
  const acumulado: number[] = [0]
  for (const valor of entradas) acumulado.push(acumulado[acumulado.length - 1] + valor)
  return consultas.map(([a, b]) => acumulado[b + 1] - acumulado[a])
}
`,
    py: `from itertools import accumulate

def totaisDosIntervalos(entradas, consultas):
    # acumulado[h] é a soma das horas antes de h
    acumulado = [0, *accumulate(entradas)]
    return [acumulado[b + 1] - acumulado[a] for a, b in consultas]
`,
  },
}
