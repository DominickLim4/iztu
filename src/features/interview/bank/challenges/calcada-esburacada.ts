import type { BankChallenge } from '@/features/interview/bank/format'

export const calcadaEsburacada: BankChallenge = {
  id: 'd-calcada-esburacada',
  origem: 'iztu',
  difficulty: 'easy',
  title: 'Calçada esburacada',
  statement: `A prefeitura mapeou uma calçada em quadrados: o mapa é uma lista de linhas de texto, todas do mesmo tamanho, em que \`.\` é piso bom e \`B\` é buraco. Um quadrado de piso bom fica **em alerta** quando tem um buraco logo acima, abaixo, à esquerda ou à direita (diagonal não conta).

Escreva \`casasEmAlerta(mapa)\`, que devolve quantos quadrados de piso bom estão em alerta. Um mapa vazio tem 0.`,
  entry: 'casasEmAlerta',
  params: ['mapa'],
  examples: 2,
  cases: [
    { args: [['...', '.B.', '...']], expected: 4 },
    { args: [['B...B']], expected: 2 },
    { args: [[]], expected: 0 },
    { args: [['B']], expected: 0 },
    { args: [['.']], expected: 0 },
    { args: [['BB', 'BB']], expected: 0 },
    { args: [['.B', '..']], expected: 2 },
    { args: [['.B.', '...', '.B.']], expected: 5 },
    { args: [['....', '....', '....']], expected: 0 },
    { args: [Array.from({ length: 100 }, () => 'B.'.repeat(50))], expected: 5000 },
  ],
  starter: {
    js: `function casasEmAlerta(mapa) {
  // Seu código aqui
  return 0
}
`,
    ts: `function casasEmAlerta(mapa: string[]): number {
  // Seu código aqui
  return 0
}
`,
    py: `def casasEmAlerta(mapa):
    # Seu código aqui
    return 0
`,
  },
  solution: {
    js: `function casasEmAlerta(mapa) {
  const buraco = (l, c) => l >= 0 && l < mapa.length && c >= 0 && c < mapa[l].length && mapa[l][c] === "B"
  let alerta = 0
  for (let l = 0; l < mapa.length; l++) {
    for (let c = 0; c < mapa[l].length; c++) {
      if (mapa[l][c] !== ".") continue
      if (buraco(l - 1, c) || buraco(l + 1, c) || buraco(l, c - 1) || buraco(l, c + 1)) alerta++
    }
  }
  return alerta
}
`,
    ts: `function casasEmAlerta(mapa: string[]): number {
  const buraco = (l: number, c: number): boolean =>
    l >= 0 && l < mapa.length && c >= 0 && c < mapa[l].length && mapa[l][c] === "B"
  let alerta = 0
  for (let l = 0; l < mapa.length; l++) {
    for (let c = 0; c < mapa[l].length; c++) {
      if (mapa[l][c] !== ".") continue
      if (buraco(l - 1, c) || buraco(l + 1, c) || buraco(l, c - 1) || buraco(l, c + 1)) alerta++
    }
  }
  return alerta
}
`,
    py: `def casasEmAlerta(mapa):
    def buraco(l, c):
        return 0 <= l < len(mapa) and 0 <= c < len(mapa[l]) and mapa[l][c] == "B"

    alerta = 0
    for l, linha in enumerate(mapa):
        for c, quadrado in enumerate(linha):
            if quadrado == "." and (buraco(l - 1, c) or buraco(l + 1, c) or buraco(l, c - 1) or buraco(l, c + 1)):
                alerta += 1
    return alerta
`,
  },
}
