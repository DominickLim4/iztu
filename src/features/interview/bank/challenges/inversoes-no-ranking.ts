import type { BankChallenge } from '@/features/interview/bank/format'

export const inversoesNoRanking: BankChallenge = {
  id: 'd-inversoes-no-ranking',
  origem: 'iztu',
  difficulty: 'hard',
  title: 'Bolão contra a tabela final',
  statement: `No bolão do campeonato, cada participante entregou a ordem em que achava que os times terminariam. Para medir o erro de um palpite, pegue os times na ordem do palpite e escreva a **posição real** de cada um: \`ranking[i]\` é a posição na tabela final do time que o palpite pôs em \`i\`-ésimo lugar (as posições são todas diferentes).

O erro é o número de **pares fora de ordem**: pares \`i < j\` com \`ranking[i] > ranking[j]\`. Escreva \`contarInversoes(ranking)\`, que devolve esse número. A lista pode ter dezenas de milhares de itens: comparar todos os pares é lento demais.`,
  entry: 'contarInversoes',
  params: ['ranking'],
  examples: 2,
  cases: [
    { args: [[3, 1, 2]], expected: 2 },
    { args: [[2, 4, 1, 3, 5]], expected: 3 },
    { args: [[]], expected: 0 },
    { args: [[1]], expected: 0 },
    { args: [[1, 2, 3]], expected: 0 },
    { args: [[3, 2, 1]], expected: 3 },
    { args: [[5, 4, 3, 2, 1]], expected: 10 },
    { args: [[6, 1, 5, 2, 4, 3]], expected: 9 },
    { args: [Array.from({ length: 20000 }, (_, i) => 20000 - i)], expected: 199990000 },
    { args: [Array.from({ length: 20000 }, (_, i) => (i % 2 === 0 ? i + 2 : i))], expected: 10000 },
  ],
  starter: {
    js: `function contarInversoes(ranking) {
  // Seu código aqui
  return 0
}
`,
    ts: `function contarInversoes(ranking: number[]): number {
  // Seu código aqui
  return 0
}
`,
    py: `def contarInversoes(ranking):
    # Seu código aqui
    return 0
`,
  },
  solution: {
    js: `function contarInversoes(ranking) {
  // Ordenação por intercalação: ao intercalar, cada item da metade direita que passa à frente
  // dos que sobram na esquerda forma um par fora de ordem com cada um deles.
  const ordena = (lista) => {
    if (lista.length <= 1) return [lista, 0]
    const meio = lista.length >> 1
    const [esquerda, invEsquerda] = ordena(lista.slice(0, meio))
    const [direita, invDireita] = ordena(lista.slice(meio))
    const junta = []
    let inversoes = invEsquerda + invDireita
    let i = 0
    let j = 0
    while (i < esquerda.length || j < direita.length) {
      if (j >= direita.length || (i < esquerda.length && esquerda[i] <= direita[j])) {
        junta.push(esquerda[i++])
      } else {
        inversoes += esquerda.length - i
        junta.push(direita[j++])
      }
    }
    return [junta, inversoes]
  }
  return ordena(ranking)[1]
}
`,
    ts: `function contarInversoes(ranking: number[]): number {
  // Ordenação por intercalação: ao intercalar, cada item da metade direita que passa à frente
  // dos que sobram na esquerda forma um par fora de ordem com cada um deles.
  const ordena = (lista: number[]): [number[], number] => {
    if (lista.length <= 1) return [lista, 0]
    const meio = lista.length >> 1
    const [esquerda, invEsquerda] = ordena(lista.slice(0, meio))
    const [direita, invDireita] = ordena(lista.slice(meio))
    const junta: number[] = []
    let inversoes = invEsquerda + invDireita
    let i = 0
    let j = 0
    while (i < esquerda.length || j < direita.length) {
      if (j >= direita.length || (i < esquerda.length && esquerda[i] <= direita[j])) {
        junta.push(esquerda[i++])
      } else {
        inversoes += esquerda.length - i
        junta.push(direita[j++])
      }
    }
    return [junta, inversoes]
  }
  return ordena(ranking)[1]
}
`,
    py: `def contarInversoes(ranking):
    # Ordenação por intercalação: ao intercalar, cada item da metade direita que passa à frente
    # dos que sobram na esquerda forma um par fora de ordem com cada um deles.
    def ordena(lista):
        if len(lista) <= 1:
            return lista, 0
        meio = len(lista) // 2
        esquerda, inv_esquerda = ordena(lista[:meio])
        direita, inv_direita = ordena(lista[meio:])
        junta = []
        inversoes = inv_esquerda + inv_direita
        i = j = 0
        while i < len(esquerda) and j < len(direita):
            if esquerda[i] <= direita[j]:
                junta.append(esquerda[i])
                i += 1
            else:
                inversoes += len(esquerda) - i
                junta.append(direita[j])
                j += 1
        junta.extend(esquerda[i:])
        junta.extend(direita[j:])
        return junta, inversoes

    return ordena(ranking)[1]
`,
  },
}
