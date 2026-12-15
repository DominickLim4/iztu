import type { BankChallenge } from '@/features/interview/bank/format'

export const maratonaDeSeries: BankChallenge = {
  id: 'd-maratona-de-series',
  origem: 'iztu',
  difficulty: 'medium',
  title: 'Maratona de série',
  statement: `Uma série tem episódios de durações diferentes, em minutos, na ordem em que saíram. No feriado você tem \`tempo\` minutos e quer assistir ao **maior número de episódios seguidos** possível, sem passar do tempo (pode começar de qualquer episódio).

Escreva \`maisEpisodios(duracoes, tempo)\`, que devolve esse número. As durações são inteiros positivos e \`tempo\` nunca é negativo. A série pode ter dezenas de milhares de episódios: testar todos os começos e fins é lento demais.`,
  entry: 'maisEpisodios',
  params: ['duracoes', 'tempo'],
  examples: 2,
  cases: [
    { args: [[40, 50, 30, 20, 60], 100], expected: 3 },
    { args: [[90, 120], 60], expected: 0 },
    { args: [[], 100], expected: 0 },
    { args: [[45], 45], expected: 1 },
    { args: [[10, 10, 10, 10], 25], expected: 2 },
    { args: [[60, 10, 10, 10, 60, 5], 30], expected: 3 },
    { args: [[20, 20, 20], 0], expected: 0 },
    { args: [[5, 100, 5, 5, 5, 100, 5], 15], expected: 3 },
    { args: [[1, 2, 3], 6], expected: 3 },
    { args: [Array.from({ length: 20000 }, (_, i) => (i % 10) + 1), 55], expected: 10 },
    { args: [Array.from({ length: 20000 }, (_, i) => (i % 10) + 1), 1000000], expected: 20000 },
  ],
  starter: {
    js: `function maisEpisodios(duracoes, tempo) {
  // Seu código aqui
  return 0
}
`,
    ts: `function maisEpisodios(duracoes: number[], tempo: number): number {
  // Seu código aqui
  return 0
}
`,
    py: `def maisEpisodios(duracoes, tempo):
    # Seu código aqui
    return 0
`,
  },
  solution: {
    js: `function maisEpisodios(duracoes, tempo) {
  let inicio = 0
  let soma = 0
  let melhor = 0
  for (let fim = 0; fim < duracoes.length; fim++) {
    soma += duracoes[fim]
    while (soma > tempo) soma -= duracoes[inicio++]
    melhor = Math.max(melhor, fim - inicio + 1)
  }
  return melhor
}
`,
    ts: `function maisEpisodios(duracoes: number[], tempo: number): number {
  let inicio = 0
  let soma = 0
  let melhor = 0
  for (let fim = 0; fim < duracoes.length; fim++) {
    soma += duracoes[fim]
    while (soma > tempo) soma -= duracoes[inicio++]
    melhor = Math.max(melhor, fim - inicio + 1)
  }
  return melhor
}
`,
    py: `def maisEpisodios(duracoes, tempo):
    inicio = soma = melhor = 0
    for fim, duracao in enumerate(duracoes):
        soma += duracao
        while soma > tempo:
            soma -= duracoes[inicio]
            inicio += 1
        melhor = max(melhor, fim - inicio + 1)
    return melhor
`,
  },
}
