import type { BankChallenge } from '@/features/interview/bank/format'

export const acimaDaMedia: BankChallenge = {
  id: 'd-acima-da-media',
  origem: 'iztu',
  difficulty: 'easy',
  title: 'Acima da média da turma',
  statement: `A professora quer saber quantos alunos ficaram **acima da média** da turma na prova. Escreva \`acimaDaMedia(notas)\`, que devolve quantas notas são estritamente maiores que a média de todas as notas.

As notas são inteiros e podem ser negativas (a prova tinha pontos de penalidade). Uma turma sem notas devolve 0. A média pode não ser inteira: compare sem arredondar.`,
  entry: 'acimaDaMedia',
  params: ['notas'],
  examples: 2,
  cases: [
    { args: [[7, 5, 9, 3]], expected: 2 },
    { args: [[1, 1, 1, 10]], expected: 1 },
    { args: [[]], expected: 0 },
    { args: [[10]], expected: 0 },
    { args: [[5, 5, 5]], expected: 0 },
    { args: [[1, 2]], expected: 1 },
    { args: [[-2, 0, 2, 4]], expected: 2 },
    { args: [[0, 0, 1]], expected: 1 },
    { args: [Array.from({ length: 3001 }, (_, i) => i)], expected: 1500 },
  ],
  starter: {
    js: `function acimaDaMedia(notas) {
  // Seu código aqui
  return 0
}
`,
    ts: `function acimaDaMedia(notas: number[]): number {
  // Seu código aqui
  return 0
}
`,
    py: `def acimaDaMedia(notas):
    # Seu código aqui
    return 0
`,
  },
  solution: {
    js: `function acimaDaMedia(notas) {
  const soma = notas.reduce((total, nota) => total + nota, 0)
  // nota > soma / n, sem divisão: nota * n > soma
  return notas.filter((nota) => nota * notas.length > soma).length
}
`,
    ts: `function acimaDaMedia(notas: number[]): number {
  const soma = notas.reduce((total, nota) => total + nota, 0)
  // nota > soma / n, sem divisão: nota * n > soma
  return notas.filter((nota) => nota * notas.length > soma).length
}
`,
    py: `def acimaDaMedia(notas):
    soma = sum(notas)
    # nota > soma / n, sem divisão: nota * n > soma
    return sum(1 for nota in notas if nota * len(notas) > soma)
`,
  },
}
