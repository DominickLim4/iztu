import type { BankChallenge } from '@/features/interview/bank/format'

export const filaDoShow: BankChallenge = {
  id: 'd-fila-do-show',
  origem: 'iztu',
  difficulty: 'medium',
  title: 'Quem tapa a visão no show',
  statement: `Numa fila em frente ao palco, \`alturas[0]\` é quem está mais perto do palco e os índices crescem para trás. Para cada pessoa, descubra a altura de quem tapa a visão dela: a pessoa **mais próxima à frente** (índice menor) que é **estritamente mais alta**.

Escreva \`quemTampa(alturas)\`, que devolve uma lista com essa altura para cada pessoa, ou 0 quando ninguém à frente é mais alto. A fila pode ter dezenas de milhares de pessoas: voltar a fila inteira para cada uma é lento demais.`,
  entry: 'quemTampa',
  params: ['alturas'],
  examples: 2,
  cases: [
    { args: [[160, 175, 170, 180, 165]], expected: [0, 0, 175, 0, 180] },
    { args: [[175, 160, 165, 150, 170]], expected: [0, 175, 175, 165, 175] },
    { args: [[]], expected: [] },
    { args: [[170]], expected: [0] },
    { args: [[150, 150]], expected: [0, 0] },
    { args: [[190, 180, 170, 160]], expected: [0, 190, 180, 170] },
    { args: [[160, 170, 180, 190]], expected: [0, 0, 0, 0] },
    { args: [[180, 150, 150, 160]], expected: [0, 180, 180, 180] },
    {
      args: [Array.from({ length: 20000 }, (_, i) => i + 1)],
      expected: Array.from({ length: 20000 }, () => 0),
    },
    {
      args: [Array.from({ length: 20000 }, (_, i) => 100 + (i % 100))],
      expected: Array.from({ length: 20000 }, (_, i) => (i < 100 || i % 100 === 99 ? 0 : 199)),
    },
  ],
  starter: {
    js: `function quemTampa(alturas) {
  // Seu código aqui
  return []
}
`,
    ts: `function quemTampa(alturas: number[]): number[] {
  // Seu código aqui
  return []
}
`,
    py: `def quemTampa(alturas):
    # Seu código aqui
    return []
`,
  },
  solution: {
    js: `function quemTampa(alturas) {
  // A pilha guarda, da frente para trás, só quem ainda pode tapar alguém: alturas decrescentes.
  const pilha = []
  return alturas.map((altura) => {
    while (pilha.length > 0 && pilha[pilha.length - 1] <= altura) pilha.pop()
    const tapa = pilha.length > 0 ? pilha[pilha.length - 1] : 0
    pilha.push(altura)
    return tapa
  })
}
`,
    ts: `function quemTampa(alturas: number[]): number[] {
  // A pilha guarda, da frente para trás, só quem ainda pode tapar alguém: alturas decrescentes.
  const pilha: number[] = []
  return alturas.map((altura) => {
    while (pilha.length > 0 && pilha[pilha.length - 1] <= altura) pilha.pop()
    const tapa = pilha.length > 0 ? pilha[pilha.length - 1] : 0
    pilha.push(altura)
    return tapa
  })
}
`,
    py: `def quemTampa(alturas):
    # A pilha guarda, da frente para trás, só quem ainda pode tapar alguém: alturas decrescentes.
    pilha = []
    resposta = []
    for altura in alturas:
        while pilha and pilha[-1] <= altura:
            pilha.pop()
        resposta.append(pilha[-1] if pilha else 0)
        pilha.append(altura)
    return resposta
`,
  },
}
