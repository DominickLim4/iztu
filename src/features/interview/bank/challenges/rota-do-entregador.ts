import type { BankChallenge } from '@/features/interview/bank/format'

export const rotaDoEntregador: BankChallenge = {
  id: 'd-rota-do-entregador',
  origem: 'iztu',
  difficulty: 'hard',
  title: 'Volta do entregador',
  statement: `Um entregador de marmitas sai do restaurante (o ponto 0), passa **uma vez** por cada um dos outros pontos de entrega e volta ao restaurante. \`distancias[a][b]\` é quanto custa ir de \`a\` até \`b\` (pode ser diferente de \`b\` até \`a\`, por causa das ruas de mão única); a diagonal é 0.

Escreva \`menorRota(distancias)\`, que devolve o **menor custo total** da volta. São de 1 a 10 pontos, contando o restaurante; com só o restaurante, a volta custa 0. Testar todas as ordens de visita fica lento perto de 10 pontos.`,
  entry: 'menorRota',
  params: ['distancias'],
  examples: 2,
  cases: [
    {
      args: [
        [
          [0, 2, 9],
          [1, 0, 6],
          [7, 3, 0],
        ],
      ],
      expected: 13,
    },
    {
      args: [
        [
          [0, 3, 8, 4],
          [6, 0, 2, 9],
          [5, 7, 0, 1],
          [2, 8, 6, 0],
        ],
      ],
      expected: 8,
    },
    { args: [[[0]]], expected: 0 },
    {
      args: [
        [
          [0, 5],
          [8, 0],
        ],
      ],
      expected: 13,
    },
    {
      args: [
        [
          [0, 1, 1, 1],
          [1, 0, 1, 1],
          [1, 1, 0, 1],
          [1, 1, 1, 0],
        ],
      ],
      expected: 4,
    },
    {
      args: [
        [
          [0, 4, 1, 9, 7],
          [3, 0, 6, 2, 8],
          [5, 9, 0, 4, 2],
          [8, 1, 7, 0, 6],
          [2, 6, 3, 5, 0],
        ],
      ],
      expected: 12,
    },
    {
      args: [
        Array.from({ length: 10 }, (_, i) =>
          Array.from({ length: 10 }, (_, j) => (i === j ? 0 : ((i * 7 + j * 3) % 11) + 1)),
        ),
      ],
      expected: 20,
    },
    {
      args: [
        Array.from({ length: 10 }, (_, i) =>
          Array.from({ length: 10 }, (_, j) => Math.abs(i - j) * 10),
        ),
      ],
      expected: 180,
    },
  ],
  starter: {
    js: `function menorRota(distancias) {
  // Seu código aqui
  return 0
}
`,
    ts: `function menorRota(distancias: number[][]): number {
  // Seu código aqui
  return 0
}
`,
    py: `def menorRota(distancias):
    # Seu código aqui
    return 0
`,
  },
  solution: {
    js: `function menorRota(distancias) {
  const n = distancias.length
  // custo[visitados][ultimo]: o menor custo saindo do 0, passando pelos pontos da máscara
  // \`visitados\` e parando em \`ultimo\`.
  const todos = 1 << n
  const custo = Array.from({ length: todos }, () => new Array(n).fill(Infinity))
  custo[1][0] = 0
  for (let visitados = 1; visitados < todos; visitados += 2) {
    for (let ultimo = 0; ultimo < n; ultimo++) {
      const ate = custo[visitados][ultimo]
      if (ate === Infinity) continue
      for (let proximo = 1; proximo < n; proximo++) {
        if (visitados & (1 << proximo)) continue
        const mascara = visitados | (1 << proximo)
        const total = ate + distancias[ultimo][proximo]
        if (total < custo[mascara][proximo]) custo[mascara][proximo] = total
      }
    }
  }
  let melhor = Infinity
  for (let ultimo = 0; ultimo < n; ultimo++) {
    melhor = Math.min(melhor, custo[todos - 1][ultimo] + distancias[ultimo][0])
  }
  return melhor
}
`,
    ts: `function menorRota(distancias: number[][]): number {
  const n = distancias.length
  // custo[visitados][ultimo]: o menor custo saindo do 0, passando pelos pontos da máscara
  // \`visitados\` e parando em \`ultimo\`.
  const todos = 1 << n
  const custo: number[][] = Array.from({ length: todos }, () => new Array<number>(n).fill(Infinity))
  custo[1][0] = 0
  for (let visitados = 1; visitados < todos; visitados += 2) {
    for (let ultimo = 0; ultimo < n; ultimo++) {
      const ate = custo[visitados][ultimo]
      if (ate === Infinity) continue
      for (let proximo = 1; proximo < n; proximo++) {
        if (visitados & (1 << proximo)) continue
        const mascara = visitados | (1 << proximo)
        const total = ate + distancias[ultimo][proximo]
        if (total < custo[mascara][proximo]) custo[mascara][proximo] = total
      }
    }
  }
  let melhor = Infinity
  for (let ultimo = 0; ultimo < n; ultimo++) {
    melhor = Math.min(melhor, custo[todos - 1][ultimo] + distancias[ultimo][0])
  }
  return melhor
}
`,
    py: `def menorRota(distancias):
    n = len(distancias)
    infinito = float("inf")
    # custo[visitados][ultimo]: o menor custo saindo do 0, passando pelos pontos da máscara
    # \`visitados\` e parando em \`ultimo\`.
    todos = 1 << n
    custo = [[infinito] * n for _ in range(todos)]
    custo[1][0] = 0
    for visitados in range(1, todos, 2):
        linha = custo[visitados]
        for ultimo in range(n):
            ate = linha[ultimo]
            if ate == infinito:
                continue
            saindo = distancias[ultimo]
            for proximo in range(1, n):
                if visitados >> proximo & 1:
                    continue
                mascara = visitados | 1 << proximo
                if ate + saindo[proximo] < custo[mascara][proximo]:
                    custo[mascara][proximo] = ate + saindo[proximo]
    return min(custo[todos - 1][ultimo] + distancias[ultimo][0] for ultimo in range(n))
`,
  },
}
