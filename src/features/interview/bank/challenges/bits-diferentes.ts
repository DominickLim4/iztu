import type { BankChallenge } from '@/features/interview/bank/format'

export const bitsDiferentes: BankChallenge = {
  id: 'd-bits-diferentes',
  origem: 'iztu',
  difficulty: 'medium',
  title: 'Crachás quase iguais',
  statement: `Os crachás da empresa têm um código de 20 bits (um inteiro de 0 a 1 048 575). Para medir o quanto os códigos se parecem, a segurança soma, **para cada par de crachás**, quantos bits são diferentes entre os dois códigos: 1 (\`01\`) e 2 (\`10\`) diferem em 2 bits.

Escreva \`totalDeDiferencas(codigos)\`, que devolve essa soma sobre todos os pares. Podem ser dezenas de milhares de crachás: comparar todos os pares, um a um, é lento demais.`,
  entry: 'totalDeDiferencas',
  params: ['codigos'],
  examples: 2,
  cases: [
    { args: [[1, 2, 3]], expected: 4 },
    { args: [[0, 1, 2, 4]], expected: 9 },
    { args: [[]], expected: 0 },
    { args: [[7]], expected: 0 },
    { args: [[5, 5]], expected: 0 },
    { args: [[0, 1023]], expected: 10 },
    { args: [[0, 1048575]], expected: 20 },
    { args: [Array.from({ length: 20000 }, (_, i) => i % 2)], expected: 100000000 },
    { args: [Array.from({ length: 1024 }, (_, i) => i)], expected: 2621440 },
  ],
  starter: {
    js: `function totalDeDiferencas(codigos) {
  // Seu código aqui
  return 0
}
`,
    ts: `function totalDeDiferencas(codigos: number[]): number {
  // Seu código aqui
  return 0
}
`,
    py: `def totalDeDiferencas(codigos):
    # Seu código aqui
    return 0
`,
  },
  solution: {
    js: `function totalDeDiferencas(codigos) {
  // Em cada bit, um par difere quando um código tem 1 e o outro 0: uns × zeros pares.
  let total = 0
  for (let bit = 0; bit < 20; bit++) {
    let uns = 0
    for (const codigo of codigos) uns += (codigo >> bit) & 1
    total += uns * (codigos.length - uns)
  }
  return total
}
`,
    ts: `function totalDeDiferencas(codigos: number[]): number {
  // Em cada bit, um par difere quando um código tem 1 e o outro 0: uns × zeros pares.
  let total = 0
  for (let bit = 0; bit < 20; bit++) {
    let uns = 0
    for (const codigo of codigos) uns += (codigo >> bit) & 1
    total += uns * (codigos.length - uns)
  }
  return total
}
`,
    py: `def totalDeDiferencas(codigos):
    # Em cada bit, um par difere quando um código tem 1 e o outro 0: uns × zeros pares.
    total = 0
    for bit in range(20):
        uns = sum((codigo >> bit) & 1 for codigo in codigos)
        total += uns * (len(codigos) - uns)
    return total
`,
  },
}
