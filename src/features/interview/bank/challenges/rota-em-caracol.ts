import type { BankChallenge } from '@/features/interview/bank/format'

export const rotaEmCaracol: BankChallenge = {
  id: 'd-rota-em-caracol',
  origem: 'iztu',
  difficulty: 'medium',
  title: 'Garçom em caracol',
  statement: `O salão de festas tem as mesas em grade: \`salao\` é uma lista de linhas, todas do mesmo tamanho, com o número de cada mesa. O garçom começa na mesa de cima à esquerda e anda em **caracol, no sentido horário**: a primeira linha para a direita, desce pela última coluna, volta pela última linha para a esquerda, sobe pela primeira coluna e repete por dentro até passar por todas.

Escreva \`rotaEmCaracol(salao)\`, que devolve os números das mesas na ordem em que ele passa. Um salão vazio devolve a lista vazia.`,
  entry: 'rotaEmCaracol',
  params: ['salao'],
  examples: 2,
  cases: [
    {
      args: [
        [
          [1, 2, 3],
          [4, 5, 6],
          [7, 8, 9],
        ],
      ],
      expected: [1, 2, 3, 6, 9, 8, 7, 4, 5],
    },
    {
      args: [
        [
          [1, 2, 3, 4],
          [5, 6, 7, 8],
        ],
      ],
      expected: [1, 2, 3, 4, 8, 7, 6, 5],
    },
    { args: [[]], expected: [] },
    { args: [[[7]]], expected: [7] },
    { args: [[[1], [2], [3]]], expected: [1, 2, 3] },
    { args: [[[1, 2, 3]]], expected: [1, 2, 3] },
    {
      args: [
        [
          [1, 2],
          [3, 4],
          [5, 6],
        ],
      ],
      expected: [1, 2, 4, 6, 5, 3],
    },
    {
      args: [
        [
          [1, 2, 3, 4],
          [5, 6, 7, 8],
          [9, 10, 11, 12],
        ],
      ],
      expected: [1, 2, 3, 4, 8, 12, 11, 10, 9, 5, 6, 7],
    },
    {
      args: [
        [
          [1, 2, 3],
          [4, 5, 6],
          [7, 8, 9],
          [10, 11, 12],
        ],
      ],
      expected: [1, 2, 3, 6, 9, 12, 11, 10, 7, 4, 5, 8],
    },
    {
      args: [Array.from({ length: 1000 }, (_, i) => [i])],
      expected: Array.from({ length: 1000 }, (_, i) => i),
    },
  ],
  starter: {
    js: `function rotaEmCaracol(salao) {
  // Seu código aqui
  return []
}
`,
    ts: `function rotaEmCaracol(salao: number[][]): number[] {
  // Seu código aqui
  return []
}
`,
    py: `def rotaEmCaracol(salao):
    # Seu código aqui
    return []
`,
  },
  solution: {
    js: `function rotaEmCaracol(salao) {
  const rota = []
  if (salao.length === 0) return rota
  let cima = 0
  let baixo = salao.length - 1
  let esquerda = 0
  let direita = salao[0].length - 1
  while (cima <= baixo && esquerda <= direita) {
    for (let c = esquerda; c <= direita; c++) rota.push(salao[cima][c])
    for (let l = cima + 1; l <= baixo; l++) rota.push(salao[l][direita])
    if (cima < baixo) for (let c = direita - 1; c >= esquerda; c--) rota.push(salao[baixo][c])
    if (esquerda < direita) for (let l = baixo - 1; l > cima; l--) rota.push(salao[l][esquerda])
    cima++
    baixo--
    esquerda++
    direita--
  }
  return rota
}
`,
    ts: `function rotaEmCaracol(salao: number[][]): number[] {
  const rota: number[] = []
  if (salao.length === 0) return rota
  let cima = 0
  let baixo = salao.length - 1
  let esquerda = 0
  let direita = salao[0].length - 1
  while (cima <= baixo && esquerda <= direita) {
    for (let c = esquerda; c <= direita; c++) rota.push(salao[cima][c])
    for (let l = cima + 1; l <= baixo; l++) rota.push(salao[l][direita])
    if (cima < baixo) for (let c = direita - 1; c >= esquerda; c--) rota.push(salao[baixo][c])
    if (esquerda < direita) for (let l = baixo - 1; l > cima; l--) rota.push(salao[l][esquerda])
    cima++
    baixo--
    esquerda++
    direita--
  }
  return rota
}
`,
    py: `def rotaEmCaracol(salao):
    rota = []
    if not salao:
        return rota
    cima, baixo, esquerda, direita = 0, len(salao) - 1, 0, len(salao[0]) - 1
    while cima <= baixo and esquerda <= direita:
        rota.extend(salao[cima][c] for c in range(esquerda, direita + 1))
        rota.extend(salao[l][direita] for l in range(cima + 1, baixo + 1))
        if cima < baixo:
            rota.extend(salao[baixo][c] for c in range(direita - 1, esquerda - 1, -1))
        if esquerda < direita:
            rota.extend(salao[l][esquerda] for l in range(baixo - 1, cima, -1))
        cima, baixo, esquerda, direita = cima + 1, baixo - 1, esquerda + 1, direita - 1
    return rota
`,
  },
}
