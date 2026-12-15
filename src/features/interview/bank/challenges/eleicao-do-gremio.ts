import type { BankChallenge } from '@/features/interview/bank/format'

export const eleicaoDoGremio: BankChallenge = {
  id: 'd-eleicao-do-gremio',
  origem: 'iztu',
  difficulty: 'easy',
  title: 'Eleição do grêmio',
  statement: `Na eleição do grêmio da escola, cada voto é o nome de quem a pessoa escolheu, em minúsculas e sem acento. Escreva \`maisVotado(votos)\`, que devolve o nome com **mais votos**.

Se houver empate no topo, vence o nome que vem primeiro em ordem alfabética. Sem nenhum voto, a resposta é o texto vazio \`""\`.`,
  entry: 'maisVotado',
  params: ['votos'],
  examples: 2,
  cases: [
    { args: [['ana', 'bia', 'ana', 'caio']], expected: 'ana' },
    { args: [['rui', 'leo', 'leo', 'rui']], expected: 'leo' },
    { args: [[]], expected: '' },
    { args: [['zeca']], expected: 'zeca' },
    { args: [['caio', 'bia', 'caio', 'bia', 'ana']], expected: 'bia' },
    { args: [['duda', 'duda', 'edu', 'edu', 'edu']], expected: 'edu' },
    {
      args: [
        Array.from({ length: 3002 }, (_, i) => (i % 3 === 0 ? 'mel' : i % 3 === 1 ? 'lia' : 'noa')),
      ],
      expected: 'lia',
    },
    {
      args: [Array.from({ length: 2000 }, (_, i) => (i % 4 === 3 ? 'teo' : `aluno${String(i)}`))],
      expected: 'teo',
    },
  ],
  starter: {
    js: `function maisVotado(votos) {
  // Seu código aqui
  return ""
}
`,
    ts: `function maisVotado(votos: string[]): string {
  // Seu código aqui
  return ""
}
`,
    py: `def maisVotado(votos):
    # Seu código aqui
    return ""
`,
  },
  solution: {
    js: `function maisVotado(votos) {
  const contagem = new Map()
  for (const nome of votos) contagem.set(nome, (contagem.get(nome) ?? 0) + 1)
  let vencedor = ""
  let maior = 0
  for (const [nome, total] of contagem) {
    if (total > maior || (total === maior && nome < vencedor)) {
      vencedor = nome
      maior = total
    }
  }
  return vencedor
}
`,
    ts: `function maisVotado(votos: string[]): string {
  const contagem = new Map<string, number>()
  for (const nome of votos) contagem.set(nome, (contagem.get(nome) ?? 0) + 1)
  let vencedor = ""
  let maior = 0
  for (const [nome, total] of contagem) {
    if (total > maior || (total === maior && nome < vencedor)) {
      vencedor = nome
      maior = total
    }
  }
  return vencedor
}
`,
    py: `from collections import Counter

def maisVotado(votos):
    vencedor, maior = "", 0
    for nome, total in Counter(votos).items():
        if total > maior or (total == maior and nome < vencedor):
            vencedor, maior = nome, total
    return vencedor
`,
  },
}
