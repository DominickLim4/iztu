import type { BankChallenge } from '@/features/interview/bank/format'

export const juntarChamadas: BankChallenge = {
  id: 'd-juntar-chamadas',
  origem: 'iztu',
  difficulty: 'easy',
  title: 'Juntar as listas de chamada',
  statement: `Duas turmas vão fazer uma excursão juntas. Cada lista de chamada traz os números de matrícula em ordem crescente, sem repetir. Escreva \`juntarChamadas(turma1, turma2)\`, que devolve **uma só lista em ordem crescente** com todas as matrículas, cada uma uma vez só: quem está nas duas turmas aparece uma vez.

Aproveite que as duas listas já vêm em ordem: dá para juntar sem ordenar tudo de novo.`,
  entry: 'juntarChamadas',
  params: ['turma1', 'turma2'],
  examples: 2,
  cases: [
    {
      args: [
        [1, 4, 9],
        [2, 4, 10],
      ],
      expected: [1, 2, 4, 9, 10],
    },
    { args: [[], [3, 5]], expected: [3, 5] },
    { args: [[], []], expected: [] },
    { args: [[7], [7]], expected: [7] },
    {
      args: [
        [1, 2, 3],
        [4, 5],
      ],
      expected: [1, 2, 3, 4, 5],
    },
    {
      args: [
        [-5, 0, 8],
        [-6, -5, 9],
      ],
      expected: [-6, -5, 0, 8, 9],
    },
    { args: [[2, 4, 6], []], expected: [2, 4, 6] },
    {
      args: [
        Array.from({ length: 1000 }, (_, i) => 2 * i),
        Array.from({ length: 1000 }, (_, i) => 2 * i + 1),
      ],
      expected: Array.from({ length: 2000 }, (_, i) => i),
    },
  ],
  starter: {
    js: `function juntarChamadas(turma1, turma2) {
  // Seu código aqui
  return []
}
`,
    ts: `function juntarChamadas(turma1: number[], turma2: number[]): number[] {
  // Seu código aqui
  return []
}
`,
    py: `def juntarChamadas(turma1, turma2):
    # Seu código aqui
    return []
`,
  },
  solution: {
    js: `function juntarChamadas(turma1, turma2) {
  const juntas = []
  let a = 0
  let b = 0
  while (a < turma1.length || b < turma2.length) {
    let proxima
    if (b >= turma2.length || (a < turma1.length && turma1[a] <= turma2[b])) proxima = turma1[a++]
    else proxima = turma2[b++]
    if (juntas.length === 0 || juntas[juntas.length - 1] !== proxima) juntas.push(proxima)
  }
  return juntas
}
`,
    ts: `function juntarChamadas(turma1: number[], turma2: number[]): number[] {
  const juntas: number[] = []
  let a = 0
  let b = 0
  while (a < turma1.length || b < turma2.length) {
    let proxima: number
    if (b >= turma2.length || (a < turma1.length && turma1[a] <= turma2[b])) proxima = turma1[a++]
    else proxima = turma2[b++]
    if (juntas.length === 0 || juntas[juntas.length - 1] !== proxima) juntas.push(proxima)
  }
  return juntas
}
`,
    py: `def juntarChamadas(turma1, turma2):
    juntas = []
    a = b = 0
    while a < len(turma1) or b < len(turma2):
        if b >= len(turma2) or (a < len(turma1) and turma1[a] <= turma2[b]):
            proxima = turma1[a]
            a += 1
        else:
            proxima = turma2[b]
            b += 1
        if not juntas or juntas[-1] != proxima:
            juntas.append(proxima)
    return juntas
`,
  },
}
