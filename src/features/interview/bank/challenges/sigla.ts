import type { BankChallenge } from '@/features/interview/bank/format'

export const sigla: BankChallenge = {
  id: 'd-sigla',
  origem: 'iztu',
  difficulty: 'easy',
  title: 'Sigla do órgão público',
  statement: `Escreva \`sigla(nome)\`, que monta a sigla de um nome: a **primeira letra de cada palavra, em maiúscula**, pulando as palavras de ligação \`de\`, \`da\`, \`do\`, \`das\`, \`dos\` e \`e\` quando escritas assim, em minúsculas. Escritas com maiúscula, elas contam como qualquer outra palavra.

As palavras vêm separadas por um espaço. Um nome vazio, ou só com palavras de ligação, dá a sigla vazia \`""\`.`,
  entry: 'sigla',
  params: ['nome'],
  examples: 2,
  cases: [
    { args: ['Instituto Brasileiro de Geografia e Estatística'], expected: 'IBGE' },
    { args: ['Universidade de São Paulo'], expected: 'USP' },
    { args: [''], expected: '' },
    { args: ['banco'], expected: 'B' },
    { args: ['Secretaria da Fazenda do Estado'], expected: 'SFE' },
    { args: ['De Olho no Bairro'], expected: 'DONB' },
    { args: ['companhia de entregas rápidas'], expected: 'CER' },
    { args: ['e'], expected: '' },
    { args: ['Associação dos Amigos das Praças'], expected: 'AAP' },
    {
      args: [Array.from({ length: 500 }, () => 'casa de pedra').join(' ')],
      expected: 'CP'.repeat(500),
    },
  ],
  starter: {
    js: `function sigla(nome) {
  // Seu código aqui
  return ""
}
`,
    ts: `function sigla(nome: string): string {
  // Seu código aqui
  return ""
}
`,
    py: `def sigla(nome):
    # Seu código aqui
    return ""
`,
  },
  solution: {
    js: `const LIGACAO = new Set(["de", "da", "do", "das", "dos", "e"])

function sigla(nome) {
  return nome
    .split(" ")
    .filter((palavra) => palavra !== "" && !LIGACAO.has(palavra))
    .map((palavra) => palavra[0].toUpperCase())
    .join("")
}
`,
    ts: `const LIGACAO = new Set(["de", "da", "do", "das", "dos", "e"])

function sigla(nome: string): string {
  return nome
    .split(" ")
    .filter((palavra) => palavra !== "" && !LIGACAO.has(palavra))
    .map((palavra) => palavra[0].toUpperCase())
    .join("")
}
`,
    py: `LIGACAO = {"de", "da", "do", "das", "dos", "e"}

def sigla(nome):
    return "".join(palavra[0].upper() for palavra in nome.split() if palavra not in LIGACAO)
`,
  },
}
