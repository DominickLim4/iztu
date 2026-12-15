import type { BankChallenge } from '@/features/interview/bank/format'

/** 'm0007': names that sort in the same order as their numbers. */
const materia = (numero: number) => `m${String(numero).padStart(4, '0')}`

export const gradeDeMaterias: BankChallenge = {
  id: 'd-grade-de-materias',
  origem: 'iztu',
  difficulty: 'medium',
  title: 'Grade de matérias',
  statement: `Um curso técnico tem matérias com pré-requisitos: cada par \`[antes, depois]\` diz que \`antes\` precisa ser cursada antes de \`depois\`. Escreva \`ordemDasMaterias(materias, requisitos)\`, que devolve uma ordem para cursar **todas** as matérias respeitando os pré-requisitos.

Para a resposta ser única: sempre que mais de uma matéria puder ser a próxima, escolha a que vem primeiro em ordem alfabética (os nomes são em minúsculas, sem acento). Se os pré-requisitos formarem um ciclo e não houver ordem possível, devolva a lista vazia.`,
  entry: 'ordemDasMaterias',
  params: ['materias', 'requisitos'],
  examples: 2,
  cases: [
    {
      args: [
        ['calculo', 'algebra', 'fisica'],
        [
          ['calculo', 'fisica'],
          ['algebra', 'fisica'],
        ],
      ],
      expected: ['algebra', 'calculo', 'fisica'],
    },
    {
      args: [
        ['banco', 'web', 'logica', 'prog'],
        [
          ['logica', 'prog'],
          ['prog', 'web'],
          ['banco', 'web'],
        ],
      ],
      expected: ['banco', 'logica', 'prog', 'web'],
    },
    { args: [[], []], expected: [] },
    { args: [['redes'], []], expected: ['redes'] },
    { args: [['c', 'b', 'a'], []], expected: ['a', 'b', 'c'] },
    {
      args: [
        ['a', 'b'],
        [
          ['a', 'b'],
          ['b', 'a'],
        ],
      ],
      expected: [],
    },
    {
      args: [
        ['x', 'y', 'z'],
        [
          ['z', 'y'],
          ['y', 'x'],
        ],
      ],
      expected: ['z', 'y', 'x'],
    },
    {
      args: [
        ['a', 'b', 'c'],
        [
          ['a', 'b'],
          ['b', 'c'],
          ['c', 'b'],
        ],
      ],
      expected: [],
    },
    {
      args: [
        ['d', 'c', 'b', 'a'],
        [
          ['d', 'a'],
          ['c', 'a'],
          ['b', 'a'],
          ['d', 'b'],
        ],
      ],
      expected: ['c', 'd', 'b', 'a'],
    },
    {
      args: [
        Array.from({ length: 1000 }, (_, i) => materia(i)),
        Array.from({ length: 999 }, (_, i) => [materia(i + 1), materia(i)]),
      ],
      expected: Array.from({ length: 1000 }, (_, k) => materia(999 - k)),
    },
  ],
  starter: {
    js: `function ordemDasMaterias(materias, requisitos) {
  // Seu código aqui
  return []
}
`,
    ts: `function ordemDasMaterias(materias: string[], requisitos: [string, string][]): string[] {
  // Seu código aqui
  return []
}
`,
    py: `def ordemDasMaterias(materias, requisitos):
    # Seu código aqui
    return []
`,
  },
  solution: {
    js: `function ordemDasMaterias(materias, requisitos) {
  const faltam = new Map(materias.map((nome) => [nome, 0]))
  const libera = new Map(materias.map((nome) => [nome, []]))
  for (const [antes, depois] of requisitos) {
    libera.get(antes).push(depois)
    faltam.set(depois, faltam.get(depois) + 1)
  }
  // Heap de nomes: a próxima disponível é sempre a menor em ordem alfabética.
  const prontas = []
  const sobe = (nome) => {
    prontas.push(nome)
    let i = prontas.length - 1
    while (i > 0 && prontas[i] < prontas[(i - 1) >> 1]) {
      const pai = (i - 1) >> 1
      ;[prontas[i], prontas[pai]] = [prontas[pai], prontas[i]]
      i = pai
    }
  }
  const tira = () => {
    const topo = prontas[0]
    const ultimo = prontas.pop()
    if (prontas.length > 0) {
      prontas[0] = ultimo
      let i = 0
      for (;;) {
        let menor = i
        for (const filho of [2 * i + 1, 2 * i + 2]) {
          if (filho < prontas.length && prontas[filho] < prontas[menor]) menor = filho
        }
        if (menor === i) break
        ;[prontas[i], prontas[menor]] = [prontas[menor], prontas[i]]
        i = menor
      }
    }
    return topo
  }
  for (const [nome, quantos] of faltam) if (quantos === 0) sobe(nome)
  const ordem = []
  while (prontas.length > 0) {
    const nome = tira()
    ordem.push(nome)
    for (const proxima of libera.get(nome)) {
      faltam.set(proxima, faltam.get(proxima) - 1)
      if (faltam.get(proxima) === 0) sobe(proxima)
    }
  }
  return ordem.length === materias.length ? ordem : []
}
`,
    ts: `function ordemDasMaterias(materias: string[], requisitos: [string, string][]): string[] {
  const faltam = new Map<string, number>(materias.map((nome) => [nome, 0]))
  const libera = new Map<string, string[]>(materias.map((nome) => [nome, []]))
  for (const [antes, depois] of requisitos) {
    libera.get(antes)?.push(depois)
    faltam.set(depois, (faltam.get(depois) ?? 0) + 1)
  }
  // Heap de nomes: a próxima disponível é sempre a menor em ordem alfabética.
  const prontas: string[] = []
  const sobe = (nome: string): void => {
    prontas.push(nome)
    let i = prontas.length - 1
    while (i > 0 && prontas[i] < prontas[(i - 1) >> 1]) {
      const pai = (i - 1) >> 1
      ;[prontas[i], prontas[pai]] = [prontas[pai], prontas[i]]
      i = pai
    }
  }
  const tira = (): string => {
    const topo = prontas[0]
    const ultimo = prontas.pop() as string
    if (prontas.length > 0) {
      prontas[0] = ultimo
      let i = 0
      for (;;) {
        let menor = i
        for (const filho of [2 * i + 1, 2 * i + 2]) {
          if (filho < prontas.length && prontas[filho] < prontas[menor]) menor = filho
        }
        if (menor === i) break
        ;[prontas[i], prontas[menor]] = [prontas[menor], prontas[i]]
        i = menor
      }
    }
    return topo
  }
  for (const [nome, quantos] of faltam) if (quantos === 0) sobe(nome)
  const ordem: string[] = []
  while (prontas.length > 0) {
    const nome = tira()
    ordem.push(nome)
    for (const proxima of libera.get(nome) ?? []) {
      const resta = (faltam.get(proxima) ?? 0) - 1
      faltam.set(proxima, resta)
      if (resta === 0) sobe(proxima)
    }
  }
  return ordem.length === materias.length ? ordem : []
}
`,
    py: `import heapq

def ordemDasMaterias(materias, requisitos):
    faltam = {nome: 0 for nome in materias}
    libera = {nome: [] for nome in materias}
    for antes, depois in requisitos:
        libera[antes].append(depois)
        faltam[depois] += 1
    # Heap de nomes: a próxima disponível é sempre a menor em ordem alfabética.
    prontas = [nome for nome, quantos in faltam.items() if quantos == 0]
    heapq.heapify(prontas)
    ordem = []
    while prontas:
        nome = heapq.heappop(prontas)
        ordem.append(nome)
        for proxima in libera[nome]:
            faltam[proxima] -= 1
            if faltam[proxima] == 0:
                heapq.heappush(prontas, proxima)
    return ordem if len(ordem) == len(materias) else []
`,
  },
}
