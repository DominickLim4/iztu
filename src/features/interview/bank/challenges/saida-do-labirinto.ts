import type { BankChallenge } from '@/features/interview/bank/format'

export const saidaDoLabirinto: BankChallenge = {
  id: 'd-saida-do-labirinto',
  origem: 'iztu',
  difficulty: 'hard',
  title: 'Saída do labirinto',
  statement: `Um robô anda num mapa em grade, dado como uma lista de linhas de texto, todas do mesmo tamanho: \`.\` é chão livre e \`#\` é parede. Ele começa no canto de cima à esquerda e quer chegar ao canto de baixo à direita, um quadrado por passo, para cima, para baixo, para a esquerda ou para a direita.

Escreva \`menorCaminho(mapa)\`, que devolve o menor número de passos até a saída, ou \`-1\` quando não há caminho (também quando o começo ou a saída é parede). Num mapa de um quadrado só, e livre, a resposta é 0.`,
  entry: 'menorCaminho',
  params: ['mapa'],
  examples: 2,
  cases: [
    { args: [['...', '##.', '...']], expected: 4 },
    { args: [['.#', '#.']], expected: -1 },
    { args: [['.']], expected: 0 },
    { args: [['#']], expected: -1 },
    { args: [['..', '..']], expected: 2 },
    { args: [['..#.', '#...', '..#.', '#...']], expected: 6 },
    { args: [['.#...', '.#.#.', '...#.']], expected: 10 },
    { args: [['.....', '.###.', '.#...', '.#.##', '...#.']], expected: -1 },
    { args: [['....', '...#']], expected: -1 },
  ],
  starter: {
    js: `function menorCaminho(mapa) {
  // Seu código aqui
  return -1
}
`,
    ts: `function menorCaminho(mapa: string[]): number {
  // Seu código aqui
  return -1
}
`,
    py: `def menorCaminho(mapa):
    # Seu código aqui
    return -1
`,
  },
  solution: {
    js: `function menorCaminho(mapa) {
  const linhas = mapa.length
  const colunas = mapa[0].length
  if (mapa[0][0] === '#' || mapa[linhas - 1][colunas - 1] === '#') return -1
  const passos = mapa.map((linha) => new Array(linha.length).fill(-1))
  passos[0][0] = 0
  const fila = [[0, 0]]
  for (let frente = 0; frente < fila.length; frente++) {
    const [l, c] = fila[frente]
    if (l === linhas - 1 && c === colunas - 1) return passos[l][c]
    for (const [dl, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nl = l + dl
      const nc = c + dc
      if (nl < 0 || nc < 0 || nl >= linhas || nc >= colunas) continue
      if (mapa[nl][nc] === '#' || passos[nl][nc] !== -1) continue
      passos[nl][nc] = passos[l][c] + 1
      fila.push([nl, nc])
    }
  }
  return -1
}
`,
    ts: `function menorCaminho(mapa: string[]): number {
  const linhas = mapa.length
  const colunas = mapa[0].length
  if (mapa[0][0] === '#' || mapa[linhas - 1][colunas - 1] === '#') return -1
  const passos: number[][] = mapa.map((linha) => new Array<number>(linha.length).fill(-1))
  passos[0][0] = 0
  const fila: [number, number][] = [[0, 0]]
  for (let frente = 0; frente < fila.length; frente++) {
    const [l, c] = fila[frente]
    if (l === linhas - 1 && c === colunas - 1) return passos[l][c]
    for (const [dl, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nl = l + dl
      const nc = c + dc
      if (nl < 0 || nc < 0 || nl >= linhas || nc >= colunas) continue
      if (mapa[nl][nc] === '#' || passos[nl][nc] !== -1) continue
      passos[nl][nc] = passos[l][c] + 1
      fila.push([nl, nc])
    }
  }
  return -1
}
`,
    py: `from collections import deque

def menorCaminho(mapa):
    linhas, colunas = len(mapa), len(mapa[0])
    if mapa[0][0] == "#" or mapa[linhas - 1][colunas - 1] == "#":
        return -1
    passos = {(0, 0): 0}
    fila = deque([(0, 0)])
    while fila:
        l, c = fila.popleft()
        if (l, c) == (linhas - 1, colunas - 1):
            return passos[(l, c)]
        for dl, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nl, nc = l + dl, c + dc
            if 0 <= nl < linhas and 0 <= nc < colunas and mapa[nl][nc] != "#" and (nl, nc) not in passos:
                passos[(nl, nc)] = passos[(l, c)] + 1
                fila.append((nl, nc))
    return -1
`,
  },
}
