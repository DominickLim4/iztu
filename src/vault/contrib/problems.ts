import { z } from 'zod'
import type { VaultPath } from '@/platform/types'
import { answer, type AreaFinding, type DomainContribution, type IndexView } from '@/vault/contrib'
import { byPath, type NoteEntry } from '@/vault/indexer/picture'
import type { IndexedProblem } from '@/vault/indexer/types'
import { UNTRIED } from '@/vault/log/progress'
import { basename, dirname, pathKey } from '@/vault/paths'
import { patternReport } from '@/vault/patterns'
import { PROBLEMS_DIR, SOLUTIONS_DIR, isProblemPath, solutionLang } from '@/vault/problem-format'
import type { ProblemFacts, SolutionFile } from '@/vault/problems'
import { PROBLEMS_LIST, PROBLEMS_PATTERNS } from './problems-queries'

// Problemas' part of the index: each problem from its problem.md (record.problem), the files of
// its solutions/ folder and its progress in the log; and the weak points by pattern.

/** A time as the page sends it (Date.toISOString), and an IANA zone. */
const time = z.iso.datetime()
const timeZone = z.string().min(1).max(100)

/**
 * The files with a known language in 'problems/<slug>/solutions/', by the key of the problem's
 * folder. Kept while the picture holds (the answers copy what they take of it).
 */
function solutionsOf(view: IndexView): ReadonlyMap<string, readonly SolutionFile[]> {
  return view.memo('solutions', () => {
    const solutions = new Map<string, SolutionFile[]>()
    for (const entry of view.tree()) {
      const parts = entry.path.split('/')
      const name = parts[3] ?? ''
      const lang = solutionLang(name)
      if (entry.kind !== 'file' || parts.length !== 4 || lang === null) continue
      if (pathKey(parts[0] ?? '') !== PROBLEMS_DIR || pathKey(parts[2] ?? '') !== SOLUTIONS_DIR) {
        continue
      }
      const key = pathKey(parts.slice(0, 2).join('/'))
      const list = solutions.get(key) ?? []
      list.push({ path: entry.path, name, lang })
      solutions.set(key, list)
    }
    return solutions
  })
}

function problemList(view: IndexView): IndexedProblem[] {
  const notes = view.notes()
  const progressOf = view.progress().problems
  const solutions = solutionsOf(view)
  const problems: IndexedProblem[] = []
  for (const path of [...notes.keys()].sort(byPath)) {
    const note = notes.get(path)
    if (note === undefined || !isProblemPath(path)) continue
    const dir: VaultPath = dirname(path)
    const facts: ProblemFacts = note.record?.problem ?? { topics: [], patterns: [], issues: [] }
    const issues = facts.issues.map((issue) => ({ ...issue }))
    if (note.issue !== undefined) issues.unshift({ field: 'file', message: note.issue.message })
    const progress = (facts.id === undefined ? undefined : progressOf.get(facts.id)) ?? UNTRIED
    const problem: IndexedProblem = {
      path,
      dir,
      title: facts.title ?? basename(dir),
      topics: [...facts.topics],
      patterns: [...facts.patterns],
      solutions: (solutions.get(pathKey(dir)) ?? [])
        .map((file) => ({ ...file }))
        .sort((a, b) => byPath(a.name, b.name)),
      size: note.size,
      mtime: note.mtime,
      issues,
      status: progress.status,
      attempts: progress.attempts,
    }
    if (facts.id !== undefined) problem.id = facts.id
    if (facts.difficulty !== undefined) problem.difficulty = facts.difficulty
    if (facts.source !== undefined) problem.source = facts.source
    if (progress.lastAttemptAt !== undefined) problem.lastAttemptAt = progress.lastAttemptAt
    if (progress.best !== undefined) problem.best = { ...progress.best }
    problems.push(problem)
  }
  return problems
}

/** Saúde dos dados' finding of a problem with something wrong (kind 'problem', a legacy id). */
export interface ProblemFinding extends AreaFinding {
  readonly kind: 'problem'
  readonly dir: VaultPath
  readonly issues: readonly { field: string; message: string }[]
}

/** The problems with issues, by path, as Saúde dos dados lists them. */
export function problemFindings(
  problems: readonly {
    path: VaultPath
    dir: VaultPath
    title: string
    issues: readonly { field: string; message: string }[]
  }[],
): ProblemFinding[] {
  return problems
    .filter((problem) => problem.issues.length > 0)
    .sort((a, b) => byPath(a.path, b.path))
    .map(({ path, dir, title, issues }) => ({
      kind: 'problem',
      path,
      dir,
      title,
      issues: issues.map((issue) => ({ ...issue })),
    }))
}

/** A problem in the review queue: its problem.md (the first by path) and every folder with its id. */
export interface ProblemReviewItem {
  path: VaultPath
  dir: VaultPath
  title: string
  paths: VaultPath[]
}

/** The problems of the vault by id, as the review queue shows them (kind 'problem'). */
export function problemReviewItems(
  notes: ReadonlyMap<VaultPath, NoteEntry>,
): Map<string, ProblemReviewItem> {
  const items = new Map<string, ProblemReviewItem>()
  for (const path of [...notes.keys()].sort(byPath)) {
    const record = notes.get(path)?.record
    const id = record?.problem?.id
    if (id === undefined || !isProblemPath(path)) continue
    const known = items.get(id)
    if (known !== undefined) {
      known.paths.push(path)
      continue
    }
    const dir = dirname(path)
    items.set(id, { path, dir, title: record?.problem?.title ?? basename(dir), paths: [path] })
  }
  return items
}

export const problemsContribution: DomainContribution = {
  id: 'problems',
  // A problem enters the review queue with its first solved attempt (src/vault/reviews.ts).
  review: { kind: 'problem', items: problemReviewItems },
  // A problem's statement lives on its workspace; a problem with issues is a finding of its own.
  health: {
    kinds: ['problem'],
    ownsNote: { place: (path) => (isProblemPath(path) ? 'problem' : null) },
    findings: async (view) => problemFindings(await view.ask(PROBLEMS_LIST)),
  },
  // Each problem's statement, by its folder's name when it has no title.
  catalog: () => (path, note) => {
    const dir = dirname(path)
    return isProblemPath(path)
      ? { kind: 'problem', path, dir, title: note.record?.problem?.title ?? basename(dir) }
      : undefined
  },
  queries: [
    answer(PROBLEMS_LIST, z.tuple([]), problemList),
    answer(PROBLEMS_PATTERNS, z.tuple([time, timeZone.optional()]), (view, now, zone) =>
      patternReport(
        problemList(view),
        view.events(),
        new Date(now),
        zone === undefined ? {} : { timeZone: zone },
      ),
    ),
  ],
}
