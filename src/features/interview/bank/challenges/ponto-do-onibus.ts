import type { BankChallenge } from '@/features/interview/bank/format'

export const pontoDoOnibus: BankChallenge = {
  id: 'd-ponto-do-onibus',
  origem: 'iztu',
  difficulty: 'easy',
  title: 'Próximo ônibus',
  statement: `A tabela de uma linha de ônibus traz os horários de saída em minutos desde a meia-noite (360 é 6h00), em ordem crescente e sem repetir. Escreva \`proximoOnibus(horarios, chegada)\`, que devolve o primeiro horário **igual ou depois** de \`chegada\`, ou \`-1\` quando não sai mais nenhum ônibus.

A tabela pode ter milhares de horários: tente não olhar um por um.`,
  entry: 'proximoOnibus',
  params: ['horarios', 'chegada'],
  examples: 2,
  cases: [
    { args: [[360, 380, 400, 420], 385], expected: 400 },
    { args: [[360, 380], 380], expected: 380 },
    { args: [[], 10], expected: -1 },
    { args: [[500], 600], expected: -1 },
    { args: [[500], 0], expected: 500 },
    { args: [[10, 20, 30, 40, 50], 50], expected: 50 },
    { args: [[10, 20, 30, 40, 50], 9], expected: 10 },
    { args: [[10, 20, 30, 40, 50], 31], expected: 40 },
    { args: [Array.from({ length: 1000 }, (_, i) => i * 2), 1001], expected: 1002 },
    { args: [Array.from({ length: 1000 }, (_, i) => i * 2), 1999], expected: -1 },
  ],
  starter: {
    js: `function proximoOnibus(horarios, chegada) {
  // Seu código aqui
  return -1
}
`,
    ts: `function proximoOnibus(horarios: number[], chegada: number): number {
  // Seu código aqui
  return -1
}
`,
    py: `def proximoOnibus(horarios, chegada):
    # Seu código aqui
    return -1
`,
  },
  solution: {
    js: `function proximoOnibus(horarios, chegada) {
  let baixo = 0
  let alto = horarios.length
  while (baixo < alto) {
    const meio = (baixo + alto) >> 1
    if (horarios[meio] < chegada) baixo = meio + 1
    else alto = meio
  }
  return baixo < horarios.length ? horarios[baixo] : -1
}
`,
    ts: `function proximoOnibus(horarios: number[], chegada: number): number {
  let baixo = 0
  let alto = horarios.length
  while (baixo < alto) {
    const meio = (baixo + alto) >> 1
    if (horarios[meio] < chegada) baixo = meio + 1
    else alto = meio
  }
  return baixo < horarios.length ? horarios[baixo] : -1
}
`,
    py: `from bisect import bisect_left

def proximoOnibus(horarios, chegada):
    posicao = bisect_left(horarios, chegada)
    return horarios[posicao] if posicao < len(horarios) else -1
`,
  },
}
