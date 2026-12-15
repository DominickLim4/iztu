import type { BankChallenge } from '@/features/interview/bank/format'

export const menorTrechoComTodas: BankChallenge = {
  id: 'd-menor-trecho-com-todas',
  origem: 'iztu',
  difficulty: 'hard',
  title: 'Menor trecho da feira',
  statement: `Na feira de domingo, as barracas ficam em fila: \`barracas[i]\` é o tipo da barraca \`i\` (\`"pastel"\`, \`"fruta"\`…). Você quer passar por pelo menos uma barraca de cada tipo da lista \`desejadas\` (sem repetição, pelo menos um tipo) andando o **menor trecho contínuo** possível.

Escreva \`menorTrecho(barracas, desejadas)\`, que devolve \`[inicio, fim]\`, os índices da primeira e da última barraca desse trecho. Se houver mais de um trecho do mesmo tamanho, devolva o que começa mais à esquerda. Se algum tipo não existe na feira, devolva \`[]\`. A rua pode ter dezenas de milhares de barracas.`,
  entry: 'menorTrecho',
  params: ['barracas', 'desejadas'],
  examples: 2,
  cases: [
    {
      args: [
        ['pastel', 'fruta', 'peixe', 'fruta', 'queijo', 'pastel'],
        ['pastel', 'queijo'],
      ],
      expected: [4, 5],
    },
    { args: [['a', 'b', 'c'], ['d']], expected: [] },
    { args: [[], ['a']], expected: [] },
    { args: [['a'], ['a']], expected: [0, 0] },
    {
      args: [
        ['x', 'a', 'b', 'a', 'x'],
        ['a', 'b'],
      ],
      expected: [1, 2],
    },
    {
      args: [
        ['c', 'a', 'b', 'c', 'a'],
        ['a', 'b', 'c'],
      ],
      expected: [0, 2],
    },
    {
      args: [
        ['b', 'b', 'a', 'b'],
        ['a', 'b'],
      ],
      expected: [1, 2],
    },
    {
      args: [
        ['a', 'x', 'x', 'b', 'a', 'x', 'b'],
        ['a', 'b'],
      ],
      expected: [3, 4],
    },
    {
      args: [
        ['a', 'b', 'a'],
        ['a', 'b', 'c'],
      ],
      expected: [],
    },
    {
      args: [
        Array.from({ length: 20000 }, (_, i) => `t${String(i % 50)}`),
        Array.from({ length: 50 }, (_, i) => `t${String(i)}`),
      ],
      expected: [0, 49],
    },
    {
      args: [Array.from({ length: 20000 }, (_, i) => `t${String(i % 50)}`), ['t49', 't0']],
      expected: [49, 50],
    },
  ],
  starter: {
    js: `function menorTrecho(barracas, desejadas) {
  // Seu código aqui
  return []
}
`,
    ts: `function menorTrecho(barracas: string[], desejadas: string[]): number[] {
  // Seu código aqui
  return []
}
`,
    py: `def menorTrecho(barracas, desejadas):
    # Seu código aqui
    return []
`,
  },
  solution: {
    js: `function menorTrecho(barracas, desejadas) {
  const quero = new Set(desejadas)
  const naJanela = new Map()
  let cobertos = 0
  let melhor = []
  let inicio = 0
  // Janela deslizante: o fim avança; quando todos os tipos estão dentro, o início encolhe ao máximo.
  for (let fim = 0; fim < barracas.length; fim++) {
    const tipo = barracas[fim]
    if (!quero.has(tipo)) continue
    naJanela.set(tipo, (naJanela.get(tipo) ?? 0) + 1)
    if (naJanela.get(tipo) === 1) cobertos++
    while (cobertos === quero.size) {
      if (melhor.length === 0 || fim - inicio < melhor[1] - melhor[0]) melhor = [inicio, fim]
      const sai = barracas[inicio++]
      if (!quero.has(sai)) continue
      naJanela.set(sai, naJanela.get(sai) - 1)
      if (naJanela.get(sai) === 0) cobertos--
    }
  }
  return melhor
}
`,
    ts: `function menorTrecho(barracas: string[], desejadas: string[]): number[] {
  const quero = new Set(desejadas)
  const naJanela = new Map<string, number>()
  let cobertos = 0
  let melhor: number[] = []
  let inicio = 0
  // Janela deslizante: o fim avança; quando todos os tipos estão dentro, o início encolhe ao máximo.
  for (let fim = 0; fim < barracas.length; fim++) {
    const tipo = barracas[fim]
    if (!quero.has(tipo)) continue
    const agora = (naJanela.get(tipo) ?? 0) + 1
    naJanela.set(tipo, agora)
    if (agora === 1) cobertos++
    while (cobertos === quero.size) {
      if (melhor.length === 0 || fim - inicio < melhor[1] - melhor[0]) melhor = [inicio, fim]
      const sai = barracas[inicio++]
      if (!quero.has(sai)) continue
      const resta = (naJanela.get(sai) ?? 0) - 1
      naJanela.set(sai, resta)
      if (resta === 0) cobertos--
    }
  }
  return melhor
}
`,
    py: `def menorTrecho(barracas, desejadas):
    quero = set(desejadas)
    na_janela = {}
    cobertos = 0
    melhor = []
    inicio = 0
    # Janela deslizante: o fim avança; quando todos os tipos estão dentro, o início encolhe ao máximo.
    for fim, tipo in enumerate(barracas):
        if tipo not in quero:
            continue
        na_janela[tipo] = na_janela.get(tipo, 0) + 1
        if na_janela[tipo] == 1:
            cobertos += 1
        while cobertos == len(quero):
            if not melhor or fim - inicio < melhor[1] - melhor[0]:
                melhor = [inicio, fim]
            sai = barracas[inicio]
            inicio += 1
            if sai in quero:
                na_janela[sai] -= 1
                if na_janela[sai] == 0:
                    cobertos -= 1
    return melhor
`,
  },
}
