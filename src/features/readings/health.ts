import type { HealthKindTexts, ModuleHealth } from '@/kernel'
import type { ReadingFinding } from '@/vault/contrib/readings'

// What Saúde dos dados says of Leituras' kind of finding ('reading'), and where one opens: loaded
// with that screen, never with the app's first load.

/** A reading's issue, in words. */
export function readingIssueText(issue: { field: string; message: string }): string {
  switch (issue.field) {
    case 'url':
      return 'o link não é http nem https e foi ignorado'
    case 'kind':
      return 'o tipo não é artigo, vídeo, livro nem curso'
    case 'status':
      return 'o estado não é quero, lendo nem lido'
    case 'added':
      return 'a data em que foi adicionada não é uma data'
    case 'title':
      return 'o título não está numa linha só'
    default:
      return issue.message
  }
}

const reading: HealthKindTexts = {
  title: 'Leituras com problema',
  one: 'leitura com problema',
  many: 'leituras com problema',
  about: 'Leituras com um link que não é http nem https, ou com um campo que o app não entende.',
  details: (finding) => (finding as ReadingFinding).issues.map(readingIssueText),
  // The reading's note, in the notes: its fields are fixed there.
  place: (finding) => ({ name: 'note', path: finding.path }),
}

export const health: ModuleHealth = { kinds: { reading } }
