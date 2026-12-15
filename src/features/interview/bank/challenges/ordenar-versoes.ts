import type { BankChallenge } from '@/features/interview/bank/format'

export const ordenarVersoes: BankChallenge = {
  id: 'd-ordenar-versoes',
  origem: 'iztu',
  difficulty: 'medium',
  title: 'Versões do aplicativo',
  statement: `A loja de aplicativos lista as versões de um app como textos de números separados por ponto, como \`"1.10.2"\`. Escreva \`ordenarVersoes(versoes)\`, que devolve as versões **da mais antiga para a mais nova**.

Compare parte por parte, como números: \`"1.10"\` é mais nova que \`"1.9"\`. Zeros à esquerda não mudam o número (\`"1.01"\` é \`"1.1"\`), e uma parte que falta vale 0 (\`"2"\` é igual a \`"2.0.0"\`). Versões iguais mantêm a ordem em que vieram.`,
  entry: 'ordenarVersoes',
  params: ['versoes'],
  examples: 2,
  cases: [
    { args: [['1.10.0', '1.2.0', '1.9']], expected: ['1.2.0', '1.9', '1.10.0'] },
    { args: [['2.0', '2', '1.99.99']], expected: ['1.99.99', '2.0', '2'] },
    { args: [[]], expected: [] },
    { args: [['3.1.4']], expected: ['3.1.4'] },
    { args: [['0.0.1', '0.1', '0.0.0.9']], expected: ['0.0.0.9', '0.0.1', '0.1'] },
    { args: [['10.0', '9.10', '9.9.9']], expected: ['9.9.9', '9.10', '10.0'] },
    { args: [['1.01', '1.1', '1.001.0']], expected: ['1.01', '1.1', '1.001.0'] },
    { args: [['2', '1.0.1', '2.0.0', '1']], expected: ['1', '1.0.1', '2', '2.0.0'] },
    {
      args: [Array.from({ length: 3000 }, (_, i) => `1.${String(2999 - i)}`)],
      expected: Array.from({ length: 3000 }, (_, i) => `1.${String(i)}`),
    },
  ],
  starter: {
    js: `function ordenarVersoes(versoes) {
  // Seu código aqui
  return versoes
}
`,
    ts: `function ordenarVersoes(versoes: string[]): string[] {
  // Seu código aqui
  return versoes
}
`,
    py: `def ordenarVersoes(versoes):
    # Seu código aqui
    return versoes
`,
  },
  solution: {
    js: `function ordenarVersoes(versoes) {
  const partes = new Map(versoes.map((versao) => [versao, versao.split(".").map(Number)]))
  const compara = (a, b) => {
    const pa = partes.get(a)
    const pb = partes.get(b)
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const diferenca = (pa[i] ?? 0) - (pb[i] ?? 0)
      if (diferenca !== 0) return diferenca
    }
    return 0
  }
  // O sort do JavaScript é estável: versões iguais ficam na ordem em que vieram.
  return [...versoes].sort(compara)
}
`,
    ts: `function ordenarVersoes(versoes: string[]): string[] {
  const partes = new Map<string, number[]>(versoes.map((versao) => [versao, versao.split(".").map(Number)]))
  const compara = (a: string, b: string): number => {
    const pa = partes.get(a) ?? []
    const pb = partes.get(b) ?? []
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const diferenca = (pa[i] ?? 0) - (pb[i] ?? 0)
      if (diferenca !== 0) return diferenca
    }
    return 0
  }
  // O sort do JavaScript é estável: versões iguais ficam na ordem em que vieram.
  return [...versoes].sort(compara)
}
`,
    py: `def ordenarVersoes(versoes):
    def chave(versao):
        partes = [int(parte) for parte in versao.split(".")]
        while partes and partes[-1] == 0:
            partes.pop()  # "2.0.0" e "2" ficam iguais
        return partes

    # sorted é estável: versões iguais ficam na ordem em que vieram.
    return sorted(versoes, key=chave)
`,
  },
}
