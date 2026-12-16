import type { HealthKindTexts, ModuleHealth } from '@/kernel'
import type { ProblemFinding } from '@/vault/contrib/problems'
import { PROBLEM_FILE } from '@/vault/problem-format'

// What Saúde dos dados says of Problemas' kind of finding ('problem'), and where one opens: loaded
// with that screen, never with the app's first load.

/** A problem's issue, in words; the field names are those of problem.md and tests.json. */
export function problemIssueText(issue: { field: string; message: string }): string {
  switch (issue.field) {
    case 'file':
      return 'o enunciado não pôde ser lido como texto'
    case 'frontmatter':
      return 'o cabeçalho do enunciado não pode ser lido'
    case 'type':
      return 'falta "type: problem" no cabeçalho'
    case 'id':
      return 'sem id no cabeçalho: tentativas não são registradas'
    case 'title':
      return 'o título não é texto'
    case 'difficulty':
      return 'a dificuldade não é easy, medium ou hard'
    case 'topics':
    case 'patterns':
      return 'há tópicos ou padrões que não são texto curto'
    case 'source':
      return 'a fonte não é um link http(s)'
    default:
      return issue.message
  }
}

const problem: HealthKindTexts = {
  title: 'Problemas com erro',
  one: 'problema com erro',
  many: 'problemas com erro',
  about: 'Problemas com algo no enunciado que não pôde ser lido por inteiro.',
  details: (finding) => (finding as ProblemFinding).issues.map(problemIssueText),
  // The problem's workspace, by its folder (its statement's path; named from the vault's format,
  // as the places of the area would split their piece of the first load from this file's).
  place: (finding) => {
    const { dir } = finding as Partial<ProblemFinding>
    return { name: 'item', path: typeof dir === 'string' ? `${dir}/${PROBLEM_FILE}` : finding.path }
  },
}

export const health: ModuleHealth = { kinds: { problem } }
