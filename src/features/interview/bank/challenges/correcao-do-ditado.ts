import type { BankChallenge } from '@/features/interview/bank/format'

export const correcaoDoDitado: BankChallenge = {
  id: 'd-correcao-do-ditado',
  origem: 'iztu',
  difficulty: 'hard',
  title: 'Correção do ditado',
  statement: `Na correção do ditado, a professora conta quantas **operações de uma letra** separam o que o aluno escreveu da palavra certa. Uma operação é inserir uma letra, apagar uma letra ou trocar uma letra por outra: \`"caza"\` vira \`"casa"\` com uma troca.

Escreva \`distanciaDeEdicao(escrita, correta)\`, que devolve o **menor número de operações** que transforma \`escrita\` em \`correta\`. Letras com e sem acento são diferentes. As palavras têm até 500 letras.`,
  entry: 'distanciaDeEdicao',
  params: ['escrita', 'correta'],
  examples: 2,
  cases: [
    { args: ['caza', 'casa'], expected: 1 },
    { args: ['excessão', 'exceção'], expected: 2 },
    { args: ['', 'abc'], expected: 3 },
    { args: ['abc', ''], expected: 3 },
    { args: ['', ''], expected: 0 },
    { args: ['mesmo', 'mesmo'], expected: 0 },
    { args: ['pesquiza', 'pesquisa'], expected: 1 },
    { args: ['bisicreta', 'bicicleta'], expected: 2 },
    { args: ['sabado', 'abados'], expected: 2 },
    { args: ['feijão', 'feijoada'], expected: 4 },
    { args: ['rua', 'avenida'], expected: 6 },
    { args: ['a'.repeat(500), 'b'.repeat(500)], expected: 500 },
    { args: ['ab'.repeat(250), 'ba'.repeat(250)], expected: 2 },
  ],
  starter: {
    js: `function distanciaDeEdicao(escrita, correta) {
  // Seu código aqui
  return 0
}
`,
    ts: `function distanciaDeEdicao(escrita: string, correta: string): number {
  // Seu código aqui
  return 0
}
`,
    py: `def distanciaDeEdicao(escrita, correta):
    # Seu código aqui
    return 0
`,
  },
  solution: {
    js: `function distanciaDeEdicao(escrita, correta) {
  // anterior[j]: operações entre o prefixo já visto de \`escrita\` e os j primeiros de \`correta\`.
  let anterior = Array.from({ length: correta.length + 1 }, (_, j) => j)
  for (let i = 1; i <= escrita.length; i++) {
    const atual = [i]
    for (let j = 1; j <= correta.length; j++) {
      const troca = anterior[j - 1] + (escrita[i - 1] === correta[j - 1] ? 0 : 1)
      atual.push(Math.min(troca, anterior[j] + 1, atual[j - 1] + 1))
    }
    anterior = atual
  }
  return anterior[correta.length]
}
`,
    ts: `function distanciaDeEdicao(escrita: string, correta: string): number {
  // anterior[j]: operações entre o prefixo já visto de \`escrita\` e os j primeiros de \`correta\`.
  let anterior: number[] = Array.from({ length: correta.length + 1 }, (_, j) => j)
  for (let i = 1; i <= escrita.length; i++) {
    const atual: number[] = [i]
    for (let j = 1; j <= correta.length; j++) {
      const troca = anterior[j - 1] + (escrita[i - 1] === correta[j - 1] ? 0 : 1)
      atual.push(Math.min(troca, anterior[j] + 1, atual[j - 1] + 1))
    }
    anterior = atual
  }
  return anterior[correta.length]
}
`,
    py: `def distanciaDeEdicao(escrita, correta):
    # anterior[j]: operações entre o prefixo já visto de \`escrita\` e os j primeiros de \`correta\`.
    anterior = list(range(len(correta) + 1))
    for i, letra in enumerate(escrita, start=1):
        atual = [i]
        for j, certa in enumerate(correta, start=1):
            atual.append(min(anterior[j - 1] + (letra != certa), anterior[j] + 1, atual[j - 1] + 1))
        anterior = atual
    return anterior[-1]
`,
  },
}
