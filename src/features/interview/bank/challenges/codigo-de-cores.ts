import type { BankChallenge } from '@/features/interview/bank/format'

export const codigoDeCores: BankChallenge = {
  id: 'd-codigo-de-cores',
  origem: 'iztu',
  difficulty: 'easy',
  title: 'Esteira de azulejos',
  statement: `Uma fábrica de azulejos registra a cor de cada peça que passa na esteira com uma letra. Para economizar espaço, cada trecho de peças **seguidas da mesma cor** vira a letra seguida de quantas são; uma peça sozinha fica só com a letra.

Escreva \`compactar(cores)\`, que devolve o registro compactado: \`"AAABCC"\` vira \`"A3BC2"\`. Maiúsculas e minúsculas são cores diferentes. O texto vazio continua vazio.`,
  entry: 'compactar',
  params: ['cores'],
  examples: 2,
  cases: [
    { args: ['AAABCC'], expected: 'A3BC2' },
    { args: ['ABAB'], expected: 'ABAB' },
    { args: [''], expected: '' },
    { args: ['Z'], expected: 'Z' },
    { args: ['BBBBBBBBBBBB'], expected: 'B12' },
    { args: ['aaA'], expected: 'a2A' },
    { args: ['XYYYX'], expected: 'XY3X' },
    { args: ['R'.repeat(1000) + 'G'], expected: 'R1000G' },
  ],
  starter: {
    js: `function compactar(cores) {
  // Seu código aqui
  return ""
}
`,
    ts: `function compactar(cores: string): string {
  // Seu código aqui
  return ""
}
`,
    py: `def compactar(cores):
    # Seu código aqui
    return ""
`,
  },
  solution: {
    js: `function compactar(cores) {
  const partes = []
  let inicio = 0
  while (inicio < cores.length) {
    let fim = inicio
    while (fim < cores.length && cores[fim] === cores[inicio]) fim++
    const total = fim - inicio
    partes.push(total > 1 ? cores[inicio] + total : cores[inicio])
    inicio = fim
  }
  return partes.join("")
}
`,
    ts: `function compactar(cores: string): string {
  const partes: string[] = []
  let inicio = 0
  while (inicio < cores.length) {
    let fim = inicio
    while (fim < cores.length && cores[fim] === cores[inicio]) fim++
    const total = fim - inicio
    partes.push(total > 1 ? cores[inicio] + String(total) : cores[inicio])
    inicio = fim
  }
  return partes.join("")
}
`,
    py: `from itertools import groupby

def compactar(cores):
    partes = []
    for cor, grupo in groupby(cores):
        total = len(list(grupo))
        partes.append(cor + str(total) if total > 1 else cor)
    return "".join(partes)
`,
  },
}
