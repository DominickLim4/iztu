import type { BankChallenge } from '@/features/interview/bank/format'

export const sinaisEquilibrados: BankChallenge = {
  id: 'd-sinais-equilibrados',
  origem: 'iztu',
  difficulty: 'medium',
  title: 'Sinais equilibrados',
  statement: `Um editor de código quer avisar quando os sinais de abrir e fechar não combinam. Escreva \`estaEquilibrado(codigo)\`, que devolve \`true\` quando cada \`(\`, \`[\` e \`{\` é fechado pelo seu par, na ordem certa, e nenhum sinal de fechar sobra; e \`false\` em qualquer outro caso.

Os outros caracteres do texto não contam. O texto vazio está equilibrado.`,
  entry: 'estaEquilibrado',
  params: ['codigo'],
  examples: 2,
  cases: [
    { args: ['(a[b]{c})'], expected: true },
    { args: ['([)]'], expected: false },
    { args: [''], expected: true },
    { args: ['(('], expected: false },
    { args: ['{[()()]}'], expected: true },
    { args: ['x)'], expected: false },
    { args: ['(]'], expected: false },
    { args: ['f(x) = [1, {2}]'], expected: true },
  ],
  starter: {
    js: `function estaEquilibrado(codigo) {
  // Seu código aqui
  return false
}
`,
    ts: `function estaEquilibrado(codigo: string): boolean {
  // Seu código aqui
  return false
}
`,
    py: `def estaEquilibrado(codigo):
    # Seu código aqui
    return False
`,
  },
  solution: {
    js: `function estaEquilibrado(codigo) {
  const par = { ')': '(', ']': '[', '}': '{' }
  const abertos = []
  for (const sinal of codigo) {
    if (sinal === '(' || sinal === '[' || sinal === '{') abertos.push(sinal)
    else if (sinal in par) {
      if (abertos.pop() !== par[sinal]) return false
    }
  }
  return abertos.length === 0
}
`,
    ts: `function estaEquilibrado(codigo: string): boolean {
  const par: Record<string, string> = { ')': '(', ']': '[', '}': '{' }
  const abertos: string[] = []
  for (const sinal of codigo) {
    if (sinal === '(' || sinal === '[' || sinal === '{') abertos.push(sinal)
    else if (sinal in par) {
      if (abertos.pop() !== par[sinal]) return false
    }
  }
  return abertos.length === 0
}
`,
    py: `def estaEquilibrado(codigo):
    par = {")": "(", "]": "[", "}": "{"}
    abertos = []
    for sinal in codigo:
        if sinal in "([{":
            abertos.append(sinal)
        elif sinal in par:
            if not abertos or abertos.pop() != par[sinal]:
                return False
    return not abertos
`,
  },
}
