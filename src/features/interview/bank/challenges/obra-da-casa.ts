import type { BankChallenge } from '@/features/interview/bank/format'

export const obraDaCasa: BankChallenge = {
  id: 'd-obra-da-casa',
  origem: 'iztu',
  difficulty: 'hard',
  title: 'Prazo da obra',
  statement: `A reforma da casa tem etapas numeradas de 0 a n - 1; \`duracoes[i]\` é quantos dias a etapa \`i\` leva. Cada par \`[antes, depois]\` de \`dependencias\` diz que \`depois\` só pode começar quando \`antes\` terminar. A empreiteira tem gente de sobra: etapas sem dependência entre si andam ao mesmo tempo.

Escreva \`tempoDaObra(duracoes, dependencias)\`, que devolve o **menor número de dias** para terminar tudo. Sem etapas, são 0 dias. Se as dependências formarem um ciclo (a obra nunca termina), devolva \`-1\`. Um par pode aparecer repetido.`,
  entry: 'tempoDaObra',
  params: ['duracoes', 'dependencias'],
  examples: 2,
  cases: [
    {
      args: [
        [3, 2, 5, 1],
        [
          [0, 1],
          [0, 2],
          [1, 3],
          [2, 3],
        ],
      ],
      expected: 9,
    },
    {
      args: [
        [1, 1],
        [
          [0, 1],
          [1, 0],
        ],
      ],
      expected: -1,
    },
    { args: [[], []], expected: 0 },
    { args: [[7], []], expected: 7 },
    { args: [[4, 4], []], expected: 4 },
    {
      args: [
        [2, 3, 4],
        [
          [0, 1],
          [1, 2],
        ],
      ],
      expected: 9,
    },
    {
      args: [
        [5, 1, 1, 1],
        [
          [1, 2],
          [2, 3],
        ],
      ],
      expected: 5,
    },
    {
      args: [
        [1, 2, 3],
        [
          [0, 2],
          [0, 2],
          [1, 2],
        ],
      ],
      expected: 5,
    },
    { args: [[2, 2, 2], [[0, 0]]], expected: -1 },
    {
      args: [
        [1, 1, 1, 1],
        [
          [0, 1],
          [1, 2],
          [2, 1],
          [0, 3],
        ],
      ],
      expected: -1,
    },
    {
      args: [
        Array.from({ length: 5000 }, () => 1),
        Array.from({ length: 4999 }, (_, i) => [i, i + 1]),
      ],
      expected: 5000,
    },
    {
      args: [
        Array.from({ length: 5000 }, (_, i) => (i % 10) + 1),
        Array.from({ length: 4999 }, (_, i) => [0, i + 1]),
      ],
      expected: 11,
    },
  ],
  starter: {
    js: `function tempoDaObra(duracoes, dependencias) {
  // Seu código aqui
  return 0
}
`,
    ts: `function tempoDaObra(duracoes: number[], dependencias: [number, number][]): number {
  // Seu código aqui
  return 0
}
`,
    py: `def tempoDaObra(duracoes, dependencias):
    # Seu código aqui
    return 0
`,
  },
  solution: {
    js: `function tempoDaObra(duracoes, dependencias) {
  const n = duracoes.length
  const faltam = new Array(n).fill(0)
  const libera = Array.from({ length: n }, () => [])
  for (const [antes, depois] of dependencias) {
    libera[antes].push(depois)
    faltam[depois]++
  }
  // Ordem topológica: uma etapa começa quando a última de que depende termina.
  const comeco = new Array(n).fill(0)
  const prontas = []
  for (let i = 0; i < n; i++) if (faltam[i] === 0) prontas.push(i)
  let feitas = 0
  let fimDaObra = 0
  while (prontas.length > 0) {
    const etapa = prontas.pop()
    feitas++
    const fim = comeco[etapa] + duracoes[etapa]
    fimDaObra = Math.max(fimDaObra, fim)
    for (const proxima of libera[etapa]) {
      comeco[proxima] = Math.max(comeco[proxima], fim)
      if (--faltam[proxima] === 0) prontas.push(proxima)
    }
  }
  return feitas === n ? fimDaObra : -1
}
`,
    ts: `function tempoDaObra(duracoes: number[], dependencias: [number, number][]): number {
  const n = duracoes.length
  const faltam: number[] = new Array<number>(n).fill(0)
  const libera: number[][] = Array.from({ length: n }, () => [])
  for (const [antes, depois] of dependencias) {
    libera[antes].push(depois)
    faltam[depois]++
  }
  // Ordem topológica: uma etapa começa quando a última de que depende termina.
  const comeco: number[] = new Array<number>(n).fill(0)
  const prontas: number[] = []
  for (let i = 0; i < n; i++) if (faltam[i] === 0) prontas.push(i)
  let feitas = 0
  let fimDaObra = 0
  while (prontas.length > 0) {
    const etapa = prontas.pop() as number
    feitas++
    const fim = comeco[etapa] + duracoes[etapa]
    fimDaObra = Math.max(fimDaObra, fim)
    for (const proxima of libera[etapa]) {
      comeco[proxima] = Math.max(comeco[proxima], fim)
      if (--faltam[proxima] === 0) prontas.push(proxima)
    }
  }
  return feitas === n ? fimDaObra : -1
}
`,
    py: `def tempoDaObra(duracoes, dependencias):
    n = len(duracoes)
    faltam = [0] * n
    libera = [[] for _ in range(n)]
    for antes, depois in dependencias:
        libera[antes].append(depois)
        faltam[depois] += 1
    # Ordem topológica: uma etapa começa quando a última de que depende termina.
    comeco = [0] * n
    prontas = [i for i in range(n) if faltam[i] == 0]
    feitas = fim_da_obra = 0
    while prontas:
        etapa = prontas.pop()
        feitas += 1
        fim = comeco[etapa] + duracoes[etapa]
        fim_da_obra = max(fim_da_obra, fim)
        for proxima in libera[etapa]:
            comeco[proxima] = max(comeco[proxima], fim)
            faltam[proxima] -= 1
            if faltam[proxima] == 0:
                prontas.append(proxima)
    return fim_da_obra if feitas == n else -1
`,
  },
}
