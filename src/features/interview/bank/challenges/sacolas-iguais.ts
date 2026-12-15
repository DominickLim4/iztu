import type { BankChallenge } from '@/features/interview/bank/format'

export const sacolasIguais: BankChallenge = {
  id: 'd-sacolas-iguais',
  origem: 'iztu',
  difficulty: 'hard',
  title: 'Sacolas do mesmo peso',
  statement: `Na volta da feira, as compras precisam ir em \`sacolas\` sacolas com **exatamente o mesmo peso**, para ninguém carregar mais que os outros. \`pesos\` traz o peso de cada item (inteiros positivos, no máximo 16 itens); todo item vai em alguma sacola e nenhuma sacola fica vazia.

Escreva \`divideEmSacolas(pesos, sacolas)\`, que devolve \`true\` quando dá para dividir assim e \`false\` quando não dá. \`sacolas\` vale pelo menos 1.`,
  entry: 'divideEmSacolas',
  params: ['pesos', 'sacolas'],
  examples: 2,
  cases: [
    { args: [[5, 1, 4, 2, 3, 3], 3], expected: true },
    { args: [[7, 3, 2, 2, 2], 2], expected: false },
    { args: [[], 1], expected: false },
    { args: [[10], 1], expected: true },
    { args: [[1, 1, 1, 1], 4], expected: true },
    { args: [[3, 3], 3], expected: false },
    { args: [[6, 2, 4, 3, 3, 2], 3], expected: false },
    { args: [[2, 2, 2, 2, 3, 3], 2], expected: true },
    { args: [[8, 6, 5, 5, 4, 2], 3], expected: true },
    { args: [[9, 5, 4, 3, 3], 2], expected: true },
    { args: [[9, 6, 3, 3, 3], 3], expected: false },
    { args: [[4, 4, 4, 3, 3, 3, 3], 3], expected: false },
    { args: [Array.from({ length: 16 }, () => 5), 4], expected: true },
    { args: [[...Array.from({ length: 15 }, () => 4), 6], 2], expected: false },
    { args: [[...Array.from({ length: 12 }, (_, i) => i + 1), 3, 4, 5, 6], 8], expected: true },
    { args: [[...Array.from({ length: 12 }, (_, i) => i + 1), 3, 4, 5, 6], 6], expected: true },
  ],
  starter: {
    js: `function divideEmSacolas(pesos, sacolas) {
  // Seu código aqui
  return false
}
`,
    ts: `function divideEmSacolas(pesos: number[], sacolas: number): boolean {
  // Seu código aqui
  return false
}
`,
    py: `def divideEmSacolas(pesos, sacolas):
    # Seu código aqui
    return False
`,
  },
  solution: {
    js: `function divideEmSacolas(pesos, sacolas) {
  const total = pesos.reduce((soma, peso) => soma + peso, 0)
  if (pesos.length < sacolas || total % sacolas !== 0) return false
  const alvo = total / sacolas
  const itens = [...pesos].sort((a, b) => b - a)
  if (itens[0] > alvo) return false
  const todos = (1 << itens.length) - 1
  // Enche uma sacola por vez. Os itens usados (uma máscara de bits) dizem quanto já há na sacola
  // aberta, então uma máscara que já falhou falha de novo.
  const falhou = new Set()
  const tenta = (usados, naSacola) => {
    if (usados === todos) return true
    if (falhou.has(usados)) return false
    let anterior = -1
    for (let i = 0; i < itens.length; i++) {
      if (usados & (1 << i) || itens[i] === anterior || naSacola + itens[i] > alvo) continue
      if (tenta(usados | (1 << i), (naSacola + itens[i]) % alvo)) return true
      anterior = itens[i]
      if (naSacola === 0) break // o maior item que sobrou não abre nenhuma sacola: não tem jeito
    }
    falhou.add(usados)
    return false
  }
  return tenta(0, 0)
}
`,
    ts: `function divideEmSacolas(pesos: number[], sacolas: number): boolean {
  const total = pesos.reduce((soma, peso) => soma + peso, 0)
  if (pesos.length < sacolas || total % sacolas !== 0) return false
  const alvo = total / sacolas
  const itens = [...pesos].sort((a, b) => b - a)
  if (itens[0] > alvo) return false
  const todos = (1 << itens.length) - 1
  // Enche uma sacola por vez. Os itens usados (uma máscara de bits) dizem quanto já há na sacola
  // aberta, então uma máscara que já falhou falha de novo.
  const falhou = new Set<number>()
  const tenta = (usados: number, naSacola: number): boolean => {
    if (usados === todos) return true
    if (falhou.has(usados)) return false
    let anterior = -1
    for (let i = 0; i < itens.length; i++) {
      if (usados & (1 << i) || itens[i] === anterior || naSacola + itens[i] > alvo) continue
      if (tenta(usados | (1 << i), (naSacola + itens[i]) % alvo)) return true
      anterior = itens[i]
      if (naSacola === 0) break // o maior item que sobrou não abre nenhuma sacola: não tem jeito
    }
    falhou.add(usados)
    return false
  }
  return tenta(0, 0)
}
`,
    py: `def divideEmSacolas(pesos, sacolas):
    total = sum(pesos)
    if len(pesos) < sacolas or total % sacolas != 0:
        return False
    alvo = total // sacolas
    itens = sorted(pesos, reverse=True)
    if itens[0] > alvo:
        return False
    todos = (1 << len(itens)) - 1
    # Enche uma sacola por vez. Os itens usados (uma máscara de bits) dizem quanto já há na sacola
    # aberta, então uma máscara que já falhou falha de novo.
    falhou = set()

    def tenta(usados, na_sacola):
        if usados == todos:
            return True
        if usados in falhou:
            return False
        anterior = -1
        for i, peso in enumerate(itens):
            if usados >> i & 1 or peso == anterior or na_sacola + peso > alvo:
                continue
            if tenta(usados | 1 << i, (na_sacola + peso) % alvo):
                return True
            anterior = peso
            if na_sacola == 0:
                break  # o maior item que sobrou não abre nenhuma sacola: não tem jeito
        falhou.add(usados)
        return False

    return tenta(0, 0)
`,
  },
}
