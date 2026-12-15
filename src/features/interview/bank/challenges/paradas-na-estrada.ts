import type { BankChallenge } from '@/features/interview/bank/format'

export const paradasNaEstrada: BankChallenge = {
  id: 'd-paradas-na-estrada',
  origem: 'iztu',
  difficulty: 'medium',
  title: 'Paradas para abastecer',
  statement: `Uma família vai de carro até a praia, a \`distancia\` km. O carro sai do km 0 com o tanque cheio, e um tanque cheio anda \`autonomia\` km. \`postos\` traz a posição de cada posto na estrada, em ordem crescente, todos depois do km 0 e antes do destino; parar num posto enche o tanque.

Escreva \`menosParadas(postos, distancia, autonomia)\`, que devolve o **menor número de paradas** para chegar, ou \`-1\` se não dá. Chegar a um posto (ou ao destino) com o tanque exatamente vazio vale.`,
  entry: 'menosParadas',
  params: ['postos', 'distancia', 'autonomia'],
  examples: 2,
  cases: [
    { args: [[100, 250, 400, 550], 600, 300], expected: 2 },
    { args: [[100, 500], 600, 300], expected: -1 },
    { args: [[], 200, 300], expected: 0 },
    { args: [[], 500, 300], expected: -1 },
    { args: [[200], 400, 200], expected: 1 },
    { args: [[50, 100, 150, 200], 250, 100], expected: 2 },
    { args: [[10, 20, 30], 30, 30], expected: 0 },
    { args: [[90, 180, 200, 270], 360, 100], expected: 3 },
    {
      args: [Array.from({ length: 10000 }, (_, i) => (i + 1) * 10), 100010, 1000],
      expected: 100,
    },
  ],
  starter: {
    js: `function menosParadas(postos, distancia, autonomia) {
  // Seu código aqui
  return -1
}
`,
    ts: `function menosParadas(postos: number[], distancia: number, autonomia: number): number {
  // Seu código aqui
  return -1
}
`,
    py: `def menosParadas(postos, distancia, autonomia):
    # Seu código aqui
    return -1
`,
  },
  solution: {
    js: `function menosParadas(postos, distancia, autonomia) {
  // Guloso: anda o máximo que o tanque deixa e para no último posto ao alcance.
  let alcance = autonomia
  let paradas = 0
  let i = 0
  while (alcance < distancia) {
    let ultimo = -1
    while (i < postos.length && postos[i] <= alcance) ultimo = postos[i++]
    if (ultimo === -1) return -1
    alcance = ultimo + autonomia
    paradas++
  }
  return paradas
}
`,
    ts: `function menosParadas(postos: number[], distancia: number, autonomia: number): number {
  // Guloso: anda o máximo que o tanque deixa e para no último posto ao alcance.
  let alcance = autonomia
  let paradas = 0
  let i = 0
  while (alcance < distancia) {
    let ultimo = -1
    while (i < postos.length && postos[i] <= alcance) ultimo = postos[i++]
    if (ultimo === -1) return -1
    alcance = ultimo + autonomia
    paradas++
  }
  return paradas
}
`,
    py: `def menosParadas(postos, distancia, autonomia):
    # Guloso: anda o máximo que o tanque deixa e para no último posto ao alcance.
    alcance, paradas, i = autonomia, 0, 0
    while alcance < distancia:
        ultimo = -1
        while i < len(postos) and postos[i] <= alcance:
            ultimo = postos[i]
            i += 1
        if ultimo == -1:
            return -1
        alcance = ultimo + autonomia
        paradas += 1
    return paradas
`,
  },
}
