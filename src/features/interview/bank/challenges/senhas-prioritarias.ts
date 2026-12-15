import type { BankChallenge } from '@/features/interview/bank/format'

export const senhasPrioritarias: BankChallenge = {
  id: 'd-senhas-prioritarias',
  origem: 'iztu',
  difficulty: 'medium',
  title: 'Atendimento por prioridade',
  statement: `No guichê do cartório, cada evento é um texto: \`"chega <nome> <prioridade>"\` põe uma pessoa na espera, com uma prioridade inteira de 0 a 9; \`"atende"\` chama quem está esperando com a **maior prioridade** e, entre prioridades iguais, quem chegou primeiro. Um \`"atende"\` sem ninguém esperando não faz nada.

Escreva \`ordemDeAtendimento(eventos)\`, que devolve os nomes na ordem em que foram atendidos. Os nomes não se repetem. Podem ser milhares de eventos: procurar na espera inteira a cada chamada fica lento.`,
  entry: 'ordemDeAtendimento',
  params: ['eventos'],
  examples: 2,
  cases: [
    {
      args: [['chega ana 1', 'chega bia 3', 'atende', 'chega caio 3', 'atende', 'atende']],
      expected: ['bia', 'caio', 'ana'],
    },
    {
      args: [['chega rui 2', 'chega leo 2', 'atende', 'atende', 'atende']],
      expected: ['rui', 'leo'],
    },
    { args: [[]], expected: [] },
    { args: [['atende']], expected: [] },
    { args: [['chega ze 0']], expected: [] },
    {
      args: [
        [
          'chega a 0',
          'chega b 5',
          'chega c 5',
          'atende',
          'chega d 9',
          'atende',
          'atende',
          'atende',
        ],
      ],
      expected: ['b', 'd', 'c', 'a'],
    },
    {
      args: [
        [
          ...Array.from({ length: 2000 }, (_, i) => `chega p${String(i)} ${String(i % 5)}`),
          ...Array.from({ length: 2000 }, () => 'atende'),
        ],
      ],
      expected: [4, 3, 2, 1, 0].flatMap((prioridade) =>
        Array.from({ length: 400 }, (_, k) => `p${String(5 * k + prioridade)}`),
      ),
    },
  ],
  starter: {
    js: `function ordemDeAtendimento(eventos) {
  // Seu código aqui
  return []
}
`,
    ts: `function ordemDeAtendimento(eventos: string[]): string[] {
  // Seu código aqui
  return []
}
`,
    py: `def ordemDeAtendimento(eventos):
    # Seu código aqui
    return []
`,
  },
  solution: {
    js: `// Um heap de [prioridade, chegada, nome]: no topo, a maior prioridade e, nela, a chegada mais antiga.
function vemAntes(a, b) {
  return a[0] !== b[0] ? a[0] > b[0] : a[1] < b[1]
}

function ordemDeAtendimento(eventos) {
  const heap = []
  const atendidos = []
  let chegada = 0
  const troca = (i, j) => {
    const guardado = heap[i]
    heap[i] = heap[j]
    heap[j] = guardado
  }
  for (const evento of eventos) {
    const partes = evento.split(" ")
    if (partes[0] === "chega") {
      heap.push([Number(partes[2]), chegada++, partes[1]])
      let i = heap.length - 1
      while (i > 0 && vemAntes(heap[i], heap[(i - 1) >> 1])) {
        troca(i, (i - 1) >> 1)
        i = (i - 1) >> 1
      }
    } else if (heap.length > 0) {
      atendidos.push(heap[0][2])
      const ultimo = heap.pop()
      if (heap.length > 0) {
        heap[0] = ultimo
        let i = 0
        for (;;) {
          let melhor = i
          for (const filho of [2 * i + 1, 2 * i + 2]) {
            if (filho < heap.length && vemAntes(heap[filho], heap[melhor])) melhor = filho
          }
          if (melhor === i) break
          troca(i, melhor)
          i = melhor
        }
      }
    }
  }
  return atendidos
}
`,
    ts: `type Espera = [prioridade: number, chegada: number, nome: string]

// Um heap de esperas: no topo, a maior prioridade e, nela, a chegada mais antiga.
function vemAntes(a: Espera, b: Espera): boolean {
  return a[0] !== b[0] ? a[0] > b[0] : a[1] < b[1]
}

function ordemDeAtendimento(eventos: string[]): string[] {
  const heap: Espera[] = []
  const atendidos: string[] = []
  let chegada = 0
  const troca = (i: number, j: number): void => {
    const guardado = heap[i]
    heap[i] = heap[j]
    heap[j] = guardado
  }
  for (const evento of eventos) {
    const partes = evento.split(" ")
    if (partes[0] === "chega") {
      heap.push([Number(partes[2]), chegada++, partes[1]])
      let i = heap.length - 1
      while (i > 0 && vemAntes(heap[i], heap[(i - 1) >> 1])) {
        troca(i, (i - 1) >> 1)
        i = (i - 1) >> 1
      }
    } else if (heap.length > 0) {
      atendidos.push(heap[0][2])
      const ultimo = heap.pop() as Espera
      if (heap.length > 0) {
        heap[0] = ultimo
        let i = 0
        for (;;) {
          let melhor = i
          for (const filho of [2 * i + 1, 2 * i + 2]) {
            if (filho < heap.length && vemAntes(heap[filho], heap[melhor])) melhor = filho
          }
          if (melhor === i) break
          troca(i, melhor)
          i = melhor
        }
      }
    }
  }
  return atendidos
}
`,
    py: `import heapq

def ordemDeAtendimento(eventos):
    espera = []
    atendidos = []
    for chegada, evento in enumerate(eventos):
        partes = evento.split()
        if partes[0] == "chega":
            # heapq tira o menor: prioridade negativa põe a maior no topo
            heapq.heappush(espera, (-int(partes[2]), chegada, partes[1]))
        elif espera:
            atendidos.append(heapq.heappop(espera)[2])
    return atendidos
`,
  },
}
