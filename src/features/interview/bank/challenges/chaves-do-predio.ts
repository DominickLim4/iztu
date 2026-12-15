import type { BankChallenge } from '@/features/interview/bank/format'

export const chavesDoPredio: BankChallenge = {
  id: 'd-chaves-do-predio',
  origem: 'iztu',
  difficulty: 'hard',
  title: 'Chaves do prédio',
  statement: `O zelador precisa sair do subsolo do prédio, desenhado como uma grade (lista de linhas de texto do mesmo tamanho): \`S\` é onde ele está, \`E\` é a saída, \`.\` é chão, \`#\` é parede. Letras minúsculas de \`a\` a \`f\` são chaves, que ele pega ao pisar no quadrado; a maiúscula correspondente (\`A\` a \`F\`) é uma porta que só se atravessa com a sua chave. Uma chave serve para todas as portas da sua letra.

Ele anda um quadrado por passo, para cima, para baixo, para a esquerda ou para a direita. Escreva \`menorCaminhoComChaves(mapa)\`, que devolve o **menor número de passos** de \`S\` até \`E\`, ou \`-1\` se não há como sair. Às vezes vale buscar uma chave longe; às vezes, dar a volta.`,
  entry: 'menorCaminhoComChaves',
  params: ['mapa'],
  examples: 2,
  cases: [
    { args: [['Sa#', '.A.', '#.E']], expected: 4 },
    { args: [['E.A.S.a']], expected: 8 },
    { args: [['SE']], expected: 1 },
    { args: [['S#E']], expected: -1 },
    { args: [['S.A.E']], expected: -1 },
    { args: [['a.S.B.E']], expected: -1 },
    { args: [['S.a.A.b.B.E']], expected: 10 },
    { args: [['S.A.E', '.###.', '.....']], expected: 8 },
    { args: [['S.A.E', '.###.', '.##..', '.a#..']], expected: 12 },
    { args: [['bS.A.E', '#####B', 'a.....']], expected: -1 },
    { args: [['b.S.A.E', '###.###', 'a.....B']], expected: 14 },
    {
      args: [
        [
          'S' + '.'.repeat(59),
          ...Array.from({ length: 58 }, () => '.'.repeat(60)),
          '.'.repeat(59) + 'E',
        ],
      ],
      expected: 118,
    },
  ],
  starter: {
    js: `function menorCaminhoComChaves(mapa) {
  // Seu código aqui
  return -1
}
`,
    ts: `function menorCaminhoComChaves(mapa: string[]): number {
  // Seu código aqui
  return -1
}
`,
    py: `def menorCaminhoComChaves(mapa):
    # Seu código aqui
    return -1
`,
  },
  solution: {
    js: `function menorCaminhoComChaves(mapa) {
  // Busca em largura sobre (linha, coluna, chaves que tem): as chaves são bits de uma máscara.
  let inicio = null
  mapa.forEach((linha, l) => {
    const c = linha.indexOf("S")
    if (c !== -1) inicio = [l, c]
  })
  const visto = new Set([inicio[0] + "," + inicio[1] + ",0"])
  const fila = [[inicio[0], inicio[1], 0, 0]]
  for (let frente = 0; frente < fila.length; frente++) {
    const [l, c, chaves, passos] = fila[frente]
    for (const [dl, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nl = l + dl
      const nc = c + dc
      if (nl < 0 || nc < 0 || nl >= mapa.length || nc >= mapa[nl].length) continue
      const quadrado = mapa[nl][nc]
      if (quadrado === "#") continue
      if (quadrado === "E") return passos + 1
      let novas = chaves
      if (quadrado >= "a" && quadrado <= "f") novas |= 1 << (quadrado.charCodeAt(0) - 97)
      if (quadrado >= "A" && quadrado <= "F" && !(chaves & (1 << (quadrado.charCodeAt(0) - 65)))) continue
      const estado = nl + "," + nc + "," + novas
      if (visto.has(estado)) continue
      visto.add(estado)
      fila.push([nl, nc, novas, passos + 1])
    }
  }
  return -1
}
`,
    ts: `function menorCaminhoComChaves(mapa: string[]): number {
  // Busca em largura sobre (linha, coluna, chaves que tem): as chaves são bits de uma máscara.
  let inicio: [number, number] = [0, 0]
  mapa.forEach((linha, l) => {
    const c = linha.indexOf("S")
    if (c !== -1) inicio = [l, c]
  })
  const visto = new Set<string>([inicio[0] + "," + inicio[1] + ",0"])
  const fila: [number, number, number, number][] = [[inicio[0], inicio[1], 0, 0]]
  const direcoes: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]]
  for (let frente = 0; frente < fila.length; frente++) {
    const [l, c, chaves, passos] = fila[frente]
    for (const [dl, dc] of direcoes) {
      const nl = l + dl
      const nc = c + dc
      if (nl < 0 || nc < 0 || nl >= mapa.length || nc >= mapa[nl].length) continue
      const quadrado = mapa[nl][nc]
      if (quadrado === "#") continue
      if (quadrado === "E") return passos + 1
      let novas = chaves
      if (quadrado >= "a" && quadrado <= "f") novas |= 1 << (quadrado.charCodeAt(0) - 97)
      if (quadrado >= "A" && quadrado <= "F" && !(chaves & (1 << (quadrado.charCodeAt(0) - 65)))) continue
      const estado = nl + "," + nc + "," + novas
      if (visto.has(estado)) continue
      visto.add(estado)
      fila.push([nl, nc, novas, passos + 1])
    }
  }
  return -1
}
`,
    py: `from collections import deque

def menorCaminhoComChaves(mapa):
    # Busca em largura sobre (linha, coluna, chaves que tem): as chaves são bits de uma máscara.
    inicio = next((l, linha.index("S")) for l, linha in enumerate(mapa) if "S" in linha)
    visto = {(*inicio, 0)}
    fila = deque([(*inicio, 0, 0)])
    while fila:
        l, c, chaves, passos = fila.popleft()
        for nl, nc in ((l + 1, c), (l - 1, c), (l, c + 1), (l, c - 1)):
            if not (0 <= nl < len(mapa) and 0 <= nc < len(mapa[nl])):
                continue
            quadrado = mapa[nl][nc]
            if quadrado == "#":
                continue
            if quadrado == "E":
                return passos + 1
            novas = chaves
            if "a" <= quadrado <= "f":
                novas |= 1 << (ord(quadrado) - ord("a"))
            if "A" <= quadrado <= "F" and not chaves >> (ord(quadrado) - ord("A")) & 1:
                continue
            if (nl, nc, novas) not in visto:
                visto.add((nl, nc, novas))
                fila.append((nl, nc, novas, passos + 1))
    return -1
`,
  },
}
