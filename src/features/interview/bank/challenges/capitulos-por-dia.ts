import type { BankChallenge } from '@/features/interview/bank/format'

export const capitulosPorDia: BankChallenge = {
  id: 'd-capitulos-por-dia',
  origem: 'iztu',
  difficulty: 'medium',
  title: 'Capítulos por dia',
  statement: `Para o vestibular, você quer ler um livro em no máximo \`dias\` dias, sempre capítulos inteiros e na ordem: cada dia lê alguns capítulos seguidos. \`paginas[i]\` é o número de páginas do capítulo \`i\`.

Escreva \`menorMaximo(paginas, dias)\`, que devolve o **menor valor possível para o dia mais pesado**, ou seja, o menor limite de páginas por dia que ainda deixa terminar o livro a tempo. Há pelo menos um capítulo, cada um com pelo menos uma página, e \`dias\` vale pelo menos 1. Sobrar dia não é problema.`,
  entry: 'menorMaximo',
  params: ['paginas', 'dias'],
  examples: 2,
  cases: [
    { args: [[30, 10, 20, 40, 10], 3], expected: 50 },
    { args: [[8, 8, 8, 8], 2], expected: 16 },
    { args: [[100], 1], expected: 100 },
    { args: [[5, 5, 5], 5], expected: 5 },
    { args: [[1, 2, 3, 4, 5], 1], expected: 15 },
    { args: [[12, 3, 9, 4, 7, 6], 3], expected: 15 },
    { args: [[2, 2, 2, 2, 2, 2], 4], expected: 4 },
    { args: [[1, 50, 1], 2], expected: 51 },
    { args: [Array.from({ length: 10000 }, (_, i) => (i % 10) + 1), 1000], expected: 55 },
    { args: [Array.from({ length: 10000 }, (_, i) => (i % 10) + 1), 1], expected: 55000 },
  ],
  starter: {
    js: `function menorMaximo(paginas, dias) {
  // Seu código aqui
  return 0
}
`,
    ts: `function menorMaximo(paginas: number[], dias: number): number {
  // Seu código aqui
  return 0
}
`,
    py: `def menorMaximo(paginas, dias):
    # Seu código aqui
    return 0
`,
  },
  solution: {
    js: `function menorMaximo(paginas, dias) {
  // Com um limite por dia, a leitura gulosa diz quantos dias são precisos; quanto maior o limite,
  // menos dias. Busca binária no limite.
  const diasCom = (limite) => {
    let usados = 1
    let hoje = 0
    for (const capitulo of paginas) {
      if (hoje + capitulo > limite) {
        usados++
        hoje = 0
      }
      hoje += capitulo
    }
    return usados
  }
  let baixo = Math.max(...paginas)
  let alto = paginas.reduce((soma, capitulo) => soma + capitulo, 0)
  while (baixo < alto) {
    const meio = Math.floor((baixo + alto) / 2)
    if (diasCom(meio) <= dias) alto = meio
    else baixo = meio + 1
  }
  return baixo
}
`,
    ts: `function menorMaximo(paginas: number[], dias: number): number {
  // Com um limite por dia, a leitura gulosa diz quantos dias são precisos; quanto maior o limite,
  // menos dias. Busca binária no limite.
  const diasCom = (limite: number): number => {
    let usados = 1
    let hoje = 0
    for (const capitulo of paginas) {
      if (hoje + capitulo > limite) {
        usados++
        hoje = 0
      }
      hoje += capitulo
    }
    return usados
  }
  let baixo = Math.max(...paginas)
  let alto = paginas.reduce((soma, capitulo) => soma + capitulo, 0)
  while (baixo < alto) {
    const meio = Math.floor((baixo + alto) / 2)
    if (diasCom(meio) <= dias) alto = meio
    else baixo = meio + 1
  }
  return baixo
}
`,
    py: `def menorMaximo(paginas, dias):
    # Com um limite por dia, a leitura gulosa diz quantos dias são precisos; quanto maior o limite,
    # menos dias. Busca binária no limite.
    def diasCom(limite):
        usados, hoje = 1, 0
        for capitulo in paginas:
            if hoje + capitulo > limite:
                usados += 1
                hoje = 0
            hoje += capitulo
        return usados

    baixo, alto = max(paginas), sum(paginas)
    while baixo < alto:
        meio = (baixo + alto) // 2
        if diasCom(meio) <= dias:
            alto = meio
        else:
            baixo = meio + 1
    return baixo
`,
  },
}
