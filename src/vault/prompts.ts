import {
  ACTIVITY_FIELDS,
  ACTIVITY_LIMITS,
  activityBlock,
  type NewActivity,
} from './activity-format'
import { TRUE_FALSE_OPTIONS } from './question-format'

// The request the owner copies into a chat to have questions written, and pastes the reply back
// into "Importar questões…". Pure text from the same names the paste reader checks, so the format
// asked for and the format accepted cannot drift apart. No YAML library: page code may import it.
// The requests for a course and for a lesson went with the Cursos area (2026-12-19).

const FIELD_HELP: Record<string, string> = {
  question: 'a pergunta',
  options: `as opções, de ${String(ACTIVITY_LIMITS.minOptions)} a ${String(ACTIVITY_LIMITS.maxOptions)}`,
  answer: 'o índice da opção certa (0 é a primeira), ou uma lista de índices se houver mais de uma',
  explanation: 'por que a resposta é essa (opcional)',
}

export interface QuestionsPromptInput {
  /** What the questions are about. */
  topic: string
  /** How many questions to ask for (kept between 1 and 40). */
  count: number
  /** Multiple choice, true or false ("Certo" / "Errado"), or both. */
  kind: 'choice' | 'truefalse' | 'both'
  /** What the owner already knows, to ask at that level. */
  knows?: string
}

const QUESTION_EXAMPLES: Record<'choice' | 'truefalse', NewActivity> = {
  choice: {
    kind: 'quiz',
    question: 'Quantas etapas tem o handshake de abertura do TCP?',
    options: ['Duas', 'Três', 'Quatro'],
    answer: 1,
    explanation: 'SYN, SYN-ACK e ACK.',
  },
  truefalse: {
    kind: 'quiz',
    question: 'O UDP garante que os pacotes cheguem na ordem em que foram enviados.',
    options: [...TRUE_FALSE_OPTIONS],
    answer: 1,
    explanation: 'O UDP não ordena nem confirma a entrega; quem precisa disso usa o TCP.',
  },
}

/**
 * The request for questions on a topic, as ```quiz blocks the paste of "Importar questões…" reads
 * (readPastedQuestions); a true-or-false question is a quiz whose options are "Certo" and "Errado".
 */
export function questionsPrompt(input: QuestionsPromptInput): string {
  const count = Math.max(1, Math.min(40, Math.round(input.count)))
  const knows = input.knows?.trim() ?? ''
  const kinds =
    input.kind === 'choice'
      ? ['choice' as const]
      : input.kind === 'truefalse'
        ? ['truefalse' as const]
        : (['choice', 'truefalse'] as const)
  const what =
    input.kind === 'choice'
      ? 'de múltipla escolha'
      : input.kind === 'truefalse'
        ? 'de certo ou errado'
        : 'de múltipla escolha e de certo ou errado, misturadas'
  const fields = ACTIVITY_FIELDS.quiz
    .filter((field) => field !== 'id')
    .map((field) => `  - ${field}: ${FIELD_HELP[field] ?? ''}`)
    .join('\n')
  return [
    `Escreva ${String(count)} ${count === 1 ? 'questão' : 'questões'} ${what} sobre: ${input.topic.trim()}.`,
    `O que eu já sei: ${knows === '' ? 'não informado' : knows}.`,
    '',
    'Cada questão é um bloco de código cercado cuja linguagem é `quiz`; o conteúdo é YAML, um campo por linha, começando no início da linha (fora de listas e citações):',
    fields,
    ...(input.kind === 'choice'
      ? []
      : [
          `- Uma questão de certo ou errado tem exatamente duas opções, nesta ordem: [${TRUE_FALSE_OPTIONS.join(', ')}].`,
        ]),
    '- Uma questão por bloco. Não escreva a linha id: o app dá um id a cada questão.',
    '- Escreva em português, com acentos. Texto simples: sem HTML; código entre crases.',
    '- Uma explicação curta em cada questão: por que a resposta é essa.',
    '- Responda só com os blocos, sem mais nada.',
    '',
    'Exemplo de resposta (mostra o formato; o conteúdo é seu):',
    '',
    kinds.map((kind) => activityBlock(QUESTION_EXAMPLES[kind], { withId: false })).join('\n'),
  ].join('\n')
}
