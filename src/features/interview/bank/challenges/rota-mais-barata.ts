import type { BankChallenge } from '@/features/interview/bank/format'

export const rotaMaisBarata: BankChallenge = {
  id: 'd-rota-mais-barata',
  origem: 'iztu',
  difficulty: 'hard',
  title: 'Passagem mais barata',
  statement: `Uma viajante quer ir de ônibus entre cidades do interior, numeradas de 0 a \`cidades - 1\`. Cada trecho \`[de, para, preco]\` é uma linha de **mão única** que leva de \`de\` a \`para\` por \`preco\` reais (inteiro, nunca negativo); pode haver mais de uma linha entre as mesmas cidades.

Escreva \`menorTarifa(cidades, trechos, origem, destino)\`, que devolve o **menor custo total** de \`origem\` a \`destino\`, ou \`-1\` quando não há como chegar. Ir de uma cidade a ela mesma custa 0. Cuidado: o caminho com menos trechos nem sempre é o mais barato.`,
  entry: 'menorTarifa',
  params: ['cidades', 'trechos', 'origem', 'destino'],
  examples: 2,
  cases: [
    {
      args: [
        4,
        [
          [0, 1, 50],
          [1, 3, 50],
          [0, 2, 30],
          [2, 3, 90],
          [0, 3, 120],
        ],
        0,
        3,
      ],
      expected: 100,
    },
    { args: [2, [[1, 0, 5]], 0, 1], expected: -1 },
    { args: [1, [], 0, 0], expected: 0 },
    { args: [3, [[0, 1, 10]], 0, 2], expected: -1 },
    {
      args: [
        3,
        [
          [0, 1, 5],
          [0, 1, 3],
          [1, 2, 4],
        ],
        0,
        2,
      ],
      expected: 7,
    },
    {
      args: [
        5,
        [
          [0, 1, 1],
          [1, 2, 1],
          [2, 3, 1],
          [3, 4, 1],
          [0, 4, 10],
        ],
        0,
        4,
      ],
      expected: 4,
    },
    {
      args: [
        3,
        [
          [0, 1, 0],
          [1, 2, 0],
        ],
        0,
        2,
      ],
      expected: 0,
    },
    {
      args: [
        4,
        [
          [0, 1, 10],
          [0, 2, 1],
          [2, 1, 2],
          [1, 3, 1],
          [2, 3, 20],
        ],
        0,
        3,
      ],
      expected: 4,
    },
    {
      args: [
        2000,
        [...Array.from({ length: 1999 }, (_, i) => [i, i + 1, 1]), [0, 1999, 5000]],
        0,
        1999,
      ],
      expected: 1999,
    },
    {
      args: [
        2000,
        [...Array.from({ length: 1999 }, (_, i) => [i, i + 1, 3]), [0, 1999, 5000]],
        0,
        1999,
      ],
      expected: 5000,
    },
  ],
  starter: {
    js: `function menorTarifa(cidades, trechos, origem, destino) {
  // Seu código aqui
  return -1
}
`,
    ts: `function menorTarifa(cidades: number, trechos: [number, number, number][], origem: number, destino: number): number {
  // Seu código aqui
  return -1
}
`,
    py: `def menorTarifa(cidades, trechos, origem, destino):
    # Seu código aqui
    return -1
`,
  },
  solution: {
    js: `function menorTarifa(cidades, trechos, origem, destino) {
  const saidas = Array.from({ length: cidades }, () => [])
  for (const [de, para, preco] of trechos) saidas[de].push([para, preco])
  const custo = new Array(cidades).fill(Infinity)
  custo[origem] = 0
  // Dijkstra com um heap de [custo, cidade]: a cidade mais barata ainda aberta sai primeiro.
  const heap = [[0, origem]]
  const sobe = (item) => {
    heap.push(item)
    let i = heap.length - 1
    while (i > 0 && heap[i][0] < heap[(i - 1) >> 1][0]) {
      const pai = (i - 1) >> 1
      ;[heap[i], heap[pai]] = [heap[pai], heap[i]]
      i = pai
    }
  }
  const tira = () => {
    const topo = heap[0]
    const ultimo = heap.pop()
    if (heap.length > 0) {
      heap[0] = ultimo
      let i = 0
      for (;;) {
        let menor = i
        for (const filho of [2 * i + 1, 2 * i + 2]) {
          if (filho < heap.length && heap[filho][0] < heap[menor][0]) menor = filho
        }
        if (menor === i) break
        ;[heap[i], heap[menor]] = [heap[menor], heap[i]]
        i = menor
      }
    }
    return topo
  }
  while (heap.length > 0) {
    const [ate, cidade] = tira()
    if (ate > custo[cidade]) continue
    if (cidade === destino) return ate
    for (const [para, preco] of saidas[cidade]) {
      if (ate + preco < custo[para]) {
        custo[para] = ate + preco
        sobe([custo[para], para])
      }
    }
  }
  return -1
}
`,
    ts: `function menorTarifa(cidades: number, trechos: [number, number, number][], origem: number, destino: number): number {
  const saidas: [number, number][][] = Array.from({ length: cidades }, () => [])
  for (const [de, para, preco] of trechos) saidas[de].push([para, preco])
  const custo: number[] = new Array<number>(cidades).fill(Infinity)
  custo[origem] = 0
  // Dijkstra com um heap de [custo, cidade]: a cidade mais barata ainda aberta sai primeiro.
  const heap: [number, number][] = [[0, origem]]
  const sobe = (item: [number, number]): void => {
    heap.push(item)
    let i = heap.length - 1
    while (i > 0 && heap[i][0] < heap[(i - 1) >> 1][0]) {
      const pai = (i - 1) >> 1
      ;[heap[i], heap[pai]] = [heap[pai], heap[i]]
      i = pai
    }
  }
  const tira = (): [number, number] => {
    const topo = heap[0]
    const ultimo = heap.pop() as [number, number]
    if (heap.length > 0) {
      heap[0] = ultimo
      let i = 0
      for (;;) {
        let menor = i
        for (const filho of [2 * i + 1, 2 * i + 2]) {
          if (filho < heap.length && heap[filho][0] < heap[menor][0]) menor = filho
        }
        if (menor === i) break
        ;[heap[i], heap[menor]] = [heap[menor], heap[i]]
        i = menor
      }
    }
    return topo
  }
  while (heap.length > 0) {
    const [ate, cidade] = tira()
    if (ate > custo[cidade]) continue
    if (cidade === destino) return ate
    for (const [para, preco] of saidas[cidade]) {
      if (ate + preco < custo[para]) {
        custo[para] = ate + preco
        sobe([custo[para], para])
      }
    }
  }
  return -1
}
`,
    py: `import heapq

def menorTarifa(cidades, trechos, origem, destino):
    saidas = [[] for _ in range(cidades)]
    for de, para, preco in trechos:
        saidas[de].append((para, preco))
    custo = [float("inf")] * cidades
    custo[origem] = 0
    # Dijkstra: a cidade mais barata ainda aberta sai primeiro do heap.
    heap = [(0, origem)]
    while heap:
        ate, cidade = heapq.heappop(heap)
        if ate > custo[cidade]:
            continue
        if cidade == destino:
            return ate
        for para, preco in saidas[cidade]:
            if ate + preco < custo[para]:
                custo[para] = ate + preco
                heapq.heappush(heap, (custo[para], para))
    return -1
`,
  },
}
