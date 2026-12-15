import type { BankChallenge } from '@/features/interview/bank/format'

export const lampadasAcesas: BankChallenge = {
  id: 'd-lampadas-acesas',
  origem: 'iztu',
  difficulty: 'easy',
  title: 'Lâmpadas acesas no painel',
  statement: `O painel de luzes do palco guarda o estado das lâmpadas num único número: escrito em binário, cada dígito 1 é uma lâmpada acesa e cada 0, uma apagada. Escreva \`contarAcesas(painel)\`, que devolve **quantas lâmpadas estão acesas**.

\`painel\` vai de 0 a 2 147 483 647. O painel 5 é \`101\` em binário: duas lâmpadas acesas.`,
  entry: 'contarAcesas',
  params: ['painel'],
  examples: 2,
  cases: [
    { args: [5], expected: 2 },
    { args: [255], expected: 8 },
    { args: [0], expected: 0 },
    { args: [1], expected: 1 },
    { args: [1024], expected: 1 },
    { args: [1023], expected: 10 },
    { args: [6], expected: 2 },
    { args: [1000000], expected: 7 },
    { args: [2147483647], expected: 31 },
  ],
  starter: {
    js: `function contarAcesas(painel) {
  // Seu código aqui
  return 0
}
`,
    ts: `function contarAcesas(painel: number): number {
  // Seu código aqui
  return 0
}
`,
    py: `def contarAcesas(painel):
    # Seu código aqui
    return 0
`,
  },
  solution: {
    js: `function contarAcesas(painel) {
  let acesas = 0
  while (painel > 0) {
    painel &= painel - 1
    acesas++
  }
  return acesas
}
`,
    ts: `function contarAcesas(painel: number): number {
  let acesas = 0
  while (painel > 0) {
    painel &= painel - 1
    acesas++
  }
  return acesas
}
`,
    py: `def contarAcesas(painel):
    return bin(painel).count("1")
`,
  },
}
