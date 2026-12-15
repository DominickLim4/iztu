import type { BankChallenge } from '@/features/interview/bank/format'

export const maiorXor: BankChallenge = {
  id: 'd-maior-xor',
  origem: 'iztu',
  difficulty: 'hard',
  title: 'Segredo do cofre em dupla',
  statement: `O cofre da tesouraria abre com duas chaves numéricas combinadas pelo **XOR** (ou exclusivo, bit a bit: \`^\` em JavaScript e Python). Quanto maior o resultado, mais forte a combinação. Escreva \`maiorXor(codigos)\`, que devolve o **maior XOR** entre dois códigos de posições diferentes da lista: \`6 ^ 9\` é 15.

Há pelo menos dois códigos, cada um de 0 a 1 073 741 823 (30 bits). Podem ser dezenas de milhares de códigos: testar todos os pares é lento demais.`,
  entry: 'maiorXor',
  params: ['codigos'],
  examples: 2,
  cases: [
    { args: [[6, 9, 4, 12]], expected: 15 },
    { args: [[8, 1, 2, 12, 7, 6]], expected: 15 },
    { args: [[1, 2]], expected: 3 },
    { args: [[7, 7]], expected: 0 },
    { args: [[0, 0, 0]], expected: 0 },
    { args: [[1, 1, 2]], expected: 3 },
    { args: [[1073741823, 0]], expected: 1073741823 },
    { args: [[1073741823, 1073741822, 536870912]], expected: 536870911 },
    { args: [Array.from({ length: 20000 }, (_, i) => i * 2)], expected: 65534 },
    { args: [Array.from({ length: 20000 }, (_, i) => (i * 7919) % 1000003)], expected: 1048557 },
  ],
  starter: {
    js: `function maiorXor(codigos) {
  // Seu código aqui
  return 0
}
`,
    ts: `function maiorXor(codigos: number[]): number {
  // Seu código aqui
  return 0
}
`,
    py: `def maiorXor(codigos):
    # Seu código aqui
    return 0
`,
  },
  solution: {
    js: `function maiorXor(codigos) {
  // Decide a resposta bit a bit, do mais alto: o bit fica ligado se algum par de prefixos
  // (os códigos cortados até esse bit) consegue chegar à resposta tentada.
  let melhor = 0
  let mascara = 0
  for (let bit = 29; bit >= 0; bit--) {
    mascara |= 1 << bit
    const prefixos = new Set(codigos.map((codigo) => codigo & mascara))
    const tentativa = melhor | (1 << bit)
    for (const prefixo of prefixos) {
      if (prefixos.has(prefixo ^ tentativa)) {
        melhor = tentativa
        break
      }
    }
  }
  return melhor
}
`,
    ts: `function maiorXor(codigos: number[]): number {
  // Decide a resposta bit a bit, do mais alto: o bit fica ligado se algum par de prefixos
  // (os códigos cortados até esse bit) consegue chegar à resposta tentada.
  let melhor = 0
  let mascara = 0
  for (let bit = 29; bit >= 0; bit--) {
    mascara |= 1 << bit
    const prefixos = new Set<number>(codigos.map((codigo) => codigo & mascara))
    const tentativa = melhor | (1 << bit)
    for (const prefixo of prefixos) {
      if (prefixos.has(prefixo ^ tentativa)) {
        melhor = tentativa
        break
      }
    }
  }
  return melhor
}
`,
    py: `def maiorXor(codigos):
    # Decide a resposta bit a bit, do mais alto: o bit fica ligado se algum par de prefixos
    # (os códigos cortados até esse bit) consegue chegar à resposta tentada.
    melhor = mascara = 0
    for bit in range(29, -1, -1):
        mascara |= 1 << bit
        prefixos = {codigo & mascara for codigo in codigos}
        tentativa = melhor | 1 << bit
        if any(prefixo ^ tentativa in prefixos for prefixo in prefixos):
            melhor = tentativa
    return melhor
`,
  },
}
