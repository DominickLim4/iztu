import type { BankChallenge } from '@/features/interview/bank/format'

export const digitoDoCpf: BankChallenge = {
  id: 'd-digito-do-cpf',
  origem: 'iztu',
  difficulty: 'easy',
  title: 'CPF válido',
  statement: `O cadastro da loja precisa conferir o CPF antes de salvar. Escreva \`cpfValido(cpf)\`, que devolve \`true\` quando o CPF é válido. O texto traz só dígitos, pontos e hífen; pontos e hífen são ignorados, e precisam sobrar **exatamente 11 dígitos**.

Os dois últimos dígitos são de verificação. O primeiro: multiplique os 9 primeiros dígitos por 10, 9, 8… até 2, some, e tome o resto da divisão por 11; se o resto for menor que 2, o dígito é 0, senão é 11 menos o resto. O segundo: o mesmo com os 10 primeiros dígitos e os pesos de 11 a 2. Um CPF com os 11 dígitos iguais é inválido, mesmo que a conta feche.`,
  entry: 'cpfValido',
  params: ['cpf'],
  examples: 2,
  cases: [
    { args: ['529.982.247-25'], expected: true },
    { args: ['529.982.247-24'], expected: false },
    { args: [''], expected: false },
    { args: ['52998224725'], expected: true },
    { args: ['390.533.447-05'], expected: true },
    { args: ['39053344750'], expected: false },
    { args: ['111.444.777-35'], expected: true },
    { args: ['111.444.777-53'], expected: false },
    { args: ['111.111.111-11'], expected: false },
    { args: ['000.000.000-00'], expected: false },
    { args: ['876.543.210-07'], expected: true },
    { args: ['000.000.001-91'], expected: true },
    { args: ['8765432100'], expected: false },
    { args: ['876.543.210-070'], expected: false },
  ],
  starter: {
    js: `function cpfValido(cpf) {
  // Seu código aqui
  return false
}
`,
    ts: `function cpfValido(cpf: string): boolean {
  // Seu código aqui
  return false
}
`,
    py: `def cpfValido(cpf):
    # Seu código aqui
    return False
`,
  },
  solution: {
    js: `function cpfValido(cpf) {
  const digitos = [...cpf].filter((c) => c >= "0" && c <= "9").map(Number)
  if (digitos.length !== 11 || digitos.every((d) => d === digitos[0])) return false
  const verificador = (quantos) => {
    let soma = 0
    for (let i = 0; i < quantos; i++) soma += digitos[i] * (quantos + 1 - i)
    const resto = soma % 11
    return resto < 2 ? 0 : 11 - resto
  }
  return verificador(9) === digitos[9] && verificador(10) === digitos[10]
}
`,
    ts: `function cpfValido(cpf: string): boolean {
  const digitos = [...cpf].filter((c) => c >= "0" && c <= "9").map(Number)
  if (digitos.length !== 11 || digitos.every((d) => d === digitos[0])) return false
  const verificador = (quantos: number): number => {
    let soma = 0
    for (let i = 0; i < quantos; i++) soma += digitos[i] * (quantos + 1 - i)
    const resto = soma % 11
    return resto < 2 ? 0 : 11 - resto
  }
  return verificador(9) === digitos[9] && verificador(10) === digitos[10]
}
`,
    py: `def cpfValido(cpf):
    digitos = [int(c) for c in cpf if c.isdigit()]
    if len(digitos) != 11 or len(set(digitos)) == 1:
        return False

    def verificador(quantos):
        soma = sum(digitos[i] * (quantos + 1 - i) for i in range(quantos))
        resto = soma % 11
        return 0 if resto < 2 else 11 - resto

    return verificador(9) == digitos[9] and verificador(10) == digitos[10]
`,
  },
}
