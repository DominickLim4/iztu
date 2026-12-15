import type { BankChallenge } from '@/features/interview/bank/format'

export const agendaDaQuadra: BankChallenge = {
  id: 'd-agenda-da-quadra',
  origem: 'iztu',
  difficulty: 'medium',
  title: 'Agenda da quadra',
  statement: `A quadra do condomínio recebe reservas \`[inicio, fim]\` em minutos desde a meia-noite, com \`inicio < fim\`, fora de ordem. Para mostrar no mural os horários ocupados, escreva \`juntarReservas(reservas)\`, que junta as reservas que se sobrepõem **ou encostam** (uma termina exatamente quando a outra começa) e devolve os blocos ocupados em ordem de início.

Sem reservas, a resposta é a lista vazia.`,
  entry: 'juntarReservas',
  params: ['reservas'],
  examples: 2,
  cases: [
    {
      args: [
        [
          [60, 120],
          [90, 150],
          [200, 260],
        ],
      ],
      expected: [
        [60, 150],
        [200, 260],
      ],
    },
    {
      args: [
        [
          [300, 360],
          [240, 300],
        ],
      ],
      expected: [[240, 360]],
    },
    { args: [[]], expected: [] },
    { args: [[[10, 20]]], expected: [[10, 20]] },
    {
      args: [
        [
          [0, 100],
          [10, 20],
          [30, 40],
        ],
      ],
      expected: [[0, 100]],
    },
    {
      args: [
        [
          [50, 60],
          [10, 20],
          [30, 40],
        ],
      ],
      expected: [
        [10, 20],
        [30, 40],
        [50, 60],
      ],
    },
    {
      args: [
        [
          [5, 10],
          [5, 8],
          [1, 5],
        ],
      ],
      expected: [[1, 10]],
    },
    {
      args: [Array.from({ length: 2000 }, (_, i) => [(1999 - i) * 10, (1999 - i) * 10 + 5])],
      expected: Array.from({ length: 2000 }, (_, i) => [i * 10, i * 10 + 5]),
    },
    {
      args: [Array.from({ length: 2000 }, (_, i) => [(1999 - i) * 10, (1999 - i) * 10 + 10])],
      expected: [[0, 20000]],
    },
  ],
  starter: {
    js: `function juntarReservas(reservas) {
  // Seu código aqui
  return []
}
`,
    ts: `function juntarReservas(reservas: [number, number][]): [number, number][] {
  // Seu código aqui
  return []
}
`,
    py: `def juntarReservas(reservas):
    # Seu código aqui
    return []
`,
  },
  solution: {
    js: `function juntarReservas(reservas) {
  const ordenadas = [...reservas].sort((a, b) => a[0] - b[0])
  const blocos = []
  for (const [inicio, fim] of ordenadas) {
    const ultimo = blocos[blocos.length - 1]
    if (ultimo !== undefined && inicio <= ultimo[1]) ultimo[1] = Math.max(ultimo[1], fim)
    else blocos.push([inicio, fim])
  }
  return blocos
}
`,
    ts: `function juntarReservas(reservas: [number, number][]): [number, number][] {
  const ordenadas = [...reservas].sort((a, b) => a[0] - b[0])
  const blocos: [number, number][] = []
  for (const [inicio, fim] of ordenadas) {
    const ultimo = blocos[blocos.length - 1]
    if (ultimo !== undefined && inicio <= ultimo[1]) ultimo[1] = Math.max(ultimo[1], fim)
    else blocos.push([inicio, fim])
  }
  return blocos
}
`,
    py: `def juntarReservas(reservas):
    blocos = []
    for inicio, fim in sorted(reservas):
        if blocos and inicio <= blocos[-1][1]:
            blocos[-1][1] = max(blocos[-1][1], fim)
        else:
            blocos.append([inicio, fim])
    return blocos
`,
  },
}
