import type { BankChallenge } from '@/features/interview/bank/format'

export const gruposDeCarona: BankChallenge = {
  id: 'd-grupos-de-carona',
  origem: 'iztu',
  difficulty: 'medium',
  title: 'Grupos de carona',
  statement: `No condomínio, os \`moradores\` são numerados de 0 a \`moradores - 1\`. Cada par \`[a, b]\` de \`caronas\` diz que \`a\` e \`b\` dividem carona; quem divide carona com alguém do grupo passa a fazer parte do grupo também.

Escreva \`gruposDeCarona(moradores, caronas)\`, que devolve **quantos grupos** existem; quem não divide carona com ninguém é um grupo sozinho. Um par pode se repetir, vir invertido ou ligar alguém a si mesmo. São até alguns milhares de moradores e de pares.`,
  entry: 'gruposDeCarona',
  params: ['moradores', 'caronas'],
  examples: 2,
  cases: [
    {
      args: [
        5,
        [
          [0, 1],
          [1, 2],
          [3, 4],
        ],
      ],
      expected: 2,
    },
    { args: [3, []], expected: 3 },
    { args: [0, []], expected: 0 },
    { args: [1, [[0, 0]]], expected: 1 },
    {
      args: [
        4,
        [
          [0, 1],
          [2, 3],
          [1, 2],
        ],
      ],
      expected: 1,
    },
    {
      args: [
        6,
        [
          [0, 5],
          [5, 0],
          [1, 1],
        ],
      ],
      expected: 5,
    },
    {
      args: [
        7,
        [
          [6, 3],
          [3, 0],
          [2, 4],
          [0, 6],
        ],
      ],
      expected: 4,
    },
    { args: [5000, Array.from({ length: 4999 }, (_, i) => [i, i + 1])], expected: 1 },
    { args: [5000, Array.from({ length: 2500 }, (_, i) => [2 * i, 2 * i + 1])], expected: 2500 },
  ],
  starter: {
    js: `function gruposDeCarona(moradores, caronas) {
  // Seu código aqui
  return 0
}
`,
    ts: `function gruposDeCarona(moradores: number, caronas: [number, number][]): number {
  // Seu código aqui
  return 0
}
`,
    py: `def gruposDeCarona(moradores, caronas):
    # Seu código aqui
    return 0
`,
  },
  solution: {
    js: `function gruposDeCarona(moradores, caronas) {
  // União-busca: cada grupo tem um representante; juntar dois grupos é apontar um para o outro.
  const chefe = Array.from({ length: moradores }, (_, i) => i)
  const raiz = (x) => {
    while (chefe[x] !== x) {
      chefe[x] = chefe[chefe[x]]
      x = chefe[x]
    }
    return x
  }
  let grupos = moradores
  for (const [a, b] of caronas) {
    const ra = raiz(a)
    const rb = raiz(b)
    if (ra !== rb) {
      chefe[ra] = rb
      grupos--
    }
  }
  return grupos
}
`,
    ts: `function gruposDeCarona(moradores: number, caronas: [number, number][]): number {
  // União-busca: cada grupo tem um representante; juntar dois grupos é apontar um para o outro.
  const chefe: number[] = Array.from({ length: moradores }, (_, i) => i)
  const raiz = (x: number): number => {
    while (chefe[x] !== x) {
      chefe[x] = chefe[chefe[x]]
      x = chefe[x]
    }
    return x
  }
  let grupos = moradores
  for (const [a, b] of caronas) {
    const ra = raiz(a)
    const rb = raiz(b)
    if (ra !== rb) {
      chefe[ra] = rb
      grupos--
    }
  }
  return grupos
}
`,
    py: `def gruposDeCarona(moradores, caronas):
    # União-busca: cada grupo tem um representante; juntar dois grupos é apontar um para o outro.
    chefe = list(range(moradores))

    def raiz(x):
        while chefe[x] != x:
            chefe[x] = chefe[chefe[x]]
            x = chefe[x]
        return x

    grupos = moradores
    for a, b in caronas:
        ra, rb = raiz(a), raiz(b)
        if ra != rb:
            chefe[ra] = rb
            grupos -= 1
    return grupos
`,
  },
}
