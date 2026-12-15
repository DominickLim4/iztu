import type { BankChallenge } from '@/features/interview/bank/format'

export const prazoDaBiblioteca: BankChallenge = {
  id: 'd-prazo-da-biblioteca',
  origem: 'iztu',
  difficulty: 'easy',
  title: 'Prazo da biblioteca',
  statement: `A biblioteca municipal empresta livros por alguns dias. Escreva \`dataDeDevolucao(emprestimo, dias)\`, que recebe a data do empréstimo no formato \`"DD/MM/AAAA"\` e o prazo em dias (de 0 a 1000), e devolve a **data da devolução** no mesmo formato, com dia e mês sempre em dois dígitos.

Fevereiro tem 29 dias nos anos bissextos: os divisíveis por 4, menos os divisíveis por 100 que não são divisíveis por 400 (2000 foi bissexto; 1900, não). Os anos vão de 1900 a 2100.`,
  entry: 'dataDeDevolucao',
  params: ['emprestimo', 'dias'],
  examples: 2,
  cases: [
    { args: ['10/03/2026', 15], expected: '25/03/2026' },
    { args: ['20/01/2026', 15], expected: '04/02/2026' },
    { args: ['15/06/2026', 0], expected: '15/06/2026' },
    { args: ['28/02/2028', 1], expected: '29/02/2028' },
    { args: ['28/02/2026', 1], expected: '01/03/2026' },
    { args: ['31/12/2026', 1], expected: '01/01/2027' },
    { args: ['28/02/1900', 1], expected: '01/03/1900' },
    { args: ['28/02/2000', 1], expected: '29/02/2000' },
    { args: ['01/01/2026', 365], expected: '01/01/2027' },
    { args: ['01/01/2028', 366], expected: '01/01/2029' },
    { args: ['30/04/2026', 1], expected: '01/05/2026' },
    { args: ['10/02/2027', 50], expected: '01/04/2027' },
    { args: ['05/11/2026', 1000], expected: '01/08/2029' },
  ],
  starter: {
    js: `function dataDeDevolucao(emprestimo, dias) {
  // Seu código aqui
  return emprestimo
}
`,
    ts: `function dataDeDevolucao(emprestimo: string, dias: number): string {
  // Seu código aqui
  return emprestimo
}
`,
    py: `def dataDeDevolucao(emprestimo, dias):
    # Seu código aqui
    return emprestimo
`,
  },
  solution: {
    js: `function dataDeDevolucao(emprestimo, dias) {
  let [dia, mes, ano] = emprestimo.split("/").map(Number)
  const bissexto = (a) => (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0
  const diasNoMes = (m, a) => (m === 2 ? (bissexto(a) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31)
  for (let passo = 0; passo < dias; passo++) {
    dia++
    if (dia > diasNoMes(mes, ano)) {
      dia = 1
      mes++
      if (mes > 12) {
        mes = 1
        ano++
      }
    }
  }
  const dois = (n) => String(n).padStart(2, "0")
  return dois(dia) + "/" + dois(mes) + "/" + String(ano)
}
`,
    ts: `function dataDeDevolucao(emprestimo: string, dias: number): string {
  let [dia, mes, ano] = emprestimo.split("/").map(Number)
  const bissexto = (a: number): boolean => (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0
  const diasNoMes = (m: number, a: number): number =>
    m === 2 ? (bissexto(a) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31
  for (let passo = 0; passo < dias; passo++) {
    dia++
    if (dia > diasNoMes(mes, ano)) {
      dia = 1
      mes++
      if (mes > 12) {
        mes = 1
        ano++
      }
    }
  }
  const dois = (n: number): string => String(n).padStart(2, "0")
  return dois(dia) + "/" + dois(mes) + "/" + String(ano)
}
`,
    py: `from datetime import date, timedelta

def dataDeDevolucao(emprestimo, dias):
    dia, mes, ano = (int(parte) for parte in emprestimo.split("/"))
    devolucao = date(ano, mes, dia) + timedelta(days=dias)
    return f"{devolucao.day:02d}/{devolucao.month:02d}/{devolucao.year}"
`,
  },
}
