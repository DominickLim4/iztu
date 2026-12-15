import type { BankChallenge } from '@/features/interview/bank/format'

export const desfazer: BankChallenge = {
  id: 'd-desfazer',
  origem: 'iztu',
  difficulty: 'easy',
  title: 'Desfazer no bloco de notas',
  statement: `Um bloco de notas bem simples recebe uma lista de ações. \`"digitar <palavra>"\` acrescenta a palavra no fim do texto; \`"desfazer"\` tira a última palavra que ainda está no texto (e não faz nada se o texto está vazio).

Escreva \`textoFinal(acoes)\`, que devolve o texto no fim, com as palavras separadas por um espaço. Sem nenhuma palavra, devolva \`""\`.`,
  entry: 'textoFinal',
  params: ['acoes'],
  examples: 2,
  cases: [
    { args: [['digitar bom', 'digitar dia', 'desfazer', 'digitar tarde']], expected: 'bom tarde' },
    { args: [['desfazer', 'digitar oi']], expected: 'oi' },
    { args: [[]], expected: '' },
    { args: [['digitar a', 'desfazer', 'desfazer']], expected: '' },
    {
      args: [
        [
          'digitar feira',
          'digitar livre',
          'digitar hoje',
          'desfazer',
          'desfazer',
          'digitar de',
          'digitar domingo',
        ],
      ],
      expected: 'feira de domingo',
    },
    { args: [['digitar x']], expected: 'x' },
    {
      args: [
        Array.from({ length: 3000 }, (_, i) =>
          i % 3 === 2 ? 'desfazer' : `digitar p${String(i)}`,
        ),
      ],
      expected: Array.from({ length: 1000 }, (_, k) => `p${String(3 * k)}`).join(' '),
    },
  ],
  starter: {
    js: `function textoFinal(acoes) {
  // Seu código aqui
  return ""
}
`,
    ts: `function textoFinal(acoes: string[]): string {
  // Seu código aqui
  return ""
}
`,
    py: `def textoFinal(acoes):
    # Seu código aqui
    return ""
`,
  },
  solution: {
    js: `function textoFinal(acoes) {
  const palavras = []
  for (const acao of acoes) {
    if (acao === "desfazer") palavras.pop()
    else palavras.push(acao.slice("digitar ".length))
  }
  return palavras.join(" ")
}
`,
    ts: `function textoFinal(acoes: string[]): string {
  const palavras: string[] = []
  for (const acao of acoes) {
    if (acao === "desfazer") palavras.pop()
    else palavras.push(acao.slice("digitar ".length))
  }
  return palavras.join(" ")
}
`,
    py: `def textoFinal(acoes):
    palavras = []
    for acao in acoes:
        if acao == "desfazer":
            if palavras:
                palavras.pop()
        else:
            palavras.append(acao[len("digitar "):])
    return " ".join(palavras)
`,
  },
}
