import type { BankChallenge } from '@/features/interview/bank/format'

export const ruasCriticas: BankChallenge = {
  id: 'd-ruas-criticas',
  origem: 'iztu',
  difficulty: 'hard',
  title: 'Ruas sem desvio',
  statement: `A prefeitura quer saber quais ruas, se interditadas para obra, deixariam alguma parte do bairro **sem caminho** até outra. As esquinas são numeradas de 0 a \`esquinas - 1\`, e cada rua \`[a, b]\` liga duas esquinas nos dois sentidos; pode haver duas ruas diferentes entre as mesmas esquinas.

Escreva \`ruasCriticas(esquinas, ruas)\`, que devolve essas ruas, cada uma como \`[menor, maior]\`, em ordem crescente (pela primeira esquina e depois pela segunda). Se nenhuma rua é crítica, a lista é vazia. O bairro pode ter milhares de esquinas, e pode já vir desconectado.`,
  entry: 'ruasCriticas',
  params: ['esquinas', 'ruas'],
  examples: 2,
  cases: [
    {
      args: [
        5,
        [
          [0, 1],
          [1, 2],
          [2, 0],
          [1, 3],
          [3, 4],
        ],
      ],
      expected: [
        [1, 3],
        [3, 4],
      ],
    },
    {
      args: [
        4,
        [
          [0, 1],
          [1, 2],
          [2, 3],
          [3, 0],
        ],
      ],
      expected: [],
    },
    { args: [2, [[0, 1]]], expected: [[0, 1]] },
    { args: [1, []], expected: [] },
    { args: [3, []], expected: [] },
    {
      args: [
        2,
        [
          [0, 1],
          [1, 0],
        ],
      ],
      expected: [],
    },
    {
      args: [
        6,
        [
          [0, 1],
          [1, 2],
          [2, 0],
          [3, 4],
          [4, 5],
          [5, 3],
          [2, 3],
        ],
      ],
      expected: [[2, 3]],
    },
    {
      args: [
        4,
        [
          [3, 2],
          [2, 1],
          [1, 0],
        ],
      ],
      expected: [
        [0, 1],
        [1, 2],
        [2, 3],
      ],
    },
    {
      args: [
        7,
        [
          [0, 1],
          [2, 3],
          [3, 4],
          [4, 2],
          [5, 5],
          [5, 6],
        ],
      ],
      expected: [
        [0, 1],
        [5, 6],
      ],
    },
    {
      args: [3000, Array.from({ length: 2999 }, (_, i) => [i, i + 1])],
      expected: Array.from({ length: 2999 }, (_, i) => [i, i + 1]),
    },
    {
      args: [3000, Array.from({ length: 3000 }, (_, i) => [i, (i + 1) % 3000])],
      expected: [],
    },
  ],
  starter: {
    js: `function ruasCriticas(esquinas, ruas) {
  // Seu código aqui
  return []
}
`,
    ts: `function ruasCriticas(esquinas: number, ruas: [number, number][]): [number, number][] {
  // Seu código aqui
  return []
}
`,
    py: `def ruasCriticas(esquinas, ruas):
    # Seu código aqui
    return []
`,
  },
  solution: {
    js: `function ruasCriticas(esquinas, ruas) {
  const vizinhos = Array.from({ length: esquinas }, () => [])
  ruas.forEach(([a, b], rua) => {
    vizinhos[a].push([b, rua])
    vizinhos[b].push([a, rua])
  })
  // Busca em profundidade (com pilha própria): ordem[v] é quando v foi visitada; baixo[v], a
  // visita mais antiga que v alcança sem usar a rua por onde chegou. Se nada abaixo de v
  // alcança acima dela, a rua de chegada é crítica.
  const ordem = new Array(esquinas).fill(-1)
  const baixo = new Array(esquinas).fill(0)
  let relogio = 0
  const criticas = []
  for (let raiz = 0; raiz < esquinas; raiz++) {
    if (ordem[raiz] !== -1) continue
    ordem[raiz] = baixo[raiz] = relogio++
    const pilha = [[raiz, -1, 0]]
    while (pilha.length > 0) {
      const topo = pilha[pilha.length - 1]
      const [v, chegada, proximo] = topo
      if (proximo < vizinhos[v].length) {
        topo[2]++
        const [w, rua] = vizinhos[v][proximo]
        if (rua === chegada) continue
        if (ordem[w] === -1) {
          ordem[w] = baixo[w] = relogio++
          pilha.push([w, rua, 0])
        } else {
          baixo[v] = Math.min(baixo[v], ordem[w])
        }
      } else {
        pilha.pop()
        if (pilha.length > 0) {
          const u = pilha[pilha.length - 1][0]
          baixo[u] = Math.min(baixo[u], baixo[v])
          if (baixo[v] > ordem[u]) criticas.push([Math.min(u, v), Math.max(u, v)])
        }
      }
    }
  }
  return criticas.sort((p, q) => p[0] - q[0] || p[1] - q[1])
}
`,
    ts: `function ruasCriticas(esquinas: number, ruas: [number, number][]): [number, number][] {
  const vizinhos: [number, number][][] = Array.from({ length: esquinas }, () => [])
  ruas.forEach(([a, b], rua) => {
    vizinhos[a].push([b, rua])
    vizinhos[b].push([a, rua])
  })
  // Busca em profundidade (com pilha própria): ordem[v] é quando v foi visitada; baixo[v], a
  // visita mais antiga que v alcança sem usar a rua por onde chegou. Se nada abaixo de v
  // alcança acima dela, a rua de chegada é crítica.
  const ordem: number[] = new Array<number>(esquinas).fill(-1)
  const baixo: number[] = new Array<number>(esquinas).fill(0)
  let relogio = 0
  const criticas: [number, number][] = []
  for (let raiz = 0; raiz < esquinas; raiz++) {
    if (ordem[raiz] !== -1) continue
    ordem[raiz] = baixo[raiz] = relogio++
    const pilha: [number, number, number][] = [[raiz, -1, 0]]
    while (pilha.length > 0) {
      const topo = pilha[pilha.length - 1]
      const [v, chegada, proximo] = topo
      if (proximo < vizinhos[v].length) {
        topo[2]++
        const [w, rua] = vizinhos[v][proximo]
        if (rua === chegada) continue
        if (ordem[w] === -1) {
          ordem[w] = baixo[w] = relogio++
          pilha.push([w, rua, 0])
        } else {
          baixo[v] = Math.min(baixo[v], ordem[w])
        }
      } else {
        pilha.pop()
        if (pilha.length > 0) {
          const u = pilha[pilha.length - 1][0]
          baixo[u] = Math.min(baixo[u], baixo[v])
          if (baixo[v] > ordem[u]) criticas.push([Math.min(u, v), Math.max(u, v)])
        }
      }
    }
  }
  return criticas.sort((p, q) => p[0] - q[0] || p[1] - q[1])
}
`,
    py: `def ruasCriticas(esquinas, ruas):
    vizinhos = [[] for _ in range(esquinas)]
    for rua, (a, b) in enumerate(ruas):
        vizinhos[a].append((b, rua))
        vizinhos[b].append((a, rua))
    # Busca em profundidade (com pilha própria): ordem[v] é quando v foi visitada; baixo[v], a
    # visita mais antiga que v alcança sem usar a rua por onde chegou. Se nada abaixo de v
    # alcança acima dela, a rua de chegada é crítica.
    ordem = [-1] * esquinas
    baixo = [0] * esquinas
    relogio = 0
    criticas = []
    for raiz in range(esquinas):
        if ordem[raiz] != -1:
            continue
        ordem[raiz] = baixo[raiz] = relogio
        relogio += 1
        pilha = [[raiz, -1, 0]]
        while pilha:
            topo = pilha[-1]
            v, chegada, proximo = topo
            if proximo < len(vizinhos[v]):
                topo[2] += 1
                w, rua = vizinhos[v][proximo]
                if rua == chegada:
                    continue
                if ordem[w] == -1:
                    ordem[w] = baixo[w] = relogio
                    relogio += 1
                    pilha.append([w, rua, 0])
                else:
                    baixo[v] = min(baixo[v], ordem[w])
            else:
                pilha.pop()
                if pilha:
                    u = pilha[-1][0]
                    baixo[u] = min(baixo[u], baixo[v])
                    if baixo[v] > ordem[u]:
                        criticas.append([min(u, v), max(u, v)])
    return sorted(criticas)
`,
  },
}
