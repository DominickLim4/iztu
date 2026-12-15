import type { BankChallenge } from '@/features/interview/bank/format'

export const maximaDaSemana: BankChallenge = {
  id: 'd-maxima-da-semana',
  origem: 'iztu',
  difficulty: 'hard',
  title: 'Máxima de cada janela de dias',
  statement: `O site do tempo mostra, para cada período de \`k\` dias seguidos, a **temperatura máxima** do período. Escreva \`maximasDaJanela(temperaturas, k)\`, que devolve a máxima de cada janela de \`k\` dias, da janela que começa no dia 0 até a que termina no último dia.

\`k\` vai de 1 até o número de dias, e há pelo menos um dia. As temperaturas são inteiros e podem ser negativas. Podem ser dezenas de milhares de dias com janelas de milhares: olhar a janela inteira a cada passo é lento demais.`,
  entry: 'maximasDaJanela',
  params: ['temperaturas', 'k'],
  examples: 2,
  cases: [
    { args: [[21, 25, 19, 23, 30, 18, 17], 3], expected: [25, 25, 30, 30, 30] },
    { args: [[-2, -5, -1, -8], 2], expected: [-2, -1, -1] },
    { args: [[10], 1], expected: [10] },
    { args: [[5, 4, 3], 3], expected: [5] },
    { args: [[1, 2, 3, 4], 1], expected: [1, 2, 3, 4] },
    { args: [[7, 7, 7, 7], 2], expected: [7, 7, 7] },
    { args: [[3, 1, 4, 1, 5, 9, 2, 6], 4], expected: [4, 5, 9, 9, 9] },
    { args: [[12, 8, 8, 8, 3, 15], 3], expected: [12, 8, 8, 15] },
    {
      args: [Array.from({ length: 20000 }, (_, i) => 20000 - i), 5000],
      expected: Array.from({ length: 15001 }, (_, s) => 20000 - s),
    },
    {
      args: [Array.from({ length: 20000 }, (_, i) => i), 5000],
      expected: Array.from({ length: 15001 }, (_, s) => s + 4999),
    },
  ],
  starter: {
    js: `function maximasDaJanela(temperaturas, k) {
  // Seu código aqui
  return []
}
`,
    ts: `function maximasDaJanela(temperaturas: number[], k: number): number[] {
  // Seu código aqui
  return []
}
`,
    py: `def maximasDaJanela(temperaturas, k):
    # Seu código aqui
    return []
`,
  },
  solution: {
    js: `function maximasDaJanela(temperaturas, k) {
  // Fila de índices com temperaturas decrescentes: a frente é a máxima da janela. Quem chega
  // tira do fim os menores ou iguais (nunca mais serão a máxima); a frente sai quando fica velha.
  const fila = new Array(temperaturas.length)
  let frente = 0
  let fim = 0
  const maximas = []
  for (let dia = 0; dia < temperaturas.length; dia++) {
    while (fim > frente && temperaturas[fila[fim - 1]] <= temperaturas[dia]) fim--
    fila[fim++] = dia
    if (fila[frente] <= dia - k) frente++
    if (dia >= k - 1) maximas.push(temperaturas[fila[frente]])
  }
  return maximas
}
`,
    ts: `function maximasDaJanela(temperaturas: number[], k: number): number[] {
  // Fila de índices com temperaturas decrescentes: a frente é a máxima da janela. Quem chega
  // tira do fim os menores ou iguais (nunca mais serão a máxima); a frente sai quando fica velha.
  const fila: number[] = new Array<number>(temperaturas.length)
  let frente = 0
  let fim = 0
  const maximas: number[] = []
  for (let dia = 0; dia < temperaturas.length; dia++) {
    while (fim > frente && temperaturas[fila[fim - 1]] <= temperaturas[dia]) fim--
    fila[fim++] = dia
    if (fila[frente] <= dia - k) frente++
    if (dia >= k - 1) maximas.push(temperaturas[fila[frente]])
  }
  return maximas
}
`,
    py: `from collections import deque

def maximasDaJanela(temperaturas, k):
    # Fila de índices com temperaturas decrescentes: a frente é a máxima da janela. Quem chega
    # tira do fim os menores ou iguais (nunca mais serão a máxima); a frente sai quando fica velha.
    fila = deque()
    maximas = []
    for dia, temperatura in enumerate(temperaturas):
        while fila and temperaturas[fila[-1]] <= temperatura:
            fila.pop()
        fila.append(dia)
        if fila[0] <= dia - k:
            fila.popleft()
        if dia >= k - 1:
            maximas.append(temperaturas[fila[0]])
    return maximas
`,
  },
}
