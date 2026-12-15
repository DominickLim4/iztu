import type { BankChallenge } from '@/features/interview/bank/format'

const estacao = (numero: number) => `e${String(numero)}`
const linhaReta = Array.from({ length: 4999 }, (_, i) => [estacao(i), estacao(i + 1)])

export const baldeacaoNoMetro: BankChallenge = {
  id: 'd-baldeacao-no-metro',
  origem: 'iztu',
  difficulty: 'medium',
  title: 'Menor percurso no metrô',
  statement: `O mapa do metrô é uma lista de \`trilhos\`: cada par \`[a, b]\` diz que dá para ir da estação \`a\` à \`b\`, e de volta, sem parar em outra. Escreva \`menorPercurso(trilhos, origem, destino)\`, que devolve o **menor número de trechos** (trilhos percorridos) de \`origem\` até \`destino\`.

Se origem e destino são a mesma estação, a resposta é 0. Se não há caminho, ou se alguma das duas nem aparece no mapa, devolva \`-1\`.`,
  entry: 'menorPercurso',
  params: ['trilhos', 'origem', 'destino'],
  examples: 2,
  cases: [
    {
      args: [
        [
          ['se', 'republica'],
          ['republica', 'luz'],
          ['se', 'liberdade'],
          ['luz', 'tiradentes'],
        ],
        'liberdade',
        'luz',
      ],
      expected: 3,
    },
    { args: [[['a', 'b']], 'a', 'c'], expected: -1 },
    { args: [[], 'x', 'x'], expected: 0 },
    {
      args: [
        [
          ['a', 'b'],
          ['b', 'c'],
          ['a', 'c'],
        ],
        'a',
        'c',
      ],
      expected: 1,
    },
    {
      args: [
        [
          ['a', 'b'],
          ['c', 'd'],
        ],
        'a',
        'd',
      ],
      expected: -1,
    },
    {
      args: [
        [
          ['a', 'b'],
          ['b', 'c'],
          ['c', 'd'],
          ['d', 'a'],
        ],
        'a',
        'c',
      ],
      expected: 2,
    },
    { args: [[['sul', 'norte']], 'norte', 'sul'], expected: 1 },
    { args: [linhaReta, 'e0', 'e4999'], expected: 4999 },
    { args: [[...linhaReta, ['e2500', 'e0']], 'e0', 'e4999'], expected: 2500 },
  ],
  starter: {
    js: `function menorPercurso(trilhos, origem, destino) {
  // Seu código aqui
  return -1
}
`,
    ts: `function menorPercurso(trilhos: [string, string][], origem: string, destino: string): number {
  // Seu código aqui
  return -1
}
`,
    py: `def menorPercurso(trilhos, origem, destino):
    # Seu código aqui
    return -1
`,
  },
  solution: {
    js: `function menorPercurso(trilhos, origem, destino) {
  if (origem === destino) return 0
  const vizinhos = new Map()
  for (const [a, b] of trilhos) {
    if (!vizinhos.has(a)) vizinhos.set(a, [])
    if (!vizinhos.has(b)) vizinhos.set(b, [])
    vizinhos.get(a).push(b)
    vizinhos.get(b).push(a)
  }
  // Busca em largura: a primeira vez que chega a uma estação é pelo menor número de trechos.
  const trechos = new Map([[origem, 0]])
  const fila = [origem]
  for (let frente = 0; frente < fila.length; frente++) {
    const atual = fila[frente]
    for (const proxima of vizinhos.get(atual) ?? []) {
      if (trechos.has(proxima)) continue
      trechos.set(proxima, trechos.get(atual) + 1)
      if (proxima === destino) return trechos.get(proxima)
      fila.push(proxima)
    }
  }
  return -1
}
`,
    ts: `function menorPercurso(trilhos: [string, string][], origem: string, destino: string): number {
  if (origem === destino) return 0
  const vizinhos = new Map<string, string[]>()
  for (const [a, b] of trilhos) {
    vizinhos.set(a, [...(vizinhos.get(a) ?? []), b])
    vizinhos.set(b, [...(vizinhos.get(b) ?? []), a])
  }
  // Busca em largura: a primeira vez que chega a uma estação é pelo menor número de trechos.
  const trechos = new Map<string, number>([[origem, 0]])
  const fila: string[] = [origem]
  for (let frente = 0; frente < fila.length; frente++) {
    const atual = fila[frente]
    const ate = trechos.get(atual) ?? 0
    for (const proxima of vizinhos.get(atual) ?? []) {
      if (trechos.has(proxima)) continue
      trechos.set(proxima, ate + 1)
      if (proxima === destino) return ate + 1
      fila.push(proxima)
    }
  }
  return -1
}
`,
    py: `from collections import defaultdict, deque

def menorPercurso(trilhos, origem, destino):
    if origem == destino:
        return 0
    vizinhos = defaultdict(list)
    for a, b in trilhos:
        vizinhos[a].append(b)
        vizinhos[b].append(a)
    # Busca em largura: a primeira vez que chega a uma estação é pelo menor número de trechos.
    trechos = {origem: 0}
    fila = deque([origem])
    while fila:
        atual = fila.popleft()
        for proxima in vizinhos[atual]:
            if proxima not in trechos:
                trechos[proxima] = trechos[atual] + 1
                if proxima == destino:
                    return trechos[proxima]
                fila.append(proxima)
    return -1
`,
  },
}
