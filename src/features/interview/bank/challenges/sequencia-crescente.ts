import type { BankChallenge } from '@/features/interview/bank/format'

export const sequenciaCrescente: BankChallenge = {
  id: 'd-sequencia-crescente',
  origem: 'iztu',
  difficulty: 'hard',
  title: 'Maior sequência de notas subindo',
  statement: `Um aluno anotou as notas de todos os simulados do ano, em ordem. Ele quer mostrar ao cursinho a **maior quantidade de simulados**, escolhidos na ordem em que aconteceram (não precisam ser seguidos), em que a nota **sempre sobe** de um para o outro (estritamente).

Escreva \`maiorSubida(notas)\`, que devolve essa quantidade. Sem notas, a resposta é 0. As notas são inteiros e podem ser negativas (correção com desconto). Podem ser dezenas de milhares de simulados: comparar cada par é lento demais.`,
  entry: 'maiorSubida',
  params: ['notas'],
  examples: 2,
  cases: [
    { args: [[6, 2, 8, 3, 4, 9, 1]], expected: 4 },
    { args: [[5, 5, 5]], expected: 1 },
    { args: [[]], expected: 0 },
    { args: [[42]], expected: 1 },
    { args: [[1, 2, 3, 4]], expected: 4 },
    { args: [[4, 3, 2, 1]], expected: 1 },
    { args: [[-3, -1, -2, 0, 5, -4]], expected: 4 },
    { args: [[3, 1, 2, 1, 2, 3]], expected: 3 },
    { args: [[7, 8, 1, 2, 3, 9]], expected: 4 },
    { args: [Array.from({ length: 20000 }, (_, i) => (i % 2 === 0 ? i : -i))], expected: 10000 },
    { args: [Array.from({ length: 20000 }, (_, i) => 20000 - i)], expected: 1 },
  ],
  starter: {
    js: `function maiorSubida(notas) {
  // Seu código aqui
  return 0
}
`,
    ts: `function maiorSubida(notas: number[]): number {
  // Seu código aqui
  return 0
}
`,
    py: `def maiorSubida(notas):
    # Seu código aqui
    return 0
`,
  },
  solution: {
    js: `function maiorSubida(notas) {
  // fins[k]: a menor nota possível no fim de uma subida de k + 1 simulados. É crescente, então
  // cada nota acha o seu lugar por busca binária.
  const fins = []
  for (const nota of notas) {
    let baixo = 0
    let alto = fins.length
    while (baixo < alto) {
      const meio = (baixo + alto) >> 1
      if (fins[meio] < nota) baixo = meio + 1
      else alto = meio
    }
    fins[baixo] = nota
  }
  return fins.length
}
`,
    ts: `function maiorSubida(notas: number[]): number {
  // fins[k]: a menor nota possível no fim de uma subida de k + 1 simulados. É crescente, então
  // cada nota acha o seu lugar por busca binária.
  const fins: number[] = []
  for (const nota of notas) {
    let baixo = 0
    let alto = fins.length
    while (baixo < alto) {
      const meio = (baixo + alto) >> 1
      if (fins[meio] < nota) baixo = meio + 1
      else alto = meio
    }
    fins[baixo] = nota
  }
  return fins.length
}
`,
    py: `from bisect import bisect_left

def maiorSubida(notas):
    # fins[k]: a menor nota possível no fim de uma subida de k + 1 simulados. É crescente, então
    # cada nota acha o seu lugar por busca binária.
    fins = []
    for nota in notas:
        lugar = bisect_left(fins, nota)
        if lugar == len(fins):
            fins.append(nota)
        else:
            fins[lugar] = nota
    return len(fins)
`,
  },
}
