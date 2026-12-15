import type { BankChallenge } from '@/features/interview/bank/format'

export const cabosEntreVilas: BankChallenge = {
  id: 'd-cabos-entre-vilas',
  origem: 'iztu',
  difficulty: 'hard',
  title: 'Internet entre as vilas',
  statement: `Uma cooperativa quer levar internet a \`vilas\` vilas do sertão, numeradas de 0 a \`vilas - 1\`. Cada item \`[a, b, custo]\` de \`ligacoes\` é um cabo que pode ser passado entre as vilas \`a\` e \`b\` por \`custo\` mil reais. Basta que toda vila consiga chegar a todas as outras, direto ou passando por outras vilas.

Escreva \`custoMinimo(vilas, ligacoes)\`, que devolve o **menor custo total** dos cabos escolhidos, ou \`-1\` se não há como ligar todas. Com uma vila ou nenhuma, o custo é 0. Os custos são inteiros, nunca negativos.`,
  entry: 'custoMinimo',
  params: ['vilas', 'ligacoes'],
  examples: 2,
  cases: [
    {
      args: [
        4,
        [
          [0, 1, 10],
          [1, 2, 6],
          [2, 3, 4],
          [0, 3, 5],
          [0, 2, 15],
        ],
      ],
      expected: 15,
    },
    { args: [3, [[0, 1, 1]]], expected: -1 },
    { args: [1, []], expected: 0 },
    { args: [0, []], expected: 0 },
    {
      args: [
        2,
        [
          [0, 1, 7],
          [1, 0, 3],
        ],
      ],
      expected: 3,
    },
    {
      args: [
        3,
        [
          [0, 1, 2],
          [1, 2, 2],
          [0, 2, 2],
        ],
      ],
      expected: 4,
    },
    {
      args: [
        5,
        [
          [0, 1, 1],
          [1, 2, 1],
          [0, 2, 1],
          [3, 4, 1],
        ],
      ],
      expected: -1,
    },
    {
      args: [
        4,
        [
          [0, 1, 0],
          [1, 2, 0],
          [2, 3, 9],
          [0, 3, 9],
        ],
      ],
      expected: 9,
    },
    {
      args: [
        2000,
        [
          ...Array.from({ length: 1999 }, (_, i) => [i, i + 1, 10]),
          ...Array.from({ length: 1999 }, (_, i) => [0, i + 1, 1]),
        ],
      ],
      expected: 1999,
    },
  ],
  starter: {
    js: `function custoMinimo(vilas, ligacoes) {
  // Seu código aqui
  return -1
}
`,
    ts: `function custoMinimo(vilas: number, ligacoes: [number, number, number][]): number {
  // Seu código aqui
  return -1
}
`,
    py: `def custoMinimo(vilas, ligacoes):
    # Seu código aqui
    return -1
`,
  },
  solution: {
    js: `function custoMinimo(vilas, ligacoes) {
  // Kruskal: do cabo mais barato ao mais caro, usa cada um que liga dois grupos ainda separados.
  const chefe = Array.from({ length: vilas }, (_, i) => i)
  const raiz = (x) => {
    while (chefe[x] !== x) {
      chefe[x] = chefe[chefe[x]]
      x = chefe[x]
    }
    return x
  }
  let total = 0
  let grupos = vilas
  for (const [a, b, custo] of [...ligacoes].sort((x, y) => x[2] - y[2])) {
    const ra = raiz(a)
    const rb = raiz(b)
    if (ra === rb) continue
    chefe[ra] = rb
    total += custo
    grupos--
  }
  return grupos <= 1 ? total : -1
}
`,
    ts: `function custoMinimo(vilas: number, ligacoes: [number, number, number][]): number {
  // Kruskal: do cabo mais barato ao mais caro, usa cada um que liga dois grupos ainda separados.
  const chefe: number[] = Array.from({ length: vilas }, (_, i) => i)
  const raiz = (x: number): number => {
    while (chefe[x] !== x) {
      chefe[x] = chefe[chefe[x]]
      x = chefe[x]
    }
    return x
  }
  let total = 0
  let grupos = vilas
  for (const [a, b, custo] of [...ligacoes].sort((x, y) => x[2] - y[2])) {
    const ra = raiz(a)
    const rb = raiz(b)
    if (ra === rb) continue
    chefe[ra] = rb
    total += custo
    grupos--
  }
  return grupos <= 1 ? total : -1
}
`,
    py: `def custoMinimo(vilas, ligacoes):
    # Kruskal: do cabo mais barato ao mais caro, usa cada um que liga dois grupos ainda separados.
    chefe = list(range(vilas))

    def raiz(x):
        while chefe[x] != x:
            chefe[x] = chefe[chefe[x]]
            x = chefe[x]
        return x

    total, grupos = 0, vilas
    for a, b, custo in sorted(ligacoes, key=lambda ligacao: ligacao[2]):
        ra, rb = raiz(a), raiz(b)
        if ra != rb:
            chefe[ra] = rb
            total += custo
            grupos -= 1
    return total if grupos <= 1 else -1
`,
  },
}
