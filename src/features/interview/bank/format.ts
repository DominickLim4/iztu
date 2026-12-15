import { z } from 'zod'
import type { JsonValue } from '@/vault'
import { isJsonValue } from '@/vault'
import { isValidEntry } from '@/vault/problem-format'
import {
  INTERVIEW_DIFFICULTIES,
  INTERVIEW_LANGS,
  type InterviewDifficulty,
  type InterviewLang,
} from '@/vault/contrib/interview-format'

// The format of the training's own bank: the technical questions and the coding challenges the app
// ships, versioned in the repository and loaded on demand with the screen (never in the first
// load, never in the vault). Every item is original, written for Iztu, and says so (`origem`).
//
// ---- Guia de autoria (M6b completa o banco: 60 desafios, 240 perguntas) ------------------------
//
// Onde: perguntas em ./questions/<tema>.ts (uma lista por tema); cada desafio num arquivo próprio
// em ./challenges/<id>.ts, listado em ./challenges/index.ts. O teste de qualidade
// (./bank.test.ts e ./bank.browser.test.ts) lê tudo pela lista e roda sozinho.
//
// Perguntas (`BankQuestion`):
//   - `id`: 'q-<tema>-<n>' em minúsculas, único no banco; nunca muda depois de publicado (o log
//     guarda as respostas por ele). `origem: 'iztu'`.
//   - `kind`: 'choice' (múltipla escolha), 'truefalse' (opções exatamente Verdadeiro e Falso),
//     'complexity' (opções só da lista COMPLEXITIES, no texto exato) ou 'output' (o que o código
//     imprime: `code` obrigatório; o teste roda o código e confere que só a resposta certa bate).
//   - `prompt`: uma pergunta, em pt-BR, com Markdown de linha (`código`, **negrito**). Sem
//     "todas as anteriores", sem "nenhuma", sem duas opções verdadeiras ao mesmo tempo.
//   - `options`: de 2 a 5, todas diferentes; `answer` é o índice da única certa. O treino mostra as
//     opções na ordem daqui: varie a posição da certa (o teste de qualidade confere que nenhuma
//     posição concentra as respostas e que certo ou errado fica equilibrado).
//   - `topic`: um dos temas que o teste de qualidade conhece (THEME_OF_TOPIC em ./bank.test.ts).
//   - `explanation`: por que a certa é certa, em uma ou duas frases.
//   - `langs`: só quando a pergunta depende da linguagem (um 'output' em Python leva ['py']; em
//     JavaScript, ['js', 'ts']). Sem `langs`, vale para qualquer linguagem.
//   - `code`: { lang, text } com o texto em coluna zero, sem tabulação; 'output' imprime com
//     console.log (JS/TS) ou print (Python), em uma ou mais linhas; a opção certa é a saída exata,
//     com as linhas separadas por ' / '.
//
// Desafios (`BankChallenge`):
//   - `id`: 'd-<nome>', único; `title` curto; `statement`: parágrafos separados por linha em
//     branco, Markdown de linha.
//   - `entry`: o nome da função, o mesmo nas três linguagens (letras, dígitos e '_').
//   - `params`: o nome de cada argumento, para mostrar os exemplos ("nums = [1, 2]").
//   - `cases`: de 4 a 30, cada um `{ args, expected }` em JSON; os `examples` primeiros aparecem no
//     enunciado. Inclua bordas (vazio, um só, negativos). Resposta única: se houver mais de uma
//     saída aceitável, o enunciado diz qual (a primeira, a menor, em ordem).
//   - `starter` e `solution`: o código inicial e a solução de referência em 'js', 'ts' e 'py'. A
//     solução passa em todos os casos nas três linguagens (o teste de navegador roda cada uma no
//     executor real). TypeScript com tipos; o executor tira os tipos antes de rodar.
//
// Originalidade: nada copiado nem parafraseado de LeetCode, HackerRank, livros ou cursos.
// Problemas clássicos (busca binária, pilha, BFS) entram com enunciado, nomes e casos próprios.

export const BANK_ORIGIN = 'iztu'

/** The answers a 'complexity' question may offer, written exactly so. */
export const COMPLEXITIES = [
  'O(1)',
  'O(log n)',
  'O(n)',
  'O(n log n)',
  'O(n²)',
  'O(n³)',
  'O(2ⁿ)',
  'O(k)',
  'O(n·k)',
  'O(k log n)',
  'O(n + m)',
  'O(n·m)',
] as const

export const TRUE_FALSE = ['Verdadeiro', 'Falso'] as const

export const QUESTION_KINDS = ['choice', 'truefalse', 'complexity', 'output'] as const
export type QuestionKind = (typeof QUESTION_KINDS)[number]

export interface BankCode {
  lang: InterviewLang
  text: string
}

export interface BankQuestion {
  id: string
  origem: typeof BANK_ORIGIN
  difficulty: InterviewDifficulty
  kind: QuestionKind
  /** What it is about ("Estruturas de dados", "Redes e web"…). */
  topic: string
  prompt: string
  code?: BankCode
  /** Only for trainings in these languages; any when absent. */
  langs?: readonly InterviewLang[]
  options: readonly string[]
  answer: number
  explanation: string
}

