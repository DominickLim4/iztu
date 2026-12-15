import type { BankChallenge } from '@/features/interview/bank/format'

export const calculadoraDoCaixa: BankChallenge = {
  id: 'd-calculadora-do-caixa',
  origem: 'iztu',
  difficulty: 'hard',
  title: 'Calculadora do caixa',
  statement: `O sistema do caixa recebe contas digitadas como texto, com números inteiros não negativos, \`+\`, \`-\`, \`*\`, parênteses e espaços à vontade. Escreva \`calcular(expressao)\`, que devolve o **resultado** da conta, sem usar \`eval\` nem nada parecido.

A multiplicação vem antes da soma e da subtração; operações do mesmo nível vão da esquerda para a direita (\`10 - 4 - 3\` é 3). Um \`-\` pode aparecer sozinho onde se espera um número, para trocar o sinal: \`-5 + 2\`, \`-(2 + 3)\` e \`3 - -2\` valem. A expressão sempre está bem formada, e os resultados cabem com folga num inteiro.`,
  entry: 'calcular',
  params: ['expressao'],
  examples: 2,
  cases: [
    { args: ['2 + 3 * 4'], expected: 14 },
    { args: ['(2 + 3) * 4'], expected: 20 },
    { args: ['7'], expected: 7 },
    { args: ['10 - 4 - 3'], expected: 3 },
    { args: ['2 * (3 + (4 - 1)) * 2'], expected: 24 },
    { args: ['-5 + 2'], expected: -3 },
    { args: ['-(2 + 3) * 2'], expected: -10 },
    { args: ['3 - -2'], expected: 5 },
    { args: ['0 * 999 + 1'], expected: 1 },
    { args: ['  12*12  '], expected: 144 },
    { args: ['1 - (2 - (3 - 4))'], expected: -2 },
    { args: ['2*3+4*5-6'], expected: 20 },
    { args: ['100'], expected: 100 },
    { args: [Array.from({ length: 5000 }, () => '1').join(' + ')], expected: 5000 },
    { args: ['('.repeat(100) + '6 * 7' + ')'.repeat(100)], expected: 42 },
  ],
  starter: {
    js: `function calcular(expressao) {
  // Seu código aqui
  return 0
}
`,
    ts: `function calcular(expressao: string): number {
  // Seu código aqui
  return 0
}
`,
    py: `def calcular(expressao):
    # Seu código aqui
    return 0
`,
  },
  solution: {
    js: `function calcular(expressao) {
  const texto = expressao.replace(/\\s+/g, "")
  let i = 0
  // Descida recursiva: soma é uma sequência de produtos; produto, de fatores; fator, um número,
  // um parêntese ou um fator com o sinal trocado.
  const soma = () => {
    let valor = produto()
    while (texto[i] === "+" || texto[i] === "-") {
      const sinal = texto[i++]
      const direita = produto()
      valor = sinal === "+" ? valor + direita : valor - direita
    }
    return valor
  }
  const produto = () => {
    let valor = fator()
    while (texto[i] === "*") {
      i++
      valor *= fator()
    }
    return valor
  }
  const fator = () => {
    if (texto[i] === "-") {
      i++
      return -fator()
    }
    if (texto[i] === "(") {
      i++
      const valor = soma()
      i++ // o ")"
      return valor
    }
    const comeco = i
    while (i < texto.length && texto[i] >= "0" && texto[i] <= "9") i++
    return Number(texto.slice(comeco, i))
  }
  return soma()
}
`,
    ts: `function calcular(expressao: string): number {
  const texto = expressao.replace(/\\s+/g, "")
  let i = 0
  // Descida recursiva: soma é uma sequência de produtos; produto, de fatores; fator, um número,
  // um parêntese ou um fator com o sinal trocado.
  const soma = (): number => {
    let valor = produto()
    while (texto[i] === "+" || texto[i] === "-") {
      const sinal = texto[i++]
      const direita = produto()
      valor = sinal === "+" ? valor + direita : valor - direita
    }
    return valor
  }
  const produto = (): number => {
    let valor = fator()
    while (texto[i] === "*") {
      i++
      valor *= fator()
    }
    return valor
  }
  const fator = (): number => {
    if (texto[i] === "-") {
      i++
      return -fator()
    }
    if (texto[i] === "(") {
      i++
      const valor = soma()
      i++ // o ")"
      return valor
    }
    const comeco = i
    while (i < texto.length && texto[i] >= "0" && texto[i] <= "9") i++
    return Number(texto.slice(comeco, i))
  }
  return soma()
}
`,
    py: `def calcular(expressao):
    texto = "".join(expressao.split())
    i = 0

    # Descida recursiva: soma é uma sequência de produtos; produto, de fatores; fator, um número,
    # um parêntese ou um fator com o sinal trocado.
    def soma():
        nonlocal i
        valor = produto()
        while i < len(texto) and texto[i] in "+-":
            sinal = texto[i]
            i += 1
            direita = produto()
            valor = valor + direita if sinal == "+" else valor - direita
        return valor

    def produto():
        nonlocal i
        valor = fator()
        while i < len(texto) and texto[i] == "*":
            i += 1
            valor *= fator()
        return valor

    def fator():
        nonlocal i
        if texto[i] == "-":
            i += 1
            return -fator()
        if texto[i] == "(":
            i += 1
            valor = soma()
            i += 1  # o ")"
            return valor
        comeco = i
        while i < len(texto) and texto[i].isdigit():
            i += 1
        return int(texto[comeco:i])

    return soma()
`,
  },
}
