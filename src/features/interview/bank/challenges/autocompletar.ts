import type { BankChallenge } from '@/features/interview/bank/format'

/**
 * The suggestions for 'item<i>' when 'item0' to 'item1999' were searched ten times each: the
 * terms that start with it, in alphabetical order ('item2' < 'item20' < 'item200' < 'item201').
 */
function esperadoDoItem(i: number): string[] {
  const termo = `item${String(i)}`
  if (i === 0 || i >= 200) return [termo]
  if (i >= 20) return [termo, `${termo}0`, `${termo}1`]
  return [termo, `${termo}0`, `${termo}00`]
}

export const autocompletar: BankChallenge = {
  id: 'd-autocompletar',
  origem: 'iztu',
  difficulty: 'hard',
  title: 'Sugestões da busca do mercado',
  statement: `O site do mercado sugere termos enquanto a pessoa digita. \`buscas\` traz tudo o que já foi buscado (um termo repetido conta mais uma vez). Para cada texto de \`prefixos\`, sugira **até 3 termos** que começam com ele: os mais buscados primeiro e, no empate, em ordem alfabética. Um termo igual ao próprio prefixo também vale, e o prefixo vazio casa com tudo.

Escreva \`sugestoes(buscas, prefixos)\`, que devolve uma lista de sugestões por prefixo, na ordem dos prefixos. Os termos usam só letras minúsculas sem acento, dígitos e espaços. Podem ser dezenas de milhares de buscas e milhares de prefixos: percorrer todos os termos para cada prefixo é lento demais.`,
  entry: 'sugestoes',
  params: ['buscas', 'prefixos'],
  examples: 2,
  cases: [
    {
      args: [
        ['pao', 'pastel', 'pao', 'pamonha', 'queijo', 'pastel', 'pao', 'pera'],
        ['pa', 'pe', 'q', 'x'],
      ],
      expected: [['pao', 'pastel', 'pamonha'], ['pera'], ['queijo'], []],
    },
    {
      args: [
        ['mel', 'mate', 'milho', 'manga', 'mel', 'manga'],
        ['m', 'ma'],
      ],
      expected: [
        ['manga', 'mel', 'mate'],
        ['manga', 'mate'],
      ],
    },
    { args: [[], ['a']], expected: [[]] },
    { args: [['cafe'], []], expected: [] },
    { args: [['b', 'a', 'c', 'd'], ['']], expected: [['a', 'b', 'c']] },
    {
      args: [
        ['arroz', 'arroz doce', 'arroz'],
        ['arroz', 'arroz '],
      ],
      expected: [['arroz', 'arroz doce'], ['arroz doce']],
    },
    { args: [['leite'], ['leitee', 'leite']], expected: [[], ['leite']] },
    {
      args: [
        Array.from({ length: 20000 }, (_, i) => `item${String(i % 2000)}`),
        ['item1', 'item19', 'x', ...Array.from({ length: 2000 }, (_, i) => `item${String(i)}`)],
      ],
      expected: [
        ['item1', 'item10', 'item100'],
        ['item19', 'item190', 'item1900'],
        [],
        ...Array.from({ length: 2000 }, (_, i) => esperadoDoItem(i)),
      ],
    },
  ],
  starter: {
    js: `function sugestoes(buscas, prefixos) {
  // Seu código aqui
  return prefixos.map(() => [])
}
`,
    ts: `function sugestoes(buscas: string[], prefixos: string[]): string[][] {
  // Seu código aqui
  return prefixos.map(() => [])
}
`,
    py: `def sugestoes(buscas, prefixos):
    # Seu código aqui
    return [[] for _ in prefixos]
`,
  },
  solution: {
    js: `function sugestoes(buscas, prefixos) {
  const vezes = new Map()
  for (const termo of buscas) vezes.set(termo, (vezes.get(termo) ?? 0) + 1)
  const antes = (a, b) => vezes.get(b) - vezes.get(a) || (a < b ? -1 : a > b ? 1 : 0)
  // Árvore de prefixos: cada nó já guarda os 3 melhores termos que passam por ele.
  const raiz = { filhos: new Map(), melhores: [] }
  const guarda = (no, termo) => {
    no.melhores.push(termo)
    no.melhores.sort(antes)
    if (no.melhores.length > 3) no.melhores.pop()
  }
  for (const termo of vezes.keys()) {
    let no = raiz
    guarda(no, termo)
    for (const letra of termo) {
      if (!no.filhos.has(letra)) no.filhos.set(letra, { filhos: new Map(), melhores: [] })
      no = no.filhos.get(letra)
      guarda(no, termo)
    }
  }
  return prefixos.map((prefixo) => {
    let no = raiz
    for (const letra of prefixo) {
      no = no.filhos.get(letra)
      if (no === undefined) return []
    }
    return [...no.melhores]
  })
}
`,
    ts: `interface No {
  filhos: Map<string, No>
  melhores: string[]
}

function sugestoes(buscas: string[], prefixos: string[]): string[][] {
  const vezes = new Map<string, number>()
  for (const termo of buscas) vezes.set(termo, (vezes.get(termo) ?? 0) + 1)
  const antes = (a: string, b: string): number =>
    (vezes.get(b) ?? 0) - (vezes.get(a) ?? 0) || (a < b ? -1 : a > b ? 1 : 0)
  // Árvore de prefixos: cada nó já guarda os 3 melhores termos que passam por ele.
  const raiz: No = { filhos: new Map(), melhores: [] }
  const guarda = (no: No, termo: string): void => {
    no.melhores.push(termo)
    no.melhores.sort(antes)
    if (no.melhores.length > 3) no.melhores.pop()
  }
  for (const termo of vezes.keys()) {
    let no = raiz
    guarda(no, termo)
    for (const letra of termo) {
      let filho = no.filhos.get(letra)
      if (filho === undefined) {
        filho = { filhos: new Map(), melhores: [] }
        no.filhos.set(letra, filho)
      }
      no = filho
      guarda(no, termo)
    }
  }
  return prefixos.map((prefixo) => {
    let no: No | undefined = raiz
    for (const letra of prefixo) {
      no = no.filhos.get(letra)
      if (no === undefined) return []
    }
    return [...no.melhores]
  })
}
`,
    py: `from collections import Counter

def sugestoes(buscas, prefixos):
    vezes = Counter(buscas)

    def chave(termo):
        return (-vezes[termo], termo)

    # Árvore de prefixos: cada nó já guarda os 3 melhores termos que passam por ele.
    raiz = {"filhos": {}, "melhores": []}

    def guarda(no, termo):
        no["melhores"] = sorted([*no["melhores"], termo], key=chave)[:3]

    for termo in vezes:
        no = raiz
        guarda(no, termo)
        for letra in termo:
            no = no["filhos"].setdefault(letra, {"filhos": {}, "melhores": []})
            guarda(no, termo)

    resposta = []
    for prefixo in prefixos:
        no = raiz
        for letra in prefixo:
            no = no["filhos"].get(letra)
            if no is None:
                break
        resposta.append(list(no["melhores"]) if no is not None else [])
    return resposta
`,
  },
}
