import type { BankChallenge } from '@/features/interview/bank/format'

export const senhaRepetida: BankChallenge = {
  id: 'd-senha-repetida',
  origem: 'iztu',
  difficulty: 'easy',
  title: 'Senha repetida no posto',
  statement: `No posto de saúde, a máquina de senhas travou e começou a repetir números. A lista traz as senhas na ordem em que saíram. Escreva \`primeiraRepetida(senhas)\`, que devolve a primeira senha que sai **pela segunda vez**, lendo da esquerda para a direita.

Se nenhuma senha se repete, devolva \`-1\`. Os números podem ser negativos (a máquina está mesmo com defeito).`,
  entry: 'primeiraRepetida',
  params: ['senhas'],
  examples: 2,
  cases: [
    { args: [[12, 7, 3, 7, 12]], expected: 7 },
    { args: [[4, 5, 6]], expected: -1 },
    { args: [[]], expected: -1 },
    { args: [[9, 9]], expected: 9 },
    { args: [[1, 2, 3, 2, 1]], expected: 2 },
    { args: [[5, 1, 5, 1]], expected: 5 },
    { args: [[-3, 0, -3]], expected: -3 },
    { args: [[8]], expected: -1 },
    { args: [Array.from({ length: 10001 }, (_, i) => (i === 10000 ? 4321 : i))], expected: 4321 },
  ],
  starter: {
    js: `function primeiraRepetida(senhas) {
  // Seu código aqui
  return -1
}
`,
    ts: `function primeiraRepetida(senhas: number[]): number {
  // Seu código aqui
  return -1
}
`,
    py: `def primeiraRepetida(senhas):
    # Seu código aqui
    return -1
`,
  },
  solution: {
    js: `function primeiraRepetida(senhas) {
  const vistas = new Set()
  for (const senha of senhas) {
    if (vistas.has(senha)) return senha
    vistas.add(senha)
  }
  return -1
}
`,
    ts: `function primeiraRepetida(senhas: number[]): number {
  const vistas = new Set<number>()
  for (const senha of senhas) {
    if (vistas.has(senha)) return senha
    vistas.add(senha)
  }
  return -1
}
`,
    py: `def primeiraRepetida(senhas):
    vistas = set()
    for senha in senhas:
        if senha in vistas:
            return senha
        vistas.add(senha)
    return -1
`,
  },
}
