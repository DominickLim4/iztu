import type { BankChallenge } from '@/features/interview/bank/format'

export const medianaMovel: BankChallenge = {
  id: 'd-mediana-movel',
  origem: 'iztu',
  difficulty: 'hard',
  title: 'Mediana do tempo de entrega',
  statement: `Um app de entregas mostra ao vivo a **mediana** dos tempos de entrega do dia: o valor do meio quando os tempos estão em ordem, ou a média dos dois do meio quando a quantidade é par. Os tempos chegam um por vez.

Escreva \`medianas(tempos)\`, que devolve a lista com a mediana depois de cada tempo que chega. Os tempos são inteiros (um ajuste pode dar negativo); a mediana pode terminar em ,5. Podem ser dezenas de milhares de entregas: reordenar tudo a cada chegada é lento demais.`,
  entry: 'medianas',
  params: ['tempos'],
  examples: 2,
  cases: [
    { args: [[5, 15, 1, 3]], expected: [5, 10, 5, 4] },
    { args: [[1, 2]], expected: [1, 1.5] },
    { args: [[]], expected: [] },
    { args: [[7]], expected: [7] },
    { args: [[2, 2, 2]], expected: [2, 2, 2] },
    { args: [[-1, -3]], expected: [-1, -2] },
    { args: [[10, 20, 30, 40, 50]], expected: [10, 15, 20, 25, 30] },
    { args: [[50, 40, 30, 20, 10]], expected: [50, 45, 40, 35, 30] },
    { args: [[4, 1, 7, 1, 9, 3]], expected: [4, 2.5, 4, 2.5, 4, 3.5] },
    {
      args: [Array.from({ length: 20000 }, (_, i) => i)],
      expected: Array.from({ length: 20000 }, (_, k) => k / 2),
    },
    {
      args: [Array.from({ length: 20000 }, (_, i) => 20000 - i)],
      expected: Array.from({ length: 20000 }, (_, k) => 20000 - k / 2),
    },
  ],
  starter: {
    js: `function medianas(tempos) {
  // Seu código aqui
  return []
}
`,
    ts: `function medianas(tempos: number[]): number[] {
  // Seu código aqui
  return []
}
`,
    py: `def medianas(tempos):
    # Seu código aqui
    return []
`,
  },
  solution: {
    js: `// Heap binário com a ordem dada por \`antes(a, b)\`: o topo é o primeiro nessa ordem.
class Heap {
  constructor(antes) {
    this.itens = []
    this.antes = antes
  }
  get tamanho() {
    return this.itens.length
  }
  topo() {
    return this.itens[0]
  }
  poe(valor) {
    const itens = this.itens
    itens.push(valor)
    let i = itens.length - 1
    while (i > 0 && this.antes(itens[i], itens[(i - 1) >> 1])) {
      const pai = (i - 1) >> 1
      ;[itens[i], itens[pai]] = [itens[pai], itens[i]]
      i = pai
    }
  }
  tira() {
    const itens = this.itens
    const topo = itens[0]
    const ultimo = itens.pop()
    if (itens.length > 0) {
      itens[0] = ultimo
      let i = 0
      for (;;) {
        let melhor = i
        for (const filho of [2 * i + 1, 2 * i + 2]) {
          if (filho < itens.length && this.antes(itens[filho], itens[melhor])) melhor = filho
        }
        if (melhor === i) break
        ;[itens[i], itens[melhor]] = [itens[melhor], itens[i]]
        i = melhor
      }
    }
    return topo
  }
}

function medianas(tempos) {
  // A metade de baixo num heap de máximo, a de cima num de mínimo; a de baixo tem um a mais, no máximo.
  const baixo = new Heap((a, b) => a > b)
  const cima = new Heap((a, b) => a < b)
  const resposta = []
  for (const tempo of tempos) {
    if (baixo.tamanho === 0 || tempo <= baixo.topo()) baixo.poe(tempo)
    else cima.poe(tempo)
    if (baixo.tamanho > cima.tamanho + 1) cima.poe(baixo.tira())
    else if (cima.tamanho > baixo.tamanho) baixo.poe(cima.tira())
    resposta.push(baixo.tamanho > cima.tamanho ? baixo.topo() : (baixo.topo() + cima.topo()) / 2)
  }
  return resposta
}
`,
    ts: `// Heap binário com a ordem dada por \`antes(a, b)\`: o topo é o primeiro nessa ordem.
class Heap {
  private itens: number[] = []
  private readonly antes: (a: number, b: number) => boolean
  constructor(antes: (a: number, b: number) => boolean) {
    this.antes = antes
  }
  get tamanho(): number {
    return this.itens.length
  }
  topo(): number {
    return this.itens[0]
  }
  poe(valor: number): void {
    const itens = this.itens
    itens.push(valor)
    let i = itens.length - 1
    while (i > 0 && this.antes(itens[i], itens[(i - 1) >> 1])) {
      const pai = (i - 1) >> 1
      ;[itens[i], itens[pai]] = [itens[pai], itens[i]]
      i = pai
    }
  }
  tira(): number {
    const itens = this.itens
    const topo = itens[0]
    const ultimo = itens.pop() as number
    if (itens.length > 0) {
      itens[0] = ultimo
      let i = 0
      for (;;) {
        let melhor = i
        for (const filho of [2 * i + 1, 2 * i + 2]) {
          if (filho < itens.length && this.antes(itens[filho], itens[melhor])) melhor = filho
        }
        if (melhor === i) break
        ;[itens[i], itens[melhor]] = [itens[melhor], itens[i]]
        i = melhor
      }
    }
    return topo
  }
}

function medianas(tempos: number[]): number[] {
  // A metade de baixo num heap de máximo, a de cima num de mínimo; a de baixo tem um a mais, no máximo.
  const baixo = new Heap((a, b) => a > b)
  const cima = new Heap((a, b) => a < b)
  const resposta: number[] = []
  for (const tempo of tempos) {
    if (baixo.tamanho === 0 || tempo <= baixo.topo()) baixo.poe(tempo)
    else cima.poe(tempo)
    if (baixo.tamanho > cima.tamanho + 1) cima.poe(baixo.tira())
    else if (cima.tamanho > baixo.tamanho) baixo.poe(cima.tira())
    resposta.push(baixo.tamanho > cima.tamanho ? baixo.topo() : (baixo.topo() + cima.topo()) / 2)
  }
  return resposta
}
`,
    py: `import heapq

def medianas(tempos):
    # A metade de baixo num heap de máximo (valores negados), a de cima num de mínimo;
    # a de baixo tem um a mais, no máximo.
    baixo, cima = [], []
    resposta = []
    for tempo in tempos:
        if not baixo or tempo <= -baixo[0]:
            heapq.heappush(baixo, -tempo)
        else:
            heapq.heappush(cima, tempo)
        if len(baixo) > len(cima) + 1:
            heapq.heappush(cima, -heapq.heappop(baixo))
        elif len(cima) > len(baixo):
            heapq.heappush(baixo, -heapq.heappop(cima))
        resposta.append(-baixo[0] if len(baixo) > len(cima) else (cima[0] - baixo[0]) / 2)
    return resposta
`,
  },
}
