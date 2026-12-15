import type { BankChallenge } from '@/features/interview/bank/format'

export const segundoLugar: BankChallenge = {
  id: 'd-segundo-lugar',
  origem: 'iztu',
  difficulty: 'easy',
  title: 'Pontuação do segundo lugar',
  statement: `No campeonato de truco da rua, várias duplas podem empatar com a mesma pontuação. Escreva \`segundoLugar(pontos)\`, que devolve a **segunda maior pontuação diferente** da lista: em \`[40, 75, 60, 75]\` a maior é 75 e a segunda, 60.

Quando não existem duas pontuações diferentes, devolva \`null\` (\`None\` em Python). Tente fazer numa passada só, sem ordenar.`,
  entry: 'segundoLugar',
  params: ['pontos'],
  examples: 2,
  cases: [
    { args: [[40, 75, 60, 75]], expected: 60 },
    { args: [[10, 10]], expected: null },
    { args: [[]], expected: null },
    { args: [[5]], expected: null },
    { args: [[-1, -5, -3]], expected: -3 },
    { args: [[3, 9]], expected: 3 },
    { args: [[100, 100, 99, 100]], expected: 99 },
    { args: [[2, 8, 8, 1, 7]], expected: 7 },
    { args: [Array.from({ length: 5000 }, (_, i) => (i * 37) % 1000)], expected: 998 },
  ],
  starter: {
    js: `function segundoLugar(pontos) {
  // Seu código aqui
  return null
}
`,
    ts: `function segundoLugar(pontos: number[]): number | null {
  // Seu código aqui
  return null
}
`,
    py: `def segundoLugar(pontos):
    # Seu código aqui
    return None
`,
  },
  solution: {
    js: `function segundoLugar(pontos) {
  let primeiro = null
  let segundo = null
  for (const valor of pontos) {
    if (primeiro === null || valor > primeiro) {
      segundo = primeiro
      primeiro = valor
    } else if (valor < primeiro && (segundo === null || valor > segundo)) {
      segundo = valor
    }
  }
  return segundo
}
`,
    ts: `function segundoLugar(pontos: number[]): number | null {
  let primeiro: number | null = null
  let segundo: number | null = null
  for (const valor of pontos) {
    if (primeiro === null || valor > primeiro) {
      segundo = primeiro
      primeiro = valor
    } else if (valor < primeiro && (segundo === null || valor > segundo)) {
      segundo = valor
    }
  }
  return segundo
}
`,
    py: `def segundoLugar(pontos):
    primeiro = segundo = None
    for valor in pontos:
        if primeiro is None or valor > primeiro:
            primeiro, segundo = valor, primeiro
        elif valor < primeiro and (segundo is None or valor > segundo):
            segundo = valor
    return segundo
`,
  },
}
