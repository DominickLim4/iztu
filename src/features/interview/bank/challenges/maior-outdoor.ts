import type { BankChallenge } from '@/features/interview/bank/format'

export const maiorOutdoor: BankChallenge = {
  id: 'd-maior-outdoor',
  origem: 'iztu',
  difficulty: 'hard',
  title: 'Maior outdoor na fachada',
  statement: `Uma agência quer pintar um painel retangular nas fachadas de prédios colados, lado a lado numa avenida. Cada prédio tem 1 de largura e \`alturas[i]\` de altura; o painel fica apoiado no chão, ocupa prédios seguidos e não pode passar do topo de nenhum deles.

Escreva \`maiorOutdoor(alturas)\`, que devolve a **maior área** possível do painel. As alturas são inteiros, nunca negativos; sem prédios, a área é 0. A avenida pode ter dezenas de milhares de prédios: testar todos os pares de começo e fim é lento demais.`,
  entry: 'maiorOutdoor',
  params: ['alturas'],
  examples: 2,
  cases: [
    { args: [[2, 4, 4, 1, 5]], expected: 8 },
    { args: [[2, 1, 2, 3, 1]], expected: 5 },
    { args: [[]], expected: 0 },
    { args: [[7]], expected: 7 },
    { args: [[3, 3, 3]], expected: 9 },
    { args: [[1, 2, 3, 4, 5]], expected: 9 },
    { args: [[5, 4, 3, 2, 1]], expected: 9 },
    { args: [[0, 0]], expected: 0 },
    { args: [[6, 1, 6]], expected: 6 },
    { args: [[1, 8, 7, 1, 3, 3, 3]], expected: 14 },
    { args: [Array.from({ length: 20000 }, () => 5)], expected: 100000 },
    { args: [Array.from({ length: 20000 }, (_, i) => i + 1)], expected: 100010000 },
  ],
  starter: {
    js: `function maiorOutdoor(alturas) {
  // Seu código aqui
  return 0
}
`,
    ts: `function maiorOutdoor(alturas: number[]): number {
  // Seu código aqui
  return 0
}
`,
    py: `def maiorOutdoor(alturas):
    # Seu código aqui
    return 0
`,
  },
  solution: {
    js: `function maiorOutdoor(alturas) {
  // A pilha guarda índices de alturas crescentes; quando chega um prédio mais baixo, cada um que
  // sai da pilha sabe até onde o painel com a sua altura se estende para os dois lados.
  const pilha = []
  let maior = 0
  for (let i = 0; i <= alturas.length; i++) {
    const altura = i < alturas.length ? alturas[i] : 0
    while (pilha.length > 0 && alturas[pilha[pilha.length - 1]] >= altura) {
      const topo = alturas[pilha.pop()]
      const esquerda = pilha.length > 0 ? pilha[pilha.length - 1] + 1 : 0
      maior = Math.max(maior, topo * (i - esquerda))
    }
    pilha.push(i)
  }
  return maior
}
`,
    ts: `function maiorOutdoor(alturas: number[]): number {
  // A pilha guarda índices de alturas crescentes; quando chega um prédio mais baixo, cada um que
  // sai da pilha sabe até onde o painel com a sua altura se estende para os dois lados.
  const pilha: number[] = []
  let maior = 0
  for (let i = 0; i <= alturas.length; i++) {
    const altura = i < alturas.length ? alturas[i] : 0
    while (pilha.length > 0 && alturas[pilha[pilha.length - 1]] >= altura) {
      const topo = alturas[pilha.pop() as number]
      const esquerda = pilha.length > 0 ? pilha[pilha.length - 1] + 1 : 0
      maior = Math.max(maior, topo * (i - esquerda))
    }
    pilha.push(i)
  }
  return maior
}
`,
    py: `def maiorOutdoor(alturas):
    # A pilha guarda índices de alturas crescentes; quando chega um prédio mais baixo, cada um que
    # sai da pilha sabe até onde o painel com a sua altura se estende para os dois lados.
    pilha = []
    maior = 0
    for i, altura in enumerate([*alturas, 0]):
        while pilha and alturas[pilha[-1]] >= altura:
            topo = alturas[pilha.pop()]
            esquerda = pilha[-1] + 1 if pilha else 0
            maior = max(maior, topo * (i - esquerda))
        pilha.append(i)
    return maior
`,
  },
}
