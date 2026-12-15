import type { BankChallenge } from '@/features/interview/bank/format'

export const manchasDeMata: BankChallenge = {
  id: 'd-manchas-de-mata',
  origem: 'iztu',
  difficulty: 'medium',
  title: 'Manchas de mata no mapa',
  statement: `Uma foto de satélite da fazenda virou um mapa em grade, uma lista de linhas de texto do mesmo tamanho: \`M\` é mata e \`.\` é pasto. Quadrados de mata vizinhos para cima, para baixo, para a esquerda ou para a direita formam a mesma **mancha** (na diagonal, não).

Escreva \`tamanhosDasManchas(mapa)\`, que devolve o tamanho de cada mancha, em quadrados, do maior para o menor. Sem mata, a lista é vazia. O mapa pode ter 100 × 100 quadrados, e uma mancha pode ocupar quase tudo.`,
  entry: 'tamanhosDasManchas',
  params: ['mapa'],
  examples: 2,
  cases: [
    { args: [['MM..', 'M..M', '...M']], expected: [3, 2] },
    { args: [['M.M', '.M.', 'M.M']], expected: [1, 1, 1, 1, 1] },
    { args: [[]], expected: [] },
    { args: [['....']], expected: [] },
    { args: [['M']], expected: [1] },
    { args: [['MMM', 'M.M', 'MMM']], expected: [8] },
    { args: [['M..', '...', '..M', 'MMM']], expected: [4, 1] },
    { args: [Array.from({ length: 100 }, () => 'M'.repeat(100))], expected: [10000] },
    {
      args: [
        Array.from({ length: 100 }, (_, l) => (l % 2 === 0 ? 'M'.repeat(100) : '.'.repeat(100))),
      ],
      expected: Array.from({ length: 50 }, () => 100),
    },
  ],
  starter: {
    js: `function tamanhosDasManchas(mapa) {
  // Seu código aqui
  return []
}
`,
    ts: `function tamanhosDasManchas(mapa: string[]): number[] {
  // Seu código aqui
  return []
}
`,
    py: `def tamanhosDasManchas(mapa):
    # Seu código aqui
    return []
`,
  },
  solution: {
    js: `function tamanhosDasManchas(mapa) {
  const visto = mapa.map((linha) => new Array(linha.length).fill(false))
  const tamanhos = []
  for (let l = 0; l < mapa.length; l++) {
    for (let c = 0; c < mapa[l].length; c++) {
      if (mapa[l][c] !== "M" || visto[l][c]) continue
      // Busca em profundidade com uma pilha própria: uma mancha enorme não estoura a recursão.
      visto[l][c] = true
      const pilha = [[l, c]]
      let tamanho = 0
      while (pilha.length > 0) {
        const [pl, pc] = pilha.pop()
        tamanho++
        for (const [nl, nc] of [[pl + 1, pc], [pl - 1, pc], [pl, pc + 1], [pl, pc - 1]]) {
          if (nl < 0 || nc < 0 || nl >= mapa.length || nc >= mapa[nl].length) continue
          if (mapa[nl][nc] !== "M" || visto[nl][nc]) continue
          visto[nl][nc] = true
          pilha.push([nl, nc])
        }
      }
      tamanhos.push(tamanho)
    }
  }
  return tamanhos.sort((a, b) => b - a)
}
`,
    ts: `function tamanhosDasManchas(mapa: string[]): number[] {
  const visto: boolean[][] = mapa.map((linha) => new Array<boolean>(linha.length).fill(false))
  const tamanhos: number[] = []
  for (let l = 0; l < mapa.length; l++) {
    for (let c = 0; c < mapa[l].length; c++) {
      if (mapa[l][c] !== "M" || visto[l][c]) continue
      // Busca em profundidade com uma pilha própria: uma mancha enorme não estoura a recursão.
      visto[l][c] = true
      const pilha: [number, number][] = [[l, c]]
      let tamanho = 0
      while (pilha.length > 0) {
        const [pl, pc] = pilha.pop() as [number, number]
        tamanho++
        const vizinhos: [number, number][] = [[pl + 1, pc], [pl - 1, pc], [pl, pc + 1], [pl, pc - 1]]
        for (const [nl, nc] of vizinhos) {
          if (nl < 0 || nc < 0 || nl >= mapa.length || nc >= mapa[nl].length) continue
          if (mapa[nl][nc] !== "M" || visto[nl][nc]) continue
          visto[nl][nc] = true
          pilha.push([nl, nc])
        }
      }
      tamanhos.push(tamanho)
    }
  }
  return tamanhos.sort((a, b) => b - a)
}
`,
    py: `def tamanhosDasManchas(mapa):
    visto = set()
    tamanhos = []
    for l, linha in enumerate(mapa):
        for c, quadrado in enumerate(linha):
            if quadrado != "M" or (l, c) in visto:
                continue
            # Busca em profundidade com uma pilha própria: uma mancha enorme não estoura a recursão.
            visto.add((l, c))
            pilha = [(l, c)]
            tamanho = 0
            while pilha:
                pl, pc = pilha.pop()
                tamanho += 1
                for nl, nc in ((pl + 1, pc), (pl - 1, pc), (pl, pc + 1), (pl, pc - 1)):
                    if 0 <= nl < len(mapa) and 0 <= nc < len(mapa[nl]) and mapa[nl][nc] == "M" and (nl, nc) not in visto:
                        visto.add((nl, nc))
                        pilha.append((nl, nc))
            tamanhos.append(tamanho)
    return sorted(tamanhos, reverse=True)
`,
  },
}