export interface BankCase {
  args: readonly JsonValue[]
  expected: JsonValue
}

export interface BankChallenge {
  id: string
  origem: typeof BANK_ORIGIN
  difficulty: InterviewDifficulty
  title: string
  statement: string
  entry: string
  params: readonly string[]
  /** How many of the first cases the statement shows as examples. */
  examples: number
  cases: readonly BankCase[]
  starter: Readonly<Record<InterviewLang, string>>
  solution: Readonly<Record<InterviewLang, string>>
}

export interface Bank {
  questions: readonly BankQuestion[]
  challenges: readonly BankChallenge[]
}

const ID = /^[a-z0-9][a-z0-9-]{0,63}$/u
const text = z.string().trim().min(1)
const json = z.custom<JsonValue>((value) => isJsonValue(value), { error: 'not JSON' })
const code = z.object({ lang: z.enum(INTERVIEW_LANGS), text })
const byLang = z.object({ js: text, ts: text, py: text })

/** Two options that read the same once case, spaces and punctuation at the ends are set aside. */
export function sameOption(a: string, b: string): boolean {
  const plain = (value: string) =>
    value
      .normalize('NFC')
      .toLowerCase()
      .replace(/\s+/gu, ' ')
      .replace(/^[\s.,;:!?]+|[\s.,;:!?]+$/gu, '')
  return plain(a) === plain(b)
}

export const bankQuestionSchema = z
  .object({
    id: z.string().regex(ID),
    origem: z.literal(BANK_ORIGIN),
    difficulty: z.enum(INTERVIEW_DIFFICULTIES),
    kind: z.enum(QUESTION_KINDS),
    topic: text,
    prompt: text,
    code: code.optional(),
    langs: z.array(z.enum(INTERVIEW_LANGS)).min(1).optional(),
    options: z.array(text).min(2).max(5),
    answer: z.number().int().min(0),
    explanation: text,
  })
  .superRefine((question, context) => {
    const issue = (message: string) => {
      context.addIssue({ code: 'custom', message: `${question.id}: ${message}` })
    }
    if (question.answer >= question.options.length) issue('the answer is not one of the options')
    question.options.forEach((option, at) => {
      question.options.slice(at + 1).forEach((other) => {
        if (sameOption(option, other)) issue(`two options read the same: "${option}"`)
      })
    })
    if (
      question.kind === 'truefalse' &&
      (question.options.length !== 2 ||
        question.options[0] !== TRUE_FALSE[0] ||
        question.options[1] !== TRUE_FALSE[1])
    ) {
      issue('a true or false question offers exactly Verdadeiro and Falso')
    }
    if (
      question.kind === 'complexity' &&
      !question.options.every((option) => (COMPLEXITIES as readonly string[]).includes(option))
    ) {
      issue('a complexity question offers only answers of COMPLEXITIES')
    }
    if (question.kind === 'output') {
      if (question.code === undefined) issue('an output question shows its code')
      else if (question.langs?.includes(question.code.lang) !== true) {
        issue("an output question is only for its code's language")
      }
    }
  })

export const bankChallengeSchema = z
  .object({
    id: z.string().regex(ID),
    origem: z.literal(BANK_ORIGIN),
    difficulty: z.enum(INTERVIEW_DIFFICULTIES),
    title: text,
    statement: text,
    entry: z.string().refine(isValidEntry, { error: 'not a function name of all three' }),
    params: z.array(z.string().regex(/^[a-z_][a-z0-9_]*$/u)).min(1),
    examples: z.number().int().min(1),
    cases: z
      .array(z.object({ args: z.array(json), expected: json }))
      .min(4)
      .max(30),
    starter: byLang,
    solution: byLang,
  })
  .superRefine((challenge, context) => {
    const issue = (message: string) => {
      context.addIssue({ code: 'custom', message: `${challenge.id}: ${message}` })
    }
    if (challenge.examples > challenge.cases.length) issue('more examples than cases')
    for (const item of challenge.cases) {
      if (item.args.length !== challenge.params.length) issue('a case with another number of args')
    }
    for (const lang of INTERVIEW_LANGS) {
      if (!challenge.starter[lang].includes(challenge.entry)) {
        issue(`the ${lang} starter does not define ${challenge.entry}`)
      }
    }
  })

/**
 * The problems of a bank, each as '<id>: what is wrong': items of a bad shape, ids used twice
 * (a question's and a challenge's share one namespace). Empty for a good bank.
 */
export function bankProblems(bank: Bank): string[] {
  const problems: string[] = []
  const seen = new Set<string>()
  for (const item of [...bank.questions, ...bank.challenges]) {
    if (seen.has(item.id)) problems.push(`${item.id}: the id is used twice`)
    seen.add(item.id)
  }
  for (const question of bank.questions) {
    const parsed = bankQuestionSchema.safeParse(question)
    if (!parsed.success) problems.push(...parsed.error.issues.map(({ message }) => message))
  }
  for (const challenge of bank.challenges) {
    const parsed = bankChallengeSchema.safeParse(challenge)
    if (!parsed.success) problems.push(...parsed.error.issues.map(({ message }) => message))
  }
  return problems
}
