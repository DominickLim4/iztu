import type { SubjectSpec } from '@/kernel'
import { pathKey } from '@/vault'
import { PROBLEMS_LIST } from '@/vault/contrib/problems-queries'
import type { ProblemsLocation } from './places'

// What a focus session is about on a problem (peça 13): the problem, by its statement and the id
// the index knows, on its workspace (which is about its statement: `pathOf`) and on the statement
// shown in the notes. A statement the index does not know is a plain note.

export const problemsSubjects: SubjectSpec<ProblemsLocation> = {
  kinds: ['problem'],
  async note(path, index) {
    const problems = (await index?.contribution(PROBLEMS_LIST).catch(() => [])) ?? []
    const found = problems.find((problem) => pathKey(problem.path) === pathKey(path))
    if (found === undefined) return null
    return found.id === undefined
      ? { kind: 'problem', path }
      : { kind: 'problem', id: found.id, path }
  },
}
