import type { BankChallenge } from '@/features/interview/bank/format'

export const textoEspelhado: BankChallenge = {
  id: 'd-texto-espelhado',
  origem: 'iztu',
  difficulty: 'easy',
  title: 'Texto espelhado',
  statement: `Uma frase é **espelhada** quando, tirando os espaços e sem diferença entre maiúsculas e minúsculas, ela se lê igual de trás para a frente.

Escreva \`ehEspelhado(texto)\`, que devolve \`true\` quando a frase é espelhada e \`false\` quando não é. Só aparecem letras sem acento e espaços. O texto vazio é espelhado.`,
  entry: 'ehEspelhado',
  params: ['texto'],
  examples: 2,
  cases: [
    { args: ['Ame a ema'], expected: true },
    { args: ['Iztu'], expected: false },
    { args: [''], expected: true },
    { args: ['x'], expected: true },
    { args: ['Roma me tem amor'], expected: true },
    { args: ['ab ba c'], expected: false },
    { args: ['A sacada da casa'], expected: true },
    { args: ['Ab'], expected: false },
  ],
  starter: {
    js: `function ehEspelhado(texto) {
  // Seu código aqui
  return false
}
`,
    ts: `function ehEspelhado(texto: string): boolean {
  // Seu código aqui
  return false
}
`,
    py: `def ehEspelhado(texto):
    # Seu código aqui
    return False
`,
  },
  solution: {
    js: `function ehEspelhado(texto) {
  const letras = texto.toLowerCase().split(' ').join('')
  let inicio = 0
  let fim = letras.length - 1
  while (inicio < fim) {
    if (letras[inicio] !== letras[fim]) return false
    inicio++
    fim--
  }
  return true
}
`,
    ts: `function ehEspelhado(texto: string): boolean {
  const letras = texto.toLowerCase().split(' ').join('')
  let inicio = 0
  let fim = letras.length - 1
  while (inicio < fim) {
    if (letras[inicio] !== letras[fim]) return false
    inicio++
    fim--
  }
  return true
}
`,
    py: `def ehEspelhado(texto):
    letras = texto.lower().replace(" ", "")
    return letras == letras[::-1]
`,
  },
}
