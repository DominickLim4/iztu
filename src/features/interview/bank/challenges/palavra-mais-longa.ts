import type { BankChallenge } from '@/features/interview/bank/format'

export const palavraMaisLonga: BankChallenge = {
  id: 'd-palavra-mais-longa',
  origem: 'iztu',
  difficulty: 'easy',
  title: 'Palavra mais longa da placa',
  statement: `O pintor de placas cobra pela palavra mais comprida. Escreva \`palavraMaisLonga(frase)\`, que devolve a **palavra com mais letras** da frase.

As palavras são separadas por um ou mais espaços, e pode haver espaços no começo e no fim. Em caso de empate, vale a que aparece primeiro. Uma frase sem palavras devolve o texto vazio \`""\`.`,
  entry: 'palavraMaisLonga',
  params: ['frase'],
  examples: 2,
  cases: [
    { args: ['pão de queijo quentinho'], expected: 'quentinho' },
    { args: ['mar  céu  rio'], expected: 'mar' },
    { args: [''], expected: '' },
    { args: ['sol'], expected: 'sol' },
    { args: ['  feira   livre  '], expected: 'feira' },
    { args: ['abacaxi banana maracujá'], expected: 'maracujá' },
    { args: ['   '], expected: '' },
    {
      args: [
        Array.from({ length: 2000 }, (_, i) => (i === 1500 ? 'paralelepipedo' : 'casa')).join(' '),
      ],
      expected: 'paralelepipedo',
    },
  ],
  starter: {
    js: `function palavraMaisLonga(frase) {
  // Seu código aqui
  return ""
}
`,
    ts: `function palavraMaisLonga(frase: string): string {
  // Seu código aqui
  return ""
}
`,
    py: `def palavraMaisLonga(frase):
    # Seu código aqui
    return ""
`,
  },
  solution: {
    js: `function palavraMaisLonga(frase) {
  let maior = ""
  for (const palavra of frase.split(" ")) {
    if (palavra.length > maior.length) maior = palavra
  }
  return maior
}
`,
    ts: `function palavraMaisLonga(frase: string): string {
  let maior = ""
  for (const palavra of frase.split(" ")) {
    if (palavra.length > maior.length) maior = palavra
  }
  return maior
}
`,
    py: `def palavraMaisLonga(frase):
    return max(frase.split(), key=len, default="")
`,
  },
}
