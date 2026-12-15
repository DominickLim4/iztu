import type { BankChallenge } from '@/features/interview/bank/format'

export const cardapioExato: BankChallenge = {
  id: 'd-cardapio-exato',
  origem: 'iztu',
  difficulty: 'medium',
  title: 'Almoço com o valor exato',
  statement: `O restaurante por quilo virou à la carte e você tem exatamente \`orcamento\` reais no vale-refeição. \`pratos[i]\` custa \`precos[i]\` (inteiros positivos). Escreva \`combinacoes(pratos, precos, orcamento)\`, que devolve **todas as escolhas de pratos diferentes** (cada posição no máximo uma vez) cujo total é exatamente \`orcamento\`.

Cada escolha é a lista dos nomes na ordem do cardápio. As escolhas vêm ordenadas pelas posições dos pratos: compare a primeira posição, depois a segunda, e assim por diante (\`[0, 2]\` vem antes de \`[1, 2, 3]\`). São no máximo 15 pratos; sem nenhuma escolha, a resposta é a lista vazia.`,
  entry: 'combinacoes',
  params: ['pratos', 'precos', 'orcamento'],
  examples: 2,
  cases: [
    {
      args: [['arroz', 'feijao', 'salada', 'farofa'], [8, 6, 4, 2], 12],
      expected: [
        ['arroz', 'salada'],
        ['feijao', 'salada', 'farofa'],
      ],
    },
    { args: [['pastel', 'caldo'], [5, 5], 5], expected: [['pastel'], ['caldo']] },
    { args: [[], [], 10], expected: [] },
    { args: [['suco'], [7], 3], expected: [] },
    { args: [['pastel', 'caldo'], [5, 5], 10], expected: [['pastel', 'caldo']] },
    {
      args: [['a', 'b', 'c', 'd'], [1, 2, 3, 4], 5],
      expected: [
        ['a', 'd'],
        ['b', 'c'],
      ],
    },
    {
      args: [['a', 'b', 'c'], [1, 1, 1], 2],
      expected: [
        ['a', 'b'],
        ['a', 'c'],
        ['b', 'c'],
      ],
    },
    {
      args: [['cafe', 'pao', 'bolo', 'suco'], [3, 2, 5, 4], 9],
      expected: [
        ['cafe', 'pao', 'suco'],
        ['bolo', 'suco'],
      ],
    },
    {
      args: [
        Array.from({ length: 15 }, (_, i) => `p${String(i + 1)}`),
        Array.from({ length: 15 }, () => 1),
        15,
      ],
      expected: [Array.from({ length: 15 }, (_, i) => `p${String(i + 1)}`)],
    },
  ],
  starter: {
    js: `function combinacoes(pratos, precos, orcamento) {
  // Seu código aqui
  return []
}
`,
    ts: `function combinacoes(pratos: string[], precos: number[], orcamento: number): string[][] {
  // Seu código aqui
  return []
}
`,
    py: `def combinacoes(pratos, precos, orcamento):
    # Seu código aqui
    return []
`,
  },
  solution: {
    js: `function combinacoes(pratos, precos, orcamento) {
  const escolhas = []
  const atual = []
  // Tenta cada prato a partir de \`desde\`, em ordem: as escolhas já saem na ordem pedida.
  const escolher = (desde, falta) => {
    if (falta === 0) {
      escolhas.push(atual.map((i) => pratos[i]))
      return
    }
    for (let i = desde; i < pratos.length; i++) {
      if (precos[i] > falta) continue
      atual.push(i)
      escolher(i + 1, falta - precos[i])
      atual.pop()
    }
  }
  escolher(0, orcamento)
  return escolhas
}
`,
    ts: `function combinacoes(pratos: string[], precos: number[], orcamento: number): string[][] {
  const escolhas: string[][] = []
  const atual: number[] = []
  // Tenta cada prato a partir de \`desde\`, em ordem: as escolhas já saem na ordem pedida.
  const escolher = (desde: number, falta: number): void => {
    if (falta === 0) {
      escolhas.push(atual.map((i) => pratos[i]))
      return
    }
    for (let i = desde; i < pratos.length; i++) {
      if (precos[i] > falta) continue
      atual.push(i)
      escolher(i + 1, falta - precos[i])
      atual.pop()
    }
  }
  escolher(0, orcamento)
  return escolhas
}
`,
    py: `def combinacoes(pratos, precos, orcamento):
    escolhas = []
    atual = []

    # Tenta cada prato a partir de \`desde\`, em ordem: as escolhas já saem na ordem pedida.
    def escolher(desde, falta):
        if falta == 0:
            escolhas.append([pratos[i] for i in atual])
            return
        for i in range(desde, len(pratos)):
            if precos[i] <= falta:
                atual.append(i)
                escolher(i + 1, falta - precos[i])
                atual.pop()

    escolher(0, orcamento)
    return escolhas
`,
  },
}
