import type { BankChallenge } from '@/features/interview/bank/format'

export const plantoes: BankChallenge = {
  id: 'd-plantoes',
  origem: 'iztu',
  difficulty: 'medium',
  title: 'Plantões na farmácia',
  statement: `Uma farmacêutica pode pegar plantões extras: \`pagamentos[d]\` é quanto paga o plantão do dia \`d\` (inteiro, nunca negativo). Pela regra do sindicato, ela **nunca trabalha três dias seguidos** de plantão; dois seguidos pode.

Escreva \`maiorGanho(pagamentos)\`, que devolve o maior total que ela consegue juntar. Sem dias, o ganho é 0. A escala pode cobrir dezenas de milhares de dias: testar todas as escolhas é impossível.`,
  entry: 'maiorGanho',
  params: ['pagamentos'],
  examples: 2,
  cases: [
    { args: [[10, 20, 30, 40]], expected: 80 },
    { args: [[1, 100, 1, 1, 100, 1]], expected: 202 },
    { args: [[]], expected: 0 },
    { args: [[50]], expected: 50 },
    { args: [[5, 5, 5]], expected: 10 },
    { args: [[0, 0, 0]], expected: 0 },
    { args: [[30, 10, 10, 30, 10, 10, 30]], expected: 110 },
    { args: [[8, 1, 1, 8, 8, 8]], expected: 25 },
    { args: [[4, 9, 4, 9, 4]], expected: 26 },
    { args: [Array.from({ length: 30000 }, () => 3)], expected: 60000 },
  ],
  starter: {
    js: `function maiorGanho(pagamentos) {
  // Seu código aqui
  return 0
}
`,
    ts: `function maiorGanho(pagamentos: number[]): number {
  // Seu código aqui
  return 0
}
`,
    py: `def maiorGanho(pagamentos):
    # Seu código aqui
    return 0
`,
  },
  solution: {
    js: `function maiorGanho(pagamentos) {
  // O melhor ganho até hoje terminando com 0, 1 ou 2 dias seguidos de plantão.
  let folga = 0
  let umDia = -Infinity
  let doisDias = -Infinity
  for (const valor of pagamentos) {
    const novaFolga = Math.max(folga, umDia, doisDias)
    doisDias = umDia + valor
    umDia = folga + valor
    folga = novaFolga
  }
  return Math.max(folga, umDia, doisDias)
}
`,
    ts: `function maiorGanho(pagamentos: number[]): number {
  // O melhor ganho até hoje terminando com 0, 1 ou 2 dias seguidos de plantão.
  let folga = 0
  let umDia = -Infinity
  let doisDias = -Infinity
  for (const valor of pagamentos) {
    const novaFolga = Math.max(folga, umDia, doisDias)
    doisDias = umDia + valor
    umDia = folga + valor
    folga = novaFolga
  }
  return Math.max(folga, umDia, doisDias)
}
`,
    py: `def maiorGanho(pagamentos):
    # O melhor ganho até hoje terminando com 0, 1 ou 2 dias seguidos de plantão.
    folga, umDia, doisDias = 0, float("-inf"), float("-inf")
    for valor in pagamentos:
        folga, umDia, doisDias = max(folga, umDia, doisDias), folga + valor, umDia + valor
    return max(folga, umDia, doisDias)
`,
  },
}
